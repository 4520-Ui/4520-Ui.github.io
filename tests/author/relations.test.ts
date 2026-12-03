import assert from 'node:assert/strict';
import test from 'node:test';
import { publicNoteRelations } from '../../src/lib/note-relations';

test('a web edit refreshes both note directions from public Markdown, independent of a local vault', () => {
  const note = (slug: string, body: string) => ({ data: { slug }, body });
  const a = note('a', '[B][link]\n\n[link]: ../b/#中文\n\n[again](/notes/b/)\n\n[external](https://other.test/notes/c/)');
  const b = note('b', '[self](#note) and ' + '\x60[code](/notes/c/)\x60');
  const c = note('c', '');
  assert.deepEqual([...publicNoteRelations([a,b,c]).get('b')!.incoming], ['a']);
  a.body = '[C](/notes/c/)';
  const graph = publicNoteRelations([a,b,c]);
  assert.deepEqual([...graph.get('b')!.incoming], []);
  assert.deepEqual([...graph.get('c')!.incoming], ['a']);
});
