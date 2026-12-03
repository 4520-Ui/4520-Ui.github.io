import { unified } from 'unified';
import remarkParse from 'remark-parse';
import remarkMath from 'remark-math';
import remarkGfm from 'remark-gfm';
import remarkSmartypants from 'remark-smartypants';
import remarkRehype from 'remark-rehype';
import { visit } from 'unist-util-visit';
import { remarkCallouts, remarkMermaid, rehypeSite } from '../../src/plugins/markdown.ts';
import { requireThat } from './http.js';

const parser = unified().use(remarkParse).use(remarkMath).use(remarkGfm);
const headingParser = unified()
  .use(remarkParse)
  .use(remarkGfm)
  .use(remarkSmartypants)
  .use(remarkCallouts)
  .use(remarkMermaid)
  .use(remarkMath)
  .use(remarkRehype)
  .use(rehypeSite);
export function articleIds(body) {
  const ids = new Set(['main', 'mobile-menu']);
  const tree = headingParser.runSync(headingParser.parse(body));
  visit(tree, 'element', (node) => {
    if (typeof node.properties?.id === 'string') ids.add(node.properties.id);
  });
  return ids;
}
export const visitMarkdown = (body, visitor) => visit(parser.parse(body), visitor);
export const destinationNode = (node) => ['image', 'link', 'definition'].includes(node.type);
export function destinationSpan(body, node) {
  const start = node.position.start.offset;
  const source = body.slice(start, node.position.end.offset);
  const offset = source.lastIndexOf(node.url);
  requireThat(
    offset >= 0 && source.indexOf(node.url) === offset,
    422,
    '第 ' + node.position.start.line + ' 行的附件引用不明确，请重新插入。',
  );
  return { start: start + offset, end: start + offset + node.url.length };
}
export function replaceSpans(body, edits) {
  for (const edit of edits.sort((a, b) => b.start - a.start))
    body = body.slice(0, edit.start) + edit.text + body.slice(edit.end);
  return body;
}
