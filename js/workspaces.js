/* workspaces.js — 工作台切换：通用 / 创作者 / 开发者 / 自定义
 *
 * 每个工作台有自己独立的一套「站点 + 文件夹 + 分页 + 当前页 + Dock 编排」。
 * 切换时先用 store.switchWorkspaceData 把底层三张表换成目标工作台的数据，
 * 再换 Dock 编排并 renderAll() 全量重渲染；从此在一个工作台里增删标签，
 * 不会牵动别的工作台。全局共享的只有设置、壁纸、待办、笔记与本机工具。
 */
import { loadConfig, saveConfig } from './config.js';
import {
  getState, SYSTEM_ENTRY_IDS,
  switchWorkspaceData, deleteWorkspaceData, fillWorkspaceBlueprint, backfillSiteCategories,
} from './store.js';
import { renderAll } from './render.js';
import { toast, escapeHtml } from './utils.js';
import { askText, confirmAction } from './dialog.js';
import { PRESET_SITES } from './presets.js';
import { hasBlueprint } from './blueprint.js';

/* 每个工作台首次打开时，Dock 先铺这套系统工具打底 */
const BASE_ENTRIES = SYSTEM_ENTRY_IDS.slice();

const BUILTIN = [
  { id: 'default', name: '通用', hint: '收藏 · 快取 · 什么都放一点', hosts: [] },
  {
    id: 'creator',
    name: '创作者',
    hint: '剪辑 · 画板 · 素材',
    hosts: ['bilibili.com', 'xiaohongshu.com', 'doubao.com', 'jimeng.jianying.com', 'capcut.cn'],
  },
  {
    id: 'developer',
    name: '开发者',
    hint: '代码 · 文档 · 查资料',
    hosts: ['github.com', 'developer.mozilla.org', 'stackoverflow.com', 'juejin.cn'],
  },
];

let menuEl = null;

function cfgWorkspaceCustom() {
  const list = loadConfig().workspaceCustom;
  return Array.isArray(list) ? list.filter((w) => w && w.id && w.name) : [];
}

export function workspaces() {
  return [
    ...BUILTIN.map((w) => ({ ...w, custom: false })),
    ...cfgWorkspaceCustom().map((w) => ({ id: w.id, name: w.name, hint: '自定义', hosts: [], tools: [], custom: true })),
  ];
}

export function activeWorkspace() {
  const list = workspaces();
  return list.find((w) => w.id === loadConfig().activeWorkspace) || list[0];
}

function hostOf(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch (e) { return ''; }
}

/* 内置工作台第一次打开时铺的预设站点：优先用内置站点库里的中文名与品牌色，
 * 库里没有的域名按域名兜底生成一条。它们只写进「这个工作台」的数据里。 */
function presetSitesFor(ws) {
  return (ws.hosts || []).map((host) => {
    const hit = PRESET_SITES.find((s) => {
      try { return new URL(s.url).hostname.replace(/^www\./, '') === host; }
      catch (e) { return false; }
    });
    return hit
      ? { name: hit.name, url: hit.url, color: hit.color, description: hit.desc || '' }
      : { name: host, url: 'https://' + host, color: '#4c8bf5' };
  });
}

/* 工作台第一次被打开时：系统工具打底，再补本工作台预设的站点。
 * 注意调用时机必须在 switchWorkspaceData 之后，此时 getState() 已是目标工作台的数据。 */
function defaultDock(ws) {
  const sites = (getState().sites || []);
  const items = BASE_ENTRIES.slice();
  (ws.hosts || []).forEach((host) => {
    const site = sites.find((s) => hostOf(s.url) === host);
    if (site && !items.includes(site.id)) items.push(site.id);
  });
  /* 蓝图里的站点不一定命中 hosts（比如创作者页首屏是创作后台），
     这时用第 1 页的站点把 Dock 补到 12 个，避免 Dock 里只有一排系统工具 */
  if (items.length < 12) {
    const first = getState().pages[0];
    (first?.siteIds || []).forEach((id) => {
      if (items.length >= 12) return;
      if (sites.some((s) => s.id === id) && !items.includes(id)) items.push(id);
    });
  }
  return items.slice(0, 20);
}

/* 切换前把当前工作台的 Dock 编排存起来，切回来还是原样。
 * dockIds 尚未被播种（null，例如导入了旧备份）时不要写空数组，否则切回来 Dock 会变空。 */
function snapshotDock() {
  const cfg = loadConfig();
  const map = { ...(cfg.workspaceDocks || {}) };
  if (Array.isArray(cfg.dockIds)) map[cfg.activeWorkspace || 'default'] = cfg.dockIds.slice();
  return map;
}

