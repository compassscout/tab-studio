/* store.js — 数据层：站点 / 文件夹 / 分页 / 壁纸 / 待办 / 笔记（id 引用模型） */
import { db, WORKSPACE_STORE } from './db.js';
import { uid } from './utils.js';
import { loadConfig, saveConfig, loadMeta, saveMeta, currentLayout } from './config.js';
import { DEFAULT_SITES, PRESET_SITES } from './presets.js';
import { resolveBlueprint, BLUEPRINT_VERSION } from './blueprint.js';

export const WIDGET_IDS = ['widget-weather', 'widget-todo', 'widget-note', 'widget-folder', 'widget-walls', 'widget-settings'];

/* ---------------- 文件夹外框尺寸 ----------------
 * 手机上（iOS 小组件 / 澎湃 OS 4 文件夹）早就把「一个卡片占几格」当成一等公民：
 * 1×1 标准、2×1 横排、1×2 竖排、2×2 大卡片。
 * 这里只存一个尺寸键，真实像素由 CSS 按 --cell / --row-h 推导，换布局自动跟着变。
 */
export const FOLDER_SIZES = ['1x1', '2x1', '1x2', '2x2'];
export const FOLDER_SIZE_META = {
  '1x1': { label: '标准', w: 1, h: 1, max: 9 },
  '2x1': { label: '横排', w: 2, h: 1, max: 12 },
  '1x2': { label: '竖排', w: 1, h: 2, max: 10 },
  '2x2': { label: '大卡片', w: 2, h: 2, max: 16 },
};
export function folderSizeOf(folder) {
  const size = folder && folder.size;
  return FOLDER_SIZES.includes(size) ? size : '1x1';
}
/* 系统工具 = 六个原生小组件 + 本机工具（画板等）。所有工作台的默认 Dock 和「系统工具」文件夹都用这一套打底 */
export const SYSTEM_TOOL_IDS = ['tool-whiteboard'];
export const SYSTEM_ENTRY_IDS = [...WIDGET_IDS, ...SYSTEM_TOOL_IDS];
export const SYS_FOLDER_ID = 'folder-sys-01';

const state = {
  sites: [], folders: [], pages: [], wallpapers: [], todos: [],
  note: { id: 'main', text: '' },
  currentPageId: null,
};

function purgeDock(id) {
  const cfg = loadConfig();
  if (Array.isArray(cfg.dockIds) && cfg.dockIds.includes(id)) {
    saveConfig({ dockIds: cfg.dockIds.filter((x) => x !== id) }, { silent: true });
  }
}

async function hydrate() {
  const [sites, folders, pages, wallpapers, todos, notes] = await Promise.all([
    db.getAll('sites'), db.getAll('folders'), db.getAll('pages'),
    db.getAll('wallpapers'), db.getAll('todos'), db.getAll('notes'),
  ]);
  state.sites = sites; state.folders = folders;
  state.pages = pages.sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
  state.wallpapers = wallpapers;
  state.todos = todos.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  state.note = notes.find((n) => n.id === 'main') || { id: 'main', text: '' };
}

/** 给没有分类的老站点补 cat（概念图标按分类选图）。
 * 只认预设库里出现过的域名，补不上就留空——渲染时会按关键词再猜一次。
 * 幂等：已有 cat 的不动，写库前先比对。 */
export async function backfillSiteCategories() {
  const map = new Map();
  for (const p of PRESET_SITES) {
    if (!p.cat) continue;
    let h = '';
    try { h = new URL(p.url).hostname.replace(/^www\./, ''); } catch (e) { continue; }
    if (h && !map.has(h)) map.set(h, p.cat);
  }
  if (!map.size) return 0;
  const dirty = [];
  for (const site of state.sites) {
    if (site.cat) continue;
    let h = '';
    try { h = new URL(site.url).hostname.replace(/^www\./, ''); } catch (e) { continue; }
    const cat = map.get(h);
    if (cat) { site.cat = cat; dirty.push(site); }
  }
  if (dirty.length) await Promise.all(dirty.map((x) => db.put('sites', x)));
  return dirty.length;
}

async function seed() {
  const meta = loadMeta();
  if (state.pages.length === 0) {
    const page = { id: uid('page'), name: '第 1 页', siteIds: [], sortOrder: 0 };
    await db.put('pages', page);
    state.pages.push(page);
  }
  if (!state.currentPageId) state.currentPageId = state.pages[0].id;
  if (!meta.seeded && state.sites.length === 0) {
    /* 首次安装：按当前工作台（通常是「通用」）的三页蓝图铺满，而不是只给一页。
       已有文件夹说明不是干净环境（例如从旧版迁移过来），退回原来的 12 个默认站点。 */
    const blueprint = state.folders.length === 0
      ? buildBlueprintTables(loadConfig().activeWorkspace || 'default', { firstPageId: state.pages[0]?.id })
      : null;
    if (blueprint) {
      const keep = new Set(blueprint.pages.map((p) => p.id));
      for (const p of state.pages) if (!keep.has(p.id)) await db.delete('pages', p.id);
      state.pages = blueprint.pages;
      state.sites = blueprint.sites;
      state.folders = blueprint.folders;
      await Promise.all([
        ...blueprint.pages.map((p) => db.put('pages', p)),
        ...blueprint.sites.map((s) => db.put('sites', s)),
        ...blueprint.folders.map((f) => db.put('folders', f)),
      ]);
      state.currentPageId = blueprint.pages[0].id;
      saveMeta({ seeded: true, currentPageId: state.currentPageId });
      return;
    }
  }
  if (!meta.seeded && state.sites.length === 0) {
    const page = state.pages[0];
    for (const item of DEFAULT_SITES) {
      const site = makeSite(item, page.id);
      await db.put('sites', site);
      state.sites.push(site);
      if (page.siteIds.length < capacityOfPage(page.id)) page.siteIds.push(site.id);
    }
    await db.put('pages', page);
    saveMeta({ seeded: true });
  }
}

function makeSite(data, pageId) {
  return {
    id: uid('site'),
    name: data.name || '',
    url: data.url,
    color: data.color || '#4c8bf5',
    iconType: data.iconType || 'auto',
    iconValue: data.iconValue || '',
    description: data.description || data.desc || '',
    /* 分类：概念图标按分类选图；用户自建站点为空，渲染时再按关键词猜 */
    cat: data.cat || '',
    pageId: pageId || state.currentPageId,
    createdAt: Date.now(),
  };
}

/* ---------------- 三页默认桌面（见 blueprint.js） ----------------
 * 按「工作台 → 页面 → 条目」铺出 sites / folders / pages 三张表的初始内容。
 * 页面容量按当前布局算，小窗口（2×4）下每页装不下就顺延到下一页，绝不丢条目。
 */
