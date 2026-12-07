// Примерочная кресла: смена тканей, дерева и интерьера, запуск AR.
// Материалы модели (tools/build_chair.py): Seat — сиденье и кант, Body — корпус и подушка, Wood — каркас.
// size — сколько метров ткани/дерева занимает один повтор текстуры.

const GROUPS = {
  seat: {
    label: 'Ткань сиденья', material: 'Seat', items: [
      { id: 'fab_chenille_rust', name: 'Шенилл терракота', size: 0.30, sheen: [0.33, 0.22, 0.15] },
      { id: 'fab_velvet_emerald', name: 'Велюр изумруд', size: 0.50, sheen: [0.10, 0.22, 0.18] },
      { id: 'fab_velvet_graphite', name: 'Велюр графит', size: 0.50, sheen: [0.18, 0.18, 0.19] },
      { id: 'fab_boucle_milk', name: 'Букле молочный', size: 0.30, sheen: [0, 0, 0] },
      { id: 'fab_linen_sand', name: 'Рогожка песок', size: 0.35, sheen: [0, 0, 0] },
      { id: 'fab_leather_cognac', name: 'Кожа коньяк', size: 0.60, sheen: [0, 0, 0] },
    ],
  },
  body: {
    label: 'Ткань корпуса и подушки', material: 'Body', items: [
      { id: 'pattern_cubes', name: 'Жаккард ромбы', size: 0.14 },
      { id: 'fab_herringbone_grey', name: 'Ёлочка серая', size: 0.30 },
      { id: 'fab_jacquard_bordeaux', name: 'Жаккард бордо', size: 0.30 },
      { id: 'fab_boucle_milk', name: 'Букле молочный', size: 0.30 },
      { id: 'fab_velvet_emerald', name: 'Велюр изумруд', size: 0.50 },
      { id: 'fab_chenille_rust', name: 'Шенилл терракота', size: 0.30 },
    ],
  },
  wood: {
    label: 'Дерево', material: 'Wood', items: [
      { id: 'wood_wenge', name: 'Венге', size: 1 },
      { id: 'wood_walnut', name: 'Орех', size: 1 },
      { id: 'wood_oak', name: 'Дуб', size: 1 },
      { id: 'wood_whiteoak', name: 'Беленый дуб', size: 1 },
      { id: 'wood_black', name: 'Чёрный', size: 1 },
    ],
  },
  env: {
    label: 'Фон', items: [
      { id: 'light', name: 'Светлый', color: '#E9E3D8', exposure: 1.05 },
      { id: 'white', name: 'Белый', color: '#F6F4F0', exposure: 1.0 },
      { id: 'concrete', name: 'Бетон', color: '#C8C3BB', exposure: 1.05 },
      { id: 'dark', name: 'Тёмный', color: '#221C17', exposure: 1.2 },
    ],
  },
};
const DEFAULT = { seat: 'fab_chenille_rust', body: 'pattern_cubes', wood: 'wood_wenge', env: 'light' };

const $ = (s) => document.querySelector(s);
const SPRING = 'cubic-bezier(.32, .72, 0, 1)';   // кривая шторок iOS
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const mv = $('#mv');
const sw = $('#sw');
const picked = $('#picked');
const arBtn = $('#ar-btn');
const arNote = $('#ar-note');
const state = { ...DEFAULT };
let group = 'seat';
let ready = false;
let applyToken = 0;          // номер последнего выбора: ответы старых запросов не должны перебивать новые
const texCache = new Map();

// ---------- материалы ----------
function texture(url) {
  if (!texCache.has(url)) texCache.set(url, mv.createTexture(url));
  return texCache.get(url);
}

async function applyMaterial(groupKey, item, token) {
  const g = GROUPS[groupKey];
  const mat = mv.model.getMaterialByName(g.material);
  if (!mat) return false;
  const base = `tex/${item.id}`;
  const [d, n, r] = await Promise.all([
    texture(vq(`${base}_diff.webp`)), texture(vq(`${base}_nor.webp`)), texture(vq(`${base}_rough.webp`)),
  ]);
  // пока текстуры грузились, могли выбрать другой образец — тогда этот ответ уже не нужен
  if (token !== applyToken) return false;
  const pbr = mat.pbrMetallicRoughness;
  pbr.baseColorTexture.setTexture(d);
  pbr.metallicRoughnessTexture.setTexture(r);
  mat.normalTexture.setTexture(n);
  const s = 1 / item.size;
  for (const info of [pbr.baseColorTexture, pbr.metallicRoughnessTexture, mat.normalTexture]) {
    info.texture?.sampler.setScale({ u: s, v: s });
  }
  if (item.sheen && mat.setSheenColorFactor) mat.setSheenColorFactor(item.sheen);
  return true;
}

// Фон — студийный, как на страницах товаров Apple: цвет сцены меняется плавно (CSS), свет нейтральный.
async function applyEnv(item) {
  document.documentElement.style.setProperty('--stage', item.color);
  document.querySelector('.stage').classList.toggle('stage-dark', item.id === 'dark');
  mv.exposure = item.exposure;
}

