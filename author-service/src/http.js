export class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function requireThat(condition, status, message) {
  if (!condition) throw new RequestError(status, message);
}

export const privateHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Frame-Options': 'DENY',
};

export function json(object, status = 200, headers = {}) {
  return Response.json(object, { status, headers: { ...privateHeaders, ...headers } });
}

// Enforce the limit for chunked requests as well as clients that provide a size.
export async function boundedBytes(request, max) {
  requireThat(Number(request.headers.get('content-length') || 0) <= max, 413, '内容超过大小限制。');
  const reader = request.body?.getReader();
  requireThat(reader, 400, '请求正文为空。');
  const chunks = [];
  let size = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel();
      throw new RequestError(413, '内容超过大小限制。');
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

export async function readJson(request, limit = 1024 * 1024) {
  requireThat(
    request.headers.get('content-type')?.split(';')[0].trim() === 'application/json',
    415,
    '请使用 JSON 格式。',
  );
  const bytes = await boundedBytes(request, limit);
  try {
    const result = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    if (!result || typeof result !== 'object' || Array.isArray(result)) throw new Error();
    return result;
  } catch {
    throw new RequestError(400, 'JSON 格式无效。');
  }
}

export function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (b) => b.toString(16).padStart(2, '0')).join(
    '',
  );
}
export async function digest(value) {
  const input = typeof value === 'string' ? new TextEncoder().encode(value) : value;
  return new Uint8Array(await crypto.subtle.digest('SHA-256', input));
}
export async function hash(value) {
  return Array.from(await digest(value), (b) => b.toString(16).padStart(2, '0')).join('');
}
export const isoNow = () => new Date().toISOString();
export const statement = (db, sql, ...values) => db.prepare(sql).bind(...values);
export const one = (db, sql, ...values) => statement(db, sql, ...values).first();
export const run = (db, sql, ...values) => statement(db, sql, ...values).run();
export async function all(db, sql, ...values) {
  return (await statement(db, sql, ...values).all()).results;
}
