import { pdfVersions } from './pdf-versions.js?v=portland-linked';
import { createMenuVisibility } from './menu.js?v=actions';
import { applyGuidePalette } from './palettes.js?v=portland-v2';

const viewer = document.querySelector('#viewer');
const sheet = document.querySelector('#page');
const toggle = document.querySelector('#fit-toggle');
const status = document.querySelector('#status');
const loadingContent = [...status.children];
const placeholder = document.querySelector('#placeholder');
const tabs = [...document.querySelectorAll('[role="tab"]')];
const themeToggle = document.querySelector('#theme-toggle');
const fullscreenToggle = document.querySelector('#fullscreen-toggle');

const guideOrder = tabs.map(tab => tab.dataset.guide);
const guideNames = Object.fromEntries(tabs
  .filter(tab => ['light', 'dark'].every(value => pdfVersions[`${tab.dataset.guide}-${value}.pdf`]))
  .map(tab => [tab.dataset.guide, tab.getAttribute('aria-label')]));
const documents = new Map();
const canvases = new Map();
let displayedGuide;
let displayedMode;

let mode = viewer.dataset.fit;
let revision = 0;
let resizeTimer;
const sharedState = new URLSearchParams(location.search);
const defaultTab = tabs.find(tab => tab.dataset.guide === sharedState.get('guide')) ||
  tabs.find(tab => tab.dataset.guide === tab.parentElement.dataset.defaultGuide) || tabs[0];
let activeGuide = defaultTab.dataset.guide;
applyGuidePalette(activeGuide);