// ---------- образцы ----------
// версия сборки в адресах: после выкладки телефон берёт новые файлы, а не старые из кэша
const V = document.documentElement.dataset.v || '';
const vq = (url) => (V ? `${url}?v=${V}` : url);
function thumb(groupKey, item) {
  return vq(`tex/thumb_${item.id}.webp`);
}

function render(animate = false) {
  const g = GROUPS[group];
  sw.replaceChildren();
  sw.setAttribute('aria-labelledby', `tab-${group}`);
  $('#sw-panel').setAttribute('aria-labelledby', `tab-${group}`);
  g.items.forEach((item) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'swatch';
    b.setAttribute('role', 'radio');
    const on = state[group] === item.id;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
    b.dataset.id = item.id;
    b.setAttribute('aria-label', item.name);
    b.title = item.name;
    b.disabled = !ready;
    const chip = document.createElement('span');
    chip.className = 'chip';
    if (item.color) chip.style.backgroundColor = item.color;
    else chip.style.backgroundImage = `url("${thumb(group, item)}")`;
    b.append(chip);
    sw.append(b);
  });
  if (animate && !REDUCED) {
    [...sw.children].forEach((b, i) => b.animate(
      [{ opacity: 0, transform: 'translateY(8px) scale(.92)' }, { opacity: 1, transform: 'none' }],
      { duration: 420, delay: i * 28, easing: SPRING, fill: 'backwards' }));
  }
  updatePicked();
}

