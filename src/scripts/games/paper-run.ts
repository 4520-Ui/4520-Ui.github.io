import { canvasContext, ignoreGameKey } from './runtime';
import { jumpRunner, newRunner, readRunnerBest, runnerScene, RUNNER, stepRunner, type RunnerObstacle, type RunnerScene, type RunnerState } from './runner-physics';

const STORAGE_KEY = 'leo.paper-run.v1';

export function definePaperRun(): void {
  if (customElements.get('leo-paper-run')) return;
  customElements.define('leo-paper-run', class extends HTMLElement {
    private events = new AbortController();
    private canvas!: HTMLCanvasElement;
    private context: CanvasRenderingContext2D | null = null;
    private world!: RunnerState;
    private sprite = new Image();
    private best = 0;
    private animation = 0;
    private previous = 0;
    private reducedMotion = false;
    private viewObserver?: IntersectionObserver;
    private sizeObserver?: ResizeObserver;
    private menuObserver?: MutationObserver;
    private pickupUntil = 0;
    private sceneNoticeUntil = 0;
    private lastScene: RunnerScene = 'margin';

    connectedCallback(): void {
      this.events = new AbortController();
      const { signal } = this.events;
      this.canvas = this.querySelector('canvas')!;
      const motion = matchMedia('(prefers-reduced-motion: reduce)');
      this.reducedMotion = motion.matches;
      motion.addEventListener('change', event => { this.reducedMotion = event.matches; this.draw(); }, { signal });
      try { this.best = readRunnerBest(localStorage.getItem(STORAGE_KEY)); } catch { this.best = 0; }
      this.querySelector('[data-best]')!.textContent = String(this.best);
      this.querySelector('[data-chapter]')!.textContent = '1';
      this.sprite.addEventListener('load', () => this.draw(), { signal });
      if (this.dataset.sprite) this.sprite.src = this.dataset.sprite;
      this.resize();
      if (!this.context) {
        this.say('这个浏览器暂不支持画布游戏，可以继续阅读网站内容。');
        this.querySelector<HTMLButtonElement>('[data-start]')!.disabled = true;
        return;
      }
      this.querySelector('[data-start]')?.addEventListener('click', () => this.start(), { signal });
      this.querySelector('[data-restart]')?.addEventListener('click', () => this.restart(), { signal });
      this.querySelector('[data-jump]')?.addEventListener('click', () => this.jump(), { signal });
      this.querySelector('[data-pause]')?.addEventListener('click', () => this.pause('已暂停，准备好再继续。'), { signal });
      this.canvas.addEventListener('keydown', this.keyDown, { signal });
      this.canvas.addEventListener('pointerdown', event => {
        if (this.dataset.state !== 'playing' || document.body.classList.contains('menu-open')) return;
        event.preventDefault();
        this.canvas.focus({ preventScroll: true });
        this.jump();
      }, { signal });
      window.addEventListener('blur', () => this.pause('离开窗口，跑酷已暂停。'), { signal });
      document.addEventListener('visibilitychange', () => { if (document.hidden) this.pause('页面已隐藏，跑酷已暂停。'); }, { signal });
      document.addEventListener('pointerdown', event => {
        if (!this.contains(event.target as Node)) this.pause('已暂停，随时回来继续。');
      }, { signal });
      this.addEventListener('focusout', () => {
        // Wait until focus has reached its next target so moving between game controls is safe.
        queueMicrotask(() => { if (!this.contains(document.activeElement)) this.pause('焦点离开游戏，已暂停。'); });
      }, { signal });
      this.viewObserver = new IntersectionObserver(entries => {
        if (!entries[0]?.isIntersecting) this.pause('书页离开画面，跑酷已暂停。');
      }, { threshold: .1 });
      this.viewObserver.observe(this.canvas);
      this.sizeObserver = new ResizeObserver(() => this.resize());
      this.sizeObserver.observe(this.canvas);
      this.menuObserver = new MutationObserver(() => {
        if (document.body.classList.contains('menu-open')) this.pause('导航已打开，跑酷已暂停。');
      });
      this.menuObserver.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    }

    disconnectedCallback(): void {
      this.events.abort();
      cancelAnimationFrame(this.animation);
      this.viewObserver?.disconnect();
      this.sizeObserver?.disconnect();
      this.menuObserver?.disconnect();
    }

    private resize(): void {
      const width = Math.max(320, Math.round(this.canvas.clientWidth));
      const height = Math.round(this.canvas.clientHeight) || 320;
      if (this.world?.width === width && this.world.height === height) return;
      this.pause('画面尺寸改变，跑酷已暂停。');
      const fresh = newRunner(width, height);
      if (this.world) {
        const scale = width / this.world.width;
        this.world = {
          ...this.world, width, height, playerX: fresh.playerX,
          obstacles: this.world.obstacles.map(obstacle => ({ ...obstacle, x: fresh.playerX + (obstacle.x - this.world.playerX) * scale })),
          inspirations: this.world.inspirations.map(star => ({ ...star, x: fresh.playerX + (star.x - this.world.playerX) * scale })),
        };
      } else this.world = fresh;
      this.context = canvasContext(this.canvas, width, height);
      this.draw();
    }

    private keyDown = (event: KeyboardEvent): void => {
      if (ignoreGameKey(event) || event.target !== this.canvas) return;
      if (event.code === 'Escape' && this.dataset.state === 'playing') {
        event.preventDefault();
        this.pause('已暂停，准备好再继续。');
      } else if (event.code === 'Space' && this.dataset.state === 'playing') {
        event.preventDefault();
        if (!event.repeat) this.jump();
      }
    };

    private start(): void {
      if (this.dataset.state === 'playing' || document.hidden || document.body.classList.contains('menu-open') || !this.context) return;
      if (this.world.over) this.world = newRunner(this.world.width, this.world.height);
      this.lastScene = runnerScene(this.world.elapsed);
      this.sceneNoticeUntil = 0;
      this.setState('playing');
      this.canvas.focus({ preventScroll: true });
      this.say('开始跑酷！空格或点按画面跳跃，收集灵感。');
      this.previous = performance.now();
      cancelAnimationFrame(this.animation);
      this.animation = requestAnimationFrame(this.frame);
    }

    private restart(): void {
      cancelAnimationFrame(this.animation);
      this.world = newRunner(this.world.width, this.world.height);
      this.pickupUntil = 0;
      this.sceneNoticeUntil = 0;
      this.setState('idle');
      this.draw();
      this.start();
    }

    private jump(): void {
      if (this.dataset.state !== 'playing') return;
      this.world = jumpRunner(this.world);
      this.updateJumpState();
    }

    private pause(message: string): void {
      if (this.dataset.state !== 'playing') return;
      cancelAnimationFrame(this.animation);
      this.setState('paused');
      this.say(message);
      this.draw();
    }

    private finish(): void {
      const previousBest = this.best;
      this.best = Math.max(this.best, this.world.score);
      let saved = true;
      if (this.best > previousBest) {
        try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ best: this.best })); } catch { saved = false; }
      }
      this.querySelector('[data-best]')!.textContent = String(this.best);
      this.setState('over');
      this.querySelector('[data-overlay-kicker]')!.textContent = this.best > previousBest ? '新的个人纪录' : '喘口气，再出发';
      this.querySelector('[data-overlay-title]')!.textContent = `这一页，跑了 ${this.world.score} 分。`;
      this.querySelector('[data-overlay-description]')!.textContent = `收集 ${this.world.collected} 颗灵感 · 本机最佳 ${this.best} 分`;
      this.say(`本局 ${this.world.score} 分，最佳 ${this.best} 分。${saved ? '点击再跑一次重新出发。' : '浏览器未允许保存纪录，本次游戏仍可继续。'}`);
    }

    private setState(state: 'idle' | 'playing' | 'paused' | 'over'): void {
      this.dataset.state = state;
      this.updateJumpState();
      this.querySelector<HTMLElement>('[data-overlay]')!.hidden = state === 'playing';
      this.querySelector<HTMLButtonElement>('[data-start]')!.hidden = state === 'over';
      this.querySelector<HTMLButtonElement>('[data-restart]')!.hidden = state !== 'over';
      this.querySelector<HTMLButtonElement>('[data-pause]')!.disabled = state !== 'playing';
      this.querySelector<HTMLButtonElement>('[data-jump]')!.disabled = state !== 'playing';
      this.querySelector('[data-start-label]')!.textContent = state === 'paused' ? '继续跑酷' : '开始跑酷';
      if (state === 'paused') {
        this.querySelector('[data-overlay-kicker]')!.textContent = '暂时停一页';
        this.querySelector('[data-overlay-title]')!.textContent = '好奇心，等你回来。';
        this.querySelector('[data-overlay-description]')!.textContent = '进度留在这里，准备好再继续。';
      }
    }

    private frame = (time: number): void => {
      if (this.dataset.state !== 'playing') return;
      const before = this.world.collected;
      this.world = stepRunner(this.world, Math.max(0, Math.min((time - this.previous) / 1000, .05)));
      this.previous = time;
      if (this.world.collected > before) this.pickupUntil = this.world.elapsed + .65;
      const scene = runnerScene(this.world.elapsed);
      if (scene !== this.lastScene) {
        this.lastScene = scene;
        this.sceneNoticeUntil = this.world.elapsed + 2.2;
        this.say(`翻到新的纸面：${this.sceneLabel(scene)}。继续找灵感。`);
      }
      this.draw();
      this.updateJumpState();
      if (this.world.over) { this.finish(); return; }
      this.animation = requestAnimationFrame(this.frame);
    };

    private updateJumpState(): void {
      const state = this.world.jumpHeight > .1 || this.world.velocity > 0 ? 'airborne' : 'grounded';
      this.dataset.jumpState = state;
      this.canvas.dataset.playerState = state;
    }

    private draw(): void {
      const ctx = this.context;
      if (!ctx || !this.world) return;
      const state = this.world;
      const ground = state.height - RUNNER.groundInset;
      const ink = '#154ea3', accent = '#ed7651';
      const scene = runnerScene(state.elapsed);
      const sceneInk = scene === 'night' ? '#5e3f78' : ink;
      const scenePaper = scene === 'library' ? '#f2eddc' : scene === 'night' ? '#eee7ef' : '#f7f2e8';
      ctx.clearRect(0, 0, state.width, state.height);
      ctx.fillStyle = scenePaper;
      ctx.fillRect(0, 0, state.width, state.height);
      ctx.fillStyle = scene === 'night' ? 'rgba(94,63,120,.12)' : scene === 'library' ? 'rgba(239,119,82,.08)' : 'rgba(23,79,163,.06)';
      ctx.beginPath(); ctx.arc(state.width * .82, 58, 86, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = sceneInk;
      ctx.font = '600 11px sans-serif';
      ctx.globalAlpha = .6;
      ctx.fillText(`${this.sceneLabel(scene)} / ${String(Math.floor(state.elapsed / 10) + 1).padStart(2, '0')}`, 24, 27);
      ctx.strokeStyle = ink;
      ctx.lineWidth = 1;
      ctx.globalAlpha = .13;
      for (let y = 52; y < ground - 30; y += 42) {
        ctx.beginPath(); ctx.moveTo(22, y); ctx.lineTo(state.width - 22, y); ctx.stroke();
      }
      ctx.globalAlpha = .7;
      ctx.beginPath(); ctx.moveTo(0, ground + 2); ctx.lineTo(state.width, ground + 2); ctx.stroke();
      ctx.globalAlpha = .22;
      const phase = state.distance % 120;
      for (let x = -phase; x < state.width; x += 120) {
        ctx.beginPath(); ctx.moveTo(x, ground + 11); ctx.lineTo(x + 34, ground + 11); ctx.stroke();
      }
      ctx.globalAlpha = 1;
      if (this.dataset.state === 'idle') {
        this.drawObstacle({ id: 0, x: state.width * .68, width: 34, height: 37, kind: 'book', used: false }, ground);
        this.drawObstacle({ id: 1, x: state.width * .86, width: 42, height: 18, kind: 'fold', used: false }, ground);
      }
      state.obstacles.forEach(obstacle => this.drawObstacle(obstacle, ground));
      state.inspirations.forEach(star => {
        ctx.save(); ctx.translate(star.x, ground - star.y);
        if (!this.reducedMotion) ctx.rotate(Math.sin(state.elapsed * 3 + star.id) * .15);
        ctx.fillStyle = accent; ctx.beginPath();
        ctx.moveTo(0, -11); ctx.lineTo(3, -3); ctx.lineTo(11, 0); ctx.lineTo(3, 3);
        ctx.lineTo(0, 11); ctx.lineTo(-3, 3); ctx.lineTo(-11, 0); ctx.lineTo(-3, -3); ctx.closePath(); ctx.fill(); ctx.restore();
      });
      if (!this.reducedMotion && this.dataset.state === 'playing' && state.jumpHeight === 0) {
        ctx.fillStyle = accent; ctx.globalAlpha = .4;
        for (let i = 0; i < 3; i++) {
          const x = state.playerX - 14 - i * 18 - state.distance % 18;
          ctx.fillRect(x, ground - 1 - i % 2 * 3, 7, 3);
        }
        ctx.globalAlpha = 1;
      }
      this.drawEditor(ground);
      if (this.sceneNoticeUntil > state.elapsed) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (this.sceneNoticeUntil - state.elapsed) / .6);
        ctx.fillStyle = accent;
        ctx.font = '700 16px sans-serif';
        ctx.fillText(`✦ ${this.sceneLabel(scene)} ✦`, state.width / 2 - 55, 55);
        ctx.restore();
      }
      if (state.elapsed < this.pickupUntil) {
        ctx.font = '600 17px sans-serif'; ctx.fillStyle = accent;
        ctx.fillText(`${this.pickupLabel(state.collected)} +25`, state.playerX + 42, ground - state.jumpHeight - 80);
      }
      const score = this.querySelector('[data-score]')!;
      if (score.textContent !== String(state.score)) score.textContent = String(state.score);
      const chapter = this.querySelector('[data-chapter]')!;
      const chapterValue = String(Math.floor(state.elapsed / 10) + 1);
      if (chapter.textContent !== chapterValue) chapter.textContent = chapterValue;
    }

    private drawEditor(ground: number): void {
      const ctx = this.context!;
      const state = this.world;
      const frame = state.over ? 3 : state.jumpHeight > .1 ? 2 : this.dataset.state === 'playing' && !this.reducedMotion ? Math.floor(state.elapsed * 8) % 2 : 0;
      const baseline = ground - state.jumpHeight + 5;
      if (this.sprite.complete && this.sprite.naturalWidth > 0) {
        const cell = this.sprite.naturalWidth / 4;
        const height = 104;
        const width = height * cell / this.sprite.naturalHeight;
        ctx.drawImage(this.sprite, frame * cell, 0, cell, this.sprite.naturalHeight,
          state.playerX + RUNNER.playerWidth / 2 - width / 2, baseline - height, width, height);
        return;
      }
      // A small line drawing keeps the game playable if the optional artwork cannot load.
      ctx.save(); ctx.translate(state.playerX + 14, baseline - 6);
      ctx.strokeStyle = '#154ea3'; ctx.fillStyle = '#ed7651'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, -39); ctx.lineTo(0, -17); ctx.lineTo(-13, -2); ctx.moveTo(0, -17); ctx.lineTo(13, -2);
      ctx.moveTo(-16, -28); ctx.lineTo(0, -35); ctx.lineTo(16, -24); ctx.stroke();
      ctx.beginPath(); ctx.arc(0, -56, 17, 0, Math.PI * 2); ctx.stroke();
      ctx.fillRect(-13, -64, 11, 7); ctx.fillRect(2, -64, 11, 7); ctx.restore();
    }

    private drawObstacle(obstacle: RunnerObstacle, ground: number): void {
      const ctx = this.context!;
      const { x, width, height, kind } = obstacle;
      ctx.save(); ctx.translate(x, ground);
      ctx.strokeStyle = '#154ea3'; ctx.lineWidth = 2;
      if (kind === 'fold') {
        ctx.fillStyle = 'rgba(237,118,81,.18)';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(width / 2, -height); ctx.lineTo(width, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(width / 2, -height); ctx.lineTo(width / 2 + 4, 0); ctx.stroke();
      } else if (kind === 'book') {
        ctx.fillStyle = '#f7f2e8'; ctx.fillRect(0, -height, width, height);
        ctx.strokeRect(0, -height, width, height);
        ctx.fillStyle = '#ed7651'; ctx.fillRect(0, -height, 6, height);
        ctx.lineWidth = 1;
        for (let y = -height + 8; y < -4; y += 7) { ctx.beginPath(); ctx.moveTo(11, y); ctx.lineTo(width - 5, y); ctx.stroke(); }
      } else if (kind === 'note') {
        ctx.fillStyle = '#f7d5c7'; ctx.fillRect(0, -height, width, height);
        ctx.strokeRect(0, -height, width, height);
        ctx.fillStyle = '#154ea3'; ctx.fillRect(7, -height + 8, width - 14, 3);
        ctx.lineWidth = 1;
        for (let y = -height + 17; y < -6; y += 7) { ctx.beginPath(); ctx.moveTo(8, y); ctx.lineTo(width - 8, y); ctx.stroke(); }
      } else {
        ctx.fillStyle = '#ed7651'; ctx.fillRect(0, -height, width, height);
        ctx.strokeRect(0, -height, width, height);
        ctx.fillStyle = '#f7f2e8'; ctx.beginPath(); ctx.ellipse(width / 2, -height / 2, width * .22, height * .3, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    private sceneLabel(scene: RunnerScene): string {
      return scene === 'library' ? '书页之间' : scene === 'night' ? '夜读边角' : '空白页';
    }

    private pickupLabel(collected: number): string {
      return collected % 3 === 1 ? '灵感到手' : collected % 3 === 2 ? '再记一笔' : '好想法';
    }

    private say(message: string): void { this.querySelector('[data-status]')!.textContent = message; }
  });
}