/* 切换串行化：连点两个工作台时排队执行，每次重新读取当前工作台，
 * 避免两个 async 切换并发写同一套三张表、把数据记到错误的工作台名下。 */
let switchQueue = Promise.resolve();

export function switchWorkspace(id) {
  closeMenu();
  switchQueue = switchQueue
    .then(() => doSwitch(id))
    .catch((e) => {
      console.error('[TAB STUDIO] 切换工作台失败', e);
      toast('切换工作台失败，数据未改动');
      return false;
    });
  return switchQueue;
}

async function doSwitch(id) {
  const target = workspaces().find((w) => w.id === id);
  if (!target) return false;
  const cfg = loadConfig();
  const fromId = cfg.activeWorkspace || 'default';
  if (fromId === id) return true;

  const map = snapshotDock();
  try {
    /* 先换底层数据；失败就保持原样，绝不留「配置已切、数据没切」的半状态 */
    await switchWorkspaceData(fromId, id, { presetSites: presetSitesFor(target) });
    /* 首次进入内置工作台：补齐三页默认桌面（已有三页的不会被动到） */
    await fillWorkspaceBlueprint(id);
    /* 这个工作台的站点可能还没有分类：补一次，概念图标才选得准 */
    await backfillSiteCategories();
  } catch (e) {
    console.error('[TAB STUDIO] 切换工作台失败', e);
    toast('切换工作台失败，数据未改动');
    return false;
  }
  const dock = Array.isArray(map[id]) ? map[id] : defaultDock(target);
  saveConfig({ activeWorkspace: id, dataWorkspaceId: id, dockIds: dock, workspaceDocks: map });
  renderAll();          /* 网格 / 分页圆点 / 文件夹 / Dock 全部换成目标工作台的 */
  updateButton();
  toast(`已切换到「${target.name}」`);
  return true;
}

/** 工作台名称统一校验：去空格、限 12 字、不与其它工作台重名 */
function normalizeWsName(raw, currentId = null) {
  const trimmed = String(raw || '').trim().slice(0, 12);
  if (!trimmed) return null;
  if (workspaces().some((w) => w.id !== currentId && w.name === trimmed)) {
    toast('已经有同名的工作台了');
    return null;
  }
  return trimmed;
}

async function createCustom() {
  closeMenu();
  const name = await askText({ title: '新建工作台', placeholder: '给工作台起个名字，例如「投放」', okText: '创建' });
  if (!name) return;
  const trimmed = normalizeWsName(name);
  if (!trimmed) return;

  const id = 'ws-' + Date.now().toString(36);
  /* 新工作台是空白独立的一套：不复制当前工作台的 Dock 编排，也不复制标签 */
  saveConfig({ workspaceCustom: [...cfgWorkspaceCustom(), { id, name: trimmed }] });
  await switchWorkspace(id);
}

/** 自定义工作台重命名：只改名字，id 不变，所以 Dock 编排与数据存档的 key 都不用动 */
async function renameCustom(id) {
  closeMenu();
  const ws = workspaces().find((w) => w.id === id);
  if (!ws || !ws.custom) return;
  const name = await askText({
    title: '重命名工作台', value: ws.name,
    placeholder: '输入新名称（最多 12 个字）', okText: '保存',
  });
  if (!name) return;
  const trimmed = normalizeWsName(name, id);
  if (!trimmed || trimmed === ws.name) return;
  saveConfig({
    workspaceCustom: cfgWorkspaceCustom().map((w) => (w.id === id ? { ...w, name: trimmed } : w)),
  });
  updateButton();
  openMenu(); /* 重建菜单，立刻显示新名字 */
  toast(`已重命名为「${trimmed}」`);
}

async function removeCustom(id) {
  closeMenu();
  const ws = workspaces().find((w) => w.id === id);
  if (!ws) return;
  const ok = await confirmAction(
    `删除工作台「${ws.name}」？它里面的标签、文件夹和分页会一并删除，其它工作台不受影响。`,
    { okText: '删除', danger: true },
  );
  if (!ok) return;

  /* 正在用这个工作台就先切回通用（切换时会把当前数据存档）；
     切换失败时保留定义与存档，避免留下「定义没了、数据还在」的孤儿 */
  if (loadConfig().activeWorkspace === id) {
    const switched = await switchWorkspace('default');
    if (switched === false) { toast('切回通用失败，工作台未被删除'); return; }
  }
  const map = { ...(loadConfig().workspaceDocks || {}) };
  delete map[id];
  await deleteWorkspaceData(id);
  saveConfig({ workspaceCustom: cfgWorkspaceCustom().filter((w) => w.id !== id), workspaceDocks: map });
  toast(`已删除「${ws.name}」`);
}

