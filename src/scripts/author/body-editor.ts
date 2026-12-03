import katex from 'katex';
import { renderMarkdown, renderDiagrams } from './markdown';

type Mode = 'write' | 'source' | 'preview';
const templates = [
  ['分式', '\\frac{a}{b}', 'a'], ['矩阵', '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', 'a'],
  ['上标', 'x^{n}', 'x'], ['下标', 'x_{i}', 'x'],
] as const;

export class BodyEditor {
  private mode: Mode = 'write';
  private draftId = '';
  private body = '';
  private active?: { start: number; end: number; delta: number; input: HTMLTextAreaElement; formula: boolean };
  private live = document.querySelector<HTMLElement>('#live-body')!;
  private raw = document.querySelector<HTMLTextAreaElement>('#raw-body')!;

  constructor(private change: (text: string) => void) {
    this.raw.addEventListener('input', () => this.update(this.raw.value));
    this.live.addEventListener('click', event => {
      if (this.mode !== 'write' || !(event.target instanceof Element) || event.target.closest('.author-inline-editor')) return;
      const wiki = event.target.closest<HTMLElement>('[data-wiki-start]');
      if (wiki) {
        event.preventDefault(); this.locate(this.mapOffset(Number(wiki.dataset.wikiStart)),this.mapOffset(Number(wiki.dataset.wikiEnd))); return;
      }
      const formula = event.target.closest<HTMLElement>('[data-math-start]');
      const block = event.target.closest<HTMLElement>('[data-start]');
      if (!formula && !block) return;
      event.preventDefault();
      if (formula) this.editFormula(formula);
      else if (block) this.editBlock(block);
    });
    this.live.addEventListener('keydown', event => {
      if (this.mode !== 'write' || !['Enter',' '].includes(event.key) || !(event.target instanceof HTMLElement)) return;
      if (event.target.matches('[data-math-start], [data-start]')) {
        event.preventDefault(); event.target.click();
      }
    });
    document.querySelectorAll<HTMLButtonElement>('[data-mode]').forEach(button =>
      button.addEventListener('click', () => this.switchMode(button.dataset.mode as Mode)));
    document.querySelector('#add-paragraph')!.addEventListener('click', () => {
      const at = this.body.length;
      this.update(this.body + (at ? '\n\n' : ''));
      this.refresh();
      this.openBlock(this.body.length, this.body.length);
    });
    document.querySelector('#add-math')!.addEventListener('click', () => this.insertFormula());
  }

