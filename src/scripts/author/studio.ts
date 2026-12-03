import { AuthorApi, AuthorApiError, type Draft, type DraftSummary, type Media, type Publication } from './api';
import { BodyEditor } from './body-editor';
import { inspectMarkdown } from './markdown';
import { applySourceChanges, sourceChanges } from './source-updates';

function el<T extends HTMLElement = HTMLElement>(id: string) { return document.getElementById(id) as T; }
function input(id: string) { return el<HTMLInputElement>(id); }
function clear(node: HTMLElement) { node.replaceChildren(); return node; }
function make<K extends keyof HTMLElementTagNameMap>(tag: K, text = '') {
  const node = document.createElement(tag); node.textContent = text; return node;
}
function button(text: string, fn: () => void) {
  const node = make('button',text); node.type = 'button'; node.addEventListener('click', fn); return node;
}
function describe(error: unknown) { return error instanceof Error ? error.message : '操作失败，请重试。'; }
function notify(message: string) { el('notice').textContent = message; el('notice').hidden = !message; }
function status(text: string) { el('save-status').textContent = text; }
function tryAction(fn: () => Promise<void>) {
  return () => { notify(''); void fn().catch(error => notify(describe(error))); };
}
function dateToday() {
  const d = new Date(); const two = (n: number) => String(n).padStart(2,'0');
  return [d.getFullYear(),two(d.getMonth()+1),two(d.getDate())].join('-');
}

const api = new AuthorApi();
let drafts: DraftSummary[] = [];
let current: Draft | undefined;
let media: Media[] = [];
let modified = 0;
let saved = 0;
let conflict = false;
let timer = 0;
let saving: Promise<boolean> | undefined;
let selectionRequest = 0;
let loading = false;
let submitting = false;
let publishingRevision = -1;
let publicationTimer = 0;
let sourceChoice: () => void = () => {};
const editor = new BodyEditor(text => {
  if (current) { current.body = text; changed(); }
});
const draftPath = (id: string) => '/api/drafts/' + encodeURIComponent(id);
const metadataIds = ['title','slug','summary','date','kind','tags'] as const;
type Field = typeof metadataIds[number];
const writtenFields = [...metadataIds, 'body','sourceBody','pendingSourceBody','pendingSourceTitle'] as const;
function editableValues(draft: Draft) {
  return Object.fromEntries(writtenFields.map(key => [key, key === 'tags' ? [...draft.tags] : draft[key]]));
}
let lastSaved: ReturnType<typeof editableValues> = {};

function changed() {
  modified++;
  status(conflict ? '远端已有新版本，本机修改待核对' : '有未保存的修改');
  if (conflict) return;
  clearTimeout(timer);
  timer = window.setTimeout(() => { void flush(); }, 600);
}

