/* folder.js — 站点编辑弹窗 + 文件夹弹窗（收纳/移出/排序/打开全部） */
import {
  getState, getSite, getFolder, addSite, updateSite, addSiteToFolder,
  removeSiteFromFolder, reorderFolder, updateFolder, deleteFolder, getCurrentPage, addFolder,
  FOLDER_SIZES, FOLDER_SIZE_META, folderSizeOf, packSlots,
} from './store.js';
import { loadConfig, saveConfig, currentLayout } from './config.js';
import { normalizeUrl, hostNameOf, toast, openUrl, readFileAsDataURL, compressImage, firstChar, uid } from './utils.js';
import { paintIcon } from './favicon.js';
import { renderAll, renderGrid } from './render.js';
import { getTool, openTool, isToolAvailable } from './tools.js';
import { openModal, closeModal, confirmAction, askText } from './dialog.js';

const COLORS = ['#4c8bf5', '#ff6b6b', '#f5a623', '#34c759', '#9b59b6', '#16a085', '#e67e22', '#24292f',
  '#e1251b', '#ff5000', '#0066ff', '#fb7299', '#00a6a0', '#8e44ad', '#2c3e50', '#7f8c8d'];

let editor = { siteId: null, pageId: null, folderId: null, mode: 'auto', color: COLORS[0], upload: '' };
let currentFolderId = null;
let folderEditMode = false;

/* ---------------- 从文件夹拖出 ----------------
 * 文件夹弹窗是一层模态遮罩，默认把桌面挡得死死的，图标拖出去没有落点（这就是
 * 「拖进组里就出不来」的根因）。拖拽期间给 body 打标记，CSS 让遮罩透过去、
 * 卡片半透明退到后面（见 components.css 的 .folder-dragging），落点判断
 * 与桌面图标共用 drag.js 的一套逻辑。
 */
function ensureDragTip() {
  let tip = document.querySelector('.drag-out-tip');
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'drag-out-tip';
    tip.textContent = '松手放到桌面即可移出 · 拖回框内是排序';
    document.body.appendChild(tip);
  }
  return tip;
}

function beginMemberDrag(e, el, id) {
  const payload = 'folder-item:' + id;
  e.dataTransfer.setData('text/plain', payload);
  e.dataTransfer.effectAllowed = 'move';
  /* drag.js / dock.js 都靠这个全局量识别「拖的是哪一条」，网格里的是 item: */
  window.__compassDrag = payload;
  window.__compassFolderDrag = currentFolderId;
  el.classList.add('dragging');
  document.body.classList.add('folder-dragging');
  ensureDragTip();
}

function endMemberDrag(el) {
  el.classList.remove('dragging');
  document.body.classList.remove('folder-dragging', 'folder-drag-away');
  window.__compassDrag = '';
  window.__compassFolderDrag = null;
}

/* ---------------- 站点编辑 ---------------- */
function syncModePanels() {
  document.querySelectorAll('#se-icon-tabs button').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === editor.mode);
  });
  document.getElementById('se-color-row')?.classList.toggle('hidden', editor.mode !== 'color');
  document.getElementById('se-upload-row')?.classList.toggle('hidden', editor.mode !== 'upload');
}

function paintPreview() {
  const preview = document.getElementById('se-preview');
  if (!preview) return;
  const name = document.getElementById('se-name')?.value?.trim() || '站点';
  paintIcon(preview, {
    name,
    url: document.getElementById('se-url')?.value?.trim() || '',
    color: editor.color,
    iconType: editor.mode,
    iconValue: editor.upload,
  }, { size: 64 });
}

function fillColors() {
  const wrap = document.getElementById('se-colors');
  if (!wrap) return;
  wrap.innerHTML = '';
  COLORS.forEach((color) => {
    const btn = document.createElement('button');
    btn.className = 'swatch' + (color === editor.color ? ' selected' : '');
    btn.style.background = color;
    btn.title = color;
    btn.addEventListener('click', () => {
      editor.color = color;
      fillColors();
      paintPreview();
    });
    wrap.appendChild(btn);
  });
}

export function openSiteEditor(siteId = null, { pageId = null, folderId = null } = {}) {
  const site = siteId ? getSite(siteId) : null;
  editor = {
    siteId,
    pageId: pageId || getCurrentPage()?.id || null,
    folderId,
    mode: site?.iconType || 'auto',
    color: site?.color || COLORS[0],
    upload: site?.iconType === 'upload' ? site.iconValue : '',
  };
  document.getElementById('se-title').textContent = site ? '编辑站点' : '新建站点';
  const urlInput = document.getElementById('se-url');
  const nameInput = document.getElementById('se-name');
  urlInput.value = site?.url || '';
  nameInput.value = site?.name || '';
  document.getElementById('se-error').textContent = '';
  document.getElementById('se-upload-name').textContent = editor.upload ? '已选择图片' : '未选择';
  syncModePanels();
  fillColors();
  paintPreview();
  openModal('site-editor');
  setTimeout(() => urlInput.focus(), 120);
}

