"use strict";
/* Пороги переработки — статический сайт. Данные: Albion Online Data Project (AODP), запросы прямо из браузера. */

// ---------- справочники ----------
const SERVERS = {
  europe: "https://europe.albion-online-data.com",
  west: "https://west.albion-online-data.com",
  east: "https://east.albion-online-data.com",
};
const SERVER_RU = { europe: "Европа", west: "Америка", east: "Азия" };
const CITIES = ["Bridgewatch", "Martlock", "Thetford", "Fort Sterling", "Lymhurst", "Caerleon", "Brecilien"];
const CITY_COLOR = Object.fromEntries(CITIES.map((c, i) => [c, `var(--c${i + 1})`]));
const CITY_IMG = new Set(["Bridgewatch", "Martlock", "Thetford", "Fort Sterling", "Lymhurst"]);
const FAM = {
  stone: { tab: "Камень",  raw: "ROCK",  mat: "STONEBLOCK", rawRu: "Камень",  matRu: "Блок",   city: "Bridgewatch", stone: true },
  fiber: { tab: "Волокно", raw: "FIBER", mat: "CLOTH",      rawRu: "Волокно", matRu: "Ткань",  city: "Lymhurst" },
  ore:   { tab: "Руда",    raw: "ORE",   mat: "METALBAR",   rawRu: "Руда",    matRu: "Слиток", city: "Thetford" },
  wood:  { tab: "Дерево",  raw: "WOOD",  mat: "PLANKS",     rawRu: "Дерево",  matRu: "Доска",  city: "Fort Sterling" },
  hide:  { tab: "Шкуры",   raw: "HIDE",  mat: "LEATHER",    rawRu: "Шкура",   matRu: "Кожа",   city: "Martlock" },
};
const FAMS = Object.keys(FAM);
const FAM_ICON = {
  stone: "M4 8l8-4 8 4v8l-8 4-8-4zM4 8l8 4 8-4M12 12v8",
  fiber: "M12 21V9M12 13c-4 0-6-3-6-7 4 0 6 3 6 7zM12 11c4 0 6-3 6-7-4 0-6 3-6 7z",
  ore: "M5 15l3-8 6-2 5 5-2 8-8 1zM8 7l3 5 8-2M11 12l-6 3",
  wood: "M5 8h12a3 4 0 0 1 0 8H5a3 4 0 0 1 0-8zM17 8a3 4 0 0 0 0 8M8 12h5",
  hide: "M7 4c1.5 1 3.5 1.5 5 0 1.5 1.5 3.5 1 5 0l1.5 5-2 3 1 8H7.5l1-8-2-3z",
};
const N = { 2: 1, 3: 2, 4: 2, 5: 3, 6: 4, 7: 5, 8: 5 };
// зачарования: .4 бывает у всех ресурсов, кроме камня (у камня — до .3)
const ENCHS = [0, 1, 2, 3, 4];
const REFINE_TIERS = [4, 5, 6, 7, 8];
const ALL_TIERS = [2, 3, 4, 5, 6, 7, 8];
const STACK = 999;
const MIN_VOL = 50;

function rawId(f, t, e = 0) { const b = FAM[f].raw; return e > 0 && t >= 4 ? `T${t}_${b}_LEVEL${e}@${e}` : `T${t}_${b}`; }
function matId(f, t, e = 0) {
  const b = FAM[f].mat;
  if (FAM[f].stone || t < 4 || !e) return `T${t}_${b}`;
  return `T${t}_${b}_LEVEL${e}@${e}`;
}
function itemLabel(id) {
  if (typeof RU_NAMES !== "undefined" && RU_NAMES[id]) return RU_NAMES[id];
  // зачарованные еда и зелья: «Омлет с беконом .1»
  const en = /^(.+_(?:MEAL|POTION)_.+)@(\d)$/.exec(id);
  if (en) return `${itemLabel(en[1])} .${en[2]}`;
  const m = /^T(\d)_([A-Z]+)(?:_LEVEL(\d)@\d)?$/.exec(id);
  if (!m) return id;
  const [, t, base, e] = m;
  for (const f of FAMS) {
    if (FAM[f].raw === base) return `${FAM[f].rawRu} T${t}${e ? "." + e : ""}`;
    if (FAM[f].mat === base) return `${FAM[f].matRu} T${t}${e ? "." + e : ""}`;
  }
  return id;
}
function parseId(id) {
  const m = /^T(\d)_([A-Z]+)(?:_LEVEL(\d)@\d)?$/.exec(id); if (!m) return null;
  const t = +m[1], base = m[2], e = +(m[3] || 0);
  for (const f of FAMS) {
    if (FAM[f].raw === base) return { t, e, f, kind: "raw", name: itemLabel(id) };
    if (FAM[f].mat === base) return { t, e, f, kind: "mat", name: itemLabel(id) };
  }
  return null;
}

// ---------- состояние ----------
const KEY = "alb-market-tool-v1", JKEY = "alb-market-tool-journal", TKEY = "alb-market-tool-theme";
const DEF = {
  server: "europe", mode: "safe", pick: "mid", age: 24,
  // где покупаю и где продаю — отдельно; по умолчанию пять основных городов
  buyC: ["Bridgewatch", "Martlock", "Thetford", "Fort Sterling", "Lymhurst"], sellC: ["Bridgewatch", "Martlock", "Thetford", "Fort Sterling", "Lymhurst"],
  rrr: "0.367", rrrc: 36.7, fee: "0.065", food: 0, margin: 10, buffer: 5, order: true, m: [2, 4, 8],
  bonusFam: "", bonusPct: 10, relist: 0,
  tabs: { pot: false, meal: false, fish: false, fav: false }, // дополнительные вкладки — по умолчанию скрыты
};
const S = {
  settings: { ...DEF, m: [...DEF.m] },
  view: "refine",
  pFams: ["stone", "fiber"], pTiers: [5, 6, 7, 8], pKind: "all", pEnchs: [0], pMode: "order", pMat: "resale", pItem: null,
  rFams: [...FAMS], rTiers: [5, 6, 7, 8], rEnchs: [0], rOnlyPlus: false, rSort: "margin", rTop: "margin", shopStacks: 1, limits: {},
  cFam: "stone", cTiers: [5, 6, 7, 8], calc: {}, budget: 5000000, bTier: null, fishWeed: "market", fishRR: false, fishOpen: false, potWhere: "brec", potFocus: false, potPlus: false, potTiers: [2, 3, 4, 5, 6, 7, 8], potSort: "margin", potDir: -1, potTop: "margin", potFav: false, potFee: "500", potVol: "", potEnchs: [0],
  spec: {}, // уровни специализаций: { "pot.BASE": 100, "pot.REVIVE": 100, "stone.7": 100 … }
  // potFee / mealFee — плата на станке за 100 еды, у каждой вкладки своя (у переработки — settings.food);
  // potVol / mealVol — прятать то, что продаётся меньше этого числа в день
  mealWhere: "caer", mealFocus: false, mealPlus: false, mealTiers: [1, 2, 3, 4, 5, 6, 7, 8], mealEnchs: [0, 1, 2, 3], mealSort: "margin", mealDir: -1, mealTop: "margin", mealFav: false, mealFee: "500", mealVol: "100",
  // избранное и цены, введённые вручную: manual["сервер|id"][город] = { s: [цена лота, время], b: [цена ордера, время] }
  fav: [], manual: {}, favInc: "ask", favSide: "both", favKind: "all", favTiers: [2, 3, 4, 5, 6, 7, 8], favMan: false, favTol: "", roadHist: [],
  jf: { type: "buy", cycle: "new", f: "stone", t: 6, e: 0, what: "raw", city: "Bridgewatch", order: true, fee: "0.065" },
};
for (const f of FAMS) S.calc[f] = emptyCalc();
function emptyCalc() { const o = {}; for (const t of REFINE_TIERS) o[t] = { raw: null, prev: null, sell: null, own: false, note: {} }; return o; }

const KEYS = ["fishRR", "fishOpen", "j2", "buy", "bm", "roadHist", "favTol", "fav", "manual", "favInc", "favSide", "favKind", "favTiers", "favMan", "fishWeed", "potWhere", "potFocus", "potPlus", "potTiers", "potSort", "potDir", "potTop", "potFav", "potFee", "potVol", "potEnchs", "spec", "mealWhere", "mealFocus", "mealPlus", "mealTiers", "mealEnchs", "mealSort", "mealDir", "mealTop", "mealFav", "mealFee", "mealVol", "view", "pFams", "pTiers", "pKind", "pEnchs", "pMode", "pMat", "pItem", "rFams", "rTiers", "rEnchs", "rOnlyPlus", "rSort", "rTop", "shopStacks", "limits", "cFam", "cTiers", "budget", "bTier"];
try {
  const saved = JSON.parse(localStorage.getItem(KEY) || "null");
  if (saved) {
    if (saved.settings) {
      S.settings = { ...S.settings, ...saved.settings };
      // раньше Карлеон и Брецилиэн включались одной галочкой — сразу на покупку и продажу
      if (!Array.isArray(saved.settings.buyC)) {
        const extra = [saved.settings.caerleon && "Caerleon", saved.settings.brecilien && "Brecilien"].filter(Boolean);
        S.settings.buyC = [...DEF.buyC, ...extra]; S.settings.sellC = [...DEF.sellC, ...extra];
      }
      delete S.settings.caerleon; delete S.settings.brecilien;
      delete S.settings.station; // раньше — серебро за 1 крафт на все тиры; теперь плата за 100 еды (food)
    }
    for (const k of KEYS) if (k in saved) S[k] = saved[k];
    if (saved.jf) S.jf = { ...S.jf, ...saved.jf };
    if (saved.pFam && !saved.pFams) S.pFams = [saved.pFam];
    if (typeof saved.pEnch === "number" && !saved.pEnchs) S.pEnchs = [saved.pEnch];
    if (typeof saved.rEnch === "number" && !saved.rEnchs) S.rEnchs = [saved.rEnch];
    if (saved.calc) for (const f of FAMS) for (const t of REFINE_TIERS) if (saved.calc[f] && saved.calc[f][t]) S.calc[f][t] = { ...S.calc[f][t], ...saved.calc[f][t] };
  }
} catch (e) { /* хранилище недоступно — работаем без него */ }
const clean = (arr, allowed, fallback) => { const a = Array.isArray(arr) ? arr.filter((x) => allowed.includes(x)) : []; return a.length ? a : fallback; };
S.pFams = clean(S.pFams, FAMS, ["stone"]);
S.rFams = clean(S.rFams, FAMS, [...FAMS]);
S.pTiers = clean(S.pTiers, ALL_TIERS, [5, 6, 7, 8]);
S.pEnchs = clean(S.pEnchs, ENCHS, [0]);
S.rEnchs = clean(S.rEnchs, ENCHS, [0]);
if (!["order", "now"].includes(S.pMode)) S.pMode = "order";
if (!["resale", "craft"].includes(S.pMat)) S.pMat = "resale";
S.settings.buyC = clean(S.settings.buyC, CITIES, [...DEF.buyC]);
S.settings.tabs = { ...DEF.tabs, ...(S.settings.tabs || {}) };
S.settings.sellC = clean(S.settings.sellC, CITIES, [...DEF.sellC]);
S.rTiers = clean(S.rTiers, REFINE_TIERS, [5, 6, 7, 8]);
S.potTiers = clean(S.potTiers, [2, 3, 4, 5, 6, 7, 8], [2, 3, 4, 5, 6, 7, 8]);
if (!S.spec || typeof S.spec !== "object" || Array.isArray(S.spec)) S.spec = {};
if (!["margin", "profit", "vol", "focus"].includes(S.potSort)) S.potSort = "margin";
if (S.potDir !== 1) S.potDir = -1;
S.mealTiers = clean(S.mealTiers, [1, 2, 3, 4, 5, 6, 7, 8], [1, 2, 3, 4, 5, 6, 7, 8]);
S.potEnchs = clean(S.potEnchs, [0, 1, 2, 3], [0]);
S.mealEnchs = clean(S.mealEnchs, [0, 1, 2, 3], [0, 1, 2, 3]);
if (!["margin", "profit", "vol", "focus"].includes(S.mealSort)) S.mealSort = "margin";
if (S.mealDir !== 1) S.mealDir = -1;
if (!Array.isArray(S.fav)) S.fav = [];
S.fav = [...new Set(S.fav.filter((x) => typeof x === "string"))];
if (!S.manual || typeof S.manual !== "object" || Array.isArray(S.manual)) S.manual = {};
if (!["ask", "yes", "no"].includes(S.favInc)) S.favInc = "ask";
if (!["all", "raw", "mat", "pot", "meal", "ing", "fish"].includes(S.favKind)) S.favKind = "all";
S.favTiers = clean(S.favTiers, [2, 3, 4, 5, 6, 7, 8], [2, 3, 4, 5, 6, 7, 8]);
// ручные цены старше недели уже ни на что не влияют — чистим
for (const [k, cities] of Object.entries(S.manual)) {
  for (const [c, v] of Object.entries(cities || {})) {
    for (const side of ["s", "b"]) if (v && v[side] && !(Date.now() - v[side][1] < 7 * 864e5)) delete v[side];
    if (!v || (!v.s && !v.b)) delete cities[c];
  }
  if (!cities || !Object.keys(cities).length) delete S.manual[k];
}
S.cTiers = clean(S.cTiers, REFINE_TIERS, [5, 6, 7, 8]);
if (!FAM[S.cFam]) S.cFam = "stone";
if (!S.limits || typeof S.limits !== "object" || Array.isArray(S.limits)) S.limits = {};
if (!["margin", "stack", "tier"].includes(S.rSort)) S.rSort = "margin";
let saveTimer = 0;
function flushSave() {
  if (!saveTimer) return;
  clearTimeout(saveTimer); saveTimer = 0;
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {}
}
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 300);
}

// ---------- форматирование ----------
const $ = (id) => document.getElementById(id);
const nf0 = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 });
const nf1 = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 });
const fmt = (x) => !isFinite(x) ? "—" : Math.abs(x) >= 100 ? nf0.format(Math.round(x)) : nf1.format(x);
const fmtSigned = (x) => !isFinite(x) ? "—" : (x > 0 ? "+" : x < 0 ? "−" : "") + fmt(Math.abs(x));
const fmtPct = (x, signed = false) => !isFinite(x) ? "—" : (signed ? (x > 0 ? "+" : x < 0 ? "−" : "") : (x < 0 ? "−" : "")) + nf1.format(Math.abs(x * 100)).replace(/,0$/, "") + "%";
function fmtBig(x, signed = true) {
  if (!isFinite(x)) return "—";
  const s = !signed ? (x < 0 ? "−" : "") : x < 0 ? "−" : x > 0 ? "+" : ""; const a = Math.abs(x);
  if (a >= 1e6) return s + nf2.format(a / 1e6) + " млн";
  if (a >= 1e3) return s + nf0.format(a / 1e3) + " тыс.";
  return s + nf0.format(a);
}
function fmtAge(h) {
  if (!isFinite(h)) return "";
  if (h < 1) return "<1 ч"; if (h < 48) return Math.round(h) + " ч"; return Math.round(h / 24) + " д";
}
const num = (v) => (v === "" || v === null || v === undefined || isNaN(+v)) ? NaN : +v;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const lc1 = (s) => s ? s[0].toLowerCase() + s.slice(1) : s;
function plural(n, forms) {
  const a = Math.abs(n) % 100, b = a % 10;
  return forms[a > 10 && a < 20 ? 2 : b > 1 && b < 5 ? 1 : b === 1 ? 0 : 2];
}
const isMobile = () => window.matchMedia("(max-width: 760px)").matches;

// ---------- загрузка данных ----------
const base = () => SERVERS[S.settings.server] || SERVERS.europe;
const cur = {};   // `${server}|${id}` -> {at, cities: {city: {sell, sellT, buy, buyT}}}
const hist = {};  // `${server}|${id}` -> {at, cities: {city: [{t, p, c}]}}
const CUR_TTL = 5 * 60e3, HIST_TTL = 60 * 60e3;
let lastRequest = 0;
async function throttledFetch(url) {
  const wait = Math.max(0, lastRequest + 360 - Date.now()); // ~165 запросов в минуту максимум
  lastRequest = Date.now() + wait;
  if (wait) await new Promise((r) => setTimeout(r, wait));
  const res = await fetch(url);
  if (res.status === 429) throw new Error("API просит подождать (слишком много запросов). Попробуй через минуту.");
  if (!res.ok) throw new Error(`API ответил ${res.status}`);
  return res.json();
}
function chunkIds(ids, prefix, suffix) {
  const out = []; let cur = [];
  for (const id of ids) {
    const next = [...cur, id];
    if ((prefix + next.join(",") + suffix).length > 3900 && cur.length) { out.push(cur); cur = [id]; } else cur = next;
  }
  if (cur.length) out.push(cur);
  return out;
}
const parseT = (s) => (!s || s.startsWith("0001")) ? null : Date.parse(s.endsWith("Z") ? s : s + "Z");
const locParam = () => CITIES.map(encodeURIComponent).join(",");
let pending = 0, done = 0;
function setStatus(long, short = "", state = "") {
  const el = $("status");
  el.className = "status" + (state ? " " + state : "");
  el.title = state === "err" ? long : "";
  el.innerHTML = `<span class="dot"></span><span class="st-long">${esc(long)}${short ? " " : ""}</span>${esc(short)}`;
  fitBar();
}
// шапка: если всё не влезает (7 вкладок на ноутбуке), прячем по очереди — текст статуса, подпись «Условий», переключатель темы
// (тема есть и в «Условиях»). Иначе элементы наезжают друг на друга
// b4 — вкладки теснее, b5 — вкладки прокручиваются вбок
const BAR_STEPS = ["b1", "b2", "b3", "b4", "b5"];
function fitBar() {
  const bar = document.querySelector(".bar"), end = bar && bar.querySelector(".bar-end"); if (!end) return;
  bar.classList.remove(...BAR_STEPS);
  const hint = $("sumhint");
  const over = () => end.scrollWidth > end.clientWidth + 1 || bar.scrollWidth > bar.clientWidth + 1 || (hint && hint.offsetParent && hint.scrollWidth > hint.clientWidth + 1);
  for (const c of BAR_STEPS) { if (!over()) break; bar.classList.add(c); }
}
window.addEventListener("resize", () => fitBar());
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitBar()); // шрифт шире запасного — пересчитать, когда загрузится
function progress() { if (pending > 0) setStatus("Загружаю цены…", `${done}/${done + pending}`, "busy"); }

async function loadCurrent(ids, force = false) {
  const srv = S.settings.server;
  const need = [...new Set(ids)].filter((id) => force || !cur[`${srv}|${id}`] || Date.now() - cur[`${srv}|${id}`].at > CUR_TTL);
  if (!need.length) return;
  const prefix = `${base()}/api/v2/stats/prices/`, suffix = `.json?locations=${locParam()}&qualities=1`;
  const groups = chunkIds(need, prefix, suffix);
  pending += groups.length; progress();
  for (const g of groups) {
    try {
      const rows = await throttledFetch(prefix + g.map(encodeURIComponent).join(",") + suffix);
      const now = Date.now();
      for (const id of g) cur[`${srv}|${id}`] = { at: now, cities: {} };
      for (const r of rows) {
        const rec = cur[`${srv}|${r.item_id}`]; if (!rec) continue;
        rec.cities[r.city] = {
          sell: r.sell_price_min || null, sellT: parseT(r.sell_price_min_date),
          buy: r.buy_price_max || null, buyT: parseT(r.buy_price_max_date),
        };
      }
    } finally { pending--; done++; progress(); }
  }
}
function isoDay(d) { return d.toISOString().slice(0, 10); }
async function loadHistory(ids, force = false) {
  const srv = S.settings.server;
  const need = [...new Set(ids)].filter((id) => force || !hist[`${srv}|${id}`] || Date.now() - hist[`${srv}|${id}`].at > HIST_TTL);
  if (!need.length) return;
  const from = isoDay(new Date(Date.now() - 31 * 864e5));
  const prefix = `${base()}/api/v2/stats/history/`, suffix = `.json?date=${from}&locations=${locParam()}&qualities=1&time-scale=24`;
  const groups = chunkIds(need, prefix, suffix);
  pending += groups.length; progress();
  for (const g of groups) {
    try {
      const rows = await throttledFetch(prefix + g.map(encodeURIComponent).join(",") + suffix);
      const now = Date.now();
      for (const id of g) hist[`${srv}|${id}`] = { at: now, cities: {} };
      for (const r of rows) {
        const rec = hist[`${srv}|${r.item_id}`]; if (!rec) continue;
        const pts = (r.data || []).map((d) => ({ t: parseT(d.timestamp), p: d.avg_price, c: d.item_count })).filter((d) => d.t && d.p > 0);
        pts.sort((a, b) => a.t - b.t);
        rec.cities[r.location] = (rec.cities[r.location] || []).concat(pts);
      }
    } finally { pending--; done++; progress(); }
  }
}
async function ensure(ids, { history = true, force = false } = {}) {
  if (pending === 0) done = 0;
  try {
    await loadCurrent(ids, force);
    if (history) await loadHistory(ids, force);
    if (pending === 0) {
      const t = new Date();
      setStatus(`${SERVER_RU[S.settings.server]}, цены на`, t.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" }));
    }
  } catch (e) {
    setStatus(`Не удалось получить цены: ${e.message}`, "нет данных", "err");
  }
}

// ---------- статистика и выбор цены ----------
function histPts(id, city, days = 8) {
  const rec = hist[`${S.settings.server}|${id}`]; const arr = rec && rec.cities[city];
  if (!arr || !arr.length) return [];
  const since = Date.now() - days * 864e5;
  return arr.filter((d) => d.t >= since);
}
function histStats(id, city) { return statsOf(histPts(id, city, 8)); }
function statsOf(pts) {
  if (pts.length < 2) return null;
  const full = pts.length > 3 ? pts.slice(0, -1) : pts; // последний день обычно неполный
  const vol = full.reduce((s, d) => s + d.c, 0) / full.length;
  const pct = (q) => { const s = [...pts].sort((a, b) => a.p - b.p); const tot = s.reduce((a, d) => a + d.c, 0); let acc = 0; for (const d of s) { acc += d.c; if (acc >= tot * q) return d.p; } return s[s.length - 1].p; };
  return { med: pct(0.5), p20: pct(0.2), p80: pct(0.8), vol };
}
// обычная цена предмета: сделки за неделю в этом городе, а если там их мало — во всех городах
function refStats(id, city) {
  const hs = histStats(id, city);
  if (hs && hs.vol >= MIN_VOL) return hs;
  return statsOf(activeCities().flatMap((c) => histPts(id, c, 8)).sort((a, b) => a.t - b.t));
}
// ордер на закупку сильно ниже обычной цены никто не исполнит, а лот сильно выше — никто не купит
const ORDER_MIN = 0.6, LOT_MAX = 1.3;
function oddPrice(id, city, side, p) {
  const ref = refStats(id, city); if (!ref) return null;
  // истории ордеров нет — есть только средние цены всех сделок за день (и с лотов, и в ордера).
  // Ордер сравниваем с нижней границей сделок (P20), а не с медианой: на рынке с большим разрывом
  // между лотами и ордерами честный ордер легко оказывается ниже 60% медианы
  if (side === "buy" && p < ref.p20 * ORDER_MIN) return ref;
  if (side === "sell" && p > ref.p80 * LOT_MAX) return ref;
  return null;
}
// цена с сервера (AODP) — без ручных
function apiOf(id, city, side) {
  const rec = cur[`${S.settings.server}|${id}`]; const r = rec && rec.cities[city];
  if (!r) return null;
  const p = side === "sell" ? r.sell : r.buy, t = side === "sell" ? r.sellT : r.buyT;
  if (!p || !t) return null;
  return { p, t };
}
// цена, введённая вручную в «Избранном»; manualOff — посчитать «как было по серверу»
let manualOff = false;
function manualOf(id, city, side) {
  if (manualOff) return null;
  const m = S.manual[`${S.settings.server}|${id}`], v = m && m[city] && m[city][side === "sell" ? "s" : "b"];
  return v ? { p: v[0], t: v[1] } : null;
}
// живая цена: своя или с сервера — что новее. Своя стареет так же, как серверная
function liveOf(id, city, side) {
  const a = apiOf(id, city, side), m = manualOf(id, city, side);
  if (m && (!a || m.t >= a.t)) return { p: m.p, age: Math.max(0, (Date.now() - m.t) / 36e5), manual: true };
  return a ? { p: a.p, age: Math.max(0, (Date.now() - a.t) / 36e5) } : null;
}
// города, где покупаю / продаю, и все, что хоть как-то отмечены (для таблицы цен и обычных цен по истории)
const buyCities = () => CITIES.filter((c) => S.settings.buyC.includes(c));
const sellCities = () => CITIES.filter((c) => S.settings.sellC.includes(c));
function activeCities() { return CITIES.filter((c) => S.settings.buyC.includes(c) || S.settings.sellC.includes(c)); }
const maxAge = () => num(S.settings.age) || 24;
// Сколько стоит купить 1 шт. в городе. Своим ордером — лучший ордер на закупку +1 и комиссия 2,5%;
// если ордеров нет — по самому дешёвому лоту, без комиссии
// каждое перевыставление ордера или лота — ещё 2,5% сбора за выставление
const SETUP = 0.025;
const relists = () => Math.max(0, num(S.settings.relist) || 0);
const orderFee = () => 1 + SETUP * (1 + relists());
function buyIn(id, city) {
  if (S.settings.order && S.settings.mode !== "hist") {
    const b = liveOf(id, city, "buy");
    if (b && b.age <= maxAge() && (b.manual || !oddPrice(id, city, "buy", b.p))) { const hs = histStats(id, city); return { price: b.p + 1, city, src: "order", age: b.age, vol: hs ? hs.vol : NaN, fee: orderFee(), manual: b.manual }; }
  }
  const o = lotIn(id, city);
  return o && { ...o, fee: 1 };
}
function lotIn(id, city) {
  const live = liveOf(id, city, "sell"), hs = histStats(id, city), mode = S.settings.mode;
  const fresh = live && live.age <= maxAge() ? live : null;
  if (mode === "live") return fresh ? { price: fresh.p, city, src: "live", age: fresh.age, manual: fresh.manual } : null;
  if (mode === "hist") return hs && hs.vol >= MIN_VOL ? { price: hs.med, city, src: "hist" } : null;
  // свою цену не проверяем: её видели глазами
  if (fresh && fresh.manual) return { price: fresh.p, city, src: "live", age: fresh.age, manual: true };
  // лот заметно дешевле обычного — скорее всего, по такой цене лежит лишь несколько штук; считаем по P20 за неделю
  if (fresh && hs && hs.vol >= MIN_VOL && fresh.p < hs.med * LOW_LOT) return { price: Math.max(fresh.p, hs.p20), city, src: "low", age: fresh.age, live: fresh.p, med: hs.med };
  if (fresh) return { price: fresh.p, city, src: "live", age: fresh.age };
  return hs && hs.vol >= MIN_VOL ? { price: hs.med, city, src: "hist" } : null;
}
const LOW_LOT = 0.7;
// За сколько можно продать 1 шт. своим лотом в городе
function sellIn(id, city) {
  const live = liveOf(id, city, "sell"), hs = histStats(id, city), mode = S.settings.mode;
  const fresh = live && live.age <= maxAge() ? live : null;
  const vol = hs ? hs.vol : NaN;
  if (mode === "live") return fresh ? { price: fresh.p, city, src: "live", age: fresh.age, vol, manual: fresh.manual } : null;
  if (mode === "hist") return hs && hs.vol >= MIN_VOL ? { price: hs.p80, city, src: "hist", vol } : null;
  // свою цену не ограничиваем P80 и берём даже там, где мало сделок
  if (fresh && fresh.manual) return { price: fresh.p, city, src: "live", age: fresh.age, vol, manual: true, noHist: !hs };
  if (hs && hs.vol < MIN_VOL) return null;
  if (fresh && hs) return fresh.p > hs.p80 ? { price: hs.p80, city, src: "cap", age: fresh.age, vol } : { price: fresh.p, city, src: "live", age: fresh.age, vol };
  if (fresh) {
    // в городе нет истории сделок — проверить лот не с чем, поэтому ограничиваем его P80 сделок по всем городам
    const ref = refStats(id, city);
    if (ref && fresh.p > ref.p80) return { price: ref.p80, city, src: "cap", age: fresh.age, vol, noHist: true };
    return { price: fresh.p, city, src: "live", age: fresh.age, vol, noHist: true };
  }
  return hs ? { price: hs.p80, city, src: "hist", vol } : null;
}
// Какой город брать в расчёт. «Лучший» — самая выгодная цена из всех городов, но это максимум из шести
// случайных цен: по ней обычно лежит пара лотов или стоит ордер, который тут же перебьют, и объём там не собрать.
// «Типичный» — город из середины (при чётном числе — тот, что хуже): стак так и собирают, ордерами в нескольких городах
const midPick = () => S.settings.pick !== "best";
// зелёная рамка — лучшая цена (самая выгодная), фиолетовая заливка — то, что сейчас в расчёте
const MARK_LEGEND = `<p class="dn mark-legend"><span class="mk top"></span>лучшая цена <span class="mk use"></span>в расчёте</p>`;
function topBuyCity(id, cities, how) {
  let top = null, bp = Infinity;
  for (const c of cities) { const q = quoteBuy(id, c, how); if (q && !q.odd && q.price * q.fee < bp) { bp = q.price * q.fee; top = c; } }
  return top;
}
const topSellCity = (rows) => ((rows.find((x) => !x.o.noHist) || rows[0] || {}).c);
const pickWord = () => (midPick() ? "По средним ценам" : "По лучшим ценам");
// переключатель «Цены: средние / лучшие» на страницах — то же, что «Какой город брать» в «Условиях»
const PICK_TIP = "Средние — город из середины по ценам городов (при чётном числе — тот, что хуже): так стак и собирают, ордерами в нескольких городах. Лучшие — самая выгодная цена в каждом городе, как считалось раньше: по ней обычно лежит пара лотов или стоит ордер, который тут же перебьют";
const pickSeg = () => `<span class="seg pickseg" role="group" aria-label="Цены в расчёте" title="${esc(PICK_TIP)}">${[["mid", "средние цены"], ["best", "лучшие цены"]].map(([v, l]) => `<button type="button" data-setpick="${v}" aria-pressed="${(S.settings.pick || "mid") === v}">${l}</button>`).join("")}</span>`;
function bindPickSeg(root) {
  root.querySelectorAll("[data-setpick]").forEach((b) => b.addEventListener("click", () => {
    if (S.settings.pick === b.dataset.setpick) return;
    S.settings.pick = b.dataset.setpick; save();
    if ($("s-pick")) $("s-pick").value = S.settings.pick;
    rerenderAll(); if (S.view === "refine") renderRefineControls();
  }));
}
const midOf = (arr) => arr[midPick() ? Math.floor(arr.length / 2) : 0];
// сравниваем с учётом комиссии ордера; o.paid — сколько реально уходит серебра за 1 шт.
function pickBuy(id) {
  const all = [];
  for (const c of buyCities()) { const o = buyIn(id, c); if (o) { o.paid = o.price * o.fee; all.push(o); } }
  if (!all.length) return null;
  all.sort((a, b) => a.paid - b.paid);
  const o = midOf(all);
  if (o !== all[0]) { o.mid = all.length; o.best = all[0]; }
  return o;
}
// город, где по предмету нет ни одной сделки за неделю, берём только если больше негде
function pickSell(id) {
  const seen = [], blind = [];
  for (const c of sellCities()) { const o = sellIn(id, c); if (o) (o.noHist ? blind : seen).push(o); }
  const all = (seen.length ? seen : blind).sort((a, b) => b.price - a.price);
  if (!all.length) return null;
  const o = midOf(all);
  if (o !== all[0]) { o.mid = all.length; o.best = all[0]; }
  return o;
}
// Сырьё для переработки: у камня сравниваем обычный и зачарованный по цене за «обычный» камень
function pickRaw(f, t, e) {
  const cs = calcSettings(f);
  if (!FAM[f].stone) { const o = pickBuy(rawId(f, t, e)); return o && { ...o, ench: e, unit: o.price }; }
  // у камня: обычный или зачарованный — что выйдет дешевле в пересчёте на обычный
  let best = null;
  for (let k = 0; k <= (t >= 4 ? 3 : 0); k++) {
    const o = pickBuy(rawId(f, t, k)); if (!o) continue;
    const m = k ? cs.mult[k - 1] : 1, eff = o.price / m;
    if (!best || o.paid / m < best.paid) best = { ...o, price: eff, paid: o.paid / m, unit: o.price, ench: k };
  }
  return best;
}
// ряд цен за 7 дней в городе с наибольшим объёмом (или в заданном)
function series7(id, city, days = 8) {
  const rec = hist[`${S.settings.server}|${id}`]; if (!rec) return null;
  let c = city;
  if (!c || !rec.cities[c]) {
    let bestV = -1;
    for (const k of activeCities()) { const v = histPts(id, k, days).reduce((a, d) => a + d.c, 0); if (v > bestV) { bestV = v; c = k; } }
  }
  const pts = histPts(id, c, days);
  if (pts.length < 2) return null;
  const first = pts[0].p, last = pts[pts.length - 1].p;
  return { city: c, vals: pts.map((d) => d.p), delta: (last - first) / first };
}
function spark(vals, w = 90, h = 28, color) {
  if (!vals || vals.length < 2) return `<svg width="${w}" height="${h}" aria-hidden="true"></svg>`;
  const lo = Math.min(...vals), hi = Math.max(...vals), r = hi - lo || 1;
  const d = vals.map((v, i) => `${i ? "L" : "M"}${(i * (w - 4) / (vals.length - 1) + 2).toFixed(1)},${(h - 3 - (v - lo) / r * (h - 6)).toFixed(1)}`).join("");
  const col = color || (vals[vals.length - 1] >= vals[0] ? "var(--good)" : "var(--bad)");
  return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><path d="${d}" stroke="${col}"/></svg>`;
}
function liquidity(vol) {
  if (!isFinite(vol) || vol <= 0) return { cls: "", txt: "нет данных о продажах" };
  const share = STACK / vol;
  return { cls: share <= 0.2 ? "l1" : share <= 0.6 ? "l2" : "l3", txt: `стак 999 — это ${fmtPct(share)} дневных продаж` };
}

// ---------- расчёт ----------
function calcSettings(f) {
  const st = S.settings;
  let r = st.rrr === "custom" ? num(st.rrrc) / 100 : +st.rrr;
  if (!isFinite(r) || r < 0 || r >= 1) r = 0;
  const bonus = !!(f && st.bonusFam === f);
  if (bonus) { const pb = 1 / (1 - r) - 1 + (num(st.bonusPct) || 0) / 100; r = 1 - 1 / (1 + pb); }
  return {
    // перевыставления дорожают только для своих лотов (налог 6,5% / 10,5%), продажа в чужой ордер их не требует
    k: 1 - r, r, bonus, fee: +st.fee + ([0.065, 0.105].includes(+st.fee) ? SETUP * relists() : 0), food: num(st.food) || 0, stone: !!(f && FAM[f].stone), m: (num(st.margin) || 0) / 100,
    buf: (num(st.buffer) || 0) / 100, bf: st.order ? orderFee() : 1, mult: st.m.map((x) => num(x) || 1),
  };
}
// плата станции за 1 шт. на выходе: еда = ценность предмета × 0,1125, платим за каждые 100 еды.
// Ценность материала удваивается с тиром и уровнем зачарования: T4 — 16, T5 — 32 … T8 — 256, .1/.2/.3 — ×2/×4/×8.
// Зачарованный камень даёт обычные блоки, поэтому у камня зачарование не считается
const NUTRITION = 0.1125;
function stationFee(t, e, c) { return c.food ? c.food / 100 * NUTRITION * 2 ** (t + (c.stone ? 0 : e || 0)) : 0; }
function economics(t, raw, prevEff, sell, c, e = 0) {
  const n = N[t], station = stationFee(t, e, c);
  const cost = (n * raw * c.bf + prevEff) * c.k + station;
  const effSell = sell * (1 - c.buf) * (1 - c.fee);
  const profit = effSell - cost;
  const need = (m) => effSell / (1 + m);
  return {
    cost, effSell, profit, margin: profit / cost, capital: (n * raw * c.bf + prevEff) * c.k * STACK,
    station,
    maxRaw: (m) => ((need(m) - station) / c.k - prevEff) / (n * c.bf),
    maxPrev: (m) => ((need(m) - station) / c.k - n * raw * c.bf) / c.bf,
    minSell: (m) => cost * (1 + m) / ((1 - c.buf) * (1 - c.fee)),
  };
}
const levelColor = (m, profit, target) => profit > 0 && m >= target ? "var(--good)" : profit >= 0 ? "var(--warn)" : "var(--bad)";
function statusPill(margin, profit, target) {
  if (!isFinite(margin)) return `<span class="pill none">нет данных</span>`;
  if (profit > 0 && margin >= target) return `<span class="pill good">в плюсе, ${nf0.format(margin * 100)}%</span>`;
  if (profit >= 0) return `<span class="pill warn">на грани, ${nf0.format(margin * 100)}%</span>`;
  return `<span class="pill bad">в минусе, ${nf0.format(margin * 100)}%</span>`;
}

// ---------- общие элементы ----------
function icon(id, size = 42, tier = true) {
  const p = parseId(id); if (!p) return "";
  // своя копия иконки из images/items; если её нет — официальный сервер иконок; если и его нет — нарисованная заглушка
  const local = `images/items/${id.replace("@", "_")}.webp`;
  const remote = `https://render.albiononline.com/v1/item/${encodeURIComponent(id)}.png?size=128&amp;quality=1`;
  return `<span class="ic t${p.t}" style="--s:${size}px;--tc:var(--t${p.t})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${FAM_ICON[p.f]}"/></svg>`
    + `<img src="${local}" data-remote="${remote}" alt="" loading="lazy" decoding="async" onload="this.previousElementSibling&&this.previousElementSibling.tagName==='svg'&&this.previousElementSibling.remove()" onerror="if(this.dataset.remote){this.src=this.dataset.remote;this.dataset.remote=''}else this.remove()">`
    + (tier ? `<span class="tier">T${p.t}${p.e ? `<sup>.${p.e}</sup>` : ""}</span>` : "") + `</span>`;
}
// короткое обозначение города, как принято у игроков: BW, ML, TF, FS, LH, CL, BR
const CITY_CODE = { Bridgewatch: "BW", Martlock: "ML", Thetford: "TF", "Fort Sterling": "FS", Lymhurst: "LH", Caerleon: "CL", Brecilien: "BR" };
const cityBadge = (c) => `<span class="cb" style="--cc:${CITY_COLOR[c]}" title="${esc(c)}">${CITY_CODE[c] || esc(c.slice(0, 2))}</span>`;
const cityHtml = (c) => c ? `<span class="city" style="color:${CITY_COLOR[c]}">${esc(c)}</span>` : "";
// звёздочка — цена введена вручную в «Избранном»
const MSTAR = `<i class="mstar" title="Цена введена вручную">★</i>`;
function srcAge(o) {
  if (!o) return "";
  if (o.src === "hist") return "медиана 7 д";
  if (o.src === "cap") return "P80";
  const st = o.manual ? "★ " : "";
  if (o.src === "low") return `${fmtAge(o.age)} · дёшево?`;
  if (o.src === "order") return `${st}ордер · ${fmtAge(o.age)}`;
  return o.age !== undefined ? st + fmtAge(o.age) : "";
}
function chips(el, items, isOn, onClick, cls) {
  el.innerHTML = "";
  for (const [val, label] of items) {
    const b = document.createElement("button"); b.type = "button"; b.textContent = label;
    if (cls) b.className = cls(val);
    b.setAttribute("aria-pressed", String(isOn(val)));
    b.addEventListener("click", () => onClick(val));
    el.appendChild(b);
  }
}
// мультивыбор: клик переключает значение, пустым список не бывает
function toggleIn(arr, v, order) {
  const next = arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v];
  if (!next.length) return arr;
  return next.sort((a, b) => order.indexOf(a) - order.indexOf(b));
}
const tierItems = (tiers) => tiers.map((t) => [t, `T${t}`]);
const tierCls = (t) => `tc t${t}`;
const ENCH_ITEMS = ENCHS.map((e) => [e, "." + e]);
const enchCls = (e) => (e ? `tc ec${e}` : "");
function famChips(el, list, set) {
  const all = list.length === FAMS.length;
  chips(el, [["all", "Все"], ...FAMS.map((f) => [f, FAM[f].tab])],
    (v) => (v === "all" ? all : list.includes(v) && !all),
    (v) => set(v === "all" ? [...FAMS] : all ? [v] : toggleIn(list, v, FAMS)));
}
function famsText(list) {
  if (list.length === FAMS.length) return "все ресурсы";
  if (list.length <= 2) return list.map((f) => FAM[f].tab).join(", ");
  return `${list.length} ${plural(list.length, ["ресурс", "ресурса", "ресурсов"])}`;
}
function tiersText(list) {
  const s = [...list].sort((a, b) => a - b);
  if (s.length === 1) return `T${s[0]}`;
  const contiguous = s.every((t, i) => !i || t === s[i - 1] + 1);
  return contiguous ? `T${s[0]}–T${s[s.length - 1]}` : s.map((t) => "T" + t).join(", ");
}
const tooltip = $("tooltip");
function showTip(html, x, y) {
  tooltip.innerHTML = html; tooltip.hidden = false;
  const w = tooltip.offsetWidth, h = tooltip.offsetHeight;
  let left = x + 14, top = y + 14;
  if (left + w > window.innerWidth - 8) left = x - w - 14;
  if (top + h > window.innerHeight - 8) top = y - h - 14;
  tooltip.style.left = Math.max(8, left) + "px"; tooltip.style.top = Math.max(8, top) + "px";
}
const hideTip = () => { tooltip.hidden = true; };
let toastTimer;
function toast(text) {
  const el = $("toast"); el.textContent = text; el.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => (el.hidden = true), 2200);
}
function rowNav(root, sel, go) {
  root.querySelectorAll(sel).forEach((tr) => {
    tr.addEventListener("click", () => go(tr));
    tr.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(tr); } });
  });
}

// ---------- шторка фильтров (телефон) ----------
let openSheetEl = null;
function openSheet(id) {
  const el = $(id); if (!el) return;
  openSheetEl = el; el.classList.add("open"); $("scrim").hidden = false; document.body.style.overflow = "hidden";
}
function closeSheet() {
  if (!openSheetEl) return;
  openSheetEl.classList.remove("open"); openSheetEl = null; $("scrim").hidden = true; document.body.style.overflow = "";
}

// ---------- тикер ----------
const TICKER_IDS = FAMS.flatMap((f) => [5, 6, 7].map((t) => matId(f, t)));
let tickerLoaded = false;
async function loadTicker() {
  await ensure(TICKER_IDS, { history: true });
  tickerLoaded = true; renderTicker();
}
function renderTicker() {
  if (!tickerLoaded) return;
  const items = [];
  for (const id of TICKER_IDS) {
    const s = pickSell(id); if (!s) continue;
    const ser = series7(id, s.city), p = parseId(id);
    const d = ser ? ser.delta : NaN;
    items.push(`<span><i class="t${p.t}"></i>${esc(p.name)} <b>${fmt(s.price)}</b>${isFinite(d) ? ` <span class="${d >= 0 ? "pos" : "neg"}">${fmtPct(d, true)}</span>` : ""}</span>`);
  }
  const box = $("ticker"), inn = $("ticker-in");
  if (!items.length) { box.hidden = true; return; }
  box.hidden = false;
  inn.innerHTML = items.join("") + items.join("");
  inn.classList.add("run");
}

// ---------- вкладка «Цены» ----------
function pricesGroups() {
  const groups = [];
  // порядок: тир → сырьё, потом материал → зачарования подряд (T6 .0, T6 .1, блок T6, T7 .0, T7 .1 …)
  for (const f of S.pFams) {
    const ids = [];
    for (const t of S.pTiers) {
      const es = S.pEnchs.filter((e) => !e || t >= 4);
      if (S.pKind !== "mat") for (const e of es) if (!(FAM[f].stone && e > 3)) ids.push(rawId(f, t, e));
      if (S.pKind !== "raw") for (const e of es) if (!(FAM[f].stone && e > 0)) ids.push(matId(f, t, e));
    }
    groups.push({ f, ids: [...new Set(ids)] });
  }
  return groups;
}
const pricesIds = () => pricesGroups().flatMap((g) => g.ids);
function renderPricesControls() {
  famChips($("p-fam"), S.pFams, (v) => { S.pFams = v; save(); openPrices(); });
  chips($("p-tiers"), tierItems(ALL_TIERS), (v) => S.pTiers.includes(v), (v) => { S.pTiers = toggleIn(S.pTiers, v, ALL_TIERS); save(); openPrices(); }, tierCls);
  chips($("p-ench"), ENCH_ITEMS, (v) => S.pEnchs.includes(v), (v) => { S.pEnchs = toggleIn(S.pEnchs, v, ENCHS); save(); openPrices(); }, enchCls);
  chips($("p-mode"), [["order", "Своим ордером"], ["now", "Сразу"]], (v) => v === S.pMode, (v) => { S.pMode = v; save(); renderPricesControls(); renderPricesTable(); renderPricesWidgets(); });
  $("p-legend").innerHTML = S.pMode === "order"
    ? `<span><span class="ptag s">продают</span>самый дешёвый лот. Обведён самый дорогой: там выгоднее выставить свой лот на продажу</span>
       <span><span class="ptag b">покупают</span>лучший ордер на закупку. Обведён самый дешёвый: там дешевле всего купить своим ордером</span>`
    : `<span><span class="ptag s">продают</span>самый дешёвый лот. Обведён самый дешёвый: там дешевле всего купить сразу</span>
       <span><span class="ptag b">покупают</span>лучший ордер на закупку. Обведён самый дорогой: там дороже всего продать сразу</span>`;
  $("p-legend").innerHTML += `<span class="lg-colors">Рядом с ценой — маржа, если купить по этой цене. <b>Сырьё</b> — с переработкой: материал тира ниже по обычной цене, продажа — средняя по городам «продаю» с учётом объёма, <b>материал</b> — ${S.pMat === "craft" ? "как материал для крафта тира выше (у T8 — перепродажа)" : "с перепродажей своим лотом в лучшем другом городе"}; вторая маржа — в подсказке. Цвет: <b class="g-ok">зелёный</b> — маржа ${nf0.format(calcSettings().m * 100)}% и больше, <b class="g-mid">жёлтый</b> — в плюсе, <b class="g-bad">красный</b> — в минусе. Если таблице тесно по ширине, маржа стоит под возрастом цены</span>`;
  chips($("p-mat"), [["resale", "Перепродажа"], ["craft", "Крафт тира выше"]], (v) => v === S.pMat, (v) => { S.pMat = v; save(); renderPricesControls(); renderPricesTable(); });
  chips($("p-kind"), [["all", "Всё"], ["raw", "Сырьё"], ["mat", "Материал"]], (v) => v === S.pKind, (v) => { S.pKind = v; save(); openPrices(); });
  const parts = [famsText(S.pFams), tiersText(S.pTiers)];
  if (S.pEnchs.join() !== "0") parts.push(S.pEnchs.map((e) => "." + e).join(" "));
  if (S.pKind !== "all") parts.push(S.pKind === "raw" ? "сырьё" : "материал");
  $("p-fsum").textContent = parts.join(" · ");
  const cnt = (S.pFams.length !== FAMS.length) + (S.pTiers.length !== ALL_TIERS.length) + (S.pEnchs.join() !== "0") + (S.pKind !== "all");
  $("p-fcount").textContent = cnt || "";
  const n = pricesIds().length;
  $("p-show").textContent = `Показать ${n} ${plural(n, ["предмет", "предмета", "предметов"])}`;
}
function cityQuotes(id, cities) {
  let minSell = Infinity, maxSell = -Infinity, minBuy = Infinity, maxBuy = -Infinity;
  const q = {};
  for (const c of cities) {
    const s = liveOf(id, c, "sell"), b = liveOf(id, c, "buy");
    if (s && !s.manual) { const r = oddPrice(id, c, "sell", s.p); if (r) { s.odd = true; s.ref = r; } }
    if (b && !b.manual) { const r = oddPrice(id, c, "buy", b.p); if (r) { b.odd = true; b.ref = r; } }
    q[c] = { s, b };
    // лучшая цена для покупки — только среди городов «покупаю», для продажи — среди «продаю»
    const canB = S.settings.buyC.includes(c), canS = S.settings.sellC.includes(c);
    if (s && !s.odd && s.age <= maxAge()) { if (canB) minSell = Math.min(minSell, s.p); if (canS) maxSell = Math.max(maxSell, s.p); }
    if (b && !b.odd && b.age <= maxAge()) { if (canB) minBuy = Math.min(minBuy, b.p); if (canS) maxBuy = Math.max(maxBuy, b.p); }
  }
  // «сразу»: купить по самому дешёвому лоту, продать в самый дорогой ордер;
  // «своим ордером»: купить ордером там, где ордера дешевле всего, продать лотом там, где лоты дороже всего
  const order = S.pMode === "order";
  return { q, minSell, maxBuy, bestS: order ? maxSell : minSell, bestB: order ? minBuy : maxBuy };
}
// для зачарованного камня div = 2/4/8: при наведении видно цену в пересчёте на обычный
// M — что значит маржа у этой цены (marginModel), city — город ячейки
function pv(o, kind, best, div = 1, M = null, city = "") {
  if (!o) return `<span class="pv none">—</span>`;
  if (o.odd) {
    const r = o.ref, tip = kind === "b"
      ? `Ордер сильно ниже обычных сделок: за неделю 80% сделок прошли дороже ${fmt(r.p20)}, а этот ордер меньше 60% от этого. Скорее всего, устаревший или ловушка. В расчётах не учитывается`
      : `Лот сильно дороже обычных сделок: за неделю 80% сделок прошли не дороже ${fmt(r.p80)}, а этот лот выше этого больше чем на 30%. В расчётах не учитывается`;
    return `<span class="pv odd" title="${esc(tip)}">${fmt(o.p)}</span>`;
  }
  const r = M ? M.at(o, kind, city) : { m: NaN, g: "" }, mg = r.m, g = r.g || "";
  const pm = isFinite(mg) ? `${mg < 0 ? "−" : ""}${nf0.format(Math.abs(mg * 100))}%` : "";
  const tip = [div > 1 ? `как .0: ${fmt(o.p / div)}` : "", pm ? (r.why.includes("%") ? r.why : `${r.why} — маржа ${pm}`) : "", g ? LIM_TXT[g] : ""].filter(Boolean).join(" · ");
  return `<span class="pv${best ? ` best-${kind}` : ""}${g ? " g-" + g : ""}"${tip ? ` title="${esc(tip)}"` : ""}>${fmt(o.p)}${o.manual ? MSTAR : ""}${pm ? `<small class="pm">${pm}</small>` : ""}</span>`;
}
// Сырьё оцениваем как будущую переработку: маржа, если купить по этой цене и переработать (цвет — по порогу «бери до» или своему лимиту).
// Материал — как товар: маржа перепродажи, если купить по этой цене и продать своим лотом в лучшем другом городе из «продаю».
function marginModel(id, L) {
  const p = parseId(id); if (!p) return null;
  if (p.kind === "raw") return {
    at: (o) => ({ m: L && L.auto && L.auto.mAt ? L.auto.mAt(o.p) : NaN, g: limGrade(L, o.p), why: `переработка: купить по этой цене и переработать${L && L.auto ? ", " + L.auto.why : ""}` }),
  };
  const c = calcSettings(p.f), target = c.m, fee = listingFee(), stone = !!FAM[p.f].stone, e = stone ? 0 : p.e;
  // перепродажа — как в виджете перепродажи: не дороже обычных цен (P80 за неделю) и где покупают хотя бы ARB_MIN_VOL в день
  const sells = sellCities().map((cc) => { const o = sellIn(id, cc); return o && { c: cc, p: o.price, vol: o.vol }; })
    .filter((x) => x && !(isFinite(x.vol) && x.vol < ARB_MIN_VOL)).sort((a, b) => b.p - a.p);
  // крафт тира выше: этот материал — «тир ниже» в рецепте T+1, сырьё и продажа T+1 — по обычным ценам за неделю
  const t2 = p.t + 1, up = t2 <= 8 && N[t2] ? {
    raw: stone ? typicalRaw(p.f, t2, true) : typical(rawId(p.f, t2, e), "buy", true), sell: sellAvg(matId(p.f, t2, e)), name: itemLabel(matId(p.f, t2, e)),
  } : null;
  const grade = (m) => (!isFinite(m) ? "" : m >= target ? "ok" : m >= 0 ? "mid" : "bad");
  const pct = (m) => `${m < 0 ? "−" : "+"}${nf0.format(Math.abs(m * 100))}%`;
  return {
    at: (o, side, city) => {
      const paid = side === "b" ? (o.p + 1) * orderFee() : o.p, how = side === "b" ? "своим ордером" : "по этому лоту";
      const dest = sells.find((x) => x.c !== city);
      const mr = dest ? (dest.p * (1 - fee) - paid) / paid : NaN;
      const mc = up && up.raw && up.sell ? economics(t2, up.raw.med, paid, up.sell.med, c, e).margin : NaN;
      const craft = S.pMat === "craft" && up, m = craft ? mc : mr;
      const parts = [
        isFinite(mr) ? `перепродажа ${pct(mr)}: купить ${how}, продать своим лотом в ${dest.c} по ~${fmt(dest.p)}` : "",
        isFinite(mc) ? `для крафта ${lc1(up.name)} ${pct(mc)}: сырьё T${t2} по обычной цене, продажа ~${fmt(up.sell.med)} ${up.sell.where}` : "",
      ].filter(Boolean);
      if (craft) parts.reverse();
      return { m, g: grade(m), why: parts.join(" · ") };
    },
  };
}
// ---- выгодные цены: автоматический лимит по марже и обычным ценам рецепта, либо свой ----
// сырьё — «покупай до», материал — «продавай от». Две другие цены рецепта — обычные цены сделок за неделю.
const LIM_TXT = { ok: "даёт желаемую маржу", mid: "в плюсе, но маржа ниже желаемой", bad: "в минусе" };
function autoLimit(id) {
  const p = parseId(id); if (!p || p.t < 4) return null;
  const c = calcSettings(p.f), stone = !!FAM[p.f].stone, e = stone ? 0 : p.e;
  if (p.kind === "raw") {
    const sell = sellAvg(matId(p.f, p.t, e)), prev = typical(matId(p.f, p.t - 1, e), "buy", true);
    if (!sell || !prev) return null;
    const o = economics(p.t, 0, prev.med * c.bf, sell.med, c, e), d = stone && p.e ? c.mult[p.e - 1] : 1;
    // маржа при покупке по цене x (цена за штуку этого камня; переводим в обычный)
    const mAt = (x) => economics(p.t, x / d, prev.med * c.bf, sell.med, c, e).margin;
    return { side: "buy", lim: o.maxRaw(c.m) * d, be: o.maxRaw(0) * d, mAt, why: `при продаже ${lc1(itemLabel(matId(p.f, p.t, e)))} ~${fmt(sell.med)} ${sell.where} и ${lc1(itemLabel(matId(p.f, p.t - 1, e)))} ~${fmt(prev.med)}` };
  }
  const raw = stone ? typicalRaw(p.f, p.t, true) : typical(rawId(p.f, p.t, e), "buy", true), prev = typical(matId(p.f, p.t - 1, e), "buy", true);
  if (!raw || !prev) return null;
  const o = economics(p.t, raw.med, prev.med * c.bf, 1, c, e);
  const mAt = (x) => economics(p.t, raw.med, prev.med * c.bf, x, c, e).margin;
  return { side: "sell", lim: o.minSell(c.m), be: o.minSell(0), mAt, why: `при сырье ~${fmt(raw.med)} и ${lc1(itemLabel(matId(p.f, p.t - 1, e)))} ~${fmt(prev.med)}` };
}
function limitOf(id) {
  const a = autoLimit(id), own = num((S.limits || {})[id]), p = parseId(id);
  if (isFinite(own) && own > 0 && p && p.kind === "raw") return { side: p && p.kind === "raw" ? "buy" : "sell", lim: own, be: a ? a.be : NaN, auto: a, own: true };
  return a && isFinite(a.lim) ? { ...a, auto: a, own: false } : null;
}
function limGrade(L, p) {
  if (!L || !isFinite(p)) return "";
  const buy = L.side === "buy";
  if (buy ? p <= L.lim : p >= L.lim) return "ok";
  if (isFinite(L.be) && (buy ? p <= L.be : p >= L.be)) return "mid";
  return "bad";
}
// ids, история которых нужна для автоматических лимитов
function limitIds(ids) {
  const out = [];
  for (const id of ids) {
    const p = parseId(id); if (!p || p.t < 4) continue;
    const e = FAM[p.f].stone ? 0 : p.e;
    out.push(matId(p.f, p.t, e), matId(p.f, p.t - 1, e));
    if (p.kind === "mat") {
      if (FAM[p.f].stone) for (let k = 0; k <= 3; k++) out.push(rawId(p.f, p.t, k)); else out.push(rawId(p.f, p.t, e));
      // «Крафт тира выше»: этот материал идёт в рецепт T+1 — нужны сырьё и продажа T+1
      if (p.t < 8) { out.push(matId(p.f, p.t + 1, e)); if (FAM[p.f].stone) for (let k = 0; k <= 3; k++) out.push(rawId(p.f, p.t + 1, k)); else out.push(rawId(p.f, p.t + 1, e)); }
    }
  }
  return [...new Set(out)];
}
function limitLine(id) {
  const L = limitOf(id); if (!L) return "";
  const pre = L.side === "buy" ? "бери до" : "продавай от", mm = nf0.format(calcSettings(parseId(id).f).m * 100);
  const tip = L.own ? `Твой лимит. Расчёт сайта: ${L.auto ? fmt(L.auto.lim) + " для маржи " + mm + "%, " + L.auto.why : "нет данных"}` : `Для маржи ${mm}% ${L.why}. Нажми ✎, чтобы задать свой`;
  // свой лимит задаётся только для сырья: у материала цвет — по перепродаже, а «продавай от» — справка для продажи своих блоков
  const raw = L.side === "buy";
  return `<span class="lim-line" title="${esc(raw ? tip : `Для маржи ${mm}% ${L.auto ? L.auto.why : ""}: от какой цены продавать свои блоки после переработки`)}">${pre} <b>${fmt(L.lim)}</b>${L.own ? " (свой)" : ""}${isFinite(L.be) ? ` · безубыток ${fmt(L.be)}` : ""}${raw ? ` <button type="button" class="lim-edit" data-lim="${esc(id)}" aria-label="Задать свой лимит">✎</button>` : ""}</span>`;
}
const stoneDiv = (info) => (info && FAM[info.f].stone && info.kind === "raw" && info.e ? calcSettings(info.f).mult[info.e - 1] || 1 : 1);
// возраст цены; pm2 — та же маржа, что в .pm, но под возрастом: видна, когда таблице тесно (класс pm-stack)
const pa = (o, kind = "", M = null, city = "") => {
  if (!o) return `<span class="pa"></span>`;
  const r = M && !o.odd ? M.at(o, kind, city) : null;
  return `<span class="pa${o.age > maxAge() ? " old" : ""}">${fmtAge(o.age)}${r && isFinite(r.m) ? `<small class="pm2${r.g ? " g-" + r.g : ""}">${r.m < 0 ? "−" : ""}${nf0.format(Math.abs(r.m * 100))}%</small>` : ""}</span>`;
};
const cityRole = (c) => { const b = S.settings.buyC.includes(c), s = S.settings.sellC.includes(c); return b && !s ? "только покупка" : s && !b ? "только продажа" : ""; };
function renderPricesTable() {
  const groups = pricesGroups(), cities = activeCities(), tbl = $("p-table"), cards = $("p-cards");
  let h = `<thead><tr><th scope="col">Ресурс</th><th class="tagcol"></th>${cities.map((c) => `<th scope="col" class="cityh" style="color:${CITY_COLOR[c]}">${c}${cityRole(c) ? `<small>${cityRole(c)}</small>` : ""}</th>`).join("")}</tr></thead><tbody>`;
  let m = "", any = false;
  for (const g of groups) {
    if (!g.ids.length) continue;
    any = true;
    if (groups.length > 1) {
      h += `<tr class="group"><td colspan="${cities.length + 2}">${FAM[g.f].tab}<span>бонусный город: ${FAM[g.f].city}</span></td></tr>`;
      m += `<div class="k">${FAM[g.f].tab} · бонусный город ${FAM[g.f].city}</div>`;
    }
    let prevT = null; // новый тир внутри ресурса — линия-разделитель цвета тира
    for (const id of g.ids) {
      const info = parseId(id), rec = cur[`${S.settings.server}|${id}`];
      const tNew = info.t !== prevT, tStart = prevT !== null && tNew; prevT = info.t;
      if (tNew) m += `<div class="k tdiv" style="--tc:var(--t${info.t})">T${info.t}</div>`;
      const { q, bestS, bestB } = cityQuotes(id, cities);
      const sel = id === S.pItem ? " sel" : "";
      const ll = limitLine(id), L = limitOf(id), M = marginModel(id, L);
      const head = `<div class="item">${icon(id, 40)}<div class="iname"><b>${esc(info.name)}${favBtn(id, true)}</b><small>${info.kind === "raw" ? "сырьё" : "материал"}${stoneDiv(info) > 1 ? ` · 1 шт. = ${nf1.format(stoneDiv(info))} обычных` : ""}</small>${ll}</div></div>`;
      const dv = stoneDiv(info);
      h += `<tr tabindex="0" data-id="${esc(id)}" class="${sel}${tStart ? " tstart" : ""}"${tStart ? ` style="--tc:var(--t${info.t})"` : ""}><td>${head}</td><td class="tagcol"><div class="tags"><span class="ptag s">продают</span><span class="ptag b">покупают</span></div></td>`;
      m += `<section class="panel card${sel}" tabindex="0" data-id="${esc(id)}"><div class="card-h">${head.replace('<div class="item">', "").replace(/<\/div>$/, "")}</div>`
        + (rec ? `<div class="m-city m-headrow"><span></span><span class="ptag s">продают</span><span class="ptag b">покупают</span></div>` : "");
      for (const c of cities) {
        const { s, b } = q[c];
        if (!rec) { h += `<td><span class="empty">…</span></td>`; continue; }
        // лучшая цена подсвечивается только там, где эта сторона сделки разрешена в «Условиях»
        const ord = S.pMode === "order", inB = S.settings.buyC.includes(c), inS = S.settings.sellC.includes(c);
        const bs = s && s.p === bestS && s.age <= maxAge() && (ord ? inS : inB), bb = b && b.p === bestB && b.age <= maxAge() && (ord ? inB : inS);
        h += `<td><div class="cell">${pv(s, "s", bs, dv, M, c)}${pa(s, "s", M, c)}${pv(b, "b", bb, dv, M, c)}${pa(b, "b", M, c)}</div></td>`;
        if (s || b) m += `<div class="m-city">${cityHtml(c)}<span class="m-v">${pv(s, "s", bs, dv, M, c)}${pa(s)}</span><span class="m-v">${pv(b, "b", bb, dv, M, c)}${pa(b)}</span></div>`;
      }
      if (!rec) m += `<div class="m-line"><span class="k">Загружаю…</span></div>`;
      else if (cities.every((c) => !q[c].s && !q[c].b)) m += `<div class="m-line"><span class="k">Нет цен ни в одном городе</span></div>`;
      h += "</tr>"; m += "</section>";
    }
  }
  if (!any) {
    const msg = "Для такого фильтра предметов нет. Зачарованные ресурсы бывают только с T4, у камня нет зачарованных блоков.";
    h += `<tr><td class="msg" colspan="${cities.length + 2}">${msg}</td></tr>`;
    m = `<div class="panel card"><span class="k">${msg}</span></div>`;
  }
  tbl.innerHTML = h + "</tbody>";
  cards.innerHTML = m;
  const pick = (el) => {
    const again = S.pItem === el.dataset.id;
    S.pItem = again ? null : el.dataset.id; arbItem = S.pItem; save(); renderPricesTable(); openSelected();
    if (again) return;
    if (isMobile()) $("p-widgets").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  rowNav(tbl, "tbody tr[data-id]", pick);
  // свой лимит: ✎ у названия предмета
  [tbl, cards].forEach((root) => root.querySelectorAll("[data-lim]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    const id = b.dataset.lim, p = parseId(id), L = limitOf(id), A = autoLimit(id);
    const what = p.kind === "raw" ? "покупаю не дороже" : "продаю не дешевле";
    const v = window.prompt(`${itemLabel(id)}: ${what} (пусто — считать автоматически${A ? `, сейчас расчёт ${fmt(A.lim)}` : ""})`, L && L.own ? String(L.lim) : "");
    if (v === null) return;
    S.limits = { ...(S.limits || {}) };
    const n = num(String(v).replace(/\s/g, "").replace(",", "."));
    if (isFinite(n) && n > 0) S.limits[id] = n; else delete S.limits[id];
    save(); renderPricesTable();
  })));
  rowNav(cards, ".card[data-id]", pick);
  fitMargins();
}
// маржа — справа от цены; если таблица не влезает по ширине, переносим её под возраст цены, но не прячем
function fitMargins() {
  const tbl = $("p-table"), box = tbl.parentElement;
  tbl.classList.remove("pm-stack", "tight");
  if (!box.offsetParent) return;
  const over = () => box.scrollWidth > box.clientWidth + 1;
  if (over()) tbl.classList.add("tight");
  if (over()) tbl.classList.add("pm-stack");
}
let fitTimer;
window.addEventListener("resize", () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => { if (S.view === "prices") fitMargins(); }, 150); });
function listingFee() { const f = +S.settings.fee; return (f === 0.04 ? 0.065 : f === 0.08 ? 0.105 : f) + SETUP * relists(); }
function renderPricesWidgets() {
  const box = $("p-widgets"), ids = pricesIds();
  const chosen = S.pItem && ids.includes(S.pItem) ? S.pItem : null;
  // ничего не выбрано — слева предмет из лучшей перепродажи, иначе первый предмет с ценами
  const id = chosen || (bestRoutes()[0] || {}).id || ids.find((x) => { const r = cur[`${S.settings.server}|${x}`]; return r && Object.keys(r.cities).length; });
  if (!id) { box.innerHTML = `<div class="panel widget span2"><p class="w-empty">${pending > 0 ? "Загружаю цены…" : "Для этого фильтра нет цен."}</p></div>`; return; }
  const info = parseId(id), cities = activeCities();
  const { q } = cityQuotes(id, cities);
  const order = S.pMode === "order";
  let lo = null, hi = null;
  for (const c of cities) {
    const s = q[c].s, b = q[c].b;
    const buySide = order ? b : s, sellSide = order ? s : b;
    if (S.settings.buyC.includes(c) && buySide && !buySide.odd && buySide.age <= maxAge() && (!lo || buySide.p < lo.p)) lo = { ...buySide, city: c };
    if (S.settings.sellC.includes(c) && sellSide && !sellSide.odd && sellSide.age <= maxAge() && (!hi || sellSide.p > hi.p)) hi = { ...sellSide, city: c };
  }
  const ser = series7(id);
  const dv = stoneDiv(info);
  const quote = (title, o, color, what) => `<div class="inset"><div class="k">${title}</div>`
    + (o ? `<div class="bigv" style="color:${color}">${fmt(o.p)}${dv > 1 ? ` <span class="eq" style="font-size:15px">(.0 — ${fmt(o.p / dv)})</span>` : ""}</div><div>${cityHtml(o.city)} <span class="k">${what}, ${fmtAge(o.age)} назад</span></div>` : `<div class="bigv empty">—</div><div class="k">нет свежих цен</div>`) + `</div>`;
  let w1 = `<div class="panel widget sel-w">
    <div class="item">${icon(id, 52)}<div class="iname" style="flex:1"><span class="k">${chosen ? "Выбрано в таблице" : "Из лучшей перепродажи · нажми на строку, чтобы выбрать"}</span><b style="font-size:20px">${esc(info.name)}</b></div>
      ${ser ? `<div class="tl-v">${spark(ser.vals, 120, 34)}<span class="k">${fmtPct(ser.delta, true)} за 7 дней</span></div>` : ""}</div>
    <div class="pair">${order ? quote("Купить своим ордером дешевле всего", lo, "var(--good)", "лучший ордер сейчас") + quote("Продать своим лотом дороже всего", hi, "var(--bad)", "самый дешёвый лот сейчас")
      : quote("Купить сразу дешевле всего", lo, "var(--bad)", "лот") + quote("Продать сразу дороже всего", hi, "var(--good)", "ордер")}</div></div>`;

  box.innerHTML = w1 + arbWidget();
  box.querySelectorAll("[data-arb]").forEach((el) => el.addEventListener("click", () => {
    const v = el.dataset.arb;
    if (v === "best") { arbItem = null; S.pItem = null; } else { arbItem = v; S.pItem = v; }
    save(); renderPricesTable(); openSelected();
  }));
}
// перепродажа: купить лот в одном городе, выставить свой лот в другом
let arbItem = null; // null — лучший маршрут среди показанных; иначе — для выбранного предмета
const ARB_MIN_VOL = 100;
function routesFor(id) {
  const cities = activeCities(), { q } = cityQuotes(id, cities), fee = listingFee(), out = [];
  for (const a of buyCities()) for (const b of sellCities()) {
    if (a === b) continue;
    const sa = q[a].s, sb = q[b].s;
    if (!sa || !sb || sa.odd || sb.odd || sa.age > maxAge() || sb.age > maxAge()) continue;
    const hs = histStats(id, b), ref = refStats(id, b);
    if (oddPrice(id, a, "buy", sa.p) && sa.p < (ref ? ref.med : 0) * 0.5) continue; // подозрительно дешёвый лот — скорее всего, пара штук
    const sell = ref ? Math.min(sb.p, ref.p80) : sb.p; // как в «Переработке»: продажа не дороже P80 за неделю
    const net = sell * (1 - fee) - sa.p;
    out.push({ id, a, b, buy: sa.p, sell, net, pct: net / sa.p, vol: hs ? hs.vol : NaN, capped: sell < sb.p });
  }
  return out.sort((x, y) => y.pct - x.pct);
}
// лучший маршрут по каждому предмету из таблицы; только где в городе продажи покупают хотя бы ARB_MIN_VOL в день
function bestRoutes() {
  const best = [];
  for (const id of pricesIds()) {
    const r = routesFor(id).find((x) => x.net > 0 && x.vol >= ARB_MIN_VOL);
    if (r) best.push(r);
  }
  return best.sort((x, y) => y.pct - x.pct);
}
function arbWidget() {
  const fee = listingFee();
  const sq = (c, label, price) => `<div class="sq${CITY_IMG.has(c) ? " bg-" + c.replace(/\s/g, "") : ""}" style="--cc:${CITY_COLOR[c]}"><small>${label}</small><b>${esc(c)}</b><span>${fmt(price)}</span></div>`;
  const big = (r) => `<div class="arb">${sq(r.a, "Купи в", r.buy)}<svg class="arrow" viewBox="0 0 28 28" aria-hidden="true"><path d="M4 14h18M16 7l7 7-7 7"/></svg>${sq(r.b, "Выставь лот в", r.sell)}
      <div class="arb-info"><div class="arb-pct ${r.net > 0 ? "pos" : "neg"}">${fmtPct(r.pct, true)}</div>
      <div style="font-weight:600">${fmtSigned(r.net)} с 1 шт.</div><div class="k">${fmtBig(r.net * STACK)} за стак</div>
      ${isFinite(r.vol) ? `<div class="k">в ${esc(r.b)} ~${nf0.format(r.vol)} в день</div>` : ""}</div></div>`;
  const head = (title, extra = "") => `<div class="w-head"><span class="k">${title}</span><span class="k">${extra || `после налога ${fmtPct(fee)}, за 1 шт.`}</span></div>`;
  if (arbItem && pricesIds().includes(arbItem)) {
    const id = arbItem, routes = routesFor(id);
    let h = `<div class="panel widget">${head(`Перепродажа: ${esc(itemLabel(id))}`, `<button type="button" class="linkbtn" data-arb="best">✕ снять выбор</button>`)}`;
    if (!routes.length) return h + `<p class="w-empty">Нужны свежие лоты хотя бы в двух городах.</p></div>`;
    h += big(routes[0]);
    if (routes[0].net <= 0) h += `<p class="w-empty">Сейчас перепродажа этого предмета не окупается: показан наименее убыточный маршрут.</p>`;
    const more = routes.slice(1, 4).filter((x) => x.net > 0);
    if (more.length) h += `<div class="routes"><span>Ещё маршруты:</span>${more.map((x) => `<span>${cityHtml(x.a)} → ${cityHtml(x.b)} <b class="pos">${fmtPct(x.pct, true)}</b></span>`).join("")}</div>`;
    return h + `</div>`;
  }
  const best = bestRoutes();
  let h = `<div class="panel widget">${head("Лучшая перепродажа между городами", `среди показанных, налог ${fmtPct(fee)}`)}`;
  if (!best.length) return h + `<p class="w-empty">${pending > 0 ? "Считаю маршруты…" : "Среди показанных в таблице сейчас нет выгодных маршрутов с заметным объёмом продаж."}</p></div>`;
  const r = best[0];
  h += `<button type="button" class="arb-item" data-arb="${esc(r.id)}">${icon(r.id, 34)}<b>${esc(itemLabel(r.id))}</b><span class="k">подробнее →</span></button>` + big(r);
  if (best.length > 1) h += `<div class="routes routes-list">${best.slice(1, 4).map((x) => `<button type="button" class="route" data-arb="${esc(x.id)}">${icon(x.id, 26)}<span class="rn">${esc(itemLabel(x.id))}</span><span>${cityHtml(x.a)} → ${cityHtml(x.b)}</span><b class="pos">${fmtPct(x.pct, true)}</b></button>`).join("")}</div>`;
  return h + `</div>`;
}
async function openSelected() {
  renderPricesWidgets();
  if (S.pItem) { await ensure([S.pItem], { history: true }); if (S.view === "prices") renderPricesWidgets(); }
}
async function openPrices(force = false) {
  arbItem = S.pItem; // виджет перепродажи всегда про выбранную строку, а без выбора — про лучший маршрут
  renderPricesControls(); renderPricesTable(); renderPricesWidgets();
  await ensure(pricesIds(), { history: false, force });
  if (S.view !== "prices") return;
  const ids = pricesIds();
  if (S.pItem && !ids.includes(S.pItem)) S.pItem = null; // выбор сбрасывается, только если предмет пропал из фильтра
  if (arbItem && !ids.includes(arbItem)) arbItem = null;
  renderPricesControls(); renderPricesTable();
  await openSelected();
  await ensure([...ids, ...limitIds(ids)], { history: true });
  if (S.view === "prices") { renderPricesTable(); renderPricesWidgets(); } // с историей видно, какие цены нереальные
}

// ---------- вкладка «Переработка» ----------
// у камня зачарованных блоков нет: зачарованный камень сам подбирается в строке .0
const refineEnchs = (f) => (FAM[f].stone ? (S.rEnchs.includes(0) ? [0] : []) : S.rEnchs);
function refineIds() {
  const out = [];
  for (const f of S.rFams) for (const t of S.rTiers) for (const e of refineEnchs(f)) {
    if (FAM[f].stone) for (let k = 0; k <= 3; k++) out.push(rawId(f, t, k), rawId(f, t - 1, k));
    else out.push(rawId(f, t, e), rawId(f, t - 1, e));
    out.push(matId(f, t - 1, e), matId(f, t, e), matId(f, t - 2, e)); // тир ниже и два тира ниже — для «сделать самому»
  }
  return [...new Set(out)];
}
// себестоимость материала, если сделать его самому из рыночного сырья (для сравнения с покупкой)
function ownCost(f, t, e) {
  if (t < 3) return null;
  const c = calcSettings(f), raw = pickRaw(f, t, e), prev = pickBuy(matId(f, t - 1, e));
  if (!raw || !prev) return null;
  return { cost: economics(t, raw.paid, prev.paid, 1, { ...c, bf: 1 }, e).cost, raw, prev };
}
const OWN_BETTER = 0.03;
function refineAll() {
  const rows = [];
  for (const f of S.rFams) for (const t of S.rTiers) for (const e of refineEnchs(f)) {
    const c = calcSettings(f);
    const raw = pickRaw(f, t, e), prev = pickBuy(matId(f, t - 1, e)), sell = pickSell(matId(f, t, e));
    const row = { f, t, e, c, raw, prev, sell, ok: !!(raw && prev && sell), id: matId(f, t, e) };
    if (row.ok) {
      Object.assign(row, economics(t, raw.paid, prev.paid, sell.price, { ...c, bf: 1 }, e));
      const own = ownCost(f, t - 1, e);
      if (own && own.cost < prev.paid * (1 - OWN_BETTER)) {
        row.own = { ...own, save: 1 - own.cost / prev.paid, profit: economics(t, raw.paid, own.cost, sell.price, { ...c, bf: 1 }, e).profit };
      }
    }
    rows.push(row);
  }
  return rows;
}
function refineRows(all) {
  const key = { margin: (r) => r.margin, stack: (r) => r.profit, tier: null }[S.rSort];
  const rows = [...all].sort((a, b) => {
    if (a.ok !== b.ok) return a.ok ? -1 : 1;
    if (!key || !a.ok) return FAMS.indexOf(a.f) - FAMS.indexOf(b.f) || a.t - b.t || a.e - b.e;
    return key(b) - key(a);
  });
  return S.rOnlyPlus ? rows.filter((r) => r.ok && r.profit > 0) : rows;
}
const SORTS = [["margin", "Маржа"], ["stack", "За стак"], ["tier", "По тиру"]];
function renderRefineControls() {
  specPanel("r-spec", FAMS, () => renderRefine());
  famChips($("r-fam"), S.rFams, (v) => { S.rFams = v; save(); openRefine(); });
  chips($("r-tiers"), tierItems(REFINE_TIERS), (v) => S.rTiers.includes(v), (v) => { S.rTiers = toggleIn(S.rTiers, v, REFINE_TIERS); save(); openRefine(); }, tierCls);
  chips($("r-ench"), ENCH_ITEMS, (v) => S.rEnchs.includes(v), (v) => { S.rEnchs = toggleIn(S.rEnchs, v, ENCHS); save(); openRefine(); }, enchCls);
  chips($("r-sort"), SORTS, (v) => v === S.rSort, (v) => { S.rSort = v; save(); renderRefineControls(); renderRefine(); });
  const sm = $("r-sort-m");
  if (!sm.options.length) SORTS.forEach(([v, l]) => sm.add(new Option(l, v)));
  sm.value = S.rSort;
  $("r-onlyplus").checked = S.rOnlyPlus;
  const ps = $("r-pick"); ps.innerHTML = `<span class="flabel">Цены</span>${pickSeg()}`; bindPickSeg(ps);
  const parts = [famsText(S.rFams), tiersText(S.rTiers)];
  if (S.rEnchs.join() !== "0") parts.push(S.rEnchs.map((e) => "." + e).join(" "));
  if (S.rOnlyPlus) parts.push("в плюсе");
  $("r-fsum").textContent = parts.join(" · ");
  const cnt = (S.rFams.length !== FAMS.length) + (S.rTiers.length !== REFINE_TIERS.length) + (S.rEnchs.join() !== "0") + (S.rOnlyPlus ? 1 : 0);
  $("r-fcount").textContent = cnt || "";
}
// у зачарованного камня камня в рецепте столько же, а блоков тира ниже и блоков на выходе — в 2/4/8 раз больше
const stoneK = (r) => (r.raw && FAM[r.f].stone ? r.raw.ench || 0 : 0);
const stoneMult = (r) => { const k = stoneK(r); return k ? calcSettings(r.f).mult[k - 1] : 1; };
function recipeText(r) {
  const k = stoneK(r), m = stoneMult(r);
  if (!k) return `${itemLabel(rawId(r.f, r.t, r.e))} ×${N[r.t]} + ${itemLabel(matId(r.f, r.t - 1, r.e))}`;
  return `${itemLabel(rawId(r.f, r.t, k))} ×${N[r.t]} + ${itemLabel(matId(r.f, r.t - 1))} ×${nf1.format(m)} → ${nf1.format(m)} шт.`;
}
function rawUnitText(r) { return stoneK(r) ? `${lc1(itemLabel(rawId(r.f, r.t, stoneK(r))))}, на обычный ${fmt(r.raw.price)}` : ""; }
function lowNote(o, id) {
  return o && o.src === "low" ? `Лот ${lc1(itemLabel(id))} в ${o.city} (${fmt(o.live)}) заметно дешевле обычной цены там (${fmt(o.med)}). Возможно, по такой цене выставлено мало, поэтому в расчёте взято ${fmt(o.price)}.` : "";
}
function whereCell(o, extra = "", price, lowId) {
  if (!o) return `<td><span class="empty">нет цены</span></td>`;
  const tag = o.src === "hist" ? `<span class="tag" title="Свежего лота нет, взята медиана за 7 дней">история</span>` : o.src === "cap" ? `<span class="tag" title="Лот дороже обычного, взят P80 за 7 дней">P80</span>`
    : o.src === "low" ? `<span class="tag" title="${esc(lowNote(o, lowId || ""))}">дёшево?</span>`
    : o.src === "order" ? `<span class="tag ord" title="Цена своего ордера на закупку: лучший ордер в городе +1, плюс 2,5% комиссии. Ордер исполняется не сразу">ордер</span>` : "";
  if (o.src === "order" && !extra) extra = isFinite(o.vol) ? `продаётся ~${nf0.format(o.vol)} в день` : "объём продаж неизвестен";
  return `<td${midTitle(o)}><span class="v">${fmt(price ?? o.price)}</span>${tag}<div class="where">${cityHtml(o.city)}<span class="age">${o.age !== undefined ? fmtAge(o.age) : ""}</span></div>${extra ? `<small>${extra}</small>` : ""}</td>`;
}
function liqHtml(vol) {
  const l = liquidity(vol);
  return `<span class="liq ${l.cls}" title="${esc(l.txt)}">${isFinite(vol) ? nf0.format(vol) + " в день" : "продажи неизвестны"}</span>`;
}
function marginBar(r, target) {
  const col = levelColor(r.margin, r.profit, target), w = Math.max(6, Math.min(100, Math.abs(r.margin) / 0.3 * 100));
  return `<div class="mcell"><span class="mbar"><i style="width:${w}%;background:linear-gradient(90deg,var(--accent),${col})"></i></span><span class="mval" style="color:${col}">${nf0.format(r.margin * 100)}%</span></div>`;
}
function renderRefineWidgets(all) {
  const plus = all.filter((r) => r.ok && r.profit > 0);
  const byMargin = [...plus].sort((a, b) => b.margin - a.margin), byStack = [...plus].sort((a, b) => b.profit - a.profit);
  const box = $("r-widgets");
  if (!plus.length) {
    const loading = all.length && all.every((r) => !r.ok) && pending > 0;
    box.innerHTML = `<div class="panel widget best span2"><div class="w-head"><span class="k">Лучшее прямо сейчас</span></div><p class="w-empty">${loading ? "Загружаю цены…" : "При этих условиях сейчас ничего не выходит в плюс. Попробуй другие тиры, ресурсы или фокус в условиях."}</p></div>`;
    return;
  }
  const b = byMargin[0], c = b.c, rawName = itemLabel(rawId(b.f, b.t, b.raw.ench && FAM[b.f].stone ? b.raw.ench : b.e));
  const line = (lbl, o, val, cls = "") => `<div class="b-line"><span class="b-lbl">${lbl}</span><span class="b-where">${o ? cityHtml(o.city) + `<span class="age">${srcAge(o)}</span>` : ""}</span><b class="b-val ${cls}">${val}</b></div>`;
  const liq = liquidity(b.sell.vol);
  let h = `<div class="panel widget best span2" style="--tc:var(--t${b.t})">
    <div class="w-head"><span class="k">Лучшее прямо сейчас</span><span class="k">по марже${c.bonus ? ", с бонусом дня" : ""}</span></div>
    <div class="b-head">${icon(b.id, 64)}<div class="b-txt"><div class="b-title">${esc(itemLabel(b.id))}</div><div class="b-recipe">${esc(recipeText(b))}</div></div><div class="b-pct">${nf0.format(b.margin * 100)}%</div></div>
    <div class="b-list inset">
      ${line(`${b.raw.src === "order" ? "Ордер на" : "Купи"} ${esc(lc1(rawName))}, ${N[b.t]} на крафт`, b.raw, fmt(b.raw.unit))}
      ${line(`${b.prev.src === "order" ? "Ордер на" : "Купи"} ${esc(lc1(itemLabel(matId(b.f, b.t - 1, b.e))))}, ${nf1.format(stoneMult(b))} на крафт`, b.prev, fmt(b.prev.price))}
      ${line(`Продай ${esc(lc1(itemLabel(b.id)))}`, b.sell, fmt(b.sell.price))}
      <div class="b-line"><span class="b-lbl">Прибыль за стак 999</span><span class="b-where"><span class="liq ${liq.cls}" title="${esc(liq.txt)}">${isFinite(b.sell.vol) ? "продаётся " + nf0.format(b.sell.vol) + " в день" : "объём продаж неизвестен"}</span></span><b class="b-val pos">${fmtBig(b.profit * STACK)}</b></div>
    </div>${[lowNote(b.raw, rawId(b.f, b.t, stoneK(b) || b.e)), lowNote(b.prev, matId(b.f, b.t - 1, b.e))].filter(Boolean).map((t) => `<p class="k" style="margin:0;color:var(--warn)">Осторожно: ${esc(t)}</p>`).join("")}</div>`;
  const tops = {
    margin: { rows: byMargin, val: (r) => nf0.format(r.margin * 100) + "%", sub: (r) => fmtBig(r.profit * STACK) + " за стак" },
    stack: { rows: byStack, val: (r) => fmtBig(r.profit * STACK), sub: (r) => "маржа " + nf0.format(r.margin * 100) + "%" },
    focus: { rows: all.map((r) => ({ r, f: focusInfo(r) })).filter((x) => x.f && x.f.profit > 0).sort((a, b) => b.f.perPoint - a.f.perPoint).map((x) => ({ ...x.r, fi: x.f })),
      val: (r) => `${fmt(r.fi.perPoint)} за очко`, sub: (r) => `${fmtBig(r.fi.profit * STACK)} за стак` },
  };
  const tp = tops[S.rTop] ? S.rTop : "margin", cur = tops[tp];
  const already = S.settings.rrr === "0.539" || S.settings.rrr === "0.435";
  h += `<div class="panel widget span2 tops"><div class="w-head"><div class="seg" role="group" aria-label="Список">${[["margin", "По марже"], ["stack", "За стак"], ["focus", "На фокус"]].map(([v, l]) => `<button type="button" data-top="${v}" aria-pressed="${v === tp}">${l}</button>`).join("")}</div>`
    + `<span class="k">${tp === "focus" ? "серебра на 1 очко фокуса, с твоими специализациями" : ""}</span></div>`
    + (tp === "focus" && already ? `<p class="w-empty">В «Условиях» уже выбран возврат с фокусом. Чтобы сравнить, выбери возврат без фокуса: тогда видно, сколько добавляет фокус.</p>`
      : !cur.rows.length ? `<p class="w-empty">Пока нечего показать.</p>`
      : `<div class="tl">${cur.rows.slice(0, 5).map((r) => `<button type="button" class="tl-row" data-key="${rowKey(r)}">${icon(r.id, 38)}<span class="tl-name">${esc(itemLabel(r.id))}</span><span class="tl-v"><b class="pos">${cur.val(r)}</b><span class="age">${cur.sub(r)}</span></span></button>`).join("")}</div>`)
    + `</div>`;
  box.innerHTML = h;
  box.querySelectorAll("[data-top]").forEach((b) => b.addEventListener("click", () => { S.rTop = b.dataset.top; save(); renderRefineWidgets(all); }));
  box.querySelectorAll(".tl-row").forEach((el) => el.addEventListener("click", () => openRow(el.dataset.key)));
}
// раскрыть строку таблицы и прокрутить к ней
function openRow(key) {
  rOpen.add(key); renderRefine();
  const el = document.querySelector(`${isMobile() ? "#r-cards .card" : "#r-table tr.rrow"}[data-key="${key}"]`);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
}
// ---------- специализации: сколько фокуса уходит на самом деле ----------
// Из игровых данных (achievements.json, gamedata.json): каждый уровень ветки даёт 2,5% эффективности своему предмету
// и немного — всей категории; каждые 100% эффективности уменьшают расход фокуса вдвое (1,00695555 ^ 100 = 2)
const SPEC_OWN = 2.5, SPEC_CUT = 1.00695555005672, SPEC_MAX = 100;
// [ключ, подпись, бонус всей категории за уровень]
const SPEC_NODES = {
  pot: [["BASE", "Алхимик", 0.3], ["HEAL", "Здоровье", 0.225], ["ENERGY", "Энергия", 0.225], ["REVIVE", "Гигант", 0.225], ["STONESKIN", "Защита", 0.225], ["SLOWFIELD", "Вязкая настойка", 0.225], ["COOLDOWN", "Яд", 0.225], ["CLEANSE", "Невидимость", 0.225],
    ["ACID", "Кислотное", 0.1125], ["MOB_RESET", "Успокаивающее", 0.1125], ["CLEANSE2", "Очищающее", 0.1125], ["BERSERK", "Берсерк", 0.1125], ["LAVA", "Адское пламя", 0.1125], ["GATHER", "Собиратель", 0.1125], ["TORNADO", "Буря в стакане", 0.1125], ["LIFEWARD", "Обереги", 0.1125], ["ALCOHOL", "Самогон", 0.225]],
  meal: [["BASE", "Повар", 0.3], ["SOUP", "Супы", 0.3], ["SALAD", "Салаты", 0.3], ["PIE", "Пироги", 0.3], ["OMELETTE", "Омлеты", 0.3], ["ROAST", "Жареное", 0.3], ["STEW", "Жаркое", 0.3], ["SANDWICH", "Сэндвичи", 0.3], ["PRODUCTS", "Мука, хлеб, масло", 0.3], ["MEAT", "Мясо", 0.3]],
};
for (const f of FAMS) SPEC_NODES[f] = REFINE_TIERS.map((t) => [String(t), `T${t}`, 0.3]);
const specLvl = (g, n) => Math.min(SPEC_MAX, Math.max(0, num(S.spec[`${g}.${n}`]) || 0));
// доля фокуса, которая остаётся: 1 — без специализации, 0,1 — в десять раз меньше
function specMul(g, node) {
  const eff = SPEC_NODES[g].reduce((a, [k, , all]) => a + specLvl(g, k) * (all + (k === node && k !== "BASE" ? SPEC_OWN : 0)), 0);
  return SPEC_CUT ** -eff;
}
// ветка рецепта: T7_POTION_REVIVE → REVIVE, T7_MEAL_OMELETTE_FISH@1 → OMELETTE. Жареная рыба и салат из водорослей ветки не имеют
const specNode = (id) => ((/_POTION_([A-Z0-9_]+)/.exec(id) || /_MEAL_(SOUP|SALAD|PIE|OMELETTE|ROAST|STEW|SANDWICH)(?![A-Z])/.exec(id) || [])[1] || "");
const specName = (g, node) => (SPEC_NODES[g].find((x) => x[0] === node) || [])[1] || "";
const mulTxt = (m) => (m > 0.995 ? "" : `−${nf0.format((1 - m) * 100)}%`);
// панель «Специализации»: рисуется один раз, при вводе обновляются только подписи — поле не теряет курсор
function specPanel(id, groups, after) {
  const box = $(id); if (!box) return;
  const fld = (g, [k, l]) => `<label class="sp-f"><span class="sp-n">${l}</span><input class="in" type="number" min="0" max="${SPEC_MAX}" step="1" inputmode="numeric" placeholder="0" data-sp="${g}.${k}" value="${specLvl(g, k) || ""}" aria-label="${esc(groups.length > 1 ? `${FAM[g].tab} ${l}` : l)}, уровень"><small data-spm="${g}.${k}"></small></label>`;
  if (!box.dataset.ready) {
    box.dataset.ready = "1";
    box.innerHTML = `<summary>${CHEV}<b>Мои специализации</b><span class="k" data-spsum></span></summary><div class="sp-in">`
      + groups.map((g) => `<div class="sp-row${groups.length > 1 ? " fam" : ""}">${groups.length > 1 ? `<span class="sp-fam">${FAM[g].tab}</span>` : ""}<div class="sp-grid">${SPEC_NODES[g].map((n) => fld(g, n)).join("")}</div></div>`).join("")
      + `<p class="dn">Впиши уровни с доски судьбы — пустое поле считается нулём. Рядом с полем видно, на сколько меньше фокуса уходит на крафт. Соседние ветки тоже немного помогают, это учтено. Хранится в этом браузере.</p></div>`;
    box.querySelectorAll("[data-sp]").forEach((el) => {
      el.addEventListener("input", () => { const v = Math.min(SPEC_MAX, Math.max(0, num(el.value) || 0)); if (v) S.spec[el.dataset.sp] = v; else delete S.spec[el.dataset.sp]; save(); hints(); });
      el.addEventListener("change", () => { el.value = S.spec[el.dataset.sp] || ""; after(); });
      el.addEventListener("keydown", (e) => { if (e.key === "Enter") el.blur(); });
    });
  }
  function hints() {
    box.querySelectorAll("[data-sp]").forEach((el) => { if (el !== document.activeElement) el.value = S.spec[el.dataset.sp] || ""; });
    const parts = [];
    for (const g of groups) {
      // сумма веток без «Алхимика» / «Повара» — как число на доске судьбы (644/1600), чтобы сразу видеть расхождение
      const nodes = SPEC_NODES[g].filter((n) => n[0] !== "BASE"), base = SPEC_NODES[g].find((n) => n[0] === "BASE");
      const sum = nodes.reduce((a, n) => a + specLvl(g, n[0]), 0), b = base ? specLvl(g, "BASE") : 0;
      if (sum || b) parts.push(base ? `${base[1]} ${b}/100 · специализации <b>${sum}/${nodes.length * 100}</b>` : `${FAM[g].tab} <b>${sum}/${nodes.length * 100}</b>`);
      for (const [k] of SPEC_NODES[g]) box.querySelector(`[data-spm="${g}.${k}"]`).textContent = k === "BASE" ? "помогает всем" : mulTxt(specMul(g, k));
    }
    const sm = box.querySelector("[data-spsum]");
    sm.innerHTML = parts.join(" · ") || "не заданы — фокус считается без них";
    sm.title = parts.length ? "Сумма уровней — сверь с числом на доске судьбы" : "";
  }
  hints();
}
const FOCUS_DAY = 10000; // столько фокуса набирается за сутки с премиумом
// фокус: сколько серебра даёт 1 очко. Фокус поднимает бонус производства на 59%;
// очки тратятся на каждую единицу выхода, включая сделанное из возврата
const FOCUS = { 3: 31, 4: 54, 5: 94, 6: 164, 7: 287, 8: 503, 9: 880, 10: 1539, 11: 2694, 12: 4714 };
function focusInfo(r) {
  if (!r.ok) return null;
  const c = r.c, pb = 1 / c.k - 1, kf = 1 / (1 + pb + 0.59);
  const inputs = N[r.t] * r.raw.paid + r.prev.paid;
  const F = FOCUS[FAM[r.f].stone ? r.t : r.t + r.e] || 0, mul = specMul(r.f, String(r.t)), perOut = F * mul; // F — за каждый блок на выходе, поэтому на m не делим
  const costF = inputs * kf + stationFee(r.t, r.e, c), gain = inputs * (c.k - kf);
  return { kf, rf: 1 - kf, costF, profit: r.effSell - costF, gain, perOut, perPoint: perOut ? gain / perOut : NaN, stackFocus: perOut * STACK, mul };
}
function goCalc(f, t, key) {
  S.cFam = f; if (!S.cTiers.includes(t)) S.cTiers = toggleIn(S.cTiers, t, REFINE_TIERS);
  fillCalcFromMarket(f);
  // свой вариант из «Переработки» переносим как есть; «Пороги» считают только .0, кроме камня
  const base = key && rPick.has(key) ? refineAll().find((x) => rowKey(x) === key) : null;
  const r = base && applyPick(base);
  if (r && r.custom && (r.e === 0 || FAM[f].stone)) {
    const c = calcSettings(f), P = S.calc[f][t], tag = "выбрано в «Переработке»";
    const how = (o) => (o.src === "order" ? "свой ордер" : "лот") + (c.bf !== 1 && o.fee === 1 ? `, ${fmt(o.paid)} за шт.` : "");
    P.note = { ...(P.note || {}) };
    // в «Порогах» комиссия ордера берётся из условий, поэтому переносим цену так, чтобы итог с комиссией совпал
    if (r.raw) { P.raw = Math.round(r.raw.paid / c.bf); P.note.raw = `${tag}: ${r.raw.city}, ${how(r.raw)}${r.raw.ench ? `, камень .${r.raw.ench} по ${fmt(r.raw.unit)}` : ""}`; }
    if (r.prev) { P.own = false; P.prev = Math.round(r.prev.paid / c.bf); P.note.prev = r.prev.src === "own" ? `${tag}: свой крафт, себестоимость ${fmt(r.prev.paid)}` : `${tag}: ${r.prev.city}, ${how(r.prev)}`; }
    if (r.sell) { P.sell = Math.round(r.sell.price); P.note.sell = `${tag}: ${r.sell.city}`; }
  }
  save(); location.hash = "calc";
}
// раскрытые строки таблицы (живут, пока открыта страница)
const rOpen = new Set();
const rowKey = (r) => `${r.f}-${r.t}-${r.e}`;
function srcText(o) {
  if (!o) return "";
  const age = o.age !== undefined ? `, ${fmtAge(o.age)} назад` : "";
  if (o.src === "order") return `свой ордер: лучший ордер +1${age}`;
  if (o.src === "low") return `лот ${fmt(o.live)} подозрительно дешёвый, взята цена P20 за 7 дней`;
  if (o.src === "hist") return "свежего лота нет, медиана за 7 дней";
  if (o.src === "cap") return `лот дороже обычного, взята P80 за 7 дней${age}`;
  return `самый дешёвый лот${age}`;
}
// короткая ячейка цены: число + метка, под ним «город · возраст»
const midTitle = (o) => o && o.mid ? ` title="${esc(`Город из середины по ${o.mid} городам. Лучшая цена — ${o.best.city} ${fmt(o.best.unit ?? o.best.price)}, но по ней объём обычно не собрать. Сменить — в «Условиях» («Какой город брать») или выбрать город в деталях строки`)}"` : "";
function priceCell(o, price, extra = "", tag2 = "") {
  if (!o) return `<td><span class="empty">нет цены</span></td>`;
  const tag = o.src === "order" ? `<span class="tag ord">ордер</span>` : o.src === "hist" ? `<span class="tag">история</span>` : o.src === "cap" ? `<span class="tag">P80</span>` : o.src === "low" ? `<span class="tag">дёшево?</span>` : "";
  return `<td${midTitle(o)}>${tag2}<span class="v">${fmt(price ?? o.price)}</span>${tag}<div class="where">${extra}${cityHtml(o.city)}<span class="age">${o.age !== undefined ? (o.manual ? "★ " : "") + fmtAge(o.age) : srcAge(o)}</span></div></td>`;
}
const liqDot = (vol) => { const l = liquidity(vol); return `<span class="liq ${l.cls}" title="${esc(l.txt)}"></span>`; };
// короткая подпись источника цены: «Martlock · ордер · <1 ч · ~70 556 в день»
function metaLine(o, withVol = true) {
  if (!o) return "";
  const lbl = { order: "ордер", live: "лот", hist: "медиана 7 д", cap: "P80", low: "дёшево? взята P20" }[o.src] || "";
  const parts = [cityHtml(o.city), lbl, o.age !== undefined ? fmtAge(o.age) : ""];
  if (withVol && o.src === "order" && isFinite(o.vol)) parts.push(`~${nf0.format(o.vol)} в день`);
  if (o.mid) parts.push(`середина из ${o.mid} гор.; лучший — ${o.best.city} ${fmt(o.best.unit ?? o.best.price)}`);
  return parts.filter(Boolean).join(" · ");
}
// ---------- свой вариант в деталях строки ----------
// город и способ закупки, вариант камня, город продажи. Живёт, пока открыта страница и не обновлены цены
const rPick = new Map();
const howOf = (o) => (o && o.src === "order" ? "order" : "lot");
// свой ордер в городе: лучший ордер +1 и комиссия. Подозрительно низкий ордер не прячем, а помечаем
function orderIn(id, city) {
  if (S.settings.mode === "hist") return null;
  const b = liveOf(id, city, "buy");
  if (!b || b.age > maxAge()) return null;
  const hs = histStats(id, city);
  return { price: b.p + 1, city, src: "order", age: b.age, vol: hs ? hs.vol : NaN, fee: orderFee(), odd: !b.manual && !!oddPrice(id, city, "buy", b.p), manual: b.manual };
}
function quoteBuy(id, city, how) {
  let o;
  if (how === "order") o = orderIn(id, city);
  else { const l = lotIn(id, city); o = l && { ...l, fee: 1 }; }
  if (o) o.paid = o.price * o.fee;
  return o;
}
// сырьё в городе; у камня цена приводится к обычному камню
function rawQuote(f, t, e, k, city, how) {
  const stone = FAM[f].stone, o = quoteBuy(rawId(f, t, stone ? k : e), city, how); if (!o) return null;
  const m = stone && k ? calcSettings(f).mult[k - 1] : 1;
  return { ...o, price: o.price / m, paid: o.paid / m, unit: o.price, ench: stone ? k : e };
}
function cheapest(fn) {
  let best = null;
  for (const c of buyCities()) { const o = fn(c); if (o && !o.odd && (!best || o.paid < best.paid)) best = o; }
  return best;
}
// строка с учётом выбора; без выбора — как есть
function applyPick(r) {
  const p = rPick.get(rowKey(r)); if (!p) return r;
  const { f, t, e } = r, c = r.c;
  let raw = r.raw, prev = r.prev, sell = r.sell;
  if (p.rawK !== undefined || p.rawHow || p.rawCity) {
    const k = p.rawK ?? stoneK(r), how = p.rawHow || howOf(r.raw);
    raw = (p.rawCity && rawQuote(f, t, e, k, p.rawCity, how)) || cheapest((cc) => rawQuote(f, t, e, k, cc, how));
  }
  let own = null;
  if (p.prevOwn) {
    own = ownCost(f, t - 1, e);
    prev = own && { src: "own", price: own.cost, paid: own.cost, fee: 1, city: "" };
  } else if (p.prevHow || p.prevCity) {
    const id = matId(f, t - 1, e), how = p.prevHow || howOf(r.prev);
    prev = (p.prevCity && quoteBuy(id, p.prevCity, how)) || cheapest((cc) => quoteBuy(id, cc, how));
  }
  if (p.sellCity) sell = sellIn(r.id, p.sellCity);
  const row = { ...r, raw, prev, sell, ok: !!(raw && prev && sell), custom: true, best: r, picked: p };
  if (row.ok) {
    Object.assign(row, economics(t, raw.paid, prev.paid, sell.price, { ...c, bf: 1 }, e));
    if (r.own && !p.prevOwn) row.own = { ...r.own, profit: economics(t, raw.paid, r.own.cost, sell.price, { ...c, bf: 1 }, e).profit };
    if (p.prevOwn) row.own = null;
  } else Object.assign(row, { profit: NaN, margin: NaN, cost: NaN });
  return row;
}
function setPick(key, patch) {
  const p = { ...(rPick.get(key) || {}), ...patch };
  for (const k of Object.keys(p)) if (p[k] === undefined) delete p[k];
  if (Object.keys(p).length) rPick.set(key, p); else rPick.delete(key);
  renderRefine();
}
const pickBtn = (attrs, on, inner, cls = "var", title = "") => `<button type="button" class="${cls}${on ? " on" : ""}" ${attrs} aria-pressed="${on}"${title ? ` title="${esc(title)}"` : ""}>${inner}</button>`;
function howSeg(kind, how, withOwn = false, own = false) {
  const b = (v, l, on, title = "") => `<button type="button" data-pick="${kind}How" data-v="${v}" aria-pressed="${on}"${title ? ` title="${title}"` : ""}>${l}</button>`;
  return `<span class="seg pseg">${b("order", "ордер", !own && how === "order", "Свой ордер: лучший ордер +1, комиссия 2,5%. Исполняется не сразу")}${b("lot", "лот", !own && how === "lot", "Купить сразу по самому дешёвому лоту")}${withOwn ? b("own", "свой крафт", own, "Сделать самому из рыночного сырья тира ниже") : ""}</span>`;
}
// города для закупки: цена за штуку, выбранный подсвечен, самые дешёвые первыми
function cityPicks(kind, quotes, cur) {
  const list = quotes.filter((x) => x.o).sort((a, b) => a.o.paid - b.o.paid);
  if (!list.length) return `<p class="dn">Нет цен ни в одном городе.</p>`;
  const top = (list.find((x) => !x.o.odd) || {}).c;
  return `<div class="vars cpick">${list.map(({ c, o }) => pickBtn(`data-pick="${kind}City" data-v="${esc(c)}"`, cur && cur.city === c,
    `${cityBadge(c)}<span class="${o.odd ? "odd" : ""}">${fmt(o.unit ?? o.price)}</span>`, `var cv${c === top ? " top" : ""}`,
    o.odd ? "Не похоже на реальную цену: ордер сильно ниже обычного. Можно выбрать, но расчёт будет неточным" : `${c}: ${o.src === "order" ? "свой ордер" : "лот"} ${fmt(o.unit ?? o.price)}${o.fee > 1 ? " + комиссия" : ""}`)).join("")}</div>`;
}
// варианты камня: цена за штуку и (в скобках) в пересчёте на обычный; клик — считать этим камнем
function stoneVariants(r) {
  const m = calcSettings(r.f).mult, k0 = stoneK(r), how = howOf(r.raw);
  const qs = [0, 1, 2, 3].map((k) => cheapest((c) => rawQuote(r.f, r.t, 0, k, c, how)));
  const kTop = [0, 1, 2, 3].reduce((a, k) => ((qs[k] ? qs[k].paid : Infinity) < (qs[a] ? qs[a].paid : Infinity) ? k : a), 0);
  return [0, 1, 2, 3].map((k) => {
    const o = qs[k];
    const txt = !o ? `.${k} —` : k ? `.${k} ${fmt(o.unit)} <span class="eq">(${fmt(o.unit / m[k - 1])})</span>` : `.0 ${fmt(o.unit)}`;
    return o ? pickBtn(`data-pick="rawK" data-v="${k}"`, k === k0 && !!r.raw, txt, `var${k === kTop ? " top" : ""}`) : `<span class="var off">${txt}</span>`;
  }).join("");
}
function detHtml(r) {
  const c = r.c, kv = (k, v, cls = "") => `<div class="dl"><span>${k}</span><b class="${cls}">${v}</b></div>`;
  const k = stoneK(r), m = stoneMult(r), rawName = itemLabel(rawId(r.f, r.t, k || r.e)), prevName = itemLabel(matId(r.f, r.t - 1, r.e));
  const p = r.picked || {}, rawHow = p.rawHow || howOf(r.raw), prevOwn = !!p.prevOwn, prevHow = p.prevHow || howOf(r.prev);
  const rawK = p.rawK ?? k, prevId = matId(r.f, r.t - 1, r.e);
  const rawCities = buyCities().map((c) => ({ c, o: rawQuote(r.f, r.t, r.e, rawK, c, rawHow) }));
  const prevCities = buyCities().map((c) => ({ c, o: quoteBuy(prevId, c, prevHow) }));
  const oddWarn = (o) => (o && o.odd ? `<p class="dn warn-t">Цена ордера не похожа на реальную — расчёт может быть неточным.</p>` : "");
  let h = `<div class="det-grid" data-rk="${rowKey(r)}">`;
  if (r.custom) {
    const b = r.best;
    h += `<div class="pickbar"><span><b>Свой вариант.</b> ${b.ok ? `${pickWord()}: маржа ${nf0.format(b.margin * 100)}%, ${fmtBig(b.profit * STACK)} за стак.` : ""}${r.ok && b.ok ? ` Разница <b class="${r.profit - b.profit >= 0 ? "pos" : "neg"}">${fmtBig((r.profit - b.profit) * STACK)}</b> за стак.` : ""}</span>`
      + `<button type="button" class="btn ghost" data-pick="reset" title="Убрать свой выбор и считать по ${pickWord().toLowerCase()}">↺ Сбросить выбор</button></div>`;
  }
  h += `<div class="det-b"><h4>Рецепт на 1 крафт</h4>${MARK_LEGEND}`
    + kv(lnk(rawId(r.f, r.t, k || r.e), `${esc(rawName)} ×${N[r.t]}`), r.raw ? `${fmt(r.raw.unit)}${k ? ` <span class="eq">(.0 — ${fmt(r.raw.price)})</span>` : ""}` : "нет цены")
    + (r.raw ? `<p class="dn">${metaLine(r.raw)}</p>` : "") + oddWarn(r.raw)
    + (FAM[r.f].stone ? `<div class="vars" title="Цена за штуку, в скобках — в пересчёте на обычный камень: зачарованный даёт в 2/4/8 раз больше блоков. Нажми, чтобы считать этим камнем">${stoneVariants(r)}</div>` : "")
    + `<div class="pickrow">${howSeg("raw", rawHow)}</div>` + cityPicks("raw", rawCities, r.raw)
    + kv(lnk(prevId, `${esc(prevName)} ×${nf1.format(m)}`), r.prev ? fmt(r.prev.price) : "нет цены")
    + (r.prev ? `<p class="dn">${prevOwn ? `свой крафт по себестоимости` : metaLine(r.prev)}</p>` : "") + oddWarn(r.prev)
    + `<div class="pickrow">${howSeg("prev", prevHow, r.t > 3 && !!ownCost(r.f, r.t - 1, r.e), prevOwn)}</div>` + (prevOwn ? "" : cityPicks("prev", prevCities, r.prev))
    + (r.own ? `<div class="own-box"><div class="dl"><span>Сделать самому</span><b class="pos">${fmt(r.own.cost)} <span class="eq">(−${nf0.format(r.own.save * 100)}%)</span></b></div><p class="dn">${esc(itemLabel(rawId(r.f, r.t - 1, stoneK({ ...r, raw: r.own.raw }) || r.e)))} ×${N[r.t - 1]} по ${fmt(r.own.raw.unit)} + ${esc(itemLabel(matId(r.f, r.t - 2, r.e)))} ×${nf1.format(stoneMult({ ...r, raw: r.own.raw }))} по ${fmt(r.own.prev.price)}, с возвратом</p></div>` : "")
    + kv("На выходе", `${nf1.format(m)} шт.`) + `</div>`;
  if (r.ok) {
    const rawPart = N[r.t] * r.raw.paid, prevPart = r.prev.paid;
    const cls = r.profit >= 0 ? "pos" : "neg";
    h += whereSell(r) + shopList(r);
    h += `<div class="det-b"><h4>Деньги</h4>`
      + kv("Прибыль за 1 шт.", fmtSigned(r.profit), cls)
      + kv("Прибыль за стак 999", fmtBig(r.profit * STACK), cls)
      + kv("Маржа", nf0.format(r.margin * 100) + "%", cls)
      + kv("Себестоимость 1 шт.", fmt(r.cost))
      + `<p class="dn">(сырьё ${fmt(rawPart)} + тир ниже ${fmt(prevPart)}${r.raw.fee > 1 || r.prev.fee > 1 ? ", с комиссией ордера" : ""}) × (1 − возврат ${fmtPct(c.r)})${r.station ? ` + станция ${fmt(r.station)}` : ""}</p>`
      + kv("Вложить на стак", fmtBig(r.capital, false))
      + (r.own ? kv("Если тир ниже сделать самому", fmtBig(r.own.profit * STACK) + " за стак", "pos") : "")
      + focusKv(r)
      + `<button class="btn primary" type="button" data-calc="${r.f}" data-t="${r.t}" data-key="${rowKey(r)}">Открыть в «Порогах»</button></div>`;
  } else {
    h += `<div class="det-b"><h4>Не хватает цен</h4><p class="dn">Нет свежих цен на ${[!r.raw && "сырьё", !r.prev && "материал тира ниже", !r.sell && "продажу"].filter(Boolean).join(", ")}. Попробуй обновить цены или выбрать другие города в «Условиях».</p>`
      + `<button class="btn" type="button" data-calc="${r.f}" data-t="${r.t}">Открыть в «Порогах»</button></div>`;
  }
  return h + `</div>`;
}
const CHEV = `<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>`;
function renderRefine() {
  const all = refineAll(), rows = refineRows(all).map(applyPick), c0 = calcSettings(), tbl = $("r-table"), cards = $("r-cards");
  renderRefineWidgets(all);
  $("r-show").textContent = `Показать ${rows.length} ${plural(rows.length, ["рецепт", "рецепта", "рецептов"])}`;
  let h = `<thead><tr><th scope="col">Что делаем</th><th scope="col">Сырьё</th><th scope="col">Тир ниже</th><th scope="col">Продажа</th><th scope="col" class="c-spark">7 дней</th><th scope="col">За 1 шт.</th><th scope="col">Маржа</th><th scope="col">За стак</th></tr></thead><tbody>`;
  let m = "";
  if (!rows.length) {
    const msg = S.rOnlyPlus ? "При этих условиях сейчас ничего не выходит в плюс." : !S.rEnchs.includes(0) && S.rFams.every((f) => FAM[f].stone) ? "У камня нет зачарованных блоков. Выбери другой ресурс или .0." : "Нет данных.";
    h += `<tr><td class="msg" colspan="8">${msg}</td></tr>`;
    m = `<div class="panel card"><span class="k">${msg}</span></div>`;
  }
  for (const r of rows) {
    const key = rowKey(r), open = rOpen.has(key);
    const name = esc(itemLabel(r.id)), recipe = esc(recipeText(r));
    const bonus = (r.c.bonus ? ` <span class="tag" title="Ежедневный бонус переработки">бонус</span>` : "") + (r.custom ? ` <span class="tag ord" title="Цены и города выбраны вручную в деталях. Сортировка — по варианту без своего выбора">свой вариант</span>` : "");
    h += `<tr tabindex="0" class="rrow${open ? " open" : ""}" data-key="${key}" aria-expanded="${open}"><td><div class="item">${CHEV}${icon(r.id, 40)}<div class="iname"><b>${name}${bonus}</b><small title="${recipe}">${recipe}</small></div>${favBtn(r.id)}</div></td>`;
    h += priceCell(r.raw, r.raw && r.raw.unit) + priceCell(r.prev, undefined, "", r.own ? `<span class="tag own" title="Сделать самому: ${fmt(r.own.cost)} вместо ${fmt(r.prev.paid)}">свой −${nf0.format(r.own.save * 100)}%</span>` : "") + priceCell(r.sell, undefined, r.sell ? liqDot(r.sell.vol) : "");
    const ser = r.sell ? series7(r.id, r.sell.city) : null;
    h += `<td class="c-spark">${ser ? spark(ser.vals) : `<span class="empty">—</span>`}</td>`;
    const cls = r.ok && r.profit >= 0 ? "pos" : "neg";
    h += r.ok ? `<td><b class="${cls}">${fmtSigned(r.profit)}</b></td><td>${marginBar(r, c0.m)}</td><td><b class="${cls}">${fmtBig(r.profit * STACK)}</b></td></tr>`
      : `<td colspan="3"><span class="empty">не хватает цен</span></td></tr>`;
    h += `<tr class="det"${open ? "" : " hidden"}><td colspan="8">${open ? detHtml(r) : ""}</td></tr>`;

    // карточка для телефона: коротко, детали — по нажатию
    const ln = (k, o, price, extra = "") => `<div class="m-line"><span class="k">${k}</span>${o ? `${extra}${cityHtml(o.city)}<span class="age">${srcAge(o)}</span><b>${fmt(price ?? o.price)}</b>` : `<b class="empty">нет цены</b>`}</div>`;
    m += `<section class="panel card${open ? " open" : ""}" tabindex="0" data-key="${key}" aria-expanded="${open}"><div class="card-h">${icon(r.id, 42)}<div class="iname"><b>${name}${bonus}</b><small>${recipe}</small></div>`
      + (r.ok ? `<b style="color:${levelColor(r.margin, r.profit, c0.m)};font-size:18px">${nf0.format(r.margin * 100)}%</b>` : "") + `${favBtn(r.id)}${CHEV}</div>`
      + ln("Сырьё", r.raw, r.raw && r.raw.unit) + ln("Тир ниже", r.prev) + ln("Продажа", r.sell, undefined, r.sell ? liqDot(r.sell.vol) : "")
      + (r.ok ? `<div class="m-line"><span class="k">За 1 шт. / за стак</span><b class="${cls}">${fmtSigned(r.profit)}</b><b class="${cls}" style="min-width:84px">${fmtBig(r.profit * STACK)}</b></div>` : "")
      + `<div class="card-det"${open ? "" : " hidden"}>${open ? detHtml(r) : ""}</div></section>`;
  }
  tbl.innerHTML = h + "</tbody>";
  cards.innerHTML = m;
  const byKey = Object.fromEntries(rows.map((r) => [rowKey(r), r]));
  const toggle = (el) => {
    const key = el.dataset.key, r = byKey[key]; if (!r) return;
    const open = !rOpen.has(key);
    if (open) rOpen.add(key); else rOpen.delete(key);
    el.classList.toggle("open", open); el.setAttribute("aria-expanded", String(open));
    const det = el.tagName === "TR" ? el.nextElementSibling : el.querySelector(".card-det");
    const box = el.tagName === "TR" ? det.firstElementChild : det;
    box.innerHTML = open ? detHtml(r) : ""; det.hidden = !open;
    bindCalcBtns(box);
  };
  rowNav(tbl, "tbody tr.rrow", toggle);
  cards.querySelectorAll(".card[data-key]").forEach((el) => {
    el.addEventListener("click", (e) => { if (!e.target.closest(".card-det")) toggle(el); });
    el.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === el) { e.preventDefault(); toggle(el); } });
  });
  bindCalcBtns(tbl); bindCalcBtns(cards);
}
// ссылка из деталей на вкладку «Цены» с этим предметом
const lnk = (id, text) => `<button type="button" class="lnk" data-goprice="${esc(id)}" title="Открыть в «Ценах»">${text}</button>`;
function goPrices(id) {
  const p = parseId(id); if (!p) return;
  S.pFams = [p.f]; if (!S.pTiers.includes(p.t)) S.pTiers = toggleIn(S.pTiers, p.t, ALL_TIERS);
  if (!S.pEnchs.includes(p.e)) S.pEnchs = toggleIn(S.pEnchs, p.e, ENCHS);
  S.pKind = "all"; S.pItem = id; arbItem = id; save(); location.hash = "prices";
}
// где продать: цена и объём во всех городах, прибыль с 1 шт. при такой цене
function whereSell(r) {
  if (!r.ok) return "";
  const rows = sellCities().map((c) => ({ c, o: sellIn(r.id, c) })).filter((x) => x.o).sort((a, b) => b.o.price - a.o.price);
  const net = (p) => p * (1 - r.c.buf) * (1 - r.c.fee) - r.cost;
  const liq = liquidity(r.sell.vol);
  return `<div class="det-b"><h4>Продажа</h4>${rows.map(({ c, o }) => `<button type="button" class="dl ws${c === r.sell.city ? " on" : ""}${c === topSellCity(rows) ? " top" : ""}" data-pick="sellCity" data-v="${esc(c)}" aria-pressed="${c === r.sell.city}" title="Считать продажу в ${esc(c)}">${cityBadge(c)}<span class="ws-v">${isFinite(o.vol) ? `~${nf0.format(o.vol)} в день` : o.noHist ? "нет сделок — цена ограничена" : ""}</span><b>${fmt(o.price)}</b><b class="${net(o.price) >= 0 ? "pos" : "neg"}">${fmtSigned(net(o.price))}</b></button>`).join("")}
    <p class="dn">Город · продаётся в день · возраст цены · цена · прибыль с 1 шт. Нажми на город, чтобы считать продажу там. Цена за вычетом уценки ${fmtPct(r.c.buf)} и ${relists() ? "налога со сборами" : "налога"} ${fmtPct(r.c.fee)}</p>
    <p class="dn">${liqDot(r.sell.vol)} В ${esc(r.sell.city)} ${esc(liq.txt)}</p></div>`;
}
// закупочный лист на N стаков на выходе
function shopList(r) {
  if (!r.ok) return "";
  const n = Math.max(1, num(S.shopStacks) || 1), m = stoneMult(r), k = stoneK(r);
  const sets = (n * STACK * r.c.k) / m; // крафтов на закупленное (остальное — перекрафт возврата)
  const rawQ = Math.ceil(sets * N[r.t]), prevQ = Math.ceil(sets * m);
  const line = (id, q, o) => `${itemLabel(id)} — ${nf0.format(q)} шт., ${o.src === "own" ? `сделать самому, себестоимость ${fmt(o.price)}` : `${o.src === "order" ? "ордер" : "лот"} ${fmt(o.price)} в ${o.city}`}`;
  const rawIdK = rawId(r.f, r.t, k || r.e), total = rawQ * r.raw.unit * (r.raw.fee || 1) + prevQ * r.prev.price * (r.prev.fee || 1);
  const text = `${itemLabel(r.id)} ×${nf0.format(n * STACK)}:\n• ${line(rawIdK, rawQ, { ...r.raw, price: r.raw.unit })}\n• ${line(matId(r.f, r.t - 1, r.e), prevQ, r.prev)}\nИтого ~${fmtBig(total, false)} серебра`;
  return `<div class="det-b shop"><h4>Закупочный лист</h4>
    <label class="dl"><span>Стаков на выходе</span><input type="number" class="shop-n" min="1" step="1" inputmode="numeric" value="${n}"></label>
    <div class="dl"><span>${lnk(rawIdK, esc(itemLabel(rawIdK)))}</span><b>${nf0.format(rawQ)} шт.</b></div>
    <div class="dl"><span>${lnk(matId(r.f, r.t - 1, r.e), esc(itemLabel(matId(r.f, r.t - 1, r.e))))}${r.prev.src === "own" ? ` <span class="eq">сделать самому</span>` : ""}</span><b>${nf0.format(prevQ)} шт.</b></div>
    <div class="dl"><span>Нужно серебра</span><b>~${fmtBig(total, false)}</b></div>
    <p class="dn">С учётом перекрафта возврата: закупаешь меньше, чем ${nf0.format(n * STACK)} шт. на выходе</p>
    <button class="btn ghost" type="button" data-copy="${esc(text)}">Скопировать список</button></div>`;
}
function focusKv(r) {
  const f = focusInfo(r); if (!f) return "";
  if (S.settings.rrr === "0.539" || S.settings.rrr === "0.435") return "";
  return `<div class="dl"><span>С фокусом (возврат ${fmtPct(f.rf)})</span><b class="${f.profit >= 0 ? "pos" : "neg"}">${fmtBig(f.profit * STACK)} за стак</b></div>`
    + `<p class="dn">Фокуса на стак ~${nf0.format(f.stackFocus)}${f.mul > 0.995 ? " без специализации" : ` (${mulTxt(f.mul)} за специализацию)`}, ${fmt(f.perPoint)} серебра за очко</p>`;
}
// обработчики внутри раскрытых деталей
function bindDet(root) {
  root.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", (e) => {
    e.stopPropagation();
    const key = b.closest("[data-rk]").dataset.rk, v = b.dataset.v, kind = b.dataset.pick;
    if (kind === "reset") { rPick.delete(key); renderRefine(); return; }
    if (kind === "rawK") setPick(key, { rawK: +v, rawCity: undefined });
    else if (kind === "rawHow") setPick(key, { rawHow: v });
    else if (kind === "prevHow") setPick(key, v === "own" ? { prevOwn: true } : { prevHow: v, prevOwn: undefined });
    else setPick(key, { [kind]: v });
  }));
  root.querySelectorAll("[data-goprice]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); goPrices(b.dataset.goprice); }));
  root.querySelectorAll("[data-copy]").forEach((b) => b.addEventListener("click", async (e) => {
    e.stopPropagation();
    try { await navigator.clipboard.writeText(b.dataset.copy); toast("Список скопирован"); } catch (err) { window.prompt("Скопируй список:", b.dataset.copy); }
  }));
  root.querySelectorAll(".shop-n").forEach((inp) => {
    inp.addEventListener("click", (e) => e.stopPropagation());
    inp.addEventListener("keydown", (e) => e.stopPropagation());
    inp.addEventListener("change", () => { S.shopStacks = Math.max(1, num(inp.value) || 1); save(); renderRefine(); });
  });
}
function bindCalcBtns(root) {
  root.querySelectorAll("[data-calc]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); goCalc(b.dataset.calc, +b.dataset.t, b.dataset.key); }));
  bindDet(root);
}
async function openRefine(force = false) {
  if (force) rPick.clear(); // свежие цены — свой выбор сбрасываем к лучшему
  renderRefineControls(); renderRefine();
  await ensure(refineIds(), { history: true, force });
  if (S.view === "refine") renderRefine();
  renderTicker();
}

// ---------- вкладка «Пороги» ----------
function calcIds(f) {
  const out = [];
  for (const t of REFINE_TIERS) {
    if (FAM[f].stone) for (let k = 0; k <= 3; k++) out.push(rawId(f, t, k)); else out.push(rawId(f, t));
    out.push(matId(f, t - 1), matId(f, t));
  }
  return [...new Set(out)];
}
// обычные цены по истории сделок за 7 дней: город, где покупают/продают достаточно, и коридор цен
// now = true — «не лучше, чем сейчас»: история отстаёт от рынка на несколько дней, поэтому
// продажа — не дороже свежего лота, закупка — не дешевле свежего ордера +1
function typical(id, side, now = false) {
  const list = (side === "buy" ? buyCities() : sellCities()).map((c) => ({ c, h: histStats(id, c) })).filter((x) => x.h && x.h.vol >= MIN_VOL);
  if (!list.length) return null;
  const maxVol = Math.max(...list.map((x) => x.h.vol));
  const ok = list.filter((x) => x.h.vol >= maxVol * 0.25).map((x) => ({ ...x, v: x.h.med })); // не берём город, где почти не торгуют
  if (now) for (const x of ok) {
    const o = liveOf(id, x.c, side === "buy" ? "buy" : "sell");
    if (!o || o.age > maxAge() || (!o.manual && oddPrice(id, x.c, side === "buy" ? "buy" : "sell", o.p))) continue;
    x.v = side === "buy" ? Math.max(x.v, o.p + 1) : Math.min(x.v, o.p);
  }
  ok.sort((x, y) => (side === "buy" ? x.v - y.v : y.v - x.v));
  return { city: ok[0].c, ...ok[0].h, med: ok[0].v, histMed: ok[0].h.med };
}
// осторожная оценка продажи: средняя по городам «продаю», взвешенная по объёму продаж.
// В каждом городе — цена продажи своим лотом, как в «Переработке»: свежий лот, но не дороже P80 сделок за неделю.
// Нужна там, где сайт оценивает «выгодно ли вообще», а не называет конкретный город: весь объём в самом дорогом городе не продашь
function sellAvg(id) {
  const list = sellCities().map((c) => sellIn(id, c)).filter((o) => o && isFinite(o.vol) && o.vol >= MIN_VOL);
  if (!list.length) return null;
  let sum = 0, w = 0;
  for (const o of list) { sum += o.price * o.vol; w += o.vol; }
  return { med: sum / w, vol: w, n: list.length, where: list.length > 1 ? `в среднем по ${list.length} ${plural(list.length, ["городу", "городам", "городам"])}` : `в ${list[0].city}` };
}
// у камня — самый выгодный вариант в пересчёте на обычный
function typicalRaw(f, t, now = false) {
  if (!FAM[f].stone) { const x = typical(rawId(f, t), "buy", now); return x && { ...x, k: 0, unit: x.med }; }
  const mult = calcSettings(f).mult; let best = null;
  for (let k = 0; k <= 3; k++) {
    const x = typical(rawId(f, t, k), "buy", now); if (!x) continue;
    const d = k ? mult[k - 1] : 1;
    if (!best || x.med / d < best.med) best = { ...x, med: x.med / d, p20: x.p20 / d, p80: x.p80 / d, k, unit: x.med };
  }
  return best;
}
function typicalOf(f, t, kind) { return kind === "raw" ? typicalRaw(f, t) : kind === "prev" ? typical(matId(f, t - 1), "buy") : typical(matId(f, t), "sell"); }
function fillCalcFromMarket(f, mode = "live") {
  const P = S.calc[f];
  const note = (o, extra = "") => o ? `${o.city}${o.age !== undefined ? ", " + fmtAge(o.age) + " назад" : ""}${o.src === "hist" ? ", медиана за 7 дней" : o.src === "cap" ? ", P80 за 7 дней" : o.src === "order" ? ", свой ордер" : ""}${extra}` : "нет цены на рынке";
  const tnote = (x, extra = "") => `${x.city}, обычная цена сделок за 7 дней${extra}`;
  for (const t of REFINE_TIERS) {
    if (mode === "hist") {
      const raw = typicalRaw(f, t), prev = typical(matId(f, t - 1), "buy"), sell = typical(matId(f, t), "sell");
      // где сделок мало — берём текущую цену и честно это пишем
      const lraw = raw ? null : pickRaw(f, t, 0), lprev = prev ? null : pickBuy(matId(f, t - 1)), lsell = sell ? null : pickSell(matId(f, t));
      P[t].raw = raw ? Math.round(raw.med) : lraw ? Math.round(lraw.price) : null;
      P[t].prev = prev ? Math.round(prev.med) : lprev ? Math.round(lprev.price) : null;
      P[t].sell = sell ? Math.round(sell.med) : lsell ? Math.round(lsell.price) : null;
      P[t].note = {
        raw: raw ? tnote(raw, raw.k ? `; это камень .${raw.k} по ${fmt(raw.unit)}` : "") : lraw ? "мало сделок, текущая цена: " + note(lraw) : "нет цены",
        prev: prev ? tnote(prev) : lprev ? "мало сделок, текущая цена: " + note(lprev) : "нет цены",
        sell: sell ? tnote(sell) : lsell ? "мало сделок, текущая цена: " + note(lsell) : "нет цены",
      };
      continue;
    }
    const raw = pickRaw(f, t, 0), prev = pickBuy(matId(f, t - 1)), sell = pickSell(matId(f, t));
    P[t].raw = raw ? Math.round(raw.price) : null;
    P[t].prev = prev ? Math.round(prev.price) : null;
    P[t].sell = sell ? Math.round(sell.price) : null;
    P[t].note = { raw: note(raw, raw && raw.ench ? `, это T${t}.${raw.ench} по ${fmt(raw.unit)}` : ""), prev: note(prev), sell: note(sell) };
  }
  save();
}
const calcEmpty = (f) => REFINE_TIERS.every((t) => S.calc[f][t].raw == null && S.calc[f][t].sell == null);
async function marketFill(mode = "hist") {
  const btns = [$("c-fill"), $("c-fill-live")]; btns.forEach((b) => (b.disabled = true));
  await ensure(calcIds(S.cFam), { history: true });
  fillCalcFromMarket(S.cFam, mode); buildTiers(); updateCalc();
  btns.forEach((b) => (b.disabled = false));
}
// коридор обычных цен: полоса P20–P80, отметка медианы, твоя цена (точка) и порог (черта)
function renderBand(kind, t, cur, thr, be) {
  const el = $(`B-${kind}-${t}`); if (!el) return;
  const x = typicalOf(S.cFam, t, kind);
  if (!x) { el.innerHTML = `<span class="band-t">мало сделок за неделю — обычную цену не посчитать</span>`; return; }
  const vals = [x.p20, x.p80, x.med, cur, thr, be].filter((v) => isFinite(v) && v > 0);
  let lo = Math.min(...vals), hi = Math.max(...vals); const pad = (hi - lo) * 0.12 || hi * 0.1; lo = Math.max(0, lo - pad); hi += pad;
  const pos = (v) => `${((v - lo) / (hi - lo) * 100).toFixed(1)}%`;
  const buy = kind !== "sell";
  // вывод: сравниваем обычные цены и с порогом желаемой маржи, и с безубытком
  const mm = `${nf0.format(calcSettings(S.cFam).m * 100)}%`;
  let verdict = "", vcls = "";
  if (isFinite(thr) && thr > 0) {
    if (buy) {
      if (thr >= x.p80) { verdict = `даже по дорогой обычной цене маржа ≥ ${mm} — бери спокойно`; vcls = "pos"; }
      else if (thr >= x.p20) { verdict = `бери не дороже порога — тогда маржа ≥ ${mm}`; vcls = "pos"; }
      else if (isFinite(be) && be >= x.med) { verdict = `по обычной цене в плюсе, но маржа ниже ${mm}`; vcls = "warn"; }
      else if (isFinite(be) && be >= x.p20) { verdict = `в плюсе только по дешёвой цене, маржа ниже ${mm}`; vcls = "warn"; }
      else { verdict = "по обычным ценам в минусе"; vcls = "neg"; }
    } else {
      if (thr <= x.p20) { verdict = `даже по дешёвой обычной цене маржа ≥ ${mm}`; vcls = "pos"; }
      else if (thr <= x.p80) { verdict = `продавай не дешевле порога — тогда маржа ≥ ${mm}`; vcls = "pos"; }
      else if (isFinite(be) && be <= x.med) { verdict = `по обычной цене в плюсе, но маржа ниже ${mm}`; vcls = "warn"; }
      else if (isFinite(be) && be <= x.p80) { verdict = `в плюсе только по дорогой цене, маржа ниже ${mm}`; vcls = "warn"; }
      else { verdict = "по обычным ценам в минусе"; vcls = "neg"; }
    }
  }
  el.innerHTML = `<div class="bandbar" title="Полоса — обычные цены сделок за 7 дней (20–80% сделок), черта — медиана, цветная метка — порог желаемой маржи, серая — безубыток, ● — твоя цена">
      <i class="bz" style="left:${pos(x.p20)};width:calc(${pos(x.p80)} - ${pos(x.p20)})"></i><i class="bm" style="left:${pos(x.med)}"></i>
      ${isFinite(be) && be > 0 ? `<i class="bb" style="left:${pos(be)}" title="безубыток ${fmt(be)}"></i>` : ""}${isFinite(thr) && thr > 0 ? `<i class="bt ${vcls}" style="left:${pos(thr)}" title="порог маржи ${mm}: ${fmt(thr)}"></i>` : ""}${isFinite(cur) && cur > 0 ? `<i class="bc" style="left:${pos(cur)}"></i>` : ""}</div>
    <span class="band-t">обычно ${fmt(x.p20)}–${fmt(x.p80)}, чаще ~${fmt(x.med)} · ${cityBadge(x.city)} ~${nf0.format(x.vol)} в день</span>
    ${verdict ? `<span class="band-v ${vcls}">${verdict}</span>` : ""}`;
}
function renderCalcControls() {
  chips($("c-fam"), FAMS.map((f) => [f, FAM[f].tab]), (v) => v === S.cFam, (v) => {
    S.cFam = v; save(); renderCalcControls(); buildTiers(); updateCalc();
    if (calcEmpty(v)) marketFill();
  });
  chips($("c-tiers"), tierItems(REFINE_TIERS), (v) => S.cTiers.includes(v), (v) => { S.cTiers = toggleIn(S.cTiers, v, REFINE_TIERS); save(); renderCalcControls(); buildTiers(); updateCalc(); }, tierCls);
  const L = FAM[S.cFam], c = calcSettings(S.cFam);
  $("c-city").textContent = `До какой цены покупать и от какой продавать, чтобы переработка шла в плюс. ${L.tab} перерабатывают в ${L.city}: только там действует возврат 36,7% и 53,9%.${c.bonus ? ` Сегодня бонус +${S.settings.bonusPct}%: возврат ${fmtPct(c.r)}.` : ""}`;
}
function buildTiers() {
  const f = S.cFam, L = FAM[f], P = S.calc[f], main = $("c-tiers-list"); main.innerHTML = "";
  for (const t of [...S.cTiers].sort((a, b) => b - a)) {
    const p = P[t], own = !!p.own && t > 4;
    const nm = { raw: itemLabel(rawId(f, t)), prev: itemLabel(matId(f, t - 1)), mat: itemLabel(matId(f, t)) };
    const card = document.createElement("section"); card.className = `panel tcard t${t}`; card.style.setProperty("--tc", `var(--t${t})`); card.setAttribute("aria-labelledby", `h-${t}`);
    card.innerHTML = `
      <div class="tcard-h">${icon(matId(f, t), 56)}<div class="tc-title"><span class="recipe" id="h-${t}">${esc(nm.raw)} ×${N[t]} + ${esc(nm.prev)} → ${esc(nm.mat)}</span></div><span id="pill-${t}"></span></div>
      <div class="trio">
        <div class="field"><div class="lblrow"><label class="lbl-ic" for="raw-${t}">${icon(rawId(f, t), 28, false)}${esc(nm.raw)}, покупка</label></div>
          <input type="number" id="raw-${t}" min="0" step="1" inputmode="numeric" value="${p.raw ?? ""}"><span class="srcnote" id="n-raw-${t}"></span><div class="band" id="B-raw-${t}"></div></div>
        <div class="field"><div class="lblrow"><label class="lbl-ic" for="prev-${t}">${icon(matId(f, t - 1), 28, false)}${esc(nm.prev)}</label>
            <span class="seg" role="group" aria-label="Откуда материал T${t - 1}">
              <button type="button" id="mk-${t}" aria-pressed="${!own}">рынок</button>
              <button type="button" id="ow-${t}" aria-pressed="${own}" ${t === 4 ? 'disabled title="T3 считается только по рынку"' : ""}>свой крафт</button>
            </span></div>
          <input type="number" id="prev-${t}" min="0" step="1" inputmode="numeric" value="${p.prev ?? ""}" ${own ? "hidden" : ""}>
          <div class="owncost" id="ownc-${t}" ${own ? "" : "hidden"}></div><span class="srcnote" id="n-prev-${t}"></span><div class="band" id="B-prev-${t}"></div></div>
        <div class="field"><div class="lblrow"><label class="lbl-ic" for="sell-${t}">${icon(matId(f, t), 28, false)}${esc(nm.mat)}, продажа</label></div>
          <input type="number" id="sell-${t}" min="0" step="1" inputmode="numeric" value="${p.sell ?? ""}"><span class="srcnote" id="n-sell-${t}"></span><div class="band" id="B-sell-${t}"></div></div>
      </div>
      <div class="trio">
        <div class="lim" id="L-raw-${t}"><span class="k">${esc(nm.raw)}: покупай до</span><span class="v"></span><span class="be"></span><span class="cmp"></span></div>
        <div class="lim" id="L-prev-${t}"><span class="k">${esc(nm.prev)}: до</span><span class="v"></span><span class="be"></span><span class="cmp"></span></div>
        <div class="lim" id="L-sell-${t}"><span class="k">${esc(nm.mat)}: продавай от</span><span class="v"></span><span class="be"></span><span class="cmp"></span></div>
      </div>
      ${L.stone ? `<div class="enchrow" id="E-${t}"></div>` : ""}
      <div class="stats" id="st-${t}"></div>`;
    main.appendChild(card);
    for (const k of ["raw", "prev", "sell"]) {
      $(`n-${k}-${t}`).textContent = (p.note && p.note[k]) || "";
      $(`${k}-${t}`).addEventListener("input", (e) => {
        P[t][k] = e.target.value === "" ? null : +e.target.value;
        P[t].note = { ...(P[t].note || {}), [k]: "своя цена" }; $(`n-${k}-${t}`).textContent = "своя цена";
        save(); updateCalc();
      });
    }
    const setOwn = (v) => {
      if (t === 4) return; P[t].own = v;
      $(`mk-${t}`).setAttribute("aria-pressed", String(!v)); $(`ow-${t}`).setAttribute("aria-pressed", String(v));
      $(`prev-${t}`).hidden = v; $(`ownc-${t}`).hidden = !v; save(); updateCalc();
    };
    $(`mk-${t}`).addEventListener("click", () => setOwn(false));
    $(`ow-${t}`).addEventListener("click", () => setOwn(true));
  }
  if (!S.cTiers.length) main.innerHTML = `<p class="k">Выбери хотя бы один тир.</p>`;
  buildBudget();
}
function setLim(id, val, be, have, kind) {
  const el = $(id); if (!el) return;
  const v = el.querySelector(".v"), b = el.querySelector(".be"), cmp = el.querySelector(".cmp");
  el.classList.remove("ok", "over", "mid");
  if (!isFinite(val)) { v.textContent = "—"; b.textContent = ""; cmp.textContent = ""; return; }
  if (kind !== "sell" && val <= 0) { v.textContent = "не выйдет"; b.textContent = "в минус даже бесплатно"; cmp.textContent = ""; el.classList.add("over"); return; }
  v.textContent = (kind === "sell" ? "≥ " : "≤ ") + fmt(val);
  b.textContent = `для маржи ${nf0.format(calcSettings(S.cFam).m * 100)}% · безубыток ${fmt(be)}`;
  if (isFinite(have)) {
    const good = kind === "sell" ? have >= val : have <= val;
    const plus = kind === "sell" ? have >= be : have <= be;
    el.classList.add(good ? "ok" : plus ? "mid" : "over");
    cmp.textContent = "сейчас " + fmt(have) + (good ? ", подходит" : plus ? ", в плюсе, но маржа ниже желаемой" : ", в минусе");
  } else cmp.textContent = "";
}
let calcState = {};
function updateCalc() {
  const f = S.cFam, c = calcSettings(f), L = FAM[f], P = S.calc[f], costs = {};
  calcState = {};
  for (const t of REFINE_TIERS) {
    const p = P[t], raw = num(p.raw), sell = num(p.sell), shown = !!$(`pill-${t}`);
    let prevEff, own = false;
    if (p.own && t > 4) { own = true; prevEff = isFinite(costs[t - 1]) ? costs[t - 1] : NaN; }
    else prevEff = num(p.prev) * c.bf;
    const ok = isFinite(raw) && isFinite(sell) && isFinite(prevEff) && raw >= 0 && sell > 0;
    const o = ok ? economics(t, raw, prevEff, sell, c) : null;
    costs[t] = o ? o.cost : NaN;
    calcState[t] = { o, raw, prevEff, own };
    if (!shown) continue;
    const ownEl = $(`ownc-${t}`);
    if (ownEl) ownEl.textContent = own ? (isFinite(prevEff) ? `себестоимость T${t - 1}: ${fmt(prevEff)}` : `заполни цены T${t - 1}`) : "";
    if (!o) {
      $(`pill-${t}`).innerHTML = `<span class="pill none">заполни цены</span>`;
      for (const k of ["raw", "prev", "sell"]) setLim(`L-${k}-${t}`, NaN);
      renderBand("raw", t, raw, NaN); renderBand("prev", t, num(p.prev), NaN); renderBand("sell", t, sell, NaN);
      $(`st-${t}`).innerHTML = ""; if (L.stone) $(`E-${t}`).innerHTML = ""; continue;
    }
    $(`pill-${t}`).innerHTML = statusPill(o.margin, o.profit, c.m);
    setLim(`L-raw-${t}`, o.maxRaw(c.m), o.maxRaw(0), raw, "buy");
    const pe = $(`L-prev-${t}`);
    if (own) { setLim(`L-prev-${t}`, NaN); pe.querySelector(".v").textContent = "свой крафт"; pe.querySelector(".be").textContent = `себестоимость ${fmt(prevEff)}`; }
    else setLim(`L-prev-${t}`, o.maxPrev(c.m), o.maxPrev(0), num(p.prev), "buy");
    setLim(`L-sell-${t}`, o.minSell(c.m), o.minSell(0), sell, "sell");
    renderBand("raw", t, raw, o.maxRaw(c.m), o.maxRaw(0));
    renderBand("prev", t, own ? NaN : num(p.prev), own ? NaN : o.maxPrev(c.m), own ? NaN : o.maxPrev(0));
    renderBand("sell", t, sell, o.minSell(c.m), o.minSell(0));
    if (L.stone) {
      const mx = o.maxRaw(c.m);
      $(`E-${t}`).innerHTML = mx > 0 ? `<span>Зачарованный камень, покупай до</span>${[1, 2, 3].map((e) => `<span class="gem ec${e}">T${t}.${e} <b>${fmt(mx * c.mult[e - 1])}</b></span>`).join("")}` : "";
    }
    const cls = o.profit >= 0 ? "pos" : "neg";
    $(`st-${t}`).innerHTML =
      `<span>Себестоимость <b>${fmt(o.cost)}</b></span>` +
      `<span>Выручка <b>${fmt(o.effSell)}</b></span>` +
      `<span>Прибыль за 1 <b class="${cls}">${fmtSigned(o.profit)}</b></span>` +
      `<span>За стак <b class="${cls}">${fmtBig(o.profit * STACK)}</b></span>` +
      `<span>Деньги на стак <b>${fmtBig(o.capital, false)}</b></span>`;
  }
  renderCheat(); renderBudgetOut();
}
let cheatText = "";
function renderCheat() {
  const f = S.cFam, c = calcSettings(f), rows = [];
  for (const t of [...S.cTiers].sort((a, b) => b - a)) {
    const st = calcState[t]; if (!st || !st.o) continue;
    const o = st.o, mr = o.maxRaw(c.m), mp = o.maxPrev(c.m);
    rows.push({ t, id: rawId(f, t), what: `${itemLabel(rawId(f, t))} до`, v: mr > 0 ? fmt(mr) : "не выйдет", k: "b" });
    if (!st.own) rows.push({ t, id: matId(f, t - 1), what: `${itemLabel(matId(f, t - 1))} до`, v: mp > 0 ? fmt(mp) : "не выйдет", k: "b" });
    rows.push({ t, id: matId(f, t), what: `${itemLabel(matId(f, t))} от`, v: fmt(o.minSell(c.m)), k: "s" });
  }
  const box = $("c-cheat");
  let h = `<div class="w-head"><span class="w-title">Шпаргалка на сегодня</span><span class="k">${FAM[f].tab.toLowerCase()}, маржа ${nf0.format(c.m * 100)}%</span></div>`;
  if (!rows.length) h += `<p class="w-empty">Заполни цены в карточках или подставь их с рынка.</p>`;
  else h += `<div>${rows.map((r) => `<div class="cheat-row">${icon(r.id, 30)}<span class="cw">${esc(r.what)}</span><b class="${r.k === "b" ? "neg" : "pos"}">${r.v}</b></div>`).join("")}</div>
    <button class="btn ghost" type="button" id="c-copy">Скопировать для чата</button>`;
  box.innerHTML = h;
  const d = new Date().toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
  cheatText = `${FAM[f].tab}, пороги на ${d} (маржа ${nf0.format(c.m * 100)}%):\n` + [...new Set(rows.map((r) => r.t))].map((t) =>
    `T${t}: ` + rows.filter((r) => r.t === t).map((r) => `${r.what} ${r.v}`).join(", ")).join("\n");
  const btn = $("c-copy");
  if (btn) btn.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(cheatText); toast("Скопировано"); }
    catch (e) { window.prompt("Скопируй текст:", cheatText); }
  });
}
function buildBudget() {
  const box = $("c-budget"), tiers = [...S.cTiers].sort((a, b) => b - a);
  if (!tiers.includes(S.bTier)) S.bTier = null;
  box.innerHTML = `<span class="w-title">Сколько брать на мои деньги</span>
    <div class="row2">
      <label class="field"><span class="k">Бюджет, серебро</span><input type="number" id="b-sum" min="0" step="100000" inputmode="numeric" value="${S.budget ?? ""}"></label>
      <label class="field"><span class="k">Тир</span><select id="b-tier"><option value="">лучший</option>${tiers.map((t) => `<option value="${t}" ${S.bTier === t ? "selected" : ""}>T${t}</option>`).join("")}</select></label>
    </div>
    <div class="kv inset" id="b-out"></div>`;
  $("b-sum").addEventListener("input", (e) => { S.budget = num(e.target.value); save(); renderBudgetOut(); });
  $("b-tier").addEventListener("change", (e) => { S.bTier = e.target.value ? +e.target.value : null; save(); renderBudgetOut(); });
}
function renderBudgetOut() {
  const out = $("b-out"); if (!out) return;
  const f = S.cFam, c = calcSettings(f), B = num(S.budget);
  let t = S.bTier;
  if (!t) { let bm = -Infinity; for (const k of S.cTiers) { const st = calcState[k]; if (st && st.o && st.o.margin > bm) { bm = st.o.margin; t = k; } } }
  const st = t && calcState[t];
  if (!st || !st.o || !(B > 0)) { out.innerHTML = `<div><span>${!(B > 0) ? "Укажи бюджет" : "Заполни цены для этого тира"}</span><b></b></div>`; if ($("b-hint")) $("b-hint").textContent = ""; return; }
  const set = N[t] * st.raw * c.bf + st.prevEff;
  const sets = B / (set + st.o.station / c.k), outputs = sets / c.k, profit = outputs * st.o.profit;
  const cls = profit >= 0 ? "pos" : "neg";
  out.innerHTML = `<div><span>${esc(itemLabel(rawId(f, t)))}</span><b>${nf0.format(sets * N[t])} шт.</b></div>`
    + `<div><span>${esc(itemLabel(matId(f, t - 1)))}${st.own ? " (свой)" : ""}</span><b>${nf0.format(sets)} шт.</b></div>`
    + `<div><span>На выходе, с возвратом</span><b>~${nf0.format(outputs)} шт.</b></div>`
    + `<div><span>Прибыль, T${t}</span><b class="${cls}">~${fmtBig(profit)}</b></div>`;
  const hint = $("b-hint") || (() => { const el = document.createElement("p"); el.id = "b-hint"; el.className = "k"; el.style.margin = "0"; out.after(el); return el; })();
  hint.textContent = `С перекрафтом возврата: из ${nf0.format(sets)} закупленных крафтов выйдет ~${nf0.format(outputs)} шт. (×${nf2.format(1 / c.k)}). Вернувшиеся ресурсы снова идут в переработку, с них снова приходит возврат, и так до конца.`;
}
async function openCalc() {
  renderCalcControls(); buildTiers(); updateCalc();
  if (calcEmpty(S.cFam)) await marketFill();
}

// ---------- журнал сделок ----------
let J = { cycles: [] };
try { const j = JSON.parse(localStorage.getItem(JKEY) || "null"); if (j && Array.isArray(j.cycles)) J = j; } catch (e) {}
function saveJ() { try { localStorage.setItem(JKEY, JSON.stringify(J)); } catch (e) { toast("Не удалось сохранить: хранилище браузера недоступно"); } }
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const cycleName = (cy) => itemLabel(matId(cy.f, cy.t, cy.e));
const dShort = (ts) => new Date(ts).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });
function cycleStats(cy) {
  let rawEnch = false, spent = 0, rawQ = 0, prevQ = 0, rawSum = 0, prevSum = 0, made = 0, station = 0, sold = 0, revenue = 0, gross = 0;
  const sells = [];
  for (const e of cy.entries) {
    if (e.type === "buy") {
      const v = e.qty * e.price * (e.order ? 1.025 : 1); spent += v;
      if (e.what === "prev") { prevQ += e.qty; prevSum += e.qty * e.price; }
      else { const m = e.rawE ? (e.mult || calcSettings(cy.f).mult[e.rawE - 1] || 1) : 1; rawQ += e.qty * m; rawSum += e.qty * e.price; if (e.rawE) rawEnch = true; }
    } else if (e.type === "refine") { made += e.qty; station += e.station || 0; }
    else if (e.type === "sell") { sold += e.qty; gross += e.qty * e.price; revenue += e.qty * e.price * (1 - e.fee); sells.push(e); }
  }
  const unitCost = made > 0 ? (spent + station) / made : NaN;
  const profit = sold > 0 && made > 0 ? revenue - sold * unitCost : cy.closed ? revenue - spent - station : NaN;
  const ts = cy.entries.map((e) => e.ts);
  return {
    spent, rawQ, rawEnch, prevQ, avgRaw: rawQ ? rawSum / rawQ : NaN, avgPrev: prevQ ? prevSum / prevQ : NaN, made, station, sold, revenue,
    avgSell: sold ? gross / sold : NaN, unitCost, profit, sells, pct: made > 0 ? Math.min(1, sold / made) : 0,
    margin: sold > 0 && made > 0 ? (revenue / sold - unitCost) / unitCost : NaN,
    from: ts.length ? Math.min(...ts) : cy.created, to: ts.length ? Math.max(...ts) : cy.created,
  };
}
function cycleStatus(cy, s) {
  if (cy.closed) return isFinite(s.profit) && s.profit < 0 ? ["закрыт в минус", "bad"] : ["закрыт", "good"];
  if (s.sold > 0) return ["продаётся", "acc"];
  if (s.made > 0) return ["переработано", "acc"];
  return ["закупка", "none"];
}
function renderJournalOld() { renderJSummary(); renderCycles(); renderJForm(); }
function renderJSummary() {
  const week = Date.now() - 7 * 864e5;
  let p7 = 0, any7 = false, inGoods = 0, unsold = 0, closed = 0, cost = 0, gain = 0, fcM = [], dSell = [], dRaw = [];
  for (const cy of J.cycles) {
    const s = cycleStats(cy);
    if (cy.closed) closed++;
    if (isFinite(s.unitCost)) for (const e of s.sells) if (e.ts >= week) { p7 += e.qty * (e.price * (1 - e.fee) - s.unitCost); any7 = true; }
    if (!cy.closed) {
      if (s.made > 0) { const left = Math.max(0, s.made - s.sold); unsold += left; inGoods += left * s.unitCost; }
      else inGoods += s.spent;
    }
    if (s.sold > 0 && isFinite(s.unitCost)) {
      cost += s.sold * s.unitCost; gain += s.revenue - s.sold * s.unitCost;
      if (cy.fc && isFinite(cy.fc.margin)) fcM.push(cy.fc.margin);
    }
    if (cy.fc) {
      if (isFinite(s.avgSell) && cy.fc.sell) dSell.push((s.avgSell - cy.fc.sell) / cy.fc.sell);
      if (isFinite(s.avgRaw) && cy.fc.raw) dRaw.push((s.avgRaw - cy.fc.raw) / cy.fc.raw);
    }
  }
  const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const fact = cost > 0 ? gain / cost : NaN, fcAvg = fcM.length ? avg(fcM) : NaN;
  const bar = (v, col) => `<div class="mbar"><i style="width:${Math.max(4, Math.min(100, Math.abs(v) / 0.4 * 100))}%;background:${col}"></i></div>`;
  let err = ["Пока мало данных", "Заверши хотя бы один цикл с продажами — тогда станет видно, где расчёт расходится с жизнью."];
  const ds = dSell.length ? avg(dSell) : NaN, dr = dRaw.length ? avg(dRaw) : NaN;
  if (isFinite(ds) && (!isFinite(dr) || Math.abs(ds) >= Math.abs(dr)) && Math.abs(ds) >= 0.01) {
    err = ["Цена продажи", ds < 0 ? `В среднем на ${fmtPct(-ds)} ниже прогноза: подними «Запас на уценку» до ${nf0.format((num(S.settings.buffer) || 0) + Math.round(-ds * 100))}%.` : `В среднем на ${fmtPct(ds)} выше прогноза: продаёшь удачнее расчёта.`];
  } else if (isFinite(dr) && Math.abs(dr) >= 0.01) {
    err = ["Цена сырья", dr > 0 ? `В среднем на ${fmtPct(dr)} дороже прогноза: ставь ордера ниже или бери в другом городе.` : `В среднем на ${fmtPct(-dr)} дешевле прогноза: закупаешься удачнее расчёта.`];
  } else if (isFinite(ds)) err = ["Прогноз точный", "Цены закупки и продажи почти совпадают с расчётом."];
  $("j-summary").innerHTML = `
    <div class="panel widget"><span class="k">Прибыль за 7 дней</span><div class="jbig ${p7 >= 0 ? "pos" : "neg"}">${any7 ? fmtBig(p7) : "—"}</div><span class="k">${closed} ${plural(closed, ["закрытый цикл", "закрытых цикла", "закрытых циклов"])}</span></div>
    <div class="panel widget"><span class="k">Маржа: факт и прогноз</span>
      <div style="display:flex;align-items:baseline;gap:12px"><span class="jbig">${isFinite(fact) ? nf0.format(fact * 100) + "%" : "—"}</span><span class="k">${isFinite(fcAvg) ? "прогноз " + nf0.format(fcAvg * 100) + "%" : "прогноза нет"}</span></div>
      <div class="mbar2">${isFinite(fact) ? bar(fact, "var(--good)") : ""}${isFinite(fcAvg) ? bar(fcAvg, "var(--accent)") : ""}</div></div>
    <div class="panel widget"><span class="k">Деньги в товаре</span><div class="jbig">${fmtBig(inGoods, false)}</div><span class="k">${unsold ? `${nf0.format(unsold)} шт. ещё не проданы` : "всё продано"}</span></div>
    <div class="panel widget"><span class="k">Где прогноз ошибается</span><div style="font-size:20px;font-weight:700">${err[0]}</div><span class="k">${esc(err[1])}</span></div>`;
}
const TYPE_RU = { buy: "купил", refine: "переработал", sell: "продал" };
function renderCycles() {
  const box = $("j-cycles");
  if (!J.cycles.length) { box.innerHTML = `<div class="panel j-empty">Журнал пуст. Запиши первую закупку справа${isMobile() ? " (выше)" : ""} — журнал заведёт цикл и сохранит прогноз прибыли по текущим ценам.</div>`; return; }
  const list = [...J.cycles].sort((a, b) => (!!a.closed - !!b.closed) || (cycleStats(b).to - cycleStats(a).to));
  box.innerHTML = list.map((cy) => {
    const s = cycleStats(cy), [stTxt, stCls] = cycleStatus(cy, s), id = matId(cy.f, cy.t, cy.e);
    const loss = isFinite(s.profit) && s.profit < 0;
    const fcProfit = cy.fc && isFinite(cy.fc.profit) && s.made > 0 ? cy.fc.profit * s.made : NaN;
    const dates = s.from === s.to ? dShort(s.from) : `${dShort(s.from)} – ${dShort(s.to)}`;
    const bought = [s.rawQ ? `${lc1(itemLabel(rawId(cy.f, cy.t, cy.e)))} ${nf0.format(s.rawQ)} × ${fmt(s.avgRaw)}${s.rawEnch ? " в пересчёте на обычный" : ""}` : "", s.prevQ ? `${lc1(itemLabel(matId(cy.f, cy.t - 1, cy.e)))} ${nf0.format(s.prevQ)} × ${fmt(s.avgPrev)}` : ""].filter(Boolean).join(", ");
    const entries = [...cy.entries].sort((a, b) => b.ts - a.ts).map((e) => {
      const what = e.type === "buy" ? itemLabel(e.what === "prev" ? matId(cy.f, cy.t - 1, cy.e) : rawId(cy.f, cy.t, e.rawE || cy.e)) : e.type === "refine" ? "получено" : itemLabel(id);
      const val = e.type === "refine" ? `${nf0.format(e.qty)} шт.${e.station ? `, станция ${fmt(e.station)}` : ""}` : `${nf0.format(e.qty)} × ${fmt(e.price)}${e.city ? ", " + e.city : ""}`;
      return `<li><span>${new Date(e.ts).toLocaleDateString("ru-RU", { day: "numeric", month: "short" })}</span><span class="e-what">${TYPE_RU[e.type]}: ${esc(lc1(what))}, ${val}</span><button type="button" data-del="${e.id}" aria-label="Удалить запись">✕</button></li>`;
    }).join("");
    return `<section class="panel cycle" data-cy="${cy.id}">
      <div class="cycle-h">${icon(id, 44)}<div class="iname"><b>${esc(cycleName(cy))}</b><span class="k">${dates}</span></div><span class="pill ${stCls}">${stTxt}</span></div>
      <div class="trio">
        <div class="st"><span class="k">Куплено</span><b>${s.spent ? fmtBig(s.spent, false) : "—"}</b><span class="k">${esc(bought) || "ещё ничего"}</span></div>
        <div class="st"><span class="k">Переработано</span><b>${s.made ? nf0.format(s.made) + " шт." : "—"}</b><span class="k">${s.station ? "станция " + fmtBig(s.station, false) : isFinite(s.unitCost) ? "" : "ещё нет"}${isFinite(s.unitCost) ? `${s.station ? ", " : ""}себест. ${fmt(s.unitCost)}` : ""}</span></div>
        <div class="st"><span class="k">Продано</span><b>${s.sold ? nf0.format(s.sold) + " шт." : "—"}</b><span class="k">${s.sold ? "в среднем по " + fmt(s.avgSell) : "ещё нет"}</span></div>
      </div>
      <div class="mbar2">
        <div class="cyc-foot"><span class="k">${s.made ? `Продано ${nf0.format(s.pct * 100)}% партии` : "Партия ещё не переработана"}</span>
          <span><span class="k">прибыль</span> <b class="${loss ? "neg" : "pos"}">${isFinite(s.profit) ? fmtBig(s.profit) : "—"}</b>${isFinite(fcProfit) ? ` <span class="k">прогноз ${fmtBig(fcProfit)}</span>` : ""}</span></div>
        <div class="progress"><i class="${loss ? "loss" : ""}" style="width:${Math.max(2, s.pct * 100)}%"></i></div>
      </div>
      <div class="cyc-foot">
        <details class="entries"><summary>${cy.entries.length} ${plural(cy.entries.length, ["запись", "записи", "записей"])}</summary><ul>${entries}</ul></details>
        <div class="cyc-acts"><button class="btn ghost" type="button" data-close="${cy.id}">${cy.closed ? "Открыть снова" : "Закрыть цикл"}</button><button class="btn ghost" type="button" data-remove="${cy.id}">Удалить</button></div>
      </div>
    </section>`;
  }).join("");
  box.querySelectorAll("[data-close]").forEach((b) => b.addEventListener("click", () => {
    const cy = J.cycles.find((x) => x.id === b.dataset.close); if (!cy) return;
    cy.closed = cy.closed ? null : Date.now(); saveJ(); renderJournal();
  }));
  box.querySelectorAll("[data-remove]").forEach((b) => b.addEventListener("click", () => {
    const cy = J.cycles.find((x) => x.id === b.dataset.remove); if (!cy) return;
    if (!confirm(`Удалить цикл «${cycleName(cy)}» со всеми записями?`)) return;
    J.cycles = J.cycles.filter((x) => x !== cy); if (S.jf.cycle === cy.id) S.jf.cycle = "new";
    saveJ(); save(); renderJournal();
  }));
  box.querySelectorAll("[data-del]").forEach((b) => b.addEventListener("click", () => {
    for (const cy of J.cycles) cy.entries = cy.entries.filter((e) => e.id !== b.dataset.del);
    saveJ(); renderJournal();
  }));
}
function jfTarget() {
  const jf = S.jf;
  if (jf.cycle !== "new") { const cy = J.cycles.find((x) => x.id === jf.cycle && !x.closed); if (cy) return { f: cy.f, t: cy.t, e: cy.e, cy }; jf.cycle = "new"; }
  const f = FAM[jf.f] ? jf.f : "stone", t = REFINE_TIERS.includes(+jf.t) ? +jf.t : 6, e = FAM[f].stone ? 0 : Math.max(0, Math.min(3, +jf.e || 0));
  return { f, t, e, cy: null };
}
function renderJForm() {
  const jf = S.jf, box = $("j-form"), tg = jfTarget(), open = J.cycles.filter((c) => !c.closed);
  const opt = (v, l, sel) => `<option value="${esc(v)}" ${sel ? "selected" : ""}>${esc(l)}</option>`;
  const rawN = itemLabel(rawId(tg.f, tg.t, tg.e)), prevN = itemLabel(matId(tg.f, tg.t - 1, tg.e)), matN = itemLabel(matId(tg.f, tg.t, tg.e));
  let h = `<span class="w-title">Новая запись</span>
    <div class="seg" role="group" aria-label="Что сделал">${[["buy", "Купил"], ["refine", "Переработал"], ["sell", "Продал"]].map(([v, l]) => `<button type="button" data-type="${v}" aria-pressed="${jf.type === v}">${l}</button>`).join("")}</div>
    <label class="field"><span class="k">Цикл</span><select id="jf-cycle">${open.map((c) => opt(c.id, `${cycleName(c)}, с ${dShort(cycleStats(c).from)}`, jf.cycle === c.id)).join("")}${opt("new", "Новый цикл…", tg.cy === null)}</select></label>`;
  const stone = !!FAM[tg.f].stone;
  if (!tg.cy) h += `<div class="${stone ? "row2" : "row3"}">
      <label class="field"><span class="k">Ресурс</span><select id="jf-f">${FAMS.map((f) => opt(f, FAM[f].tab, f === tg.f)).join("")}</select></label>
      <label class="field"><span class="k">Тир</span><select id="jf-t">${REFINE_TIERS.map((t) => opt(t, "T" + t, t === tg.t)).join("")}</select></label>
      ${stone ? "" : `<label class="field"><span class="k">Зачар.</span><select id="jf-e">${ENCHS.map((e) => opt(e, "." + e, e === tg.e)).join("")}</select></label>`}
    </div><span class="k">Цикл — это ${esc(lc1(matN))}: закупка, переработка и продажа одной партии.${stone ? " Блоки бывают только без зачарования, а зачарованный камень выбирается в «Что купил»." : ""}</span>`;
  const rawK = stone && /^raw[123]$/.test(jf.what) ? +jf.what[3] : 0;
  if (jf.type === "buy") {
    const raws = stone ? [0, 1, 2, 3].map((k) => opt(k ? "raw" + k : "raw", itemLabel(rawId(tg.f, tg.t, k)) + (k ? ` (.${k}, ×${nf1.format(calcSettings(tg.f).mult[k - 1])} блоков)` : ""), k ? jf.what === "raw" + k : !rawK && jf.what !== "prev")).join("")
      : opt("raw", rawN, jf.what !== "prev");
    h += `<label class="field"><span class="k">Что купил</span><select id="jf-what">${raws}${opt("prev", prevN, jf.what === "prev")}</select></label>`;
  }
  if (jf.type !== "refine") {
    const mk = jf.type === "sell" ? pickSell(matId(tg.f, tg.t, tg.e)) : jf.what === "prev" ? pickBuy(matId(tg.f, tg.t - 1, tg.e)) : pickBuy(rawId(tg.f, tg.t, rawK || tg.e));
    h += `<div class="row2">
      <label class="field"><span class="k">Сколько, шт.</span><input type="number" id="jf-qty" min="1" step="1" inputmode="numeric"></label>
      <label class="field"><span class="k">Цена за 1</span><input type="number" id="jf-price" min="0" step="1" inputmode="numeric" placeholder="${mk ? "рынок ~" + Math.round(mk.price) : ""}"></label>
    </div>
    <label class="field"><span class="k">Город</span><select id="jf-city">${CITIES.map((c) => opt(c, c, c === jf.city)).join("")}</select></label>`;
    if (jf.type === "buy") h += `<label class="switch"><input type="checkbox" id="jf-order" ${jf.order ? "checked" : ""}><span class="sw" aria-hidden="true"></span><span>Через свой ордер, +2,5%</span></label>`;
    else h += `<label class="field"><span class="k">Налог</span><select id="jf-fee">${[["0.065", "Свой лот, премиум — 6,5%"], ["0.105", "Свой лот, без премиума — 10,5%"], ["0.04", "В чужой ордер, премиум — 4%"], ["0.08", "В чужой ордер, без премиума — 8%"]].map(([v, l]) => opt(v, l, v === jf.fee)).join("")}</select></label>`;
  } else {
    h += `<div class="row2">
      <label class="field"><span class="k">Получено, шт.</span><input type="number" id="jf-qty" min="1" step="1" inputmode="numeric"></label>
      <label class="field"><span class="k">Станция, всего</span><input type="number" id="jf-station" min="0" step="1" inputmode="numeric" placeholder="0"></label>
    </div><span class="k">Пиши, сколько ${esc(lc1(matN))} получил на выходе вместе с возвратом.</span>`;
  }
  h += `<div class="total"><span class="k" id="jf-total-k">Итого</span><b id="jf-total">—</b></div>
    <button class="btn primary block" type="button" id="jf-save">Записать</button>
    <span class="k">Хранится в этом браузере. Можно выгрузить в файл и загрузить на другом устройстве.</span>`;
  box.innerHTML = h;

  box.querySelectorAll("[data-type]").forEach((b) => b.addEventListener("click", () => { jf.type = b.dataset.type; save(); renderJForm(); }));
  const on = (id, ev, fn) => { const el = $(id); if (el) el.addEventListener(ev, fn); };
  on("jf-cycle", "change", (e) => { jf.cycle = e.target.value; save(); renderJForm(); });
  on("jf-f", "change", (e) => { jf.f = e.target.value; if (FAM[jf.f].stone) jf.e = 0; save(); renderJForm(); });
  on("jf-t", "change", (e) => { jf.t = +e.target.value; save(); renderJForm(); });
  on("jf-e", "change", (e) => { jf.e = +e.target.value; save(); renderJForm(); });
  on("jf-what", "change", (e) => { jf.what = e.target.value; save(); renderJForm(); });
  on("jf-city", "change", (e) => { jf.city = e.target.value; save(); });
  on("jf-order", "change", (e) => { jf.order = e.target.checked; save(); total(); });
  on("jf-fee", "change", (e) => { jf.fee = e.target.value; save(); total(); });
  ["jf-qty", "jf-price", "jf-station"].forEach((id) => on(id, "input", total));
  function total() {
    const q = num($("jf-qty").value), p = $("jf-price") ? num($("jf-price").value) : NaN;
    let k = "Итого", v = NaN;
    if (jf.type === "buy") { k = jf.order ? "Итого с комиссией ордера" : "Итого"; v = q * p * (jf.order ? 1.025 : 1); }
    else if (jf.type === "sell") { k = "Выручка после налога"; v = q * p * (1 - +jf.fee); }
    else { k = "Станция за партию"; v = num($("jf-station").value) || 0; }
    $("jf-total-k").textContent = k; $("jf-total").textContent = isFinite(v) ? nf0.format(Math.round(v)) : "—";
  }
  total();
  on("jf-save", "click", () => addEntry(tg));
}
async function addEntry(tg) {
  const jf = S.jf, q = num($("jf-qty").value);
  if (!(q > 0)) { toast("Укажи количество"); $("jf-qty").focus(); return; }
  const e = { id: uid(), ts: Date.now(), type: jf.type, qty: q };
  if (jf.type === "refine") e.station = num($("jf-station").value) || 0;
  else {
    let p = num($("jf-price").value);
    if (!(p > 0)) { const ph = /(\d+)/.exec($("jf-price").placeholder || ""); if (ph) p = +ph[1]; }
    if (!(p > 0)) { toast("Укажи цену за 1"); $("jf-price").focus(); return; }
    e.price = p; e.city = $("jf-city").value;
    if (jf.type === "buy") {
      e.what = jf.what === "prev" ? "prev" : "raw"; e.order = !!jf.order;
      if (FAM[tg.f].stone && /^raw[123]$/.test(jf.what)) { e.rawE = +jf.what[3]; e.mult = calcSettings(tg.f).mult[e.rawE - 1]; }
    }
    else e.fee = +jf.fee;
  }
  let cy = tg.cy;
  if (!cy) {
    cy = { id: uid(), f: tg.f, t: tg.t, e: tg.e, created: Date.now(), closed: null, fc: null, entries: [] };
    J.cycles.push(cy); jf.cycle = cy.id;
    // прогноз по текущему рынку — то, что обещали «Пороги» в момент начала цикла
    const ids = [rawId(tg.f, tg.t, tg.e), matId(tg.f, tg.t - 1, tg.e), matId(tg.f, tg.t, tg.e)];
    if (FAM[tg.f].stone) for (let k = 1; k <= 3; k++) ids.push(rawId(tg.f, tg.t, k));
    await ensure(ids, { history: true });
    const c = calcSettings(tg.f), raw = pickRaw(tg.f, tg.t, tg.e), prev = pickBuy(matId(tg.f, tg.t - 1, tg.e)), sell = pickSell(matId(tg.f, tg.t, tg.e));
    if (raw && prev && sell) {
      const o = economics(tg.t, raw.paid, prev.paid, sell.price, { ...c, bf: 1 }, tg.e);
      cy.fc = { raw: raw.price, prev: prev.price, sell: sell.price, profit: o.profit, margin: o.margin };
    }
  }
  cy.entries.push(e);
  saveJ(); save(); renderJournal(); toast("Записано");
}
function exportJournal() {
  const blob = new Blob([JSON.stringify({ app: "alb-market-tool", v: 1, exported: new Date().toISOString(), ...J }, null, 2)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
  a.download = `albion-journal-${isoDay(new Date())}.json`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importJournal(file) {
  try {
    const data = JSON.parse(await file.text());
    if (!data || !Array.isArray(data.cycles)) throw new Error("bad");
    let added = 0;
    for (const cy of data.cycles) {
      if (!cy || !cy.id || !FAM[cy.f] || !REFINE_TIERS.includes(cy.t) || !Array.isArray(cy.entries)) continue;
      const i = J.cycles.findIndex((x) => x.id === cy.id);
      if (i >= 0) J.cycles[i] = cy; else { J.cycles.push(cy); added++; }
    }
    saveJ(); renderJournal(); toast(`Загружено: ${data.cycles.length} ${plural(data.cycles.length, ["цикл", "цикла", "циклов"])}${added !== data.cycles.length ? `, новых ${added}` : ""}`);
  } catch (e) { toast("Не получилось прочитать файл журнала"); }
}

// ---------- условия расчёта и тема ----------
function setTheme(t) {
  document.documentElement.dataset.theme = t;
  try { localStorage.setItem(TKEY, t); } catch (e) {}
  document.querySelectorAll("[data-theme-set]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.themeSet === t)));
  const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = t === "aurora" ? "#f3f5fb" : "#0d1024";
}
function sumHint() {
  const c = calcSettings(), st = S.settings;
  const rp = nf1.format((st.rrr === "custom" ? num(st.rrrc) || 0 : +st.rrr * 100));
  // в шапке — коротко, полный текст — во всплывающей подсказке
  $("sumhint").textContent = [`возврат ${rp}%`, `маржа ${nf1.format(c.m * 100)}%`, st.bonusFam ? `бонус +${st.bonusPct}%` : ""].filter(Boolean).join(" · ");
  $("open-settings").title = `Условия: возврат ${rp}%, маржа ${nf1.format(c.m * 100)}%, закупка ${st.order ? "своим ордером" : "сразу"}${relists() ? `, перевыставлений ${nf1.format(relists())}` : ""}${st.bonusFam ? `, бонус дня: ${FAM[st.bonusFam].tab.toLowerCase()} +${st.bonusPct}%` : ""}`;
  $("s-rrrc").hidden = st.rrr !== "custom";
  const k = calcSettings().k;
  $("s-rrr-hint").textContent = k > 0 && k < 1 ? `С перекрафтом возврата из сырья на 1000 крафтов выйдет ~${nf0.format(1000 / k)} шт. (+${nf0.format((1 / k - 1) * 100)}%): вернувшиеся ресурсы снова идут в переработку, и так до конца.` : "";
}
function rerenderAll() {
  sumHint();
  if (S.view === "prices") { renderPricesTable(); renderPricesWidgets(); }
  if (S.view === "refine") renderRefine();
  if (S.view === "calc") { renderCalcControls(); updateCalc(); }
  if (S.view === "journal") renderJournal();
  if (S.view === "fish") renderFish();
  if (S.view === "pot") renderPot();
  if (S.view === "meal") renderMeal();
  if (S.view === "fav") renderFav();
  renderTicker();
}
// «Условия»: где покупаю и где продаю — по галочке на город. Хотя бы один город в каждом списке остаётся
function renderCityGrid() {
  const st = S.settings, box = $("s-cities");
  const cell = (c, side) => { const on = st[side].includes(c); return `<label class="cg-c"><input type="checkbox" data-side="${side}" data-city="${esc(c)}"${on ? " checked" : ""} aria-label="${side === "buyC" ? "Покупаю" : "Продаю"} в ${esc(c)}"></label>`; };
  box.innerHTML = `<span></span><span class="cg-h">покупаю</span><span class="cg-h">продаю</span>`
    + CITIES.map((c) => `<span class="cg-n">${cityBadge(c)}${esc(c)}${c === "Caerleon" ? ` <small>красная зона</small>` : ""}</span>${cell(c, "buyC")}${cell(c, "sellC")}`).join("");
  box.querySelectorAll("input").forEach((inp) => inp.addEventListener("change", () => {
    const side = inp.dataset.side, c = inp.dataset.city;
    const next = inp.checked ? [...new Set([...st[side], c])] : st[side].filter((x) => x !== c);
    if (!next.length) { inp.checked = true; toast(side === "buyC" ? "Нужен хотя бы один город для покупки" : "Нужен хотя бы один город для продажи"); return; }
    st[side] = next; rPick.clear(); save(); rerenderAll();
  }));
}
// станок переработки: одно значение на «Ценах», «Переработке» и «Порогах» — там считается один и тот же крафт.
// У «Зелий» и «Еды» свои поля
function foodHint() {
  const f = num(S.settings.food) || 0;
  const tip = "Плата, которая написана на станке переработки: серебро за 100 еды. Общая для «Цен», «Переработки» и «Порогов»." + (f > 0
    ? ` За 1 материал .0: ${[4, 5, 6, 7, 8].map((t) => `T${t} — ${fmt(stationFee(t, 0, { food: f }))}`).join(", ")}. Зачарование .1/.2/.3 — ×2/×4/×8, у камня не меняется` : " Сайт сам посчитает плату для каждого тира");
  document.querySelectorAll("[data-stfood]").forEach((el) => { if (el !== document.activeElement) el.value = S.settings.food || ""; el.closest("label").title = tip; });
}
function bindFood() {
  document.querySelectorAll("[data-stfood]").forEach((el) => {
    el.addEventListener("change", () => { const v = el.value.trim(); S.settings.food = v === "" ? 0 : Math.max(0, num(v) || 0); save(); foodHint(); rerenderAll(); });
    el.addEventListener("keydown", (e) => { if (e.key === "Enter") el.blur(); });
  });
  foodHint();
}
function fillSettings() {
  const st = S.settings;
  $("s-server").value = st.server; renderCityGrid();
  for (const v of OPT_VIEWS) $(`s-tab-${v}`).checked = viewOn(v);
  $("s-mode").value = st.mode; $("s-age").value = st.age; $("s-pick").value = st.pick || "mid";
  $("s-rrr").value = st.rrr; $("s-rrrc").value = st.rrrc; $("s-fee").value = st.fee; foodHint();
  $("s-margin").value = st.margin; $("s-buffer").value = st.buffer; $("s-relist").value = st.relist ?? 0; $("s-buy").value = st.order ? "order" : "now";
  $("s-bfam").value = st.bonusFam || ""; $("s-bpct").value = String(st.bonusPct || 10);
  ["s-m1", "s-m2", "s-m3"].forEach((id, i) => ($(id).value = st.m[i]));
}
function bindSettings() {
  const st = S.settings;
  fillSettings(); bindFood();
  for (const v of OPT_VIEWS) {
    const el = $(`s-tab-${v}`); el.checked = viewOn(v);
    el.addEventListener("change", () => { st.tabs = { ...st.tabs, [v]: el.checked }; save(); applyTabs(); if (!el.checked && S.view === v) location.hash = "refine"; if (v === "fav") rerenderAll(); });
  }
  const on = (id, fn, ev = "input") => $(id).addEventListener(ev, (e) => { fn(e.target); save(); rerenderAll(); });
  on("s-rrr", (el) => (st.rrr = el.value), "change"); on("s-rrrc", (el) => (st.rrrc = el.value));
  on("s-fee", (el) => (st.fee = el.value), "change");
  on("s-margin", (el) => (st.margin = el.value)); on("s-buffer", (el) => (st.buffer = el.value)); on("s-relist", (el) => (st.relist = el.value));
  on("s-buy", (el) => (st.order = el.value === "order"), "change"); on("s-age", (el) => (st.age = el.value));
  on("s-mode", (el) => (st.mode = el.value), "change");
  on("s-pick", (el) => (st.pick = el.value), "change");
  on("s-bfam", (el) => (st.bonusFam = el.value), "change"); on("s-bpct", (el) => (st.bonusPct = +el.value), "change");
  ["s-m1", "s-m2", "s-m3"].forEach((id, i) => on(id, (el) => (st.m[i] = el.value)));
  $("s-server").addEventListener("change", (e) => { st.server = e.target.value; save(); sumHint(); tickerLoaded = false; route(); loadTicker(); });
  const dlg = $("settings");
  $("open-settings").addEventListener("click", () => { if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", ""); });
  dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });
  document.querySelectorAll("[data-theme-set]").forEach((b) => b.addEventListener("click", () => setTheme(b.dataset.themeSet)));
  document.querySelectorAll("[data-reload]").forEach((b) => b.addEventListener("click", () => ({ prices: openPrices, fish: openFish, pot: openPot, meal: openMeal, fav: openFav, bm: openBm }[b.dataset.reload] || openRefine)(true)));
  document.querySelectorAll("[data-open-sheet]").forEach((b) => b.addEventListener("click", () => openSheet(b.dataset.openSheet)));
  document.querySelectorAll("[data-close-sheet]").forEach((b) => b.addEventListener("click", closeSheet));
  $("scrim").addEventListener("click", closeSheet);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeSheet(); });
  window.matchMedia("(max-width: 760px)").addEventListener("change", (e) => { if (!e.matches) closeSheet(); });
  $("p-freset").addEventListener("click", () => { S.pFams = [...FAMS]; S.pTiers = [...ALL_TIERS]; S.pEnchs = [0]; S.pKind = "all"; save(); openPrices(); });
  $("r-freset").addEventListener("click", () => { S.rFams = [...FAMS]; S.rTiers = [...REFINE_TIERS]; S.rEnchs = [0]; S.rOnlyPlus = false; S.rSort = "margin"; save(); openRefine(); });
  $("r-onlyplus").addEventListener("change", (e) => { S.rOnlyPlus = e.target.checked; save(); renderRefineControls(); renderRefine(); });
  $("r-sort-m").addEventListener("change", (e) => { S.rSort = e.target.value; save(); renderRefineControls(); renderRefine(); });
  $("c-fill").addEventListener("click", () => marketFill("hist"));
  $("c-fill-live").addEventListener("click", () => marketFill("live"));
  $("c-reset").addEventListener("click", () => { S.calc[S.cFam] = emptyCalc(); save(); buildTiers(); updateCalc(); });
  $("j-export").addEventListener("click", exportJournal2);
  $("j-import").addEventListener("change", (e) => { const f = e.target.files && e.target.files[0]; if (f) importJournal2(f); e.target.value = ""; });
  // файл можно просто перетащить на страницу журнала: окно выбора на macOS иногда не даёт выбрать client.db
  const jv = $("view-journal");
  jv.addEventListener("dragover", (e) => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); jv.classList.add("jr-drop"); } });
  jv.addEventListener("dragleave", (e) => { if (!jv.contains(e.relatedTarget)) jv.classList.remove("jr-drop"); });
  jv.addEventListener("drop", async (e) => {
    const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]; jv.classList.remove("jr-drop");
    if (!f) return; e.preventDefault();
    const head = new TextDecoder().decode(new Uint8Array(await f.slice(0, 15).arrayBuffer()));
    if (head === "SQLite format 3") importAlbionMarket(f); else importJournal2(f);
  });
  $("j-am").addEventListener("change", (e) => { const f = e.target.files && e.target.files[0]; if (f) importAlbionMarket(f); e.target.value = ""; });
}

// ---------- навигация ----------
// ---------- вкладка «Рыба» ----------
// Выход разделанной рыбы — из игровых данных (рецепт «Разделанной рыбы» у мясника):
// обычная рыба T1–T8 даёт 1/2/3/4/6/8/10/14 шт., редкая T3/T5/T7 — 10/20/30, акула — 200
const CHOPS = "T1_FISHCHOPS", WEED = "T1_SEAWEED";
const FISH_COMMON_YIELD = { 1: 1, 2: 2, 3: 3, 4: 4, 5: 6, 6: 8, 7: 10, 8: 14 }, FISH_RARE_YIELD = { 3: 10, 5: 20, 7: 30 };
const FISH_RARE = ["FRESHWATER_FOREST", "FRESHWATER_MOUNTAIN", "FRESHWATER_HIGHLANDS", "FRESHWATER_STEPPE", "FRESHWATER_SWAMP", "FRESHWATER_AVALON", "FRESHWATER_DRAGON_AREA", "SALTWATER_ALL"];
// соус: сколько разделанной рыбы и водорослей
const SAUCES = [["T1_FISHSAUCE_LEVEL1", 15, 1], ["T1_FISHSAUCE_LEVEL2", 45, 3], ["T1_FISHSAUCE_LEVEL3", 135, 9]];
// наживка: сколько дождевых червей уходит на 1 шт. (рецепты из игровых данных)
const WORM = "T1_WORM", BAITS = [["T1_FISHINGBAIT", 1], ["T3_FISHINGBAIT", 5], ["T5_FISHINGBAIT", 25]];
const WORM_MKT = [WORM, ...BAITS.map((x) => x[0])];
function fishGroups() {
  const tiers = Object.keys(FISH_COMMON_YIELD).map(Number);
  const rare = [];
  for (const t of Object.keys(FISH_RARE_YIELD).map(Number)) for (const r of FISH_RARE) rare.push({ id: `T${t}_FISH_${r}_RARE`, y: FISH_RARE_YIELD[t] });
  rare.push({ id: "T8_FISH_SALTWATER_ALL_BOSS_SHARK", y: 200 });
  return [
    { name: "Обычная пресноводная", rows: tiers.map((t) => ({ id: `T${t}_FISH_FRESHWATER_ALL_COMMON`, y: FISH_COMMON_YIELD[t] })) },
    { name: "Обычная морская", rows: tiers.map((t) => ({ id: `T${t}_FISH_SALTWATER_ALL_COMMON`, y: FISH_COMMON_YIELD[t] })) },
    { name: "Редкая", rows: rare },
  ];
}
const fishIds = () => [...fishGroups().flatMap((g) => g.rows.map((r) => r.id)), CHOPS, WEED, ...SAUCES.map((x) => x[0]), ...WORM_MKT];
function fishIcon(id, size = 40) {
  // у добычи и жетонов (TREASURE_…, QUESTITEM_…) тира в названии нет
  const m = /^T(\d)/.exec(id), t = m ? m[1] : "";
  const local = `images/items/${id.replace("@", "_")}.webp`, remote = `https://render.albiononline.com/v1/item/${encodeURIComponent(id)}.png?size=128&amp;quality=1`;
  return `<span class="ic t${t}" style="--s:${size}px;--tc:var(--t${t})"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12c3-4 7-6 11-6 3 0 5 2 7 6-2 4-4 6-7 6-4 0-8-2-11-6z"/></svg>`
    + `<img src="${local}" data-remote="${remote}" alt="" loading="lazy" decoding="async" onload="this.previousElementSibling&&this.previousElementSibling.tagName==='svg'&&this.previousElementSibling.remove()" onerror="if(this.dataset.remote){this.src=this.dataset.remote;this.dataset.remote=''}else this.remove()">`
    + (t ? `<span class="tier">T${t}${/_(MEAL|POTION)_/.test(id) && id.includes("@") ? "." + id.split("@")[1] : ""}</span>` : "") + `</span>`;
}
// цена продажи своим лотом в лучшем городе из «продаю» — как в «Переработке»
const fishSell = (id) => pickSell(id);
function fishCell(o) {
  if (!o) return `<td><span class="empty">нет цены</span></td>`;
  return `<td><span class="v">${fmt(o.price)}</span><div class="where">${cityHtml(o.city)}<span class="age">${srcAge(o)}</span></div>${isFinite(o.vol) ? `<small>${liqDot(o.vol)}~${nf0.format(o.vol)} в день</small>` : ""}</td>`;
}
function fishVerdict(sell, chopsTotal) {
  if (!sell && !isFinite(chopsTotal)) return { html: `<span class="pill none">нет цен</span>`, txt: "нет цен" };
  if (!sell) return { html: `<span class="pill none">нет цены рыбы</span>`, txt: "нет цены рыбы" };
  if (!isFinite(chopsTotal)) return { html: `<span class="pill none">нет цены разделки</span>`, txt: "нет цены разделки" };
  const d = chopsTotal - sell.price, pct = d / sell.price;
  return d > 0
    ? { html: `<span class="pill good">разделай ${fmtSigned(d)} (${fmtPct(pct, true)})</span>`, txt: `разделай ${fmtSigned(d)}` }
    : { html: `<span class="pill warn">продай целиком ${fmtSigned(-d)}</span>`, txt: `продай ${fmtSigned(-d)}` };
}
// рынок рыбы: разделанная рыба, водоросли и соусы по городам. Клик по цене — считать по этому городу,
// двойной клик — вписать свою цену (как в зельях). fishPick[id] = город; сбрасывается при «Обновить»
const FISH_MKT = () => [CHOPS, WEED, ...SAUCES.map((x) => x[0])];
const fishPick = {};
const fishQ = (id) => (fishPick[id] && sellIn(id, fishPick[id])) || fishSell(id);
const FISH_RR = 0.152; // возврат при готовке в городе без бонуса
function fishMktCell(id, c, useC, topC) {
  const o = sellIn(id, c), b = liveOf(id, c, "buy"), hs = histStats(id, c), vol = hs ? hs.vol : NaN;
  const kfmt = (v) => (v >= 10000 ? nf0.format(Math.round(v / 1000)) + "к" : nf0.format(v));
  const ord = b && b.age <= maxAge() ? `<span title="Лучший ордер на покупку">ор. ${fmt(b.p)}</span>` : "";
  const vtxt = isFinite(vol) ? `<span title="Продаётся в день, в среднем за неделю">${kfmt(vol)}/д</span>` : "";
  const sub = [vtxt, ord].filter(Boolean).join(`<i class="fm-dot">·</i>`);
  const base = `tabindex="0" data-fp="1" data-i="${esc(id)}" data-c="${esc(c)}" data-side="sell"`;
  if (!o) return `<td class="pp na" ${base} data-v="" data-nopick="1" title="${esc(`${c}: продающих лотов нет. Двойной клик — вписать свою цену`)}"><span class="qc pp-v">—</span>${sub ? `<small class="fm-sub">${sub}</small>` : ""}</td>`;
  const tip = `${c}: ${fmt(o.price)} — ${o.src === "cap" ? "живой лот дороже обычных сделок, берём P80 за неделю" : o.src === "hist" ? "живого лота нет, P80 сделок за неделю" : "живой лот"}${PP_TIP}`;
  return `<td class="pp${c === useC ? " use" : ""}${c === topC ? " top" : ""}" ${base} data-v="${Math.round(o.price)}" data-man="${o.manual ? 1 : ""}" title="${esc(tip)}">`
    + `<span class="qc pp-v"><b>${fmt(o.price)}${o.manual ? MSTAR : ""}</b><small class="qa${o.src === "cap" || o.src === "hist" ? " est" : ""}">${o.src === "hist" ? "мед." : srcAge(o).replace(/^★ /, "")}</small></span>${sub ? `<small class="fm-sub">${sub}</small>` : ""}</td>`;
}
function fishChoose(el) { if (el.dataset.nopick) return; fishPick[el.dataset.i] = el.dataset.c; renderFish(); }
function bindFishPick(root) {
  root.querySelectorAll("[data-fp]").forEach((el) => {
    let t = null;
    el.addEventListener("click", (e) => {
      if (e.target.closest("input")) return;
      clearTimeout(t); if (e.detail > 1) return;
      t = setTimeout(() => fishChoose(el), 280);
    });
    el.addEventListener("dblclick", (e) => { e.stopPropagation(); clearTimeout(t); potEdit(el, renderFish); });
    el.addEventListener("keydown", (e) => {
      if (e.target !== el) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fishChoose(el); }
      else if (e.key === "F2") { e.preventDefault(); potEdit(el, renderFish); }
    });
  });
  root.querySelectorAll("[data-fpreset]").forEach((b) => b.addEventListener("click", () => { for (const k of b.dataset.fpreset.split(",")) delete fishPick[k]; renderFish(); }));
}
// таблица «товар × город»: на ноутбуке одна общая, на телефоне — карточка на товар
function fishMktTable(items) {
  const cities = sellCities();
  const topOf = (id) => topSellCity(cities.map((c) => ({ c, o: sellIn(id, c) })).filter((x) => x.o).sort((a, b) => b.o.price - a.o.price));
  let t = `<table class="fmx"><thead><tr><th scope="col"></th>${cities.map((c) => `<th scope="col">${cityBadge(c)}</th>`).join("")}</tr></thead><tbody>`;
  let mm = "";
  for (const id of items) {
    const q = fishQ(id), useC = q ? q.city : "", topC = topOf(id);
    t += `<tr><th scope="row"><span class="fm-n">${fishIcon(id, 30)}<span>${esc(itemLabel(id))}</span></span></th>${cities.map((c) => fishMktCell(id, c, useC, topC)).join("")}</tr>`;
    mm += `<div class="fm-card"><div class="fm-n">${fishIcon(id, 30)}<b>${esc(itemLabel(id))}</b></div><table class="fmx fmx-m"><tbody>`
      + cities.map((c) => `<tr><th scope="row">${cityBadge(c)}</th>${fishMktCell(id, c, useC, topC)}</tr>`).join("") + `</tbody></table></div>`;
  }
  return `<div class="fm-desk">${t}</tbody></table></div><div class="fm-mob">${mm}</div>`;
}
const fishReset = (items) => (items.some((id) => fishPick[id]) ? `<button type="button" class="btn ghost" data-fpreset="${items.join(",")}">↺ Сбросить выбор</button>` : "");
// строка сравнения «что сделать»: gain == null — база (продать как есть)
function fishOpt({ id, name, sub, where, val, gain, base, win }) {
  return `<div class="b-line fs-line${win ? " fs-win" : ""}"><span class="b-lbl">${fishIcon(id, 34)} <span>${name}<small class="age"> ${sub}</small></span></span>`
    + `<span class="b-where">${where}</span><span class="fs-v"><b class="b-val">${isFinite(val) ? fmtBig(val).replace(/^\+/, "") : "—"}</b>`
    + `<small class="${gain == null ? "age" : gain > 0 ? "pos" : "neg"}">${gain == null ? "база для сравнения" : isFinite(gain) ? `${fmtSigned(gain / 1000)} тыс. · ${fmtPct(gain / base, true)} к продаже` : ""}</small></span></div>`;
}
const fishWhere = (o) => (o ? `${cityHtml(o.city)}<span class="age">${fmt(o.price)} · ${srcAge(o)}${isFinite(o.vol) ? ` · ~${nf0.format(o.vol)}/день` : ""}</span>` : `<span class="empty">нет цены</span>`);
// черви: продать как есть или сделать наживку. Победителем не бывает наживка, о продажах которой нет данных
function wormPanels() {
  const N = 1000, w = fishQ(WORM), base = w ? N * w.price : NaN;
  const bs = BAITS.map(([id, n]) => {
    const o = fishQ(id), cnt = N / n, val = o ? cnt * o.price : NaN, vol = o && isFinite(o.vol) ? o.vol : NaN;
    return { id, n, o, cnt, val, vol, gain: val - base, share: cnt / vol };
  });
  const top = bs.filter((x) => isFinite(x.vol) && x.gain > 0).sort((a, b) => b.gain - a.gain)[0];
  const thin = (x) => (!x.o ? "" : !isFinite(x.vol) ? ` · <span class="warn-t">нет данных о продажах</span>` : x.share > 0.3 ? ` · <span class="warn-t">${fmtPct(Math.round(x.share * 100) / 100)} дневных продаж</span>` : "");
  const rows = fishOpt({ id: WORM, name: "Продать червей как есть", sub: `${nf0.format(N)} шт.`, where: fishWhere(w), val: base, gain: null, win: isFinite(base) && !top })
    + bs.map((x) => fishOpt({ id: x.id, name: esc(itemLabel(x.id)), sub: `${nf0.format(x.cnt)} шт. · червей на 1 шт.: ${x.n}${x.o ? ` · ${fmt(x.o.price / x.n)} за червя` : ""}${thin(x)}`, where: fishWhere(x.o), val: x.val, gain: x.gain, base, win: x === top })).join("");
  const verdict = !w ? "Нет цены на червей — впиши свою двойным кликом в таблице."
    : top ? `Выгоднее всего — <b>${esc(itemLabel(top.id).toLowerCase())}</b>: ${fmtSigned(top.gain / 1000)} тыс. с каждой 1 000 червей (${fmtPct(top.gain / base, true)}).` : "Сейчас выгоднее продать червей как есть.";
  return `<div class="panel widget fm-panel"><div class="w-head"><span class="k">Черви и наживка — цены по городам</span>${fishReset(WORM_MKT)}</div>${fishMktTable(WORM_MKT)}</div>
    <div class="panel widget fm-panel"><div class="w-head"><span class="k">Что сделать с ${nf0.format(N)} червей</span></div>
      <div class="b-list inset">${rows}</div>
      <p class="k" style="margin:0">${verdict} Цены — из города, выделенного в таблице выше. Плата станка не учтена.</p></div>`;
}
function renderFish() {
  const chops = fishQ(CHOPS), weed = fishQ(WEED), cp = chops ? chops.price : NaN;
  const own = S.fishWeed === "own", wp = own ? 0 : weed ? weed.price : NaN, rr = S.fishRR ? FISH_RR : 0;
  // 2) что выгоднее сделать с 1 000 разделанной рыбы: продать как есть (с водорослями, которые ушли бы на соус) или сварить соус
  const N = 1000, rawVal = N * cp + (N / 15) * wp;
  const ss = SAUCES.map(([id, n, w]) => {
    const o = fishQ(id), cnt = N / (n * (1 - rr)), val = o ? cnt * o.price : NaN;
    const inp = (n * cp + w * wp) * (1 - rr), d = o ? o.price - inp : NaN;
    return { id, n, w, o, cnt, val, gain: val - rawVal, d, perFish: d / (n * (1 - rr)) };
  });
  const bestPF = Math.max(...ss.map((x) => (isFinite(x.perFish) ? x.perFish : -Infinity)));
  const winGain = Math.max(0, ...ss.map((x) => (isFinite(x.gain) ? x.gain : -Infinity)));
  const sauceRows = fishOpt({ id: CHOPS, name: "Продать как есть", sub: `${nf0.format(N)} рыбы + ${nf0.format(Math.round(N / 15))} водор.`,
      where: `${chops ? `рыба ${cityHtml(chops.city)} <span class="age">${fmt(cp)}</span>` : "рыба —"}${own ? "" : weed ? ` · водоросли ${cityHtml(weed.city)} <span class="age">${fmt(wp)}</span>` : ""}`, val: rawVal, gain: null, win: winGain <= 0 })
    + ss.map((x) => fishOpt({ id: x.id, name: esc(itemLabel(x.id)), sub: `${nf1.format(x.cnt)} шт. · по ${x.n} рыбы + ${x.w} водор.`, where: fishWhere(x.o), val: x.val, gain: x.gain, base: rawVal, win: winGain > 0 && x.gain === winGain })).join("");
  const best = winGain > 0 ? ss.find((x) => x.gain === winGain) : null;
  $("f-widgets").innerHTML = `<div class="panel widget fm-panel"><div class="w-head"><span class="k">Цены по городам — продажа своим лотом</span>${fishReset(FISH_MKT())}</div>
      ${fishMktTable(FISH_MKT())}
      ${MARK_LEGEND}<p class="k" style="margin:0">Под ценой — сколько продаётся в день и лучший ордер на покупку. «P80» и «медиана» — живого лота нет или он дороже обычных сделок, цена по истории. Клик по цене — считать соус по этому городу, двойной клик — вписать свою.</p></div>
    <div class="panel widget fm-panel"><div class="w-head"><span class="k">Что выгоднее сделать с ${nf0.format(N)} разделанной рыбы</span>
      <div class="fs-segs"><div class="seg" role="group" aria-label="Водоросли"><button type="button" data-weed="market" aria-pressed="${!own}" title="Водоросли по рыночной цене">водоросли по рынку</button><button type="button" data-weed="own" aria-pressed="${own}" title="Свои водоросли, не считать">свои</button></div>
      <div class="seg" role="group" aria-label="Возврат при готовке"><button type="button" data-frr="0" aria-pressed="${!rr}">без возврата</button><button type="button" data-frr="1" aria-pressed="${!!rr}" title="Возврат ресурсов при готовке в городе без бонуса">возврат 15,2%</button></div></div></div>
      <div class="b-list inset">${sauceRows}</div>
      <p class="k" style="margin:0">Справа — сколько серебра выйдет, если продать своим лотом по ценам из таблицы. Все рецепты в одной пропорции — 15 рыбы на 1 водоросль, поэтому соусы сравниваются на одинаковом сырье.${best ? ` Выгоднее всего сейчас — <b>${esc(itemLabel(best.id))}</b>: сварить и продать по ${fmt(best.o.price)} в ${esc(best.o.city)} на <b>${fmtPct(best.gain / rawVal)}</b> выгоднее, чем продать разделанную рыбу и водоросли — ${fmtSigned(best.gain / 1000)} тыс. на каждую 1 000 рыбы.` : " Сейчас выгоднее продать рыбу и водоросли как есть."} Цены рыбы и водорослей — из города, выделенного в таблице: если ты продаёшь их в другом городе, кликни по нему. С возвратом при готовке часть рыбы возвращается, поэтому соусов выходит больше.</p></div>${wormPanels()}`;
  $("f-widgets").querySelectorAll("[data-weed]").forEach((b) => b.addEventListener("click", () => { S.fishWeed = b.dataset.weed; save(); renderFish(); }));
  $("f-widgets").querySelectorAll("[data-frr]").forEach((b) => b.addEventListener("click", () => { S.fishRR = b.dataset.frr === "1"; save(); renderFish(); }));
  bindFishPick($("f-widgets"));
  // таблица
  let h = `<thead><tr><th scope="col">Рыба</th><th scope="col">Продать рыбу</th><th scope="col">Если разделать</th><th scope="col">Выгоднее</th></tr></thead><tbody>`, m = "";
  for (const g of fishGroups()) {
    h += `<tr class="group"><td colspan="4">${g.name}</td></tr>`;
    m += `<div class="k tdiv" style="--tc:var(--muted)">${g.name}</div>`;
    for (const r of g.rows) {
      const sell = fishSell(r.id), tot = r.y * cp, v = fishVerdict(sell, tot);
      const name = `<div class="item">${fishIcon(r.id)}<div class="iname"><b>${esc(itemLabel(r.id))}</b><small>разделка: ${r.y} шт.</small></div>${favBtn(r.id)}</div>`;
      h += `<tr><td>${name}</td>${fishCell(sell)}<td>${isFinite(tot) ? `<span class="v">${fmt(tot)}</span><div class="where"><span class="age">${r.y} × ${fmt(cp)}</span></div>` : `<span class="empty">нет цены</span>`}</td><td>${v.html}</td></tr>`;
      m += `<section class="panel card"><div class="card-h">${fishIcon(r.id, 42)}<div class="iname"><b>${esc(itemLabel(r.id))}</b><small>разделка: ${r.y} шт.</small></div>${favBtn(r.id)}</div>`
        + `<div class="m-line"><span class="k">Продать</span>${sell ? `${cityHtml(sell.city)}<span class="age">${srcAge(sell)}</span><b>${fmt(sell.price)}</b>` : `<b class="empty">нет цены</b>`}</div>`
        + `<div class="m-line"><span class="k">Разделать</span><span class="age">${r.y} × ${fmt(cp)}</span><b>${isFinite(tot) ? fmt(tot) : "—"}</b></div>`
        + `<div class="m-line">${v.html}</div></section>`;
    }
  }
  $("f-table").innerHTML = h + "</tbody>";
  $("f-cards").innerHTML = m;
}
let fishFoldBound = false;
async function openFish(force = false) {
  const fold = $("f-fold");
  if (!fishFoldBound) { fishFoldBound = true; fold.open = !!S.fishOpen; fold.addEventListener("toggle", () => { S.fishOpen = fold.open; save(); }); }
  if (force) for (const k in fishPick) delete fishPick[k];
  renderFish();
  await ensure(fishIds(), { history: true, force });
  if (S.view === "fish") renderFish();
}

// ---------- вкладки «Зелья» и «Еда» ----------
// Устроены одинаково: функции ниже принимают вид крафта K (CR.pot или CR.meal) с его рецептами, возвратом и подписями
// Рецепты — из игровых данных: [id, фокус за 1 шт. (не за крафт: сверено с игрой, 5 гигантов T7 = 5 × 1020 до скидок), зелий за крафт, [[ингредиент, кол-во]…]]
const POTS = [["T2_POTION_HEAL",56,5,[["T2_AGARIC",8]]],["T2_POTION_ENERGY",56,5,[["T2_AGARIC",8]]],["T3_POTION_REVIVE",56,5,[["T3_COMFREY",8]]],["T3_POTION_STONESKIN",56,5,[["T3_COMFREY",8]]],["T3_POTION_SLOWFIELD",56,5,[["T3_COMFREY",8]]],["T3_POTION_ACID",56,10,[["T3_ALCHEMY_RARE_DIREBEAR",1],["T3_COMFREY",16]]],["T3_POTION_MOB_RESET",56,10,[["T3_ALCHEMY_RARE_PANTHER",1],["T3_COMFREY",16]]],["T5_POTION_MOB_RESET",294,10,[["T5_ALCHEMY_RARE_PANTHER",1],["T5_TEASEL",48],["T4_BURDOCK",24],["T2_AGARIC",12]]],["T7_POTION_MOB_RESET",1272,10,[["T7_ALCHEMY_RARE_PANTHER",1],["T7_MULLEIN",144],["T6_FOXGLOVE",72],["T3_COMFREY",72],["T2_AGARIC",36],["T7_ALCOHOL",36]]],["T3_POTION_CLEANSE2",56,10,[["T3_ALCHEMY_RARE_ENT",1],["T3_COMFREY",16]]],["T5_POTION_CLEANSE2",298,10,[["T5_ALCHEMY_RARE_ENT",1],["T5_TEASEL",48],["T3_COMFREY",24],["T4_BUTTER",12]]],["T7_POTION_CLEANSE2",1283,10,[["T7_ALCHEMY_RARE_ENT",1],["T7_MULLEIN",144],["T4_BURDOCK",72],["T3_COMFREY",72],["T6_BUTTER",36],["T7_ALCOHOL",36]]],["T5_POTION_ACID",294,10,[["T5_ALCHEMY_RARE_DIREBEAR",1],["T5_TEASEL",48],["T4_BURDOCK",24],["T4_MILK",12]]],["T7_POTION_ACID",1296,10,[["T7_ALCHEMY_RARE_DIREBEAR",1],["T7_MULLEIN",144],["T6_FOXGLOVE",72],["T6_ALCOHOL",72],["T6_MILK",36],["T7_ALCOHOL",36]]],["T4_POTION_BERSERK",56,10,[["T3_ALCHEMY_RARE_WEREWOLF",1],["T4_BURDOCK",16]]],["T6_POTION_BERSERK",298,10,[["T5_ALCHEMY_RARE_WEREWOLF",1],["T6_FOXGLOVE",48],["T2_AGARIC",24],["T6_ALCOHOL",12]]],["T8_POTION_BERSERK",1307,10,[["T7_ALCHEMY_RARE_WEREWOLF",1],["T8_YARROW",144],["T3_COMFREY",72],["T6_ALCOHOL",72],["T7_ALCOHOL",36],["T8_ALCOHOL",36]]],["T8_POTION_CLEANSE",1272,5,[["T8_YARROW",72],["T7_MULLEIN",36],["T5_TEASEL",36],["T8_MILK",18],["T8_ALCOHOL",18]]],["T4_POTION_COOLDOWN",84,5,[["T4_BURDOCK",8],["T3_COMFREY",4]]],["T6_POTION_COOLDOWN",378,5,[["T6_FOXGLOVE",24],["T5_TEASEL",12],["T3_COMFREY",12],["T6_MILK",6]]],["T8_POTION_COOLDOWN",1272,5,[["T8_YARROW",72],["T7_MULLEIN",36],["T5_TEASEL",36],["T8_MILK",18],["T8_ALCOHOL",18]]],["T4_POTION_ENERGY",210,5,[["T4_BURDOCK",24],["T4_MILK",6]]],["T6_POTION_ENERGY",768,5,[["T6_FOXGLOVE",72],["T6_MILK",18],["T6_ALCOHOL",18]]],["T4_POTION_GATHER",61,10,[["T3_ALCHEMY_RARE_ELEMENTAL",1],["T4_BUTTER",16]]],["T6_POTION_GATHER",310,10,[["T5_ALCHEMY_RARE_ELEMENTAL",1],["T6_BUTTER",48],["T6_FOXGLOVE",24],["T5_TEASEL",12]]],["T8_POTION_GATHER",1319,10,[["T7_ALCHEMY_RARE_ELEMENTAL",1],["T8_BUTTER",144],["T8_YARROW",72],["T7_MULLEIN",72],["T6_FOXGLOVE",36],["T8_ALCOHOL",36]]],["T4_POTION_HEAL",210,5,[["T4_BURDOCK",24],["T3_EGG",6]]],["T6_POTION_HEAL",768,5,[["T6_FOXGLOVE",72],["T5_EGG",18],["T6_ALCOHOL",18]]],["T4_POTION_LAVA",56,10,[["T3_ALCHEMY_RARE_IMP",1],["T4_MILK",16]]],["T6_POTION_LAVA",294,10,[["T5_ALCHEMY_RARE_IMP",1],["T6_MILK",48],["T6_FOXGLOVE",24],["T3_EGG",12]]],["T8_POTION_LAVA",1272,10,[["T7_ALCHEMY_RARE_IMP",1],["T8_MILK",144],["T8_YARROW",72],["T7_MULLEIN",72],["T5_EGG",36],["T8_ALCOHOL",36]]],["T4_POTION_LIFEWARD",56,10,[["T4_ALCHEMY_RARE_DRAGONAREA",1],["T4_BURDOCK",16]]],["T6_POTION_LIFEWARD",294,10,[["T6_ALCHEMY_RARE_DRAGONAREA",1],["T6_FOXGLOVE",48],["T5_TEASEL",24],["T2_AGARIC",12]]],["T8_POTION_LIFEWARD",1296,10,[["T8_ALCHEMY_RARE_DRAGONAREA",1],["T8_YARROW",144],["T7_MULLEIN",72],["T5_TEASEL",72],["T2_AGARIC",36],["T8_ALCOHOL",36]]],["T5_POTION_REVIVE",294,5,[["T5_TEASEL",24],["T4_BURDOCK",12],["T5_EGG",6]]],["T7_POTION_REVIVE",1020,5,[["T7_MULLEIN",72],["T6_FOXGLOVE",36],["T5_EGG",18],["T7_ALCOHOL",18]]],["T5_POTION_SLOWFIELD",294,5,[["T5_TEASEL",24],["T4_BURDOCK",12],["T5_EGG",6]]],["T7_POTION_SLOWFIELD",1272,5,[["T7_MULLEIN",72],["T6_FOXGLOVE",36],["T4_BURDOCK",36],["T5_EGG",18],["T7_ALCOHOL",18]]],["T5_POTION_STONESKIN",294,5,[["T5_TEASEL",24],["T4_BURDOCK",12],["T4_MILK",6]]],["T7_POTION_STONESKIN",1272,5,[["T7_MULLEIN",72],["T6_FOXGLOVE",36],["T4_BURDOCK",36],["T6_MILK",18],["T7_ALCOHOL",18]]],["T4_POTION_TORNADO",56,10,[["T3_ALCHEMY_RARE_EAGLE",1],["T4_BURDOCK",16]]],["T6_POTION_TORNADO",294,10,[["T5_ALCHEMY_RARE_EAGLE",1],["T6_FOXGLOVE",48],["T5_TEASEL",24],["T3_EGG",12]]],["T8_POTION_TORNADO",1296,10,[["T7_ALCHEMY_RARE_EAGLE",1],["T8_YARROW",144],["T7_MULLEIN",72],["T7_ALCOHOL",72],["T5_EGG",36],["T8_ALCOHOL",36]]]];
POTS.push(...POTS_ENCH); // .1–.3 — из potions.js
const ESSENCE = "T1_ALCHEMY_COMMON"; // редкие останки: 1/3/9 шт. на экстракт для .1/.2/.3
// возврат при алхимии: Брецилиэн даёт +15% к крафту зелий (бонус производства 0,18 + 0,15), фокус — ещё +0,59
const POT_RRR = { brec: [0.248, 0.479], city: [0.152, 0.435] };
// еда: +15% даёт только Карлеон (craftingmodifiers.json)
const MEAL_RRR = { caer: [0.248, 0.479], city: [0.152, 0.435] };
// редкие алхимические ингредиенты и авалонская энергия при крафте не возвращаются (в рецептах maxreturnamount = 0)
const isRareAlch = (id) => id.includes("_ALCHEMY_RARE_") || MEAL_NORET.includes(id);
const potTier = (id) => +id[1];
const POT_TIERS = [2, 3, 4, 5, 6, 7, 8], MEAL_TIERS = [1, 2, 3, 4, 5, 6, 7, 8], CRAFT_ENCHS = [0, 1, 2, 3];
// ценность 1 зелья — от неё плата станка: каждая трава, молоко, масло и алкоголь — по 40, редкий ингредиент — 0
const potValue = (ing, out) => ing.reduce((a, [i, n]) => a + (i.includes("_ALCHEMY_RARE_") ? 0 : n * 40), 0) / out;
const craftEnch = (id) => +((/@(\d)$/.exec(id) || [0, 0])[1]);
// сортировка таблицы: по марже, прибыли с 1 шт. или объёму продаж в день
const CRAFT_SORT = { focus: (r) => (isFinite(r.perPoint) ? r.perPoint : -1e9), margin: (r) => r.margin, profit: (r) => r.profit, vol: (r) => (isFinite(r.sell.vol) ? r.sell.vol : -1) };
// pick[id] = { ing: { [ингредиент]: город }, sell: город } — свой выбор городов в деталях; open — раскрытые строки.
// Живут, пока открыта страница; свой выбор сбрасывается и при «Обновить» — как в «Переработке»
const CR = {
  pot: { k: "pot", recs: POTS, tiers: POT_TIERS, enchs: CRAFT_ENCHS, rrr: POT_RRR, where: [["brec", "Брецилиэн +15%"], ["city", "другой город"]], whereLbl: "Где варишь", tag: "_POTION_",
    pick: new Map(), open: new Set(), fold: { open: false },
    w: { one: "Зелье", hide: "зелья", gen: "зелья", none: "ни одно зелье не выходит", other: "Других зелий", plus: "Нет зелий", favNo: "зелий", favSel: "избранных зелий", add: "их" } },
  meal: { k: "meal", recs: MEALS, tiers: MEAL_TIERS, enchs: CRAFT_ENCHS, rrr: MEAL_RRR, where: [["caer", "Карлеон +15%"], ["city", "другой город"]], whereLbl: "Где готовишь", tag: "_MEAL_",
    pick: new Map(), open: new Set(), fold: { open: false },
    w: { one: "Блюдо", hide: "блюда", gen: "блюда", none: "ни одно блюдо не выходит", other: "Других блюд", plus: "Нет блюд", favNo: "блюд", favSel: "избранных блюд", add: "их" } },
};
const crOf = (id) => (id.includes("_MEAL_") ? CR.meal : CR.pot);
const crS = (K, f) => S[K.k + f];
const crRrr = (K) => K.rrr[crS(K, "Where")] || Object.values(K.rrr)[0];
// цены грузим только для выбранных зачарований — остальные рецепты не нужны, пока их не включили
const craftIds = (K) => [...new Set(K.recs.filter((r) => crS(K, "Enchs").includes(craftEnch(r[0]))).flatMap(([id, , , ing]) => [id, ...ing.map((x) => x[0])]))];
const craftName = (id) => `T${potTier(id)}${craftEnch(id) ? "." + craftEnch(id) : ""}`;
function potIngQuote(id, city, best) {
  if (!city) return best;
  return quoteBuy(id, city, howOf(best)) || best;
}
// only — посчитать не все рецепты, а только эти id (для «Избранного»)
function craftRows(K, usePick = true, only = null) {
  const c = calcSettings(), [r0, rf] = crRrr(K), r = crS(K, "Focus") ? rf : r0;
  // один ингредиент стоит в десятках рецептов — цену подбираем один раз за расчёт
  const memo = new Map(), buy = (i) => { if (!memo.has(i)) memo.set(i, pickBuy(i)); return memo.get(i); };
  const foodFee = num(crS(K, "Fee")) || 0; // только поле этой вкладки, не станок переработки
  return (only ? K.recs.filter((x) => only.has(x[0])) : K.recs).map(([id, F, out, ing, val]) => {
    const pk = usePick ? K.pick.get(id) : null, st = foodFee / 100 * NUTRITION * (val ?? potValue(ing, out)); // плата станции за 1 шт.
    const parts = ing.map(([i, n]) => ({ id: i, n, o: potIngQuote(i, pk && pk.ing && pk.ing[i], buy(i)) }));
    const sell = (pk && pk.sell && sellIn(id, pk.sell)) || pickSell(id);
    if (parts.some((x) => !x.o) || !sell) return { id, ing: parts, sell, ok: false, custom: !!pk };
    const keep = (x, rr) => (isRareAlch(x.id) ? 1 : 1 - rr);
    const cost = parts.reduce((a, x) => a + x.n * x.o.paid * keep(x, r), 0) / out + st;
    const net = sell.price * (1 - c.buf) * (1 - c.fee), profit = net - cost;
    // сколько серебра даёт 1 очко фокуса: экономия ингредиентов от фокуса / фокус на 1 шт.
    const gain = parts.reduce((a, x) => a + (isRareAlch(x.id) ? 0 : x.n * x.o.paid * (rf - r0)), 0) / out;
    const costF = parts.reduce((a, x) => a + x.n * x.o.paid * keep(x, rf), 0) / out + st;
    // без фокуса крафт в минусе — экономия сначала гасит убыток, поэтому считаем не больше самой прибыли
    const inputs = parts.reduce((a, x) => a + x.n * x.o.paid, 0);
    const mul = specMul(K.k, specNode(id)), fo = F * mul; // фокус на 1 шт. с твоими специализациями
    return { id, ing: parts, sell, ok: true, cost, net, profit, mul, fo, margin: profit / cost, perPoint: F ? Math.min(gain, net - costF) / fo : NaN, out, F, r, rf, inputs, st, profitF: net - costF, custom: !!pk };
  });
}
// обычная цена ингредиента: сделки за неделю во всех отмеченных городах (купить можно где угодно).
// В истории AODP — средние цены всех сделок за день, и с лотов, и в ордера, так что это ориентир, а не точная граница
function weekRef(id) { return statsOf(activeCities().flatMap((c) => histPts(id, c, 8)).sort((a, b) => a.t - b.t)); }
// дёшево — не дороже нижней пятой сделок (P20), дорого — дороже верхней пятой (P80)
function priceLevel(p, ref) {
  if (!ref) return "";
  if (p <= ref.p20) return "cheap";
  if (p > ref.p80) return "dear";
  return "";
}
// сколько выйдет на суточный фокус и сколько из этого купят
function focusDay(r) {
  const n = FOCUS_DAY / r.fo; if (!isFinite(n) || !(r.profitF > 0)) return "";
  const share = isFinite(r.sell.vol) && r.sell.vol > 0 ? n / r.sell.vol : NaN;
  return `<p class="dn">10 000 фокуса (сутки с премиумом) — это ~${nf0.format(n)} шт. и ${fmtBig(n * r.profitF)} прибыли${share > 0.3 ? `. <span class="warn-t">Это ${fmtPct(Math.round(share * 100) / 100)} дневных продаж в ${esc(r.sell.city)} — в одном городе столько за день вряд ли раскупят</span>` : ""}</p>`;
}
const potRows = (usePick) => craftRows(CR.pot, usePick);
function craftDet(K, r) {
  const c = calcSettings(), kv = (k, v, cls = "") => `<div class="dl"><span>${k}</span><b class="${cls}">${v}</b></div>`;
  if (!r.ok) return `<div class="det-grid"><div class="det-b"><h4>Не хватает цен</h4><p class="dn">Нет свежих цен: ${esc([...r.ing.filter((x) => !x.o).map((x) => itemLabel(x.id)), r.sell ? "" : `продажа ${K.w.gen}`].filter(Boolean).join(", "))}. Попробуй обновить цены или проверь города в «Условиях».</p></div></div>`;
  let h = `<div class="det-grid pdet">`;
  if (r.custom) {
    const b = craftRows(K, false, new Set([r.id]))[0];
    h += `<div class="pickbar"><span><b>Свой выбор городов.</b> ${b && b.ok ? `${pickWord()}: маржа ${nf0.format(b.margin * 100)}%, ${fmtBig(b.profit * STACK)} за стак.` : ""}${r.ok && b && b.ok ? ` Разница <b class="${r.profit - b.profit >= 0 ? "pos" : "neg"}">${fmtBig((r.profit - b.profit) * STACK)}</b> за стак.` : ""}</span>`
      + `<button type="button" class="btn ghost" data-ppreset="${esc(r.id)}" title="Убрать свой выбор и считать по ${pickWord().toLowerCase()}">↺ Сбросить выбор</button></div>`;
  }
  const hint = (t) => `<span class="phint" tabindex="0" title="${esc(t)}">?</span>`;
  // ингредиенты: строки — ингредиенты, столбцы — города «покупаю»; самый дешёвый город подсвечен
  const cities = buyCities();
  const head = `<tr><th scope="col"></th>${cities.map((cc) => `<th scope="col">${cityBadge(cc)}</th>`).join("")}<th scope="col">за крафт</th></tr>`;
  // цвет цены — как на «Ценах»: какая выйдет маржа, если купить этот ингредиент по этой цене,
  // а остальные — там, где дешевле всего. Зелёный — не ниже своей маржи из «Условий», жёлтый — в плюсе, красный — в минусе
  const tgt = c.m, keep = (x) => (isRareAlch(x.id) ? 1 : 1 - r.r), all = r.ing.reduce((a, x) => a + x.n * x.o.paid * keep(x), 0) + r.st * r.out;
  const income = r.net * r.out; // выручка с одного крафта после налога и уценки
  const body = r.ing.map((x) => {
    const how = howOf(x.o), topCity = topBuyCity(x.id, cities, how), ref = weekRef(x.id), others = all - x.n * x.o.paid * keep(x), k = x.n * keep(x);
    const limPaid = (m) => (income / (1 + m) - others) / k, fee = x.o.fee || 1;
    const marginAt = (paid) => income / (others + k * paid) - 1;
    const lim = limPaid(tgt), be = limPaid(0);
    const cells = cities.map((cc) => {
      const q = quoteBuy(x.id, cc, how);
      if (!q) return `<td class="na pp" tabindex="0" data-pp="ing" data-pot="${esc(r.id)}" data-i="${esc(x.id)}" data-c="${esc(cc)}" data-side="${how === "order" ? "buy" : "sell"}" data-v="" data-nopick="1" title="${esc(`${cc}: нет цены. Двойной клик — вписать свою`)}"><span class="pp-v">—</span></td>`;
      const best = cc === x.o.city, top = cc === topCity, mg = marginAt(q.price * q.fee);
      const g = q.odd ? "" : mg >= tgt ? "g-ok" : mg >= 0 ? "g-mid" : "g-bad";
      const tip = `${cc}: ${q.src === "order" ? "свой ордер" : "лот"} ${fmt(q.price)}${q.age !== undefined ? `, ${fmtAge(q.age)} назад` : ""}${isFinite(q.vol) ? `, ~${nf0.format(q.vol)} в день` : ""}${q.odd ? ". Не похоже на реальную цену" : `. Маржа ${K.w.gen} по этой цене: ${mg < 0 ? "−" : ""}${nf0.format(Math.abs(mg * 100))}%`}${ref ? `. Обычно за неделю: ${fmt(ref.p20)}–${fmt(ref.p80)}` : ""}`;
      return `<td class="pp${best ? " use" : ""}${top ? " top" : ""}${q.odd ? " odd" : ""}" tabindex="0" data-pp="ing" data-pot="${esc(r.id)}" data-i="${esc(x.id)}" data-c="${esc(cc)}" data-side="${q.src === "order" ? "buy" : "sell"}" data-v="${Math.round(q.price)}" data-man="${q.manual ? 1 : ""}" title="${esc(tip + PP_TIP)}"><span class="qc pp-v"><span class="qp ${g}">${fmt(q.price)}${q.manual ? MSTAR : ""}</span><small class="qa${q.age > 24 ? " old" : ""}">${q.age !== undefined ? fmtAge(q.age) : ""}</small></span></td>`;
    }).join("");
    const limTxt = lim > 0 ? `бери до <b>${fmt(lim / fee)}</b>` : be > 0 ? `до ${nf0.format(tgt * 100)}% не дотянуть` : "в плюс не выйти";
    const limTip = `Если остальные ингредиенты брать там, где дешевле всего: маржа ${nf0.format(tgt * 100)}% — до ${lim > 0 ? fmt(lim / fee) : "—"}, безубыток — до ${be > 0 ? fmt(be / fee) : "—"}${fee > 1 ? " (цена своего ордера, без сбора)" : ""}`;
    return `<tr><th scope="row"><span class="ingn">${fishIcon(x.id, 26)}<span><b>${esc(itemLabel(x.id))}</b><small>×${x.n}${isRareAlch(x.id) ? " · без возврата" : ""}${x.id === ESSENCE ? ` · на ${nf0.format(x.n / 3 ** (craftEnch(r.id) - 1))} экстрактов` : ""}</small><small class="plim" title="${esc(limTip)}">${limTxt}</small></span>${favBtn(x.id, true)}</span></th>${cells}<td class="sum">${fmt(x.n * x.o.paid)}</td></tr>`;
  }).join("");
  const how0 = r.ing.some((x) => x.o.src === "order") ? `свой ордер (лучший ордер +1), если ордеров нет — лот. «За крафт» — сколько уйдёт на ингредиент за один крафт: цена × количество, для ордера ещё +${fmtPct(orderFee() - 1)} сбора за выставление${relists() ? " с учётом перевыставлений" : ""}` : "самый дешёвый лот. «За крафт» — цена × количество на один крафт";
  const legend = `Цена — ${how0.replace(/<[^>]+>/g, "")}. Зелёная рамка — самая выгодная цена, фиолетовая заливка — город, по которому считаем (сначала — по переключателю «Цены»: город из середины или самый выгодный). Клик по цене — считать этот ингредиент в этом городе, двойной клик — вписать свою цену (★), Enter — сохранить, Esc — отменить, пустое поле — вернуть цену с сервера. Цвет цены — какая выйдет маржа, если купить этот ингредиент по этой цене, а остальные — где дешевле всего: зелёный — твоя маржа ${nf0.format(tgt * 100)}% и выше, жёлтый — в плюсе, но меньше, красный — в минусе. «Бери до» — по какую цену ингредиент ещё даёт твою маржу; при наведении — цена безубытка. Рядом с ценой — её возраст, старше суток — жёлтым. При наведении — маржа по этой цене, обычный диапазон за неделю и объём продаж.`;
  h += `<div class="det-b ing"><h4>Ингредиенты на 1 крафт → ${r.out} шт. ${hint(legend)}</h4>
    <div class="imx-wrap"><table class="imx"><thead>${head}</thead><tbody>${body}</tbody>
      <tfoot><tr><th scope="row">Всего за крафт</th><td colspan="${cities.length}"></td><td class="sum">${fmt(r.inputs)}</td></tr></tfoot></table></div>${MARK_LEGEND}</div><div class="pstack">`;
  // продажа по городам
  const sells = sellCities().map((cc) => ({ c: cc, o: sellIn(r.id, cc) })).filter((x) => x.o).sort((a, b) => b.o.price - a.o.price);
  const net = (p) => p * (1 - c.buf) * (1 - c.fee) - r.cost, liq = liquidity(r.sell.vol);
  const totVol = sells.reduce((a, x) => a + (isFinite(x.o.vol) ? x.o.vol : 0), 0);
  h += `<div class="det-b"><h4>Продажа ${hint(`Город · продаётся в день · возраст цены · цена · прибыль с 1 шт. Всего по городам ~${nf0.format(totVol)} в день. Цена за вычетом уценки ${fmtPct(c.buf)} и налога ${fmtPct(c.fee)}.`)}</h4>${sells.map(({ c: cc, o }) => `<div class="dl ws pp${cc === r.sell.city ? " on" : ""}${cc === topSellCity(sells) ? " top" : ""}" tabindex="0" data-pp="sell" data-pot="${esc(r.id)}" data-i="${esc(r.id)}" data-c="${esc(cc)}" data-side="sell" data-v="${Math.round(o.price)}" data-man="${o.manual ? 1 : ""}" title="${esc(`Считать продажу в ${cc}${PP_TIP}`)}">${cityBadge(cc)}<span class="ws-v">${isFinite(o.vol) ? `~${nf0.format(o.vol)} в день` : o.noHist ? "нет сделок — цена ограничена" : ""}${srcAge(o) ? ` · <span class="ws-age${o.age !== undefined && isFreshH(o.age) ? " fresh" : ""}${o.age > 24 ? " old" : ""}" title="${o.age !== undefined ? `цена видена ${esc(fmtAge(o.age))} назад` : "источник цены"}">${esc(srcAge(o))}</span>` : ""}</span><b class="pp-v">${fmt(o.price)}${o.manual ? MSTAR : ""}</b><b class="${net(o.price) >= 0 ? "pos" : "neg"}">${fmtSigned(net(o.price))}</b></div>`).join("")}
    <p class="dn">${liqDot(r.sell.vol)} В ${esc(r.sell.city)} ${esc(liq.txt)}</p></div>`;
  // деньги
  const cls = r.profit >= 0 ? "pos" : "neg", rare = r.ing.some((x) => isRareAlch(x.id));
  h += `<div class="det-b"><h4>Деньги</h4>`
    + kv("Себестоимость 1 шт.", fmt(r.cost))
    + `<p class="dn">(ингредиенты ${fmt(r.inputs)} за крафт${r.ing.some((x) => x.o.fee > 1) ? ", с комиссией ордера" : ""}) × (1 − возврат ${fmtPct(r.r)})${rare ? (K.k === "meal" ? ", авалонская энергия без возврата" : ", редкий ингредиент без возврата") : ""}${r.out > 1 ? ` / ${r.out} шт.` : ""}${r.st ? ` + станок ${fmt(r.st)}` : ""}</p>`
    + kv("Вложить на стак", fmtBig(r.cost * STACK, false))
    + (isFinite(r.perPoint) ? kv("Серебро за очко фокуса", fmt(r.perPoint)) : "")
    + (crS(K, "Focus") ? "" : kv(`С фокусом (возврат ${fmtPct(r.rf)})`, fmtBig(r.profitF * STACK) + " за стак", r.profitF >= 0 ? "pos" : "neg"))
    + (r.F ? kv(`Фокуса на крафт (${r.out} шт.)`, r.mul > 0.995 ? fmt(r.F * r.out) : `<span class="k">${fmt(r.F * r.out)} →</span> ${fmt(r.F * r.out * r.mul)}`)
      + `<p class="dn">${r.mul > 0.995 ? "Без специализации — впиши свои уровни в «Мои специализации» над таблицей" : `${specName(K.k, specNode(r.id)) || K.w.one}: ${mulTxt(r.mul)} за специализации`}. На стак ~${nf0.format(r.fo * STACK)}</p>` + focusDay(r) : "")
    + `</div>`;
  return h + `</div></div>`;
}
const PP_TIP = ". Клик — считать по этой цене, двойной клик — вписать свою";
// клик по цене в деталях — считать этим городом; двойной — вписать свою цену прямо в ячейку.
// Одиночный клик ждём чуть-чуть: если следом пришёл второй, это двойной и город не выбираем
function potChoose(K, el) {
  if (el.dataset.nopick) return;
  const id = el.dataset.pot, p = { ing: {}, ...(K.pick.get(id) || {}) };
  p.ing = { ...p.ing };
  if (el.dataset.pp === "sell") p.sell = el.dataset.c; else p.ing[el.dataset.i] = el.dataset.c;
  K.pick.set(id, p); renderCraft(K);
}
function setManualPrice(id, city, side, v) {
  const key = `${S.settings.server}|${id}`, sd = side === "sell" ? "s" : "b", man = { ...(S.manual[key] || {}) };
  if (v > 0) man[city] = { ...(man[city] || {}), [sd]: [v, Date.now()] };
  else if (man[city]) { const x = { ...man[city] }; delete x[sd]; if (x.s || x.b) man[city] = x; else delete man[city]; }
  if (Object.keys(man).length) S.manual[key] = man; else delete S.manual[key];
  save();
}
function potEdit(el, after) {
  const tgt = el.querySelector(".pp-v"); if (!tgt || tgt.querySelector("input")) return;
  const orig = tgt.innerHTML, v0 = el.dataset.v ? +el.dataset.v : 0, wasMan = el.dataset.man === "1";
  tgt.innerHTML = `<input class="in pin" type="text" inputmode="numeric" autocomplete="off" value="${v0 ? fmt(v0) : ""}" aria-label="Своя цена: ${esc(itemLabel(el.dataset.i))}, ${esc(el.dataset.c)}">`;
  const inp = tgt.querySelector("input"); inp.focus(); inp.select();
  let done = false;
  const finish = (ok) => {
    if (done) return; done = true;
    const raw = inp.value.replace(/[^\d]/g, ""), v = raw ? +raw : 0;
    if (!ok || v === v0 || (!v && !wasMan)) { tgt.innerHTML = orig; return; }
    // в ячейке ордера показываем «лучший ордер +1» — храним так, чтобы в ячейке стояло ровно введённое
    const side = el.dataset.side, store = v && side === "buy" ? Math.max(1, v - 1) : v;
    setManualPrice(el.dataset.i, el.dataset.c, side, store);
    after(); renderTicker();
    toast(v ? "Цена сохранена ★" : "Вернули цену с сервера");
  };
  ["click", "dblclick", "mousedown"].forEach((t) => inp.addEventListener(t, (e) => e.stopPropagation()));
  inp.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.key === "Enter") { e.preventDefault(); finish(true); } else if (e.key === "Escape") { e.preventDefault(); finish(false); }
  });
  inp.addEventListener("blur", () => finish(true));
}
function bindCraftDet(K, root) {
  bindDet(root);
  root.querySelectorAll("[data-ppreset]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); K.pick.delete(b.dataset.ppreset); renderCraft(K); }));
  root.querySelectorAll("[data-pp]").forEach((el) => {
    let t = null;
    el.addEventListener("click", (e) => {
      e.stopPropagation(); if (e.target.closest("input")) return;
      clearTimeout(t); if (e.detail > 1) return;
      t = setTimeout(() => potChoose(K, el), 280);
    });
    el.addEventListener("dblclick", (e) => { e.stopPropagation(); clearTimeout(t); potEdit(el, () => renderCraft(K)); });
    el.addEventListener("keydown", (e) => {
      if (e.target !== el) return;
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); potChoose(K, el); }
      else if (e.key === "F2") { e.preventDefault(); e.stopPropagation(); potEdit(el, () => renderCraft(K)); }
    });
  });
}
// график цены сделок за 14 дней в городе продажи
function potSpark(r) {
  const ser = r.sell ? series7(r.id, r.sell.city, 15) : null;
  return ser ? `<div class="psp">${spark(ser.vals, 110, 30)}<small class="${ser.delta >= 0 ? "pos" : "neg"}">${fmtPct(ser.delta, true)}</small></div>` : `<span class="empty">мало сделок</span>`;
}
// виджеты над таблицей: лучшее по марже (из тех, что продаются хотя бы 50 шт. в день) и следующие 4
function renderCraftWidgets(K, all) {
  const box = $(`${K.k}-widgets`); if (!box) return;
  const sold = all.filter((r) => r.ok && isFinite(r.sell.vol) && r.sell.vol >= MIN_VOL), liquid = sold.filter((r) => r.profit > 0);
  const plus = [...liquid].sort((a, b) => b.margin - a.margin);
  const title = `<div class="w-head"><span class="k">Лучшее прямо сейчас</span><span class="k">по марже, из тех, что продаются от ${MIN_VOL} шт. в день</span></div>`;
  if (!plus.length) {
    const loading = pending > 0 && !all.some((r) => r.ok);
    box.innerHTML = `<div class="panel widget best span2">${title}<p class="w-empty">${loading ? "Загружаю цены…" : `При этих условиях ${K.w.none} в плюс. Попробуй другие тиры или фокус.`}</p></div>`;
    return;
  }
  const b = plus[0];
  const line = (lbl, o, val) => `<div class="b-line"><span class="b-lbl">${lbl}</span><span class="b-where">${o ? cityHtml(o.city) + `<span class="age">${srcAge(o)}</span>` : ""}</span><b class="b-val">${val}</b></div>`;
  const tile = (k, v, sub, cls = "") => `<div class="ptile"><span class="k">${k}</span><b class="${cls}">${v}</b><small>${sub}</small></div>`;
  let h = `<div class="panel widget best span2 pbest" style="--tc:var(--t${potTier(b.id)})">${title}
    <div class="b-head">${fishIcon(b.id, 64)}<div class="b-txt"><div class="b-title">${esc(itemLabel(b.id))}</div><div class="b-recipe">${craftName(b.id)} · ${b.out} шт. за крафт</div></div><div class="b-pct">${nf0.format(b.margin * 100)}%</div></div>
    <div class="ptiles">${tile("Себестоимость", fmt(b.cost), "за 1 шт.")}${tile("Продажа", fmt(b.sell.price), cityHtml(b.sell.city))}${tile("Прибыль за стак", fmtBig(b.profit * STACK), `${fmtSigned(b.profit)} за шт.`, "pos")}${tile("Продаётся", nf0.format(b.sell.vol), `${liqDot(b.sell.vol)}в день`)}</div>
    <button type="button" class="pfold${K.fold.open ? " on" : ""}" aria-expanded="${K.fold.open}">${CHEV}<span>Где брать ингредиенты</span><span class="k">${b.ing.length} шт. · ${fmt(b.inputs)} за крафт</span></button>
    ${K.fold.open ? `<div class="b-list inset">${b.ing.map((x) => line(`${x.o.src === "order" ? "Ордер на" : "Купи"} ${esc(lc1(itemLabel(x.id)))} ×${x.n}`, x.o, fmt(x.o.price))).join("")}</div>` : ""}</div>`;
  // справа — следующие 5: по марже (без лучшего), за стак или на фокус
  const tops = {
    margin: { rows: plus.slice(1), col: "Маржа", v: (r) => `<b style="color:${levelColor(r.margin, r.profit, calcSettings().m)}">${nf0.format(r.margin * 100)}%</b>` },
    stack: { rows: [...liquid].sort((x, y) => y.profit - x.profit), col: "За стак", v: (r) => `<b class="pos">${fmtBig(r.profit * STACK)}</b>` },
    focus: { rows: sold.filter((r) => isFinite(r.perPoint) && r.profitF > 0).sort((x, y) => y.perPoint - x.perPoint), col: "За очко", v: (r) => `<b>${fmt(r.perPoint)}</b>` },
  };
  const tp = tops[crS(K, "Top")] ? crS(K, "Top") : "margin", cur = tops[tp], rows = cur.rows.slice(0, 4);
  h += `<div class="panel widget span2 tops ptops"><div class="w-head"><div class="seg" role="group" aria-label="Список">${[["margin", "По марже"], ["stack", "За стак"], ["focus", "На фокус"]].map(([v, l]) => `<button type="button" data-ptop="${v}" aria-pressed="${v === tp}">${l}</button>`).join("")}</div>`
    + `<span class="k">${tp === "margin" ? "следом за лучшим" : tp === "focus" ? "серебра на 1 очко фокуса" : "прибыль за стак 999"}</span></div>`
    + (rows.length ? `<table class="pmini"><thead><tr><th scope="col">${K.w.one}</th><th scope="col">Продажа</th><th scope="col">За 1 шт.</th><th scope="col">${cur.col}</th><th scope="col">В день</th></tr></thead><tbody>`
      + rows.map((r) => `<tr data-key="${r.id}" tabindex="0"><th scope="row"><span class="pm-nm">${fishIcon(r.id, 30)}<span>${esc(itemLabel(r.id))}</span></span></th><td><b>${fmt(r.sell.price)}</b><small>${cityHtml(r.sell.city)}</small></td><td><b class="pos">${fmtSigned(r.profit)}</b></td><td>${cur.v(r)}</td><td>${liqDot(r.sell.vol)}${nf0.format(r.sell.vol)}</td></tr>`).join("")
      + `</tbody></table>` : `<p class="w-empty">${tp === "margin" ? `${K.w.other} в плюсе нет.` : "Пока нечего показать."}</p>`)
    + `</div>`;
  box.innerHTML = h;
  box.querySelector(".pfold").addEventListener("click", () => { K.fold.open = !K.fold.open; renderCraftWidgets(K, all); });
  box.querySelectorAll("[data-ptop]").forEach((el) => el.addEventListener("click", () => { S[K.k + "Top"] = el.dataset.ptop; save(); renderCraftWidgets(K, all); }));
  box.querySelectorAll(".pmini tr[data-key]").forEach((el) => {
    el.addEventListener("click", () => openCraftRow(K, el.dataset.key));
    el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openCraftRow(K, el.dataset.key); } });
  });
}
// строка может быть скрыта фильтром — включаем её тир и зачарование
function craftShow(K, id) {
  K.open.add(id);
  if (!crS(K, "Tiers").includes(potTier(id))) S[K.k + "Tiers"] = toggleIn(crS(K, "Tiers"), potTier(id), K.tiers);
  if (K.enchs && !crS(K, "Enchs").includes(craftEnch(id))) S[K.k + "Enchs"] = toggleIn(crS(K, "Enchs"), craftEnch(id), K.enchs);
}
function openCraftRow(K, id) {
  craftShow(K, id);
  renderCraft(K);
  const el = document.querySelector(`${isMobile() ? `#${K.k}-cards .card` : `#${K.k}-table tr.rrow`}[data-key="${id}"]`);
  if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
}
const renderPot = () => renderCraft(CR.pot), renderMeal = () => renderCraft(CR.meal);
function renderCraft(K) {
  const k0 = K.k, foc = crS(K, "Focus"), sort = !foc && crS(K, "Sort") === "focus" ? "margin" : crS(K, "Sort"), NCOL = foc ? 9 : 8, key = CRAFT_SORT[sort], dir = crS(K, "Dir"), tiers = crS(K, "Tiers"), enchs = K.enchs && crS(K, "Enchs");
  const favOnly = crS(K, "Fav") && viewOn("fav"), minVol = num(crS(K, "Vol")) || 0;
  const match = (r) => tiers.includes(potTier(r.id)) && (!enchs || enchs.includes(craftEnch(r.id))) && (!favOnly || S.fav.includes(r.id));
  // «Продажи от»: прячем то, что почти никто не покупает. Раскрытую строку не прячем
  const sells = (r) => !minVol || K.open.has(r.id) || (r.sell && isFinite(r.sell.vol) && r.sell.vol >= minVol);
  const matched = craftRows(K).filter(match), all = matched.filter(sells), few = matched.length - all.length;
  const rows = all.sort((a, b) => (a.ok !== b.ok ? (a.ok ? -1 : 1) : !a.ok ? 0 : dir * (key(a) - key(b)) || b.margin - a.margin));
  const shown = crS(K, "Plus") ? rows.filter((r) => r.ok && r.profit > 0) : rows, c0 = calcSettings();
  renderCraftWidgets(K, K.pick.size ? craftRows(K, false).filter((r) => match(r) && sells(r)) : all);
  specPanel(`${k0}-spec`, [k0], () => renderCraft(K));
  const seg = (f, items) => `<span class="seg">${items.map(([v, l]) => `<button type="button" data-pk="${f}" data-v="${v}" aria-pressed="${String(crS(K, f)) === String(v)}">${l}</button>`).join("")}</span>`;
  const [r0, rf] = crRrr(K), ctrl = $(`${k0}-ctrl`), allT = tiers.length === K.tiers.length, allE = K.enchs && enchs.length === K.enchs.length;
  const sw = (f, l) => `<label class="switch"><input type="checkbox" data-psw="${f}"${crS(K, f) ? " checked" : ""}><span class="sw" aria-hidden="true"></span><span>${l}</span></label>`;
  const numF = (f, l, tip, unit) => `<label class="cr-num" title="${esc(tip)}"><span class="fsum">${l}</span><input class="in" data-pnum="${f}" type="number" min="0" step="1" inputmode="numeric" placeholder="0" value="${esc(crS(K, f) ?? "")}"><span class="k">${unit}</span></label>`;
  ctrl.innerHTML = `<span class="fsum">Тир</span><span class="chips tier-chips" data-ptiers></span>`
    + (K.enchs ? `<span class="fsum">Зачарование</span><span class="chips" data-penchs></span>` : "")
    + `<span class="cr-num"><span class="fsum">${K.whereLbl}</span>${seg("Where", K.where)}</span>`
    + `<span class="cr-num"><span class="fsum">Фокус</span>${seg("Focus", [["false", "без фокуса"], ["true", "с фокусом"]])}</span>`
    + numF("Fee", "Станок", "Плата, которая написана на станке: серебро за 100 еды. Уже входит в себестоимость", "за 100 еды") + numF("Vol", "Продажи от", `Прятать ${K.w.hide}, которых в городе продажи покупают меньше этого числа в день, и те, по которым нет данных о продажах. 0 — показывать все`, "в день")
    + sw("Plus", "Только в плюсе") + (viewOn("fav") ? sw("Fav", "Только избранное") : "")
    + pickSeg()
    + `<span class="k">возврат ${fmtPct(crS(K, "Focus") ? rf : r0)}</span>`
    + (few ? `<span class="k">скрыто по продажам: ${few}</span>` : "")
    + `<span class="mob pot-sortm"><span class="fsum">Сортировка</span>${seg("Sort", [["margin", "маржа"], ["profit", "за 1 шт."], ["vol", "продажи"], ...(foc ? [["focus", "за очко"]] : [])])}</span>`;
  const pickChips = (box, f, list, items, isAll, cls) => chips(box, [["all", "Все"], ...items], (v) => (v === "all" ? isAll : crS(K, f).includes(v) && !isAll),
    (v) => { S[k0 + f] = v === "all" ? [...list] : isAll ? [v] : toggleIn(crS(K, f), v, list); save(); if (f === "Enchs") openCraft(K); else renderCraft(K); }, cls);
  pickChips(ctrl.querySelector("[data-ptiers]"), "Tiers", K.tiers, tierItems(K.tiers), allT, (v) => (v === "all" ? "" : tierCls(v)));
  if (K.enchs) pickChips(ctrl.querySelector("[data-penchs]"), "Enchs", K.enchs, K.enchs.map((e) => [e, `.${e}`]), allE);
  ctrl.querySelectorAll("[data-pk]").forEach((b) => b.addEventListener("click", () => { const f = b.dataset.pk; S[k0 + f] = f === "Focus" ? b.dataset.v === "true" : b.dataset.v; if (f === "Sort") S[k0 + "Dir"] = -1; save(); renderCraft(K); }));
  ctrl.querySelectorAll("[data-psw]").forEach((el) => el.addEventListener("change", () => { S[k0 + el.dataset.psw] = el.checked; save(); renderCraft(K); }));
  ctrl.querySelectorAll("[data-pnum]").forEach((el) => {
    el.addEventListener("change", () => { const v = el.value.trim(); S[k0 + el.dataset.pnum] = v === "" ? "" : String(Math.max(0, num(v) || 0)); save(); renderCraft(K); });
    el.addEventListener("keydown", (e) => { if (e.key === "Enter") el.blur(); });
  });
  bindPickSeg(ctrl);
  const ingTip = (r) => r.ing.map((x) => `${itemLabel(x.id)} ×${x.n}: ${x.o ? `${fmt(x.o.price)} в ${x.o.city}${x.o.src === "order" ? " (свой ордер)" : ""}` : "нет цены"}`).join("\n") + (r.ok ? `\nНа выходе ${r.out} шт. за крафт` : "");
  const sh = (k, label, tip) => { const on = sort === k; return `<th scope="col" aria-sort="${on ? (dir < 0 ? "descending" : "ascending") : "none"}"><button type="button" class="sorth${on ? " on" : ""}" data-sort="${k}" title="${tip}">${label}<span class="arr" aria-hidden="true">${on ? (dir < 0 ? "↓" : "↑") : "↕"}</span></button></th>`; };
  let h = `<thead><tr><th scope="col">${K.w.one}</th><th scope="col">Продажа</th><th scope="col">Город</th>${sh("vol", "В день", "Сортировать по объёму продаж в день")}${sh("profit", "За 1 шт.", "Сортировать по прибыли с 1 шт.")}${sh("margin", "Маржа", "Сортировать по марже")}${foc ? sh("focus", "За очко", "Серебра на 1 очко фокуса с твоими специализациями") : ""}<th scope="col" class="c-stack">За стак</th><th scope="col" class="c-spark" title="Средняя цена сделок по дням в городе продажи">14 дней</th></tr></thead><tbody>`, m = "";
  if (!shown.length) {
    const msg = pending > 0 ? "Загружаю цены…" : favOnly && !S.fav.some((x) => x.includes(K.tag)) ? `В избранном пока нет ${K.w.favNo} — добавь ${K.w.add} звёздочкой или выключи «Только избранное».` : favOnly ? `Среди ${K.w.favSel} под эти фильтры ничего не попало.`
      : few && !all.length ? `Под фильтр «Продажи от ${nf0.format(minVol)}» ничего не попало — уменьши число.` : `${K.w.plus} в плюсе при этих условиях.`;
    h += `<tr><td class="msg" colspan="${NCOL}">${msg}</td></tr>`; m = `<div class="panel card"><span class="k">${msg}</span></div>`;
  }
  for (const r of shown) {
    const name = `<div class="item">${fishIcon(r.id, 36)}<div class="iname"><b>${esc(itemLabel(r.id))}${r.custom ? ` <span class="tag ord" title="Города или цены выбраны вручную в деталях">свой выбор</span>` : ""}</b></div>${favBtn(r.id)}</div>`;
    const cls = r.ok && r.profit >= 0 ? "pos" : "neg";
    const open = K.open.has(r.id);
    h += `<tr tabindex="0" class="rrow${open ? " open" : ""}" data-key="${r.id}" aria-expanded="${open}"><td title="${esc(ingTip(r))}">${name.replace('<div class="item">', `<div class="item">${CHEV}`)}</td>`
      + (r.ok ? `<td><b>${fmt(r.sell.price)}${r.sell.manual ? MSTAR : ""}</b></td><td><span class="pcity">${cityHtml(r.sell.city)}<span class="age">${srcAge(r.sell)}</span></span></td><td>${isFinite(r.sell.vol) ? `${liqDot(r.sell.vol)}${nf0.format(r.sell.vol)}` : `<span class="empty">—</span>`}</td><td><b class="${cls}">${fmtSigned(r.profit)}</b></td><td><b style="color:${levelColor(r.margin, r.profit, c0.m)}">${nf0.format(r.margin * 100)}%</b></td>${foc ? `<td><b>${fmt(r.perPoint)}</b></td>` : ""}<td class="c-stack"><b class="${cls}">${fmtBig(r.profit * STACK)}</b></td><td class="c-spark">${potSpark(r)}</td>`
        : `<td colspan="${NCOL - 1}"><span class="empty">нет цен: ${esc([...r.ing.filter((x) => !x.o).map((x) => itemLabel(x.id)), r.sell ? "" : "продажа"].filter(Boolean).join(", "))}</span></td>`) + `</tr>`
      + `<tr class="det"${open ? "" : " hidden"}><td colspan="${NCOL}">${open ? craftDet(K, r) : ""}</td></tr>`;
    m += `<section class="panel card${open ? " open" : ""}" tabindex="0" data-key="${r.id}" aria-expanded="${open}"><div class="card-h">${fishIcon(r.id, 42)}<div class="iname"><b>${esc(itemLabel(r.id))}</b><small>${craftName(r.id)} · ${r.out} шт. за крафт</small></div>${favBtn(r.id)}${r.ok ? `<b style="color:${levelColor(r.margin, r.profit, c0.m)};font-size:18px">${nf0.format(r.margin * 100)}%</b>` : ""}</div>`
      + (r.ok ? `<div class="m-line"><span class="k">Продажа</span>${cityHtml(r.sell.city)}<span class="age">${srcAge(r.sell)}</span><b>${fmt(r.sell.price)}</b></div><div class="m-line"><span class="k">За 1 шт.</span><b class="${cls}">${fmtSigned(r.profit)}</b></div>${foc ? `<div class="m-line"><span class="k">За очко фокуса</span><b>${fmt(r.perPoint)}</b></div>` : ""}<div class="m-line"><span class="k">14 дней</span>${potSpark(r)}</div>`
        : `<div class="m-line"><span class="k">не хватает цен</span></div>`) + `<div class="card-det"${open ? "" : " hidden"}>${open ? craftDet(K, r) : ""}</div></section>`;
  }
  const tbl = $(`${k0}-table`), cards = $(`${k0}-cards`);
  tbl.innerHTML = h + "</tbody>"; tbl.classList.toggle("foc", foc);
  cards.innerHTML = m;
  tbl.querySelectorAll("[data-sort]").forEach((b) => b.addEventListener("click", () => {
    const k = b.dataset.sort; S[k0 + "Dir"] = sort === k ? -dir : -1; S[k0 + "Sort"] = k; save(); renderCraft(K);
  }));
  const byKey = Object.fromEntries(shown.map((r) => [r.id, r]));
  const toggle = (el) => {
    const key = el.dataset.key, r = byKey[key]; if (!r) return;
    const open = !K.open.has(key);
    if (open) K.open.add(key); else K.open.delete(key);
    el.classList.toggle("open", open); el.setAttribute("aria-expanded", String(open));
    const det = el.tagName === "TR" ? el.nextElementSibling : el.querySelector(".card-det");
    const box = el.tagName === "TR" ? det.firstElementChild : det;
    box.innerHTML = open ? craftDet(K, r) : ""; det.hidden = !open;
    bindCraftDet(K, box);
  };
  rowNav(tbl, "tbody tr.rrow", toggle);
  cards.querySelectorAll(".card[data-key]").forEach((el) => {
    el.addEventListener("click", (e) => { if (!e.target.closest(".card-det")) toggle(el); });
    el.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === el) { e.preventDefault(); toggle(el); } });
  });
  bindCraftDet(K, tbl); bindCraftDet(K, cards);
}
async function openCraft(K, force) {
  if (force) K.pick.clear(); // свежие цены — свой выбор сбрасываем к лучшему
  renderCraft(K);
  await ensure(craftIds(K), { history: true, force });
  if (S.view === K.k) renderCraft(K);
}
const openPot = (force = false) => openCraft(CR.pot, force), openMeal = (force = false) => openCraft(CR.meal, force);

// ---------- «Избранное»: свой список ресурсов и цены, введённые вручную ----------
const FAV_KINDS = [["raw", "Сырьё"], ["mat", "Материалы"], ["pot", "Зелья"], ["meal", "Еда"], ["ing", "Ингредиенты"], ["fish", "Рыба"]];
const STAR_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z"/></svg>`;
const potIngSet = () => new Set(POTS.flatMap((p) => p[3].map((x) => x[0])));
const mealIngSet = new Set(MEALS.flatMap((p) => p[3].map((x) => x[0])));
const isCraft = (k) => k === "pot" || k === "meal";
function favKind(id) {
  const p = parseId(id); if (p) return p.kind;
  if (id.includes("_POTION_")) return "pot";
  if (id.includes("_MEAL_")) return "meal";
  if (/FISH|SEAWEED/.test(id)) return "fish";
  if (potIngSet().has(id) || mealIngSet.has(id)) return "ing";
  return "fish";
}
// T1 (морковь, водоросли, соусы) и предметы без тира — вместе с T2: отдельной кнопки у них нет
const favTier = (id) => Math.max(2, +(/^T(\d)/.exec(id) || [0, 0])[1]);
const potRecipe = (id) => crOf(id).recs.find((p) => p[0] === id);
// рецепты, где нужен ингредиент: еду — только если её вкладка включена, зачарования — только выбранные в её фильтре
const recsWith = (id) => [...POTS, ...(viewOn("meal") ? MEALS : [])].filter((p) => p[3].some((x) => x[0] === id) && crS(crOf(p[0]), "Enchs").includes(craftEnch(p[0])));
// расчёт всех зелий и блюд, которые нужны «Избранному»
function favCrafts(ids = S.fav) {
  const need = new Set(ids.flatMap((id) => { const k = favKind(id); return isCraft(k) ? [id] : k === "ing" ? recsWith(id).map((p) => p[0]) : []; }));
  return [...craftRows(CR.pot, false, need), ...craftRows(CR.meal, false, need)];
}
const favViewSync = () => { for (const K of [CR.pot, CR.meal]) if (S.view === K.k && crS(K, "Fav")) renderCraft(K); };
// звезда «в избранное»: показываем, только если вкладка включена в «Условиях»
function favBtn(id, sm = false) {
  if (!viewOn("fav")) return "";
  const on = S.fav.includes(id);
  return `<button type="button" class="fav-star${on ? " on" : ""}${sm ? " sm" : ""}" data-fav="${esc(id)}" aria-pressed="${on}" title="${on ? "Убрать из избранного" : "В избранное"}">${STAR_SVG}</button>`;
}
function favSync(ids) {
  for (const id of ids) document.querySelectorAll(`[data-fav="${id}"]`).forEach((b) => {
    const on = S.fav.includes(id); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); b.title = on ? "Убрать из избранного" : "В избранное";
  });
}
function favAdd(ids) {
  const add = ids.filter((x) => !S.fav.includes(x));
  if (!add.length) return;
  S.fav = [...S.fav, ...add]; save(); favSync(add);
  if (S.view === "fav") openFav();
  favViewSync();
}
function favToggle(id, btn) {
  if (S.fav.includes(id)) { S.fav = S.fav.filter((x) => x !== id); save(); favSync([id]); if (S.view === "fav") renderFav(); favViewSync(); return; }
  favAdd([id]);
  const rec = potRecipe(id); if (!rec) return;
  const ings = rec[3].map((x) => x[0]).filter((x) => !S.fav.includes(x));
  if (!ings.length) return;
  if (S.favInc === "yes") favAdd(ings);
  else if (S.favInc === "ask") favPop(btn, id, ings);
}
// подсказка после добавления зелья: добавить ли ингредиенты и запомнить ли выбор
let favPopEl = null;
function favPopClose(apply) {
  if (!favPopEl) return;
  const el = favPopEl; favPopEl = null;
  if (apply) {
    const inc = el.querySelector("#fp-inc").checked, keep = el.querySelector("#fp-keep").checked;
    if (inc) favAdd(JSON.parse(el.dataset.ings));
    if (keep) { S.favInc = inc ? "yes" : "no"; save(); if (S.view === "fav") renderFav(); }
  }
  el.remove();
}
function favPop(btn, id, ings) {
  favPopClose(false);
  const el = document.createElement("div");
  el.className = "fav-pop"; el.dataset.ings = JSON.stringify(ings); el.dataset.y = String(window.scrollY);
  el.innerHTML = `<div class="fav-pop-h">${STAR_SVG}<b>Добавлено в избранное</b></div>
    <label class="fav-ck"><input type="checkbox" id="fp-inc" checked><span>и ингредиенты (${ings.length}): ${esc(ings.map((x) => lc1(itemLabel(x))).join(", "))}</span></label>
    <label class="fav-ck"><input type="checkbox" id="fp-keep"><span>Запомнить и больше не спрашивать</span></label>
    <div class="fav-pop-a"><button class="btn" type="button" data-fp="ok">Готово</button><button class="btn ghost" type="button" data-fp="go">Открыть избранное</button></div>`;
  document.body.appendChild(el); favPopEl = el;
  const r = btn.getBoundingClientRect(), w = el.offsetWidth;
  el.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + "px";
  el.style.top = Math.min(window.innerHeight - el.offsetHeight - 8, r.bottom + 6) + "px";
  el.querySelector('[data-fp="ok"]').addEventListener("click", () => favPopClose(true));
  el.querySelector('[data-fp="go"]').addEventListener("click", () => { favPopClose(true); location.hash = "fav"; });
}
document.addEventListener("click", (e) => {
  if (favPopEl && !favPopEl.contains(e.target) && !e.target.closest("[data-fav]")) favPopClose(true);
  const b = e.target.closest("[data-fav]"); if (!b) return;
  e.stopPropagation(); e.preventDefault(); favToggle(b.dataset.fav, b);
}, true);
// Enter/пробел на звезде не должны раскрывать строку под ней
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && favPopEl) favPopClose(false);
  if ((e.key === "Enter" || e.key === " ") && e.target.closest && e.target.closest("[data-fav]")) e.stopPropagation();
}, true);
window.addEventListener("scroll", () => { if (favPopEl && Math.abs(window.scrollY - +favPopEl.dataset.y) > 80) favPopClose(true); }, { passive: true });

// что нужно загрузить, чтобы посчитать маржу избранного
function favNeedIds() {
  const ids = new Set(S.fav), ref = [];
  for (const id of S.fav) {
    const k = favKind(id);
    if (k === "raw" || k === "mat") ref.push(id);
    if (isCraft(k)) potRecipe(id)[3].forEach((x) => ids.add(x[0]));
    if (k === "ing") for (const p of recsWith(id)) { ids.add(p[0]); p[3].forEach((x) => ids.add(x[0])); }
  }
  return [...ids, ...limitIds(ref)];
}
// строка избранного: где купить, где продать и маржа по смыслу ресурса
function favCalc(id, pots) {
  const k = favKind(id), buy = pickBuy(id), sell = pickSell(id), out = { id, k, buy, sell, m: NaN, p: NaN, note: "", used: [] };
  if (k === "raw" || k === "mat") {
    const M = marginModel(id, limitOf(id));
    if (M && buy) {
      const side = buy.src === "order" ? "b" : "s", r = M.at({ p: side === "b" ? buy.price - 1 : buy.price }, side, buy.city);
      out.m = r.m; out.p = r.m;
    }
    out.note = k === "raw" ? "переработка" : S.pMat === "craft" ? "крафт тира выше" : "перепродажа";
  } else if (isCraft(k)) {
    const r = pots.find((x) => x.id === id);
    if (r && r.ok) { out.m = r.margin; out.p = r.profit; }
    out.note = "крафт";
  } else if (k === "ing") {
    out.used = recsWith(id).map((p) => pots.find((x) => x.id === p[0])).filter(Boolean)
      .sort((a, b) => (b.ok ? b.margin : -9) - (a.ok ? a.margin : -9));
  }
  return out;
}
const favOpen = new Set(), FAV_USED = 10;
function favQuote(o, kind) {
  if (!o) return `<td><span class="empty">—</span></td>`;
  return `<td><b>${fmt(o.price)}${o.manual ? MSTAR : ""}</b><div class="where">${cityHtml(o.city)}<span class="age">${kind ? kind + " · " : ""}${srcAge(o)}</span></div></td>`;
}
function favManInfo(id) {
  const m = S.manual[`${S.settings.server}|${id}`]; if (!m) return null;
  let n = 0, last = 0;
  for (const c of Object.keys(m)) for (const sd of ["s", "b"]) {
    if (!m[c][sd]) continue;
    const live = liveOf(id, c, sd === "s" ? "sell" : "buy");
    if (live && live.manual && live.age <= maxAge()) { n++; last = Math.max(last, m[c][sd][1]); }
  }
  return n ? { n, age: (Date.now() - last) / 36e5 } : null;
}
function favMarginCell(r) {
  if (r.k === "ing") {
    return `<td class="fav-used">${r.used.length ? `<span class="k">используется в</span>${r.used.slice(0, FAV_USED).map((u) => `<a class="fav-chip" href="#${crOf(u.id).k}" data-pot="${u.id}">${fishIcon(u.id, 20)}<span>${esc(itemLabel(u.id))}</span>${u.ok ? `<b style="color:${levelColor(u.margin, u.profit, calcSettings().m)}">${nf0.format(u.margin * 100)}%</b>` : ""}</a>`).join("")}` : `<span class="empty">—</span>`}</td>`;
  }
  if (!isFinite(r.m)) return `<td><span class="empty">—</span>${r.note ? `<small class="age" style="display:block">${r.note}</small>` : ""}</td>`;
  return `<td><b style="color:${levelColor(r.m, r.p, calcSettings().m)}">${r.m < 0 ? "−" : ""}${nf0.format(Math.abs(r.m * 100))}%</b><small class="age" style="display:block">${r.note}</small></td>`;
}
// поля ввода цен в «Избранном»
const FRESH_H = 4;
// поле ввода цены: своя цена (жёлтая рамка) или серым — цена с сервера
// свежая — показанный возраст не больше FRESH_H часов («4 ч» ещё свежая)
const isFreshH = (h) => isFinite(h) && Math.round(h) <= FRESH_H;
// какие стороны цен показывать в «Избранном»: обе, только «продают» или только «покупают»
const favSides = () => (S.favSide === "s" ? ["sell"] : S.favSide === "b" ? ["buy"] : ["sell", "buy"]);
const FAV_TAG = { sell: `<span class="ptag s">продают</span>`, buy: `<span class="ptag b">покупают</span>` };
// лучшие цены строки — как на «Ценах»: в «продают» и «покупают» по городам из «Условий»
function favBest(id, cities) {
  const { q, bestS, bestB } = cityQuotes(id, cities), out = { s: null, b: null, q, bestS, bestB };
  for (const c of cities) {
    const x = q[c]; if (!x) continue;
    if (x.s && !x.s.odd && x.s.age <= maxAge() && x.s.p === bestS && !out.s) out.s = c;
    if (x.b && !x.b.odd && x.b.age <= maxAge() && x.b.p === bestB && !out.b) out.b = c;
  }
  return out;
}
// насколько цена в городе хуже лучшей: у закупки «+5%» — дороже лучшей, у продажи «−5%» — дешевле.
// С допуском из фильтра: в пределах — зелёным (стоит ставить ордер и здесь), дальше — жёлтым
function favDev(bst, c, side) {
  if (!bst || !bst.q) return "";
  const x = bst.q[c] && bst.q[c][side === "sell" ? "s" : "b"], best = side === "sell" ? bst.bestS : bst.bestB;
  if (!x || x.odd || x.age > maxAge() || !isFinite(best) || !best || c === (side === "sell" ? bst.s : bst.b)) return "";
  const d = (x.p - best) / best, a = Math.abs(d), tol = num(S.favTol);
  const cls = S.favTol === "" || S.favTol == null || !isFinite(tol) ? "" : a <= tol / 100 + 1e-9 ? " ok" : " far";
  const txt = a < 0.0005 ? "0%" : `${d > 0 ? "+" : "−"}${a < 0.1 ? nf1.format(a * 100) : nf0.format(a * 100)}%`;
  return `<small class="fav-dev${cls}" title="${esc(a < 0.0005 ? `Столько же, сколько лучшая цена (${fmt(best)})` : `${d > 0 ? "Дороже" : "Дешевле"} лучшей цены (${fmt(best)}) на ${txt.slice(1)}`)}">${txt}</small>`;
}
function favInput(id, c, side, ord, compact = false, best = false, dev = "") {
  const sd = side === "sell" ? "s" : "b", man = S.manual[`${S.settings.server}|${id}`] || {}, m = man[c] && man[c][sd], a = apiOf(id, c, side);
  const mine = m && (!a || m[1] >= a.t) && (Date.now() - m[1]) / 36e5 <= maxAge();
  const aAge = a ? (Date.now() - a.t) / 36e5 : NaN;
  const ph = a && aAge <= maxAge() ? fmt(a.p) : "—";
  // в узкой ячейке рядом с возрастом — код города, чтобы не путать столбцы, когда шапка уехала
  const code = compact ? `<b class="fav-cc" style="color:${CITY_COLOR[c]}">${CITY_CODE[c] || ""}</b>` : "";
  const fresh = !mine && a && isFreshH(aAge);
  // цена с сервера, которую расчёты не берут: ордер сильно ниже обычных сделок или лот сильно дороже
  const oddR = !mine && a && aAge <= maxAge() ? oddPrice(id, c, side, a.p) : null;
  const oddTip = oddR ? (side === "buy"
    ? `Ордер ${fmt(a.p)} не учитывается: за неделю 80% сделок здесь прошли дороже ${fmt(oddR.p20)}, а он меньше 60% от этого. Такой ордер почти не исполняется — скорее всего, кто-то поставил «на удачу»`
    : `Лот ${fmt(a.p)} не учитывается: за неделю 80% сделок прошли не дороже ${fmt(oddR.p80)}, а он выше этого больше чем на 30%`) : "";
  const src = mine ? `<small class="fav-src man">${code}${compact ? "" : "ты · "}${fmtAge((Date.now() - m[1]) / 36e5)}${compact ? "" : " назад"}</small>`
    : a ? `<small class="fav-src${fresh ? " fresh" : ""}">${code}${compact ? "" : "сервер · "}${fmtAge(aAge)}${compact ? "" : " назад"}${aAge > maxAge() ? (compact ? " ✕" : " (устарела)") : ""}${oddR ? (compact ? " ⚠" : " · не в расчёте") : ""}</small>` : `<small class="fav-src">${code}${compact ? "" : "нет цены"}</small>`;
  const bc = best ? ` best-${sd}` : "";
  const tip = oddR ? oddTip : best ? "Лучшая цена — как на «Ценах»" : "";
  return `<label class="fav-in${mine ? " on" : ""}${fresh ? " fresh" : ""}${oddR ? " odd" : ""}${compact ? " sm" : ""}${bc}"${tip ? ` title="${esc(tip)}"` : ""}><input type="text" inputmode="numeric" autocomplete="off" data-i="${esc(id)}" data-c="${esc(c)}" data-s="${sd}" data-ord="${ord}" value="${mine ? fmt(m[0]) : ""}" placeholder="${ph}" aria-label="${esc(itemLabel(id))}, ${esc(c)}: ${side === "sell" ? "продают (заказы на продажу)" : "покупают (заказы на покупку)"}"><i aria-hidden="true">★</i></label>${dev ? src.replace(/^(<small[^>]*>)/, `$1${dev}`) : src}`;
}
// редактор: по каждому городу — самый дешёвый лот и лучший ордер на закупку.
// У зелья сразу и его ингредиенты: обходишь город — вписываешь всё, что нужно для крафта
function favEditor(id, pots, mob = false) {
  const cities = activeCities(), rec = potRecipe(id), sds = favSides();
  const items = rec ? [[id, 0], ...rec[3]] : [[id, 0]];
  const { side, hasMan } = favSide(id, pots, items);
  const tip = `«Продают» — самая низкая цена во вкладке «Заказы на продажу» (за столько можно купить сразу). «Покупают» — самая высокая цена во вкладке «Заказы на покупку» (за столько можно продать сразу). Вписывай то, что видишь на рынке в игре. Пустое поле — берём цену с сервера (серым). Твоя цена живёт столько же, сколько остальные (${maxAge()} ч, «Условия» → свежесть), и уступает место цене с сервера, если та новее.${rec ? " Enter переходит по городам: сначала все поля одного города, потом следующего." : ""}`;
  const act = `<div class="fav-act"><button class="btn" type="button" data-fsave>Сохранить</button><button class="btn ghost" type="button" data-freset${hasMan ? "" : " disabled"}>Сбросить мои цены</button><span class="k fav-hint">Enter — сохранить и к следующему полю</span></div>`;
  const itemName = ([i, n], k) => `<span class="fav-iname">${fishIcon(i, 24)}<span><b>${esc(itemLabel(i))}</b>${k ? `<small>×${n}${isRareAlch(i) ? " · без возврата" : ""}</small>` : `<small>${favKind(i) === "meal" ? "блюдо" : "зелье"}</small>`}</span>${k ? favBtn(i, true) : ""}</span>`;
  let grid;
  if (!rec) {
    const sub = { sell: "самая низкая цена в заказах на продажу", buy: "самая высокая цена в заказах на покупку" };
    grid = `<table class="fav-t"><thead><tr><th scope="col"></th>${sds.map((sd) => `<th scope="col">${FAV_TAG[sd]}<small>${sub[sd]}</small></th>`).join("")}</tr></thead>
      <tbody>${cities.map((c, ci) => `<tr><th scope="row">${cityBadge(c)}<span class="fav-cn">${esc(c)}</span></th>${sds.map((sd) => `<td>${favInput(id, c, sd, ci * 2 + (sd === "buy" ? 1 : 0))}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  } else if (mob) {
    // телефон: по блоку на город, внутри — зелье и ингредиенты
    grid = cities.map((c, ci) => `<div class="fav-cityb"><div class="fav-cityh">${cityBadge(c)}<span>${esc(c)}</span><span class="fav-tags">${sds.map((sd) => FAV_TAG[sd]).join("")}</span></div>`
      + items.map((it, k) => `<div class="fav-irow">${itemName(it, k)}<div class="fav-pair${sds.length < 2 ? " one" : ""}">${sds.map((sd) => `<div>${favInput(it[0], c, sd, ci * 1000 + k * 2 + (sd === "buy" ? 1 : 0), true)}</div>`).join("")}</div></div>`).join("") + `</div>`).join("");
  } else {
    // ноутбук: строки — зелье и ингредиенты, столбцы — города (лот и ордер)
    grid = `<div class="fav-mxw"><table class="fav-mx${sds.length === 1 ? " fav-one" : ""}"><thead><tr><th scope="col" rowspan="2"></th>${cities.map((c) => `<th scope="colgroup" colspan="${sds.length}">${cityBadge(c)}</th>`).join("")}</tr>
      <tr>${cities.map(() => sds.map((sd) => `<th scope="col">${FAV_TAG[sd]}</th>`).join("")).join("")}</tr></thead>
      <tbody>${items.map((it, k) => { const bst = favBest(it[0], cities); return `<tr${k ? "" : ' class="fav-pot"'}><th scope="row">${itemName(it, k)}</th>${cities.map((c, ci) => sds.map((sd) => `<td>${favInput(it[0], c, sd, ci * 1000 + k * 2 + (sd === "buy" ? 1 : 0), true, (sd === "sell" ? bst.s : bst.b) === c, favDev(bst, c, sd))}</td>`).join("")).join("")}</tr>`; }).join("")}</tbody></table></div>`;
  }
  return `<div class="fav-ed${rec ? " pot" : ""}" data-items="${esc(JSON.stringify(items.map((x) => x[0])))}"><div class="det-b fav-grid"><h4>${rec ? `Цены ${crOf(id).w.gen} и ингредиентов` : "Цены по городам"} <span class="phint" tabindex="0" title="${esc(tip)}">?</span></h4>${grid}${act}</div><div class="fav-side">${side}</div></div>`;
}
// блок «Сейчас / С твоими ценами»: что изменят свои цены — считаем ещё раз без них
function favSide(id, pots, items = [[id, 0]]) {
  manualOff = true; const base = favCalc(id, favCrafts([id])); manualOff = false;
  const now = favCalc(id, pots);
  const fmtM = (r) => isFinite(r.m) ? `${r.m < 0 ? "−" : ""}${nf0.format(Math.abs(r.m * 100))}%` : "—";
  const q = (o) => o ? `${fmt(o.price)} в ${o.city}` : "нет цены";
  const kv = (k, v, cls = "") => `<div class="dl"><span>${k}</span><b class="${cls}">${v}</b></div>`;
  const hasMan = items.some(([i]) => favManInfo(i));
  const side = `<div class="det-b"><h4>${hasMan ? "С твоими ценами" : "Сейчас"}</h4>`
    + kv("Купить", now.buy ? `${fmt(now.buy.price)}${now.buy.manual ? MSTAR : ""} <span class="age">${esc(now.buy.city)}</span>` : "—")
    + kv("Продать", now.sell ? `${fmt(now.sell.price)}${now.sell.manual ? MSTAR : ""} <span class="age">${esc(now.sell.city)}</span>` : "—")
    + (isCraft(now.k) && isFinite(now.p) ? kv("Прибыль за 1 шт.", fmtSigned(now.p), now.p >= 0 ? "pos" : "neg") : "")
    + (now.k !== "ing" && now.k !== "fish" ? kv(`Маржа${now.note ? ` (${now.note})` : ""}`, fmtM(now), isFinite(now.m) ? (now.m >= 0 ? "pos" : "neg") : "") : "")
    + (hasMan ? `<p class="dn">По ценам с сервера: ${isCraft(now.k) ? "" : `купить ${q(base.buy)}, `}продать ${q(base.sell)}${isCraft(now.k) && isFinite(base.p) ? `, прибыль ${fmtSigned(base.p)}` : ""}${now.k !== "ing" && now.k !== "fish" ? `, маржа ${fmtM(base)}` : ""}</p>` : `<p class="dn">Впиши цены, которые видишь в игре, — здесь будет видно, что изменится</p>`)
    + `</div>`;
  return { side, hasMan };
}
const favInputs = (box) => [...box.querySelectorAll("input[data-c]")].sort((a, b) => a.dataset.ord - b.dataset.ord);
function favSave(id, box, focusNext = null) {
  const srv = S.settings.server, next = {};
  for (const inp of box.querySelectorAll("input[data-c]")) {
    const iid = inp.dataset.i, key = `${srv}|${iid}`;
    if (!next[key]) next[key] = JSON.parse(JSON.stringify(S.manual[key] || {}));
    const man = next[key], c = inp.dataset.c, sd = inp.dataset.s, raw = inp.value.replace(/[^\d]/g, ""), v = raw ? +raw : 0;
    const old = man[c] && man[c][sd], wasMine = inp.closest(".fav-in").classList.contains("on");
    if (!v) { if (wasMine && man[c]) delete man[c][sd]; continue; }
    if (wasMine && old && old[0] === v) continue; // не меняли — время ввода сохраняем
    man[c] = { ...(man[c] || {}), [sd]: [v, Date.now()] };
  }
  for (const [key, man] of Object.entries(next)) {
    for (const c of Object.keys(man)) if (!man[c].s && !man[c].b) delete man[c];
    if (Object.keys(man).length) S.manual[key] = man; else delete S.manual[key];
  }
  save(); renderFav();
  if (focusNext !== null) {
    const nb = document.querySelector(`${isMobile() ? "#fav-cards" : "#fav-table"} [data-fedit="${id}"]`);
    const el = nb ? favInputs(nb)[focusNext] : null; if (el) { el.focus(); el.select(); }
  }
}
function bindFavEditor(root) {
  root.querySelectorAll("[data-fedit]").forEach((box) => {
    const id = box.dataset.fedit, inputs = favInputs(box);
    inputs.forEach((inp, i) => inp.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); favSave(id, box, i + 1 < inputs.length ? i + 1 : null); } }));
    const sv = box.querySelector("[data-fsave]"); if (sv) sv.addEventListener("click", () => favSave(id, box));
    const rs = box.querySelector("[data-freset]"), ed = box.querySelector(".fav-ed");
    if (rs && ed) rs.addEventListener("click", () => { for (const i of JSON.parse(ed.dataset.items)) delete S.manual[`${S.settings.server}|${i}`]; save(); renderFav(); });
  });
  root.querySelectorAll("[data-pot]").forEach((a) => a.addEventListener("click", (e) => {
    e.preventDefault(); e.stopPropagation();
    const pid = a.dataset.pot, K = crOf(pid); craftShow(K, pid);
    save(); location.hash = K.k;
  }));
}
function renderFav() {
  const allT = S.favTiers.length === ALL_TIERS.length;
  const seg = (items, cur, attr) => `<span class="seg">${items.map(([v, l]) => `<button type="button" ${attr}="${v}" aria-pressed="${cur === v}">${l}</button>`).join("")}</span>`;
  $("fav-ctrl").innerHTML = `<span class="fsum">Вид</span><span class="chips" id="fav-kinds"></span><span class="fsum">Тир</span><span class="chips tier-chips" id="fav-tiers"></span>`
    + `<span class="fav-sidef"><span class="fsum" title="«Продают» — самая низкая цена в заказах на продажу: за столько можно купить сразу. «Покупают» — самая высокая цена в заказах на покупку: за столько можно продать сразу">Цены</span>${seg([["both", "обе"], ["s", "продают"], ["b", "покупают"]], S.favSide || "both", "data-fside")}</span>`
    + `<label class="fav-tol" title="Какое отклонение от лучшей цены считать приемлемым: в пределах — зелёным, дальше — жёлтым. Пусто — без подсветки"><span class="fsum">Допуск</span><input class="in" id="fav-tol" type="number" min="0" max="100" step="1" inputmode="decimal" placeholder="—" value="${esc(S.favTol ?? "")}"><span class="k">%</span></label>`
    + `<label class="switch"><input type="checkbox" id="fav-man"${S.favMan ? " checked" : ""}><span class="sw" aria-hidden="true"></span><span>Только с ручными ценами</span></label>`
    + `<span class="fav-inc"><span class="fsum">Ингредиенты с рецептом</span>${seg([["ask", "спрашивать"], ["yes", "добавлять"], ["no", "не добавлять"]], S.favInc, "data-finc")}</span>`;
  chips($("fav-kinds"), [["all", "Все"], ...FAV_KINDS.map(([k, l]) => [k, k === "ing" ? "Ингредиенты" : l])], (v) => v === S.favKind, (v) => { S.favKind = v; save(); renderFav(); });
  chips($("fav-tiers"), [["all", "Все"], ...tierItems(ALL_TIERS)], (v) => (v === "all" ? allT : S.favTiers.includes(v) && !allT),
    (v) => { S.favTiers = v === "all" ? [...ALL_TIERS] : allT ? [v] : toggleIn(S.favTiers, v, ALL_TIERS); save(); renderFav(); }, (v) => (v === "all" ? "" : tierCls(v)));
  $("fav-man").addEventListener("change", (e) => { S.favMan = e.target.checked; save(); renderFav(); });
  $("fav-tol").addEventListener("change", (e) => { const v = e.target.value.trim(); S.favTol = v === "" ? "" : String(Math.max(0, Math.min(100, num(v) || 0))); save(); renderFav(); });
  $("fav-tol").addEventListener("keydown", (e) => { if (e.key === "Enter") e.target.blur(); });
  $("fav-ctrl").querySelectorAll("[data-finc]").forEach((b) => b.addEventListener("click", () => { S.favInc = b.dataset.finc; save(); renderFav(); }));
  $("fav-ctrl").querySelectorAll("[data-fside]").forEach((b) => b.addEventListener("click", () => { S.favSide = b.dataset.fside; save(); renderFav(); }));

  const sds = favSides(), tbl = $("fav-table"), cards = $("fav-cards"), cities = activeCities(), NC = cities.length * sds.length + 2;
  // в строке — сразу поля цен по городам: проходишь список и вписываешь; маржа и «используется в» — в деталях
  const head = `<thead><tr><th scope="col" rowspan="2">Ресурс</th>${cities.map((c) => `<th scope="colgroup" colspan="${sds.length}" class="fav-ch fav-cityname">${cityHtml(c)}</th>`).join("")}<th scope="col" rowspan="2">Маржа</th></tr>`
    + `<tr class="fav-sub">${cities.map(() => sds.map((sd, j) => `<th scope="col"${j ? "" : ' class="fav-ch"'}>${FAV_TAG[sd]}</th>`).join("")).join("")}</tr></thead>`;
  if (!S.fav.length) {
    const msg = `Пока пусто. Нажми звёздочку у ресурса на страницах «Цены», «Переработка», «Зелья», «Еда» или «Рыба» — он появится здесь.`;
    tbl.innerHTML = head + `<tbody><tr><td class="msg" colspan="${NC}">${msg}</td></tr></tbody>`; cards.innerHTML = `<div class="panel card"><span class="k">${msg}</span></div>`;
    return;
  }
  const pots = favCrafts();
  const rows = S.fav.filter((id) => (S.favKind === "all" || favKind(id) === S.favKind) && S.favTiers.includes(favTier(id)) && (!S.favMan || favManInfo(id)))
    .map((id) => favCalc(id, pots));
  let h = head + "<tbody>", m = "", rowN = 0;
  if (!rows.length) { h += `<tr><td class="msg" colspan="${NC}">Под фильтр ничего не попало.</td></tr>`; m = `<div class="panel card"><span class="k">Под фильтр ничего не попало.</span></div>`; }
  for (const [k, label] of FAV_KINDS) {
    const g = rows.filter((r) => r.k === k).sort((a, b) => favTier(a.id) - favTier(b.id) || itemLabel(a.id).localeCompare(itemLabel(b.id), "ru"));
    if (!g.length) continue;
    h += `<tr class="group"><td colspan="${NC}">${label}<span>${g.length}</span></td></tr>`;
    m += `<div class="k tdiv" style="--tc:var(--muted)">${label}</div>`;
    for (const r of g) {
      const open = favOpen.has(r.id), mi = favManInfo(r.id);
      const ic = parseId(r.id) ? icon(r.id, 36) : fishIcon(r.id, 36);
      const mg = r.k === "ing" ? `<span class="empty" title="Своей маржи нет — смотри рецепты в деталях">—</span>` : isFinite(r.m) ? `<b style="color:${levelColor(r.m, r.p, calcSettings().m)}">${r.m < 0 ? "−" : ""}${nf0.format(Math.abs(r.m * 100))}%</b>` : `<span class="empty">—</span>`;
      h += `<tr class="rrow fav-row${open ? " open" : ""}" data-key="${esc(r.id)}" aria-expanded="${open}"><td><div class="item"><button type="button" class="fav-tg" aria-label="Подробнее" aria-expanded="${open}">${CHEV}</button>${ic}<div class="iname"><button type="button" class="fav-copy" data-copy="${esc(itemLabel(r.id))}" title="Скопировать название — чтобы вставить в поиск на рынке">${esc(itemLabel(r.id))}<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V5a2 2 0 0 1 2-2h8"/></svg></button></div>${favBtn(r.id)}</div></td>`
        + ((bst) => cities.map((c, ci) => sds.map((sd, j) => `<td class="${j ? "fav-c2" : "fav-c"}"${j ? "" : ` style="--cc:${CITY_COLOR[c]}"`}>${favInput(r.id, c, sd, ci * 100000 + rowN * 2 + (sd === "buy" ? 1 : 0), true, (sd === "sell" ? bst.s : bst.b) === c, favDev(bst, c, sd))}</td>`).join("")).join(""))(favBest(r.id, cities))
        + `<td>${mg}</td></tr>`
        + `<tr class="det"${open ? "" : " hidden"}><td colspan="${NC}"><div data-fdet="${esc(r.id)}">${open ? favDetail(r, pots) : ""}</div></td></tr>`;
      rowN++;
      const mm = r.k === "ing" ? "" : isFinite(r.m) ? `<b style="color:${levelColor(r.m, r.p, calcSettings().m)};font-size:18px">${r.m < 0 ? "−" : ""}${nf0.format(Math.abs(r.m * 100))}%</b>` : "";
      m += `<section class="panel card${open ? " open" : ""}" tabindex="0" data-key="${esc(r.id)}" aria-expanded="${open}"><div class="card-h">${parseId(r.id) ? icon(r.id, 42) : fishIcon(r.id, 42)}<div class="iname"><b>${esc(itemLabel(r.id))}</b><small>${mi ? `★ ${mi.n} ${plural(mi.n, ["цена", "цены", "цен"])} вручную · ${fmtAge(mi.age)} назад` : "цены с сервера"}</small></div>${mm}${favBtn(r.id)}</div>`
        + `<div class="m-line"><span class="k">Купить</span>${r.buy ? `${cityHtml(r.buy.city)}<span class="age">${srcAge(r.buy)}</span><b>${fmt(r.buy.price)}${r.buy.manual ? MSTAR : ""}</b>` : `<b class="empty">нет цены</b>`}</div>`
        + `<div class="m-line"><span class="k">Продать</span>${r.sell ? `${cityHtml(r.sell.city)}<span class="age">${srcAge(r.sell)}</span><b>${fmt(r.sell.price)}${r.sell.manual ? MSTAR : ""}</b>` : `<b class="empty">нет цены</b>`}</div>`
        + `<div class="card-det"${open ? "" : " hidden"}><div data-fedit="${esc(r.id)}">${open ? favEditor(r.id, pots, true) : ""}</div></div></section>`;
    }
  }
  tbl.innerHTML = h + "</tbody>"; cards.innerHTML = m;
  tbl.classList.toggle("fav-one", sds.length === 1); // одна сторона — цена и возраст в одну строку
  // допуск задан — ячейки подкрашиваются: лучшая и в пределах допуска — зелёным, дальше — жёлтым
  const tolOn = S.favTol !== "" && S.favTol != null && isFinite(num(S.favTol));
  tbl.classList.toggle("fav-tolon", tolOn); cards.classList.toggle("fav-tolon", tolOn);
  favFit();
  const toggle = (el) => {
    const key = el.dataset.key, open = !favOpen.has(key);
    if (open) favOpen.add(key); else favOpen.delete(key);
    renderFav();
  };
  // строка раскрывается по стрелке, имени или пустому месту — не по полям ввода
  tbl.querySelectorAll("tbody tr.rrow").forEach((tr) => tr.addEventListener("click", (e) => { if (!e.target.closest(".fav-in") && !e.target.closest(".fav-copy")) toggle(tr); }));
  // клик по названию — скопировать его (для поиска на рынке в игре), детали не раскрываются
  tbl.querySelectorAll(".fav-copy").forEach((b) => b.addEventListener("click", async (e) => {
    e.stopPropagation();
    const t = b.dataset.copy;
    try { await navigator.clipboard.writeText(t); }
    catch (err) { const ta = document.createElement("textarea"); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand("copy"); } catch (e2) { /* нет доступа к буферу */ } ta.remove(); }
    toast(`Скопировано: ${t}`);
  }));
  // поле в строке: Enter — сохранить и к следующему полю (дальше по строке, потом следующая строка);
  // ушёл из поля, поменяв цену, — тоже сохраняем
  const rowInputs = () => [...$("fav-table").querySelectorAll("tbody tr.rrow input[data-ord]")].sort((a, b) => a.dataset.ord - b.dataset.ord);
  let saving = false;
  const saveRow = (inp, focusOrd) => {
    if (saving) return; saving = true;
    const tr = inp.closest("tr"); favSave(tr.dataset.key, tr);
    saving = false;
    if (focusOrd !== null) { const el = rowInputs().find((x) => +x.dataset.ord === focusOrd); if (el) { el.focus(); el.select(); } }
  };
  tbl.querySelectorAll("tbody tr.rrow input[data-ord]").forEach((inp) => {
    inp.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault(); e.stopPropagation();
      const nx = rowInputs().find((x) => +x.dataset.ord > +inp.dataset.ord);
      saveRow(inp, nx ? +nx.dataset.ord : +inp.dataset.ord);
    });
    inp.addEventListener("change", () => {
      setTimeout(() => { const a = document.activeElement; saveRow(inp, a && a.dataset && a.dataset.ord !== undefined ? +a.dataset.ord : null); }, 0);
    });
  });
  cards.querySelectorAll(".card[data-key]").forEach((el) => {
    el.addEventListener("click", (e) => { if (!e.target.closest(".card-det")) toggle(el); });
    el.addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && e.target === el) { e.preventDefault(); toggle(el); } });
  });
  bindFavEditor(tbl); bindFavEditor(cards); bindFavDet(tbl);
}
// шапка с городами прилипает к верху экрана — но только если таблица влезает по ширине:
// у прокручиваемого вбок блока «прилипание» работает лишь внутри него самого
function favFit() {
  const t = $("fav-table"), box = t && t.closest(".tablebox"); if (!box) return;
  box.classList.remove("fav-fit");
  if (t.scrollWidth <= box.clientWidth + 1) box.classList.add("fav-fit");
}
window.addEventListener("resize", () => { if (S.view === "fav") favFit(); });
// детали строки на ноутбуке: у зелья — цены ингредиентов и итог, у остального — «используется в» и итог
function favDetail(r, pots) {
  if (potRecipe(r.id)) return `<div data-fedit="${esc(r.id)}">${favEditor(r.id, pots)}</div>`;
  const { side, hasMan } = favSide(r.id, pots);
  const used = r.k === "ing" ? `<div class="det-b"><h4>Используется в</h4>${r.used.length ? `<div class="fav-usedl">${r.used.slice(0, FAV_USED).map((u) => `<a class="fav-chip" href="#${crOf(u.id).k}" data-pot="${u.id}">${fishIcon(u.id, 20)}<span>${esc(itemLabel(u.id))}</span>${u.ok ? `<b style="color:${levelColor(u.margin, u.profit, calcSettings().m)}">${nf0.format(u.margin * 100)}%</b>` : ""}</a>`).join("")}</div>${r.used.length > FAV_USED ? `<p class="dn">Показаны ${FAV_USED} самых выгодных из ${r.used.length}</p>` : ""}` : `<p class="dn">Ни в одном рецепте из каталога</p>`}<p class="dn">Маржа — с учётом всех твоих цен. Клик — открыть рецепт</p></div>` : "";
  return `<div class="fav-det">${used}${side}<div class="fav-act"><button class="btn ghost" type="button" data-freset1="${esc(r.id)}"${hasMan ? "" : " disabled"}>Сбросить мои цены</button></div></div>`;
}
function bindFavDet(root) {
  root.querySelectorAll("[data-freset1]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); delete S.manual[`${S.settings.server}|${b.dataset.freset1}`]; save(); renderFav(); }));
}
async function openFav(force = false) {
  renderFav();
  if (!S.fav.length) return;
  await ensure(favNeedIds(), { history: true, force });
  if (S.view === "fav") renderFav();
}

// ---------- журнал 2: записи по письмам с рынка ----------
// Деньги — из писем (они приходят, когда заказ закрылся, и в них итог за всю жизнь заказа со всеми правками).
// Плата за размещение — записью «Сбор» (число из окна заказа) или оценкой 2,5% × (1 + перевыставления).
// Склад ведём по предметам; в отчёте он оценивается по рынку, поэтому периоды не надо подгонять под циклы.
const J2KEY = "alb-market-tool-journal2";
let L = { v: 1, entries: [] };
try { const j = JSON.parse(localStorage.getItem(J2KEY) || "null"); if (j && Array.isArray(j.entries)) L = j; } catch (e) {}
function saveL() { try { localStorage.setItem(J2KEY, JSON.stringify(L)); } catch (e) { toast("Не удалось сохранить: хранилище браузера недоступно"); } }
const JT = { buy: "Покупка", sell: "Продажа", fee: "Сбор", take: "Забрал", refine: "Переработка", brew: "Варка" };
// состояние формы и отчёта живёт только пока открыта страница; что удобно помнить — в S.j2
S.j2 = { tab: "mail", side: "buy", feeKind: "order", mode: "cash", done: true, period: "7", slice: "all", feed: "all", from: "", to: "", focus: true, potWhere: "brec", ...(S.j2 && typeof S.j2 === "object" ? S.j2 : {}) };

// --- каталог предметов для выбора: всё, у чего есть русское название
let jCat = null;
function jCatalog() {
  if (jCat) return jCat;
  const ids = typeof RU_NAMES !== "undefined" ? Object.keys(RU_NAMES) : [];
  jCat = ids.filter((id) => /^T\d_/.test(id)).map((id) => ({ id, label: jLabel(id) })).sort((a, b) => a.label.localeCompare(b.label, "ru"));
  return jCat;
}
function jTierTxt(id) { const m = /^T(\d)_.*?(?:_LEVEL(\d)@\d)?$/.exec(id); return m ? `T${m[1]}${m[2] ? "." + m[2] : ""}` : ""; }
function jLabel(id) { return `${itemLabel(id)} · ${jTierTxt(id)}`; }
function jFind(text) {
  const t = (text || "").trim().toLowerCase(); if (!t) return null;
  const c = jCatalog();
  return (c.find((x) => x.label.toLowerCase() === t) || c.find((x) => x.id.toLowerCase() === t) || null);
}
const jIcon = (id, s = 30) => (parseId(id) ? icon(id, s) : fishIcon(id, s));
// разрез: камень T7, дерево T5 … ; зелья с ингредиентами; рыба; прочее
function jSlice(id) {
  const p = parseId(id); if (p) return `${p.f}:${p.t}`;
  if (id.includes("_POTION_") || potIngSet().has(id)) return "pot";
  if (typeof fishIds === "function" && fishIds().includes(id)) return "fish";
  return "other";
}
function jSliceName(k) {
  if (k === "pot") return "Зелья";
  if (k === "fish") return "Рыба";
  if (k === "other") return "Прочее";
  const [f, t] = k.split(":"); return t ? `${FAM[f] ? FAM[f].tab : f} T${t}` : (FAM[f] ? FAM[f].tab : f);
}

// --- что даёт каждая запись: движение товара и денег
const SETUP_RATE = () => SETUP * (1 + relists());
// заказы «Забрал», ещё не закрытые письмом, по предмету и городу
const jOpenTakes = (id, city) => L.entries.filter((e) => e.type === "take" && !e.settled && e.item === id && e.city === city);
function jFlows(e) {
  // qty: [id, Δ кол-во]; cash: деньги (+ пришло, − ушло); tax; fee — записанный сбор; est — оценка сбора; station
  const o = { qty: [], cash: 0, tax: 0, fee: 0, est: 0, station: 0, item: e.item };
  if (e.type === "buy" || e.type === "take") {
    const q = e.netQty ?? e.qty, s = e.netSpent ?? e.spent;
    o.qty.push([e.item, q]); o.cash = -s; o.est = e.instant ? 0 : (e.estFee ?? (e.listed ? e.listed * e.price : s)) * SETUP_RATE();
  } else if (e.type === "sell") {
    o.qty.push([e.item, -e.qty]); o.cash = e.gross - e.tax; o.tax = e.tax;
    o.est = e.instant ? 0 : (e.listed && e.qty ? e.listed * (e.gross / e.qty) : e.gross) * SETUP_RATE();
  } else if (e.type === "fee") { if (e.kind === "station") o.station = e.amount; else o.fee = e.amount; }
  else if (e.type === "refine" || e.type === "brew") {
    o.qty.push([e.item, e.qty]); for (const x of e.ins || []) o.qty.push([x.item, -x.qty]); o.station = e.station || 0;
  }
  return o;
}
// оценка единицы товара по рынку: средняя продажа по городам → обычная цена → лучшая продажа → последняя цена в журнале
function jValue(id) {
  const a = sellAvg(id); if (a && isFinite(a.med)) return a.med;
  const t = typical(id, "sell"); if (t && isFinite(t.med)) return t.med;
  const s = pickSell(id); if (s) return s.price;
  for (let i = L.entries.length - 1; i >= 0; i--) {
    const e = L.entries[i];
    if (e.item === id && (e.type === "buy" || e.type === "take") && e.qty) return (e.spent || 0) / e.qty;
    if (e.item === id && e.type === "sell" && e.qty) return e.gross / e.qty;
  }
  return 0;
}
function jStock(until, from = -Infinity) {
  const st = {};
  for (const e of L.entries) if (e.ts >= from && e.ts < until) for (const [id, q] of jFlows(e).qty) st[id] = (st[id] || 0) + q;
  return st;
}
function jPeriod() {
  const now = Date.now(), d = S.j2.period;
  if (d === "all") return [-Infinity, Infinity];
  if (d === "custom") {
    const f = S.j2.from ? Date.parse(S.j2.from + "T00:00:00") : -Infinity, t = S.j2.to ? Date.parse(S.j2.to + "T23:59:59") : Infinity;
    return [isFinite(f) ? f : -Infinity, isFinite(t) ? t : Infinity];
  }
  return [now - (+d || 7) * 864e5, Infinity];
}
// отчёт за период: деньги + изменение склада по рынку; по разрезам — с передачей полуфабрикатов между разрезами
// в режиме «по деньгам» ресурс считается одним разрезом на все тиры: блоки T6 уходят в T7 без записи переработки
const jCash = () => S.j2.mode !== "stock";
function jSliceR(id) { if (jCash()) { const p = parseId(id); if (p) return p.f; } return jSlice(id); }
function jReport() {
  const [from, to] = jPeriod(), cash = jCash();
  const inP = L.entries.filter((e) => e.ts >= from && e.ts <= to);
  const sl = {}, S0 = (k) => (sl[k] = sl[k] || { spent: 0, got: 0, tax: 0, fee: 0, est: 0, station: 0, tin: 0, tout: 0, d: 0 });
  // сборы, записанные вручную, выключают оценку для своего предмета за период
  const isOrdFee = (e) => e.type === "fee" && e.kind !== "station";
  const feeItems = new Set(inP.filter((e) => isOrdFee(e) && e.item).map((e) => e.item));
  const untagged = inP.some((e) => isOrdFee(e) && !e.item);
  for (const e of inP) {
    const f = jFlows(e), k = e.item ? jSliceR(e.item) : (e.kind === "station" ? "stone" : "other"), s = S0(k);
    if (e.type === "buy" || e.type === "take") s.spent += -f.cash;
    if (e.type === "sell") { s.got += f.cash; s.tax += f.tax; }
    if (e.type === "fee") { s.fee += f.fee; s.station += f.station; }
    if ((e.type === "buy" || e.type === "take" || e.type === "sell") && !feeItems.has(e.item) && !untagged) s.est += f.est;
    if (e.type === "refine" || e.type === "brew") {
      s.station += f.station;
      if (!cash) for (const x of e.ins || []) { const v = x.qty * jValue(x.item), ks = jSlice(x.item); if (ks !== k) { S0(ks).tout += v; s.tin += v; } }
    }
  }
  // изменение склада по разрезам
  const st0 = isFinite(from) ? jStock(from) : {}, st1 = jStock(isFinite(to) ? to + 1 : Infinity);
  const ids = new Set([...Object.keys(st0), ...Object.keys(st1)]), stock = [];
  for (const id of ids) {
    const q0 = st0[id] || 0, q1 = st1[id] || 0, v = jValue(id);
    if (q1 !== q0 && !cash) S0(jSlice(id)).d += (q1 - q0) * v;
    if (q1) stock.push({ id, q: q1, v, val: q1 * v });
  }
  const res = (s) => s.got - s.spent - s.fee - s.est - s.station + s.d + s.tout - s.tin;
  const cost = (s) => s.spent + s.fee + s.est + s.station + s.tin;
  const tot = Object.values(sl).reduce((a, s) => { for (const k in s) a[k] = (a[k] || 0) + s[k]; return a; }, { spent: 0, got: 0, tax: 0, fee: 0, est: 0, station: 0, tin: 0, tout: 0, d: 0 });
  return { from, to, sl, tot, res, cost, stock: stock.sort((a, b) => Math.abs(b.val) - Math.abs(a.val)), n: inP.length };
}

// --- отрисовка
const jMoney = (v, d = 2) => (Math.abs(v) >= 1e6 ? `${v < 0 ? "−" : v > 0 ? "+" : ""}${nf2.format(Math.abs(v) / 1e6)} млн` : `${v < 0 ? "−" : v > 0 ? "+" : ""}${fmt(Math.abs(v))}`);
const jMoneyB = (v) => `<b class="${v > 0 ? "pos" : v < 0 ? "neg" : ""}">${jMoney(v)}</b>`;
function renderJ2Report() {
  const r = jReport(), t = r.tot, slices = Object.keys(r.sl).sort(), cur = S.j2.slice;
  const pick = cur === "all" ? t : r.sl[cur] || { spent: 0, got: 0, tax: 0, fee: 0, est: 0, station: 0, tin: 0, tout: 0, d: 0 };
  const segB = (items, on, attr) => `<span class="seg">${items.map(([v, l]) => `<button type="button" ${attr}="${v}" aria-pressed="${on === v}">${l}</button>`).join("")}</span>`;
  const tile = (k, v, sub, cls = "") => `<div class="jr-tile"><span class="k">${k}</span><b class="${cls}">${v}</b><small>${sub}</small></div>`;
  const cash = jCash(), stockOf = cash ? [] : r.stock.filter((x) => cur === "all" || jSlice(x.id) === cur);
  const neg = stockOf.filter((x) => x.q < 0);
  const stockVal = stockOf.reduce((a, x) => a + x.val, 0);
  const result = r.res(pick), costs = r.cost(pick);
  const rangeTxt = (isFinite(r.from) ? dShort(r.from) : "с начала") + " — " + (isFinite(r.to) && S.j2.period === "custom" ? dShort(r.to) : "сейчас");
  let h = `<div class="jr-rep-h"><div class="jr-rep-f"><span class="fsum">Период</span>${segB([["3", "3 дня"], ["7", "7 дней"], ["30", "30 дней"], ["all", "Всё время"], ["custom", "Свои даты"]], S.j2.period, "data-jper")}`
    + (S.j2.period === "custom" ? `<input class="in jr-date" type="date" id="jr-from" value="${S.j2.from}"><span class="k">—</span><input class="in jr-date" type="date" id="jr-to" value="${S.j2.to}">` : `<span class="k">${rangeTxt}</span>`) + `</div>`
    + `<div class="jr-rep-f"><span class="fsum">Считать</span>${segB([["cash", "По деньгам"], ["stock", "Со складом"]], cash ? "cash" : "stock", "data-jmode")}</div>`
    + `<div class="jr-rep-f"><span class="fsum">Разрез</span><span class="chips" id="jr-slices"></span></div></div>`;
  if (!r.n && !stockOf.length) {
    h += `<p class="w-empty">${L.entries.length ? "За этот период записей нет." : "Записей пока нет. Перепиши первое письмо с рынка в форму справа — отчёт появится здесь."}</p>`;
  } else {
    h += `<div class="jr-tiles">
      ${tile("Потрачено на закупку", jMoney(-pick.spent), "по письмам и «Забрал»")}
      ${tile("Получено с продаж", jMoney(pick.got), `после налога ${jMoney(-pick.tax)}`)}
      ${tile("Сборы за размещение", jMoney(-(pick.fee + pick.est)), `${jMoney(pick.fee).replace(/^\+/, "")} записано · ${jMoney(pick.est).replace(/^\+/, "")} оценка`, "neg")}
      ${tile("Станок", jMoney(-pick.station), "переработка и варка")}
      ${cash ? tile("Ещё не вернулось", result < 0 ? jMoney(-result).replace(/^\+/, "") : "0", result < 0 ? "если партия ещё продаётся — это деньги в обороте; если продана целиком — убыток" : "вложенное уже окупилось продажами")
        : tile("Склад: изменение", jMoney(pick.d), `на руках сейчас ${stockVal < 0 ? "" : "~"}${jMoney(stockVal).replace(/^\+/, "")} по рынку`)}
      ${tile("Итог за период", jMoney(result), costs > 0 ? `маржа ${nf0.format(result / costs * 100)}% к затратам` : cash ? "продажи − закупки − расходы" : "деньги + изменение склада", `${result >= 0 ? "pos" : "neg"} big`)}
    </div>`;
    if (slices.length > 1 && cur === "all") {
      h += `<div class="jr-slw"><table class="jr-slices"><thead><tr><th scope="col">Разрез</th><th scope="col">Закупка</th><th scope="col">Продажи</th><th scope="col">Сборы</th><th scope="col">Станок</th>${cash ? "" : `<th scope="col" title="Полуфабрикаты из других разрезов (блоки T6 на переработку T7) — по рынку">Свои полуфабрикаты</th><th scope="col">Склад Δ</th>`}<th scope="col">Итог</th><th scope="col">Маржа</th></tr></thead><tbody>`
        + slices.map((k) => { const s = r.sl[k], x = r.res(s), c = r.cost(s); return `<tr><th scope="row"><button type="button" class="linkbtn" data-jslice="${k}">${jSliceName(k)}</button></th><td>${jMoney(-s.spent)}</td><td>${jMoney(s.got)}</td><td>${jMoney(-(s.fee + s.est))}</td><td>${jMoney(-s.station)}</td>${cash ? "" : `<td>${s.tout || s.tin ? jMoney(s.tout - s.tin) : "—"}</td><td>${jMoney(s.d)}</td>`}<td>${jMoneyB(x)}</td><td>${c > 0 ? `<b style="color:${levelColor(x / c, x, calcSettings().m)}">${nf0.format(x / c * 100)}%</b>` : "—"}</td></tr>`; }).join("")
        + `</tbody></table></div>`;
    }
    if (neg.length) {
      const nv = neg.reduce((a, x) => a - x.val, 0), nn = neg.length;
      h += `<details class="jr-stock jr-neg"><summary>Продано больше, чем куплено по журналу: ${nn} ${plural(nn, ["предмет", "предмета", "предметов"])}, ~${jMoney(nv).replace(/^[−+]/, "")} по рынку</summary>`
        + `<p class="dn">Обычно это запасы, купленные до того, как журнал начал их видеть, или добыча — сундуки, снаряжение, жетоны. Такая продажа идёт в итог как продажа со склада по рынку: прибылью считается только разница с рыночной ценой, так что итог не завышается. Если это закупка, письмо о которой ещё не открыто, — после импорта или ручной записи оценка заменится реальной суммой.</p>`
        + `<div class="jr-stl">${neg.sort((a, b) => a.val - b.val).map((x) => `<span class="jr-sti">${jIcon(x.id, 24)}<span>${esc(itemLabel(x.id))}<small>${jTierTxt(x.id)} · −${fmt(-x.q)} шт. × ${fmt(x.v)}</small></span><b>${jMoney(-x.val).replace(/^\+/, "")}</b></span>`).join("")}</div></details>`;
    }
    if (stockOf.some((x) => x.q > 0)) h += `<details class="jr-stock"><summary>На складе по журналу: ${stockOf.filter((x) => x.q > 0).length} ${plural(stockOf.filter((x) => x.q > 0).length, ["предмет", "предмета", "предметов"])}, ~${jMoney(stockOf.filter((x) => x.q > 0).reduce((a, x) => a + x.val, 0)).replace(/^\+/, "")} по рынку</summary><div class="jr-stl">${stockOf.filter((x) => x.q > 0).map((x) => `<span class="jr-sti">${jIcon(x.id, 24)}<span>${esc(itemLabel(x.id))}<small>${jTierTxt(x.id)} · ${fmt(x.q)} шт. × ${fmt(x.v)}</small></span><b>${jMoney(x.val).replace(/^\+/, "")}</b></span>`).join("")}</div></details>`;
    h += cash ? `<p class="dn">Итог = продажи − закупки − сборы − станок. Склад не оценивается, поэтому честная цифра — за весь цикл: от первой закупки партии до продажи последнего блока (выбери «Свои даты»). Ресурс считается одним разрезом на все тиры: блоки T6, ушедшие в T7, не продаются, и по тирам деньги не делятся. Сборы, которые не записаны, оцениваются по «Условиям»: 2,5% × (1 + перевыставления ${nf1.format(relists())}).</p>`
      : `<p class="dn">Итог = продажи − закупка − сборы − станок + изменение склада по текущим ценам рынка. Режим «Со складом» верен, только если записана вся переработка. Сборы, которые не записаны, оцениваются по «Условиям»: 2,5% × (1 + перевыставления ${nf1.format(relists())}). Если у предмета за период есть записанный сбор, оценка для него не добавляется.</p>`;
  }
  const box = $("jr-report"); box.innerHTML = h;
  chips($("jr-slices"), [["all", "Всё"], ...slices.map((k) => [k, jSliceName(k)])], (v) => v === cur, (v) => { S.j2.slice = v; save(); renderJ2Report(); });
  box.querySelectorAll("[data-jper]").forEach((b) => b.addEventListener("click", () => { S.j2.period = b.dataset.jper; save(); renderJ2Report(); }));
  box.querySelectorAll("[data-jmode]").forEach((b) => b.addEventListener("click", () => { S.j2.mode = b.dataset.jmode; S.j2.slice = "all"; save(); renderJ2Report(); }));
  box.querySelectorAll("[data-jslice]").forEach((b) => b.addEventListener("click", () => { S.j2.slice = b.dataset.jslice; save(); renderJ2Report(); }));
  const fd = $("jr-from"), td = $("jr-to");
  if (fd) fd.addEventListener("change", () => { S.j2.from = fd.value; save(); renderJ2Report(); });
  if (td) td.addEventListener("change", () => { S.j2.to = td.value; save(); renderJ2Report(); });
}

function jEntryText(e) {
  const r = jEntryText0(e);
  if (e.src === "am") r.s += e.instant ? " · в кнопку · Albion Market" : " · Albion Market";
  return r;
}
function jEntryText0(e) {
  const city = e.city ? ` · ${esc(e.city)}` : "", name = e.item ? esc(itemLabel(e.item)) : "";
  if (e.type === "buy") return { t: `${name}${city}`, s: `${e.listed ? `куплено ${fmt(e.qty)} из ${fmt(e.listed)}` : `куплено ${fmt(e.qty)}`} · ${fmt(e.price)} за шт.${e.netQty !== undefined && e.netQty !== e.qty ? ` · из них ${fmt(e.qty - e.netQty)} уже было в «Забрал»` : ""}`, m: -(e.netSpent ?? e.spent), tag: e.derived ? "оценка цены" : "" };
  if (e.type === "take") return { t: `${name}${city}`, s: `забрал ${fmt(e.qty)} из открытого заказа · ${fmt(e.price)} за шт.${e.settled ? " · закрыто письмом" : " · ждёт письма"}`, m: -e.spent, tag: e.settled ? "" : "ждёт письма" };
  if (e.type === "sell") return { t: `${name}${city}`, s: `${e.listed ? `продано ${fmt(e.qty)} из ${fmt(e.listed)}` : `продано ${fmt(e.qty)}`}${e.qty ? ` · ${fmt((e.gross - e.tax) / e.qty)} за шт. после налога` : ""}${e.listed && e.listed > e.qty ? ` · ${fmt(e.listed - e.qty)} вернулось` : ""}`, m: e.gross - e.tax };
  if (e.type === "fee" && e.kind === "station") return { t: `Станок${e.item ? ": " + name : ""}${city}`, s: "плата за переработку", m: -e.amount };
  if (e.type === "fee") return { t: `Сбор${e.item ? ": " + name : ""}${city}`, s: e.side === "sell" ? "заказ на продажу" : e.side === "buy" ? "заказ на покупку" : "плата за размещение", m: -e.amount };
  const ins = (e.ins || []).filter((x) => x.qty).map((x) => `${fmt(x.qty)} ${lc1(itemLabel(x.item))}`).join(", ");
  return { t: `${e.type === "brew" ? "Сварил" : "Переработал"}: ${fmt(e.qty)} ${lc1(name)}${city}`, s: `ушло ${ins || "—"}${e.focus ? " · с фокусом" : ""}`, m: -(e.station || 0) };
}
let jDelArm = null;
function renderJ2Feed() {
  const box = $("jr-feed"), flt = S.j2.feed;
  const list = [...L.entries].sort((a, b) => b.ts - a.ts).filter((e) => flt === "all" || (flt === "mail" ? ["buy", "sell", "take"].includes(e.type) : flt === "fee" ? e.type === "fee" : ["refine", "brew"].includes(e.type)));
  let h = `<div class="w-head"><span class="k">Записи · ${L.entries.length}</span><span class="chips" id="jr-ff"></span></div>`;
  if (!list.length) h += `<p class="w-empty">Пока пусто.</p>`;
  let day = "";
  for (const e of list.slice(0, jFeedN)) {
    const d = new Date(e.ts), dk = d.toDateString();
    if (dk !== day) { day = dk; const today = new Date().toDateString(), yest = new Date(Date.now() - 864e5).toDateString(); h += `<div class="jr-day">${dk === today ? "Сегодня" : dk === yest ? "Вчера, " + dShort(e.ts) : dShort(e.ts)}</div>`; }
    const x = jEntryText(e);
    h += `<div class="jr-e"><span class="jr-t">${d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" })}</span><span class="jr-k ${e.type}">${e.kind === "station" ? "Станок" : JT[e.type]}</span>${e.item ? jIcon(e.item, 30) : "<span></span>"}<span class="jr-d"><b>${x.t}</b><small>${x.s}</small></span>${x.tag ? `<span class="jr-tag">${x.tag}</span>` : `<span class="jr-tag0"></span>`}<span class="jr-m">${jMoneyB(x.m)}</span><button class="jr-x${jDelArm === e.id ? " arm" : ""}" type="button" data-jdel="${e.id}" title="Удалить запись">${jDelArm === e.id ? "Удалить?" : "✕"}</button></div>`;
  }
  if (list.length > jFeedN) h += `<button class="btn ghost" type="button" id="jr-more">Показать ещё ${Math.min(100, list.length - jFeedN)}</button>`;
  box.innerHTML = h;
  chips($("jr-ff"), [["all", "Все"], ["mail", "Письма"], ["fee", "Сборы"], ["prod", "Производство"]], (v) => v === flt, (v) => { S.j2.feed = v; save(); renderJ2Feed(); });
  box.querySelectorAll("[data-jdel]").forEach((b) => b.addEventListener("click", () => {
    const id = b.dataset.jdel;
    if (jDelArm !== id) { jDelArm = id; renderJ2Feed(); return; }
    jDelArm = null;
    const e = L.entries.find((x) => x.id === id);
    // письмо, закрывавшее «Забрал», при удалении снова открывает их
    if (e && e.type === "buy" && e.settles) for (const t of L.entries) if (e.settles.includes(t.id)) delete t.settled;
    if (e && e.src === "am") L.amSkip = [...new Set([...(L.amSkip || []), id])];
    L.entries = L.entries.filter((x) => x.id !== id); saveL(); renderJournal(); toast("Запись удалена");
  }));
  const more = $("jr-more"); if (more) more.addEventListener("click", () => { jFeedN += 100; renderJ2Feed(); });
}
let jFeedN = 60;

// --- форма
const jNumv = (id) => { const el = $(id); return el ? +(el.value || "").replace(/[^\d]/g, "") || 0 : 0; };
function jItemField(key, val, label = "Предмет") {
  const id = val || "";
  const recent = [...new Set([...L.entries].reverse().map((e) => e.item).filter(Boolean))].slice(0, 6);
  const sug = [...new Set([...recent, ...S.fav])].slice(0, 8);
  return `<label class="field"><span class="k">${label}</span><span class="jr-pick">${id ? jIcon(id, 26) : ""}<input class="in" list="jr-cat" id="${key}" value="${id ? esc(jLabel(id)) : ""}" placeholder="Начни вводить название" autocomplete="off"></span>`
    + (sug.length ? `<span class="jr-sugg">${sug.map((x) => `<button type="button" data-jpick="${key}" data-id="${esc(x)}">${esc(itemLabel(x))} <small>${jTierTxt(x)}</small></button>`).join("")}</span>` : "") + `</label>`;
}
const jF = { item: "", city: "", fitem: "", out: "", qty: "", ins: null };
let jClear = false;
function renderJ2Form() {
  // перерисовка формы (сменил предмет, вкладку) не должна терять уже вписанные числа; после «Записать» — очищаем
  const keepVals = {};
  if (!jClear) $("jr-form").querySelectorAll("input[inputmode=numeric]").forEach((x) => { if (x.value) keepVals[x.id] = x.value; });
  jClear = false;
  const box = $("jr-form"), j = S.j2, segB = (items, on, attr) => `<span class="seg">${items.map(([v, l]) => `<button type="button" ${attr}="${v}" aria-pressed="${on === v}">${l}</button>`).join("")}</span>`;
  const city = (cur) => `<label class="field"><span class="k">Город</span><select class="in" id="jr-city">${CITIES.map((c) => `<option${c === (cur || jF.city || "Bridgewatch") ? " selected" : ""}>${c}</option>`).join("")}</select></label>`;
  const inp = (id, label, ph = "", val = "") => `<label class="field"><span class="k">${label}</span><input class="in" id="${id}" inputmode="numeric" autocomplete="off" placeholder="${ph}" value="${val}"></label>`;
  let h = `<div class="jr-ftabs">${segB([["mail", "Письмо"], ["fee", "Сбор"], ["take", "Забрал"], ["refine", "Переработка"], ["brew", "Варка"]], j.tab, "data-jtab")}</div>`;
  if (j.tab === "mail") {
    h += `<div class="jr-row2">${segB([["buy", "Покупка"], ["sell", "Продажа"]], j.side, "data-jside")}${segB([["1", "Исполнен"], ["0", "Снят / истёк"]], j.done ? "1" : "0", "data-jdone")}</div>`
      + jItemField("jr-item", jF.item) + city();
    if (j.side === "buy") h += j.done ? `<div class="jr-row3 two">${inp("jr-q", "Купил, шт.")}${inp("jr-s", "Потратили в общей сложности")}</div>`
      : `<div class="jr-row3">${inp("jr-q", "Купил")}${inp("jr-y", "из")}${inp("jr-r", "Вернулось серебра")}</div>${inp("jr-p", "Цена заказа — если сайт посчитал не ту", "считается сама")}`;
    else h += j.done ? `<div class="jr-row3 two">${inp("jr-q", "Продал, шт.")}${inp("jr-g", "Цена (до налога) — «Цена: …» в письме")}</div>`
      : `<div class="jr-row3">${inp("jr-q", "Продал")}${inp("jr-y", "из")}${inp("jr-g", "Цена (до налога)")}</div>`;
    if (j.side === "sell") h += inp("jr-tax", "Налог — «налог: …» в письме", "4% от цены");
  } else if (j.tab === "fee") {
    const st = j.feeKind === "station";
    h += `<div class="jr-row2">${segB([["order", "За заказ"], ["station", "Станок"]], st ? "station" : "order", "data-jfk")}</div>`
      + `<label class="field big"><span class="k">${st ? "Сколько заплатил станку" : "Сколько списало"}</span><input class="in" id="jr-a" inputmode="numeric" autocomplete="off" placeholder="например, 17 199"></label>`
      + (st ? jItemField("jr-item", jF.item, "Что перерабатывал (необязательно)") + city()
          + `<p class="dn">Одной суммой за поездку — без разбивки по тирам и зачарованиям. Без предмета запишется на камень.</p>`
        : jItemField("jr-item", jF.item, "За что (необязательно)") + `<div class="jr-row2">${segB([["buy", "Заказ на покупку"], ["sell", "Заказ на продажу"]], j.side, "data-jside")}</div>` + city()
          + `<p class="dn">Число — красное в окне заказа в игре: «… (2.5% Плата за размещение)». Если у предмета за период есть записанные сборы, оценка для него не добавляется.</p>`);
  } else if (j.tab === "take") {
    h += `<p class="dn">Когда заказ на покупку ещё открыт, а купленное уже везёшь на переработку. Потом, когда придёт письмо по этому заказу, записанное здесь вычтется.</p>`
      + jItemField("jr-item", jF.item) + city() + `<div class="jr-row3 two">${inp("jr-q", "Забрал, шт.")}${inp("jr-p", "Цена заказа")}</div>`;
  } else {
    const brew = j.tab === "brew";
    h += jItemField("jr-out", jF.out, brew ? "Сварил" : "Получил") + `<div class="jr-row3 two">${inp("jr-oq", "Сколько штук", "", jF.qty)}${city()}</div>`
      + `<div class="jr-row2">${segB([["1", "С фокусом"], ["0", "Без фокуса"]], j.focus ? "1" : "0", "data-jfocus")}${brew ? segB([["brec", "Брецилиэн"], ["city", "другой город"]], j.potWhere, "data-jpw") : ""}</div>`
      + `<div class="jr-in" id="jr-ins"></div>` + inp("jr-st", "Станок, серебро", "0");
  }
  h += `<div class="jr-calc" id="jr-calc"></div><button class="btn primary block" type="button" id="jr-save">Записать</button>`;
  box.innerHTML = h;
  for (const [id, v] of Object.entries(keepVals)) { const el = box.querySelector("#" + id); if (el && !el.value) el.value = v; }
  box.querySelectorAll("[data-jtab]").forEach((b) => b.addEventListener("click", () => { j.tab = b.dataset.jtab; save(); renderJ2Form(); }));
  box.querySelectorAll("[data-jside]").forEach((b) => b.addEventListener("click", () => { j.side = b.dataset.jside; save(); renderJ2Form(); }));
  box.querySelectorAll("[data-jfk]").forEach((b) => b.addEventListener("click", () => { j.feeKind = b.dataset.jfk; save(); renderJ2Form(); }));
  box.querySelectorAll("[data-jdone]").forEach((b) => b.addEventListener("click", () => { j.done = b.dataset.jdone === "1"; save(); renderJ2Form(); }));
  box.querySelectorAll("[data-jfocus]").forEach((b) => b.addEventListener("click", () => { j.focus = b.dataset.jfocus === "1"; save(); jF.ins = null; renderJ2Form(); }));
  box.querySelectorAll("[data-jpw]").forEach((b) => b.addEventListener("click", () => { j.potWhere = b.dataset.jpw; save(); jF.ins = null; renderJ2Form(); }));
  box.querySelectorAll("[data-jpick]").forEach((b) => b.addEventListener("click", () => { const el = $(b.dataset.jpick); el.value = jLabel(b.dataset.id); el.dispatchEvent(new Event("change")); }));
  const it = $("jr-item"); if (it) it.addEventListener("change", () => { const f = jFind(it.value); jF.item = f ? f.id : ""; renderJ2Form(); });
  const ot = $("jr-out"); if (ot) ot.addEventListener("change", () => { const f = jFind(ot.value); jF.out = f ? f.id : ""; jF.ins = null; renderJ2Form(); });
  const oq = $("jr-oq"); if (oq) oq.addEventListener("change", () => { jF.qty = oq.value; jF.ins = null; jInsRender(); jCalc(); });
  const cs = $("jr-city"); if (cs) cs.addEventListener("change", () => { jF.city = cs.value; jCalc(); });
  box.querySelectorAll("input[inputmode=numeric]").forEach((x) => { x.addEventListener("input", jCalc); x.addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); jSave(); } }); });
  $("jr-save").addEventListener("click", jSave);
  if (j.tab === "refine" || j.tab === "brew") jInsRender();
  jCalc();
}
// вход переработки/варки: по рецепту и возврату — можно поправить
function jInsDefault() {
  const id = jF.out, q = +(String(jF.qty).replace(/[^\d]/g, "")) || 0; if (!id || !q) return [];
  if (S.j2.tab === "brew") {
    const rec = potRecipe(id); if (!rec) return [];
    const [r0, rf] = POT_RRR[S.j2.potWhere] || POT_RRR.brec, r = S.j2.focus ? rf : r0, crafts = q / rec[2];
    return rec[3].map(([i, n]) => ({ item: i, qty: Math.round(n * crafts * (isRareAlch(i) ? 1 : 1 - r)) }));
  }
  const p = parseId(id); if (!p || p.kind !== "mat") return [];
  const c = calcSettings(p.f), rB = c.r, r = S.j2.focus ? 1 - 1 / (1 / (1 - rB) + 0.59) : rB;
  const out = [];
  if (FAM[p.f].stone) { const m = c.mult[2] || 8; out.push({ item: rawId(p.f, p.t, 3), qty: Math.round(N[p.t] * q * (1 - r) / m) }); }
  else out.push({ item: rawId(p.f, p.t, p.e), qty: Math.round(N[p.t] * q * (1 - r)) });
  if (p.t > 2) out.push({ item: matId(p.f, p.t - 1, FAM[p.f].stone ? 0 : p.e), qty: Math.round(q * (1 - r)) });
  return out;
}
function jInsRender() {
  const box = $("jr-ins"); if (!box) return;
  if (!jF.ins) jF.ins = jInsDefault();
  const brew = S.j2.tab === "brew";
  box.innerHTML = `<span class="k">Ушло на вход — по рецепту и возврату ${brew ? "" : "(у камня — .3; выбери .1/.2 или обычный, если брал его, — количество пересчитается)"}; поправь, если вышло иначе</span>`
    + jF.ins.map((x, i) => `<div class="jr-inr"><span class="jr-pick">${x.item ? jIcon(x.item, 22) : ""}<input class="in" list="jr-cat" data-ini="${i}" value="${x.item ? esc(jLabel(x.item)) : ""}" placeholder="Предмет"></span><input class="in jr-inq" data-inq="${i}" inputmode="numeric" value="${x.qty ? fmt(x.qty) : ""}"><button type="button" class="jr-x" data-indel="${i}" title="Убрать">✕</button></div>`).join("")
    + `<button type="button" class="linkbtn" id="jr-inadd">+ ещё вход</button>`;
  box.querySelectorAll("[data-ini]").forEach((el) => el.addEventListener("change", () => {
    const f = jFind(el.value), x = jF.ins[+el.dataset.ini], was = parseId(x.item || ""), now = f ? parseId(f.id) : null;
    // камень другого зачарования того же тира: пересчитываем количество — .1/.2/.3 дают ×2/×4/×8 блоков
    if (was && now && was.kind === "raw" && now.kind === "raw" && was.f === now.f && was.t === now.t && FAM[now.f].stone && x.qty) {
      const mult = calcSettings(now.f).mult, m = (e) => (e ? mult[e - 1] || 2 ** e : 1);
      x.qty = Math.round(x.qty * m(was.e) / m(now.e));
    }
    x.item = f ? f.id : ""; jInsRender();
  }));
  box.querySelectorAll("[data-inq]").forEach((el) => el.addEventListener("input", () => { jF.ins[+el.dataset.inq].qty = +(el.value.replace(/[^\d]/g, "")) || 0; }));
  box.querySelectorAll("[data-indel]").forEach((el) => el.addEventListener("click", () => { jF.ins.splice(+el.dataset.indel, 1); jInsRender(); }));
  $("jr-inadd").addEventListener("click", () => { jF.ins.push({ item: "", qty: 0 }); jInsRender(); });
}
// расчёт по письму: что запишется
function jBuild() {
  const j = S.j2, itemId = jF.item, city = ($("jr-city") || {}).value;
  if (j.tab === "mail") {
    const q = jNumv("jr-q");
    if (!itemId) return { err: "Выбери предмет" };
    if (j.side === "buy") {
      if (j.done) { const s = jNumv("jr-s"); if (!q || !s) return { err: "Впиши количество и сумму из письма" }; return { type: "buy", item: itemId, city, qty: q, spent: s, price: s / q }; }
      const y = jNumv("jr-y"), rf = jNumv("jr-r"), pOwn = jNumv("jr-p");
      if (!y || q > y) return { err: "Впиши «купил X из Y» из письма" };
      const price = pOwn || (y > q ? rf / (y - q) : 0); if (!price) return { err: "Впиши, сколько серебра вернулось, или цену заказа" };
      return { type: "buy", item: itemId, city, qty: q, listed: y, refund: rf, price, spent: q * price, derived: !pOwn };
    }
    const g = jNumv("jr-g"), y = j.done ? 0 : jNumv("jr-y");
    if (!j.done && (!y || q > y)) return { err: "Впиши «продал X из Y» из письма" };
    if (!j.done && q === 0) return { type: "sell", item: itemId, city, qty: 0, listed: y, gross: 0, tax: 0 };
    if (!q || !g) return { err: "Впиши количество и цену до налога из письма" };
    const taxIn = jNumv("jr-tax"), tax = taxIn || Math.round(g * (+S.settings.fee >= 0.1 ? 0.08 : 0.04));
    return { type: "sell", item: itemId, city, qty: q, listed: y || undefined, gross: g, tax };
  }
  if (j.tab === "fee") {
    const a = jNumv("jr-a"); if (!a) return { err: j.feeKind === "station" ? "Впиши, сколько заплатил станку" : "Впиши сумму сбора" };
    if (j.feeKind === "station") return { type: "fee", kind: "station", amount: a, item: itemId || undefined, city };
    return { type: "fee", amount: a, item: itemId || undefined, city: itemId ? city : undefined, side: j.side };
  }
  if (j.tab === "take") { const q = jNumv("jr-q"), p = jNumv("jr-p"); if (!itemId) return { err: "Выбери предмет" }; if (!q || !p) return { err: "Впиши количество и цену заказа" }; return { type: "take", item: itemId, city, qty: q, price: p, spent: q * p }; }
  const out = jF.out, q = jNumv("jr-oq");
  if (!out || !q) return { err: "Выбери, что получил, и сколько" };
  const ins = (jF.ins || []).filter((x) => x.item && x.qty);
  return { type: j.tab, item: out, city, qty: q, ins, station: jNumv("jr-st"), focus: !!j.focus };
}
function jCalc() {
  const box = $("jr-calc"); if (!box) return;
  const e = jBuild(), kv = (k, v) => `<div class="dl"><span>${k}</span>${v}</div>`;
  if (e.err) { box.innerHTML = `<p class="dn">${e.err}</p>`; return; }
  let h = "";
  if (e.type === "buy") {
    const takes = jOpenTakes(e.item, e.city), tq = takes.reduce((a, x) => a + x.qty, 0), ts = takes.reduce((a, x) => a + x.spent, 0);
    h += kv("Цена за шт.", `<b>${e.derived ? "≈ " : ""}${fmt(e.price)}</b>${e.derived ? ` <span class="age">(${fmt(e.refund)} / ${fmt(e.listed - e.qty)} некупленных)</span>` : ""}`)
      + kv("Потрачено", `<b class="neg">${e.derived ? "≈ " : ""}−${fmt(e.spent)}</b>`)
      + kv("Сбор за размещение", `<b class="neg">≈ −${fmt((e.listed ? e.listed * e.price : e.spent) * SETUP_RATE())}</b> <span class="age">оценка, если не запишешь сам</span>`);
    if (tq) h += `<p class="dn jr-take">Из этого заказа уже записано в «Забрал»: ${fmt(tq)} шт. на ${fmt(ts)} — при записи вычтется, учтётся остаток ${fmt(Math.max(0, e.qty - tq))} шт. на ${fmt(Math.max(0, e.spent - ts))}.</p>`;
  } else if (e.type === "sell") {
    h += kv(`Налог`, `<b class="neg">−${fmt(e.tax)}</b>`) + kv("Получено", `<b class="pos">+${fmt(e.gross - e.tax)}</b>${e.qty ? ` <span class="age">${fmt((e.gross - e.tax) / e.qty)} за шт.</span>` : ""}`)
      + (e.listed && e.listed > e.qty ? kv("Не продалось, вернулось", `<b>${fmt(e.listed - e.qty)} шт.</b>`) : "");
  } else if (e.type === "fee") h += kv("Запишется", `<b class="neg">−${fmt(e.amount)}</b>`);
  else if (e.type === "take") h += kv("Запишется как покупка", `<b class="neg">−${fmt(e.spent)}</b>`);
  else h += kv("На склад", `<b>+${fmt(e.qty)} ${esc(lc1(itemLabel(e.item)))}</b>`) + (e.station ? kv("Станок", `<b class="neg">−${fmt(e.station)}</b>`) : "");
  box.innerHTML = h;
}
function jSave() {
  const e = jBuild(); if (e.err) { toast(e.err); return; }
  e.id = uid(); e.ts = Date.now();
  if (e.type === "buy") {
    const takes = jOpenTakes(e.item, e.city);
    if (takes.length) {
      const tq = takes.reduce((a, x) => a + x.qty, 0), ts = takes.reduce((a, x) => a + x.spent, 0);
      e.netQty = Math.max(0, e.qty - tq); e.netSpent = Math.max(0, e.spent - ts); e.settles = takes.map((x) => x.id);
      for (const t of takes) t.settled = e.id;
    }
  }
  L.entries.push(e); saveL();
  if (e.item) jF.city = e.city || jF.city;
  // форму очищаем, предмет и город оставляем — следующее письмо часто про то же
  if (e.type === "refine" || e.type === "brew") { jF.qty = ""; jF.ins = null; }
  toast(`Записано: ${(e.kind === "station" ? "станок" : JT[e.type].toLowerCase())}${e.item ? " — " + itemLabel(e.item) : ""}`);
  jClear = true; renderJournal();
  const first = $("jr-form").querySelector("input[inputmode=numeric]"); if (first) first.focus();
}
function renderJournal() {
  if (!$("jr-report")) return;
  if (!$("jr-cat")) { const dl = document.createElement("datalist"); dl.id = "jr-cat"; dl.innerHTML = jCatalog().map((x) => `<option value="${esc(x.label)}"></option>`).join(""); document.body.appendChild(dl); }
  renderJ2Report(); renderJ2Feed(); renderJ2Form(); renderAmNote();
  const old = $("jr-old"); if (old) old.hidden = !(J.cycles && J.cycles.length);
}
async function openJournal(force = false) {
  renderJournal();
  const ids = [...new Set(L.entries.flatMap((e) => [e.item, ...(e.ins || []).map((x) => x.item)]).filter(Boolean))];
  if (!ids.length) return;
  await ensure(ids, { history: true, force });
  if (S.view === "journal") renderJournal();
}
function exportJournal2() {
  const blob = new Blob([JSON.stringify({ app: "alb-market-tool", v: 2, exported: new Date().toISOString(), entries: L.entries, amSkip: L.amSkip || [], old: J }, null, 2)], { type: "application/json" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob);
  a.download = `albion-journal-${isoDay(new Date())}.json`; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
async function importJournal2(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data && Array.isArray(data.entries)) {
      let added = 0;
      for (const e of data.entries) { if (!e || !e.id || !JT[e.type]) continue; const i = L.entries.findIndex((x) => x.id === e.id); if (i >= 0) L.entries[i] = e; else { L.entries.push(e); added++; } }
      if (data.old && Array.isArray(data.old.cycles)) for (const cy of data.old.cycles) if (cy && cy.id && !J.cycles.some((x) => x.id === cy.id)) J.cycles.push(cy);
      saveL(); saveJ(); renderJournal(); toast(`Загружено записей: ${data.entries.length}, новых ${added}`); return;
    }
    await importJournal(file); // старый формат — в старый журнал
  } catch (e) { toast("Не получилось прочитать файл журнала"); }
}

// --- импорт из базы клиента Albion Market (client.db): письма рынка и сделки «в кнопку»
// читается в браузере через sql.js, файл никуда не отправляется; таблицу с токеном входа не трогаем
const AM_SQL = "https://cdn.jsdelivr.net/npm/sql.js@1.10.3/dist/";
let amSqlP = null;
function amSql() {
  if (!amSqlP) amSqlP = new Promise((ok, no) => {
    const sc = document.createElement("script"); sc.src = AM_SQL + "sql-wasm.js";
    sc.onload = () => window.initSqlJs({ locateFile: (f) => AM_SQL + f }).then(ok, no);
    sc.onerror = () => { amSqlP = null; no(new Error("sql.js")); };
    document.head.appendChild(sc);
  });
  return amSqlP;
}
// id рынка → город: точные известные id, иначе по первой цифре
function amCity(raw) {
  const r = String(raw || "").trim().split(/[@-]/)[0].padStart(4, "0");
  if (/^(3003|3005|3006|3013)$/.test(r)) return "Caerleon";
  if (/^(3004|3007|3008|3301)$/.test(r)) return "Martlock";
  return { 0: "Thetford", 1: "Lymhurst", 2: "Bridgewatch", 4: "Fort Sterling", 5: "Brecilien" }[r[0]] || "";
}
const amTs = (t) => { const v = Date.parse(t || ""); return isFinite(v) && v > 1.5e12 ? v : Date.now(); };
function amRows(db, sql) {
  const out = [];
  try { const st = db.prepare(sql); while (st.step()) out.push(st.getAsObject()); st.free(); } catch (e) { /* таблицы может не быть */ }
  return out;
}
// разбор базы в записи журнала; mtBuyFin=2, mtBuyExp=3, mtSellFin=1, mtSellExp=4, mtBMSell=5
function amEntries(db) {
  const taxR = +S.settings.fee >= 0.1 ? 0.08 : 0.04, res = { entries: [], unread: 0, empty: 0, players: new Set() };
  const mails = amRows(db, "SELECT Id,IsSet,ItemId,RawLocationId,PlayerName,PartialAmount,TotalAmount,Received,TotalSilver,Type,UnitSilver FROM mails WHERE Deleted=0");
  for (const m of mails) {
    if (!m.IsSet) { res.unread++; continue; }
    const item = String(m.ItemId || ""), q = +m.PartialAmount || 0, y = +m.TotalAmount || 0, unit = +m.UnitSilver || 0, tot = +m.TotalSilver || 0;
    if (!item || !q) { res.empty++; continue; }
    if (m.PlayerName) res.players.add(m.PlayerName);
    const base = { id: `am-m-${m.Id}`, src: "am", ts: amTs(m.Received), item, city: amCity(m.RawLocationId) };
    if (m.Type === 2) res.entries.push({ ...base, type: "buy", qty: q, spent: tot || Math.round(q * unit), price: (tot || q * unit) / q });
    else if (m.Type === 3) res.entries.push({ ...base, type: "buy", qty: q, listed: y || undefined, price: unit, spent: Math.round(q * unit), derived: true });
    else if (m.Type === 1 || m.Type === 4 || m.Type === 5) {
      // в письме сумма до налога; если она заметно меньше «цена × кол-во» — это уже после налога
      const full = unit * q; let gross = tot || Math.round(full), tax;
      if (m.Type === 1 && full && tot && tot < full * 0.985) { gross = Math.round(full); tax = gross - tot; } else tax = Math.round(gross * taxR);
      res.entries.push({ ...base, type: "sell", qty: q, listed: m.Type !== 1 && y ? y : undefined, gross, tax });
    }
  }
  // сделки по заказам дублируют письма — берём только «в кнопку» (Type=0): Operation 0 — купил, 1 — продал
  const trades = amRows(db, "SELECT Id,Amount,DateTime,ItemId,RawLocationId,Operation,PlayerName,Type,UnitSilver FROM trades WHERE Deleted=0 AND Type=0");
  for (const t of trades) {
    const q = +t.Amount || 0, unit = +t.UnitSilver || 0, item = String(t.ItemId || "");
    if (!q || !unit || !item) continue;
    if (t.PlayerName) res.players.add(t.PlayerName);
    const base = { id: `am-t-${t.Id}`, src: "am", instant: true, ts: amTs(t.DateTime), item, city: amCity(t.RawLocationId) };
    const sum = Math.round(q * unit);
    if (+t.Operation === 0) res.entries.push({ ...base, type: "buy", qty: q, spent: sum, price: unit });
    else res.entries.push({ ...base, type: "sell", qty: q, gross: sum, tax: Math.round(sum * taxR) });
  }
  res.entries.sort((a, b) => a.ts - b.ts);
  return res;
}
// то же письмо, уже переписанное руками: тот же тип, предмет и количество, сумма ±2%, записано в течение недели после письма
function amManualDup(e) {
  const money = (x) => (x.type === "buy" ? x.spent : x.gross);
  return L.entries.find((x) => x.src !== "am" && !x.amDup && x.type === e.type && x.item === e.item && x.qty === e.qty
    && Math.abs(money(x) - money(e)) <= Math.max(2, money(e) * 0.02) && x.ts >= e.ts - 36e5 && x.ts <= e.ts + 7 * 864e5);
}
async function importAlbionMarket(file) {
  let SQL;
  try { SQL = await amSql(); } catch (e) { toast("Не загрузился модуль чтения базы — проверь интернет и попробуй ещё раз"); return; }
  let db;
  try {
    const u = new Uint8Array(await file.arrayBuffer());
    if (new TextDecoder().decode(u.subarray(0, 15)) !== "SQLite format 3") { toast("Это не файл базы — нужен client.db из папки AlbionMarketDataClient\\data"); return; }
    if (u[18] === 2) { u[18] = 1; u[19] = 1; } // режим WAL → обычный, иначе sql.js не откроет копию
    db = new SQL.Database(u);
  } catch (e) { toast("Не получилось открыть базу"); return; }
  let r;
  try { r = amEntries(db); } finally { db.close(); }
  const have = new Set(L.entries.flatMap((e) => (e.amDup ? [e.id, e.amDup] : [e.id]))), skip = new Set(L.amSkip || []);
  let added = 0, known = 0, dups = 0;
  for (const e of r.entries) {
    if (have.has(e.id) || skip.has(e.id)) { known++; continue; }
    const d = amManualDup(e); if (d) { d.amDup = e.id; dups++; continue; }
    if (e.type === "buy" && !e.instant) {
      // письмо закрывает «Забрал» по тому же предмету и городу, записанные до письма
      const takes = jOpenTakes(e.item, e.city).filter((t) => t.ts <= e.ts + 36e5);
      if (takes.length) {
        const tq = takes.reduce((a, x) => a + x.qty, 0), ts = takes.reduce((a, x) => a + x.spent, 0);
        e.netQty = Math.max(0, e.qty - tq); e.netSpent = Math.max(0, e.spent - ts); e.settles = takes.map((x) => x.id);
        for (const t of takes) t.settled = e.id;
      }
    }
    L.entries.push(e); added++;
  }
  saveL();
  const blank = !r.entries.length && !r.unread && !r.empty;
  S.j2.amLast = { at: Date.now(), added, known, dups, unread: r.unread, blank, players: [...r.players] }; save();
  renderJournal(); openJournal();
  toast(blank ? "В базе нет ни писем, ни сделок — закрой клиент Albion Market и скопируй файл снова" : added ? `Добавлено записей: ${added}` : "Новых записей нет");
}
function renderAmNote() {
  const box = $("jr-am"); if (!box) return;
  const a = S.j2.amLast; if (!a) { box.hidden = true; return; }
  box.hidden = false;
  const parts = [`новых записей <b>${fmt(a.added)}</b>`];
  if (a.known) parts.push(`уже были ${fmt(a.known)}`);
  if (a.dups) parts.push(`совпали с переписанными вручную ${fmt(a.dups)} — пропущены`);
  if (a.blank) parts.push(`<span class="warn">в файле пусто — если клиент был открыт, последние данные остались в соседнем файле client.db-wal; закрой клиент и скопируй client.db снова</span>`);
  if (a.unread) { const n = a.unread, m10 = n % 10, m100 = n % 100, one = m10 === 1 && m100 !== 11, few = m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14); parts.push(`<span class="warn">${fmt(n)} ${one ? "письмо не открыто" : few ? "письма не открыты" : "писем не открыто"} при работающем клиенте — их суммы неизвестны, открой их в игре с клиентом и импортируй снова</span>`); }
  box.innerHTML = `Импорт из Albion Market ${dShort(a.at)}: ${parts.join(" · ")}${a.players && a.players.length > 1 ? ` · персонажи: ${a.players.map(esc).join(", ")}` : ""} <button type="button" class="jr-am-x" title="Скрыть">✕</button>`;
  box.querySelector(".jr-am-x").addEventListener("click", () => { S.j2.amLast = null; save(); box.hidden = true; });
}

// --- выкуп: количество × оценочная цена из игры − скидка, готовый текст для продавца
const BY_EN = { stone: "Stone", fiber: "Fiber", ore: "Ore", wood: "Wood", hide: "Hide" };
S.buy = { pct: 5, f: "stone", rows: [], ...(S.buy && typeof S.buy === "object" ? S.buy : {}) };
const byNum = (v) => +(String(v ?? "").replace(/[^\d.,]/g, "").replace(",", ".")) || 0;
const byRowSum = (x) => Math.floor(byNum(x.q) * byNum(x.p) * (1 - byNum(S.buy.pct) / 100));
const byId = (x) => rawId(x.f, x.t, x.e);
function byText() {
  const rows = S.buy.rows.filter((x) => byNum(x.q) && byNum(x.p));
  if (!rows.length) return "";
  const many = new Set(rows.map((x) => x.f)).size > 1;
  const lines = rows.map((x) => `${many ? BY_EN[x.f] + " " : ""}T${x.t}.${x.e} - ${byRowSum(x)} for ${byNum(x.q)} (est ${byNum(x.p)})`);
  const total = rows.reduce((a, x) => a + byRowSum(x), 0);
  return lines.join("\n") + `\n\nTotal ${total.toLocaleString("en-US")}.`;
}
function byMarket(x) {
  const id = byId(x), t = typical(id, "sell"); if (t && isFinite(t.med)) return t.med;
  const p = pickSell(id); return p ? p.price : 0;
}
function renderBuy() {
  const b = S.buy, box = $("by-in"); if (!box) return;
  if (!FAM[b.f]) b.f = "stone";
  // строки, испорченные старой версией (ресурс стал null), чиним, а не падаем
  for (const x of b.rows) { if (!FAM[x.f]) x.f = b.f; x.t = Math.min(8, Math.max(2, +x.t || 6)); x.e = Math.min(4, Math.max(0, +x.e || 0)); }
  if (!b.rows.length) b.rows.push({ f: b.f, t: 6, e: 0, q: "", p: "" });
  const sel = (cls, i, opts, cur) => `<select class="in ${cls}" data-i="${i}">${opts.map(([v, l]) => `<option value="${v}"${String(v) === String(cur) ? " selected" : ""}>${l}</option>`).join("")}</select>`;
  let h = `<div class="by-top"><label class="field"><span class="k">Скидка от оценки, %</span><input class="in" id="by-pct" inputmode="decimal" value="${esc(String(b.pct))}"></label>`
    + `<span class="k by-hint">Строка = кол-во × цена × (1 − ${nf1.format(byNum(b.pct))}%), с округлением вниз</span></div>`
    + `<div class="by-rows"><div class="by-hd"><span></span><span>Ресурс</span><span>Тир</span><span>Зач.</span><span>Кол-во</span><span>Цена (est)</span><span>Сумма</span><span></span></div>`;
  b.rows.forEach((x, i) => {
    const sum = byNum(x.q) && byNum(x.p) ? byRowSum(x) : 0, m = byMarket(x), p = byNum(x.p);
    const warn = m && p && (p > m * 1.6 || p < m / 1.6);
    h += `<div class="by-r">${icon(byId(x), 30)}`
      + sel("by-f", i, FAMS.map((f) => [f, FAM[f].rawRu]), x.f)
      + sel("by-t", i, [2, 3, 4, 5, 6, 7, 8].map((t) => [t, "T" + t]), x.t)
      + sel("by-e", i, [0, 1, 2, 3, 4].map((e) => [e, "." + e]), x.e)
      + `<input class="in by-q" data-i="${i}" inputmode="numeric" placeholder="0" value="${esc(String(x.q))}">`
      + `<span class="by-pw"><input class="in by-p" data-i="${i}" inputmode="decimal" placeholder="0" value="${esc(String(x.p))}">${m ? `<small class="${warn ? "warn" : ""}" title="Средняя цена на рынке по AODP — для проверки на опечатку">рынок ≈ ${fmt(m)}</small>` : ""}</span>`
      + `<b class="by-s">${sum ? fmt(sum) : "—"}</b>`
      + `<button type="button" class="jr-x" data-bydel="${i}" title="Убрать строку">✕</button></div>`;
  });
  h += `</div><div class="by-act"><button type="button" class="btn ghost" id="by-add">+ строка</button><button type="button" class="btn ghost" id="by-clear">Очистить</button></div>`;
  box.innerHTML = h;
  renderBuyOut();
  const upd = (el, k, num) => el.addEventListener(num ? "input" : "change", () => {
    const x = b.rows[+el.dataset.i]; x[k] = num || k === "f" ? el.value : +el.value; if (k === "f") b.f = el.value; save();
    if (num) { const s = byNum(x.q) && byNum(x.p) ? byRowSum(x) : 0; el.closest(".by-r").querySelector(".by-s").textContent = s ? fmt(s) : "—"; renderBuyOut(); }
    else { renderBuy(); ensure([byId(x)], { history: true }).then(() => { if (S.view === "buy") renderBuy(); }); }
  });
  box.querySelectorAll(".by-f").forEach((el) => upd(el, "f")); box.querySelectorAll(".by-t").forEach((el) => upd(el, "t")); box.querySelectorAll(".by-e").forEach((el) => upd(el, "e"));
  box.querySelectorAll(".by-q").forEach((el) => upd(el, "q", true)); box.querySelectorAll(".by-p").forEach((el) => upd(el, "p", true));
  // Enter в цене — новая строка с тем же ресурсом и тиром
  box.querySelectorAll(".by-p").forEach((el) => el.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return; e.preventDefault();
    const i = +el.dataset.i;
    if (i === b.rows.length - 1) { const x = b.rows[i]; b.rows.push({ f: x.f, t: x.t, e: Math.min(4, x.e + 1), q: "", p: "" }); save(); renderBuy(); }
    const nx = box.querySelector(`.by-q[data-i="${i + 1}"]`); if (nx) nx.focus();
  }));
  box.querySelectorAll("[data-bydel]").forEach((el) => el.addEventListener("click", () => { b.rows.splice(+el.dataset.bydel, 1); save(); renderBuy(); }));
  $("by-add").addEventListener("click", () => { const x = b.rows[b.rows.length - 1] || { f: b.f, t: 6, e: -1 }; b.rows.push({ f: x.f, t: x.t, e: Math.min(4, x.e + 1), q: "", p: "" }); save(); renderBuy(); const q = box.querySelector(`.by-q[data-i="${b.rows.length - 1}"]`); if (q) q.focus(); });
  $("by-clear").addEventListener("click", () => { b.rows = []; save(); renderBuy(); });
  $("by-pct").addEventListener("input", (e) => { b.pct = e.target.value; save(); box.querySelectorAll(".by-r").forEach((r, i) => { const x = b.rows[i], s = byNum(x.q) && byNum(x.p) ? byRowSum(x) : 0; r.querySelector(".by-s").textContent = s ? fmt(s) : "—"; }); box.querySelector(".by-hint").textContent = `Строка = кол-во × цена × (1 − ${nf1.format(byNum(b.pct))}%), с округлением вниз`; renderBuyOut(); });
}
function renderBuyOut() {
  const box = $("by-out"); if (!box) return;
  const t = byText(), rows = S.buy.rows.filter((x) => byNum(x.q) && byNum(x.p));
  const total = rows.reduce((a, x) => a + byRowSum(x), 0), full = rows.reduce((a, x) => a + byNum(x.q) * byNum(x.p), 0);
  box.innerHTML = `<div class="w-head"><span class="k">Текст для продавца</span></div>`
    + (t ? `<pre class="by-txt" id="by-txt">${esc(t)}</pre><div class="by-tot"><span class="k">Итого</span><b>${fmt(total)}</b><small>по оценке ${fmt(full)} · скидка ${fmt(full - total)}</small></div><button type="button" class="btn primary block" id="by-copy">Скопировать</button>`
      : `<p class="w-empty">Впиши количество и цену хотя бы в одной строке.</p>`);
  const c = $("by-copy");
  if (c) c.addEventListener("click", async () => { try { await navigator.clipboard.writeText(t); toast("Скопировано"); } catch (e) { window.prompt("Скопируй текст:", t); } });
}
async function openBuy() {
  renderBuy();
  const ids = [...new Set(S.buy.rows.map(byId))]; if (!ids.length) return;
  await ensure(ids, { history: true });
  if (S.view === "buy") renderBuy();
}

// --- Чёрный рынок: перепродажа. Купить вещь «в кнопку» в городе и сдать в заказ Чёрного рынка (Карлеон).
// Данные — отдельный кэш: позиций тысячи, у каждой 5 качеств, обычный кэш сайта под это не рассчитан
const BM_Q = ["", "обычное", "хорошее", "выдающееся", "превосходное", "шедевр"];
const BM_SECS = ["Всё", "Оружие", "Броня", "Левая рука", "Сумки и плащи"];
S.bm = { sec: "Всё", groups: ["Кожаная броня"], tiers: [6, 7, 8], enchs: [0, 1, 2], from: ["Brecilien", "Caerleon"], age: 6, minP: 5000, ...(S.bm && typeof S.bm === "object" ? S.bm : {}) };
// один раз переводим на режим «Всё»: сначала узнать, что вообще выгодно, а уже потом сужать
if (!S.bm.sort) { S.bm.sort = "p"; S.bm.dir = -1; S.bm.minM = 0; S.bm.minV = 0; }
if (!S.bm.v2) { S.bm.sec = "Всё"; S.bm.tiers = [4, 5, 6, 7, 8]; S.bm.enchs = [0, 1, 2, 3]; S.bm.v2 = true; }
let bmData = {}, bmHist = {}, bmBusy = false, bmQueued = false, bmTimer = 0; // bmData: id → { at, rows }, по серверу
const bmGroups = (sec) => [...new Set(BM_CAT.filter((c) => sec === "Всё" || c[3] === sec).map((c) => c[2]))];
const bmGroupOf = (id) => { const m = /^T\d_(.+?)(?:@\d)?$/.exec(id), c = m && BM_CAT.find((x) => x[0] === m[1]); return c ? c[2] : ""; };
const bmName = (id) => { const m = /^T(\d)_(.+?)(?:@(\d))?$/.exec(id), c = m && BM_CAT.find((x) => x[0] === m[2]); return c ? c[1] : id; };
const bmTE = (id) => { const m = /^T(\d)_.+?(?:@(\d))?$/.exec(id); return m ? `T${m[1]}.${m[2] || 0}` : ""; };
const bmIcon = (id, q, sz = 40) => `<img class="bm-ic" width="${sz}" height="${sz}" loading="lazy" alt="" src="https://render.albiononline.com/v1/item/${encodeURIComponent(id)}.png?size=64&quality=${q || 1}">`;
const bmTax = () => (+S.settings.fee >= 0.1 ? 0.08 : 0.04);
function bmIds() {
  const b = S.bm, out = [];
  const all = b.sec === "Всё";
  for (const c of BM_CAT) if (all || b.groups.includes(c[2])) for (const t of c[4]) if (b.tiers.includes(t)) for (const e of b.enchs) out.push(`T${t}_${c[0]}${e ? "@" + e : ""}`);
  return out;
}
// грузим только то, чего нет или что старше 10 минут; force — перегрузить всё выбранное
async function bmLoad(force) {
  if (bmBusy) { bmQueued = true; return; }
  const srv = S.settings.server, ids = bmIds();
  const need = ids.filter((id) => { const d = bmData[srv + "|" + id]; return force || !d || Date.now() - d.at > 10 * 6e4; });
  if (!need.length) { renderBm(); return; }
  bmBusy = true;
  const note = $("bm-note"), say = (t) => { if (note) note.textContent = t; };
  const now = Date.now(), fresh = (d) => d && !d.startsWith("0001") && now - Date.parse(d + "Z") < 24 * 36e5;
  // AODP режет частые запросы — на 429 ждём и повторяем
  const get = async (url) => {
    for (let k = 0; k < 4; k++) {
      const x = await fetch(url);
      if (x.status === 429) { await new Promise((r) => setTimeout(r, 4000 * (k + 1))); continue; }
      if (!x.ok) throw new Error(x.status);
      return x.json();
    }
    throw new Error("429");
  };
  let fail = false;
  try {
    // шаг 1: только заказы Чёрного рынка — по ним видно, на что вообще есть спрос
    const bmRowsBy = {};
    for (let i = 0; i < need.length; i += 100) {
      say(`Смотрю заказы Чёрного рынка: ${fmt(i)} из ${fmt(need.length)} позиций…`);
      const part = need.slice(i, i + 100);
      const r = await get(`${base()}/api/v2/stats/prices/${part.join(",")}.json?locations=Black%20Market`);
      for (const x of r) if (x.buy_price_max > 0) (bmRowsBy[x.item_id] = bmRowsBy[x.item_id] || []).push(x);
    }
    // шаг 2: цены в городах — только для вещей со свежим заказом ЧР
    const cand = need.filter((id) => (bmRowsBy[id] || []).some((x) => fresh(x.buy_price_max_date)));
    for (const id of need) if (!cand.includes(id)) bmData[srv + "|" + id] = { at: Date.now(), rows: bmRowsBy[id] || [] };
    const locs = encodeURIComponent(CITIES.join(","));
    for (let i = 0; i < cand.length; i += 60) {
      say(`Сверяю с ценами в городах: ${fmt(i)} из ${fmt(cand.length)} вещей со спросом на Чёрном рынке…`);
      const part = cand.slice(i, i + 60);
      const r = await get(`${base()}/api/v2/stats/prices/${part.join(",")}.json?locations=${locs}`);
      const got = {}; for (const x of r) if (x.sell_price_min > 0) (got[x.item_id] = got[x.item_id] || []).push(x);
      for (const id of part) bmData[srv + "|" + id] = { at: Date.now(), rows: [...(bmRowsBy[id] || []), ...(got[id] || [])] };
    }
  } catch (e) { fail = true; }
  bmBusy = false;
  if (bmQueued) { bmQueued = false; bmLoad(false); return; }
  renderBm();
  if (fail) say("Не удалось загрузить часть цен — сервер данных не ответил или ограничил запросы. Нажми «Обновить цены» через минуту.");
}
// любое изменение выбора — догрузить недостающее, но не на каждый клик подряд
function bmSchedule() { clearTimeout(bmTimer); bmTimer = setTimeout(() => bmLoad(false), 500); }
function bmRows() {
  const b = S.bm, now = Date.now(), A = +b.age || 6, tax = bmTax(), out = [];
  const age = (d) => (!d || d.startsWith("0001") ? Infinity : (now - Date.parse(d + "Z")) / 36e5);
  const srv = S.settings.server;
  for (const id of bmIds()) {
    const d = bmData[srv + "|" + id]; if (!d) continue; const arr = d.rows;
    for (const o of arr) {
      if (o.city !== "Black Market" || !(o.buy_price_max > 0)) continue;
      const aB = age(o.buy_price_max_date); if (aB > A) continue;
      let best = null;
      for (const x of arr) {
        if (x.city === "Black Market" || !b.from.includes(x.city) || !(x.sell_price_min > 0) || x.quality < o.quality) continue;
        const aS = age(x.sell_price_min_date); if (aS > A) continue;
        if (!best || x.sell_price_min < best.p) best = { p: x.sell_price_min, c: x.city, q: x.quality, a: aS };
      }
      if (!best) continue;
      const profit = o.buy_price_max * (1 - tax) - best.p;
      if (profit < (+b.minP || 0)) continue;
      out.push({ id, q: o.quality, bm: o.buy_price_max, aB, buy: best, profit, pct: profit / best.p });
    }
  }
  return out.sort((x, y) => y.profit - x.profit);
}
async function bmLoadHist(rows) {
  const need = [...new Set(rows.map((r) => r.id))].slice(0, 600).filter((id) => !bmHist[id]);
  if (!need.length) return;
  const now = Date.now();
  for (let i = 0; i < need.length; i += 40) {
    const part = need.slice(i, i + 40);
    try {
      let r = null;
      for (let k = 0; k < 3 && !r; k++) { const x = await fetch(`${base()}/api/v2/stats/history/${part.join(",")}.json?locations=Black%20Market&time-scale=24`); if (x.status === 429) { await new Promise((res) => setTimeout(res, 4000 * (k + 1))); continue; } r = await x.json(); }
      if (!r) throw new Error("429");
      for (const id of part) bmHist[id] = {};
      for (const x of r) {
        const L = x.data.filter((q) => { const a = now - Date.parse(q.timestamp + "Z"); return a > 864e5 && a < 8 * 864e5; });
        bmHist[x.item_id][x.quality] = L.reduce((a, q) => a + q.item_count, 0) / 7;
      }
    } catch (e) { for (const id of part) bmHist[id] = bmHist[id] || {}; }
  }
  if (S.view === "bm") renderBm(true);
}
function renderBmCtrl() {
  const b = S.bm, box = $("bm-ctrl"); if (!box) return;
  const seg = (items, cur, attr) => `<span class="seg">${items.map(([v, l]) => `<button type="button" ${attr}="${v}" aria-pressed="${String(cur) === String(v)}">${l}</button>`).join("")}</span>`;
  box.innerHTML = `<div class="bm-f"><span class="fsum">Раздел</span>${seg(BM_SECS.map((x) => [x, x]), b.sec, "data-bsec")}</div>`
    + (b.sec === "Всё" ? "" : `<div class="bm-f"><span class="fsum">Группы</span><span class="chips" id="bm-groups"></span></div>`)
    + (b.sec !== "Всё" && b.groups.some((g) => !bmGroups(b.sec).includes(g)) ? `<div class="bm-f bm-other"><span class="fsum">Ещё выбрано</span>${b.groups.filter((g) => !bmGroups(b.sec).includes(g)).map((g) => `<button type="button" class="bm-x" data-bgx="${esc(g)}" title="Убрать">${esc(g)} ✕</button>`).join("")}</div>` : "")
    + `<div class="bm-f"><span class="fsum">Тир</span><span class="chips tier-chips" id="bm-tiers"></span><span class="fsum">Зачарование</span><span class="chips" id="bm-enchs"></span></div>`
    + `<div class="bm-f"><span class="fsum">Покупаю в</span><span class="chips" id="bm-from"></span></div>`
    + `<div class="bm-f"><span class="fsum" title="Обе цены — и в городе, и у Чёрного рынка — не старше этого">Цены не старше</span>${seg([[2, "2 ч"], [4, "4 ч"], [6, "6 ч"], [12, "12 ч"], [24, "сутки"]], b.age, "data-bage")}`
    + `<label class="bm-min"><span class="fsum">Прибыль от</span><input class="in" id="bm-minp" inputmode="numeric" value="${fmt(+b.minP || 0)}"></label>`
    + `<label class="bm-min"><span class="fsum">Маржа от, %</span><input class="in sm" id="bm-minm" inputmode="numeric" value="${+b.minM || 0}"></label>`
    + `<label class="bm-min"><span class="fsum" title="Сколько вещей этого качества Чёрный рынок покупает в день — в среднем за неделю">ЧР берёт от, в день</span><input class="in sm" id="bm-minv" inputmode="numeric" value="${+b.minV || 0}"></label>`
    + `</div><div class="bm-f mob"><span class="fsum">Сортировка</span>${seg([["p", "прибыль"], ["m", "маржа"], ["v", "в день"]], b.sort || "p", "data-bsortm")}`
    + `<button class="btn ghost" type="button" id="bm-go" title="Перезагрузить цены всех выбранных позиций с сервера">Обновить цены</button></div>`;
  const grs = bmGroups(b.sec);
  if ($("bm-groups")) chips($("bm-groups"), grs.map((g) => [g, g]), (v) => b.groups.includes(v), (v) => { b.groups = b.groups.includes(v) ? b.groups.filter((x) => x !== v) : [...b.groups, v]; save(); renderBmCtrl(); renderBm(); bmSchedule(); });
  chips($("bm-tiers"), [4, 5, 6, 7, 8].map((t) => [t, "T" + t]), (v) => b.tiers.includes(v), (v) => { b.tiers = toggleIn(b.tiers, v, [4, 5, 6, 7, 8]); save(); renderBmCtrl(); renderBm(); bmSchedule(); }, (v) => tierCls(v));
  chips($("bm-enchs"), [0, 1, 2, 3, 4].map((e) => [e, "." + e]), (v) => b.enchs.includes(v), (v) => { b.enchs = toggleIn(b.enchs, v, [0, 1, 2, 3, 4]); save(); renderBmCtrl(); renderBm(); bmSchedule(); });
  chips($("bm-from"), CITIES.map((c) => [c, c]), (v) => b.from.includes(v), (v) => { b.from = toggleIn(b.from, v, CITIES); save(); renderBmCtrl(); renderBm(); });
  box.querySelectorAll("[data-bgx]").forEach((x) => x.addEventListener("click", () => { b.groups = b.groups.filter((g) => g !== x.dataset.bgx); save(); renderBmCtrl(); renderBm(); }));
  box.querySelectorAll("[data-bsec]").forEach((x) => x.addEventListener("click", () => { b.sec = x.dataset.bsec; save(); renderBmCtrl(); renderBm(); bmSchedule(); }));
  box.querySelectorAll("[data-bage]").forEach((x) => x.addEventListener("click", () => { b.age = +x.dataset.bage; save(); renderBmCtrl(); renderBm(); }));
  box.querySelectorAll("[data-bsortm]").forEach((x) => x.addEventListener("click", () => { b.sort = x.dataset.bsortm; b.dir = -1; save(); renderBmCtrl(); renderBm(true); }));
  $("bm-minm").addEventListener("change", (e) => { b.minM = +e.target.value.replace(/[^\d]/g, "") || 0; save(); renderBmCtrl(); renderBm(true); });
  $("bm-minv").addEventListener("change", (e) => { b.minV = +e.target.value.replace(/[^\d]/g, "") || 0; save(); renderBmCtrl(); renderBm(true); });
  $("bm-minp").addEventListener("change", (e) => { b.minP = +e.target.value.replace(/[^\d]/g, "") || 0; save(); renderBmCtrl(); renderBm(); });
  $("bm-go").addEventListener("click", () => bmLoad(true));
  const n = bmIds().length;
  $("bm-go").disabled = !n;
  $("bm-go").textContent = n ? `Обновить цены · ${fmt(n)} поз.` : "Выбери группы";
}
function renderBm(fromHist = false) {
  const tbl = $("bm-table"), cards = $("bm-cards"); if (!tbl) return;
  const ids = bmIds(), srv = S.settings.server, loaded = ids.filter((id) => bmData[srv + "|" + id]);
  if (!ids.length || !loaded.length) {
    const t = !ids.length ? "Выбери хотя бы одну группу." : "Загружаю цены выбранных позиций…";
    tbl.innerHTML = `<tbody><tr><td class="msg">${t}</td></tr></tbody>`; cards.innerHTML = `<div class="panel card"><span class="k">${t}</span></div>`; return;
  }
  const all = bmRows(), tax = bmTax(), b = S.bm;
  if (!fromHist) bmLoadHist(all);
  const vol = (r) => { const h = bmHist[r.id]; return h ? h[r.q] || 0 : NaN; };
  // объём ещё не подгружен — строку не прячем, пока не узнаем
  const rows = all.filter((r) => r.pct * 100 >= (+b.minM || 0) && (!(+b.minV) || !isFinite(vol(r)) || vol(r) >= +b.minV));
  const key = { p: (r) => r.profit, m: (r) => r.pct, v: (r) => (isFinite(vol(r)) ? vol(r) : -1) }[b.sort] || ((r) => r.profit), dir = b.dir || -1;
  rows.sort((x, y) => dir * (key(x) - key(y)) || y.profit - x.profit);
  const ageS = (a) => `<span class="age${isFreshH(a) ? " fresh" : ""}">${fmtAge(a)}</span>`;
  const sh = (k, label, tip) => { const on = b.sort === k; return `<th scope="col" aria-sort="${on ? (dir < 0 ? "descending" : "ascending") : "none"}"><button type="button" class="sorth${on ? " on" : ""}" data-bsort="${k}" title="${tip}">${label}<span class="arr" aria-hidden="true">${on ? (dir < 0 ? "↓" : "↑") : "↕"}</span></button></th>`; };
  const head = `<thead><tr><th scope="col">Вещь</th><th scope="col">Купить</th><th scope="col">Чёрный рынок платит</th>${sh("p", "Прибыль за 1 шт.", "Цена ЧР минус налог минус цена покупки")}${sh("m", "Маржа", "Прибыль к цене покупки")}${sh("v", "ЧР берёт в день", "Сколько вещей этого качества Чёрный рынок купил за день — в среднем за неделю")}</tr></thead>`;
  let h = head + "<tbody>", m = "";
  if (!rows.length) {
    const t = all.length ? `Связки есть (${fmt(all.length)}), но под фильтры «Маржа от» и «ЧР берёт от» ни одна не подходит.` : `Связок с прибылью от ${fmt(+S.bm.minP || 0)} и ценами не старше ${fmtAge(+S.bm.age)} не нашлось. Попробуй другие группы, города или срок свежести.`;
    h += `<tr><td class="msg" colspan="6">${t}</td></tr>`; m = `<div class="panel card"><span class="k">${t}</span></div>`;
  }
  for (const r of rows.slice(0, 150)) {
    const v = vol(r), qNote = r.buy.q > r.q ? ` <small class="bm-qn" title="Дешевле всего вещь лучшего качества — Чёрный рынок примет её в заказ на худшее">берёшь «${BM_Q[r.buy.q]}»</small>` : "";
    const name = `<div class="item">${bmIcon(r.id, r.q, 36)}<div class="iname"><b>${esc(bmName(r.id))}</b><small>${esc(bmGroupOf(r.id))} · ${bmTE(r.id)} · ${BM_Q[r.q]}${qNote}</small></div></div>`;
    const buy = `${cityHtml(r.buy.c)} <b>${fmt(r.buy.p)}</b> ${ageS(r.buy.a)}`;
    const bm = `<b>${fmt(r.bm)}</b> ${ageS(r.aB)}`;
    const pr = `<b class="pos">+${fmt(r.profit)}</b>`, mg = `<b class="pos">${nf0.format(r.pct * 100)}%</b>`;
    const vv = isFinite(v) ? (v >= 1 ? `~${nf0.format(v)}` : v > 0 ? "<1" : `<span class="empty">0</span>`) : `<span class="empty">…</span>`;
    h += `<tr><td>${name}</td><td>${buy}</td><td>${bm}</td><td>${pr}</td><td>${mg}</td><td>${vv}</td></tr>`;
    m += `<section class="panel card"><div class="card-h">${bmIcon(r.id, r.q, 42)}<div class="iname"><b>${esc(bmName(r.id))}</b><small>${esc(bmGroupOf(r.id))} · ${bmTE(r.id)} · ${BM_Q[r.q]}${qNote}</small></div><b class="pos" style="font-size:18px">+${fmt(r.profit)}<small class="age"> ${nf0.format(r.pct * 100)}%</small></b></div>`
      + `<div class="m-line"><span class="k">Купить</span>${buy}</div><div class="m-line"><span class="k">ЧР платит</span>${bm}</div><div class="m-line"><span class="k">ЧР берёт в день</span><b>${vv}</b></div></section>`;
  }
  tbl.innerHTML = h + "</tbody>"; cards.innerHTML = m;
  tbl.querySelectorAll("[data-bsort]").forEach((x) => x.addEventListener("click", () => { const k = x.dataset.bsort; if (b.sort === k) b.dir = -(b.dir || -1); else { b.sort = k; b.dir = -1; } save(); renderBm(true); }));
  const note = $("bm-note");
  if (note) note.textContent = `${rows.length ? `Связок: ${fmt(rows.length)}${all.length > rows.length ? ` из ${fmt(all.length)}` : ""}${rows.length > 150 ? " (показаны первые 150)" : ""}. ` : ""}Прибыль = цена Чёрного рынка − налог ${nf0.format(tax * 100)}% − цена покупки «в кнопку». Сколько штук лежит по этой цене и сколько осталось в заказе ЧР, сервер не знает — проверяй в игре. Цены загружены ${fmtAge((Date.now() - Math.min(...loaded.map((id) => bmData[srv + "|" + id].at))) / 36e5)} назад${loaded.length < ids.length ? ` · ещё грузится ${fmt(ids.length - loaded.length)} поз.` : ""}.`;
}
function openBm(force) { renderBmCtrl(); renderBm(); bmLoad(!!force); }

// ---------- вкладка «Дороги»: поиск зоны ----------
// ZONES (zones.js): [название, тип, тир, соседи, у дорог — [данжи соло, групповые, элитные, ресурсы]]
const ZT = {
  BLUE: ["Синяя зона", "blue"], YELLOW: ["Жёлтая зона", "yellow"], RED: ["Красная зона", "red"],
  CITY: ["Королевский город", "blue"], CAERLEON: ["Карлеон", "red"], BRECILIEN: ["Бресилиен", "black"], PORTAL: ["Портал-город Внешних земель", "black"], REST: ["Город Внешних земель", "black"],
  PSG_SAFEAREA: ["Подземный проход", "blue"], PSG_YELLOW: ["Подземный проход", "yellow"], PSG_RED: ["Подземный проход", "red"], PSG_BLACK: ["Подземный проход", "black"],
  ROYAL: ["Дорога Авалона → королевские зоны", "road"], ROYAL_RED: ["Дорога Авалона → красные зоны", "road"],
  BLACK_LOW: ["Дорога Авалона → Внешние земли (ближние)", "road"], BLACK_MEDIUM: ["Дорога Авалона → Внешние земли (средние)", "road"], BLACK_HIGH: ["Дорога Авалона → Внешние земли (дальние)", "road"],
  LOW: ["Дорога Авалона, 2-й слой", "road"], MEDIUM: ["Дорога Авалона, 2-й слой", "road"], HIGH: ["Дорога Авалона, 2-й слой", "road"],
  DEEP: ["Глубокая дорога Авалона", "road"], DEEP_RAID: ["Рейдовый хаб Авалона", "road"], HIDEOUT: ["Узловая дорога Авалона", "road"], HIDEOUT_DEEP: ["Глубокая узловая дорога", "road"],
};
for (let n = 1; n <= 6; n++) ZT["BLACK" + n] = [`Чёрная зона, уровень ${n}`, "black"];
const ROAD_OUT = { red: "в красные королевские зоны", yellow: "в жёлтые королевские зоны", blue: "в синие королевские зоны", black1: "в чёрные зоны (ближние)", black2: "в чёрные зоны (средние)", black3: "в чёрные зоны (дальние)", road: "в другие дороги Авалона", none: "портал не открывается" };
const ROAD_RES = { O: "руда", W: "дерево", F: "волокно", H: "шкуры", S: "камень" };
const zType = (z) => ZT[z[1]] || [z[1], "black"];
const isRoad = (z) => !!ROAD_RULES[z[1]];
const zHidden = (z) => /^PSG-\d/.test(z[0]);
const zNorm = (s) => s.toLowerCase().replace(/ё/g, "е").replace(/[\s'’`\-]+/g, "");
const Z_RU = { "карлеон": "Caerleon", "бресилиен": "Brecilien", "брецилиэн": "Brecilien", "мартлок": "Martlock", "тетфорд": "Thetford", "бриджвотч": "Bridgewatch", "бриджуотч": "Bridgewatch", "лимхерст": "Lymhurst", "фортстерлинг": "Fort Sterling" };
let zNames = null;
function zSearch(q) {
  if (!zNames) zNames = ZONES.map((z) => zNorm(z[0]));
  let n = zNorm(q); if (!n) return [];
  for (const [ru, en] of Object.entries(Z_RU)) if (ru.startsWith(n) && n.length >= 3) n = zNorm(en);
  const out = [];
  ZONES.forEach((z, i) => {
    if (zHidden(z)) return;
    const s = zNames[i]; let sc = -1;
    const at = s.indexOf(n);
    if (at >= 0) sc = (s === n ? 0 : at === 0 ? 1 : 2) * 100 + at;
    else {
      // буквы по порядку с пропусками — как в Roadinator
      let k = 0, gaps = 0, last = -1;
      for (let j = 0; j < s.length && k < n.length; j++) if (s[j] === n[k]) { if (last >= 0) gaps += j - last - 1; last = j; k++; }
      if (k === n.length) sc = 300 + gaps;
      else if (n.length >= 5) { const d = zEdit(n, s.slice(0, n.length + 1)); if (d <= Math.floor(n.length / 5)) sc = 600 + d * 10; }
    }
    if (sc >= 0) out.push([sc + (isRoad(z) ? 0 : 0.5), i]);
  });
  return out.sort((a, b) => a[0] - b[0]).slice(0, 8).map((x) => x[1]);
}
// опечатки: расстояние Левенштейна (по длине запроса)
function zEdit(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return Math.min(...prev);
}
// кратчайший путь до Карлеона по постоянным переходам; при равной длине — меньше красных и чёрных зон
let zPath = null;
function zToCaerleon() {
  if (zPath) return zPath;
  const start = ZONES.findIndex((z) => z[1] === "CAERLEON"), n = ZONES.length;
  const dist = new Array(n).fill(Infinity), prev = new Array(n).fill(-1), done = new Array(n).fill(false);
  const pvp = (z) => /RED|BLACK|CAERLEON/.test(z[1]) ? 1 : 0;
  dist[start] = 0;
  for (;;) {
    let u = -1; for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (u < 0 || dist[i] < dist[u])) u = i;
    if (u < 0) break; done[u] = true;
    for (const v of ZONES[u][3]) { const d = dist[u] + 1000 + pvp(ZONES[v]); if (d < dist[v]) { dist[v] = d; prev[v] = u; } }
  }
  return (zPath = { dist, prev });
}
const zBadge = (z) => { const [lbl, cls] = zType(z); return `<span class="zb z-${cls}">${esc(lbl)}</span>`; };
const zLink = (i) => { const z = ZONES[i]; return `<button type="button" class="zl z-${zType(z)[1]}" data-zone="${i}">${esc(z[0])}</button>`; };
function roadCard(i) {
  const z = ZONES[i], kv = (k, v) => `<div class="dl"><span>${k}</span><b>${v}</b></div>`;
  let h = `<div class="panel road-card"><div class="rc-head"><div><h2>${esc(z[0])}</h2><div class="rc-sub">${zBadge(z)}${z[2] > 1 ? `<span class="zt">T${z[2]}</span>` : ""}</div></div>`
    + `<button type="button" class="btn ghost" data-zcopy="${esc(z[0])}">Скопировать название</button></div><div class="det-grid rc-grid">`;
  if (isRoad(z)) {
    const r = ROAD_RULES[z[1]], outN = Math.round(r.n * (1 - r.inc));
    const outs = Object.entries(r.out).sort((a, b) => (a[0] === "none") - (b[0] === "none") || b[1] - a[1]);
    h += `<div class="det-b"><h4>Куда ведут порталы</h4>`
      + (outs.length ? `<p class="dn">Всего порталов: ${r.n}. ${r.inc ? `Примерно ${r.n - outN} — входы из других зон (куда ведут, решает та сторона), ~${outN} — свои выходы.` : "Все — свои выходы."} Куда ведёт каждый свой выход:</p>`
        + outs.map(([k, v]) => `<div class="rc-bar"><span>${ROAD_OUT[k]}</span><i style="--w:${Math.round(v * 100)}%" class="b-${k.replace(/\d/, "")}"></i><b>${nf0.format(v * 100)}%</b></div>`).join("")
        : `<p class="dn">Своих выходов нет: сюда только приходят рейдовые порталы из других дорог (до ${ROAD_META.kinds.RAID[0]} проходов).</p>`)
      + (r.out.red ? `<p class="dn">Красная зона выпадает любая из ${ZONES.filter((x) => x[1] === "RED").length} — выйдя, найди её здесь в поиске: будет видно, сколько до Карлеона.</p>` : "")
      + `</div>`;
    const [ds, dg, de, res] = z[4] || [0, 0, 0, ""], [lo, hi] = ROAD_META.life;
    h += `<div class="det-b"><h4>Что в зоне</h4>`
      + kv("Соло-данжи", ds || "—") + kv("Групповые данжи", dg || "—") + (de ? kv("Элитные данжи", de) : "")
      + kv("Ресурсы", res ? res.split("").map((c) => ROAD_RES[c]).join(", ") : "—")
      + `<p class="dn">Порталы живут ${lo / 3600}–${hi / 3600} ч, за час до закрытия игра предупреждает. Пропускная способность: соло — ${ROAD_META.kinds.SOLO[0]} проходов, +1 за ${ROAD_META.kinds.SOLO[1] / 60} мин; групповой — ${ROAD_META.kinds.GROUP[0]}, +1 за ${ROAD_META.kinds.GROUP[1] / 60} мин; рейдовый — ${ROAD_META.kinds.RAID[0]}, +1 за ${ROAD_META.kinds.RAID[1] / 60} мин.</p></div>`;
  } else {
    const { dist, prev } = zToCaerleon();
    h += `<div class="det-b rc-path"><h4>До Карлеона</h4>`;
    if (z[1] === "CAERLEON") h += `<p class="dn">Это сам Карлеон.</p>`;
    else if (!isFinite(dist[i])) h += `<p class="dn">${z[1] === "BRECILIEN" ? "Из Бресилиена постоянной дороги нет: наружу — через Туманы, а их выходы меняются. Выйдешь из Тумана — найди зону здесь." : "Постоянными переходами с Карлеоном не связана — только через порталы (Авалон, Туманы, города-порталы)."}</p>`;
    else {
      const path = []; for (let x = i; x >= 0; x = prev[x]) path.push(x);
      const steps = path.length - 1, pvp = path.slice(0, -1).filter((x) => /RED|BLACK/.test(ZONES[x][1])).length;
      h += `<div class="rc-big"><b>${steps}</b><span>${plural(steps, ["переход", "перехода", "переходов"])}${pvp ? ` · ${pvp} ${plural(pvp, ["зона", "зоны", "зон"])} с полным лутом` : ""}</span></div>`
        + `<div class="rc-steps">${path.map(zLink).join(`<span class="rc-arr" aria-hidden="true">→</span>`)}</div>`
        + `<p class="dn">Кратчайший путь по постоянным переходам между зонами; при равной длине — где меньше красных и чёрных зон. Порталы Авалона и Туманов не учтены.</p>`;
    }
    h += `</div>`;
    if (z[3].length) h += `<div class="det-b"><h4>Соседние зоны</h4><div class="rc-steps rc-nb">${[...z[3]].sort((a, b) => zToCaerleon().dist[a] - zToCaerleon().dist[b]).map(zLink).join("")}</div></div>`;
  }
  return h + `</div></div>`;
}
let roadSel = -1, roadHits = [];
function roadPick(i) {
  roadSel = i; const name = ZONES[i][0];
  S.roadHist = [name, ...(S.roadHist || []).filter((x) => x !== name)].slice(0, 10); save();
  renderRoad();
}
function renderRoadList() {
  const box = $("road-list"), q = $("road-q").value;
  const hist = (S.roadHist || []).map((n) => ZONES.findIndex((z) => z[0] === n)).filter((i) => i >= 0);
  const list = q.trim() ? roadHits : hist;
  box.innerHTML = (!q.trim() && list.length ? `<div class="k road-lh">Недавние</div>` : "")
    + (q.trim() && !list.length ? `<p class="dn">Ничего не нашлось. Проверь название — у дорог Авалона оно на латинице, например Ouyos-Aoeuam.</p>` : "")
    + list.map((i, k) => `<button type="button" role="option" class="road-it${i === roadSel ? " on" : ""}" data-zone="${i}" aria-selected="${i === roadSel}"><b>${esc(ZONES[i][0])}</b>${zBadge(ZONES[i])}</button>`).join("");
  box.querySelectorAll("[data-zone]").forEach((b) => b.addEventListener("click", () => roadPick(+b.dataset.zone)));
}
function renderRoad() {
  renderRoadList();
  const card = $("road-card");
  card.innerHTML = roadSel >= 0 ? roadCard(roadSel) : "";
  card.querySelectorAll("[data-zone]").forEach((b) => b.addEventListener("click", () => { roadPick(+b.dataset.zone); $("road-q").value = ZONES[+b.dataset.zone][0]; roadHits = zSearch($("road-q").value); renderRoadList(); }));
  card.querySelectorAll("[data-zcopy]").forEach((b) => b.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(b.dataset.zcopy); toast("Название скопировано"); } catch (e) { window.prompt("Скопируй:", b.dataset.zcopy); }
  }));
}
let roadBound = false;
function openRoad() {
  const inp = $("road-q");
  if (!roadBound) {
    roadBound = true;
    inp.addEventListener("input", () => { roadHits = zSearch(inp.value); if (roadHits.length) roadSel = roadHits[0]; renderRoad(); });
    inp.addEventListener("keydown", (e) => {
      const list = inp.value.trim() ? roadHits : (S.roadHist || []).map((n) => ZONES.findIndex((z) => z[0] === n)).filter((i) => i >= 0);
      if (!list.length) return;
      const k = list.indexOf(roadSel);
      if (e.key === "ArrowDown") { e.preventDefault(); roadSel = list[Math.min(list.length - 1, k + 1)]; renderRoad(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); roadSel = list[Math.max(0, k - 1)]; renderRoad(); }
      else if (e.key === "Enter") { e.preventDefault(); roadPick(roadSel >= 0 ? roadSel : list[0]); }
    });
  }
  renderRoad();
  if (!isMobile()) inp.focus();
}

// дополнительные вкладки включаются в «Условиях»
const OPT_VIEWS = ["pot", "meal", "fish", "fav", "buy", "bm", "road"];
const viewOn = (v) => !OPT_VIEWS.includes(v) || !!(S.settings.tabs || {})[v];
function applyTabs() {
  for (const v of OPT_VIEWS) {
    const on = viewOn(v);
    $(`tab-${v}`).hidden = !on;
    const a = document.querySelector(`.tabbar a[data-view="${v}"]`); if (a) a.hidden = !on;
  }
  const n = document.querySelectorAll(".tabbar a:not([hidden])").length;
  const tb = document.querySelector(".tabbar"); tb.style.setProperty("--tabs", n); tb.classList.toggle("many", n >= 6); tb.classList.toggle("scroll", n >= 9); fitBar();
}

const VIEWS = ["prices", "refine", "calc", "pot", "meal", "fish", "fav", "buy", "bm", "road", "journal"];
function route() {
  const h = location.hash.replace("#", "");
  const ok = (v) => VIEWS.includes(v) && viewOn(v);
  S.view = ok(h) ? h : (ok(S.view) ? S.view : "refine");
  if (h && h !== S.view) history.replaceState(null, "", "#" + S.view);
  save(); closeSheet(); hideTip();
  for (const v of VIEWS) {
    $(`view-${v}`).hidden = v !== S.view;
    $(`tab-${v}`).setAttribute("aria-selected", String(v === S.view));
  }
  document.querySelectorAll(".tabbar a").forEach((a) => { if (a.dataset.view === S.view) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  // много вкладок — ряд прокручивается, показываем в нём открытую
  for (const [box, el] of [[document.querySelector(".tabs"), $(`tab-${S.view}`)], [document.querySelector(".tabbar"), document.querySelector(".tabbar a[aria-current]")]]) {
    if (box && el && box.scrollWidth > box.clientWidth) box.scrollLeft = el.offsetLeft - (box.clientWidth - el.offsetWidth) / 2;
  }
  window.scrollTo(0, 0);
  if (S.view === "prices") openPrices();
  if (S.view === "refine") openRefine();
  if (S.view === "calc") openCalc();
  if (S.view === "journal") openJournal();
  if (S.view === "fish") openFish();
  if (S.view === "pot") openPot();
  if (S.view === "meal") openMeal();
  if (S.view === "fav") openFav();
  if (S.view === "buy") openBuy();
  if (S.view === "bm") openBm();
  if (S.view === "road") openRoad();
}
document.querySelectorAll(".tabs button").forEach((b) => b.addEventListener("click", () => { location.hash = b.dataset.view; }));
window.addEventListener("hashchange", route);

// Сайт открыт в двух вкладках: каждая пишет в хранилище всё своё состояние целиком, и старая затирала бы изменения новой.
// Поэтому перед работой вкладка забирает то, что записали другие. S, J и L — настройки, старый журнал и журнал по письмам
function adoptStorage() {
  if (saveTimer) return; // свои правки ещё не записаны — не теряем их
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  let changed = false;
  const st = read(KEY);
  if (st) {
    for (const k of KEYS) if (k !== "view" && k in st && !same(S[k], st[k])) { S[k] = st[k]; changed = true; }
    if (st.calc && !same(S.calc, st.calc)) { Object.assign(S.calc, st.calc); changed = true; }
    if (st.jf && !same(S.jf, st.jf)) { S.jf = { ...S.jf, ...st.jf }; changed = true; }
    if (st.settings && !same(S.settings, st.settings)) { Object.assign(S.settings, st.settings); fillSettings(); applyTabs(); changed = true; }
  }
  const j = read(JKEY), l = read(J2KEY);
  if (j && Array.isArray(j.cycles) && !same(J, j)) { J = j; changed = true; }
  if (l && Array.isArray(l.entries) && !same(L, l)) { L = l; changed = true; }
  if (!changed) return;
  if (S.view === "refine") renderRefineControls();
  if (S.view === "prices") renderPricesControls();
  if (S.view === "calc") buildTiers();
  rerenderAll();
}
window.addEventListener("storage", (e) => { if ([KEY, JKEY, J2KEY].includes(e.key)) adoptStorage(); });
window.addEventListener("pageshow", (e) => { if (e.persisted) adoptStorage(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) flushSave(); else adoptStorage(); });
window.addEventListener("pagehide", flushSave);

setTheme(document.documentElement.dataset.theme === "aurora" ? "aurora" : "glass");
bindSettings(); sumHint(); applyTabs();
if (!location.hash) history.replaceState(null, "", "#" + (VIEWS.includes(S.view) ? S.view : "refine"));
route();
setTimeout(loadTicker, 1200);
