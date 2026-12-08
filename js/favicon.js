/* favicon.js — 图标渲染：五级降级 + 单色模板着色 + 底板策略
 *
 * 降级链：用户上传 → 真实 favicon（本地库 / 缓存 / 在线 / Chrome）→ 品牌单色 → 概念图形 → 首字
 *
 * 单色那两级不用 <img>，而是 CSS mask：把 SVG 当「镂空模板」，只取 alpha 通道，
 * 底下垫什么颜色就是什么颜色。所以不需要「黑白两套文件」，一套能变任意色；
 * 颜色全部落在 CSS 变量上（--ink-on-light / --ink-on-dark），换主题只改变量。
 */
import { hasChrome, firstChar, hostNameOf } from './utils.js';
import { loadConfig } from './config.js';
import { db, ICON_STORE } from './db.js';
import { themeOf, pickInk, tintColor, TINT_BASE, slotOfCategory } from './theme.js';
import { planIcon, fallbackIcon, categoryOf } from './iconlib.js';

const CACHE_TTL = 30 * 24 * 60 * 60 * 1000; /* 图标缓存 30 天 */
const SECOND_LEVEL = ['co.uk', 'com.cn', 'org.cn', 'net.cn', 'gov.cn', 'com.au', 'co.jp', 'com.hk', 'com.tw'];

/* 内置图标品牌主色：文件 → 圆底主色；深色底自动把单色图形反白 */
const BRAND_COLORS = {
  'youtube.svg': '#FF0000', 'github.svg': '#181717', 'huggingface.svg': '#FFD21E',
  'sinaweibo.svg': '#E6162D', 'tencentqq.svg': '#12B7F5', 'wechat.svg': '#07C160',
  'juejin.svg': '#1E80FF', 'bilibili.svg': '#00A1D6', 'zhihu.svg': '#0084FF',
  'discord.svg': '#5865F2', 'stackoverflow.svg': '#F48024', 'google.svg': '#4285F4',
  'dropbox.svg': '#0061FF', 'npm.svg': '#CB3837', 'bytedance.svg': '#325AB4',
  'figma.svg': '#F24E1E', 'tiktok.svg': '#010101', 'openai.svg': '#412991',
  'meituan.svg': '#FFD100', 'redis.svg': '#DC382D', 'alipay.svg': '#1677FF',
  'gmail.svg': '#EA4335', 'apple.svg': '#111111', 'notion.svg': '#111111',
  'steam.svg': '#171A21', 'firefoxbrowser.svg': '#FF7139', 'alibabacloud.svg': '#FF6A00',
  'python.svg': '#3776AB', 'douban.svg': '#2EAF6D', 'wikipedia.svg': '#111111',
  'nodedotjs.svg': '#5FA04E', 'spotify.svg': '#1DB954', 'gitee.svg': '#C71D23',
  'netflix.svg': '#E50914', 'postgresql.svg': '#4169E1', 'vercel.svg': '#111111',
  'medium.svg': '#111111', 'kuaishou.svg': '#FF4906', 'twitch.svg': '#9146FF',
  'baidu.svg': '#2932E1', 'gitlab.svg': '#FC6D26', 'slack.svg': '#4A154B',
  'docker.svg': '#2496ED', 'pinterest.svg': '#E60023', 'linkedin.svg': '#0A66C2',
  'x.svg': '#111111', 'csdn.svg': '#FC5531', 'taobao.svg': '#FF5000',
  'pypi.svg': '#3775A9', 'trello.svg': '#0079BF', 'instagram.svg': '#E4405F',
  'xiaohongshu.svg': '#FF2442', 'facebook.svg': '#1877F2', 'reddit.svg': '#FF4500',
  'neteasecloudmusic.svg': '#C20C0C', 'amazon.svg': '#FF9900',
};

let assetIndex = null;
let tokenSeed = 0;

/* 解析结果内存缓存：同一站点第二次渲染直接命中，切页/重排不再重新请求、不再闪烁 */
const resolvedMemo = new Map(); /* `host|size` → { src, brand } */
const localMemo = new Map();    /* host → Promise<{ src, file }|null> */