export function buildBlueprintTables(wsId, { firstPageId = null } = {}) {
  const bp = resolveBlueprint(wsId);
  if (!bp) return null;
  const cap = Math.max(1, capacityOfPage(null));
  const sites = [];
  const folders = [];
  const pages = [];
  const createdAt = Date.now();

  const sys = {
    id: SYS_FOLDER_ID, name: '系统工具',
    iconIds: SYSTEM_ENTRY_IDS.slice(), groups: [], size: '1x1', createdAt,
  };
  folders.push(sys);

  let page = null;
  let used = 0;
  const open = (name) => {
    const id = pages.length === 0 && firstPageId ? firstPageId : uid('page');
    page = { id, name, siteIds: [], sortOrder: pages.length };
    pages.push(page);
    used = 0;
    return page;
  };

  open(bp[0].name);
  page.siteIds.push(sys.id);
  used = 1;

  bp.forEach((def, i) => {
    if (i > 0) open(def.name);
    def.items.forEach((item) => {
      /* 每页留一格给右下角「＋添加」，不让默认内容把页面顶死 */
      if (used + 1 > cap) open(`${def.name} 2`);
      if (item.kind === 'site') {
        const site = makeSite(item.site, page.id);
        sites.push(site);
        page.siteIds.push(site.id);
        used += 1;
        return;
      }
      const members = item.sites.map((p) => {
        const site = makeSite(p, page.id);
        sites.push(site);
        return site.id;
      });
      const folder = {
        id: uid('folder'), name: item.name, iconIds: members,
        size: '1x1', groups: [], createdAt,
      };
      folders.push(folder);
      page.siteIds.push(folder.id);
      used += 1;
    });
  });

  return { sites, folders, pages, currentPageId: pages[0].id };
}

/* 站点去重口径：同域名 + 同路径视为同一个（忽略协议、www、末尾斜杠） */
function siteKey(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '') + u.pathname.replace(/\/+$/, '');
  } catch (e) {
    return String(url || '').toLowerCase();
  }
}


export async function initStore() {
  await hydrate();
  const migrated = await migrateFromV1();
  if (!migrated) await seed();
  /* 记住上次浏览的分页：工具栏弹窗「添加标签」按它决定收藏到哪一页 */
  const meta = loadMeta();
  if (meta.currentPageId && state.pages.some((p) => p.id === meta.currentPageId)) {
    state.currentPageId = meta.currentPageId;
  }
  return state;
}

/** 从 v1（豆包版）数据库/配置迁移，保证老用户数据不丢 */
async function migrateFromV1() {
  const meta = loadMeta();
  if (meta.migrated || meta.seeded) return false;
  let old = null;
  try {
    old = await new Promise((resolve) => {
      let created = false;
      const req = indexedDB.open('infinity_newtab', 1);
      req.onerror = () => resolve(null);
      req.onupgradeneeded = () => { created = true; };
      req.onsuccess = () => {
        const d = req.result;
        if (created || !d.objectStoreNames.contains('sites')) { d.close(); resolve(null); return; }
        resolve(d);
      };
    });
    if (!old) return false;
    const names = ['sites', 'folders', 'pages', 'wallpapers', 'todos'].filter((n) => old.objectStoreNames.contains(n));
    const tx = old.transaction(names, 'readonly');
    const data = {};
    await Promise.all(names.map((n) => new Promise((resolve) => {
      const r = tx.objectStore(n).getAll();
      r.onsuccess = () => { data[n] = r.result || []; resolve(); };
      r.onerror = () => { data[n] = []; resolve(); };
    })));
    if (!(data.sites || []).length && !(data.pages || []).length) {
      old.close();
      return false;
    }
    await db.replaceAll({
      sites: data.sites || [], folders: data.folders || [], pages: data.pages || [],
      wallpapers: data.wallpapers || [], todos: data.todos || [], notes: [],
    }, { ws: 'default' });
    let oldCfg = {};
    try { oldCfg = JSON.parse(localStorage.getItem('infinity_config_v1') || '{}') || {}; } catch (e) { oldCfg = {}; }
    const map = {
      wallpaperMaskAlpha: 'wallMask', wallpaperBlur: 'wallBlur', wallpaperAutoRotate: 'wallAuto',
      wallpaperRotateInterval: 'wallInterval', wallpaperFavoriteOnly: 'wallFavoriteOnly',
      openSiteNewTab: 'openSiteNewTab', openSearchNewTab: 'openSearchNewTab',
      openBookmarkNewTab: 'openBookmarkNewTab', openHistoryNewTab: 'openHistoryNewTab',
      searchEngine: 'searchEngine', searchCategory: 'searchCategory',
      hideSearch: 'hideSearch', showSuggestions: 'searchSuggest', keepSearchContent: 'keepSearchInput',
      hideSearchCategory: 'hideSearchCategory', hideSearchButton: 'hideSearchButton',
      searchSize: 'searchScale', searchRadius: 'searchRadius', searchOpacity: 'searchOpacity',
      iconRadius: 'iconRadius', iconOpacity: 'iconOpacity', iconSize: 'iconScale',
      hideIconName: 'hideIconName', iconShadow: 'iconShadow', startAnimation: 'startAnimation',
      fontSize: 'fontSize', fontColor: 'fontColor', fontShadow: 'fontShadow',
      showWindmill: 'showWindmill', showPageButtons: 'showPageArrows', layoutId: 'layoutId',
    };
    const patch = {};
    Object.entries(map).forEach(([from, to]) => {
      if (oldCfg[from] !== undefined) patch[to] = oldCfg[from];
    });
    if (patch.iconRadius !== undefined && patch.iconRadius <= 20) patch.iconRadius = Math.min(50, Math.round(patch.iconRadius * 2.5));
    if (patch.iconSize !== undefined && patch.iconSize > 2) patch.iconScale = 1;
    if (Object.keys(patch).length) saveConfig(patch, { silent: true });
    await hydrate();
    state.currentPageId = state.pages[0]?.id || null;
    saveMeta({ migrated: true, seeded: true });
    old.close();
    return true;
  } catch (e) {
    try { old?.close(); } catch (err) { /* ignore */ }
    return false;
  }
}

/* ---------------- 工作台数据隔离 ----------------
 * 语义：sites/folders/pages/todos/notes 五张表 = 当前激活工作台的工作副本（唯一权威数据）；
 *       workspaces 表 = 各工作台的完整存档；
 *       config.dataWorkspaceId = 这五张表当前归属谁。
 * 切换：存档当前 → 载入目标 → hydrate → 由调用方 renderAll()。
 * 崩溃安全：启动时若 dataWorkspaceId === activeWorkspace，直接用这五张表，
 *          绝不用可能过期的存档去覆盖它；不一致才做一次对齐。
 * 全局共享（不属于工作台）：外观/搜索等设置、壁纸库、本机工具。
 */
const WORKSPACE_TABLES = ['sites', 'folders', 'pages', 'todos', 'notes'];
const CORE_WORKSPACE_TABLES = ['sites', 'folders', 'pages'];

async function readWorkspaceTables() {
  const rows = await Promise.all(WORKSPACE_TABLES.map((n) => db.getAll(n)));
  const out = {};
  WORKSPACE_TABLES.forEach((n, i) => { out[n] = rows[i]; });
  return out;
}

/** 把当前工作台的五张表存档（切换前 / 导出备份前 / 启动自检时调用） */
export async function saveWorkspaceSnapshot(id) {
  /* 默认按工作副本表真正的归属存档，而不是按 activeWorkspace，
     避免异常状态下两者短暂不一致时把数据记到别的工作台名下 */
  const cfg = loadConfig();
  const wsId = id || cfg.dataWorkspaceId || cfg.activeWorkspace || 'default';
  const tables = await readWorkspaceTables();
  const rec = {
    id: wsId,
    ...tables,
    currentPageId: state.currentPageId,
    updatedAt: Date.now(),
  };
  await db.put(WORKSPACE_STORE, rec);
  return rec;
}