const sharedTheme = sharedState.get('theme');
let theme = ['light', 'dark'].includes(sharedTheme) ? sharedTheme :
  (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

const toolbar = document.querySelector('.toolbar');
const menu = createMenuVisibility(state => { toolbar.dataset.visibility = state; });
const actions = document.querySelector('.guide-actions');
const actionsToggle = document.querySelector('#actions-toggle');
const actionsPanel = document.querySelector('#actions-panel');
const downloadOptions = document.querySelector('#download-options');
const downloadFormats = document.querySelector('.download-formats');
const secondaryActions = document.querySelector('.secondary-actions');
const formatLinks = [...downloadFormats.querySelectorAll('a')];
const printGuide = document.querySelector('#print-guide');
const printSheet = document.querySelector('#print-sheet');
const feedback = document.querySelector('#action-feedback');
let printing = false;
let feedbackTimer;
let keyboardInput = false;

function showFormats(visible, moveFocus = false) {
  downloadOptions.hidden = visible;
  downloadFormats.hidden = !visible;
  secondaryActions.inert = visible;
  if (moveFocus) (visible ? formatLinks[0] : downloadOptions).focus();
}

function setActionsOpen(open, restoreFocus = false) {
  if (!open && restoreFocus) actionsToggle.focus();
  actionsToggle.setAttribute('aria-expanded', String(open));
  actionsToggle.setAttribute('aria-label', open ? 'Закрыть меню действий' : 'Действия с памяткой');
  actionsPanel.inert = !open;
  if (!open) showFormats(false);
  menu.hold(open);
}

function closeActions() {
  if (actionsPanel.inert) return false;
  setActionsOpen(false, actionsPanel.contains(document.activeElement));
  return true;
}

function notifyAction(message) {
  clearTimeout(feedbackTimer);
  feedback.textContent = message;
  feedbackTimer = setTimeout(() => { feedback.textContent = ''; }, 2500);
}

actionsToggle.addEventListener('click', () => {
  if (!closeActions()) setActionsOpen(true);
});
downloadOptions.addEventListener('click', () => showFormats(true, true));
formatLinks.forEach(link => link.addEventListener('click', closeActions));
document.querySelector('#github-link').addEventListener('click', closeActions);
document.addEventListener('focusin', event => {
  if (keyboardInput && !actions.contains(event.target) && !actionsPanel.inert) setActionsOpen(false);
});
document.addEventListener('click', event => {
  if (!actions.contains(event.target)) closeActions();
});

printGuide.addEventListener('click', async () => {
  if (printing || !guideNames[activeGuide]) return;
  printing = true;
  closeActions();
  printGuide.disabled = true;
  try {
    printSheet.src = guideUrl(activeGuide, theme, 'png');
    await printSheet.decode();
    window.print();
  } catch {
    printSheet.removeAttribute('src');
    notifyAction('Не удалось подготовить памятку к печати');
  } finally {
    printing = false;
    printGuide.disabled = !guideNames[activeGuide];
  }
});

document.querySelector('#share-guide').addEventListener('click', async () => {
  const url = new URL(location.href);
  url.searchParams.set('guide', activeGuide);
  url.searchParams.set('theme', theme);
  closeActions();
  if (navigator.share) {
    try {
      await navigator.share({ title: document.title, url: url.href });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return;
    }
  }
  try {
    await navigator.clipboard.writeText(url.href);
    notifyAction('Ссылка скопирована');
  } catch {
    window.prompt('Скопируйте ссылку', url.href);
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !actionsPanel.inert) {
    event.preventDefault();
    if (!downloadFormats.hidden) showFormats(false, true);
    else setActionsOpen(false, true);
  }
  if (event.key === 'Tab' || event.key.startsWith('Arrow')) {
    keyboardInput = true;
    if (toolbar.contains(document.activeElement)) menu.focus(true);
  }
});
let mousePosition;
document.addEventListener('pointermove', event => {
  if (event.pointerType !== 'mouse') return;
  if (mousePosition && mousePosition.x === event.clientX && mousePosition.y === event.clientY) return;
  mousePosition = { x: event.clientX, y: event.clientY };
  menu.move();
}, { passive: true });
toolbar.addEventListener('pointerenter', event => {
  if (event.pointerType === 'mouse') menu.enter();
});
toolbar.addEventListener('pointerleave', event => {
  if (event.pointerType === 'mouse') menu.leave();
});
toolbar.addEventListener('focusin', () => { if (keyboardInput) menu.focus(true); });
toolbar.addEventListener('focusout', event => {
  if (!toolbar.contains(event.relatedTarget)) menu.focus(false);
});
document.addEventListener('pointerdown', event => {
  keyboardInput = false;
  menu.focus(false);
  if (toolbar.contains(event.target)) menu.interact();

}, { passive: true });
viewer.addEventListener('click', event => {
  if (closeActions()) return;
  if (event.target.closest('button, a')) return;
  menu.toggle();
});


function updateThemeControl() {
  const label = theme === 'dark' ? 'Включить светлую тему' : 'Включить тёмную тему';
  themeToggle.setAttribute('aria-label', label);
  themeToggle.title = label;
  document.querySelector('meta[name="theme-color"]').content = document.documentElement.style.getPropertyValue(`--guide-${theme}-background`);
  themeToggle.setAttribute('aria-pressed', String(theme === 'light'));
}
document.documentElement.dataset.theme = theme;
updateThemeControl();
themeToggle.addEventListener('click', () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  loadTheme();
});

const fullscreenRoot = document.documentElement;
const requestFullscreen = fullscreenRoot.requestFullscreen || fullscreenRoot.webkitRequestFullscreen;
const exitFullscreen = document.exitFullscreen || document.webkitExitFullscreen;
const fullscreenAvailable = Boolean(requestFullscreen && exitFullscreen &&
  (document.fullscreenEnabled ?? document.webkitFullscreenEnabled));

function updateFullscreenControl() {
  const active = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
  const label = !fullscreenAvailable
    ? 'Полноэкранный режим недоступен в этом браузере'
    : active ? 'Выйти из полноэкранного режима' : 'На весь экран';
  fullscreenToggle.disabled = !fullscreenAvailable;
  fullscreenToggle.setAttribute('aria-pressed', String(active));
  fullscreenToggle.setAttribute('aria-label', label);
  fullscreenToggle.title = label;
}
updateFullscreenControl();
document.addEventListener('fullscreenchange', updateFullscreenControl);
document.addEventListener('webkitfullscreenchange', updateFullscreenControl);
fullscreenToggle.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      await exitFullscreen.call(document);
    } else {
      await requestFullscreen.call(fullscreenRoot);
    }
  } catch (error) {
    console.warn('Fullscreen:', error);
    fullscreenToggle.title = 'Браузер не разрешил полноэкранный режим';
  }
});