export async function saveSiteEditor() {
  const error = document.getElementById('se-error');
  const check = normalizeUrl(document.getElementById('se-url').value);
  if (!check.ok) { error.textContent = check.reason; return; }
  const name = document.getElementById('se-name').value.trim() || hostNameOf(check.url);
  const patch = {
    name,
    url: check.url,
    color: editor.color,
    iconType: editor.mode,
    iconValue: editor.mode === 'upload' ? editor.upload : '',
  };
  if (editor.siteId) {
    await updateSite(editor.siteId, patch);
  } else if (editor.folderId) {
    /* 直接建在文件夹里：不占主页格子，也不该因为“当前页已满”而多新建一个分页 */
    const { site } = await addSite({ ...patch, pageId: editor.pageId }, { placeOnPage: false });
    await addSiteToFolder(editor.folderId, site.id);
  } else {
    await addSite({ ...patch, pageId: editor.pageId });
  }
  closeModal('site-editor');
  renderAll();
  if (currentFolderId) renderFolderPanel();
  toast('已保存');
}

export function initSiteEditor() {
  document.querySelectorAll('#se-icon-tabs button').forEach((btn) => {
    btn.addEventListener('click', () => {
      editor.mode = btn.dataset.mode;
      syncModePanels();
      paintPreview();
    });
  });
  document.getElementById('se-url')?.addEventListener('input', paintPreview);
  document.getElementById('se-name')?.addEventListener('input', paintPreview);
  document.getElementById('se-upload-btn')?.addEventListener('click', () => document.getElementById('se-file')?.click());
  document.getElementById('se-file')?.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const raw = await readFileAsDataURL(file);
    editor.upload = await compressImage(raw, 256, 0.86);
    document.getElementById('se-upload-name').textContent = file.name;
    paintPreview();
  });
  document.getElementById('se-save')?.addEventListener('click', saveSiteEditor);
  document.getElementById('se-url')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') saveSiteEditor(); });
}

/* ---------------- 文件夹 ---------------- */
const VIEWS = ['grid', 'list', 'group'];

function currentView() {
  const v = loadConfig().folderView;
  return VIEWS.includes(v) ? v : 'grid';
}