/** 新工作台第一次打开时生成一套独立的基础数据：
 *  内置工作台按三页蓝图铺满（通用 / 创作者 / 开发者），自定义工作台仍是空白第 1 页，
 *  再加上系统工具文件夹与自己预设的站点。 */
async function createWorkspaceData(wsId, presetSites = []) {
  const blueprint = buildBlueprintTables(wsId);
  if (blueprint) return { ...blueprint, todos: [], notes: [] };

  const page = { id: uid('page'), name: '第 1 页', siteIds: [], sortOrder: 0 };
  const folder = {
    id: SYS_FOLDER_ID, name: '系统工具',
    iconIds: SYSTEM_ENTRY_IDS.slice(), groups: [], createdAt: Date.now(),
  };
  page.siteIds.push(folder.id);
  const sites = [];
  const cap = capacityOfPage(page.id);
  for (const item of presetSites) {
    if (page.siteIds.length >= cap) break;
    const site = makeSite(item, page.id);
    sites.push(site);
    page.siteIds.push(site.id);
  }
  return {
    sites, folders: [folder], pages: [page],
    todos: [], notes: [], currentPageId: page.id,
  };
}

/** 把某套工作台数据写进五张工作副本表（单事务，失败回滚）。
 *  升级前的备份可能没有 todos/notes，按空处理。
 *  wsId 会随事务完成广播出去：其它标签页据此判断这套数据现在属于谁。 */
async function writeWorkspaceTables(data, wsId) {
  await db.replaceAll({
    sites: Array.isArray(data.sites) ? data.sites : [],
    folders: Array.isArray(data.folders) ? data.folders : [],
    pages: Array.isArray(data.pages) && data.pages.length
      ? data.pages
      : [{ id: uid('page'), name: '第 1 页', siteIds: [], sortOrder: 0 }],
    todos: Array.isArray(data.todos) ? data.todos : [],
    notes: Array.isArray(data.notes) ? data.notes : [],
  }, { ws: wsId });
}

/**
 * 切换工作台底层数据。返回 true 表示五张表已换，调用方必须 renderAll()。
 * @param {string} fromId 当前五张表归属的工作台
 * @param {string} toId   目标工作台
 * @param {{presetSites?: Array}} options 目标工作台首次打开时要铺的预设站点
 */
export async function switchWorkspaceData(fromId, toId, { presetSites = [] } = {}) {
  if (!toId || fromId === toId) return false;
  /* 1. 当前这套先存档，之后无论怎么切都不会丢 */
  await saveWorkspaceSnapshot(fromId);
  /* 2. 取目标存档；没有就新建一套独立数据 */
  let snap = null;
  try { snap = await db.get(WORKSPACE_STORE, toId); } catch (e) { snap = null; }
  if (!snap) snap = await createWorkspaceData(toId, presetSites);
  /* 3. 覆盖五张工作副本表（壁纸库 / 外观设置 / 本机工具等全局共享内容不受影响） */
  await writeWorkspaceTables(snap, toId);
  /* 4. 原地重填 state：对象引用不变，其它模块持有的 getState() 立即看到新数据 */
  await hydrate();
  const pageId = state.pages.some((p) => p.id === snap.currentPageId)
    ? snap.currentPageId
    : (state.pages[0]?.id || null);
  state.currentPageId = pageId;
  saveMeta({ currentPageId: pageId });
  saveConfig({ dataWorkspaceId: toId }, { silent: true });
  return true;
}

/**
 * 启动自检：五张工作副本表的归属与当前激活工作台不一致时（上次切换被中断、
 * 导入备份、恢复快照）自动对齐。validIds 传入当前存在的工作台 id 列表，
 * 用于清理 activeWorkspace 指向已删除工作台的情况（孤儿数据先存档，不静默丢）。
 */
export async function ensureWorkspaceData(validIds = null) {
  const cfg = loadConfig();
  const active = cfg.activeWorkspace || 'default';
  const owner = cfg.dataWorkspaceId || 'default';
  if (Array.isArray(validIds) && validIds.length && !validIds.includes(active)) {
    await switchWorkspaceData(owner, 'default');
    /* 已删工作台的 Dock 编排里全是它自己的站点 id，切回通用后要换成通用的编排；
       没有记录时用系统工具打底，renderDock 会再清掉无效引用 */
    const map = loadConfig().workspaceDocks || {};
    const dock = Array.isArray(map.default) ? map.default.slice() : SYSTEM_ENTRY_IDS.slice();
    saveConfig({ activeWorkspace: 'default', dockIds: dock }, { silent: true });
    return true;
  }
  if (owner === active) return false;
  return switchWorkspaceData(owner, active);
}

/** 删除某个工作台的存档（删除自定义工作台时调用；不动其它工作台） */
export async function deleteWorkspaceData(id) {
  if (!id) return;
  await db.delete(WORKSPACE_STORE, id);
}

/**
 * 给「已经在用」的工作台补齐三页默认桌面。
 *
 * 为什么是补齐而不是覆盖：老用户的工作台里已经有自己收藏的站点，
 * 直接替换等于把人家的东西删了。这里只做加法——
 *  - 按 URL 去重，已有的站点、已存在的同名文件夹一律跳过；
 *  - 从第 1 页往后找空位，每页留 1 格给「＋添加」，满了才开下一页，最多铺到 3 页；
 *  - 只在首次（或用户主动点「铺满默认三页」）时执行，避免删掉的默认图标自己长回来。
 *
 * @param {string} wsId 目标工作台 id
 * @param {{force?: boolean}} options force = 忽略「已铺过」标记与三页上限之外的判断
 * @returns {{ok: boolean, added: number, reason?: string}}
 */
