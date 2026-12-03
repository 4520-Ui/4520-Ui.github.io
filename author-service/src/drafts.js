import {
  all,
  boundedBytes,
  hash,
  isoNow,
  json,
  one,
  privateHeaders,
  readJson,
  requireThat,
  run,
  statement,
} from './http.js';
import { destinationNode, destinationSpan, replaceSpans, visitMarkdown } from './markdown.js';

const maxBody = 300 * 1024;
export const maxImage = 1_500_000;
const maxImages = 10;
const textFields = {
  title: 300,
  slug: 120,
  summary: 4000,
  kind: 16,
  date: 10,
  body: maxBody,
  sourceKey: 256,
  sourceBody: maxBody,
  pendingSourceBody: maxBody,
  pendingSourceTitle: 300,
};
const defaults = () => ({
  title: '',
  slug: '',
  summary: '',
  kind: 'knowledge',
  date: isoNow().slice(0, 10),
  body: '',
  sourceKey: '',
  sourceBody: '',
  pendingSourceBody: null,
  pendingSourceTitle: null,
  tags: [],
});

function makeDocument(input, previous = defaults()) {
  const doc = { ...previous };
  for (const [key, limit] of Object.entries(textFields)) {
    if (!(key in input)) continue;
    if (key.startsWith('pendingSource') && input[key] === null) {
      doc[key] = null;
      continue;
    }
    requireThat(
      typeof input[key] === 'string' && new TextEncoder().encode(input[key]).byteLength <= limit,
      400,
      key + ' 格式无效或过长。',
    );
    doc[key] = input[key];
  }
  if ('tags' in input) {
    requireThat(
      Array.isArray(input.tags) &&
        input.tags.length <= 30 &&
        input.tags.every((t) => typeof t === 'string' && t.length <= 100),
      400,
      '标签无效。',
    );
    doc.tags = input.tags;
  }
  return doc;
}

export function publication(row, env) {
  return {
    status: row.pub_status,
    revision: row.pub_revision,
    sha: row.pub_sha,
    url: row.pub_slug ? env.SITE_ORIGIN + '/notes/' + row.pub_slug + '/' : null,
    error: row.pub_error,
  };
}
export async function draftRow(db, id) {
  const row = await one(db, 'SELECT * FROM drafts WHERE id=?', id);
  requireThat(row, 404, '草稿不存在。');
  return row;
}
function fullDraft(row, env) {
  return {
    ...JSON.parse(row.document),
    id: row.id,
    revision: row.revision,
    updatedAt: row.updated_at,
    publication: publication(row, env),
  };
}
export async function drafts(request, env, id) {
  if (request.method === 'GET') {
    if (id) return json({ draft: fullDraft(await draftRow(env.DB, id), env) });
    const rows = await all(
      env.DB,
      "SELECT id,revision,updated_at,json_extract(document,'$.title') AS title,json_extract(document,'$.slug') AS slug,pub_status,pub_revision,pub_sha,pub_slug,pub_error FROM drafts ORDER BY updated_at DESC,id",
    );
    return json({
      drafts: rows.map((r) => ({
        id: r.id,
        revision: r.revision,
        title: r.title,
        slug: r.slug,
        updatedAt: r.updated_at,
        publication: publication(r, env),
      })),
    });
  }
  const input = await readJson(request);
  if (!id) {
    const doc = makeDocument(input);
    const newId = crypto.randomUUID();
    const insert = await run(
      env.DB,
      'INSERT INTO drafts(id, source_key, updated_at, document) VALUES (?,?,?,?) ON CONFLICT(source_key) DO NOTHING',
      newId,
      doc.sourceKey || null,
      isoNow(),
      JSON.stringify(doc),
    );
    requireThat(insert.meta.changes === 1, 409, '这篇原稿已导入。');
    return json({ draft: fullDraft(await draftRow(env.DB, newId), env) }, 201);
  }
  const row = await draftRow(env.DB, id);
  requireThat(row.revision === input.revision, 409, '另一台设备已修改此稿，请重新加载并合并。');
  const previous = JSON.parse(row.document);
  const doc = makeDocument(input, previous);
  if (
    previous.pendingSourceBody !== null &&
    doc.pendingSourceBody === null &&
    previous.pendingSourceTitle !== null
  )
    doc.sourceTitle = previous.pendingSourceTitle;
  requireThat((doc.sourceKey || null) === row.source_key, 400, '来源标识不可更改。');
  requireThat(!row.applied_slug || row.applied_slug === doc.slug, 409, '已发布文章须保留原网址。');
  requireThat(
    row.pub_status !== 'submitting' || row.pub_slug === doc.slug,
    409,
    '这个网址正在发布，请等待发布结果。',
  );
  const updatedAt = isoNow();
  const saved = await run(
    env.DB,
    "UPDATE drafts SET document=?, updated_at=?, revision=revision+1 WHERE id=? AND revision=? AND (applied_slug IS NULL OR applied_slug=?) AND (pub_status!='submitting' OR pub_slug=?)",
    JSON.stringify(doc),
    updatedAt,
    id,
    row.revision,
    doc.slug,
    doc.slug,
  );
  requireThat(saved.meta.changes === 1, 409, '另一台设备已修改此稿，请重新加载并合并。');
  // Return this write's exact version, even if a competing save commits immediately afterwards.
  return json({
    draft: fullDraft(
      { ...row, document: JSON.stringify(doc), updated_at: updatedAt, revision: row.revision + 1 },
      env,
    ),
  });
}