export function chromeFaviconUrl(url, size = 64) {
  if (!url || !hasChrome()) return '';
  try {
    return chrome.runtime.getURL(`_favicon/?pageUrl=${encodeURIComponent(url)}&size=${size}`);
  } catch (e) {
    return '';
  }
}

function assetUrl(path) {
  if (hasChrome()) {
    try { return chrome.runtime.getURL(path); } catch (e) { return path; }
  }
  return path;
}

/* ---------------- 底板与墨色 ---------------- */

/** 底板策略：站点覆盖 > 主题 > 兜底 */
function plateOf(site, theme) {
  let plate = site.plate || theme.plate;
  /* 用户上传的图通常自带白底，浮在壁纸上会糊成一块，强制给底色 */
  if (site.iconType === 'upload') plate = 'brand';
  /* 白底：真实图标本身有颜色，底板越中性越不抢；品牌色留给「分类色」档 */
  if (plate === 'brand') return { kind: 'brand', color: '#ffffff' };
  if (plate === 'tint') {
    const slot = theme.tint === false ? 'slate' : slotOfCategory(categoryOf(site));
    return { kind: 'tint', slot, color: tintColor(slot) };
  }
  if (plate === 'flat') return { kind: 'flat', color: theme.plateColor };
  return { kind: 'none', color: 'transparent' };
}

/**
 * 墨色：主题固定色优先；否则按底板算对比度（≥3:1）。
 * 返回值里的 cls 决定走 CSS 变量还是 inline 固定色——
 * 走变量时换主题只改变量，走 inline 的只有「纯黑/纯白」这种极端补救。
 */
function inkFor(theme, plate) {
  const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

  if (theme.ink !== 'auto') {
    if (same(theme.ink, theme.onDark)) return { cls: 'ink-dark', color: theme.onDark };
    if (same(theme.ink, theme.onLight)) return { cls: 'ink-light', color: theme.onLight };
    return { cls: 'ink-fixed', color: theme.ink };
  }
  /* 无底板时底下是壁纸，判不准，统一用浅色 + 阴影（墨线主题的观感） */
  if (plate.kind === 'none') return { cls: 'ink-dark', color: theme.onDark };

  const best = pickInk(plate.color, theme.onLight, theme.onDark);
  if (same(best, theme.onDark)) return { cls: 'ink-dark', color: theme.onDark };
  if (same(best, theme.onLight)) return { cls: 'ink-light', color: theme.onLight };
  return { cls: 'ink-fixed', color: best };
}

function resetIconState(container) {
  container.innerHTML = '';
  container.style.backgroundImage = 'none';
  container.classList.remove('plate-brand', 'plate-tint', 'plate-flat', 'plate-none');
  container.classList.remove('ink-light', 'ink-dark', 'ink-fixed');
  for (const slot of Object.keys(TINT_BASE)) container.classList.remove(`tint-${slot}`);
  container.style.removeProperty('--local-ink');
}

function applyPlate(container, site, theme) {
  const plate = plateOf(site, theme);
  container.classList.add(`plate-${plate.kind}`);
  if (plate.kind === 'brand') {
    container.style.background = plate.color;
  } else if (plate.kind === 'tint') {
    container.style.background = '';
    container.classList.add(`tint-${plate.slot}`);
  } else if (plate.kind === 'flat') {
    container.style.background = '';
  } else {
    container.style.background = 'transparent';
  }
  return plate;
}

function drawMask(container, src) {
  const span = document.createElement('span');
  span.className = 'icon-mask';
  const url = `url("${String(src).replace(/"/g, '%22')}")`;
  span.style.webkitMaskImage = url;
  span.style.maskImage = url;
  container.appendChild(span);
}

function drawLetter(container, site) {
  const letter = document.createElement('span');
  letter.className = 'letter';
  letter.textContent = firstChar(site.name);
  container.appendChild(letter);
}