async function writeChanges() {
  while (current && saved < modified && !conflict) {
    const editing = current;
    const tick = modified;
    status('正在保存…');
    const values = editableValues(editing);
    const changedFields = Object.entries(values).filter(([key,value]) => Array.isArray(value)
      ? JSON.stringify(value) !== JSON.stringify(lastSaved[key]) : value !== lastSaved[key]);
    if (!changedFields.length) { saved = tick; continue; }
    try {
      const result = await api.request<{draft: Draft}>(draftPath(editing.id),'PUT',{
        ...Object.fromEntries(changedFields), revision:editing.revision,
      });
      if (current !== editing) return false;
      editing.revision = result.draft.revision;
      editing.updatedAt = result.draft.updatedAt;
      editing.publication = result.draft.publication;
      lastSaved = editableValues(result.draft);
      saved = tick; updateList(editing); publication(editing.publication);
      el('renew-session').hidden = true;
      el('retry-save').hidden = true;
    } catch (error) {
      if (current !== editing) return false;
      conflict = error instanceof AuthorApiError && error.status === 409;
      status(conflict ? '远端已有新版本，本机修改待核对' : '保存失败，本机修改尚未同步');
      el('renew-session').hidden = !(error instanceof AuthorApiError && [401,403].includes(error.status));
      el('retry-save').hidden = conflict; el('resolve-conflict').hidden = !conflict;
      notify(describe(error)); return false;
    }
  }
  if (current && !conflict && saved === modified) { status('已保存'); refreshChecks(); return true; }
  return !current;
}
async function flush(): Promise<boolean> {
  clearTimeout(timer);
  if (conflict) return false;
  if (saving) return saving;
  saving = writeChanges();
  try { return await saving; } finally { saving = undefined; }
}
function updateList(draft: DraftSummary) {
  const item: DraftSummary = {id:draft.id,title:draft.title,slug:draft.slug,revision:draft.revision,updatedAt:draft.updatedAt,publication:draft.publication};
  const old = drafts.findIndex(x => x.id === item.id);
  if (old !== -1) drafts[old] = item; else drafts.unshift(item);
  drawList();
}
function drawList() {
  const nav = clear(el('draft-list'));
  for (const item of drafts) {
    const entry = button(item.title || '未命名文章', tryAction(() => openDraft(item.id)));
    if (item.id === current?.id) entry.setAttribute('aria-current','page');
    nav.append(entry);
  }
}
function replaceDraft(draft: Draft, assets: Media[]) {
  current = draft; media = assets; lastSaved = editableValues(draft);
  saved = 0; modified = 0; conflict = false;
  el('welcome').hidden = true; el('empty').hidden = true; el('editor').hidden = false;
  el('retry-save').hidden = true; el('resolve-conflict').hidden = true;
  el<HTMLDetailsElement>('source-review').open = false;
  for (const key of metadataIds) input(key).value = key === 'tags' ? draft.tags.join('，') : draft[key];
  editor.load(draft.id,draft.body);
  status('已保存'); updateList(draft); renderSource(); refreshChecks(); publication(draft.publication);
  const url = new URL(location.href); url.searchParams.set('draft', draft.id);
  history.replaceState(null,'',url);
}
async function openDraft(id: string, discard = false) {
  if (submitting || (!discard && !await flush())) return;
  const selection = ++selectionRequest;
  loading = true;
  const gen = modified;
  try {
    const [result, assets] = await Promise.all([
      api.request<{draft: Draft}>(draftPath(id)), api.request<{media: Media[]}>(draftPath(id)+'/media'),
    ]);
    if (selection !== selectionRequest) return;
    if (!discard && modified !== gen) {
      if (!await flush()) return;
      if (current?.id === id) return;
    }
    replaceDraft(result.draft,assets.media);
  } finally { if (selection === selectionRequest) loading = false; }
}

function setField(key: Field) {
  if (!current) return;
  const val = input(key).value;
  if (key === 'tags') current.tags = val.split(/[,，]/).map(t => t.trim()).filter(Boolean);
  else if (key === 'kind') current.kind = val === 'journal' ? 'journal' : 'knowledge';
  else current[key] = val;
  changed();
}
for (const key of metadataIds) input(key).addEventListener('input', () => setField(key));
el('renew-session').addEventListener('click', () => window.open('/auth/login','_blank','noopener,noreferrer'));
el('retry-save').addEventListener('click',tryAction(async () => {
  if (!el('renew-session').hidden) {
    const session = await api.request<{authenticated:boolean;csrfToken?:string}>('/api/session');
    if (!session.authenticated) { notify('请先在新窗口登录，再回来重试。'); return; }
    api.csrfToken = session.csrfToken || '';
  }
  await flush();
}));
el('resolve-conflict').addEventListener('click', () => el<HTMLDialogElement>('conflict-dialog').showModal());
el('keep-local').addEventListener('click', () => el<HTMLDialogElement>('conflict-dialog').close());
el('download-local').addEventListener('click', () => {
  if (!current) return;
  const file = new Blob([JSON.stringify(current,null,2)],{type:'application/json'});
  const href = URL.createObjectURL(file); const link = make('a');
  link.href = href; link.download = (current.slug || '草稿') + '-本机草稿.json'; link.click();
  setTimeout(() => URL.revokeObjectURL(href),1000);
});
el('reload-draft').addEventListener('click',tryAction(async () => {
  if (!current) return;
  await openDraft(current.id,true); el<HTMLDialogElement>('conflict-dialog').close(); notify('');
}));
el('new-draft').addEventListener('click',tryAction(async () => {
  if (loading || !await flush()) return;
  const add = el<HTMLButtonElement>('new-draft'); add.disabled = true;
  try {
    const slug = 'draft-' + crypto.randomUUID().slice(0,8);
    const { draft } = await api.request<{draft: Draft}>('/api/drafts','POST',{title:'未命名文章',slug,summary:'',date:dateToday(),
      kind:'knowledge',tags:[],body:'',sourceBody:'',sourceKey:''});
    updateList(draft); await openDraft(draft.id); input('title').focus(); input('title').select();
  } finally { add.disabled = false; }
}));