export async function fillWorkspaceBlueprint(wsId, { force = false } = {}) {
  const bp = resolveBlueprint(wsId);
  if (!bp) return { ok: false, added: 0, reason: 'none' };

  const cfg = loadConfig();
  const filled = { ...(cfg.blueprintFilled || {}) };
  const markDone = () => {
    filled[wsId] = BLUEPRINT_VERSION;
    saveConfig({ blueprintFilled: filled }, { silent: true });
  };

  if (!force && filled[wsId] === BLUEPRINT_VERSION) return { ok: true, added: 0, reason: 'done' };
  /* 已经有三页了就不动：再多铺只会挤乱用户自己的编排 */
  if (!force && state.pages.length >= 3) { markDone(); return { ok: true, added: 0, reason: 'full' }; }

  const MAX_PAGES = 3;
  const limit = Math.max(1, capacityOfPage(null) - 1);
  const urls = new Set(state.sites.map((s) => siteKey(s.url)));
  const folderNames = new Set(state.folders.map((f) => f.name));
  const dirty = new Set();
  let cursor = 0;
  let added = 0;

  const pageAt = async (i) => {
    if (state.pages[i]) return state.pages[i];
    if (i >= MAX_PAGES) return null;
    const page = { id: uid('page'), name: bp[i]?.name || `第 ${i + 1} 页`, siteIds: [], sortOrder: i };
    state.pages.push(page);
    await db.put('pages', page);
    return page;
  };
  /* 只把默认名的「第 N 页」换成蓝图页名，用户改过的名字不碰 */
  const namedPageAt = async (i) => {
    const page = await pageAt(i);
    if (!page) return null;
    const want = bp[i]?.name;
    if (want && /^第\s*\d+\s*页$/.test(page.name || '')) {
      page.name = want;
      dirty.add(page.id);
    }
    return page;
  };
  const takePage = async () => {
    let page = await namedPageAt(cursor);
    while (page && pageUsedUnits(page) + 1 > limit) {
      cursor += 1;
      if (cursor >= MAX_PAGES) return null;
      page = await namedPageAt(cursor);
    }
    return page;
  };

  for (const def of bp) {
    for (const item of def.items) {
      /* 先在「不占位置」的前提下跳过已有的东西，避免白占掉一页的最后几格 */
      if (item.kind === 'site' && urls.has(siteKey(item.site.url))) continue;
      if (item.kind === 'folder' && folderNames.has(item.name)) continue;
      const page = await takePage();
      if (!page) { cursor = MAX_PAGES; break; }

      if (item.kind === 'site') {
        const key = siteKey(item.site.url);
        const site = makeSite(item.site, page.id);
        await db.put('sites', site);
        state.sites.push(site);
        page.siteIds.push(site.id);
        urls.add(key);
        dirty.add(page.id);
        added += 1;
        continue;
      }

      const members = [];
      for (const preset of item.sites) {
        const key = siteKey(preset.url);
        if (urls.has(key)) continue;
        const site = makeSite(preset, page.id);
        await db.put('sites', site);
        state.sites.push(site);
        urls.add(key);
        members.push(site.id);
      }
      if (!members.length) continue;         /* 成员全都有了，不建空文件夹 */
      const folder = {
        id: uid('folder'), name: item.name, iconIds: members,
        size: '1x1', groups: [], createdAt: Date.now(),
      };
      await db.put('folders', folder);
      state.folders.push(folder);
      folderNames.add(item.name);
      page.siteIds.push(folder.id);
      dirty.add(page.id);
      added += members.length;
    }
  }

  if (dirty.size) {
    await Promise.all([...dirty].map((id) => db.put('pages', getPage(id))));
    /* 老工作台的第 1 页可能本来就超容量（比如从 3×6 换到 2×4 没整理过）。
       只补内容不管溢出，渲染时就会被 #home 裁掉，所以这里顺手做一次「溢出顺延」。 */
    await reflowPages({ compact: false });
  }
  markDone();
  return { ok: true, added };
}


export function getState() { return state; }
export function getCurrentPage() {
  return state.pages.find((p) => p.id === state.currentPageId) || state.pages[0];
}
export function currentPageIndex() {
  const page = getCurrentPage();
  return Math.max(0, state.pages.findIndex((p) => p.id === page.id));
}
export function setCurrentPage(id) {
  if (state.pages.some((p) => p.id === id)) {
    state.currentPageId = id;
    saveMeta({ currentPageId: id });
  }
}
export function getSite(id) { return state.sites.find((s) => s.id === id) || null; }
export function getFolder(id) { return state.folders.find((f) => f.id === id) || null; }
export function getPage(id) { return state.pages.find((p) => p.id === id) || null; }

/* ---------------- 容量 ---------------- */
/** 小组件作为“虚拟条目”放进分页，才能和站点一起拖拽/排序 */
export async function syncWidgetSlots() {
  const cfg = loadConfig();
  const present = new Set();
  /* 小组件也可能被收进文件夹，这算"已经出现在界面上"，不再往分页里补 */
  state.folders.forEach((folder) => (folder.iconIds || []).forEach((id) => {
    if (WIDGET_IDS.includes(id)) present.add(id);
  }));
  let changed = false;
  /* 已经手工把小组件收进文件夹的老环境，记下标记，避免以后被当成全新环境再建一次 */
  if (!loadMeta().sysFolderSeeded && state.folders.some((f) => (f.iconIds || []).some((id) => WIDGET_IDS.includes(id)))) {
    saveMeta({ sysFolderSeeded: true });
  }
  state.pages.forEach((page) => {
    const before = page.siteIds.length;
    page.siteIds = page.siteIds.filter((id) => {
      if (!WIDGET_IDS.includes(id)) return true;
      if (!cfg.showWidgets) return false;
      if (present.has(id)) return false;
      present.add(id);
      return true;
    });
    if (page.siteIds.length !== before) changed = true;
  });
  if (cfg.showWidgets && state.pages[0]) {
    const missing = WIDGET_IDS.filter((id) => !present.has(id));
    /* 全新环境（6 个小组件一个都没出现）默认收进一个「系统工具」文件夹，首屏更干净 */
    const freshInstall = missing.length === WIDGET_IDS.length && !loadMeta().sysFolderSeeded;
    if (freshInstall) {
      const folder = { id: SYS_FOLDER_ID, name: '系统工具', iconIds: SYSTEM_ENTRY_IDS.slice(), groups: [] };
      if (!state.folders.some((f) => f.id === folder.id)) {
        state.folders.push(folder);
        await db.put('folders', folder);
      }
      saveMeta({ sysFolderSeeded: true });
      state.pages[0].siteIds = [folder.id, ...state.pages[0].siteIds];
      changed = true;
    } else if (missing.length) {
      state.pages[0].siteIds = [...missing, ...state.pages[0].siteIds];
      changed = true;
    }
  }
  /* 老环境补一次：把本机工具（画板）并进已经存在的「系统工具」文件夹，不动用户其它编排 */
  if (!loadMeta().sysFolderToolsV1) {
    const folder = state.folders.find((f) => f.id === SYS_FOLDER_ID);
    if (folder) {
      const ids = folder.iconIds || (folder.iconIds = []);
      SYSTEM_TOOL_IDS.forEach((id) => { if (!ids.includes(id)) ids.push(id); });
      await db.put('folders', folder);
    }
    saveMeta({ sysFolderToolsV1: true });
  }
  if (changed) await Promise.all(state.pages.map((p) => db.put('pages', p)));
}

export function capacityOfPage(pageId) {
  const layout = currentLayout();
  return Math.max(1, layout.rows * layout.cols);
}

/** 一个条目在网格里占几格：普通图标 1 格，放大后的文件夹 2 / 4 格 */
export function spanOf(itemId, cols = currentLayout().cols) {
  const folder = getFolder(itemId);
  const meta = FOLDER_SIZE_META[folderSizeOf(folder)] || FOLDER_SIZE_META['1x1'];
  return { w: Math.min(meta.w, Math.max(1, cols)), h: Math.min(meta.h, Math.max(1, currentLayout().rows)) };
}

/** 一页实际占用的格数（不是条目数）。放大一个文件夹就等于多占几个位置。 */
export function pageUsedUnits(page) {
  const cols = currentLayout().cols;
  return (page?.siteIds || []).reduce((sum, id) => {
    const s = spanOf(id, cols);
    return sum + s.w * s.h;
  }, 0);
}

