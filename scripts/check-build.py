"""Check built static links, assets and Chinese heading anchors before deployment."""
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote, urljoin, urlsplit

root = Path('dist').resolve()
base = '/' + sys.argv[1].strip('/') + '/' if len(sys.argv) > 1 and sys.argv[1].strip('/') else '/'
origin = 'https://4520-ui.github.io'


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.references = []
        self.ids = set()

    def handle_starttag(self, tag, items):
        attrs = dict(items)
        if attrs.get('id'):
            self.ids.add(attrs['id'])
        for key in ('href', 'src', 'poster', 'data-sprite'):
            if attrs.get(key):
                self.references.append(attrs[key])
        if attrs.get('srcset'):
            self.references.extend(part.strip().split()[0] for part in attrs['srcset'].split(',') if part.strip())
        if tag == 'meta' and attrs.get('property') == 'og:image':
            self.references.append(attrs['content'])


pages = {}
for html in root.rglob('*.html'):
    page = Page()
    page.feed(html.read_text())
    pages[html] = page

errors = []
references = anchors = 0


def check(source, reference, source_url):
    global references, anchors
    # CSS paint fragments inside embedded SVGs are not filesystem resources.
    if str(source).endswith('.css') and unquote(reference).startswith('#'):
        return
    if reference.startswith(('data:', 'mailto:', 'tel:', 'javascript:')):
        return
    parsed = urlsplit(urljoin(origin + source_url, reference))
    if parsed.netloc != urlsplit(origin).netloc:
        return
    references += 1
    pathname = unquote(parsed.path)
    if not pathname.startswith(base):
        errors.append(f'{source}: URL escapes base: {reference}')
        return
    target = (root / pathname[len(base):]).resolve()
    if not target.is_relative_to(root):
        errors.append(f'{source}: path traversal: {reference}')
        return
    if target.is_dir() or pathname.endswith('/'):
        target /= 'index.html'
    if not target.is_file():
        errors.append(f'{source}: missing target: {reference}')
        return
    if parsed.fragment and target in pages:
        anchors += 1
        if unquote(parsed.fragment) not in pages[target].ids:
            errors.append(f'{source}: missing anchor: {reference}')


for source, page in pages.items():
    relative = source.relative_to(root).as_posix()
    source_url = base + (relative[:-10] if relative.endswith('index.html') else relative)
    for reference in page.references:
        check(relative, reference, source_url)
for source in root.rglob('*.css'):
    source_url = base + source.relative_to(root).as_posix()
    for reference in re.findall(r'url\([\'"]?([^\)\'"\s]+)', source.read_text()):
        check(source.relative_to(root), reference, source_url)

print(json.dumps({'base': base, 'html': len(pages), 'localReferences': references, 'anchors': anchors, 'errors': errors}, ensure_ascii=False, indent=2))
sys.exit(bool(errors))