function syncViewButtons() {
  const view = currentView();
  document.querySelectorAll('#folder-view button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
}

export function setFolderView(mode) {
  if (!VIEWS.includes(mode)) return;
  saveConfig({ folderView: mode });
  syncViewButtons();
  renderFolderPanel();
}

export function openFolder(folderId) {
  const folder = getFolder(folderId);
  if (!folder) return;
  currentFolderId = folderId;
  folderEditMode = false;
  document.getElementById('folder-title').textContent = folder.name;
  document.getElementById('folder-edit').textContent = '编辑';
  document.getElementById('folder-grid').classList.remove('edit-mode');
  syncViewButtons();
  renderFolderPanel();
  openModal('folder-modal');
}

/* 栏目数据（folder.groups）容错：缺字段补齐、去掉已不存在的成员 */
function normalizeGroups(folder) {
  const valid = new Set((folder.iconIds || []));
  const raw = Array.isArray(folder.groups) ? folder.groups : [];
  return raw
    .filter((g) => g && typeof g === 'object')
    .map((g, i) => ({
      id: g.id || `grp-${i}-${Date.now().toString(36)}`,
      name: String(g.name || `栏目 ${i + 1}`),
      iconIds: (Array.isArray(g.iconIds) ? g.iconIds : []).filter((id) => valid.has(id)),
      collapsed: !!g.collapsed,
    }));
}

function restIds(folder, groups) {
  const grouped = new Set(groups.flatMap((g) => g.iconIds));
  return (folder.iconIds || []).filter((id) => !grouped.has(id));
}

async function saveGroups(groups) {
  await updateFolder(currentFolderId, { groups });
}

/* 文件夹里也可能收纳首页的系统小组件（天气/待办/笔记/文件夹/壁纸库/设置） */
const WIDGET_META = {
  'widget-weather': { label: '天气', icon: 'i-weather', handler: 'openWeather' },
  'widget-todo': { label: '待办事项', icon: 'i-todo', handler: 'openTodo' },
  'widget-note': { label: '笔记', icon: 'i-note', handler: 'openNote' },
  'widget-folder': { label: '文件夹', icon: 'i-folder', handler: 'openFolders' },
  'widget-walls': { label: '壁纸库', icon: 'i-picture', handler: 'openWallpaperLibrary' },
  'widget-settings': { label: '设置', icon: 'i-gear', handler: 'openSettings' },
};
function isWidgetId(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(WIDGET_META, id); }

/** 本机工具条目（tool-whiteboard 这类）：从注册表拿名称和图标 */
function toolOf(id) {
  if (typeof id !== 'string' || !id.startsWith('tool-')) return null;
  const tool = getTool(id.slice(5));
  return tool && isToolAvailable(tool) ? tool : null;
}

function makeToolCell(id, { compact = false } = {}) {
  const tool = toolOf(id);
  if (!tool) return null;
  const el = document.createElement('div');
  el.className = 'cell widget tool-' + tool.id + (compact ? ' compact' : '');
  el.dataset.id = id;
  el.draggable = true;
  el.tabIndex = 0;
  const icon = document.createElement('span');
  icon.className = 'icon widget-icon';
  icon.innerHTML = `<svg><use href="#${tool.icon}"/></svg>`;
  el.appendChild(icon);
  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = tool.name;
  el.appendChild(label);
  el.addEventListener('click', () => { if (!folderEditMode) openTool(tool.id); });
  el.addEventListener('dragstart', (e) => beginMemberDrag(e, el, id));
  el.addEventListener('dragend', () => endMemberDrag(el));
  return el;
}

function makeWidgetCell(id, { compact = false } = {}) {
  const meta = WIDGET_META[id];
  const el = document.createElement('div');
  el.className = 'cell widget widget-' + id.slice('widget-'.length) + (compact ? ' compact' : '');
  el.dataset.id = id;
  el.draggable = true;
  el.tabIndex = 0;
  const icon = document.createElement('span');
  icon.className = 'icon widget-icon';
  icon.innerHTML = `<svg><use href="#${meta.icon}"/></svg>`;
  el.appendChild(icon);
  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = meta.label;
  el.appendChild(label);
  el.addEventListener('click', () => { if (!folderEditMode) window.app?.[meta.handler]?.(); });
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    window.app?.openWidgetMenu?.(e, id);
  });
  el.addEventListener('dragstart', (e) => beginMemberDrag(e, el, id));
  el.addEventListener('dragend', () => endMemberDrag(el));
  return el;
}

/** 统一的成员单元格：小组件走 makeWidgetCell，其余查站点
 * @returns {HTMLElement|null} */
function memberCell(id, opts = {}) {
  if (isWidgetId(id)) return makeWidgetCell(id, opts);
  if (id.startsWith('tool-') && toolOf(id)) return makeToolCell(id, opts);
  const site = getSite(id);
  return site ? makeSiteCell(site, opts) : null;
}

function makeSiteCell(site, { compact = false } = {}) {
  const el = document.createElement('div');
  el.className = 'cell site' + (compact ? ' compact' : '');
  el.dataset.id = site.id;
  el.draggable = true;
  el.tabIndex = 0;
  const icon = document.createElement('span');
  icon.className = 'icon';
  paintIcon(icon, site, { size: compact ? 44 : 64 });
  el.appendChild(icon);
  const label = document.createElement('span');
  label.className = 'label';
  label.textContent = site.name;
  label.title = site.url;
  el.appendChild(label);
  el.addEventListener('click', () => { if (!folderEditMode) openUrl(site.url, { newTab: true }); });
  el.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    window.app?.openSiteMenu?.(e, site.id, { folderId: currentFolderId });
  });
  el.addEventListener('dragstart', (e) => beginMemberDrag(e, el, site.id));
  el.addEventListener('dragend', () => endMemberDrag(el));
  return el;
}

function renderFolderPanel() {
  const folder = getFolder(currentFolderId);
  if (!folder) return;
  const view = currentView();
  const grid = document.getElementById('folder-grid');
  const groupsEl = document.getElementById('folder-groups');
  document.getElementById('folder-toolbar')?.classList.toggle('hidden', view !== 'group');
  /* 分栏视图给弹窗更宽的画布，退出时恢复原宽度 */
  document.getElementById('folder-modal')?.classList.toggle('split', view === 'group');
  grid?.classList.toggle('hidden', view === 'group');
  grid?.classList.toggle('list-view', view === 'list');
  groupsEl?.classList.toggle('hidden', view !== 'group');
  if (view === 'group') {
    if (grid) grid.innerHTML = '';
    renderGroups(folder);
  } else if (view === 'list') {
    if (groupsEl) groupsEl.innerHTML = '';
    renderFolderList(folder);
  } else {
    if (groupsEl) groupsEl.innerHTML = '';
    renderFolderGrid(folder);
  }
}

