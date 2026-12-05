/* workspaces.js — 工作台切换：通用 / 创作者 / 开发者 / 自定义
 *
 * 工作台只换「Dock 编排 + 默认工具」，不动站点、分页、文件夹和设置；
 * 每个工作台各自记住自己的 Dock，切换前先快照当前那一个。
 */
import { loadConfig, saveConfig } from './config.js';
import { getState, SYSTEM_ENTRY_IDS } from './store.js';
import { renderDock } from './dock.js';
import { toast, escapeHtml } from './utils.js';
import { askText, confirmAction } from './dialog.js';

/* 现状页面就是所有工作台共用的底层：每个工作台默认都先放满「系统工具」
 * （六个小组件 + 本机工具画板）；各工作台以后要加的东西，先加在 hosts/tools 这两栏里 */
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

/* 工作台第一次被打开时：底层的系统工具打底，再补上本工作台预设的站点 */
function defaultDock(ws) {
  const sites = (getState().sites || []);
  const items = BASE_ENTRIES.slice();
  (ws.hosts || []).forEach((host) => {
    const site = sites.find((s) => hostOf(s.url) === host);
    if (site && !items.includes(site.id)) items.push(site.id);
  });
  return items.slice(0, 20);
}

/* 切换前把当前工作台的 Dock 编排存起来，切回来还是原样 */
function snapshotDock() {
  const cfg = loadConfig();
  const map = { ...(cfg.workspaceDocks || {}) };
  map[cfg.activeWorkspace || 'default'] = Array.isArray(cfg.dockIds) ? cfg.dockIds.slice() : [];
  return map;
}

export function switchWorkspace(id) {
  const target = workspaces().find((w) => w.id === id);
  if (!target) return;
  const cfg = loadConfig();
  closeMenu();
  if (cfg.activeWorkspace === id) return;

  const map = snapshotDock();
  const dock = Array.isArray(map[id]) ? map[id] : defaultDock(target);
  saveConfig({ activeWorkspace: id, dockIds: dock, workspaceDocks: map });
  renderDock();
  updateButton();
  toast(`已切换到「${target.name}」`);
}

async function createCustom() {
  closeMenu();
  const name = await askText({ title: '新建工作台', placeholder: '给工作台起个名字，例如「投放」', okText: '创建' });
  if (!name) return;
  const trimmed = name.trim().slice(0, 12);
  if (!trimmed) return;

  const cfg = loadConfig();
  if (workspaces().some((w) => w.name === trimmed)) {
    toast('已经有同名的工作台了');
    return;
  }
  const id = 'ws-' + Date.now().toString(36);
  const map = snapshotDock();
  /* 新工作台从当前编排复制一份，之后各改各的 */
  map[id] = Array.isArray(cfg.dockIds) ? cfg.dockIds.slice() : [];
  saveConfig({ workspaceCustom: [...cfgWorkspaceCustom(), { id, name: trimmed }], workspaceDocks: map });
  switchWorkspace(id);
}

async function removeCustom(id) {
  closeMenu();
  const ws = workspaces().find((w) => w.id === id);
  if (!ws) return;
  const ok = await confirmAction(`删除工作台「${ws.name}」？只删它的 Dock 编排，站点和分页都不动。`, {
    okText: '删除', danger: true,
  });
  if (!ok) return;

  const cfg = loadConfig();
  const map = { ...(cfg.workspaceDocks || {}) };
  delete map[id];
  saveConfig({ workspaceCustom: cfgWorkspaceCustom().filter((w) => w.id !== id), workspaceDocks: map });
  if (cfg.activeWorkspace === id) switchWorkspace('default');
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
      const del = document.createElement('button');
      del.type = 'button';
      del.className = 'ws-del';
      del.title = '删除这个工作台';
      del.textContent = '删除';
      del.addEventListener('click', () => removeCustom(ws.id));
      row.appendChild(del);
    }
    menu.appendChild(row);
  });

  const sep = document.createElement('div');
  sep.className = 'pop-sep';
  menu.appendChild(sep);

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

  /* 自定义工作台被删/备份回滚后，activeWorkspace 可能指向不存在的项 */
  if (!workspaces().some((w) => w.id === loadConfig().activeWorkspace)) {
    saveConfig({ activeWorkspace: 'default' }, { silent: true });
  }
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
  /* 其他标签页改了工作台（或导入备份）时同步标签 */
  document.addEventListener('configchange', (e) => {
    if ('activeWorkspace' in (e.detail || {})) updateButton();
  });
  window.addEventListener('resize', closeMenu);
}
