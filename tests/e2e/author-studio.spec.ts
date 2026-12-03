import { test, expect, type Page } from '@playwright/test';
import type { Draft } from '../../src/scripts/author/api';

function fixture(): Draft {
  return {
    id:'demo',title:'PAF 测试稿',slug:'paf-demo',summary:'测试摘要',date:'2026-12-02',kind:'knowledge',tags:[],
    sourceKey:'fixture',sourceBody:'学习介绍\n\n公式 $x_0$。\n\n私人备注\n',body:'读者介绍\n\n公式 $x_0$。\n',
    pendingSourceBody:'学习介绍\n\n公式 $x_1$。\n\n私人备注\n',pendingSourceTitle:null,
    revision:1,updatedAt:'2026-12-02T12:00:00Z',publication:{status:'none'},
  };
}
async function mockApi(page: Page, store: {draft:Draft, authenticated?:boolean, publishes:number}) {
  await page.route('**/api/**',async route => {
    const req = route.request(), path = new URL(req.url()).pathname;
    let result:unknown, status = 200;
    if (path === '/api/session') result = {authenticated:store.authenticated ?? true,csrfToken:'test-csrf'};
    else if (path === '/api/drafts') result = {drafts:[store.draft]};
    else if (path === '/api/drafts/demo/media') result = {media:[]};
    else if (path === '/api/drafts/demo/publication') result = {publication:store.draft.publication};
    else if (path === '/api/drafts/demo/publish') {
      expect(req.headers()['x-csrf-token']).toBe('test-csrf');
      store.publishes++; store.draft.publication={status:'live',url:'https://example.com/notes/paf-demo/'};
      result={publication:store.draft.publication};
    } else if (path === '/api/drafts/demo' && req.method() === 'PUT') {
      expect(req.headers()['x-csrf-token']).toBe('test-csrf');
      const body = req.postDataJSON();
      if (body.revision !== store.draft.revision) { status = 409; result = {error:'版本冲突'}; }
      else { store.draft = {...store.draft,...body,revision:body.revision+1}; result={draft:store.draft}; }
    } else if (path === '/api/drafts/demo') result = {draft:store.draft};
    else {status=404;result={error:'未知地址'};}
    await route.fulfill({status,contentType:'application/json',body:JSON.stringify(result)});
  });
}