/* 图标视图（原有行为） */
function renderFolderGrid(folder) {
  const grid = document.getElementById('folder-grid');
  if (!grid) return;
  const empty = document.getElementById('folder-empty');
  grid.innerHTML = '';
  const memberIds = folder.iconIds.filter((id) => isWidgetId(id) || toolOf(id) || getSite(id));
  empty?.classList.toggle('hidden', memberIds.length > 0);
  memberIds.forEach((id) => { const cell = memberCell(id); if (cell) grid.appendChild(cell); });

  grid.ondragover = (e) => { e.preventDefault(); };
  grid.ondrop = async (e) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('text/plain') || '';
    if (!raw.startsWith('folder-item:')) return;
    const dragged = raw.slice('folder-item:'.length);
    const after = e.target.closest('.cell')?.dataset.id;
    const order = memberIds.filter((id) => id !== dragged);
    let idx = after ? order.indexOf(after) : order.length;
    if (idx < 0) idx = order.length;
    order.splice(idx, 0, dragged);
    await reorderFolder(currentFolderId, order);
    renderFolderPanel();
  };
}

/* 列表视图：一行一个站点，名称 + 域名，支持拖动排序 */
function renderFolderList(folder) {
  const grid = document.getElementById('folder-grid');
  if (!grid) return;
  const empty = document.getElementById('folder-empty');
  grid.innerHTML = '';
  const memberIds = folder.iconIds.filter((id) => isWidgetId(id) || toolOf(id) || getSite(id));
  empty?.classList.toggle('hidden', memberIds.length > 0);
  memberIds.forEach((id) => {
    const tool = toolOf(id);
    const site = isWidgetId(id) || tool ? null : getSite(id);
    const widget = isWidgetId(id) ? WIDGET_META[id] : null;
    const row = document.createElement('div');
    row.className = 'list-row';
    row.dataset.id = id;
    row.draggable = true;
    row.tabIndex = 0;
    const icon = document.createElement('span');
    icon.className = 'icon small';
    if (widget) {
      icon.className = 'icon small widget-icon';
      icon.innerHTML = `<svg><use href="#${widget.icon}"/></svg>`;
    } else if (tool) {
      icon.className = 'icon small widget-icon';
      icon.innerHTML = `<svg><use href="#${tool.icon}"/></svg>`;
    } else {
      paintIcon(icon, site, { size: 28 });
    }
    const text = document.createElement('div');
    text.className = 'list-text';
    const name = document.createElement('b');
    name.textContent = widget ? widget.label : (tool ? tool.name : site.name);
    const host = document.createElement('span');
    host.textContent = widget ? '系统组件' : (tool ? '本机工具' : hostNameOf(site.url));
    text.appendChild(name);
    text.appendChild(host);
    const open = document.createElement('button');
    open.className = 'btn small ghost';
    open.textContent = '打开';
    row.appendChild(icon);
    row.appendChild(text);
    row.appendChild(open);
    row.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      if (widget) window.app?.[widget.handler]?.();
      else if (tool) openTool(tool.id);
      else if (!folderEditMode) openUrl(site.url, { newTab: true });
    });
    open.addEventListener('click', (e) => {
      e.stopPropagation();
      if (widget) window.app?.[widget.handler]?.();
      else if (tool) openTool(tool.id);
      else openUrl(site.url, { newTab: true });
    });
    row.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (widget) window.app?.openWidgetMenu?.(e, id);
      else if (tool) window.app?.openToolMenu?.(e, id, { folderId: currentFolderId });
      else window.app?.openSiteMenu?.(e, site.id, { folderId: currentFolderId });
    });
    row.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', 'folder-item:' + id);
      e.dataTransfer.effectAllowed = 'move';
      row.classList.add('dragging');
    });
    row.addEventListener('dragend', () => row.classList.remove('dragging'));
    grid.appendChild(row);
  });

  grid.ondragover = (e) => { e.preventDefault(); };
  grid.ondrop = async (e) => {
    e.preventDefault();
    const raw = e.dataTransfer.getData('text/plain') || '';
    if (!raw.startsWith('folder-item:')) return;
    const dragged = raw.slice('folder-item:'.length);
    const after = e.target.closest('.list-row')?.dataset.id;
    const order = memberIds.filter((id) => id !== dragged);
    let idx = after ? order.indexOf(after) : order.length;
    if (idx < 0) idx = order.length;
    order.splice(idx, 0, dragged);
    await reorderFolder(currentFolderId, order);
    renderFolderPanel();
  };
}

