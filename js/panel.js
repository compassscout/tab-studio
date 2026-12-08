/* panel.js — 右侧面板：开合 / 添加 / 我的 / 顶部菜单 */
import { getState, addSite, exportAll, importAll, getCurrentPage, addWallpaper, WIDGET_IDS, syncWidgetSlots, reflowPages } from './store.js';
import { loadConfig, saveConfig, applyConfig, loadMeta, saveMeta } from './config.js';
import { GROUPS, CATEGORIES, presetsByScope } from './presets.js';
import { paintIcon, clearIconCache } from './favicon.js';
import { normalizeUrl, hostNameOf, toast, downloadFile, todayISO, nowISO, debounce, hasTabs, hasDesktop, escapeHtml } from './utils.js';
import { renderAll } from './render.js';
import { initSettings, refreshSettingsUI } from './settings.js';
import { confirmAction } from './dialog.js';
import { openHistory, openBookmarks } from './browserdata.js';
import { refreshThumb, seedWallpapers, randomNext } from './wallpaper.js';
import { latestBackupTime, restoreLatestBackup } from './db.js';
import { visibleTools, openTool, refreshToolAvailability } from './tools.js';

let addGroup = 'daily';      /* 一级场景组，默认「常用」，避免一打开就是 200 条全量列表 */
let addCategory = 'all';     /* 组内细分分类，'all' = 该组全部 */
let addKeyword = '';
let currentTab = 'add';
let inited = false;

function app() { return window.app || {}; }

