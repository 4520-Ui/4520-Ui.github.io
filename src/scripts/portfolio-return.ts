const key = 'leo:portfolio-return';
interface ReturnPosition { listPath: string; projectPath: string; y: number; size?: number; returning?: boolean }

function read(): ReturnPosition | undefined {
  try {
    const value = JSON.parse(sessionStorage.getItem(key) || 'null');
    if (value && typeof value.listPath === 'string' && typeof value.projectPath === 'string' &&
      Number.isFinite(value.y) && value.y >= 0) return value;
  } catch { /* Storage is optional; ordinary navigation remains available. */ }
}

function save(value?: ReturnPosition) {
  try {
    if (value) sessionStorage.setItem(key, JSON.stringify(value));
    else sessionStorage.removeItem(key);
  } catch { /* Private browsing or storage limits must not block links. */ }
}

function ordinaryClick(event: MouseEvent) {
  return !event.defaultPrevented && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
}

/** Only the explicit project return restores a position; main navigation starts at the top. */
export function setupPortfolioReturn() {
  const portfolio = document.querySelector<HTMLElement>('.portfolio-page');
  const back = document.querySelector<HTMLAnchorElement>('[data-portfolio-back]');
  const position = read();

  if (portfolio) {
    const size = portfolio.querySelector<HTMLInputElement>('#project-size');
    const grid = portfolio.querySelector<HTMLElement>('.project-library-grid');
    const listPath = portfolio.dataset.listPath || location.pathname;
    const returning = position?.returning && position.listPath === listPath;
    function updateCardSize() {
      if (!size || !grid) return;
      grid.style.setProperty('--project-size', `${size.valueAsNumber}px`);
      grid.dataset.cardMode = size.valueAsNumber >= 320 ? 'full' : 'compact';
    }
    if (size && returning && typeof position.size === 'number' && Number.isFinite(position.size)) {
      size.valueAsNumber = position.size;
    }
    size?.addEventListener('input', updateCardSize);
    updateCardSize();
    save();
    portfolio.addEventListener('click', event => {
      if (!ordinaryClick(event) || !(event.target instanceof Element)) return;
      const card = event.target.closest<HTMLAnchorElement>('a.project-card');
      if (!card) return;
      save({ listPath, projectPath: new URL(card.href).pathname, y: window.scrollY, size: size?.valueAsNumber });
    });
    if (returning) {
      void document.fonts.ready.then(() => requestAnimationFrame(() => {
        window.scrollTo({ top: position.y, behavior: 'instant' });
        const card = Array.from(portfolio.querySelectorAll<HTMLAnchorElement>('.project-card'))
          .find(link => new URL(link.href).pathname === position.projectPath);
        card?.focus({ preventScroll: true });
      }));
    }
  } else if (back && position?.projectPath === location.pathname && position.listPath === new URL(back.href).pathname) {
    back.addEventListener('click', event => {
      if (ordinaryClick(event)) save({ ...position, returning: true });
    });
  } else {
    save();
  }
}