function updatePicked() {
  const g = GROUPS[group];
  const item = g.items.find((i) => i.id === state[group]);
  const inShop = state[group] === DEFAULT[group] && group !== 'env';
  const text = item ? item.name + (inShop ? ', как в салоне' : '') : '';
  if (picked.textContent !== text) {
    picked.textContent = text;
    if (!REDUCED) picked.animate([{ opacity: 0, transform: 'translateY(3px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: SPRING });
  }
  // подборка в адресе страницы: «Отправить себе» шлёт именно её
  const q = new URLSearchParams();
  for (const k of Object.keys(DEFAULT)) if (state[k] !== DEFAULT[k]) q.set(k, state[k]);
  if (ready) history.replaceState(null, '', q.toString() ? `?${q}` : location.pathname);
}

async function choose(groupKey, id, button) {
  const item = GROUPS[groupKey].items.find((i) => i.id === id);
  if (!item || state[groupKey] === id) return;
  const token = ++applyToken;
  button?.setAttribute('aria-busy', 'true');
  try {
    if (groupKey === 'env') await applyEnv(item);
    else if (!(await applyMaterial(groupKey, item, token))) return;   // выбор перебили — ничего не меняем
    state[groupKey] = id;
    arNote.textContent = '';
    arNote.classList.remove('error');
  } catch (e) {
    console.error(e);
    arNote.textContent = 'Не удалось загрузить образец. Проверьте интернет и нажмите ещё раз.';
    arNote.classList.add('error');
  } finally {
    button?.removeAttribute('aria-busy');
  }
  if (groupKey === group) render();
  else updatePicked();
}

sw.addEventListener('click', (e) => {
  const b = e.target.closest('.swatch');
  if (b && !b.disabled) choose(group, b.dataset.id, b);
});
// стрелки внутри группы образцов, как у радиокнопок
sw.addEventListener('keydown', (e) => {
  const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (!(e.key in keys)) return;
  e.preventDefault();
  const all = [...sw.querySelectorAll('.swatch')];
  const i = all.indexOf(document.activeElement);
  const next = all[(i + keys[e.key] + all.length) % all.length];
  next.focus();
  next.click();
});

// ---------- вкладки ----------
const tabs = [...document.querySelectorAll('.tab')];
// скользящая полоска под выбранной вкладкой
const ink = document.createElement('span');
ink.className = 'tab-ink';
$('.tabs').append(ink);
function moveInk(tab) {
  ink.style.transform = `translateX(${tab.offsetLeft + tab.offsetWidth / 2 - 12}px)`;
}
requestAnimationFrame(() => moveInk(tabs[0]));
addEventListener('resize', () => moveInk(tabs.find((t) => t.getAttribute('aria-selected') === 'true')));
function selectTab(tab, focus) {
  tabs.forEach((t) => {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
  });
  group = tab.dataset.group;
  moveInk(tab);
  render(true);
  if (focus) tab.focus();
}
tabs.forEach((t) => t.addEventListener('click', () => selectTab(t)));
$('.tabs').addEventListener('keydown', (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const i = tabs.indexOf(document.activeElement);
  selectTab(tabs[(i + step + tabs.length) % tabs.length], true);
});

// ---------- подборка по ссылке и «Отправить себе» ----------
const startQuery = new URLSearchParams(location.search);   // до первой отрисовки, она перепишет адрес
async function restoreFromUrl() {
  const q = startQuery;
  for (const k of Object.keys(DEFAULT)) {
    const id = q.get(k);
    if (id && GROUPS[k].items.some((i) => i.id === id)) await choose(k, id);
  }
}

$('#share').addEventListener('click', async () => {
  const url = location.href;
  const text = 'Кресло MARO в моей подборке тканей и дерева';
  try {
    if (navigator.share) { await navigator.share({ title: 'Кресло MARO', text, url }); return; }
    await navigator.clipboard.writeText(url);
    arNote.textContent = 'Ссылка скопирована. Откройте её дома и нажмите «В комнате».';
  } catch (e) {
    if (e.name !== 'AbortError') arNote.textContent = url;
  }
});

// ---------- шторка: смахнуть вниз — остаётся одно окно с креслом ----------
const app = $('.app');
const sheet = $('#sheet');
const grabber = $('#grabber');
const openBtn = $('#open-sheet');
function syncSheet() {
  const open = !app.classList.contains('collapsed');
  const desk = matchMedia('(min-width: 900px)').matches;
  const h = open ? sheet.offsetHeight + (desk ? 24 : 0) : 0;
  app.style.setProperty('--sheet-h', `${h}px`);
  grabber.setAttribute('aria-expanded', String(open));
  openBtn.setAttribute('aria-expanded', String(open));
  grabber.setAttribute('aria-label', open ? 'Свернуть панель' : 'Развернуть панель');
}
function setSheet(open) {
  app.classList.toggle('collapsed', !open);
  sheet.inert = !open;
  syncSheet();
  if (open) grabber.focus({ preventScroll: true });
}
grabber.addEventListener('click', () => setSheet(app.classList.contains('collapsed')));
openBtn.addEventListener('click', () => setSheet(true));
new ResizeObserver(syncSheet).observe(sheet);
addEventListener('resize', syncSheet);

let drag = null;
sheet.addEventListener('pointerdown', (e) => { drag = { y: e.clientY, dy: 0, id: e.pointerId, t: e.timeStamp, v: 0 }; });
sheet.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const raw = e.clientY - drag.y;
  const dt = Math.max(1, e.timeStamp - drag.t);
  drag.v = (raw - drag.dy) / dt;                  // скорость пальца, px/мс
  drag.t = e.timeStamp;
  drag.dy = raw > 0 ? raw : raw / 4;              // вверх — с сопротивлением, как резинка
  if (Math.abs(raw) > 6) {
    sheet.classList.add('dragging');
    sheet.style.setProperty('--drag', `${drag.dy}px`);
  }
});
const endDrag = () => {
  if (!drag) return;
  const { dy, v } = drag;
  drag = null;
  sheet.classList.remove('dragging');
  sheet.style.removeProperty('--drag');
  if (dy > sheet.offsetHeight * 0.35 || (v > 0.45 && dy > 12)) setSheet(false);   // далеко или смахнул быстро
};
sheet.addEventListener('pointerup', endDrag);
sheet.addEventListener('pointercancel', endDrag);
// свайп вверх по кнопкам внизу возвращает шторку
let upY = null;
$('#fabs').addEventListener('pointerdown', (e) => { upY = e.clientY; });
$('#fabs').addEventListener('pointerup', (e) => {
  if (upY !== null && upY - e.clientY > 40 && app.classList.contains('collapsed')) setSheet(true);
  upY = null;
});

// ---------- загрузка и AR ----------
const bar = $('.progress span');
mv.addEventListener('progress', (e) => {
  const p = e.detail.totalProgress;
  bar.style.width = `${Math.round(p * 100)}%`;
  if (p >= 1) $('.progress').classList.add('done');
});

mv.addEventListener('load', async () => {
  ready = true;
  $('#loading').hidden = true;
  const d = mv.getDimensions();
  const cm = (v) => Math.round(v * 100);
  $('#dims').textContent = `${cm(d.x)} × ${cm(d.z)} × ${cm(d.y)} см`;
  $('#dims').setAttribute('aria-label', `Ширина ${cm(d.x)}, глубина ${cm(d.z)}, высота ${cm(d.y)} сантиметров`);
  await restoreFromUrl();
  arBtn.removeAttribute('aria-busy');
  if (mv.canActivateAR) {
    arBtn.disabled = false;
  } else if (IS_IOS) {
    // Chrome и другие браузеры на iPhone не запускают AR: открываем эту же подборку в Safari
    arBtn.disabled = false;
    arBtn.dataset.safari = '1';
  } else if (matchMedia('(min-width: 900px)').matches) {
    // компьютер: вместо кнопки — QR-код, примерка в комнате идёт с телефона
    document.body.classList.add('no-ar');
    arBtn.hidden = true;
  } else {
    arBtn.hidden = true;
  }
  render();
});

mv.addEventListener('error', () => {
  $('#loading').textContent = 'Модель не загрузилась. Обновите страницу.';
});

arBtn.addEventListener('click', () => {
  if (arBtn.dataset.safari) { location.href = 'x-safari-' + location.href; return; }
  arNote.textContent = '';
  arNote.classList.remove('error');
  mv.activateAR();
});

mv.addEventListener('ar-status', (e) => {
  if (e.detail.status === 'failed') {
    arNote.textContent = 'Камера не запустилась. Медленно поводите телефоном над полом и попробуйте ещё раз.';
    arNote.classList.add('error');
  }
});

render();
