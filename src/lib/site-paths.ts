export const sitePaths = {
  home: '/',
  portfolio: '/portfolio/',
  about: '/aboutme/',
  contact: '/contact/',
  notes: '/notes/',
  knowledge: '/notes/knowledge/',
  journal: '/notes/journal/',
} as const;

export const legacyPagePaths = {
  '/about/': sitePaths.about,
  '/projects/': sitePaths.portfolio,
} as const;

const canonicalPages = new Map<string, string>([
  ...Object.values(sitePaths).map((page) => [page, page] as const),
  ...Object.entries(legacyPagePaths),
]);
const reservedNoteSlugs = new Set(['index', '404', 'topics', 'tags']);

export function canonicalPagePath(pathname: string): string | undefined {
  if (!pathname.startsWith('/')) return;
  return canonicalPages.get(pathname.endsWith('/') ? pathname : `${pathname}/`);
}

export function withSiteBase(pathname: string, base: string): string {
  return `${base.replace(/\/+$/, '')}/${pathname.replace(/^\//, '')}`;
}

export function notePath(slug: string): string {
  return `${sitePaths.notes}${slug}/`;
}

export function noteSlugAtPath(pathname: string): string | undefined {
  if (!pathname.startsWith(sitePaths.notes)) return;
  const slug = pathname.slice(sitePaths.notes.length).replace(/\/$/, '');
  if (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) && !reservedNoteSlugs.has(slug) && !canonicalPagePath(notePath(slug))) return slug;
}