/* 分栏视图：栏目可新建 / 改名 / 折叠，图标可拖进栏目；栏目不写回默认视图 */
function renderGroups(folder) {
  const wrap = document.getElementById('folder-groups');
  if (!wrap) return;
  const groups = normalizeGroups(folder);
  const rest = restIds(folder, groups);
  wrap.innerHTML = '';

  if (!groups.length) {
    const tip = document.createElement('div');
    tip.className = 'group-empty-tip';
    tip.textContent = '还没有栏目。点右上角「＋ 新建栏目」，再把下面「未分组」里的图标拖进去。';
    wrap.appendChild(tip);
  }

  groups.forEach((g, gi) => wrap.appendChild(buildGroupColumn(folder, groups, g, gi)));

  /* 未分组：始终存在，方便把图标拖出栏目 */
  const restColumn = buildGroupColumn(folder, groups, {
    id: '__rest', name: '未分组', iconIds: rest, collapsed: false, restColumn: true,
  }, groups.length);
  wrap.appendChild(restColumn);

  /* 末尾的「新建栏目」栏位：直接点，比工具栏按钮更顺手 */
  const addTile = document.createElement('button');
  addTile.type = 'button';
  addTile.className = 'folder-column add-column';
  addTile.title = '新建一个栏目';
  const plus = document.createElement('span');
  plus.className = 'add-plus';
  plus.textContent = '＋';
  const txt = document.createElement('span');
  txt.textContent = '新建栏目';
  addTile.appendChild(plus);
  addTile.appendChild(txt);
  addTile.addEventListener('click', () => openNewGroup());
  wrap.appendChild(addTile);
}

function buildGroupColumn(folder, groups, group, index) {
  const col = document.createElement('div');
  col.className = 'folder-column' + (group.collapsed ? ' collapsed' : '') + (group.restColumn ? ' rest' : '');
  col.dataset.groupId = group.id;

  const head = document.createElement('div');
  head.className = 'folder-column-head';

  const toggle = document.createElement('button');
  toggle.className = 'group-toggle';
  toggle.title = group.collapsed ? '展开栏目' : '折叠栏目';
  toggle.textContent = group.collapsed ? '▸' : '▾';
  toggle.addEventListener('click', async (e) => {
    e.stopPropagation();
    if (group.restColumn) return;
    group.collapsed = !group.collapsed;
    const next = groups.map((x) => (x.id === group.id ? { ...x, collapsed: group.collapsed } : x));
    await saveGroups(next);
    renderFolderPanel();
  });

  const name = document.createElement('span');
  name.className = 'group-name';
  name.textContent = group.name;
  name.title = group.restColumn ? '未归入任何栏目的站点' : '双击可重命名';
  name.addEventListener('dblclick', async (e) => {
    e.stopPropagation();
    if (group.restColumn) return;
    const input = await askText({ title: '重命名栏目', value: group.name, okText: '保存' });
    if (!input) return;
    const next = groups.map((x) => (x.id === group.id ? { ...x, name: input } : x));
    await saveGroups(next);
    renderFolderPanel();
  });

  const count = document.createElement('span');
  count.className = 'group-count';
  count.textContent = String(group.iconIds.length);

  head.appendChild(toggle);
  head.appendChild(name);
  head.appendChild(count);

  if (!group.restColumn) {
    const del = document.createElement('button');
    del.className = 'group-del';
    del.title = '删除栏目（图标回到未分组）';
    del.textContent = '×';
    del.addEventListener('click', async (e) => {
      e.stopPropagation();
      const next = groups.filter((x) => x.id !== group.id);
      await saveGroups(next);
      renderFolderPanel();
      toast('栏目已删除，图标回到未分组');
    });
    head.appendChild(del);
  }

  const body = document.createElement('div');
  body.className = 'folder-column-grid';
  group.iconIds.forEach((id) => { const cell = memberCell(id, { compact: true }); if (cell) body.appendChild(cell); });
  if (!group.iconIds.length) {
    const hint = document.createElement('div');
    hint.className = 'group-drop-hint';
    hint.textContent = '把图标拖到这里';
    body.appendChild(hint);
  }

  /* 拖拽：可拖入栏目、也可在栏目间移动；拖到「未分组」等于移出栏目 */
  {
    body.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      col.classList.add('drop-active');
    });
    body.addEventListener('dragleave', (e) => {
      if (!col.contains(e.relatedTarget)) col.classList.remove('drop-active');
    });
    body.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drop-active');
      const raw = e.dataTransfer.getData('text/plain') || '';
      if (!raw.startsWith('folder-item:')) return;
      const siteId = raw.slice('folder-item:'.length);
      const after = e.target.closest('.cell')?.dataset.id;
      await moveToGroup(groups, siteId, group.restColumn ? null : group.id, after);
    });
    head.addEventListener('dragover', (e) => { e.preventDefault(); col.classList.add('drop-active'); });
    head.addEventListener('dragleave', () => col.classList.remove('drop-active'));
    head.addEventListener('drop', async (e) => {
      e.preventDefault();
      col.classList.remove('drop-active');
      const raw = e.dataTransfer.getData('text/plain') || '';
      if (!raw.startsWith('folder-item:')) return;
      await moveToGroup(groups, raw.slice('folder-item:'.length), group.restColumn ? null : group.id, null);
    });
  }

  col.appendChild(head);
  col.appendChild(body);
  return col;
}

