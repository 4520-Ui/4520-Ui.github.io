import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import { visit } from 'unist-util-visit';
import { notePath, noteSlugAtPath } from './site-paths';

type PublicNote = { data: { slug: string }; body?: string };
const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);

/** Both publishing workflows write Markdown. Derive backlinks from the actual build inputs. */
export function publicNoteRelations(notes: PublicNote[]) {
  const graph = new Map(notes.map(({ data }) => [data.slug, { outgoing: new Set<string>(), incoming: new Set<string>() }]));
  for (const { data: { slug }, body } of notes) {
    const tree = parser.parse(body || '');
    const definitions = new Map<string, string>();
    visit(tree, 'definition', definition => {
      if (!definitions.has(definition.identifier)) definitions.set(definition.identifier, definition.url);
    });
    visit(tree, node => {
      const href = node.type === 'link' ? node.url :
        node.type === 'linkReference' ? definitions.get(node.identifier) : undefined;
      if (!href) return;
      const url = URL.parse(href, 'https://site.invalid' + notePath(slug));
      if (url?.origin !== 'https://site.invalid') return;
      const target = noteSlugAtPath(url.pathname);
      if (target && target !== slug && graph.has(target)) {
        graph.get(slug)!.outgoing.add(target);
        graph.get(target)!.incoming.add(slug);
      }
    });
  }
  return graph;
}
