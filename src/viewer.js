import { pdfVersions } from './pdf-versions.js?v=portland-linked';
import { createToast } from './toast.js?v=stack';
import { createMenuVisibility } from './menu.js?v=actions';
import { applyGuidePalette } from './palettes.js?v=heading-colors';

const viewer = document.querySelector('#viewer');
const sheet = document.querySelector('#page');
const toggle = document.querySelector('#fit-toggle');
const status = document.querySelector('#status');
const loadingContent = [...status.children];
const loadingIndicator = status.querySelector('.loading-indicator');
const loadingValue = loadingIndicator.querySelector('.loading-value');
const placeholderTemplate = document.querySelector('#guide-placeholder');
const placeholderDescriptions = {
  general: 'На одном листе соберём самые частые и нужные в игре статьи из УК, ПК, АК, ДК и других законов Portland.',
  'admin-traffic': 'На одном листе соберём самые частые и нужные в игре статьи из административного и дорожного кодексов Portland.',
};
const tabs = [...document.querySelectorAll('[role="tab"]')];
const themeToggle = document.querySelector('#theme-toggle');
const fullscreenToggle = document.querySelector('#fullscreen-toggle');

const guideOrder = tabs.map(tab => tab.dataset.guide);
const guideNames = Object.fromEntries(tabs
  .filter(tab => ['light', 'dark'].every(value => pdfVersions[`${tab.dataset.guide}-${value}.pdf`]))
  .map(tab => [tab.dataset.guide, tab.getAttribute('aria-label')]));
const documents = new Map();
const canvases = new Map();
const readingPositions = new Map();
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

let theme = document.documentElement.dataset.theme;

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
const showToast = createToast(document.querySelector('.toast-region'), actionsToggle);
let printing = false;
let keyboardInput = false;
let downloadFeedbackTimer;

function showFormats(visible, moveFocus = false) {
  clearTimeout(downloadFeedbackTimer);
  downloadFeedbackTimer = undefined;
  for (const link of formatLinks) link.removeAttribute('data-started');
  downloadOptions.setAttribute('aria-expanded', String(visible));
  downloadOptions.setAttribute('aria-label', visible ? 'Назад' : 'Скачать');
  downloadFormats.inert = !visible;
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

actionsToggle.addEventListener('click', () => {
  if (!closeActions()) setActionsOpen(true);
});
downloadOptions.addEventListener('click', () => showFormats(downloadFormats.inert, true));
for (const link of formatLinks) {
  link.addEventListener('click', event => {
    if (downloadFeedbackTimer !== undefined) {
      event.preventDefault();
      return;
    }
    link.setAttribute('data-started', '');
    downloadFeedbackTimer = setTimeout(() => {
      showFormats(false, downloadFormats.contains(document.activeElement));
    }, 640);
  });
}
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
    showToast('Не удалось подготовить памятку к печати', 'error');
  } finally {
    printing = false;
    printGuide.disabled = !guideNames[activeGuide];
  }
});

function copyWithSelection(text) {
  const focused = document.activeElement;
  const input = document.createElement('textarea');
  input.className = 'clipboard-input';
  input.readOnly = true;
  input.value = text;
  document.body.append(input);
  try {
    input.select();
    return document.execCommand('copy');
  } finally {
    input.remove();
    focused?.focus();
  }
}

