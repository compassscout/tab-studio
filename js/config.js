/* config.js — 配置默认值、读写、映射到 CSS 变量 / body 类 */
export const CONFIG_KEY = 'compass_config_v1';
export const META_KEY = 'compass_meta_v1';

import { db, SETTINGS_STORE } from './db.js';
import { applyThemeVars } from './theme.js';

/* 外观设置镜像：localStorage 仍是主存储，IndexedDB 仅在清理浏览数据后兜底 */
const MIRROR_ID = 'config';
function mirrorSettings(cfg) {
  try {
    db.put(SETTINGS_STORE, { id: MIRROR_ID, value: cfg, ts: Date.now() }).catch(() => {});
  } catch (e) { /* 忽略 */ }
}

/** 启动时若 localStorage 中没有配置（被清理过），用镜像恢复 */
export async function restoreConfigMirror() {
  let raw = null;
  try { raw = localStorage.getItem(CONFIG_KEY); } catch (e) { raw = null; }
  if (raw) return false;
  try {
    const rec = await db.get(SETTINGS_STORE, MIRROR_ID);
    if (!rec || !rec.value) return false;
    localStorage.setItem(CONFIG_KEY, JSON.stringify(rec.value));
    cache = null;
    return true;
  } catch (e) {
    return false;
  }
}

/** 布局：行 × 列（与原版一致，标签 3×6 表示 3 行 6 列） */
export const LAYOUTS = [
  { id: '2x4', rows: 2, cols: 4, label: '2×4' },
  { id: '2x5', rows: 2, cols: 5, label: '2×5' },
  { id: '2x6', rows: 2, cols: 6, label: '2×6' },
  { id: '2x7', rows: 2, cols: 7, label: '2×7' },
  { id: '3x3', rows: 3, cols: 3, label: '3×3' },
  { id: '3x6', rows: 3, cols: 6, label: '3×6' },
];

export const DEFAULT_CONFIG = {
  /* 壁纸（默认：落日群山 + 66% 遮罩 + 8px 模糊，字和图标都看得清） */
  wallMask: 66,
  wallBlur: 8,
  wallAuto: false,
  wallInterval: '1h',
  wallFavoriteOnly: false,
  /* 打开方式 */
  openSiteNewTab: false,
  openSearchNewTab: true,
  openBookmarkNewTab: false,
  openHistoryNewTab: false,
  /* 视图 */
  showWindmill: true,
  showAssistant: true,
  showPageArrows: true,
  showWidgets: true,
  topBookmarks: false,
  /* macOS Dock */
  showDock: true,
  dockMagnify: true,
  dockSize: 48,
  dockScale: 1,
  dockOffset: 18,
  dockAlign: 'center',
  dockIds: null,
  /* 布局 */
  layoutId: '3x6',
  /* 图标（默认：10% 圆角偏方形、整体上移 12px，视觉重心更稳） */
  iconRadius: 10,
  iconOpacity: 1,
  iconScale: 1,
  gridOffset: 12,
  hideIconName: false,
  iconShadow: false,
  /* 图标主题：一套主题 = 底板策略 + 墨色规则 + 分类调色板。
   * 具体 token 在 js/theme.js，这里只存「选了哪套」和几个全局覆盖项。 */
  iconTheme: 'native',
  /* 概念图形用哪套库：lucide / tabler / phosphor（整体切换，不混用） */
  iconSet: 'lucide',
  /* 全局图标来源：'' = 跟随主题；brand（真实彩色）/ mono（品牌单色）/
   * concept（概念图形）/ letter（首字）。站点级可单独覆盖。 */
  iconStyle: '',
  /* 底板：'' = 跟随主题；none / brand / tint / flat */
  iconPlate: '',
  /* 墨色：auto = 按底板对比度自动；其余为具体色值 */
  iconInk: 'auto',
  /* 底板策略为 flat 时的统一底色 */
  iconPlateColor: '#3f4654',
  /* 分类配色：底板为 tint 时按分类取色（关掉则全部用同一色） */
  iconTint: true,
  startAnimation: false,
  sortByFrequency: false,
  /* 搜索 */
  searchEngine: 'baidu',
  searchCategory: 'web',
  customEngines: [],
  hideSearch: false,
  searchSuggest: true,
  keepSearchInput: false,
  hideSearchCategory: false,
  hideSearchButton: true,
  searchScale: 1,
  searchRadius: 28,
  searchOpacity: 1,
  /* 字体 */
  fontShadow: true,
  fontSize: 13,
  fontColor: 'rgb(221, 221, 221)',
  /* 其他 */
  animType: 'default',
  minimal: false,
  network: true,
  /* 文件夹视图：grid 图标 / list 列表 / group 分栏（仅影响打开文件夹时的展示，不改数据） */
  folderView: 'grid',
  /* 智能整理（可选 AI）：留空则只用内置规则，不联网 */
  aiEnabled: false,
  aiBaseUrl: '',
  aiApiKey: '',
  aiModel: '',
  /* 工作台：当前激活项 / 自定义列表 / 各工作台自己的 Dock 编排 */
  activeWorkspace: 'default',
  workspaceCustom: [],
  workspaceDocks: {},
  /* 已铺过「三页默认桌面」的工作台及其蓝图版本：{ [wsId]: 1 }。
   * 只在缺失时自动铺一次——否则用户删掉的默认图标会在每次切换后自己长回来。 */
  blueprintFilled: {},
  /* sites/folders/pages 三张工作副本表当前归属哪个工作台。
   * 与 activeWorkspace 不一致说明上次切换被中断，启动时会自动对齐（见 store.ensureWorkspaceData）。 */
  dataWorkspaceId: 'default',
};

let cache = null;