  load(id: string, text: string) {
    this.draftId = id; this.body = text;
    this.refresh();
  }
  private update(text: string) { this.body = text; this.change(text); }
  private switchMode(mode: Mode) { this.mode = mode; this.refresh(); }
  private refresh() {
    this.active = undefined;
    this.raw.hidden = this.mode !== 'source'; this.live.hidden = this.mode === 'source';
    document.querySelector<HTMLElement>('#add-paragraph')!.hidden = this.mode !== 'write';
    for (const el of document.querySelectorAll<HTMLElement>('#add-math, #add-image')) el.hidden = this.mode === 'preview';
    for (const el of document.querySelectorAll<HTMLElement>('[data-mode]')) el.setAttribute('aria-pressed', String(el.dataset.mode === this.mode));
    if (this.mode === 'source') { this.raw.value = this.body; return; }
    renderMarkdown(this.live, this.body, '/api/drafts/' + encodeURIComponent(this.draftId) + '/media/', this.mode === 'write');
    if (this.mode === 'preview') void renderDiagrams(this.live).catch(() => {});
    if (this.mode === 'write') {
      this.live.querySelectorAll<HTMLElement>('[data-start]').forEach(el => {
        if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
      });
      if (!this.body.trim()) {
        const start = document.createElement('button');
        start.textContent = '开始写正文';
        start.addEventListener('click', () => this.openBlock(0, this.body.length));
        this.live.append(start);
      }
    }
  }
  private mapOffset(offset: number) {
    return this.active && offset >= this.active.end ? offset + this.active.delta : offset;
  }
  private anchor(start: number, end: number, input: HTMLTextAreaElement, formula: boolean, wrap: (v: string) => string) {
    const original = this.body;
    const active = { start, end, delta: 0, input, formula };
    this.active = active;
    const apply = () => {
      const edited = wrap(input.value);
      active.delta = edited.length - (end - start);
      this.update(original.slice(0,start) + edited + original.slice(end));
    };
    input.addEventListener('input', apply);
    input.addEventListener('keydown', event => {
      if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
        event.preventDefault(); this.finished(start);
      }
    });
  }
  private finished(start: number) {
    this.refresh();
    (this.live.querySelector<HTMLElement>('[data-math-start="' + start + '"], [data-start="' + start + '"]')
      ?? document.querySelector<HTMLElement>('#add-paragraph'))?.focus({ preventScroll: true });
  }
  private doneButton(start: number) {
    const done = document.createElement('button');
    done.type = 'button'; done.textContent = '完成编辑';
    done.addEventListener('click', () => this.finished(start));
    return done;
  }
  private editBlock(node: HTMLElement) {
    const start = this.mapOffset(Number(node.dataset.start));
    const end = this.mapOffset(Number(node.dataset.end));
    this.refresh();
    this.openBlock(start, end);
  }
  private openBlock(start: number, end: number) {
    const el = this.live.querySelector<HTMLElement>('[data-start="' + start + '"]');
    const wrap = document.createElement('div'); wrap.className = 'author-inline-editor';
    const input = document.createElement('textarea');
    input.setAttribute('aria-label','编辑当前段落'); input.value = this.body.slice(start,end);
    input.rows = Math.min(18, Math.max(3, input.value.split('\n').length + 1));
    wrap.append(input,this.doneButton(start));
    if (el) el.replaceWith(wrap); else { if (!this.body.trim()) this.live.replaceChildren(); this.live.append(wrap); }
    this.anchor(start,end,input,false, text => text);
    input.focus({ preventScroll: true });
    input.setSelectionRange(input.value.length,input.value.length);
  }
  private editFormula(node: HTMLElement) {
    const start = this.mapOffset(Number(node.dataset.mathStart));
    const end = this.mapOffset(Number(node.dataset.mathEnd));
    const value = node.dataset.tex ?? '';
    const display = node.dataset.display === 'block';
    this.refresh();
    this.openFormula(start,end,value,display);
  }
  private openFormula(start: number, end: number, value: string, display: boolean) {
    const shell = document.createElement('span');
    shell.className = 'author-inline-editor author-formula-editor';
    const input = document.createElement('textarea');
    input.setAttribute('aria-label','LaTeX 公式'); input.rows = display ? 3 : 2; input.value = value;
    const types = document.createElement('span'); types.className = 'formula-templates';
    const result = document.createElement('span'); result.className = 'formula-result';
    for (const [label, template, first] of templates) {
      const button = document.createElement('button'); button.type = 'button'; button.textContent = label;
      button.addEventListener('click', () => {
        const left = input.selectionStart;
        const right = input.selectionEnd;
        input.setRangeText(template,left,right,'end');
        const firstIndex = first === 'x' ? 0 : template.lastIndexOf('a', template.indexOf('&') < 0 ? template.length : template.indexOf('&'));
        const caret = left + Math.max(0, firstIndex);
        input.focus(); input.setSelectionRange(caret,caret + 1);
        input.dispatchEvent(new Event('input'));
      });
      types.append(button);
    }
    const paint = () => katex.render(input.value,result,{displayMode:display,throwOnError:false,trust:false});
    input.addEventListener('input', paint); paint();
    shell.append(input,result,types,this.doneButton(start));
    const current = this.live.querySelector('[data-math-start="' + start + '"]');
    if (current) current.replaceWith(shell); else this.live.append(shell);
    this.anchor(start,end,input,true,tex => display ? '$$\n' + tex + '\n$$' : '$' + tex + '$');
    input.focus(); input.select();
  }

  private selection() {
    if (this.mode === 'source') return [this.raw.selectionStart, this.raw.selectionEnd] as const;
    if (this.active && !this.active.formula) {
      return [this.active.start + this.active.input.selectionStart, this.active.start + this.active.input.selectionEnd] as const;
    }
    return [this.body.length, this.body.length] as const;
  }
  private insertFormula() {
    const [left,right] = this.selection();
    const value = this.body.slice(left,right) || 'x';
    const display = (!this.body.slice(0,left).trim() || this.body.slice(0,left).endsWith('\n')) && !value.includes('$');
    const formula = display ? '$$\n' + value + '\n$$' : '$' + value + '$';
    this.update(this.body.slice(0,left) + formula + this.body.slice(right));
    this.mode = 'write'; this.refresh(); this.openFormula(left,left+formula.length,value,display);
  }
  insertMarkdown(markdown: string) {
    const [left,right] = this.selection();
    const prefix = left > 0 && !this.body.slice(0,left).endsWith('\n') ? '\n\n' : '';
    this.update(this.body.slice(0,left) + prefix + markdown + '\n\n' + this.body.slice(right));
    this.refresh();
  }
  locate(start: number, end: number) {
    this.switchMode('source'); this.raw.focus(); this.raw.setSelectionRange(start,end);
  }
}
