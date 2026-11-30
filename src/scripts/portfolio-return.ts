const key = 'leo:portfolio-return';
interface ReturnPosition { listPath: string; projectPath: string; y: number; returning?: boolean }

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
    save();
    portfolio.addEventListener('click', event => {
      if (!ordinaryClick(event) || !(event.target instanceof Element)) return;
      const card = event.target.closest<HTMLAnchorElement>('a.project-card');
      if (!card) return;
      save({ listPath: location.pathname, projectPath: new URL(card.href).pathname, y: window.scrollY });
    });
    if (position?.returning && position.listPath === location.pathname) {
      void document.fonts.ready.then(() => requestAnimationFrame(() => {
        window.scrollTo({ top: position.y, behavior: 'instant' });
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