/**
 * 把一页的条目按「行优先、只向前找位」排进网格（等价于 CSS Grid 的 sparse 自动放置）。
 * 用 JS 自己算而不是交给 CSS，是为了能提前知道会不会溢出——放不下就先拒绝，
 * 而不是让第 4 行悄悄长到屏幕外面、图标被裁掉。
 * @returns {{placements: Array<{id,row,col,w,h}>, rowsUsed: number, overflow: string[]}}
 *          overflow 非空表示按当前尺寸塞不进 rows 行。
 */
export function packSlots(ids, cols, rows) {
  const c = Math.max(1, cols);
  const maxRows = Math.max(1, rows || currentLayout().rows);
  const grid = [];
  const occupied = (r, x) => !!(grid[r] && grid[r][x]);
  const free = (r, x, w, h) => {
    for (let y = r; y < r + h; y++) for (let k = x; k < x + w; k++) if (occupied(y, k)) return false;
    return true;
  };
  const mark = (r, x, w, h) => {
    for (let y = r; y < r + h; y++) {
      if (!grid[y]) grid[y] = [];
      for (let k = x; k < x + w; k++) grid[y][k] = true;
    }
  };
  const placements = [];
  const overflow = [];
  let row = 0;
  let col = 0;
  let rowsUsed = 0;
  for (let n = 0; n < ids.length; n++) {
    const s = spanOf(ids[n], c);
    const w = Math.min(s.w, c);
    const h = s.h;
    let placed = false;
    let r = row;
    let x = col;
    let guard = 0;
    while (!placed && guard++ < 4000) {
      if (r + h > maxRows) break;          /* 已经超出布局行数：这个条目放不下 */
      if (x + w > c) { r++; x = 0; continue; }
      if (free(r, x, w, h)) {
        mark(r, x, w, h);
        placements.push({ id: ids[n], row: r + 1, col: x + 1, w, h });
        row = r;
        col = x + w;
        rowsUsed = Math.max(rowsUsed, r + h);
        placed = true;
      } else {
        x++;
      }
    }
    if (!placed) {
      /* 行优先装不下就整段顺延，后续条目也跟着走，保证「先放的在前」 */
      overflow.push(...ids.slice(n));
      break;
    }
  }
  return { placements, rowsUsed, overflow };
}

/** 从指定分页开始找有空间的分页；都满则新建一页 */
async function findSpace(startPageId, extra = 1) {
  const start = Math.max(0, state.pages.findIndex((p) => p.id === startPageId));
  for (let i = start; i < state.pages.length; i++) {
    const p = state.pages[i];
    /* 用「格数」而不是「条目数」：一个 2×2 大卡片顶四个图标的位置 */
    if (pageUsedUnits(p) + extra <= capacityOfPage(p.id)) return p.id;
  }
  const page = await addPage();
  return page.id;
}

/* ---------------- 站点 ---------------- */
export async function addSite(data, { placeOnPage = true } = {}) {
  const startPage = data.pageId || state.currentPageId;
  const targetId = placeOnPage ? await findSpace(startPage, 1) : startPage;
  const site = makeSite(data, targetId);
  await db.put('sites', site);
  state.sites.push(site);
  if (!placeOnPage) return { site, pageId: targetId, moved: false };
  const page = getPage(targetId);
  if (page && !page.siteIds.includes(site.id)) {
    page.siteIds.push(site.id);
    await db.put('pages', page);
  }
  return { site, pageId: targetId, moved: targetId !== startPage };
}

/** 记录一次打开，用于「按使用频率排序」 */
export function recordVisit(id) {
  const site = getSite(id);
  if (!site) return;
  site.clicks = Number(site.clicks || 0) + 1;
  site.lastOpenedAt = Date.now();
  db.put('sites', site).catch(() => {});
}

export async function updateSite(id, patch) {
  const site = getSite(id);
  if (!site) return null;
  Object.assign(site, patch);
  await db.put('sites', site);
  return site;
}

/** 其他新标签页改库后重新读取，保留当前浏览的分页 */
export async function reloadFromDB() {
  await hydrate();
  if (!state.pages.some((p) => p.id === state.currentPageId)) {
    state.currentPageId = state.pages[0]?.id || null;
  }
}

export async function deleteSite(id) {
  state.sites = state.sites.filter((s) => s.id !== id);
  purgeDock(id);
  state.pages.forEach((p) => { p.siteIds = p.siteIds.filter((x) => x !== id); });
  state.folders.forEach((f) => { f.iconIds = f.iconIds.filter((x) => x !== id); });
  await db.delete('sites', id);
  await Promise.all(state.pages.map((p) => db.put('pages', p)));
  await Promise.all(state.folders.map((f) => db.put('folders', f)));
}

/** 删除前记录归属关系，供撤销使用 */
export function snapshotSiteLinks() {
  return {
    pages: state.pages.map((p) => ({ id: p.id, siteIds: [...p.siteIds] })),
    folders: state.folders.map((f) => ({ id: f.id, iconIds: [...f.iconIds] })),
  };
}

/** 撤销删除站点：恢复站点本体及其分页 / 文件夹归属 */
export async function undoDeleteSite(site, snapshot) {
  if (!site) return false;
  await db.put('sites', site);
  if (!getSite(site.id)) state.sites.push(site);
  for (const p of snapshot.pages) {
    const page = getPage(p.id);
    if (!page) continue;
    page.siteIds = [...p.siteIds];
    await db.put('pages', page);
  }
  for (const f of snapshot.folders) {
    const folder = getFolder(f.id);
    if (!folder) continue;
    folder.iconIds = [...f.iconIds];
    await db.put('folders', folder);
  }
  await reflowPages();
  return true;
}

/** 把条目从所有分页里移除（用于收纳进文件夹，站点本体保留） */
export async function detachItemFromPages(itemId) {
  state.pages.forEach((p) => { p.siteIds = p.siteIds.filter((x) => x !== itemId); });
  await Promise.all(state.pages.map((p) => db.put('pages', p)));
}

export async function moveItemToPage(itemId, targetPageId) {
  state.pages.forEach((p) => { p.siteIds = p.siteIds.filter((x) => x !== itemId); });
  const target = getPage(targetPageId);
  if (target && !target.siteIds.includes(itemId)) target.siteIds.push(itemId);
  if (target) {
    const site = getSite(itemId);
    if (site) { site.pageId = targetPageId; await db.put('sites', site); }
  }
  await Promise.all(state.pages.map((p) => db.put('pages', p)));
}

/* ---------------- 分页 ---------------- */
export async function addPage(name) {
  const maxOrder = state.pages.reduce((m, p) => Math.max(m, p.sortOrder || 0), -1);
  const page = {
    id: uid('page'),
    name: name || `第 ${state.pages.length + 1} 页`,
    siteIds: [],
    sortOrder: maxOrder + 1,
  };
  await db.put('pages', page);
  state.pages.push(page);
  return page;
}

/** 删除分页：把该页内容迁到第一个分页，绝不丢站点 */
export async function deletePage(id) {
  if (state.pages.length <= 1) throw new Error('至少保留一个分页');
  const idx = state.pages.findIndex((p) => p.id === id);
  if (idx < 0) return;
  const leaving = state.pages[idx];
  state.pages.splice(idx, 1);
  const target = state.pages[0];
  const writes = [];
  leaving.siteIds.forEach((itemId) => {
    if (!target.siteIds.includes(itemId)) target.siteIds.push(itemId);
    const site = getSite(itemId);
    if (site) { site.pageId = target.id; writes.push(db.put('sites', site)); }
  });
  await db.put('pages', target);
  await db.delete('pages', id);
  await Promise.all(writes);
  if (state.currentPageId === id) state.currentPageId = target.id;
  /* 合并后第 1 页可能超容量，重排到后续分页 */
  await reflowPages();
}