/* 新建栏目（工具栏按钮与末尾加号栏位共用） */
async function openNewGroup() {
  const folder = getFolder(currentFolderId);
  if (!folder) return;
  const name = await askText({ title: '新建栏目', value: '', placeholder: '例如：生图 / 生视频 / 配音', okText: '创建' });
  if (!name) return;
  const groups = normalizeGroups(folder);
  groups.push({ id: uid('grp'), name, iconIds: [], collapsed: false });
  await saveGroups(groups);
  renderFolderPanel();
  toast(`已新建栏目「${name}」，把图标拖进去即可`);
}

/* — */
async function moveToGroup(groups, siteId, targetGroupId, afterId) {
  const folder = getFolder(currentFolderId);
  if (!folder || !folder.iconIds.includes(siteId)) return;
  const next = groups.map((g) => ({ ...g, iconIds: g.iconIds.filter((id) => id !== siteId) }));
  if (targetGroupId) {
    const target = next.find((g) => g.id === targetGroupId);
    if (target) {
      const pos = afterId ? target.iconIds.indexOf(afterId) : -1;
      if (pos >= 0) target.iconIds.splice(pos, 0, siteId);
      else target.iconIds.push(siteId);
    }
  }
  await saveGroups(next);
  renderFolderPanel();
}


export function initFolderModal() {
  /* 把成员拖到「另一个文件夹」时由 drag.js 派发：当前面板要重新画一遍，
     否则被拖走的那一格还留在原地 */
  document.addEventListener('folder-refresh', () => {
    if (!currentFolderId) return;
    renderFolderPanel();
    renderGrid();
  });
  document.querySelectorAll('#folder-view button').forEach((btn) => {
    btn.addEventListener('click', () => setFolderView(btn.dataset.view));
  });
  document.getElementById('folder-new-group')?.addEventListener('click', () => openNewGroup());
  document.getElementById('folder-edit')?.addEventListener('click', () => {
    folderEditMode = !folderEditMode;
    document.getElementById('folder-grid').classList.toggle('edit-mode', folderEditMode);
    document.getElementById('folder-edit').textContent = folderEditMode ? '完成' : '编辑';
  });
  document.getElementById('folder-grid')?.addEventListener('click', async (e) => {
    if (!folderEditMode) return;
    const cell = e.target.closest('.cell');
    if (!cell) return;
    const siteId = cell.dataset.id;
    await removeSiteFromFolder(currentFolderId, siteId);
    renderFolderPanel();
    renderGrid();
    toast('已移出文件夹，站点仍在');
  });
  document.getElementById('folder-add')?.addEventListener('click', () => {
    openSiteEditor(null, { folderId: currentFolderId });
  });
  document.getElementById('folder-open-all')?.addEventListener('click', () => {
    const folder = getFolder(currentFolderId);
    if (!folder) return;
    const sites = folder.iconIds.map(getSite).filter(Boolean);
    sites.forEach((site) => {
      setTimeout(() => openUrl(site.url, { newTab: true }), 80);
    });
    toast(`正在打开 ${sites.length} 个站点`);
  });
  document.getElementById('folder-delete')?.addEventListener('click', async () => {
    const folder = getFolder(currentFolderId);
    if (!folder) return;
    const ok = await confirmAction(`删除文件夹「${folder.name}」？里面的站点会移回第 1 页，不会删除。`, { okText: '删除' });
    if (!ok) return;
    await deleteFolder(folder.id);
    closeModal('folder-modal');
    currentFolderId = null;
    renderAll();
    toast('文件夹已删除，站点已移回第 1 页');
  });
  document.getElementById('folder-title')?.addEventListener('dblclick', async () => {
    const folder = getFolder(currentFolderId);
    if (!folder) return;
    const name = await askText({ title: '重命名文件夹', value: folder.name, okText: '保存' });
    if (!name) return;
    await updateFolder(folder.id, { name });
    document.getElementById('folder-title').textContent = name;
    renderAll();
  });
}

