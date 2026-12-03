import { stringify } from 'yaml';
import { notePath, noteSlugAtPath } from '../../src/lib/site-paths.ts';
import { mediaUrl } from './drafts.js';
import { one, requireThat } from './http.js';
import { articleIds, destinationNode, destinationSpan, replaceSpans, visitMarkdown } from './markdown.js';

const extension = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

export async function prepareArticle(db, row, mediaIds, siteOrigin) {
  const doc = JSON.parse(row.document);
  requireThat(
    doc.title.trim() && doc.summary.trim() && doc.body.trim(),
    422,
    '发布前请填写标题、摘要和正文。',
  );
  requireThat(noteSlugAtPath(notePath(doc.slug)) === doc.slug, 422, '请填写可用的英文文章网址。');
  requireThat(['knowledge', 'journal'].includes(doc.kind), 422, '请选择文章分类。');
  requireThat(
    /^\d{4}-\d{2}-\d{2}$/.test(doc.date) &&
      !Number.isNaN(Date.parse(doc.date)) &&
      new Date(doc.date).toISOString().slice(0, 10) === doc.date,
    422,
    '日期无效。',
  );
  requireThat(!row.applied_slug || row.applied_slug === doc.slug, 409, '已发布文章须保留原网址。');
  requireThat(
    Array.isArray(mediaIds) &&
      mediaIds.length <= 30 &&
      new Set(mediaIds).size === mediaIds.length &&
      mediaIds.every((x) => typeof x === 'string' && /^[a-f0-9]{64}$/.test(x)),
    422,
    '请核对拟公开附件清单。',
  );
  requireThat(
    ![doc.title, doc.summary, ...doc.tags].some((text) => /\[\[|%%|\/api\/drafts\//.test(text)),
    422,
    '文章信息里仍有私人引用。',
  );
  const used = new Set();
  const publicLinks = new Set();
  const localFragments = [];
  const replacements = [];
  visitMarkdown(doc.body, (node) => {
    const line = node.position?.start.line || 1;
    requireThat(node.type !== 'html', 422, '请在第 ' + line + ' 行将 HTML 改为 Markdown。');
    if (node.type === 'text')
      requireThat(
        !/\[\[|%%|author-asset:|\/api\/drafts\//i.test(node.value),
        422,
        '请处理第 ' + line + ' 行的私人双链、备注或附件。',
      );
    if (!destinationNode(node)) return;
    requireThat(
      ![node.title, node.alt].some((text) => text && /\[\[|%%|\/api\/drafts\//.test(text)),
      422,
      '请处理第 ' + line + ' 行附件或链接说明里的私人引用。',
    );
    const raw = node.url;
    const prefix = mediaUrl(row.id, '');
    if (raw.startsWith(prefix)) {
      const id = raw.slice(prefix.length);
      requireThat(mediaIds.includes(id), 422, '第 ' + line + ' 行的图片尚未确认公开。');
      used.add(id);
      replacements.push({ ...destinationSpan(doc.body, node), id });
      return;
    }
    requireThat(
      !raw.startsWith('//') && !/[\\\u0000-\u001f]/.test(raw),
      422,
      '第 ' + line + ' 行的链接地址无效。',
    );
    if (raw.startsWith('#')) {
      localFragments.push({ hash: raw, line });
      return;
    }
    if (raw.startsWith('/') || raw.startsWith(siteOrigin + '/')) {
      const target = new URL(raw, siteOrigin);
      requireThat(
        !/^\/(api|auth|author)(\/|$)/.test(target.pathname),
        422,
        '第 ' + line + ' 行引用了私有地址。',
      );
      if (target.pathname !== notePath(doc.slug))
        publicLinks.add(target.pathname + target.search + target.hash);
      else if (target.hash) localFragments.push({ hash: target.hash, line });
    } else {
      requireThat(
        /^https?:\/\//i.test(raw) || (node.type !== 'image' && /^mailto:/i.test(raw)),
        422,
        '第 ' + line + ' 行请使用正式网址或选择公开图片。',
      );
    }
  });
  if (localFragments.length) {
    const ids = articleIds(doc.body);
    for (const { hash, line } of localFragments) {
      let id;
      try {
        id = decodeURIComponent(hash.slice(1));
      } catch {
        /* reported with the source line below */
      }
      requireThat(id === '' || ids.has(id), 422, '第 ' + line + ' 行找不到对应标题 ' + hash + '。');
    }
  }
  requireThat(used.size === mediaIds.length, 422, '附件清单包含正文未引用的图片。');
  const files = [];
  const paths = new Map();
  for (const id of mediaIds) {
    const item = await one(db, 'SELECT id,mime FROM media WHERE draft_id=? AND id=?', row.id, id);
    requireThat(item, 422, '找不到已确认的图片。');
    const path = '/author-media/' + doc.slug + '/' + id + '.' + extension[item.mime];
    paths.set(id, path);
    files.push({ path: 'public' + path, id });
  }
  const body = replaceSpans(
    doc.body,
    replacements.map((item) => ({ ...item, text: paths.get(item.id) })),
  );
  const metadata = {
    title: doc.title,
    slug: doc.slug,
    summary: doc.summary,
    date: doc.date,
    kind: doc.kind,
    tags: doc.tags,
    publish: true,
  };
  return {
    slug: doc.slug,
    path: 'src/content/manual-notes/' + doc.slug + '.md',
    article: '---\n' + stringify(metadata) + '---\n\n' + body + '\n',
    files,
    publicLinks,
  };
}