document.querySelector('#share-guide').addEventListener('click', async () => {
  const preview = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
  const url = new URL(preview ? 'http://rp-pamyatka.ru/' : location.pathname, location.origin);
  if (guideNames[activeGuide]) url.searchParams.set('guide', activeGuide);
  closeActions();
  try {
    if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(url.href);
    else if (!copyWithSelection(url.href)) throw new Error('Clipboard unavailable');
    showToast('Ссылка скопирована', 'success');
  } catch {
    showToast('Не удалось скопировать ссылку', 'error');
  }
});

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !actionsPanel.inert) {
    event.preventDefault();
    if (!downloadFormats.inert) showFormats(false, true);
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

function handleFullscreenChange() {
  updateFullscreenControl();
  clearTimeout(resizeTimer);
  loadTheme();
}

document.addEventListener('fullscreenchange', handleFullscreenChange);
document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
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
const indicatorLabels = document.createElement('span');
indicatorLabels.className = 'segment-labels';
for (const tab of tabs) {
  const label = document.createElement('span');
  label.className = 'segment-label';
  label.append(...tab.cloneNode(true).childNodes);
  indicatorLabels.append(label);
}
indicator.append(indicatorLabels);
positionIndicator(defaultTab);
segmented.prepend(indicator);
function positionIndicator(tab) {
  const width = tab.offsetWidth;
  const center = tab.offsetLeft + width / 2;
  indicator.style.setProperty('--segment-width', `${width}px`);
  indicator.style.setProperty('--segment-center', `${center}px`);
}
function syncIndicator() {
  positionIndicator(tabs.find(tab => tab.getAttribute('aria-selected') === 'true'));
}
const tabResizeObserver = new ResizeObserver(syncIndicator);
for (const tab of tabs) tabResizeObserver.observe(tab);
document.fonts.ready.then(syncIndicator);

function selectGuide(tab) {
  activeGuide = tab.dataset.guide;
  for (const item of tabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
  }
  positionIndicator(tab);
  viewer.setAttribute('aria-labelledby', tab.id);
  document.title = `${tab.getAttribute('aria-label')} · РП Памятка`;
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
  rememberReadingPosition();
  sheet.hidden = true;
  for (const animation of status.getAnimations()) animation.cancel();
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

function updateLoading(url, value = '', progress = 0) {
  if (status.hidden || url !== guideUrl() || !loadingIndicator.isConnected) return;
  if (loadingValue.textContent !== value) loadingValue.textContent = value;
  loadingIndicator.toggleAttribute('data-determinate', progress > 0 && value !== '');
  loadingIndicator.style.setProperty('--progress', progress);
}

async function downloadPdf(response, url) {
  if (!response.body || status.hidden || url !== guideUrl()) return response.arrayBuffer();
  const total = response.headers.get('Content-Encoding') ? 0 : Number(response.headers.get('Content-Length'));
  const reader = response.body.getReader();
  const chunks = [];
  let received = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.byteLength;
    const percent = total > 0 ? Math.min(100, Math.floor(received / total * 100)) : 0;
    const amount = total > 0 ? `${percent}%` : `${(received / 1e6).toFixed(1).replace('.', ',')} МБ`;
    updateLoading(url, amount, percent / 100);
  }
  return new Blob(chunks).arrayBuffer();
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
  const data = await downloadPdf(response, url);
  if (new TextDecoder().decode(data.slice(0, 5)) !== '%PDF-') throw new Error('Invalid PDF');
  if (cache) {
    const saved = new Response(data, { headers: { 'X-Guide-Version': version } });
    cache.put(url, saved).catch(() => {});
  }
  return data;
}

async function openPage(url) {
  const [pdfjs, data] = await Promise.all([import('../vendor/pdfjs/pdf.js'), readPdf(url)]);
  updateLoading(url, '', 1);
  pdfjs.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.js', import.meta.url).href;
  const pdf = await pdfjs.getDocument({ data, isEvalSupported: false }).promise;
  return pdf.getPage(1);
}

function rememberReadingPosition() {
  const page = sheet.lastElementChild?.querySelector('.pdf-sheet');
  if (sheet.hidden || displayedMode !== 'width' || !page) return;
  const height = page.offsetHeight;
  const maxScroll = height - viewer.clientHeight;
  if (maxScroll > 0) {
    // Store the sheet coordinate at the top of the window, independent of render size.
    const top = Math.max(0, Math.min(viewer.scrollTop, maxScroll));
    readingPositions.set(displayedGuide, top / height);
  }
}

function present(content, animateScale = false) {
  const previous = sheet.lastElementChild;
  if (!sheet.hidden && previous?.firstElementChild === content) return;
  const previousTop = viewer.scrollTop;
  const previousRect = animateScale ? previous?.firstElementChild?.getBoundingClientRect() : null;
  rememberReadingPosition();
  for (const animation of sheet.getAnimations({ subtree: true })) animation.finish();
  for (const animation of content.getAnimations()) animation.finish();
  const layer = document.createElement('div');
  layer.className = 'guide-layer';
  layer.style.backgroundColor = `var(--surface)`;
  layer.append(content);
  if (previous) {
    // Freeze the outgoing palette before committing the new one.
    const previousStyle = getComputedStyle(previous);
    for (const token of ['--surface', '--ink', '--edge']) {
      previous.style.setProperty(token, previousStyle.getPropertyValue(token));
    }
    previous.inert = true;
    previous.classList.add('outgoing');
    for (const older of [...sheet.children]) if (older !== previous) older.remove();
  }
  sheet.append(layer);
  sheet.hidden = false;
  viewer.dataset.guide = activeGuide;
  viewer.dataset.fit = mode;
  applyGuidePalette(activeGuide);
  document.documentElement.dataset.theme = theme;
  if (content.classList.contains('pdf-sheet')) {
    const height = content.offsetHeight;
    const top = (readingPositions.get(activeGuide) ?? 0) * height;
    viewer.scrollTop = mode === 'width' ? Math.min(top, Math.max(0, height - viewer.clientHeight)) : 0;
  } else {
    viewer.scrollTop = displayedGuide === activeGuide ? previousTop : 0;
  }
  const style = getComputedStyle(sheet);
  const easing = style.getPropertyValue('--motion-easing').trim();
  const pageTiming = {
    duration: parseFloat(style.getPropertyValue('--motion-page')),
    easing,
  };
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!status.hidden && !status.getAnimations().length) {
    loadingIndicator.style.animationPlayState = 'paused';
    if (reduceMotion || getComputedStyle(loadingIndicator).opacity === '0') {
      status.hidden = true;
    } else {
      const fade = status.animate([{ opacity: 1 }, { opacity: 0 }], { ...pageTiming, fill: 'forwards' });
      fade.onfinish = () => {
        if (fade.playState !== 'finished') return;
        status.hidden = true;
        fade.cancel();
      };
    }
  }
  if (!previous) {
    document.documentElement.dataset.pageReady = '';
    if (!reduceMotion) layer.animate([{ opacity: 0 }, { opacity: 1 }], pageTiming);
    return;
  }
  if (reduceMotion) {
    previous.remove();
    return;
  }
  if (animateScale) {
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
  // Keep the departing layer at its own reading position during the transition.
  previous.style.top = `${viewer.scrollTop - previousTop}px`;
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

function getPdfPage(url) {
  if (!documents.has(url)) documents.set(url, openPage(url).catch(error => {
    documents.delete(url);
    throw error;
  }));
  return documents.get(url);
}

async function preparePage(url) {
  const page = await getPdfPage(url);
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
    if (ticket !== revision) return;
    const otherTheme = theme === 'dark' ? 'light' : 'dark';
    const otherGuides = guideOrder.filter(guide => guide !== activeGuide && guideNames[guide]);
    const urls = [
      guideUrl(activeGuide, otherTheme),
      ...otherGuides.flatMap(guide => [guideUrl(guide, theme), guideUrl(guide, otherTheme)]),
    ];
    // Load the PDFs together, then render the active guide's other theme first.
    const pending = urls.map(url => getPdfPage(url).then(() => url, () => null));
    for (const request of pending) {
      const url = await request;
      if (ticket !== revision) return;
      if (!url) continue;
      try { await preparePage(url); }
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
    if (displayedGuide !== activeGuide || document.documentElement.dataset.theme !== theme) {
      const overview = placeholderTemplate.content.firstElementChild.cloneNode(true);
      overview.querySelector('.overview-description').textContent = placeholderDescriptions[activeGuide];
      present(overview);
    }
    displayedGuide = activeGuide;
    sheet.hidden = false;
    updateThemeControl();
    menu.ready();
    return;
  }
  const url = guideUrl();
  if (status.firstElementChild !== loadingContent[0]) status.replaceChildren(...loadingContent);
  if (sheet.hidden || !sheet.childElementCount) {
    status.hidden = false;
    loadingIndicator.style.animationPlayState = 'running';
    if (loadingIndicator.dataset.url !== url || !documents.has(url)) {
      loadingIndicator.dataset.url = url;
      updateLoading(url);
    }
  }
  try {
    const prepared = await preparePage(url);
    if (!prepared || ticket !== revision) return;
    const reveal = loadingIndicator.getAnimations()[0];
    if (!status.hidden && typeof reveal?.currentTime === 'number') {
      const visibleFor = reveal.currentTime - reveal.effect.getTiming().delay;
      if (visibleFor > 0 && visibleFor < 250) {
        await new Promise(resolve => setTimeout(resolve, 250 - visibleFor));
        if (ticket !== revision) return;
      }
    }
    const { content, viewport } = prepared;
    const canvas = content.firstElementChild;
    canvas.setAttribute('aria-label', `${guideNames[activeGuide]} Portland — памятка`);
    content.style.width = `${Math.floor(viewport.width)}px`;
    content.style.height = `${Math.floor(viewport.height)}px`;
    const animateScale = displayedGuide === activeGuide &&
      document.documentElement.dataset.theme === theme;
    present(content, animateScale);
    displayedGuide = activeGuide;
    displayedMode = mode;
    sheet.hidden = false;
    updateThemeControl();
    menu.ready();
    preloadOthers(ticket);
  } catch (error) {
    if (ticket === revision) showError(error);
  }
}

selectGuide(defaultTab);
