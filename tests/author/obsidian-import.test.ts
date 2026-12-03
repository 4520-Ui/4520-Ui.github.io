import { test } from 'node:test';
import assert from 'node:assert/strict';
import { prepareImport, authorOrigin } from '../../integrations/obsidian-author/import-note.mjs';

const image = { path: 'assets/示意.png', name: '示意.png', basename: '示意', extension: 'png', stat: { size: 5 } };
const file = { path: '私下/学习原稿.md', basename: 'PAF' };
const source = '---\ntitle: PAF\nprivate: 隐私属性\n---\n\n公式 $A_1$。\n\n![[示意.png]]\n\n[日记](日记.md)\n\n![[示意.png]]';
const embeds = [...source.matchAll(/!\[\[示意\.png\]\]/g)].map(m => ({ original: m[0],link:'示意.png',
  position:{start:{offset:m.index},end:{offset:m.index+m[0].length}} }));
const label = '[日记](日记.md)';
const pos = source.indexOf(label);
const metadata = { frontmatter: {title:'PAF', private:'隐私属性'}, embeds,
  links:[{ link:'日记.md',displayText:'日记',original:label,position:{start:{offset:pos},end:{offset:pos+label.length}} }] };
test('current-note import reads referenced image once, leaves the linked diary private and strips frontmatter',async()=>{
  const reads:string[]=[];
  const form=await prepareImport({source,metadata,file,sourceKey:'opaque',
    resolveImage:(name:string)=>{assert.equal(name,'示意.png');return image;},
    readImage:async(target:typeof image)=>{reads.push(target.path);return new Uint8Array(5);}});
  const manifest=JSON.parse(String(form.get('manifest')));
  assert.deepEqual(reads,[image.path]);
  assert.equal(manifest.assets.length,1);
  assert.equal(manifest.body.match(/author-asset:a0/g).length,2);
  assert.match(manifest.body,/\[\[日记\.md\|日记\]\]/);
  assert.match(manifest.body,/\$A_1\$/);
  assert.ok(!JSON.stringify(manifest).includes(file.path) && !JSON.stringify(manifest).includes('隐私属性'));
  assert.equal((form.get('a0') as File).type,'image/png');
});
test('stale note-index positions do not silently transform the wrong text',async()=>{
  await assert.rejects(prepareImport({source:'改动后\n'+source,metadata,file,sourceKey:'x',
    resolveImage:()=>image,readImage:async()=>new Uint8Array(0)}),/索引/);
});
test('only credentials for a chosen secure origin or local dev may be used',()=>{
  assert.equal(authorOrigin('https://author.example/api/import'),'https://author.example');
  assert.equal(authorOrigin('http://127.0.0.1:4400'),'http://127.0.0.1:4400');
  assert.throws(()=>authorOrigin('http://example.org'));
  assert.throws(()=>authorOrigin('https://username:secret@example.org'));
});