export async function renamePage(id, name) {
  const page = getPage(id);
  if (!page) return;
  page.name = String(name || '').trim() || page.name;
  await db.put('pages', page);
}

export async function reorderPages(orderIds) {
  const byId = new Map(state.pages.map((p) => [p.id, p]));
  const next = orderIds.map((id) => byId.get(id)).filter(Boolean);
  next.forEach((p, i) => { p.sortOrder = i; });
  state.pages = next;
  await Promise.all(state.pages.map((p) => db.put('pages', p)));
}

export async function reorderPageItems(pageId, orderedIds) {
  const page = getPage(pageId);
  if (!page) return;
  page.siteIds = orderedIds;
  await db.put('pages', page);
}

/**
 * 布局变化后重排：把每页超出的图标顺延到后面的分页，必要时新建分页。
 * compact=true 时还会把后面分页的内容往前面空位回填、并删掉末尾空分页；
 * 启动时用 compact=false，否则用户手动拖到第 2/3 页的图标会在下次打开时被拉回第 1 页，
 * 手动新建的空分页也会被删掉。
 */
export async function reflowPages({ compact = true } = {}) {
  const cols = currentLayout().cols;
  const rows = currentLayout().rows;

  /* 一页最多能装下的前缀：装不下就整段顺延到下一页，
     而不是让网格长出第 N+1 行、最后一个图标被屏幕裁掉 */
  const fitPrefix = (ids) => {
    const { overflow } = packSlots(ids, cols, rows);
    return { keep: ids.length - overflow.length, overflow };
  };
  const pageSites = async (page, ids) => {
    page.siteIds = ids;
    await db.put('pages', page);
    ids.forEach((id) => {
      const site = getSite(id);
      if (site && site.pageId !== page.id) { site.pageId = page.id; db.put('sites', site); }
    });
  };

  let guard = 0;
  for (let i = 0; i < state.pages.length && guard < 400; i++) {
    guard++;
    const page = state.pages[i];
    const { keep, overflow } = fitPrefix(page.siteIds);
    if (!overflow.length) continue;
    await pageSites(page, page.siteIds.slice(0, keep));
    let rest = overflow;
    let j = i + 1;
    while (rest.length) {
      if (j >= state.pages.length) await addPage();
      const target = state.pages[j];
      const merged = target.siteIds.concat(rest);
      const fit = fitPrefix(merged);
      if (fit.keep > target.siteIds.length) {
        await pageSites(target, merged.slice(0, fit.keep));
        rest = merged.slice(fit.keep);
      }
      if (!rest.length) break;
      j++;
      if (j > 300) break;
    }
  }
  if (!compact) return;
  /* 布局变大时把后面分页的内容回收，避免留下空分页 */
  for (let a = 0; a < state.pages.length; a++) {
    const page = state.pages[a];
    let b = a + 1;
    while (b < state.pages.length) {
      const target = state.pages[b];
      if (!target.siteIds.length) { b++; continue; }
      const merged = page.siteIds.concat(target.siteIds);
      const { keep } = fitPrefix(merged);
      if (keep <= page.siteIds.length) break;   /* 这一页连一个都塞不下了 */
      await pageSites(page, merged.slice(0, keep));
      await pageSites(target, merged.slice(keep));
      b++;
    }
  }
  for (let a = state.pages.length - 1; a >= 1; a--) {
    if (state.pages[a].siteIds.length === 0) {
      const id = state.pages[a].id;
      state.pages.splice(a, 1);
      await db.delete('pages', id);
    }
  }
}

/* ---------------- 文件夹 ---------------- */
export async function addFolder(name, iconIds = [], { placeOnPage = true } = {}) {
  const folder = {
    id: uid('folder'), name: String(name || '新建文件夹').trim() || '新建文件夹',
    iconIds: [...iconIds], size: '1x1', createdAt: Date.now(),
  };
  await db.put('folders', folder);
  state.folders.push(folder);
  if (placeOnPage) {
    const targetId = await findSpace(state.currentPageId, 1);
    const page = getPage(targetId);
    page.siteIds.push(folder.id);
    await db.put('pages', page);
  }
  return folder;
}

export async function updateFolder(id, patch) {
  const folder = getFolder(id);
  if (!folder) return null;
  Object.assign(folder, patch);
  await db.put('folders', folder);
  return folder;
}

/** 删除文件夹：成员站点释放回第一页，不删除站点 */
export async function deleteFolder(id) {
  const folder = getFolder(id);
  if (!folder) return;
  state.folders = state.folders.filter((f) => f.id !== id);
  purgeDock(id);
  state.pages.forEach((p) => { p.siteIds = p.siteIds.filter((x) => x !== id); });
  const first = state.pages[0];
  folder.iconIds.forEach((siteId) => {
    if ((getSite(siteId) || WIDGET_IDS.includes(siteId)) && !state.pages.some((p) => p.siteIds.includes(siteId))) {
      first.siteIds.push(siteId);
    }
  });
  await db.delete('folders', id);
  await Promise.all(state.pages.map((p) => db.put('pages', p)));
  /* 成员站点回填第 1 页后可能超容量，重排到后续分页 */
  await reflowPages();
}

export async function addSiteToFolder(folderId, siteId) {
  const folder = getFolder(folderId);
  if (folder && !folder.iconIds.includes(siteId)) {
    folder.iconIds.push(siteId);
    await db.put('folders', folder);
  }
}

export async function removeSiteFromFolder(folderId, siteId) {
  const folder = getFolder(folderId);
  if (!folder) return;
  folder.iconIds = folder.iconIds.filter((x) => x !== siteId);
  await db.put('folders', folder);
  const first = state.pages[0];
  if ((getSite(siteId) || WIDGET_IDS.includes(siteId)) && !state.pages.some((p) => p.siteIds.includes(siteId))) {
    first.siteIds.push(siteId);
    await db.put('pages', first);
    await reflowPages();
  }
}

/** 只把成员从文件夹里摘出来，**不决定**落到哪一页。
 *  用于「从文件夹拖到桌面」：摘出后由拖放目标决定放哪一页/哪个位置，
 *  比 removeSiteFromFolder 的「一律塞回第 1 页 + 触发 reflow」更贴合手感。 */
export async function takeOutOfFolder(folderId, itemId) {
  const folder = getFolder(folderId);
  if (!folder || !folder.iconIds.includes(itemId)) return false;
  folder.iconIds = folder.iconIds.filter((x) => x !== itemId);
  await db.put('folders', folder);
  return true;
}

export async function reorderFolder(folderId, iconIds) {
  const folder = getFolder(folderId);
  if (!folder) return;
  folder.iconIds = iconIds;
  await db.put('folders', folder);
}