export function closeFolder() {
  closeModal('folder-modal');
  currentFolderId = null;
  renderAll();
}

export async function renameFolder(folderId) {
  const folder = getFolder(folderId);
  if (!folder) return;
  /* 与主网格建组一致：优先就地编辑，不弹窗；文件夹不在当前页时才回退到弹窗 */
  if (startInlineRename(folderId)) return;
  const name = await askText({ title: '重命名文件夹', value: folder.name, okText: '保存' });
  if (!name) return;
  await updateFolder(folderId, { name });
  renderAll();
  toast('已重命名');
}

/**
 * 改文件夹外框尺寸（1×1 / 2×1 / 1×2 / 2×2）。
 * 先按新尺寸把这一页重新排一遍：塞不下就直接拒绝并说明原因，
 * 而不是先写库、再把最后一行图标顶到屏幕外面去。
 */
export async function setFolderSize(folderId, size) {
  const folder = getFolder(folderId);
  if (!folder || !FOLDER_SIZES.includes(size)) return false;
  if (folderSizeOf(folder) === size) return true;
  const page = getState().pages.find((p) => (p.siteIds || []).includes(folderId));
  const prev = folder.size;
  if (page) {
    folder.size = size;
    const layout = currentLayout();
    const { overflow } = packSlots(page.siteIds, layout.cols, layout.rows);
    if (overflow.length) {
      folder.size = prev;
      const meta = FOLDER_SIZE_META[size];
      toast(`这一页腾不出 ${meta.w}×${meta.h} 的连续空位：先把几个图标挪到别的分页再试`);
      return false;
    }
  }
  await updateFolder(folderId, { size });
  renderAll();
  return true;
}

export async function openAllFolder(folderId) {  const folder = getFolder(folderId);
  if (!folder) return;
  const sites = folder.iconIds.map(getSite).filter(Boolean);
  sites.forEach((site, i) => setTimeout(() => openUrl(site.url, { newTab: true }), i * 80));
  toast(`正在打开 ${sites.length} 个站点`);
}

export async function removeFolder(folderId) {
  const folder = getFolder(folderId);
  if (!folder) return;
  const ok = await confirmAction(`删除文件夹「${folder.name}」？里面的站点会移回第 1 页，不会删除。`, { okText: '删除' });
  if (!ok) return;
  await deleteFolder(folderId);
  renderAll();
  toast('文件夹已删除，站点已移回第 1 页');
}

/* ---------------- 无弹窗建文件夹 / 就地改名 ----------------
 * 交互口径（对齐 Infinity 一类新标签页）：拖放或菜单新建文件夹时不再弹命名框，
 * 直接用不重名的默认名建好，并把名字就地变成输入框；想改名直接打字，
 * 不想改名直接继续操作（点空白 / 继续拖别的图标），全程零打断。
 */
let activeInlineEdit = null;

/** 不与现有文件夹重名的默认名：新建文件夹 / 新建文件夹 2 / 3 … */
export function uniqueFolderName() {
  const used = new Set(getState().folders.map((f) => f.name));
  if (!used.has('新建文件夹')) return '新建文件夹';
  let i = 2;
  while (used.has(`新建文件夹 ${i}`)) i++;
  return `新建文件夹 ${i}`;
}

/**
 * 把一个文本元素就地换成输入框编辑，不弹窗、不阻断。
 * @param {HTMLElement} labelEl 要替换的文本元素（.label / .fr-name）
 * @param {string} value 初始值
 * @param {(name: string|null) => void} onCommit 名字真的变了才回传新名；
 *        取消 / 未改动 / 空值回传 null（调用方据此决定是否重绘）
 */