function refreshChecks() {
  if (!current) return;
  const { wiki, mediaPaths } = inspectMarkdown(current.body);
  const pane = clear(el('checks'));
  const used = media.filter(asset => mediaPaths.has(asset.url));
  pane.append(make('p', used.length ? '正文引用 ' + used.length + ' 个附件' : '正文尚未引用附件'));
  for (const asset of used) pane.append(make('p', asset.name));
  for (const ref of wiki) {
    pane.append(button('定位私人链接：' + ref.label, () => { editor.locate(ref.start,ref.end); }));
  }
  if (wiki.length) pane.append(make('p','发布前请把这些链接改为公开文字、正式网址，或从正文中删去。'));
}
el('asset-review').addEventListener('toggle', refreshChecks);

function renderSource() {
  const details = el<HTMLDetailsElement>('source-review');
  details.hidden = current?.pendingSourceBody == null;
  if (!current || details.hidden) return;
  const incoming = current.pendingSourceBody!;
  const snapshot = current.body;
  const section = clear(el('changes'));
  const preview = make('details'); preview.append(make('summary','查看新原稿全文'),make('pre',incoming));
  const title = current.pendingSourceTitle;
  const chooseTitle = document.createElement('input'); chooseTitle.type = 'checkbox';
  if (title && title !== current.title) {
    const label = make('label'); label.append(chooseTitle,document.createTextNode('采用新标题「' + title + '」'));
    section.append(label);
  }
  try {
    const changes = sourceChanges(current.sourceBody || '',incoming,snapshot);
    const inputs = changes.map((change,i) => {
      const wrapper = make('div'); wrapper.className = 'source-change';
      const choice = make('input'); choice.type = 'checkbox'; choice.disabled = change.conflict;
      const label = make('label'); label.append(choice,document.createTextNode('采用第 ' + (i+1) + ' 处更新'));
      wrapper.append(label,make('small','原稿旧版'),make('pre',change.before || '（新增）'),make('small','此次原稿'),make('pre',change.after || '（删除）'));
      if (change.conflict) wrapper.append(make('p','发布稿对应位置也已修改，请在正文中手动合并需要的文字。'));
      section.append(wrapper); return choice;
    });
    if (!changes.length) section.append(make('p','正文与上次收到的原稿相同。'));
    sourceChoice = () => {
      if (!current) return;
      if (snapshot !== current.body) { renderSource(); notify('正文刚刚改变，请重新核对本次差异。'); return; }
      current.body = applySourceChanges(snapshot,changes.filter((_,i) => inputs[i]!.checked));
      if (chooseTitle.checked && title) { current.title = title; input('title').value = title; }
      current.sourceBody = incoming; current.pendingSourceBody = null; current.pendingSourceTitle = null;
      editor.load(current.id,current.body); changed(); details.hidden = true; void flush();
    };
  } catch (error) {
    section.append(make('p',describe(error)));
    sourceChoice = () => {
      if (!current) return;
      current.sourceBody = incoming; current.pendingSourceBody = null; current.pendingSourceTitle = null;
      changed(); details.hidden = true; void flush();
    };
  }
  section.append(preview,make('p','确认后保留未勾选部分的发布稿内容，新原稿将作为下一次比对的基准。'));
}
el('source-review').addEventListener('toggle', () => { if (el<HTMLDetailsElement>('source-review').open) renderSource(); });
el('apply-changes').addEventListener('click', () => { try { sourceChoice(); } catch (error) { notify(describe(error)); } });

