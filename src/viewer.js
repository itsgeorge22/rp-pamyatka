import { pdfVersions } from './pdf-versions.js';
import { createMenuVisibility } from './menu.js';
import { applyGuidePalette } from './palettes.js';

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

let mode = 'height';
let revision = 0;
let resizeTimer;
const defaultTab = tabs.find(tab => tab.dataset.guide === tab.parentElement.dataset.defaultGuide) || tabs[0];
let activeGuide = defaultTab.dataset.guide;
applyGuidePalette(activeGuide);

let theme = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';

const toolbar = document.querySelector('.toolbar');
const downloadGuide = document.querySelector('#download-guide');
const menu = createMenuVisibility(state => { toolbar.dataset.visibility = state; });
let keyboardInput = false;

document.addEventListener('keydown', event => {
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
  if (event.target.closest('button, a')) return;
  menu.toggle();
});
downloadGuide.addEventListener('click', event => {
  if (!guideNames[activeGuide]) event.preventDefault();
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
  download.href = pdfUrl();
  download.download = pdfName();
  download.textContent = 'Скачать памятку';
  actions.append(reload, download);
  status.append(actions);
  status.hidden = false;
}

toggle.addEventListener('click', () => {
  mode = mode === 'height' ? 'width' : 'height';
  viewer.dataset.fit = mode;
  toggle.setAttribute('aria-pressed', String(mode === 'width'));
  toggle.title = mode === 'height' ? 'Заполнить окно по ширине' : 'Вписать памятку по высоте';
  toggle.setAttribute('aria-label', toggle.title);
  viewer.scrollTo(0, 0);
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

function pdfUrl(guide = activeGuide, value = theme) { return `./guides/portland/${guide}-${value}.pdf`; }
function pdfName() { return `${guideNames[activeGuide]} — ${theme === 'light' ? 'Светлая' : 'Тёмная'}.pdf`; }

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
  const response = await fetch(version ? `${url}?v=${version}` : url);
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

function present(content) {
  const previous = sheet.lastElementChild;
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
  if (displayedGuide !== activeGuide) {
    const direction = Math.sign(guideOrder.indexOf(activeGuide) - guideOrder.indexOf(displayedGuide));
    const offset = -direction * 100;
    const style = getComputedStyle(sheet);
    const options = {
      duration: parseFloat(style.getPropertyValue('--slide-duration')),
      easing: style.getPropertyValue('--slide-easing').trim(),
    };
    previous.animate([{ transform: 'none' }, { transform: `translateX(${offset}%)` }], options);
    layer.animate([{ transform: `translateX(${-offset}%)` }, { transform: 'none' }], options)
      .finished.then(() => previous.remove());
  } else {
    layer.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 240, easing: 'ease-in-out' })
      .finished.then(() => previous.remove());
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
  const previous = canvases.get(url);
  if (previous?.width === width && previous.height === height) {
    return { canvas: await previous.ready, viewport };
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
  const ready = task.promise.then(() => canvas);
  const entry = { width, height, task, ready };
  canvases.set(url, entry);
  try {
    return { canvas: await ready, viewport };
  } catch (error) {
    if (canvases.get(url) === entry) canvases.delete(url);
    throw error;
  }
}

function preloadOthers(ticket) {
  requestAnimationFrame(() => requestAnimationFrame(async () => {
    for (const guide of guideOrder) {
      if (ticket !== revision) return;
      if (guide === activeGuide || !guideNames[guide]) continue;
      try { await preparePage(pdfUrl(guide)); }
      catch { /* Opening the tab retries a failed background request. */ }
    }
  }));
}

async function loadTheme() {
  const ticket = ++revision;

  const available = Boolean(guideNames[activeGuide]);
  downloadGuide.setAttribute('aria-disabled', String(!available));
  downloadGuide.tabIndex = available ? 0 : -1;
  toggle.disabled = !available;
  if (!available) {
    if (displayedGuide !== activeGuide) viewer.scrollTo(0, 0);
    if (displayedGuide !== activeGuide || document.documentElement.dataset.theme !== theme) {
      present(placeholder.content.firstElementChild.cloneNode(true));
    }
    displayedGuide = activeGuide;
    sheet.setAttribute('aria-label', placeholder.content.textContent.trim());
    downloadGuide.removeAttribute('href');
    status.hidden = true;
    updateThemeControl();
    menu.ready();
    preloadOthers(ticket);
    return;
  }
  const url = pdfUrl();
  downloadGuide.href = url;
  downloadGuide.download = pdfName();
  sheet.setAttribute('aria-label', `${guideNames[activeGuide]} Portland — памятка`);
  if (status.firstElementChild !== loadingContent[0]) status.replaceChildren(...loadingContent);
  status.hidden = !sheet.hidden && Boolean(sheet.childElementCount);
  try {
    const prepared = await preparePage(url);
    if (!prepared || ticket !== revision) return;
    const { canvas, viewport } = prepared;
    if (displayedGuide !== activeGuide) viewer.scrollTo(0, 0);
    canvas.style.width = `${Math.floor(viewport.width)}px`;
    canvas.style.height = `${Math.floor(viewport.height)}px`;
    present(canvas);
    displayedGuide = activeGuide;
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