export function inlineEdit(labelEl, value, onCommit, { maxLength = 24, className = 'inline-rename' } = {}) {
  if (!labelEl || !labelEl.parentNode) return false;
  finishInlineEdit();                     /* 同时只保留一个输入框 */
  const original = String(value ?? '');
  const input = document.createElement('input');
  input.type = 'text';
  input.className = className;
  input.value = original;
  input.maxLength = maxLength;
  input.setAttribute('aria-label', '名称，回车确认');
  labelEl.replaceWith(input);

  const cell = input.closest('.cell');
  const wasDraggable = cell ? cell.draggable : null;
  if (cell) {
    /* 编辑期间禁拖：否则在输入框里选词会触发格子的 HTML5 拖拽 */
    cell.draggable = false;
    cell.classList.add('renaming');
  }

  const stop = (e) => e.stopPropagation();
  ['click', 'mousedown', 'dblclick', 'contextmenu', 'dragstart'].forEach((t) => input.addEventListener(t, stop));
  input.addEventListener('keydown', (e) => {
    e.stopPropagation();                 /* 别冒泡到 .cell 的 Enter -> click() 打开文件夹 */
    if (e.key === 'Enter') { e.preventDefault(); finish(true); }
    else if (e.key === 'Escape') { e.preventDefault(); finish(false); }
  });
  input.addEventListener('blur', () => finish(true));

  function finish(keep) {
    if (activeInlineEdit !== handle) return;
    activeInlineEdit = null;
    /* 外部 renderAll()（切分页 / 加站点 / 拖拽 / 跨标签页同步）可能已经把整个网格
       重建，输入框此时已脱离文档。绝不能再把这段「用户没确认」的输入提交到旧文件夹，
       否则会出现「没点确认却自己改了名」甚至把名字写进别的工作台。直接丢弃即可。 */
    if (!input.isConnected) return;
    const typed = keep ? input.value.trim().slice(0, maxLength) : '';
    const next = typed || original;
    /* 原地还原而不是 renderAll：用户紧接着拖别的图标 / 点别处都不会被打断 */
    const restored = document.createElement(labelEl.tagName.toLowerCase());
    restored.className = labelEl.className;
    restored.textContent = next;
    restored.title = next;
    input.replaceWith(restored);
    if (cell) {
      if (wasDraggable !== null) cell.draggable = wasDraggable;
      cell.classList.remove('renaming');
    }
    onCommit?.(typed && typed !== original ? typed : null);
  }
  const handle = { finish };
  activeInlineEdit = handle;
  requestAnimationFrame(() => { input.focus(); input.select(); });
  return true;
}

function finishInlineEdit(keep = true) {
  if (activeInlineEdit) activeInlineEdit.finish(keep);
}

/* 任何全量重绘之前先取消未确认的就地改名：keep=false 表示保持原名、不写库。
   放在事件回调里而不是改 render.js 的调用方，是为了覆盖所有 renderAll() 入口
   （拖拽、切分页、加站点、打开面板、跨标签页同步……），不需要逐个去补。 */
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('app-before-render', () => finishInlineEdit(false));
}

/** 在主网格当前层里，把某个文件夹格子的名字就地变成可编辑 */
export function startInlineRename(folderId) {
  const folder = getFolder(folderId);
  if (!folder) return false;
  const layer = document.querySelector('#pager-track .page-layer[data-role="current"]');
  const cell = layer
    ? [...layer.querySelectorAll('.cell.folder')].find((c) => c.dataset.id === folderId)
    : null;
  /* 1×1 是图标下方的 .label；横排/竖排/大卡片的名字在卡片头部 .fc-name */
  const label = cell?.querySelector('.label, .fc-name');
  if (!label) return false;             /* 落在别的分页：交给右键 / 双击标题改名 */
  const card = label.classList.contains('fc-name');
  return inlineEdit(label, folder.name || '新建文件夹', async (name) => {
    if (!name) return;
    await updateFolder(folderId, { name });
    renderAll();                        /* 真改名才重绘，同步 Dock / 文件夹弹窗 */
    toast(`已重命名为「${name}」`);
  }, { className: card ? 'fc-rename' : 'cell-rename' });
}

/**
 * 不弹窗直接建文件夹，建完在主网格就地进入改名状态。
 * 调用方负责先 detach 要收纳的站点（腾出当前页位置）与自己的提示文案。
 */
export async function quickAddFolder(iconIds = [], { inline = true } = {}) {
  const folder = await addFolder(uniqueFolderName(), iconIds);
  renderAll();
  if (inline && !startInlineRename(folder.id)) {
    /* 当前页满了，findSpace 会把文件夹放到下一页/新建分页。此时主网格里没有它的
       格子，就地改名自然无从谈起 —— 必须明确告诉用户它去哪了，不能「点了没反应」。 */
    const page = getState().pages.find((p) => p.siteIds.includes(folder.id));
    toast(`文件夹已建到「${page?.name || '其它分页'}」`, 3600);
  }
  return folder;
}

export { currentFolderId };
