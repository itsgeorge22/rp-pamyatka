export function createFitHint({ toolbar, viewer, target, menu, closeActions, openGuide }) {
  const group = target.parentElement;
  const card = group.querySelector('.hint-card');
  const backdrop = group.querySelector('.hint-backdrop');
  const close = card.querySelector('.hint-close');
  const next = card.querySelector('.hint-next');
  const replay = toolbar.querySelector('#show-hints');
  const siblings = [...toolbar.children].filter(element => element !== group);
  const storageKey = 'rp-pamyatka.hints.v1';
  let completed = false;
  let replayRequested = false;

  try { completed = localStorage.getItem(storageKey) === 'done'; } catch { /* Session-only fallback. */ }
  replay.hidden = !completed;

  function positionCard() {
    const viewportWidth = document.documentElement.clientWidth;
    const toolbarLeft = (viewportWidth - toolbar.offsetWidth) / 2;
    const buttonCenter = toolbarLeft + toolbar.clientLeft + group.offsetLeft + group.offsetWidth / 2;
    const centeredLeft = buttonCenter - card.offsetWidth / 2;
    const left = Math.max(16, Math.min(centeredLeft, viewportWidth - card.offsetWidth - 16));
    card.style.setProperty('--hint-shift', `${left - centeredLeft}px`);
  }

  const layoutObserver = new ResizeObserver(positionCard);

  function open() {
    if (!card.hidden || target.disabled) return;
    closeActions();
    replayRequested = false;
    menu.hold(true);
    group.setAttribute('role', 'dialog');
    group.setAttribute('aria-modal', 'true');
    group.setAttribute('aria-labelledby', 'hint-title');
    group.setAttribute('aria-describedby', 'hint-description');
    for (const element of siblings) element.inert = true;
    viewer.inert = true;
    backdrop.hidden = false;
    card.hidden = false;
    positionCard();
    layoutObserver.observe(document.documentElement);
    layoutObserver.observe(toolbar);
    card.getBoundingClientRect(); // Apply the transparent starting state before fading in.
    group.setAttribute('data-hint-visible', '');
    next.focus({ preventScroll: true });
  }

  async function finish() {
    if (!group.hasAttribute('data-hint-visible')) return;
    group.removeAttribute('data-hint-visible');
    completed = true;
    try { localStorage.setItem(storageKey, 'done'); } catch { /* Still complete for this visit. */ }
    await Promise.allSettled(card.getAnimations().map(animation => animation.finished));
    group.removeAttribute('role');
    group.removeAttribute('aria-modal');
    group.removeAttribute('aria-labelledby');
    group.removeAttribute('aria-describedby');
    for (const element of siblings) element.inert = false;
    viewer.inert = false;
    card.hidden = true;
    layoutObserver.disconnect();
    backdrop.hidden = true;
    replay.hidden = false;
    target.focus({ preventScroll: true });
    menu.hold(false);
  }

  close.addEventListener('click', finish);
  next.addEventListener('click', finish);
  target.addEventListener('click', finish);
  replay.addEventListener('click', () => {
    closeActions();
    if (target.disabled) {
      replayRequested = true;
      openGuide();
    } else open();
  });
  document.addEventListener('keydown', event => {
    if (card.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      finish();
    } else if (event.key === 'Tab') {
      const first = event.shiftKey ? target : next;
      if (document.activeElement === first) {
        event.preventDefault();
        (event.shiftKey ? next : target).focus();
      }
    }
  });

  return async function onGuideReady(layer) {
    if ((completed && !replayRequested) || !card.hidden) return;
    await Promise.allSettled(layer.getAnimations().map(animation => animation.finished));
    if (layer.isConnected && !layer.inert && (!completed || replayRequested)) open();
  };
}