/* ---------------- 壁纸 ---------------- */
export async function addWallpaper(data) {
  const wp = {
    id: data.id || uid('wp'),
    src: data.src,
    type: data.type || 'builtin',
    name: data.name || '',
    favorite: !!data.favorite,
    addedAt: data.addedAt || Date.now(),
  };
  await db.put('wallpapers', wp);
  state.wallpapers.push(wp);
  return wp;
}
export async function updateWallpaper(id, patch) {
  const wp = state.wallpapers.find((w) => w.id === id);
  if (!wp) return null;
  Object.assign(wp, patch);
  await db.put('wallpapers', wp);
  return wp;
}
export async function deleteWallpaper(id) {
  state.wallpapers = state.wallpapers.filter((w) => w.id !== id);
  await db.delete('wallpapers', id);
}
export function getWallpaper(id) { return state.wallpapers.find((w) => w.id === id) || null; }

/* ---------------- 待办 ---------------- */
export async function addTodo(text) {
  const todo = { id: uid('todo'), text: String(text || '').trim(), done: false, createdAt: Date.now() };
  if (!todo.text) return null;
  await db.put('todos', todo);
  state.todos.push(todo);
  return todo;
}
export async function toggleTodo(id, done) {
  const todo = state.todos.find((t) => t.id === id);
  if (!todo) return;
  todo.done = done;
  await db.put('todos', todo);
}
export async function deleteTodo(id) {
  state.todos = state.todos.filter((t) => t.id !== id);
  await db.delete('todos', id);
}
export function pendingTodoCount() { return state.todos.filter((t) => !t.done).length; }

/* ---------------- 笔记 ---------------- */
export async function saveNote(text) {
  state.note = { id: 'main', text: String(text || ''), updatedAt: Date.now() };
  await db.put('notes', state.note);
  return state.note;
}
export function getNote() { return state.note; }

/* ---------------- 备份 ---------------- */
export async function exportAll() {
  /* 先把当前工作台最新的三张表写进存档，避免导出时漏掉刚改过、还没切换过的标签 */
  await saveWorkspaceSnapshot();
  const cfg = loadConfig();
  return {
    sites: await db.getAll('sites'),
    folders: await db.getAll('folders'),
    pages: await db.getAll('pages'),
    wallpapers: await db.getAll('wallpapers'),
    todos: await db.getAll('todos'),
    notes: await db.getAll('notes'),
    /* 多工作台：所有工作台各自的存档 + 导出时激活的是哪一个 */
    workspaces: await db.getAll(WORKSPACE_STORE),
    activeWorkspace: cfg.activeWorkspace || 'default',
    dataWorkspaceId: cfg.dataWorkspaceId || cfg.activeWorkspace || 'default',
    workspaceCurrentPageId: state.currentPageId,
  };
}

const IMPORT_TABLES = ['sites', 'folders', 'pages', 'wallpapers', 'todos', 'notes'];
const TABLE_LIMITS = { sites: 20000, folders: 5000, pages: 5000, wallpapers: 5000, todos: 20000, notes: 100 };

/**
 * 备份数据的记录级校验（importAll 内部调用）。
 * 原则：结构性问题（不是对象 / formatVersion 过新 / 数量离谱）直接拒绝；
 * 单条记录问题（id 非法、网址畸形、引用悬空）跳过该条并记录说明，不拖垮整库。
 * 输入里没有的表不会出现在输出里——replaceAll 只覆盖给出的表，防止老备份清空现有数据。
 * @returns {{ok:boolean, reason?:string, data?:object, issues?:string[]}}
 */