test('author adopts a source formula change, edits it in place, and explicitly publishes the saved draft',async ({page,browser}) => {
  const store={draft:fixture(),publishes:0};
  await mockApi(page,store);
  await page.goto('/author/?draft=demo');
  await expect(page.getByRole('button',{name:'编辑公式 x_0'})).toBeVisible();
  await page.locator('#source-review summary').first().click();
  await page.getByRole('checkbox',{name:'采用第 1 处更新'}).check();
  await page.getByRole('button',{name:'确认本次取舍'}).click();
  await expect(page.getByRole('button',{name:'编辑公式 x_1'})).toBeVisible();
  await expect(page.locator('#save-status')).toHaveText('已保存');
  expect(store.draft.body).toContain('读者介绍'); expect(store.draft.body).not.toContain('私人备注');
  const formula = page.getByRole('button',{name:'编辑公式 x_1'});
  await formula.click();
  const tex=page.getByRole('textbox',{name:'LaTeX 公式'});
  await page.getByRole('button',{name:'矩阵',exact:true}).click();
  expect(await tex.evaluate((e:HTMLTextAreaElement) => e.value.slice(e.selectionStart,e.selectionEnd))).toBe('a');
  await tex.fill('x_{2}'); await page.getByRole('button',{name:'完成编辑'}).click();
  await expect(page.getByRole('button',{name:'编辑公式 x_{2}'})).toBeVisible();
  await expect(page.locator('#save-status')).toHaveText('已保存');
  expect(store.publishes).toBe(0);
  const phone = await browser.newContext({viewport:{width:390,height:844}});
  try {
    const other = await phone.newPage(); await mockApi(other,store); await other.goto(page.url());
    await expect(other.getByRole('button',{name:'编辑公式 x_{2}'})).toBeVisible();
    expect(await other.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await other.getByRole('button',{name:'核对并发布'}).click();
    await expect(other.getByRole('dialog')).toBeVisible(); expect(store.publishes).toBe(0);
    await other.getByRole('button',{name:'确认发布',exact:true}).click();
    await expect(other.getByRole('link',{name:'查看公开文章'})).toBeVisible();
    expect(store.publishes).toBe(1);
  } finally {await phone.close();}
});

test('an unresolved wiki link is selected in source; a remote save conflict keeps local changes',async ({page}) => {
  const store={draft:fixture(),publishes:0};
  store.draft.body += '\n参考 [[私人日记]]。';
  await mockApi(page,store); await page.goto('/author/?draft=demo');
  await page.getByRole('button',{name:'核对并发布'}).click();
  const raw=page.getByRole('textbox',{name:'Markdown 源码'});
  await expect(raw).toBeFocused();
  expect(await raw.evaluate((e:HTMLTextAreaElement)=>e.value.slice(e.selectionStart,e.selectionEnd))).toBe('[[私人日记]]');
  store.draft.revision++;
  await raw.fill('本机未同步的文字');
  await expect(page.locator('#save-status')).toContainText('本机修改待核对');
  expect(store.draft.body).not.toContain('本机未同步');
  await page.getByRole('button',{name:'查看最新版本'}).click();
  await expect(page.getByRole('button',{name:'导出本机稿'})).toBeVisible();
  await page.getByRole('button',{name:'继续查看本机稿'}).click();
  await expect(raw).toHaveValue('本机未同步的文字');
});

test('signed-out author route shows login without any private body',async ({page}) => {
  const store={authenticated:false,draft:fixture(),publishes:0};
  await mockApi(page,store); await page.goto('/author/');
  await expect(page.getByRole('button',{name:'用 GitHub 登录'})).toBeVisible();
  await expect(page.locator('#studio')).toBeHidden(); expect(await page.content()).not.toContain('读者介绍');
});

test('owner pairs a device, inserts a private image and reviews the referenced attachment before publishing',async ({page}) => {
  const draft = fixture();
  draft.pendingSourceBody = null; draft.body = 'PAF 图片笔记';
  const mediaId = 'a'.repeat(64), privateUrl = '/api/drafts/demo/media/' + mediaId;
  const media = { id:mediaId, url:privateUrl, name:'示意图.png' };
  let submittedMedia: string[] | undefined;
  let uploaded = false;
  let paired = false;
  const store = {draft,publishes:0};
  await mockApi(page,store);
  await page.route('**/api/devices',async route => {
    const req=route.request();
    if (req.method() === 'POST') {
      expect(req.postDataJSON().name).toBe('测试电脑');
      paired=true;
      await route.fulfill({json:{token:'synthetic-device-token',importUrl:'https://example.com/api/import'}});
    } else await route.fulfill({json:{devices:paired ? [{id:'test-device',name:'测试电脑'}] : []}});
  });
  await page.route('**/api/drafts/demo/media',async route => {
    if (route.request().method() === 'POST') {
      uploaded = true;
      expect(decodeURIComponent(route.request().headers()['x-filename']!)).toBe(media.name);
      await route.fulfill({json:{media}});
    } else await route.fulfill({json:{media:uploaded ? [media] : []}});
  });
  await page.route('**' + privateUrl,r => r.fulfill({contentType:'image/png',body:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2ZkAAAAASUVORK5CYII=','base64')}));
  await page.route('**/api/drafts/demo/publish',async r => {
    submittedMedia = r.request().postDataJSON().mediaIds;
    await r.fulfill({json:{publication:{status:'pending'}}});
  });
  await page.goto('/author/?draft=demo');
  await page.locator('#devices summary').click();
  await page.getByRole('textbox',{name:'设备名称'}).fill('测试电脑');
  await page.getByRole('button',{name:'生成连接凭证'}).click();
  await expect(page.locator('#device-token')).toHaveValue('synthetic-device-token');
  await page.getByRole('button',{name:'收起凭证'}).click();
  await expect(page.locator('#device-token')).toHaveValue('');
  await page.locator('#image-file').setInputFiles({name:media.name,mimeType:'image/png',buffer:Buffer.from([137,80,78,71])});
  await expect(page.locator('#live-body img')).toHaveAttribute('src',privateUrl);
  await expect(page.locator('#save-status')).toHaveText('已保存');
  await page.getByRole('button',{name:'核对并发布'}).click();
  await expect(page.locator('#publish-dialog')).toContainText(media.name);
  expect(submittedMedia).toBeUndefined();
  await page.getByRole('button',{name:'确认发布',exact:true}).click();
  await expect.poll(()=>submittedMedia).toEqual([mediaId]);
});
