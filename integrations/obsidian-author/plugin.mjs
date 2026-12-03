import { Plugin, PluginSettingTab, Setting, Notice, TFile, normalizePath, requestUrl, MarkdownView } from 'obsidian';
import { authorOrigin, prepareImport } from './import-note.mjs';

async function secretId(origin) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(origin));
  return 'evan-site-import-' + [...new Uint8Array(digest)].slice(0, 12).map(n => n.toString(16).padStart(2, '0')).join('');
}

class AuthorSettings extends PluginSettingTab {
  constructor(plugin) { super(plugin.app, plugin); this.plugin = plugin; }
  display() {
    const { containerEl, plugin } = this;
    containerEl.empty();
    let address = plugin.settings.origin;
    let enteredToken = '';
    new Setting(containerEl).setName('作者后台地址').setDesc('填写已配对的网站后台地址。')
      .addText(text => text.setValue(address).setPlaceholder('https://…').onChange(v => { address = v; }));
    new Setting(containerEl).setName('设备导入凭证').setDesc('在作者后台生成。留空可沿用这个地址已有的凭证。')
      .addText(text => {
        text.inputEl.type = 'password';
        text.inputEl.autocomplete = 'off';
        text.onChange(v => { enteredToken = v.trim(); });
      });
    new Setting(containerEl).addButton(button => button.setButtonText('保存连接').setCta().onClick(async () => {
      try {
        const origin = authorOrigin(address);
        if (enteredToken) plugin.app.secretStorage.setSecret(await secretId(origin), enteredToken);
        plugin.settings.origin = origin;
        await plugin.saveData(plugin.settings);
        this.display();
        new Notice('作者后台连接已保存。');
      } catch (err) { new Notice(err.message || '保存失败'); }
    }));
  }
}

export default class SiteDrafts extends Plugin {
  async onload() {
    const settings = (await this.loadData()) || {};
    this.settings = { origin: settings.origin || '', notes: Object.assign(Object.create(null), settings.notes || {}) };
    this.addSettingTab(new AuthorSettings(this));
    this.addCommand({ id: 'send-note', name: '送到网站草稿', checkCallback: checking => {
      const active = this.app.workspace.getActiveFile();
      if (!(active instanceof TFile) || active.extension !== 'md') return false;
      if (!checking) void this.send(active);
      return true;
    }});
    this.registerEvent(this.app.vault.on('rename', async (file, previous) => {
      const notes = this.settings.notes;
      let changed = false;
      for (const path of Object.keys(notes)) {
        if (path !== previous && !path.startsWith(previous + '/')) continue;
        notes[normalizePath(file.path + path.slice(previous.length))] = notes[path];
        delete notes[path];
        changed = true;
      }
      if (changed) await this.saveData(this.settings);
    }));
    this.registerEvent(this.app.vault.on('delete', async file => {
      if (Object.hasOwn(this.settings.notes, file.path)) {
        delete this.settings.notes[file.path]; await this.saveData(this.settings);
      }
    }));
  }

  async send(file) {
    if (this.sending) { new Notice('正在发送当前笔记。'); return; }
    this.sending = true;
    try {
      if (!this.settings.origin) throw new Error('请先在插件设置中连接网站作者后台。');
      const origin = authorOrigin(this.settings.origin);
      const token = this.app.secretStorage.getSecret(await secretId(origin));
      if (!token) throw new Error('请在作者后台生成设备导入凭证，然后在插件设置中保存连接。');
      const notes = this.settings.notes;
      if (!notes[file.path]) {
        notes[file.path] = crypto.randomUUID();
        await this.saveData(this.settings);
      }
      const active = this.app.workspace.getActiveViewOfType(MarkdownView);
      const source = active?.file === file ? active.editor.getValue() : await this.app.vault.read(file);
      const form = await prepareImport({
        source, file, metadata: this.app.metadataCache.getFileCache(file), sourceKey: notes[file.path],
        resolveImage: (link, path) => this.app.metadataCache.getFirstLinkpathDest(link, path),
        readImage: image => this.app.vault.readBinary(image),
      });
      // Let the browser serialize multipart boundaries, then Obsidian sends the exact bytes.
      const data = new Response(form);
      const result = await requestUrl({ url: origin + '/api/import', method: 'POST',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': data.headers.get('Content-Type') },
        body: await data.arrayBuffer(), throw: false });
      if (result.status !== 200 && result.status !== 201) {
        let reason = '';
        try { reason = result.json.message || result.json.error?.message || ''; } catch { /* non-JSON response */ }
        throw new Error(reason || '导入失败（HTTP ' + result.status + '）。请检查连接和凭证。');
      }
      const { draftId } = result.json;
      if (typeof draftId !== 'string' || !draftId) throw new Error('后台响应缺少草稿编号。');
      new Notice('已送到私密草稿。');
      window.open(origin + '/author/?draft=' + encodeURIComponent(draftId), '_blank', 'noopener,noreferrer');
    } catch (err) { new Notice(err.message || '发送失败。', 7000); }
    finally { this.sending = false; }
  }
}