export function sanitizeImport(raw) {
  const issues = [];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, reason: '备份内容不是对象' };
  /* formatVersion 2 起备份含 workspaces 存档表；3 起含图标主题（theme/iconStyle/plate/ink）。
     高版本一律拒绝——静默导入会把不认识的字段丢掉，等于悄悄改用户的桌面。 */
  if (raw.formatVersion != null && Number(raw.formatVersion) > 3) {
    return { ok: false, reason: `备份来自更新的格式（formatVersion ${raw.formatVersion}），请先升级 TAB STUDIO` };
  }
  const isId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 64;
  const out = {};

  for (const name of IMPORT_TABLES) {
    const list = raw[name];
    if (!Array.isArray(list)) continue; /* 老备份可能没有该表：保持现状，不覆盖 */
    if (list.length > TABLE_LIMITS[name]) {
      return { ok: false, reason: `备份中「${name}」数量异常（${list.length} 条），已拒绝` };
    }
    out[name] = list;
  }

  /* 站点：必须有合法 id 与 http(s) 网址；其余字段原样保留 */
  if (out.sites) {
    const seen = new Set();
    out.sites = out.sites.filter((s, i) => {
      if (!s || typeof s !== 'object' || !isId(s.id)) { issues.push(`站点第 ${i + 1} 条 id 非法，已跳过`); return false; }
      if (!/^https?:\/\//i.test(String(s.url || ''))) { issues.push(`站点「${s.name || s.id}」网址非法，已跳过`); return false; }
      if (seen.has(s.id)) { issues.push(`站点 id 重复（${s.id}），已跳过后者`); return false; }
      seen.add(s.id);
      return true;
    });
    const STYLES = ['auto', 'brand', 'mono', 'concept', 'letter'];
    const PLATE_OK = ['brand', 'tint', 'flat', 'none'];
    out.sites.forEach((s) => {
      s.name = String(s.name || '').slice(0, 200);
      /* 图标覆盖字段：非法值一律当「没设过」，交给主题决定，避免坏备份把图标画成空白 */
      if (s.iconStyle && !STYLES.includes(s.iconStyle)) delete s.iconStyle;
      if (s.plate && !PLATE_OK.includes(s.plate)) delete s.plate;
      if (s.ink && !/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(String(s.ink))) delete s.ink;
      if (s.cat) s.cat = String(s.cat).slice(0, 40);
    });
  }
  /* 文件夹：iconIds 必须是字符串数组 */
  if (out.folders) {
    const seen = new Set();
    out.folders = out.folders.filter((f, i) => {
      if (!f || typeof f !== 'object' || !isId(f.id)) { issues.push(`文件夹第 ${i + 1} 条 id 非法，已跳过`); return false; }
      if (seen.has(f.id)) { issues.push(`文件夹 id 重复（${f.id}），已跳过后者`); return false; }
      seen.add(f.id);
      return true;
    });
    out.folders.forEach((f) => {
      f.iconIds = (Array.isArray(f.iconIds) ? f.iconIds : []).filter(isId);
      f.name = String(f.name || '文件夹').slice(0, 200);
      /* 外框尺寸：只认四个合法值，旧备份（没有该字段）按标准尺寸处理 */
      f.size = FOLDER_SIZES.includes(f.size) ? f.size : '1x1';
    });
  }
  /* 壁纸：src 只接受本地路径、http(s)、data:、gradient: 四种形态 */
  if (out.wallpapers) {
    const SRC_OK = /^(images\/|https?:\/\/|data:|gradient:)/i;
    const seen = new Set();
    out.wallpapers = out.wallpapers.filter((w, i) => {
      if (!w || typeof w !== 'object' || !isId(w.id)) { issues.push(`壁纸第 ${i + 1} 条 id 非法，已跳过`); return false; }
      if (!SRC_OK.test(String(w.src || ''))) { issues.push(`壁纸「${w.name || w.id}」地址形态异常，已跳过`); return false; }
      if (seen.has(w.id)) return false;
      seen.add(w.id);
      return true;
    });
  }
  if (out.todos) {
    out.todos = out.todos.filter((t, i) => {
      if (!t || typeof t !== 'object' || !isId(t.id)) { issues.push(`待办第 ${i + 1} 条非法，已跳过`); return false; }
      t.text = String(t.text || '').slice(0, 2000);
      return true;
    });
  }
  if (out.notes) {
    out.notes = out.notes.filter((n, i) => {
      if (!n || typeof n !== 'object' || !isId(n.id)) { issues.push(`笔记第 ${i + 1} 条非法，已跳过`); return false; }
      n.text = String(n.text || '');
      return true;
    });
  }

  /* 分页：siteIds 只保留指向已知对象（站点/文件夹/小组件）的引用；
   * 若备份没给站点/文件夹表则无从核对，仅去掉非字符串 */
  if (out.pages) {
    const slotIds = new Set([
      ...(out.sites || []).map((s) => s.id),
      ...(out.folders || []).map((f) => f.id),
    ]);
    const canCheck = raw.sites != null && raw.folders != null;
    WIDGET_IDS.forEach((id) => slotIds.add(id));
    const seen = new Set();
    out.pages = out.pages.filter((p, i) => {
      if (!p || typeof p !== 'object' || !isId(p.id)) { issues.push(`分页第 ${i + 1} 条 id 非法，已跳过`); return false; }
      if (seen.has(p.id)) { issues.push(`分页 id 重复（${p.id}），已跳过后者`); return false; }
      seen.add(p.id);
      return true;
    });
    out.pages.forEach((p, i) => {
      const kept = (Array.isArray(p.siteIds) ? p.siteIds : []).filter(isId);
      if (canCheck) {
        const known = kept.filter((x) => slotIds.has(x));
        if (known.length !== kept.length) issues.push(`第 ${i + 1} 页清理了 ${kept.length - known.length} 个悬空引用`);
        p.siteIds = known;
      } else {
        p.siteIds = kept;
      }
      p.name = String(p.name || `第 ${i + 1} 页`).slice(0, 60);
    });
  }
  /* 多工作台存档：每条 {id, sites, folders, pages, todos, notes, currentPageId}。
   * 旧备份没有这个字段时不给出 out.workspaces，replaceAll 就不会动 workspaces 表，
   * 从而保留机器上其它工作台的数据。 */
  if (Array.isArray(raw.workspaces)) {
    if (raw.workspaces.length > 64) {
      return { ok: false, reason: `备份中工作台数量异常（${raw.workspaces.length} 个），已拒绝` };
    }
    const isWsId = (v) => typeof v === 'string' && v.length > 0 && v.length <= 64;
    const seenWs = new Set();
    out.workspaces = [];
    raw.workspaces.forEach((w, i) => {
      if (!w || typeof w !== 'object' || !isWsId(w.id)) {
        issues.push(`工作台存档第 ${i + 1} 条 id 非法，已跳过`); return;
      }
      if (seenWs.has(w.id)) { issues.push(`工作台「${w.id}」存档重复，已跳过后者`); return; }
      seenWs.add(w.id);
      /* 升级前的存档只有核心三张表，todos/notes 允许缺省 */
      if (!CORE_WORKSPACE_TABLES.every((k) => Array.isArray(w[k]))) {
        issues.push(`工作台「${w.id}」存档结构异常，已跳过`); return;
      }
      /* 单个工作台的表也要限量，避免畸形备份灌爆 IndexedDB */
      if (WORKSPACE_TABLES.some((k) => Array.isArray(w[k]) && w[k].length > TABLE_LIMITS[k])) {
        issues.push(`工作台「${w.id}」数据量异常，已跳过`); return;
      }
      const sites = w.sites.filter((s) => s && typeof s === 'object' && isWsId(s.id)
        && /^https?:\/\//i.test(String(s.url || '')));
      const folders = w.folders.filter((f) => f && typeof f === 'object' && isWsId(f.id))
        .map((f) => ({
          ...f,
          iconIds: (Array.isArray(f.iconIds) ? f.iconIds : []).filter(isWsId),
          name: String(f.name || '文件夹').slice(0, 200),
        }));
      let pages = w.pages.filter((p) => p && typeof p === 'object' && isWsId(p.id))
        .map((p) => ({
          ...p,
          siteIds: (Array.isArray(p.siteIds) ? p.siteIds : []).filter(isWsId),
          name: String(p.name || '第 1 页').slice(0, 60),
        }));
      if (!pages.length) pages = [{ id: uid('page'), name: '第 1 页', siteIds: [], sortOrder: 0 }];
      const todos = (Array.isArray(w.todos) ? w.todos : [])
        .filter((t) => t && typeof t === 'object' && isWsId(t.id))
        .map((t) => ({ ...t, text: String(t.text || '').slice(0, 2000) }));
      const notes = (Array.isArray(w.notes) ? w.notes : [])
        .filter((n) => n && typeof n === 'object' && isWsId(n.id))
        .map((n) => ({ ...n, text: String(n.text || '') }));
      out.workspaces.push({
        id: w.id,
        sites, folders, pages, todos, notes,
        currentPageId: typeof w.currentPageId === 'string' ? w.currentPageId : null,
        updatedAt: Number(w.updatedAt) || Date.now(),
      });
    });
  }

  if (!out.pages || !out.pages.length) {
    out.pages = [{ id: uid('page'), name: '第 1 页', siteIds: [], sortOrder: 0 }];
    issues.push('备份没有可用分页，已补一页');
  }
  return { ok: true, data: out, issues };
}

export async function importAll(data) {
  const check = sanitizeImport(data);
  if (!check.ok) throw new Error(check.reason || '备份数据校验失败');
  /* 只覆盖校验输出里真实存在的表（输入没有的表保持原样） */
  const targetId = data.activeWorkspace || loadConfig().activeWorkspace || 'default';
  await db.replaceAll(check.data, { ws: targetId });
  /* 备份里的 sites/folders/pages 是导出时「当前工作台」的工作副本。
     若带了工作台存档，则以 activeWorkspace 对应的存档为准重新载入，避免张冠李戴。 */
  const snap = Array.isArray(check.data.workspaces)
    ? check.data.workspaces.find((w) => w.id === targetId)
    : null;
  if (snap) await writeWorkspaceTables(snap, targetId);
  await hydrate();
  if (state.pages.length === 0) await seed();
  const remembered = snap?.currentPageId || data.workspaceCurrentPageId;
  if (remembered && state.pages.some((p) => p.id === remembered)) state.currentPageId = remembered;
  else if (!state.pages.some((p) => p.id === state.currentPageId)) state.currentPageId = state.pages[0].id;
  saveMeta({ currentPageId: state.currentPageId });
  /* 两个键一起对齐：若备份里缺 config（手工构造/损坏备份），panel.js 后面那次
     saveConfig 就没有 activeWorkspace 可覆盖，只对齐 dataWorkspaceId 会让
     「界面显示的工作台」与「三张表真正归属」分家，启动自检会把数据记错台。 */
  saveConfig({ dataWorkspaceId: targetId, activeWorkspace: targetId }, { silent: true });
  /* 备份可能是在「隐藏小组件」时导出的：按当前配置补回槽位，再按容量重排 */
  await syncWidgetSlots();
  await reflowPages();
  return { state, issues: check.issues };
}