const segmented = document.querySelector('.segmented');
const indicator = document.createElement('span');
indicator.className = 'segment-indicator';
indicator.setAttribute('aria-hidden', 'true');
segmented.prepend(indicator);
function positionIndicator() {
  const selected = tabs.find(tab => tab.getAttribute('aria-selected') === 'true');
  indicator.style.width = `${selected.offsetWidth}px`;
  indicator.style.transform = `translateX(${selected.offsetLeft}px)`;
}
new ResizeObserver(positionIndicator).observe(segmented);
document.fonts.ready.then(positionIndicator);
positionIndicator();

function selectGuide(tab) {
  activeGuide = tab.dataset.guide;
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
  }
  positionIndicator();
  viewer.dataset.guide = activeGuide;
  viewer.setAttribute('aria-labelledby', tab.id);
  document.title = `${tab.getAttribute('aria-label')} · RP Памятка`;
  loadTheme();
}

tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectGuide(tab));
  tab.addEventListener('keydown', event => {
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = tabs.length - 1;
    else return;
    event.preventDefault();
    tabs[next].focus();
    selectGuide(tabs[next]);
  });
});

function showError(error) {
  menu.ready();
  sheet.hidden = true;
  console.error('Guide viewer:', error);
  status.replaceChildren(document.createTextNode('Не удалось открыть памятку'));
  const actions = document.createElement('div');
  actions.className = 'error-actions';
  const reload = document.createElement('button');
  reload.type = 'button';
  reload.className = 'primary-action';
  reload.textContent = 'Обновить страницу';
  reload.addEventListener('click', () => window.location.reload());
  const download = document.createElement('a');
  download.className = 'action-button';
  download.href = versionedPdfUrl(guideUrl());
  download.download = guideFilename();
  download.textContent = 'Скачать памятку';
  actions.append(reload, download);
  status.append(actions);
  status.hidden = false;
}

toggle.addEventListener('click', () => {
  mode = mode === 'height' ? 'width' : 'height';
  toggle.setAttribute('aria-pressed', String(mode === 'width'));
  toggle.title = mode === 'height' ? 'Заполнить окно по ширине' : 'Вписать памятку по высоте';
  toggle.setAttribute('aria-label', toggle.title);
  loadTheme();
});

const resizeObserver = new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(loadTheme, 100);
});
resizeObserver.observe(viewer);
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(loadTheme, 100);
});

function guideUrl(guide = activeGuide, value = theme, format = 'pdf') {
  const filename = `${guide}-${value}`;
  const url = `./guides/portland/${filename}.${format}`;
  const version = pdfVersions[`${filename}.png`];
  return format === 'png' && version ? `${url}?v=${version}` : url;
}

function guideFilename(format = 'pdf') {
  return `${guideNames[activeGuide]} — РП Памятка (${theme === 'light' ? 'Светлая' : 'Темная'}).${format}`;
}

function versionedPdfUrl(url) {
  const version = pdfVersions[url.split('/').pop()];
  return version ? `${url}?v=${version}` : url;
}

async function readPdf(url) {
  const name = url.split('/').pop();
  const version = pdfVersions[name];
  let cache;
  if (version) {
    try {
      cache = await caches.open('rp-pamyatka-pdfs');
      const saved = await cache.match(url);
      if (saved?.headers.get('X-Guide-Version') === version) return await saved.arrayBuffer();
    } catch { /* Storage can be disabled or full. */ }
  }
  const response = await fetch(versionedPdfUrl(url));
  if (!response.ok) throw new Error(`PDF download failed: ${response.status}`);
  const data = await response.arrayBuffer();
  if (new TextDecoder().decode(data.slice(0, 5)) !== '%PDF-') throw new Error('Invalid PDF');
  if (cache) {
    const saved = new Response(data, { headers: { 'X-Guide-Version': version } });
    cache.put(url, saved).catch(() => {});
  }
  return data;
}

async function openPage(url) {
  const [pdfjs, data] = await Promise.all([import('../vendor/pdfjs/pdf.js'), readPdf(url)]);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.js', import.meta.url).href;
  const pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  return pdf.getPage(1);
}