function detectImage(bytes) {
  const prefix = (...values) => values.every((v, i) => bytes[i] === v);
  const ascii = (start, length) => String.fromCharCode(...bytes.slice(start, start + length));
  if (prefix(137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png';
  if (prefix(255, 216, 255)) return 'image/jpeg';
  if (['GIF87a', 'GIF89a'].includes(ascii(0, 6))) return 'image/gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 4) === 'WEBP') return 'image/webp';
}
async function imageInfo(name, mime, bytes) {
  requireThat(
    typeof name === 'string' && name.trim() && name.length <= 255 && !/[\u0000-\u001f/\\]/.test(name),
    400,
    '图片文件名无效。',
  );
  requireThat(bytes.length <= maxImage, 413, '单张图片最多 1.5 MB。');
  requireThat(mime && mime === detectImage(bytes), 415, '请选择 PNG、JPEG、GIF 或 WebP 图片。');
  return { id: await hash(bytes), name, mime, bytes };
}
export const mediaUrl = (id, mediaId) => '/api/drafts/' + id + '/media/' + mediaId;
function mediaView(id, item) {
  return { id: item.id, name: item.name, mime: item.mime, url: mediaUrl(id, item.id) };
}
function saveMedia(db, id, media) {
  return statement(
    db,
    'INSERT OR IGNORE INTO media(draft_id,id,name,mime,bytes) SELECT id,?,?,?,? FROM drafts WHERE id=?',
    media.id,
    media.name,
    media.mime,
    media.bytes.buffer,
    id,
  );
}
export async function draftMedia(request, env, id, mediaId) {
  if (mediaId) {
    const item = await one(
      env.DB,
      'SELECT name,mime,bytes FROM media WHERE draft_id=? AND id=?',
      id,
      mediaId,
    );
    requireThat(item, 404, '附件不存在。');
    return new Response(new Uint8Array(item.bytes), {
      headers: {
        ...privateHeaders,
        'Content-Type': item.mime,
        'Content-Security-Policy': "default-src 'none'",
      },
    });
  }
  await draftRow(env.DB, id);
  if (request.method === 'GET') {
    const rows = await all(env.DB, 'SELECT id,name,mime FROM media WHERE draft_id=? ORDER BY name,id', id);
    return json({ media: rows.map((r) => mediaView(id, r)) });
  }
  let name;
  try {
    name = decodeURIComponent(request.headers.get('X-Filename') || '');
  } catch {
    /* validated below */
  }
  const item = await imageInfo(
    name,
    request.headers.get('content-type'),
    await boundedBytes(request, maxImage),
  );
  await saveMedia(env.DB, id, item).run();
  return json({ media: mediaView(id, item) }, 201);
}

export async function importDraft(request, env, origin) {
  const auth = (request.headers.get('authorization') || '').match(/^Bearer (obs_[a-f0-9]{64})$/);
  requireThat(
    auth && (await one(env.DB, 'SELECT id FROM devices WHERE token_hash=?', await hash(auth[1]))),
    401,
    '请在作者后台重新配对 Obsidian。',
  );
  const type = request.headers.get('content-type') || '';
  requireThat(type.startsWith('multipart/form-data;'), 415, '请使用带附件的表单。');
  const buffer = await boundedBytes(request, 12 * 1024 * 1024);
  let form, input;
  try {
    form = await new Response(buffer, { headers: { 'Content-Type': type } }).formData();
    input = JSON.parse(form.get('manifest'));
  } catch {
    /* validated below */
  }
  requireThat(
    input &&
      typeof input === 'object' &&
      typeof input.body === 'string' &&
      input.title &&
      typeof input.sourceKey === 'string' &&
      input.sourceKey.trim(),
    400,
    '导入清单格式无效。',
  );
  requireThat(
    Array.isArray(input.assets) && input.assets.length <= maxImages,
    400,
    '一次导入最多 10 张图片。',
  );
  const found = await one(env.DB, 'SELECT * FROM drafts WHERE source_key=?', input.sourceKey);
  const id = found?.id || crypto.randomUUID();
  const media = [];
  const fields = new Map();
  for (const asset of input.assets) {
    requireThat(
      asset && /^[a-zA-Z][a-zA-Z0-9_-]{0,50}$/.test(asset.field) && !fields.has(asset.field),
      400,
      '附件标识无效或重复。',
    );
    const file = form.get(asset.field);
    requireThat(file instanceof Blob && file.size <= maxImage, 400, '附件缺失或超出大小限制。');
    const item = await imageInfo(asset.name, file.type, new Uint8Array(await file.arrayBuffer()));
    fields.set(asset.field, mediaUrl(id, item.id));
    media.push(item);
  }
  requireThat(new TextEncoder().encode(input.body).byteLength <= maxBody, 413, '原稿过长。');
  const edits = [];
  if (input.body.includes('author-asset:'))
    visitMarkdown(input.body, (node) => {
      if (!destinationNode(node) || !node.url.startsWith('author-asset:')) return;
      const key = node.url.slice('author-asset:'.length);
      requireThat(fields.has(key), 400, '笔记引用了缺失的附件。');
      edits.push({ ...destinationSpan(input.body, node), text: fields.get(key) });
    });
  const body = replaceSpans(input.body, edits);
  const result = { draftId: id, authorUrl: origin + '/author/?draft=' + id, changed: true };
  const now = isoNow();
  let write;
  if (found) {
    const old = JSON.parse(found.document);
    const sameSource = body === old.sourceBody && input.title === (old.sourceTitle ?? old.title);
    const pending = sameSource ? null : body;
    const pendingTitle = sameSource ? null : input.title;
    if (old.pendingSourceBody === pending && old.pendingSourceTitle === pendingTitle)
      return json({ ...result, changed: false });
    const doc = makeDocument({ pendingSourceBody: pending, pendingSourceTitle: pendingTitle }, old);
    write = statement(
      env.DB,
      'UPDATE drafts SET document=?,revision=revision+1,updated_at=? WHERE id=? AND revision=?',
      JSON.stringify(doc),
      now,
      id,
      found.revision,
    );
  } else {
    const slug = 'note-' + id.slice(0, 8);
    const doc = makeDocument({
      slug,
      ...input,
      sourceBody: body,
      body,
      pendingSourceBody: null,
      pendingSourceTitle: null,
    });
    doc.sourceTitle = input.title;
    write = statement(
      env.DB,
      'INSERT INTO drafts(id,source_key,updated_at,document) VALUES (?,?,?,?) ON CONFLICT(source_key) DO NOTHING',
      id,
      doc.sourceKey,
      now,
      JSON.stringify(doc),
    );
  }
  const outcome = await env.DB.batch([write, ...media.map((m) => saveMedia(env.DB, id, m))]);
  requireThat(outcome[0].meta.changes === 1, 409, '草稿刚刚更新，请重新发送。');
  return json(result, found ? 200 : 201);
}
