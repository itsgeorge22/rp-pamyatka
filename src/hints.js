export function createGuideHints({ toolbar, viewer, target, menu, closeActions, openGuide }) {
  const group = target.parentElement;
  const card = group.querySelector('.hint-card');
  const backdrop = group.querySelector('.hint-backdrop');
  const anchor = group.querySelector('.hint-anchor');
  const articleButton = group.querySelector('.hint-article-link');
  const title = card.querySelector('#hint-title');
  const description = card.querySelector('#hint-description');
  const counter = card.querySelector('.hint-footer > span');
  const firstTitle = title.textContent;
  const firstDescription = description.textContent;
  let article = null;
  let switching = false;
  let closing = false;
  const close = card.querySelector('.hint-close');
  const next = card.querySelector('.hint-next');
  const replay = toolbar.querySelector('#show-hints');
  const siblings = [...toolbar.children].filter(element => element !== group);
  const storageKey = 'rp-pamyatka.hints.v1';
  let completed = false;
  let replayRequested = false;

  try { completed = localStorage.getItem(storageKey) === 'done'; } catch { /* Session-only fallback. */ }
  replay.hidden = !completed;

  function tenthArticle(layer) {
    // The central table occupies the middle half of each Portland sheet.
    const links = [...layer.querySelectorAll('.pdf-sheet-link')].filter(link => {
      const left = parseFloat(link.style.left);
      return left >= 25 && left < 75;
    });
    links.sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top)
      || parseFloat(a.style.left) - parseFloat(b.style.left));
    return links.filter((link, index) => !index || link.style.top !== links[index - 1].style.top)[9];
  }

  function positionCard() {
    const viewportWidth = document.documentElement.clientWidth;
    const button = target.getBoundingClientRect();
    let buttonCenter = button.left + button.width / 2;
    if (article?.isConnected) {
      const rect = article.getBoundingClientRect();
      anchor.style.left = `${rect.left - button.left - 4}px`;
      anchor.style.top = `${rect.top - button.top - 4}px`;
      anchor.style.width = `${rect.width + 8}px`;
      anchor.style.height = `${rect.height + 8}px`;
      buttonCenter = rect.left + rect.width / 2;
    }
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
    group.focus({ preventScroll: true });
  }

  function showArticle(link) {
    article = link;
    articleButton.href = link.href;
    articleButton.hidden = false;
    target.inert = true;
    group.setAttribute('data-article', '');
    title.textContent = 'Полный текст статьи';
    description.textContent = 'Нажмите на номер статьи, чтобы открыть её полный текст.';
    counter.textContent = '2/2';
    counter.setAttribute('aria-label', 'Подсказка 2 из 2');
    next.firstChild.textContent = 'Готово';
    next.querySelector('svg').setAttribute('hidden', '');
    const rect = link.getBoundingClientRect();
    const lowestLinkBottom = Math.max(16, toolbar.getBoundingClientRect().top - card.offsetHeight - 38);
    const scrollDelta = rect.top < 16 ? rect.top - 16 : Math.max(0, rect.bottom - lowestLinkBottom);
    viewer.scrollTop += scrollDelta;
    positionCard();
    viewer.addEventListener('scroll', positionCard);
    next.focus({ preventScroll: true });
  }

  async function advance() {
    if (switching || !group.hasAttribute('data-hint-visible')) return;
    if (article) return finish();
    switching = true;
    group.setAttribute('data-hint-switching', '');
    await Promise.allSettled(card.getAnimations().map(animation => animation.finished));
    const currentLayer = () => viewer.querySelector('.guide-layer:not(.outgoing)');
    const animations = currentLayer()?.getAnimations({ subtree: true }) ?? [];
    await Promise.allSettled(animations.map(animation => animation.finished));
    switching = false;
    if (closing || card.hidden) return;
    const layer = currentLayer();
    const link = layer && tenthArticle(layer);
    if (link) {
      showArticle(link);
      group.removeAttribute('data-hint-switching');
    } else finish();
  }

  async function finish() {
    if (closing || card.hidden) return;
    closing = true;
    group.removeAttribute('data-hint-visible');
    completed = true;
    try { localStorage.setItem(storageKey, 'done'); } catch { /* Still complete for this visit. */ }
    await Promise.allSettled(group.getAnimations({ subtree: true })
      .filter(animation => Number.isFinite(animation.effect?.getComputedTiming().endTime))
      .map(animation => animation.finished));
    group.removeAttribute('data-hint-switching');
    group.removeAttribute('role');
    group.removeAttribute('aria-modal');
    group.removeAttribute('aria-labelledby');
    group.removeAttribute('aria-describedby');
    for (const element of siblings) element.inert = false;
    viewer.inert = false;
    card.hidden = true;
    layoutObserver.disconnect();
    viewer.removeEventListener('scroll', positionCard);
    article = null;
    articleButton.hidden = true;
    target.inert = false;
    anchor.removeAttribute('style');
    group.removeAttribute('data-article');
    title.textContent = firstTitle;
    description.textContent = firstDescription;
    counter.textContent = '1/2';
    counter.setAttribute('aria-label', 'Подсказка 1 из 2');
    next.firstChild.textContent = 'Далее ';
    next.querySelector('svg').removeAttribute('hidden');
    closing = false;
    backdrop.hidden = true;
    replay.hidden = false;
    target.focus({ preventScroll: true });
    menu.hold(false);
  }

  close.addEventListener('click', finish);
  next.addEventListener('click', advance);
  articleButton.addEventListener('click', finish);
  target.addEventListener('click', advance);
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
      const first = article ? articleButton : target;
      const edge = event.shiftKey ? first : next;
      if (document.activeElement === group || document.activeElement === edge) {
        event.preventDefault();
        (event.shiftKey ? next : first).focus({ preventScroll: true });
      }
    }
  });

  return async function onGuideReady(layer) {
    if (article && !closing) {
      await Promise.allSettled(layer.getAnimations({ subtree: true }).map(animation => animation.finished));
      if (article && !closing && layer.isConnected && !layer.inert) {
        const link = tenthArticle(layer);
        if (link) showArticle(link);
        else finish();
      }
      return;
    }
    if ((completed && !replayRequested) || !card.hidden) return;
    await Promise.allSettled(layer.getAnimations().map(animation => animation.finished));
    if (layer.isConnected && !layer.inert && (!completed || replayRequested)) open();
  };
}
