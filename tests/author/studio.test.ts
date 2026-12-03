import test from 'node:test';
import assert from 'node:assert/strict';
import { sourceChanges, applySourceChanges } from '../../src/scripts/author/source-updates';
import { inspectMarkdown } from '../../src/scripts/author/markdown';

test('a chosen source correction updates a formula and preserves both rewritten and removed text', () => {
  const base = '原介绍\n\n$x_0$\n\n私人备注\n\n结论\n';
  const incoming = '原介绍\n\n$x_1$\n\n私人备注\n\n新结论\n';
  const body = '网站介绍\n\n$x_0$\n\n结论\n';
  const changes = sourceChanges(base,incoming,body);
  assert.equal(changes.length,2);
  assert.equal(changes[0]?.conflict,false);
  assert.equal(applySourceChanges(body,[changes[0]!]),'网站介绍\n\n$x_1$\n\n结论\n');
});

test('overlapping changes are preserved for explicit manual merging', () => {
  const changes = sourceChanges('原文\n','新原文\n','作者改稿\n');
  assert.equal(changes[0]?.conflict,true);
  assert.throws(() => applySourceChanges('作者改稿\n',changes),/核对/);
  const insert = sourceChanges('原文\n','新原文\n原文\n','手动前言\n原文\n');
  assert.equal(insert[0]?.conflict,true);
});

test('identify real private links and only referenced media, preserving source locations', () => {
  const text = '语法 `[[例子]]`。隐藏目标 [[私人日记|备注]]。\n\n![说明][图]\n\n[图]: /media/cat.png\n[闲置]: /media/dog.png';
  const data = inspectMarkdown(text);
  assert.equal(data.wiki.length,1);
  assert.equal(text.slice(data.wiki[0]!.start,data.wiki[0]!.end),'[[私人日记|备注]]');
  assert.deepEqual([...data.mediaPaths],['/media/cat.png']);
});

test('a formula correction can be adopted after neighboring prose on the same line was rewritten', () => {
  const original='学习原稿：$x_0$ 表示输入。';
  const incoming='学习原稿：$x_1$ 表示输入。';
  const body='读者介绍，新符号 $x_0$ 对应一次输入。';
  const changes=sourceChanges(original,incoming,body);
  assert.equal(changes.length,1);
  assert.equal(changes[0]?.before,'$x_0$');
  assert.equal(changes[0]?.conflict,false);
  assert.equal(applySourceChanges(body,changes),'读者介绍，新符号 $x_1$ 对应一次输入。');
});