/* ---------------- 开合 ---------------- */
export function openPanel(tab = 'add') {
  document.body.classList.add('panel-open');
  document.getElementById('panel')?.classList.add('open');
  document.getElementById('panel-overlay')?.classList.add('open');
  switchTab(tab);
}
export function closePanel() {
  document.body.classList.remove('panel-open');
  document.getElementById('panel')?.classList.remove('open');
  document.getElementById('panel-overlay')?.classList.remove('open');
}
export function switchTab(tab) {
  currentTab = tab;
  document.querySelectorAll('.panel-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
  document.querySelectorAll('.panel-page').forEach((p) => p.classList.toggle('active', p.dataset.page === tab));
  const body = document.getElementById('panel-body');
  if (body) body.scrollTop = 0;
  if (tab === 'me') { refreshStats(); renderToolList(); }
  if (tab === 'settings') refreshSettingsUI();
}

/* ---------------- 添加 ----------------
 * 两级筛选：第一行场景组（GROUPS），第二行只显示该组的细分分类（CATEGORIES）。
 * 这样分类可以拆得很细而不至于几十个 chip 挤满面板；点组默认看该组全部，
 * 想再收窄才点分类。搜索时跨全库，顶部会标明搜索范围。 */
function chip(label, active, onClick) {
  const btn = document.createElement('button');
  btn.className = 'chip' + (active ? ' active' : '');
  btn.textContent = label;
  btn.addEventListener('click', onClick);
  return btn;
}

function renderCategories() {
  const groupsWrap = document.getElementById('add-groups');
  const catsWrap = document.getElementById('add-cats');
  if (!groupsWrap || !catsWrap) return;
  groupsWrap.innerHTML = '';
  catsWrap.innerHTML = '';

  GROUPS.forEach((g) => {
    groupsWrap.appendChild(chip(g.label, addGroup === g.id, () => {
      addGroup = g.id;
      addCategory = 'all';
      renderCategories();
      renderAddList();
    }));
  });

  const cats = addGroup === 'all'
    ? [{ id: 'all', label: '全部站点' }]
    : [{ id: 'all', label: '全部' }, ...CATEGORIES.filter((c) => c.group === addGroup)];
  cats.forEach((cat) => {
    catsWrap.appendChild(chip(cat.label, addCategory === cat.id, () => {
      addCategory = cat.id;
      renderCategories();
      renderAddList();
    }));
  });
}

function renderAddList() {
  const list = document.getElementById('add-list');
  if (!list) return;
  list.innerHTML = '';
  const items = presetsByScope(addGroup, addCategory, addKeyword);
  if (addKeyword) {
    const scope = document.createElement('div');
    scope.className = 'add-scope';
    scope.textContent = `搜索「${addKeyword}」· ${items.length} 个结果（跨全部分类）`;
    list.appendChild(scope);
  }
  if (!items.length) {
    list.innerHTML = '<div class="add-empty">没有找到匹配的站点，换个关键词试试。</div>';
    return;
  }
  items.forEach((preset) => {
    const row = document.createElement('div');
    row.className = 'add-item';
    const icon = document.createElement('div');
    icon.className = 'ai-icon';
    paintIcon(icon, { name: preset.name, url: preset.url, color: preset.color, iconType: 'auto' }, { size: 32 });
    const text = document.createElement('div');
    text.className = 'ai-text';
    text.innerHTML = `<div class="ai-name">${escapeHtml(preset.name)}</div><div class="ai-desc">${escapeHtml(preset.desc)}</div>`;
    const add = document.createElement('button');
    add.className = 'ai-add';
    add.title = '添加到当前分页';
    add.innerHTML = '<svg><use href="#i-plus"/></svg>';
    add.addEventListener('click', async () => {
      const result = await addSite({
        name: preset.name, url: preset.url, color: preset.color,
        description: preset.desc, pageId: getCurrentPage().id,
      });
      renderAll();
      toast(result.moved ? `当前页已满，已添加到「${getState().pages.find((p) => p.id === result.pageId)?.name}」` : `已添加「${preset.name}」`);
    });
    row.appendChild(icon); row.appendChild(text); row.appendChild(add);
    list.appendChild(row);
  });
}

async function addCurrentPage() {
  /* 桌面版：没有浏览器标签概念，取应用内最后打开的那个网页 */
  if (hasDesktop()) {
    let last = null;
    try { last = await window.desktop.getLastPage?.(); } catch (e) { last = null; }
    if (!last || !/^https?:\/\//i.test(last.url || '')) {
      app().openSiteEditor?.(null);
      toast('先在应用里打开一个网页，或手动填写网址');
      return;
    }
    const title = last.title || hostNameOf(last.url);
    const result = await addSite({ name: title, url: last.url, color: '#4c8bf5', pageId: getCurrentPage().id });
    renderAll();
    toast(result.moved
      ? `已添加「${title}」，当前页已满，已顺延到后续页面`
      : `已添加「${title}」`);
    return;
  }
  if (!hasTabs()) {
    /* 网页版降级：把当前窗口地址当作「当前页」收藏 */
    const url = location.href;
    if (!/^https?:\/\//i.test(url)) { toast('当前页面无法添加'); return; }
    const result = await addSite({
      name: document.title || hostNameOf(url),
      url,
      color: '#4c8bf5',
      pageId: getCurrentPage().id,
    });
    renderAll();
    toast(result.moved
      ? `已添加「${document.title || hostNameOf(url)}」，当前页已满，已顺延到后续页面`
      : `已添加「${document.title || hostNameOf(url)}」`);
    return;
  }
  try {
    const tabs = await new Promise((resolve, reject) => {
      chrome.tabs.query({}, (list) => {
        if (chrome.runtime.lastError) reject(chrome.runtime.lastError);
        else resolve(list || []);
      });
    });
    const candidates = tabs.filter((t) => /^https?:\/\//i.test(t.url || '') && !t.url.startsWith(chrome.runtime.getURL('')));
    candidates.sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
    const tab = candidates[0];
    if (!tab) { toast('没有可添加的网页'); return; }
    const title = tab.title || hostNameOf(tab.url);
    const result = await addSite({
      name: title,
      url: tab.url,
      color: '#4c8bf5',
      pageId: getCurrentPage().id,
    });
    renderAll();
    toast(result.moved
      ? `已添加「${title}」，当前页已满，已顺延到后续页面`
      : `已添加「${title}」`);
  } catch (e) {
    toast('获取当前页面失败');
  }
}

/* ---------------- 我的 ---------------- */
function refreshStats() {
  const { sites, folders, pages } = getState();
  const set = (id, v) => { const el = document.getElementById(id); if (el) el.textContent = String(v); };
  set('stat-sites', sites.length);
  set('stat-folders', folders.length);
  set('stat-pages', pages.length);
}

/* 「本机工具」列表：从注册表渲染，桌面壳扫描不到目录的工具自动隐藏 */
function renderToolList() {
  const wrap = document.getElementById('tool-list');
  if (!wrap) return;
  const tools = visibleTools();
  wrap.innerHTML = '';
  if (!tools.length) {
    const tip = document.createElement('div');
    tip.className = 'tool-empty';
    tip.textContent = '没有可用的本机工具。';
    wrap.appendChild(tip);
    return;
  }
  tools.forEach((tool) => {
    const row = document.createElement('div');
    row.className = 'card-row';
    const info = document.createElement('div');
    info.innerHTML = `<div class="card-title">${escapeHtml(tool.name)}</div>
      <div class="tool-desc">${escapeHtml(tool.desc || '')}</div>`;
    const actions = document.createElement('div');
    actions.className = 'btn-row';
    const open = document.createElement('button');
    open.className = 'btn primary';
    open.textContent = '打开';
    open.addEventListener('click', () => openTool(tool.id));
    const pin = document.createElement('button');
    pin.className = 'btn ghost';
    pin.textContent = '固定到 Dock';
    pin.addEventListener('click', () => window.app?.pinDock?.(`tool-${tool.id}`));
    actions.appendChild(open);
    actions.appendChild(pin);
    row.appendChild(info);
    row.appendChild(actions);
    wrap.appendChild(row);
  });
}

function refreshProfile() {
  const meta = loadMeta();
  const avatar = document.getElementById('me-avatar');
  const name = document.getElementById('me-name');
  if (name && document.activeElement !== name) name.value = meta.nickname || '';
  if (avatar) {
    if (meta.avatar) {
      avatar.textContent = '';
      avatar.style.backgroundImage = `url("${meta.avatar}")`;
    } else {
      avatar.style.backgroundImage = '';
      avatar.textContent = (meta.nickname || 'C').slice(0, 1).toUpperCase();
    }
  }
}

async function doExport() {
  const data = await exportAll();
  const payload = {
    version: 2,
    app: 'compass-newtab',
    formatVersion: 3, /* 3 = 在 2 的多工作台存档之上，增加图标主题与站点图标覆盖字段 */
    exportedAt: nowISO(),
    data: { ...data, config: loadConfig() },
  };
  downloadFile(`TABSTUDIO-Backup-${todayISO()}.infinity`, JSON.stringify(payload, null, 2));
  saveMeta({ lastBackup: nowISO() });
  toast('备份已导出');
}

function validBackup(obj) {
  if (!obj || typeof obj !== 'object') return false;
  if (!obj.data || typeof obj.data !== 'object') return false;
  return ['sites', 'folders', 'pages'].every((k) => Array.isArray(obj.data[k]));
}

async function doImport(file) {
  let text;
  try { text = await file.text(); } catch (e) { toast('文件读取失败'); return; }
  let parsed;
  try { parsed = JSON.parse(text); } catch (e) { toast('备份文件解析失败，现有数据未改动'); return; }
  if (!validBackup(parsed)) { toast('备份结构不完整，现有数据未改动'); return; }
  const ok = await confirmAction('导入会覆盖所有工作台的标签、文件夹、分页、待办、笔记与设置，确定继续？', { okText: '导入', danger: true });
  if (!ok) return;
  try {
    /* 记录级校验：畸形条目跳过，结构性问题在写库前抛出（现有数据不动） */
    const { issues } = await importAll({ ...parsed.data, formatVersion: parsed.formatVersion });
    if (parsed.data.config && typeof parsed.data.config === 'object') {
      /* 旧格式备份没有多工作台存档：只恢复外观等设置，保留本机的工作台结构，
         否则本机其它工作台的定义会被覆盖、它们的存档变成不可达的孤儿 */
      const cfgPatch = { ...parsed.data.config };
      if (!Array.isArray(parsed.data.workspaces)) {
        ['activeWorkspace', 'dataWorkspaceId', 'workspaceCustom', 'workspaceDocks', 'dockIds']
          .forEach((k) => delete cfgPatch[k]);
      }
      saveConfig(cfgPatch, { silent: true });
      applyConfig(loadConfig());
    }
    /* 备份恢复出来的 config 可能来自旧版本（没有 dataWorkspaceId）；
       明确写一次，保证三张工作副本表的归属与激活工作台一致 */
    saveConfig({ dataWorkspaceId: loadConfig().activeWorkspace || 'default' }, { silent: true });
    if (getState().wallpapers.length === 0) await seedWallpapers();
    renderAll();
    refreshStats();
    refreshSettingsUI();
    refreshProfile();
    refreshThumb();
    if (!getState().wallpapers.some((w) => w.id === loadMeta().wallpaperId)) randomNext();
    if (issues && issues.length) toast(`导入完成，但跳过了 ${issues.length} 处异常数据`, 5200);
    else toast('导入完成');
  } catch (e) {
    toast(e && e.message ? `导入被拒绝：${e.message}（现有数据未改动）` : '导入失败，现有数据未改动', 5200);
  }
}

async function doRepair() {
  const { sites, folders, pages } = getState();
  const summary = [];
  let fixedSites = 0;
  sites.forEach((s) => {
    if (!/^https?:\/\//i.test(s.url || '')) { s.url = 'https://example.com'; fixedSites++; summary.push(`修正站点「${s.name}」的网址`); }
    if (!s.color) s.color = '#4c8bf5';
    if (!s.iconType) s.iconType = 'auto';
  });
  /* 小组件是把 id 放在分页里的“虚拟条目”，不属于 sites/folders，
     过滤时如果只认站点和文件夹，会把小组件槽位全部删掉 */
  const validItems = new Set([...sites.map((s) => s.id), ...folders.map((f) => f.id), ...WIDGET_IDS]);
  let droppedItems = 0;
  const seen = new Set();
  pages.forEach((p) => {
    if (!Array.isArray(p.siteIds)) p.siteIds = [];
    const before = p.siteIds.length;
    p.siteIds = p.siteIds.filter((id) => {
      if (!validItems.has(id) || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    droppedItems += before - p.siteIds.length;
  });
  if (droppedItems) summary.push(`清理 ${droppedItems} 个失效/重复的图标引用`);
  /* 文件夹里指向已删除站点的成员也要清掉，否则卡片会显示空位 */
  let droppedMembers = 0;
  folders.forEach((f) => {
    if (!Array.isArray(f.iconIds)) f.iconIds = [];
    const before = f.iconIds.length;
    f.iconIds = f.iconIds.filter((id) => sites.some((s) => s.id === id) || WIDGET_IDS.includes(id));
    droppedMembers += before - f.iconIds.length;
    /* 分栏视图的栏目里也要清掉悬空引用 */
    if (Array.isArray(f.groups)) {
      f.groups.forEach((g) => {
        if (!Array.isArray(g.iconIds)) { g.iconIds = []; return; }
        g.iconIds = g.iconIds.filter((id) => f.iconIds.includes(id));
      });
    }
  });
  if (droppedMembers) summary.push(`清理文件夹里 ${droppedMembers} 个失效成员`);
  const { db } = await import('./db.js');
  await Promise.all(pages.map((p) => db.put('pages', p)));
  await Promise.all(sites.map((s) => db.put('sites', s)));
  await Promise.all(folders.map((f) => db.put('folders', f)));
  await syncWidgetSlots();
  await reflowPages();
  renderAll();
  await confirmAction(summary.length ? `修复完成：${summary.slice(0, 6).join('；')}` : '数据检查通过，没有发现需要修复的内容。', { okText: '知道了', danger: false });
}

/* ---------------- 顶部按钮与快捷页 ---------------- */
function initTopMenu() {
  const btn = document.getElementById('menu-btn');
  if (!btn) return;
  /* Infinity 同款交互：右上角按钮直接滑出右侧抽屉，落在「快捷」页 */
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    openPanel('quick');
  });
  const grid = document.querySelector('.panel-page[data-page="quick"] .quick-grid');
  if (!grid) return;
  grid.querySelectorAll('.quick-tile').forEach((tile) => {
    tile.addEventListener('click', () => {
      const act = tile.dataset.act;
      if (act === 'add-tab') { switchTab('add'); return; }
      /* 其余动作都会弹独立模态：先收起抽屉再打开，避免两层叠加 */
      closePanel();
      if (act === 'add-site') app().openSiteEditor?.(null);
      else if (act === 'new-folder') app().newFolder?.();
      else if (act === 'wallpaper') app().openWallpaperLibrary?.();
      else if (act === 'history') openHistory();
      else if (act === 'bookmarks') openBookmarks();
    });
  });
}

/* ---------------- 初始化 ---------------- */
export function initPanel() {
  if (inited) return;
  inited = true;

  document.querySelectorAll('.panel-tab').forEach((tab) => {
    tab.addEventListener('click', () => switchTab(tab.dataset.tab));
  });
  document.getElementById('panel-close')?.addEventListener('click', closePanel);
  document.getElementById('panel-overlay')?.addEventListener('click', closePanel);

  renderCategories();
  renderAddList();
  document.getElementById('add-search')?.addEventListener('input', debounce((e) => {
    addKeyword = e.target.value;
    renderAddList();
  }, 180));
  document.getElementById('add-current')?.addEventListener('click', addCurrentPage);

  refreshProfile();
  refreshStats();
  renderToolList();
  /* 桌面壳会扫描 tools/ 目录：扫完再渲染一次，缺目录的工具就不会出现在列表里 */
  refreshToolAvailability().then(() => renderToolList());
  document.getElementById('me-name')?.addEventListener('input', debounce((e) => {
    saveMeta({ nickname: e.target.value.trim() });
    refreshProfile();
  }, 300));
  document.getElementById('me-avatar')?.addEventListener('click', () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.addEventListener('change', async () => {
      const file = input.files?.[0];
      if (!file) return;
      const { readFileAsDataURL, compressImage } = await import('./utils.js');
      const raw = await readFileAsDataURL(file);
      const data = await compressImage(raw, 160, 0.85);
      saveMeta({ avatar: data });
      refreshProfile();
      toast('头像已更新');
    });
    input.click();
  });
  document.getElementById('export-btn')?.addEventListener('click', doExport);
  document.getElementById('import-btn')?.addEventListener('click', () => document.getElementById('import-file')?.click());
  document.getElementById('import-file')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) doImport(file);
  });
  document.getElementById('repair-btn')?.addEventListener('click', doRepair);
  document.getElementById('smart-organize-btn')?.addEventListener('click', async () => {
    const { organizeWithRules } = await import('./smartgroup.js');
    await organizeWithRules();
    refreshStats();
  });
  document.getElementById('smart-ai-btn')?.addEventListener('click', async () => {
    const { organizeWithAI } = await import('./smartgroup.js');
    await organizeWithAI();
    refreshStats();
  });
  document.getElementById('icon-cache-btn')?.addEventListener('click', async () => {
    await clearIconCache();
    renderAll();
    toast('图标缓存已清空，将重新获取');
  });

  document.getElementById('restore-backup-btn')?.addEventListener('click', async () => {
    const ts = await latestBackupTime();
    if (!ts) { toast('还没有自动备份（每天首次打开时生成一份）'); return; }
    const when = new Date(ts).toLocaleString();
    const ok = await confirmAction(`将用 ${when} 的快照覆盖所有工作台的标签、文件夹、分页、待办与笔记，并回到快照所在的工作台。壁纸和外观设置不受影响。`, { okText: '恢复' });
    if (!ok) return;
    await restoreLatestBackup();
    location.reload();
  });
  document.getElementById('about-btn')?.addEventListener('click', () => {
    toast('快捷键：Ctrl/⌘+T 新标签页 · 输入即搜索 · Enter 打开');
  });

  initSettings();
  initTopMenu();
}

export { refreshProfile, refreshStats };