/** 统一入口：先算底板/墨色，再按 plan 画 */
function prepare(container, site) {
  resetIconState(container);
  const theme = themeOf(loadConfig());
  const plate = applyPlate(container, site, theme);
  const ink = inkFor(theme, plate);
  container.classList.add(ink.cls);
  if (ink.cls === 'ink-fixed') container.style.setProperty('--local-ink', ink.color);
  return { theme, plate, ink };
}

/* ---------------- 真实图标解析链 ---------------- */

/** 内置图标索引：icons/sites/index.json（域名 → svg 文件名） */
function siteIndex() {
  if (!assetIndex) {
    assetIndex = fetch(assetUrl('icons/sites/index.json'))
      .then((res) => (res.ok ? res.json() : {}))
      .catch(() => ({}));
  }
  return assetIndex;
}

/** 域名候选：完整主机名 → 逐级去掉子域，遇到二级后缀停止 */
export function domainCandidates(host) {
  const parts = host.split('.');
  const out = [];
  for (let i = 0; i < parts.length - 1; i += 1) {
    const cand = parts.slice(i).join('.');
    if (SECOND_LEVEL.includes(cand)) break;
    out.push(cand);
  }
  return out;
}

async function localIcon(url) {
  const host = hostNameOf(url).split(':')[0];
  if (!host) return null;
  if (!localMemo.has(host)) {
    localMemo.set(host, (async () => {
      const map = await siteIndex();
      for (const cand of domainCandidates(host)) {
        const file = map[cand];
        if (file) return { src: assetUrl(`icons/sites/${file}`), file };
      }
      return null;
    })());
  }
  return localMemo.get(host);
}

async function readCache(host) {
  try {
    const row = await db.get(ICON_STORE, host);
    if (!row || !row.dataUrl) return '';
    if (Date.now() - (row.ts || 0) > CACHE_TTL) return '';
    return row.dataUrl;
  } catch (e) {
    return '';
  }
}

/** 在线图标抓到后落库，之后不再重复请求 */
async function writeCache(host, src) {
  try {
    const res = await fetch(src, { credentials: 'omit' });
    if (!res.ok) return;
    const blob = await res.blob();
    if (!blob || !blob.size || blob.size > 64 * 1024) return;
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    if (dataUrl) await db.put(ICON_STORE, { id: host, dataUrl, ts: Date.now(), src });
  } catch (e) { /* 未授权或被拦截时跳过缓存 */ }
}

export async function clearIconCache() {
  try { await db.clear(ICON_STORE); } catch (e) { /* ignore */ }
}

function remoteSources(host) {
  return [
    { src: `https://favicon.im/${host}?larger=true`, remote: true },
    { src: `https://icons.duckduckgo.com/ip3/${host}.ico`, remote: true },
    { src: `https://www.google.com/s2/favicons?domain=${host}&sz=64`, remote: true },
  ];
}

/* 在线图标并发闸门（最多 4 条同时请求） */
const remoteQueue = { active: 0, waiting: [] };
function acquireRemote(start) {
  const run = () => {
    remoteQueue.active += 1;
    let done = false;
    const release = () => {
      if (done) return;
      done = true;
      remoteQueue.active = Math.max(0, remoteQueue.active - 1);
      remoteQueue.waiting.shift()?.();
    };
    start(release);
  };
  if (remoteQueue.active < 4) run();
  /* 队列过长说明网络很差：不再排队（调用方的 6s 超时会退回首字色块），
     避免一次渲染几十个图标时无限堆积请求 */
  else if (remoteQueue.waiting.length < 64) remoteQueue.waiting.push(run);
}

/** 组装候选图标链：内置图标库 → 本地缓存 → 在线源 → Chrome 缓存 */
async function buildSources(site, size) {
  const host = hostNameOf(site.url).split(':')[0];
  const sources = [];
  const local = await localIcon(site.url);
  if (local) sources.push({ src: local.src, remote: false });
  const brand = local ? (BRAND_COLORS[local.file] || '') : '';
  if (host) {
    const cached = await readCache(host);
    if (cached) sources.push({ src: cached, remote: false });
  }
  if (host && loadConfig().network) sources.push(...remoteSources(host));
  const chromeSrc = chromeFaviconUrl(site.url, size);
  if (chromeSrc) sources.push({ src: chromeSrc, remote: false });
  return { sources, brand, host };
}