function present(content, animateFit = false) {
  const previous = sheet.lastElementChild;
  const fitChanged = viewer.dataset.fit !== mode;
  // Measure the visible page before changing overflow or resetting its scroll position.
  const previousRect = animateFit ? previous?.firstElementChild?.getBoundingClientRect() : null;
  if (fitChanged) {
    viewer.dataset.fit = mode;
    viewer.scrollTo(0, 0);
  }
  if (previous?.firstElementChild === content) return;
  for (const animation of sheet.getAnimations({ subtree: true })) animation.finish();
  for (const animation of content.getAnimations()) animation.finish();
  const layer = document.createElement('div');
  layer.className = 'guide-layer';
  layer.style.backgroundColor = `var(--surface)`;
  layer.append(content);
  if (previous) {
    // Freeze the outgoing palette before committing the new one.
    previous.style.backgroundColor = getComputedStyle(previous).backgroundColor;
    previous.inert = true;
    previous.classList.add('outgoing');
    for (const older of [...sheet.children]) if (older !== previous) older.remove();
  }
  sheet.append(layer);
  sheet.hidden = false;
  applyGuidePalette(activeGuide);
  document.documentElement.dataset.theme = theme;
  if (!previous) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    previous.remove();
    return;
  }
  const style = getComputedStyle(sheet);
  const easing = style.getPropertyValue('--motion-easing').trim();
  const pageTiming = {
    duration: parseFloat(style.getPropertyValue('--motion-page')),
    easing,
  };
  if (animateFit) {
    previous.remove();
    const nextRect = content.getBoundingClientRect();
    if (previousRect?.width && nextRect.width) {
      const offsetX = previousRect.left - nextRect.left;
      const offsetY = previousRect.top - nextRect.top;
      const scaleX = previousRect.width / nextRect.width;
      const scaleY = previousRect.height / nextRect.height;
      if (offsetX || offsetY || scaleX !== 1 || scaleY !== 1) {
        content.animate([
          { transformOrigin: 'top left', transform: `translate(${offsetX}px, ${offsetY}px) scale(${scaleX}, ${scaleY})` },
          { transformOrigin: 'top left', transform: 'none' },
        ], { ...pageTiming, fill: 'backwards' });
      }
    }
    return;
  }
  if (displayedGuide !== activeGuide) {
    const direction = Math.sign(guideOrder.indexOf(activeGuide) - guideOrder.indexOf(displayedGuide));
    const offset = -direction * 100;
    previous.animate([{ transform: 'none' }, { transform: `translateX(${offset}%)` }], pageTiming);
    layer.animate([{ transform: `translateX(${-offset}%)` }, { transform: 'none' }], pageTiming)
      .finished.then(() => previous.remove());
  } else {
    layer.animate([{ opacity: 0 }, { opacity: 1 }], pageTiming)
      .finished.then(() => previous.remove());
  }
}

function addPdfLinks(container, annotations, viewport) {
  for (const { subtype, url, rect } of annotations) {
    if (subtype !== 'Link' || !url || !rect) continue;
    if (!url.startsWith('https://docossum.com/')) continue;
    const [x1, y1] = viewport.convertToViewportPoint(rect[0], rect[1]);
    const [x2, y2] = viewport.convertToViewportPoint(rect[2], rect[3]);
    const link = document.createElement('a');
    link.className = 'pdf-sheet-link';
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', 'Открыть статью в Docossum');
    link.style.left = `${100 * Math.min(x1, x2) / viewport.width}%`;
    link.style.top = `${100 * Math.min(y1, y2) / viewport.height}%`;
    link.style.width = `${100 * Math.abs(x2 - x1) / viewport.width}%`;
    link.style.height = `${100 * Math.abs(y2 - y1) / viewport.height}%`;
    container.append(link);
  }
}

