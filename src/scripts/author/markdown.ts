import { unified, type Plugin } from 'unified';
import type { Root as MarkdownRoot, PhrasingContent } from 'mdast';
import type { Root as HtmlRoot } from 'hast';
import { visit } from 'unist-util-visit';
import remarkParse from 'remark-parse';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import remarkRehype from 'remark-rehype';
import rehypeStringify from 'rehype-stringify';
import katex from 'katex';
import { remarkCallouts, remarkMermaid, rehypeSite } from '../../plugins/markdown';

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
export interface WikiReference { label: string; start: number; end: number; }
export function inspectMarkdown(markdown: string) {
  const wiki: WikiReference[] = [];
  const mediaPaths = new Set<string>();
  const root = parser.parse(markdown);
  const referenced = new Set<string>();
  visit(root, node => {
    if ((node.type === 'image' || node.type === 'link') && node.url) mediaPaths.add(node.url);
    if (node.type === 'linkReference' || node.type === 'imageReference') referenced.add(node.identifier);
    if (node.type !== 'text' || !node.position) return;
    const start = node.position.start.offset ?? 0;
    const raw = markdown.slice(start, node.position.end.offset);
    for (const match of raw.matchAll(/(?<!\\)!?\[\[([^\]\n]+)\]\]/g)) {
      const pos = start + match.index!;
      wiki.push({ label: match[1]!, start: pos, end: pos + match[0].length });
    }
  });
  visit(root, 'definition', node => { if (referenced.has(node.identifier)) mediaPaths.add(node.url); });
  return { wiki, mediaPaths };
}

export function formulaRanges(text: string): {start:number;end:number}[] {
  if (!text.includes('$')) return [];
  const ranges: {start:number;end:number}[] = [];
  visit(parser.parse(text), node => {
    if ((node.type === 'math' || node.type === 'inlineMath') && node.position) {
      ranges.push({start:node.position.start.offset!,end:node.position.end.offset!});
    }
  });
  return ranges;
}

const editorMarks: Plugin<[], MarkdownRoot> = () => (root,file) => {
  const source = file.toString();
  visit(root,'text',(node,index,parent) => {
    if (!parent || index === undefined || !node.position || !node.value.includes('[[')) return;
    const start=node.position.start.offset!;
    const raw=source.slice(start,node.position.end.offset);
    const children: PhrasingContent[] = [];
    let offset=0;
    for (const match of raw.matchAll(/(?<!\\)!?\[\[([^\]\n]+)\]\]/g)) {
      const at=node.value.indexOf(match[0],offset);
      if (at < 0) continue;
      if (at > offset) children.push({type:'text',value:node.value.slice(offset,at)});
      children.push({type:'emphasis',data:{hName:'mark',hProperties:{
        className:['author-wiki'], title:'私人双链，发布前需处理',
        dataWikiStart:start+match.index!,dataWikiEnd:start+match.index!+match[0].length,
      }},children:[{type:'text',value:match[0]}]});
      offset=at+match[0].length;
    }
    if (!children.length) return;
    if (offset < node.value.length) children.push({type:'text',value:node.value.slice(offset)});
    parent.children.splice(index,1,...children);
    return index+children.length;
  });
  for (const block of root.children) {
    if (!block.position) continue;
    block.data ??= {};
    block.data.hProperties = { ...block.data.hProperties, dataStart: block.position.start.offset, dataEnd: block.position.end.offset };
  }
  visit(root, node => {
    if (node.type !== 'inlineMath' && node.type !== 'math') return;
    node.data = {
      ...node.data,
      hName: node.type === 'math' ? 'div' : 'span',
      hProperties: {
        ...node.data?.hProperties, className: ['author-math'], dataTex: node.value,
        dataMathStart: node.position?.start.offset, dataMathEnd: node.position?.end.offset,
        dataDisplay: node.type === 'math' ? 'block' : 'inline',
      },
      hChildren: [{ type: 'text', value: node.value }],
    };
  });
};

const safePreview: Plugin<[string, string], HtmlRoot> = (imagePrefix, siteHome) => tree => {
  visit(tree, 'element', node => {
    if (node.properties.id) node.properties.id = 'author-preview-' + String(node.properties.id);
    if (node.tagName === 'a') {
      const href = String(node.properties.href ?? '');
      if (!/^(?:https?:\/\/|mailto:|#|\/(?!\/))/i.test(href)) delete node.properties.href;
      if (href.startsWith('#')) node.properties.href = '#author-preview-' + href.slice(1);
      if (href.startsWith('/') && !href.startsWith('//') && !href.startsWith(imagePrefix)) {
        node.properties.href = new URL(href.slice(1),siteHome).href;
      }
      node.properties.rel = ['noreferrer','noopener'];
      if (!href.startsWith('#')) node.properties.target = '_blank';
    }
    if (node.tagName === 'img') {
      const src = String(node.properties.src ?? '');
      if (src.startsWith(imagePrefix) && /^[a-f0-9]{64}$/.test(src.slice(imagePrefix.length))) return;
      // Keep unimported and remote images inert while a private draft is open.
      const alt = String(node.properties.alt || '');
      node.tagName = 'span';
      node.properties = { className: ['author-image-placeholder'] };
      node.children = [{ type: 'text', value: '待导入图片' + (alt ? ' · ' + alt : '') }];
    }
  });
};

export function renderMarkdown(container: HTMLElement, text: string, mediaPrefix: string, editable: boolean) {
  const pipeline = parser().use(remarkCallouts);
  if (!editable) pipeline.use(remarkMermaid);
  const siteHome = new URL(document.body.dataset.siteHome || '/',location.href).href;
  const html = pipeline.use(editorMarks).use(remarkRehype).use(rehypeSite)
    .use(safePreview, mediaPrefix, siteHome).use(rehypeStringify).processSync(text);
  container.innerHTML = String(html);
  for (const element of container.querySelectorAll<HTMLElement>('[data-tex]')) {
    katex.render(element.dataset.tex ?? '', element, { displayMode: element.dataset.display === 'block', throwOnError: false, trust: false, strict: 'ignore' });
    if (editable) {
      element.tabIndex = 0;
      element.setAttribute('role', 'button');
      element.setAttribute('aria-label', '编辑公式 ' + element.dataset.tex);
    }
  }
}

/** Render only while the private preview is visible; the editor keeps the original diagram source. */
export async function renderDiagrams(container: HTMLElement) {
  const diagrams = Array.from(container.querySelectorAll<HTMLElement>('[data-mermaid]'));
  if (!diagrams.length) return;
  const { default: mermaid } = await import('mermaid');
  mermaid.initialize({startOnLoad:false,securityLevel:'strict',theme:'neutral'});
  for (const node of diagrams) {
    if (!node.isConnected || container.hidden) return;
    const text = node.textContent || '';
    try { await mermaid.run({nodes:[node]}); }
    catch { node.textContent = text; node.setAttribute('aria-label','图表源码，暂未成功渲染'); }
  }
}
