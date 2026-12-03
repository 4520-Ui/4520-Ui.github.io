// Runs the built author page, the Obsidian import adapter and the Worker together.
// GitHub OAuth, Git and the Pages deployment are local fixtures. No account or vault is used.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdir, readFile, readdir, realpath, writeFile } from 'node:fs/promises';
import { resolve, join, dirname, extname, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { chromium, expect } from '@playwright/test';
import { createHarness } from '../../author-service/test/harness.mjs';
import { handleRequest } from '../../author-service/src/index.js';
import { prepareImport } from '../../integrations/obsidian-author/import-note.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const dist = join(root,'dist');
const slug = 'paf-workflow';
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOGUd0UAAAAASUVORK5CYII=','base64');
const gif = Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64');
const imageId = createHash('sha256').update(png).digest('hex');
const allowed = [
  'public/author-media/' + slug + '/' + imageId + '.png',
  'public/author-release/' + slug + '.json',
  'src/content/manual-notes/' + slug + '.md',
].sort();

const assetTypes = {'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css',
  '.woff2':'font/woff2','.woff':'font/woff','.png':'image/png','.svg':'image/svg+xml','.zip':'application/zip'};
async function assetResponse(request) {
  const path = decodeURIComponent(new URL(request.url).pathname);
  const filename = resolve(dist,'.' + path + (path.endsWith('/') ? 'index.html' : ''));
  assert.ok(filename.startsWith(dist + '/'));
  try {
    return new Response(await readFile(filename), {headers:{'Content-Type':assetTypes[extname(filename)] ?? 'application/octet-stream'}});
  } catch (error) {
    if (error.code === 'ENOENT') return new Response('Not found',{status:404});
    throw error;
  }
}

async function bridge(incoming, outgoing, origin, harness) {
  const url = new URL(incoming.url, origin);
  assert.equal(url.origin,origin);
  if (url.pathname === '/__fixture/oauth') {
    assert.equal(url.searchParams.get('code_challenge_method'),'S256');
    assert.ok(url.searchParams.get('code_challenge'));
    const callback = new URL(url.searchParams.get('redirect_uri'));
    assert.equal(callback.href, origin + '/auth/callback');
    callback.searchParams.set('code','test-code');
    callback.searchParams.set('state',url.searchParams.get('state'));
    outgoing.writeHead(303,{Location:callback.href}); outgoing.end(); return;
  }
  const body = [];
  for await (const chunk of incoming) body.push(chunk);
  const request = new Request(url,{method:incoming.method,headers:incoming.headers,body:body.length?Buffer.concat(body):undefined});
  const response = await handleRequest(request,harness.env,harness.fetchRemote);
  const headers = Object.fromEntries(response.headers);
  const cookies = response.headers.getSetCookie();
  if (cookies.length) headers['set-cookie'] = cookies;
  if (headers.location) {
    const destination = new URL(headers.location, origin);
    if (destination.origin === 'https://github.com') {
      assert.equal(destination.pathname,'/login/oauth/authorize');
      headers.location = origin + '/__fixture/oauth' + destination.search;
    } else assert.equal(destination.origin,origin);
  }
  outgoing.writeHead(response.status,headers); outgoing.end(Buffer.from(await response.arrayBuffer()));
}

function reference(source, original, link, displayText) {
  const start=source.indexOf(original);
  assert.notEqual(start,-1);
  return {original,link,displayText,position:{start:{offset:start},end:{offset:start+original.length}}};
}
async function importNote(origin, token, formula) {
  const source = ['学习原稿开头。','公式 $' + formula + '$。','![[diagram.png|公开示意图]]',
    '个人摘记 [[私人日记]]。','![[private.gif|仅自己可见]]'].join('\n\n');
  const pictures = new Map([['diagram.png',png],['private.gif',gif]]);
  const imported = await prepareImport({
    source,
    metadata:{
      frontmatter:{title:'PAF 工作流验收',summary:'一篇用于回归测试的合成笔记。',date:'2026-12-02',kind:'knowledge',slug},
      embeds:[reference(source,'![[diagram.png|公开示意图]]','diagram.png','公开示意图'),
        reference(source,'![[private.gif|仅自己可见]]','private.gif','仅自己可见')],
      links:[reference(source,'[[私人日记]]','私人日记','私人日记')],
    },
    file:{path:'synthetic/PAF.md',basename:'PAF'}, sourceKey:'synthetic-paf-workflow-id',
    resolveImage(name) {
      const data=pictures.get(name); assert.ok(data,'Only explicitly referenced images may be resolved');
      return {path:name,name,basename:name.slice(0,name.lastIndexOf('.')),extension:extname(name).slice(1),stat:{size:data.length}};
    },
    readImage(file) { return pictures.get(file.path); },
  });
  const response=await fetch(origin+'/api/import',{method:'POST',headers:{Authorization:'Bearer '+token},body:imported,redirect:'error'});
  const payload = await response.json();
  assert.ok(response.ok,JSON.stringify(payload)); return payload;
}

function below(root, path) {
  const part=relative(root,path);
  return !!part && !part.startsWith('..') && !isAbsolute(part);
}
async function exportFixture(files) {
  const requested=process.env.AUTHOR_TEST_EXPORT_DIR;
  if (!requested) return;
  const path=resolve(requested);
  const roots = await Promise.all([tmpdir(),'/tmp'].map(p=>realpath(p).catch(()=>null)));
  await mkdir(dirname(path),{recursive:true});
  const realParent=await realpath(dirname(path));
  assert.ok(roots.some(r=>r && below(r,join(realParent,'child'))),'Export must be inside a temporary directory');
  await mkdir(path,{recursive:true});
  const dest=await realpath(path);
  assert.ok(roots.some(r=>r && below(r,dest)),'Export must be inside a temporary directory');
  assert.deepEqual(await readdir(dest),[],'Export directory must be empty');
  for (const [file,blob] of files) {
    assert.ok(allowed.includes(file));
    const target=join(dest,file);
    await mkdir(dirname(target),{recursive:true});
    await writeFile(target,blob.bytes,{flag:'wx'});
  }
}

async function browserWorkflow(browser, origin, harness) {
  const errors=[];
  async function openSession(viewport) {
    const context=await browser.newContext({viewport,locale:'zh-CN'});
    await context.route('**/*',async route => {
      const url=new URL(route.request().url());
      if (url.origin === origin || ['blob:','data:'].includes(url.protocol)) return route.continue();
      errors.push('Unexpected browser request to ' + url.origin);
      await route.abort();
    });
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+'/author/');
    await expect(page.getByRole('button',{name:'用 GitHub 登录'})).toBeVisible();
    return {context,page};
  }
  async function login(page) {
    await page.getByRole('button',{name:'用 GitHub 登录'}).click();
    await expect(page.getByRole('button',{name:'退出登录'})).toBeVisible({timeout:15_000});
  }

  const computer = await openSession({width:1440,height:900});
  const {page}=computer;
  await login(page);
  await page.locator('#devices summary').click();
  await page.getByRole('textbox',{name:'设备名称'}).fill('模拟 Obsidian');
  await page.getByRole('button',{name:'生成连接凭证'}).click();
  await expect(page.locator('#device-result')).toBeVisible();
  const token=await page.locator('#device-token').inputValue();
  assert.match(token,/^obs_[a-f0-9]{64}$/);
  const imported=await importNote(origin,token,'x_0');
  const draftPath='/api/drafts/'+imported.draftId;
  const imageUrl=origin+draftPath+'/media/'+imageId;
  assert.equal((await fetch(origin+draftPath)).status,401);
  assert.equal((await fetch(imageUrl)).status,401);
  await page.goto(imported.authorUrl);
  await expect(page.getByRole('button',{name:'编辑公式 x_0'})).toBeVisible();
  await expect(page.locator('#live-body img')).toHaveCount(2);
  await page.getByRole('button',{name:'核对并发布'}).click();
  const raw=page.getByRole('textbox',{name:'Markdown 源码'});
  await expect(raw).toBeFocused();
  assert.equal(await raw.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),'[[私人日记]]');
  assert.equal(harness.git.files.size,0);
  const stripped=(await raw.inputValue()).replace('学习原稿开头','给读者的开头').split('\n\n').filter(
    paragraph=>!paragraph.includes('个人摘记') && !paragraph.includes('仅自己可见'),
  ).join('\n\n');
  await raw.fill(stripped);
  await expect(page.locator('#save-status')).toHaveText('已保存');

  const update=await importNote(origin,token,'x_1');
  assert.equal(update.draftId,imported.draftId); assert.equal(update.changed,true);
  await page.goto(update.authorUrl);
  await page.locator('#source-review > summary').click();
  const formulaChange=page.locator('.source-change').filter({hasText:'x_1'});
  await formulaChange.getByRole('checkbox').check();
  await page.getByRole('button',{name:'确认本次取舍'}).click();
  await expect(page.locator('#save-status')).toHaveText('已保存');
  await expect(page.locator('#live-body')).toContainText('给读者的开头');
  await expect(page.locator('#live-body')).not.toContainText('私人日记');
  await expect(page.getByRole('button',{name:'编辑公式 x_1'})).toBeVisible();

  const phone=await openSession({width:390,height:844});
  await login(phone.page);
  await expect(phone.page.getByRole('button',{name:'编辑公式 x_1'})).toBeVisible();
  await phone.page.getByRole('button',{name:'编辑公式 x_1'}).click();
  await phone.page.getByRole('textbox',{name:'LaTeX 公式'}).fill('x_{2}');
  await phone.page.getByRole('button',{name:'完成编辑'}).click();
  await expect(phone.page.locator('#save-status')).toHaveText('已保存');
  await page.reload(); await expect(page.getByRole('button',{name:'编辑公式 x_{2}'})).toBeVisible();
  assert.equal(harness.git.files.size,0);
  await phone.page.getByRole('button',{name:'核对并发布'}).click();
  const dialog=phone.page.getByRole('dialog');
  await expect(dialog).toContainText('diagram.png');
  await expect(dialog).not.toContainText('private.gif');
  assert.equal(harness.git.files.size,0);
  await phone.page.getByRole('button',{name:'确认发布',exact:true}).click();
  await expect(phone.page.locator('#publication-status')).toContainText('等待网站部署');
  assert.deepEqual([...harness.git.files.keys()].sort(),allowed);
  const article=harness.git.files.get('src/content/manual-notes/'+slug+'.md').bytes.toString();
  assert.match(article,/给读者的开头/); assert.match(article,/\$x_\{2\}\$/);
  assert.ok(article.includes('/author-media/'+slug+'/'+imageId+'.png'));
  assert.doesNotMatch(article,/私人日记|学习原稿开头|个人摘记|private\.gif|synthetic-paf|\/api\/drafts|author-asset:/);
  assert.deepEqual(harness.git.files.get('public/author-media/'+slug+'/'+imageId+'.png').bytes,png);
  const marker=harness.env.SITE_ORIGIN+'/author-release/'+slug+'.json';
  assert.equal((await harness.fetchRemote(marker)).status,404);
  harness.git.deploy();
  await expect(phone.page.getByRole('link',{name:'查看公开文章'})).toBeVisible({timeout:15_000});
  assert.equal((await harness.fetchRemote(marker)).status,200);
  const publishedHead=harness.git.head;
  await phone.page.getByRole('button',{name:'源码',exact:true}).click();
  const revised=phone.page.getByRole('textbox',{name:'Markdown 源码'});
  await revised.fill((await revised.inputValue())+'\n\n未发布的新修订');
  await expect(phone.page.locator('#save-status')).toHaveText('已保存');
  assert.equal(harness.git.head,publishedHead);
  assert.doesNotMatch(harness.git.files.get('src/content/manual-notes/'+slug+'.md').bytes.toString(),/未发布的新修订/);
  assert.equal((await fetch(imageUrl)).status,401);
  assert.deepEqual(errors,[]);
  await exportFixture(harness.git.files);
}

let harness,browser,origin;
const server=createServer((req,res)=> {
  void bridge(req,res,origin,harness).catch(error=>{
    process.stderr.write('Local author bridge: '+error.message+'\n');
    if (!res.headersSent) res.writeHead(500);
    res.end();
  });
});
try {
  const html=await readFile(join(dist,'author/index.html'),'utf8');
  assert.ok(!/data-origin="[^"]+"/.test(html),'Build the test site with PUBLIC_AUTHOR_ORIGIN unset');
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  origin='http://127.0.0.1:'+server.address().port;
  harness=createHarness({origin});
  harness.env.ASSETS={fetch:assetResponse};
  browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_EXECUTABLE_PATH || undefined});
  await browserWorkflow(browser,origin,harness);
  console.log('Author workflow passed: selected Obsidian note, private images, OAuth sessions, source diff, desktop/phone saves and explicit Git publication.');
} finally {
  await browser?.close();
  server.closeAllConnections();
  if (server.listening) await new Promise(resolve=>server.close(resolve));
  harness?.dispose();
}