async function preparePage(url) {
  if (!documents.has(url)) documents.set(url, openPage(url).catch(error => {
    documents.delete(url);
    throw error;
  }));
  const page = await documents.get(url);
  const original = page.getViewport({ scale: 1 });
  const widthScale = viewer.clientWidth / original.width;
  const scale = mode === 'width' ? widthScale : Math.min(widthScale, viewer.clientHeight / original.height);
  if (!scale) return;
  const viewport = page.getViewport({ scale });
  const density = Math.min(window.devicePixelRatio || 1, Math.sqrt(16000000 / (viewport.width * viewport.height)), 8192 / Math.max(viewport.width, viewport.height));
  const width = Math.max(1, Math.floor(viewport.width * density));
  const height = Math.max(1, Math.floor(viewport.height * density));
  const cacheKey = `${url}:${mode}`;
  const previous = canvases.get(cacheKey);
  if (previous?.width === width && previous.height === height) {
    return { content: await previous.ready, viewport };
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  previous?.task.cancel();
  const task = page.render({
    canvasContext: canvas.getContext('2d', { alpha: false }),
    viewport,
    transform: [width / viewport.width, 0, 0, height / viewport.height, 0, 0],
  });
  const annotations = page.getAnnotations({ intent: 'display' }).catch(error => {
    console.warn('Guide links:', error);
    return [];
  });
  const ready = Promise.all([task.promise, annotations]).then(([, links]) => {
    const content = document.createElement('div');
    content.className = 'pdf-sheet';
    canvas.setAttribute('role', 'img');
    content.append(canvas);
    addPdfLinks(content, links, viewport);
    return content;
  });
  const entry = { width, height, task, ready };
  canvases.set(cacheKey, entry);
  try {
    return { content: await ready, viewport };
  } catch (error) {
    if (canvases.get(cacheKey) === entry) canvases.delete(cacheKey);
    throw error;
  }
}

function preloadOthers(ticket) {
  requestAnimationFrame(() => requestAnimationFrame(async () => {
    for (const guide of guideOrder) {
      if (ticket !== revision) return;
      if (guide === activeGuide || !guideNames[guide]) continue;
      try { await preparePage(guideUrl(guide)); }
      catch { /* Opening the tab retries a failed background request. */ }
    }
  }));
}

async function loadTheme() {
  const ticket = ++revision;

  const available = Boolean(guideNames[activeGuide]);
  downloadOptions.disabled = !available;
  printGuide.disabled = !available || printing;
  for (const link of formatLinks) {
    if (available) {
      const url = guideUrl(activeGuide, theme, link.dataset.format);
      link.href = link.dataset.format === 'pdf' ? versionedPdfUrl(url) : url;
      link.download = guideFilename(link.dataset.format);
    } else {
      link.removeAttribute('href');
    }
  }
  if (!printing && printSheet.getAttribute('src') !== guideUrl(activeGuide, theme, 'png')) {
    printSheet.removeAttribute('src');
  }
  toggle.disabled = !available;
  if (!available) {
    if (displayedGuide !== activeGuide) viewer.scrollTo(0, 0);
    if (displayedGuide !== activeGuide || document.documentElement.dataset.theme !== theme) {
      present(placeholder.content.firstElementChild.cloneNode(true));
    }
    displayedGuide = activeGuide;
    status.hidden = true;
    updateThemeControl();
    menu.ready();
    preloadOthers(ticket);
    return;
  }
  const url = guideUrl();
  if (status.firstElementChild !== loadingContent[0]) status.replaceChildren(...loadingContent);
  status.hidden = !sheet.hidden && Boolean(sheet.childElementCount);
  try {
    const prepared = await preparePage(url);
    if (!prepared || ticket !== revision) return;
    const { content, viewport } = prepared;
    content.firstElementChild.setAttribute('aria-label', `${guideNames[activeGuide]} Portland — памятка`);
    if (displayedGuide !== activeGuide) viewer.scrollTo(0, 0);
    content.style.width = `${Math.floor(viewport.width)}px`;
    content.style.height = `${Math.floor(viewport.height)}px`;
    const animateFit = displayedGuide === activeGuide && displayedMode !== mode &&
      document.documentElement.dataset.theme === theme;
    present(content, animateFit);
    displayedGuide = activeGuide;
    displayedMode = mode;
    sheet.hidden = false;
    updateThemeControl();
    status.hidden = true;
    menu.ready();
    preloadOthers(ticket);
  } catch (error) {
    if (ticket === revision) showError(error);
  }
}

selectGuide(defaultTab);