/** 探测一个图标地址是否真的可加载（文件夹九宫格等小图场景用） */
function probeImage(src, timeout = 5000) {
  return new Promise((resolve) => {
    const img = new Image();
    let done = false;
    const finish = (ok) => {
      if (done) return;
      done = true;
      resolve(ok && img.naturalWidth > 0);
    };
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.referrerPolicy = 'no-referrer';
    setTimeout(() => finish(false), timeout);
    img.src = src;
  });
}

const withTimeout = (promise, ms) => Promise.race([
  promise,
  new Promise((resolve) => setTimeout(() => resolve(false), ms)),
]);

/**
 * 解析站点的真实图标地址（不落 DOM）。
 * 文件夹九宫格等小图标场景用：与 paintIcon 共用解析缓存 memo，
 * 主网格解析过的站点这里直接命中，不再发请求。
 */
export async function resolveRealIcon(site, size = 64) {
  if (site.iconType === 'upload' && site.iconValue) {
    return { src: site.iconValue, brand: site.color || '' };
  }
  if (site.iconType === 'color') return null;
  const host = hostNameOf(site.url).split(':')[0];
  const memoKey = host ? `${host}|${size}` : '';
  const known = memoKey ? resolvedMemo.get(memoKey) : null;
  if (known) return known;

  const { sources, brand } = await buildSources(site, size);
  for (const item of sources) {
    let ok;
    if (item.remote) {
      /* 在线源走同一条并发闸门；排队满时 withTimeout 兜底，不会永久挂起 */
      ok = await withTimeout(new Promise((resolve) => {
        acquireRemote((release) => {
          probeImage(item.src).then((result) => { release(); resolve(result); });
        });
      }), 8000);
    } else {
      ok = await probeImage(item.src);
    }
    if (!ok) continue;
    const res = { src: item.src, brand };
    if (memoKey) resolvedMemo.set(memoKey, res);
    if (item.remote && host) writeCache(host, item.src);
    return res;
  }
  return null;
}

/* ---------------- 对外：小图标（文件夹九宫格 / Dock） ---------------- */

/**
 * 小尺寸场景：单色模板同步出图（不闪），彩色图标先用首字占位、
 * 解析出真实图标后换上；两者失败都落到fallback（品牌单色 → 概念 → 首字）。
 */
export function paintMiniIcon(container, site) {
  const { theme } = prepare(container, site);
  const plan = planIcon(site, theme);

  if (plan.kind === 'mask') { drawMask(container, plan.src); return; }
  if (plan.kind === 'letter') { drawLetter(container, site); return; }

  const fb = () => {
    if (!container.isConnected) return;
    const alt = fallbackIcon(site, theme);
    container.innerHTML = '';
    if (alt.kind === 'mask') drawMask(container, alt.src);
    else drawLetter(container, site);
  };

  if (site.iconType === 'upload' && site.iconValue) {
    container.style.backgroundImage = `url("${site.iconValue.replace(/"/g, '%22')}")`;
    container.style.backgroundSize = 'cover';
    container.style.backgroundPosition = 'center';
    return;
  }

  drawLetter(container, site);
  resolveRealIcon(site, 64).then((res) => {
    if (!res || !res.src || !container.isConnected) return;
    const img = document.createElement('img');
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', fb, { once: true });
    img.addEventListener('load', () => {
      if (!img.naturalWidth || img.naturalWidth < 8) { img.remove(); fb(); return; }
      const letter = container.querySelector('.letter');
      if (letter) letter.remove();
      if (!container.contains(img)) container.appendChild(img);
    }, { once: true });
    container.appendChild(img);
    img.src = res.src;
  }).catch(fb);
}

/* ---------------- 对外：主图标 ---------------- */