function closeMenu() {
  if (!menuEl) return;
  menuEl.remove();
  menuEl = null;
}

function updateButton() {
  const label = document.getElementById('ws-name');
  if (label) label.textContent = activeWorkspace().name;
}

function buildMenu() {
  const menu = document.createElement('div');
  menu.className = 'popover ws-menu';
  menu.setAttribute('role', 'menu');

  const title = document.createElement('div');
  title.className = 'pop-title';
  title.textContent = '工作台';
  menu.appendChild(title);

  const tip = document.createElement('div');
  tip.className = 'ws-tip';
  tip.textContent = '每个工作台的标签、待办、笔记彼此独立';
  menu.appendChild(tip);

  const current = loadConfig().activeWorkspace;
  workspaces().forEach((ws) => {
    const row = document.createElement('div');
    row.className = 'ws-row' + (ws.id === current ? ' active' : '');

    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'ws-pick';
    pick.innerHTML = `<span class="ws-item-main"><span class="ws-name">${escapeHtml(ws.name)}</span>
      <span class="ws-hint">${escapeHtml(ws.hint || '')}</span></span>
      <span class="ws-check">${ws.id === current ? '✓' : ''}</span>`;
    pick.addEventListener('click', () => switchWorkspace(ws.id));
    row.appendChild(pick);

    if (ws.custom) {
      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'ws-act';
      edit.title = '重命名这个工作台';
      edit.setAttribute('aria-label', '重命名');
      edit.innerHTML = '<svg><use href="#i-edit"/></svg>';
      edit.addEventListener('click', () => renameCustom(ws.id));
      row.appendChild(edit);

      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'ws-act ws-del';
      del.title = '删除这个工作台';
      del.setAttribute('aria-label', '删除');
      del.innerHTML = '<svg><use href="#i-trash"/></svg>';
      del.addEventListener('click', () => removeCustom(ws.id));
      row.appendChild(del);
    }
    menu.appendChild(row);
  });

  const sep = document.createElement('div');
  sep.className = 'pop-sep';
  menu.appendChild(sep);

  /* 内置工作台才有的动作：手动补齐三页默认桌面（幂等，已有 / 同名的都跳过） */
  const ws = activeWorkspace();
  if (hasBlueprint(ws.id)) {
    const fill = document.createElement('button');
    fill.type = 'button';
    fill.className = 'ws-add';
    fill.innerHTML = '<svg class="ws-ico"><use href="#i-workbench"/></svg><span>铺满默认三页</span>';
    fill.title = '按这个工作台的用途补齐三页默认图标，不会删除已有内容';
    fill.addEventListener('click', async () => {
      closeMenu();
      const res = await fillWorkspaceBlueprint(ws.id, { force: true });
      renderAll();
      toast(res.added ? `已为「${ws.name}」补上 ${res.added} 个默认图标` : '这个工作台已经铺满了');
    });
    menu.appendChild(fill);
  }

  const add = document.createElement('button');
  add.type = 'button';
  add.className = 'ws-add';
  add.innerHTML = '<svg class="ws-ico"><use href="#i-plus"/></svg><span>新建工作台</span>';
  add.addEventListener('click', createCustom);
  menu.appendChild(add);

  return menu;
}

function openMenu() {
  if (menuEl) { closeMenu(); return; }
  const btn = document.getElementById('ws-btn');
  if (!btn) return;
  menuEl = buildMenu();
  document.body.appendChild(menuEl);
  const rect = btn.getBoundingClientRect();
  const w = menuEl.offsetWidth || 252;
  const gap = 8;
  /* 右边缘对齐按钮右边缘，空间不够就往左收，始终留在视口内 */
  const left = Math.max(gap, Math.min(Math.round(rect.right - w), window.innerWidth - w - gap));
  menuEl.style.top = `${Math.round(rect.bottom + 8)}px`;
  menuEl.style.left = `${left}px`;
}

export function initWorkspaceSwitcher() {
  const btn = document.getElementById('ws-btn');
  if (!btn) return;

  /* activeWorkspace 指向已删除工作台的情况，由启动时 store.ensureWorkspaceData() 统一处理，
     这里只负责把按钮文字与最终结果对齐 */
  updateButton();

  btn.addEventListener('click', openMenu);

  document.addEventListener('mousedown', (e) => {
    if (!menuEl) return;
    if (menuEl.contains(e.target) || btn.contains(e.target)) return;
    closeMenu();
  }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeMenu();
  });
  /* 其他标签页切换了工作台（或导入备份）时同步按钮文字 */
  document.addEventListener('configchange', (e) => {
    if ('activeWorkspace' in (e.detail || {})) updateButton();
  });
  window.addEventListener('resize', closeMenu);
}
