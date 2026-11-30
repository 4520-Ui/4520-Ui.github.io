import { getCollection } from 'astro:content';
import { withSiteBase } from './site-paths';

export function url(path = '/') {
  return withSiteBase(path, import.meta.env.BASE_URL);
}
export function dateLabel(date: Date) {
  return new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'UTC' }).format(date);
}
export async function publicNotes() {
  const notes = await getCollection('notes', ({ data }) => data.publish === true);
  const slugs = new Set<string>();
  for (const { data: { slug } } of notes) {
    if (slugs.has(slug)) throw new Error(`公开笔记 slug 重复：${slug}。请确认手动稿与 Obsidian 快照的归属，再重新同步。`);
    slugs.add(slug);
  }
  return notes.sort((a, b) => b.data.date.valueOf() - a.data.date.valueOf());
}
export async function allProjects() {
  return (await getCollection('projects')).sort((a, b) => a.data.order - b.data.order);
}