async function uploadImage(file: File) {
  if (!current) return;
  const id = current.id;
  notify('正在上传图片…');
  const result = await api.request<{media: Media}>(draftPath(id)+'/media','POST',file,{
    'Content-Type':file.type, 'X-Filename':encodeURIComponent(file.name || '图片'),
  });
  if (current?.id !== id) return;
  if (!media.some(asset => asset.id === result.media.id)) media.push(result.media);
  const alt = result.media.name.replace(/[\[\]\\\n]/g,' ');
  editor.insertMarkdown('![' + alt + '](' + result.media.url + ')');
  notify(''); refreshChecks();
}
el('add-image').addEventListener('click', () => input('image-file').click());
input('image-file').addEventListener('change',tryAction(async () => {
  const file = input('image-file').files?.[0]; input('image-file').value = ''; if (file) await uploadImage(file);
}));
el('editor').addEventListener('paste', event => {
  const file = Array.from(event.clipboardData?.files || []).find(item => item.type.startsWith('image/'));
  if (file) { event.preventDefault(); void uploadImage(file).catch(error => notify(describe(error))); }
});

function publication(value: Publication | undefined) {
  clearTimeout(publicationTimer);
  const block = clear(el('publication-status'));
  input('slug').readOnly = !!value?.sha;
  if (!current || !value || value.status === 'none') return;
  const pending = value.status === 'pending' || value.status === 'submitting';
  const choices = {submitting:'正在提交发布…',pending:'已提交，等待网站部署。',live:'已上线。',failed:'发布失败。'};
  const hasNewEdits = value.revision != null && current.revision > value.revision;
  block.append(make('span',value.status === 'live' && hasNewEdits ? '上一版已上线，当前修改保存在私稿中。' : choices[value.status] ?? ''));
  if (value.status === 'failed' && value.error) block.append(make('p',value.error));
  if (value.status === 'live' && value.url && /^https?:\/\//.test(value.url)) {
    const link = make('a','查看公开文章 ↗'); link.href = value.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; block.append(link);
  }
  const id = current.id;
  if (pending) {
    const poll = async () => {
      if (current?.id !== id) return;
      try {
        const result = await api.request<{publication:Publication}>(draftPath(id)+'/publication');
        if (current?.id === id) { current.publication = result.publication; publication(result.publication); }
      } catch { if (current?.id === id) publicationTimer = window.setTimeout(poll,10_000); }
    };
    publicationTimer = window.setTimeout(poll,4_000);
  }
}

el('publish').addEventListener('click',tryAction(async () => {
  if (!current || loading || !await flush()) return;
  if (['pending','submitting'].includes(current.publication?.status)) { notify('当前版本正在发布，请等待部署结果。'); return; }
  const issues = inspectMarkdown(current.body);
  if (issues.wiki.length) {
    refreshChecks(); el<HTMLDetailsElement>('asset-review').open = true;
    editor.locate(issues.wiki[0]!.start,issues.wiki[0]!.end);
    notify('请先处理正文中的私人链接。'); return;
  }
  if (!current.title.trim() || !current.body.trim() || !current.summary.trim() || !current.slug.trim() || !current.date) {
    el<HTMLDetailsElement>('metadata').open = true; notify('请补全标题、摘要、日期、网址标识和正文。'); return;
  }
  const list = clear(el('publish-files')); const used = media.filter(asset => issues.mediaPaths.has(asset.url));
  if (!used.length) list.append(make('p','本次没有图片附件。'));
  for (const asset of used) list.append(make('p',asset.name));
  el('publish-name').textContent = current.title + ' · /notes/' + current.slug + '/';
  publishingRevision = current.revision;
  el<HTMLDialogElement>('publish-dialog').showModal();
}));
el('cancel-publish').addEventListener('click', () => el<HTMLDialogElement>('publish-dialog').close());
el('confirm-publish').addEventListener('click',tryAction(async () => {
  if (!current || submitting) return;
  const dialog = el<HTMLDialogElement>('publish-dialog'); dialog.close();
  if (!await flush() || current.revision !== publishingRevision) { notify('版本已更新，请重新核对后发布。'); return; }
  const id = current.id; const used = inspectMarkdown(current.body).mediaPaths;
  submitting = true; el<HTMLButtonElement>('publish').disabled = true;
  try {
    const result = await api.request<{publication:Publication}>(draftPath(id)+'/publish','POST',{
      revision: current.revision, mediaIds:media.filter(asset => used.has(asset.url)).map(asset => asset.id),
    });
    if (current?.id === id) { current.publication = result.publication; publication(result.publication); }
  } finally { submitting = false; el<HTMLButtonElement>('publish').disabled = false; }
}));

