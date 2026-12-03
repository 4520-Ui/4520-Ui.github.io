export interface Publication {
  status: 'none' | 'submitting' | 'pending' | 'live' | 'failed';
  revision?: number | null;
  sha?: string | null;
  url?: string | null;
  error?: string | null;
}
export interface DraftSummary {
  id: string;
  title: string;
  slug: string;
  revision: number;
  updatedAt: string;
  publication: Publication;
}
export interface Draft extends DraftSummary {
  body: string;
  summary: string;
  kind: 'journal' | 'knowledge';
  date: string;
  tags: string[];
  sourceKey: string;
  sourceBody: string;
  pendingSourceBody: string | null;
  pendingSourceTitle: string | null;
}
export interface Media { id: string; name: string; url: string; }
export class AuthorApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export class AuthorApi {
  csrfToken = '';
  async request<T>(path: string, method = 'GET', data?: unknown, headers?: Record<string, string>): Promise<T> {
    const options: RequestInit = {
      method, credentials: 'same-origin', cache: 'no-store', redirect: 'error',
      headers: { 'Accept': 'application/json', ...(method !== 'GET' ? { 'X-CSRF-Token': this.csrfToken } : {}), ...headers },
    };
    if (data instanceof Blob) options.body = data;
    else if (data !== undefined) {
      options.body = JSON.stringify(data);
      (options.headers as Record<string,string>)['Content-Type'] = 'application/json';
    }
    const response = await fetch(path, options);
    if (!response.headers.get('Content-Type')?.includes('application/json')) {
      throw new AuthorApiError(response.status, '写作服务暂未接通，请稍后重试。');
    }
    const value = await response.json();
    if (!response.ok) {
      const message = typeof value.error === 'string' ? value.error : value.error?.message ?? value.message;
      throw new AuthorApiError(response.status, message || '请求失败，请重试。');
    }
    return value as T;
  }
}