/** 在容器里绘制图标（不返回 HTML，全部走 DOM，避免注入） */
export function paintIcon(container, site, { size = 64 } = {}) {
  const { theme } = prepare(container, site);
  const plan = planIcon(site, theme);

  if (plan.kind === 'mask') { drawMask(container, plan.src); return; }
  if (plan.kind === 'letter') { drawLetter(container, site); return; }

  if (site.iconType === 'upload' && site.iconValue) {
    container.style.backgroundImage = `url("${site.iconValue.replace(/"/g, '%22')}")`;
    container.style.backgroundSize = 'cover';
    container.style.backgroundPosition = 'center';
    return;
  }

  const token = String(++tokenSeed);
  container.dataset.iconToken = token;
  const alive = () => container.dataset.iconToken === token;

  const showFallback = () => {
    if (!alive()) return;
    container.innerHTML = '';
    const alt = fallbackIcon(site, theme);
    if (alt.kind === 'mask') drawMask(container, alt.src);
    else drawLetter(container, site);
  };

  (async () => {
    const host = hostNameOf(site.url).split(':')[0];
    const memoKey = host ? `${host}|${size}` : '';

    /* 已解析过的站点：同步出图，切页时不会再出现「先空白后闪现」 */
    const known = memoKey ? resolvedMemo.get(memoKey) : null;
    if (known) {
      const hit = document.createElement('img');
      hit.className = 'favicon';
      hit.alt = '';
      hit.decoding = 'async';
      hit.draggable = false;
      hit.referrerPolicy = 'no-referrer';
      /* 内置 icons/sites/*.svg 是单色模板：加 mono 后由 CSS 按墨色决定要不要反白。
         不能在这里按品牌色亮度自己判断——现在底板是白的，深色品牌图形本来就该是深色，
         再 invert 一次就变成白底白图（上一版就这么把 7 个图标刷没了）。 */
      if (known.brand && String(known.src).includes('/icons/sites/')) hit.classList.add('mono');
      hit.addEventListener('error', () => {
        resolvedMemo.delete(memoKey);
        hit.remove();
        showFallback();
      }, { once: true });
      hit.src = known.src;
      container.appendChild(hit);
      return;
    }

    const { sources, brand } = await buildSources(site, size);

    if (!alive()) return;
    if (!sources.length) { showFallback(); return; }

    let index = 0;
    const img = document.createElement('img');
    img.className = 'favicon';
    img.alt = '';
    img.decoding = 'async';
    img.draggable = false;
    img.referrerPolicy = 'no-referrer';
    if (brand && String(sources[0].src).includes('/icons/sites/')) img.classList.add('mono');
    container.appendChild(img);

    /* 并发名额只释放一次：之前的实现里，超时先放弃的图标在排队轮到自己时
       仍会占用名额而不归还，漏够 4 次后在线图标就再也不加载了 */
    let releaseSlot = null;
    let released = false;
    let timer = null;
    const release = () => {
      if (released) return;
      released = true;
      clearTimeout(timer);
      const fn = releaseSlot;
      releaseSlot = null;
      if (fn) fn();
    };

    const giveUp = () => {
      release();
      img.remove();
      showFallback();
    };

    const next = () => {
      index += 1;
      if (index < sources.length) img.src = sources[index].src;
      else giveUp();
    };

    img.addEventListener('error', next);
    img.addEventListener('load', () => {
      if (released) return;
      if (!alive()) { release(); return; }
      /* 有些站点会回 1x1 占位图：naturalWidth > 0 但其实没有内容，必须当失败 */
      if (!img.naturalWidth || img.naturalWidth < 8) { next(); return; }
      release();
      const used = sources[index];
      if (used) {
        if (memoKey) resolvedMemo.set(memoKey, { src: used.src, brand });
        if (used.remote && host) writeCache(host, used.src);
      }
    });

    timer = setTimeout(() => {
      if (img.complete && img.naturalWidth) return;
      giveUp();
    }, 6000);

    /* 走在线图标链时限制并发（最多 4 条），弱网下不会一次甩出几十个请求 */
    if (sources.some((s) => s.remote)) {
      acquireRemote((releaseFn) => {
        if (released) { releaseFn(); return; }
        releaseSlot = releaseFn;
        img.src = sources[0].src;
      });
    } else {
      img.src = sources[0].src;
    }
  })();
}