export function loadConfig() {
  if (cache) return cache;
  let stored = {};
  try { stored = JSON.parse(localStorage.getItem(CONFIG_KEY) || '{}') || {}; } catch (e) { stored = {}; }
  cache = Object.assign({}, DEFAULT_CONFIG, stored);
  /* 一次性迁移：左右翻页按钮改为默认开启 */
  if (!stored._cfgVer || stored._cfgVer < 2) {
    cache.showPageArrows = true;
    cache._cfgVer = 2;
    try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cache)); } catch (e) { /* 忽略配额异常 */ }
  }
  return cache;
}

/** 其他标签页改了配置（storage 事件）时，丢弃本页缓存并重新读取 */
export function reloadConfig() {
  cache = null;
  return loadConfig();
}

export function saveConfig(patch, { silent = false } = {}) {
  cache = Object.assign({}, loadConfig(), patch);
  try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cache)); } catch (e) { /* 忽略配额异常 */ }
  mirrorSettings(cache);
  applyConfig(cache);
  if (!silent) document.dispatchEvent(new CustomEvent('configchange', { detail: patch }));
  return cache;
}

export function resetConfig() {
  cache = Object.assign({}, DEFAULT_CONFIG);
  try { localStorage.setItem(CONFIG_KEY, JSON.stringify(cache)); } catch (e) { /* ignore */ }
  mirrorSettings(cache);
  applyConfig(cache);
  document.dispatchEvent(new CustomEvent('configchange', { detail: cache }));
  return cache;
}

export function loadMeta() {
  try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; }
  catch (e) { return {}; }
}
export function saveMeta(patch) {
  const meta = Object.assign({}, loadMeta(), patch);
  try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch (e) { /* ignore */ }
  return meta;
}

export function currentLayout(cfg = loadConfig()) {
  return LAYOUTS.find((l) => l.id === cfg.layoutId) || LAYOUTS[LAYOUTS.length - 1];
}

/** Dock 改动时，顺手记到当前工作台的编排里（切换工作台后才能各自保持原样） */
export function rememberWorkspaceDock(ids) {
  const cfg = loadConfig();
  const map = { ...(cfg.workspaceDocks || {}) };
  map[cfg.activeWorkspace || 'default'] = Array.isArray(ids) ? ids.slice() : [];
  saveConfig({ workspaceDocks: map }, { silent: true });
  return map;
}

/** 配置 → CSS 变量 / body 类 / 直接控制少量 DOM */
export function applyConfig(cfg = loadConfig()) {
  const root = document.documentElement.style;
  const set = (k, v) => root.setProperty(k, v);

  set('--icon-radius', cfg.iconRadius + '%');
  set('--icon-opacity', String(cfg.iconOpacity));
  set('--icon-scale', String(cfg.iconScale));
  set('--grid-offset', (cfg.gridOffset ?? 0) + 'px');
  set('--icon-font-size', cfg.fontSize + 'px');
  set('--icon-font-color', cfg.fontColor);
  set('--icon-text-shadow', cfg.fontShadow ? '0 1px 3px rgba(0, 0, 0, 0.45)' : 'none');
  set('--search-scale', String(cfg.searchScale));
  set('--search-radius', cfg.searchRadius + 'px');
  set('--search-opacity', String(cfg.searchOpacity));
  set('--mask-alpha', String(cfg.wallMask / 100));
  set('--wallpaper-blur', cfg.wallBlur + 'px');
  set('--ui-scale', '1');
  set('--dock-size', cfg.dockSize + 'px');
  set('--dock-scale', String(cfg.dockScale ?? 1));
  set('--dock-bottom', (cfg.dockOffset ?? 18) + 'px');

  const layout = currentLayout(cfg);
  set('--rows', String(layout.rows));
  set('--cols', String(layout.cols));

  /* 图标主题的 token（墨色 / 调色板 / 底板色）在这里落成 CSS 变量：
   * 切主题只改这些变量，不重建 426 个图标节点，所以是「秒切」而不是「重绘」。 */
  applyThemeVars(cfg);

  const body = document.body;
  if (body) {
    body.classList.toggle('hide-label', !!cfg.hideIconName);
    body.classList.toggle('no-anim', !cfg.startAnimation);
    body.classList.toggle('anim-fade', cfg.animType === 'fade');
    body.classList.toggle('anim-bounce', cfg.animType === 'bounce');
    body.classList.toggle('minimal-mode', !!cfg.minimal);
    body.classList.toggle('dock-on', !!cfg.showDock);
    body.classList.toggle('dock-no-magnify', !cfg.dockMagnify);
    body.classList.toggle('dock-align-left', cfg.dockAlign === 'left');
    body.classList.toggle('dock-align-right', cfg.dockAlign === 'right');
  }

  const hide = (el, cond) => { if (el) el.classList.toggle('hidden', !!cond); };
  hide(document.getElementById('search-cats'), cfg.hideSearchCategory);
  hide(document.getElementById('search-wrap'), cfg.hideSearch);
  hide(document.getElementById('windmill'), !cfg.showWindmill);
  hide(document.getElementById('assistant-btn'), !cfg.showAssistant);
  hide(document.getElementById('dock'), !cfg.showDock);
  document.getElementById('page-prev')?.classList.toggle('visible', !!cfg.showPageArrows);
  document.getElementById('page-next')?.classList.toggle('visible', !!cfg.showPageArrows);
  const submit = document.getElementById('search-submit');
  if (submit) submit.classList.toggle('visible', !cfg.hideSearchButton);
}

export function configSummary(cfg = loadConfig()) {
  return {
    mask: cfg.wallMask, blur: cfg.wallBlur,
    layout: cfg.layoutId, radius: cfg.iconRadius,
  };
}