async function showDevices() {
  const { devices } = await api.request<{devices:{id:string;name:string}[]}>('/api/devices');
  const list = clear(el('device-list'));
  for (const device of devices) {
    const row = make('p', device.name + ' '); row.append(button('撤销连接',tryAction(async () => {
      if (!confirm('撤销「' + device.name + '」的导入凭证？')) return;
      await api.request('/api/devices/'+encodeURIComponent(device.id),'DELETE'); await showDevices();
    }))); list.append(row);
  }
}
el('devices').addEventListener('toggle',tryAction(async () => {
  if (el<HTMLDetailsElement>('devices').open) await showDevices();
  else { input('device-token').value = ''; input('device-token').type = 'password'; el('device-result').hidden = true; }
}));
el('create-device').addEventListener('click',tryAction(async () => {
  const name = input('device-name').value.trim();
  if (!name) { input('device-name').focus(); notify('请为这台设备起个名字。'); return; }
  const result = await api.request<{token:string;importUrl:string}>('/api/devices','POST',{name});
  input('import-url').value = result.importUrl; input('device-token').value = result.token;
  el('device-result').hidden = false; input('device-name').value = ''; await showDevices();
}));
el('copy-token').addEventListener('click',tryAction(async () => {
  try { await navigator.clipboard.writeText(input('device-token').value); notify('凭证已复制。'); }
  catch { input('device-token').type = 'text'; input('device-token').select(); notify('请手动复制此凭证。'); }
}));
el('hide-token').addEventListener('click', () => { input('device-token').value = ''; input('device-token').type = 'password'; el('device-result').hidden = true; });

async function start() {
  const configured = el('author').dataset.origin;
  if (configured) {
    const target = new URL(configured);
    if (target.origin !== location.origin) {
      if (target.protocol !== 'https:' && !['localhost','127.0.0.1'].includes(target.hostname)) throw new Error('作者入口地址配置有误。');
      target.pathname = '/author/'; target.search = '';
      const id = new URL(location.href).searchParams.get('draft'); if (id) target.searchParams.set('draft',id);
      location.replace(target.href); return;
    }
  }
  const session = await api.request<{authenticated:boolean;csrfToken?:string}>('/api/session');
  el('reconnect').hidden = true;
  if (!session.authenticated) {
    el('welcome-status').textContent = '登录后继续编辑你的私密草稿。'; el('login').hidden = false;
    const requested = new URL(location.href).searchParams.get('draft');
    if (requested) sessionStorage.setItem('author-requested-draft',requested);
    return;
  }
  api.csrfToken = session.csrfToken || '';
  const result = await api.request<{drafts:DraftSummary[]}>('/api/drafts');
  drafts = result.drafts;
  el('welcome').hidden = true; el('studio').hidden = false; el('signout').hidden = false;
  drawList();
  const requested = new URL(location.href).searchParams.get('draft') || sessionStorage.getItem('author-requested-draft');
  sessionStorage.removeItem('author-requested-draft');
  if (requested) await openDraft(requested); else if (drafts[0]) await openDraft(drafts[0].id);
}
function connect() {
  start().catch(error => {
    if (!el('studio').hidden) { notify(describe(error)); return; }
    el('welcome-status').textContent = describe(error); el('reconnect').hidden = false; el('login').hidden = true;
  });
}
el('login').addEventListener('click', () => location.assign('/auth/login'));
el('reconnect').addEventListener('click',connect);
el('signout').addEventListener('click',tryAction(async () => {
  if (!await flush()) return;
  await api.request('/api/logout','POST',{}); location.replace(location.pathname);
}));
window.addEventListener('beforeunload', event => { if (modified > saved) { event.preventDefault(); } });
window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && modified > saved) void flush(); });
connect();
