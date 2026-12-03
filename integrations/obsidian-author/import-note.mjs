const formats = new Map([
  ['png', 'image/png'], ['jpg', 'image/jpeg'], ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'], ['gif', 'image/gif'],
]);
const maxFileBytes = 1_500_000;
const maxBodyBytes = 300 * 1024;
const maxRequestBytes = 12 * 1024 * 1024;

export function authorOrigin(input) {
  const address = new URL(input.trim());
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(address.hostname);
  if (address.username || address.password || address.search || address.hash ||
      !(address.protocol === 'https:' || (local && address.protocol === 'http:'))) {
    throw new Error('请填写作者后台的 HTTPS 地址，本机调试可用 localhost。');
  }
  return address.origin;
}

function caption(text) {
  return text.replace(/[\r\n]/g, ' ').replace(/([\\[\]])/g, '\\$1');
}

function isPublicLink(target) {
  return /^(?:https?:\/\/|mailto:|#)/i.test(target) ||
    /^\/(?:$|portfolio\/|projects\/|aboutme\/|about\/|contact\/|notes\/)/.test(target);
}

/** Only resolve references from this note. Note targets are never opened. */
export async function prepareImport({ source, metadata, file, sourceKey, resolveImage, readImage }) {
  if (!metadata) throw new Error('笔记索引还在更新，请稍后重试。');
  const frontmatter = metadata.frontmatter || {};
  let bodyStart = 0;
  if (/^\uFEFF?---[ \t]*\r?\n/.test(source)) {
    const match = source.match(/^\uFEFF?---[ \t]*\r?\n[\s\S]*?^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m);
    if (!match) throw new Error('笔记开头的属性区尚未闭合。');
    bodyStart = match[0].length;
  }
  if (new Blob([source.slice(bodyStart)]).size > maxBodyBytes) throw new Error('笔记正文超过 300 KiB。');
  const references = [...(metadata.links || []), ...(metadata.embeds || [])]
    .filter(ref => ref.position.start.offset >= bodyStart)
    .sort((a, b) => a.position.start.offset - b.position.start.offset);
  const pictures = new Map();
  const changes = [];
  let bytes = 0;
  for (const ref of references) {
    const start = ref.position.start.offset, end = ref.position.end.offset;
    const original = source.slice(start, end);
    if (original !== ref.original) throw new Error('当前内容与笔记索引尚未同步，请稍后重试。');
    const target = ref.link;
    if (!target || isPublicLink(target)) continue;
    if (original.startsWith('!')) {
      const image = resolveImage(target.split('#')[0], file.path);
      const type = image && formats.get(image.extension.toLowerCase());
      if (type) {
        let asset = pictures.get(image.path);
        if (!asset) {
          if (pictures.size >= 10 || image.stat.size > maxFileBytes) {
            throw new Error('每篇最多导入 10 张图片，单张上限 1.5 MB。');
          }
          bytes += image.stat.size;
          if (bytes + new Blob([source.slice(bodyStart)]).size > maxRequestBytes - 65536) {
            throw new Error('笔记与图片合计超过导入容量，请压缩图片后重试。');
          }
          asset = { field: 'a' + pictures.size, name: image.name, type, file: image };
          pictures.set(image.path, asset);
        }
        const label = /^\d+(?:x\d+)?$/.test(ref.displayText || '') ? '' : ref.displayText;
        changes.push({ start, end, value: '![' + caption(label || image.basename) + '](author-asset:' + asset.field + ')' });
        continue;
      }
    }
    // Keep wiki links private and visible until the author resolves them.
    if (!original.includes('[[')) {
      const label = (ref.displayText || '').replace(/[|\]\n\r]/g, ' ');
      changes.push({ start, end, value: '[[' + target + (label ? '|' + label : '') + ']]' });
    }
  }
  let body = source.slice(bodyStart);
  for (const { start, end, value } of changes.reverse()) {
    body = body.slice(0, start - bodyStart) + value + body.slice(end - bodyStart);
  }
  const assets = [...pictures.values()];
  const manifest = { sourceKey, title: typeof frontmatter.title === 'string' ? frontmatter.title : file.basename,
    body, assets: assets.map(({ field, name }) => ({ field, name })) };
  for (const key of ['summary', 'kind', 'date', 'slug']) {
    if (typeof frontmatter[key] === 'string' && frontmatter[key]) manifest[key] = frontmatter[key];
  }
  if (Array.isArray(frontmatter.tags)) manifest.tags = frontmatter.tags.filter(tag => typeof tag === 'string');
  const form = new FormData();
  form.append('manifest', JSON.stringify(manifest));
  for (const { field, name, type, file: image } of assets) {
    form.append(field, new Blob([await readImage(image)], { type }), name);
  }
  return form;
}
