/* contextmenu.js — 自定义右键菜单：站点 / 文件夹 / 分页 */
import { getState, getSite, getFolder, moveItemToPage, deleteSite, detachItemFromPages, deletePage, renamePage, addPage, setCurrentPage, snapshotSiteLinks, undoDeleteSite, updateSite, FOLDER_SIZES, FOLDER_SIZE_META, folderSizeOf } from './store.js';
import { openSiteEditor, renameFolder, openAllFolder, removeFolder, openFolder, quickAddFolder, setFolderSize } from './folder.js';
import { renderAll } from './render.js';
import { confirmAction, askText } from './dialog.js';
import { openUrl, toast, toastAction } from './utils.js';
import { getTool } from './tools.js';
import { loadConfig } from './config.js';
import { THEMES } from './theme.js';
import { ICON_STYLES, PLATES } from './iconlib.js';

const menu = document.getElementById('ctx-menu');
/** 长按弹面板时，松手会补发一个 click；在这之前不要被「点空白关闭」逻辑收走 */
let suppressHideUntil = 0;

function hide() {
  menu.classList.add('hidden');
  menu.innerHTML = '';
}

function place(x, y) {
  menu.classList.remove('hidden');
  menu.style.left = '0px';
  menu.style.top = '0px';
  const rect = menu.getBoundingClientRect();
  menu.style.left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 10)) + 'px';
  menu.style.top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 10)) + 'px';
}

function item(label, onClick, { danger = false, indent = false } = {}) {
  const btn = document.createElement('button');
  btn.textContent = label;
  if (danger) btn.classList.add('danger');
  if (indent) btn.style.paddingLeft = '24px';
  btn.addEventListener('click', async () => { hide(); await onClick?.(); });
  menu.appendChild(btn);
}

function sep() {
  const s = document.createElement('div');
  s.className = 'pop-sep';
  menu.appendChild(s);
}

function title(text) {
  const t = document.createElement('div');
  t.className = 'pop-title';
  t.textContent = text;
  menu.appendChild(t);
}

async function newFolderWith(siteId) {
  /* 与拖拽建组一致：不弹命名框，先腾出当前页位置再直接建好并就地改名 */
  await detachItemFromPages(siteId);
  await quickAddFolder([siteId]);
  toast('已收纳 · 直接输入可改名，点空白处保持默认名');
}


/* 站点级图标覆盖：只写用户手动改过的那两个字段，其余继承主题。
 * 面板留在原地不关——调来源和底板是连续动作，关一次就要重新右键一次。 */
export function openIconPanel(siteId, x, y) {
  const site = getSite(siteId);
  if (!site) return;
  const cfg = loadConfig();
  menu.innerHTML = '';
  title(`「${site.name || '站点'}」的图标`);

  const chipRow = (label, options, current, onPick) => {
    const t = document.createElement('div');
    t.className = 'ctx-group-title';
    t.textContent = label;
    menu.appendChild(t);
    const wrap = document.createElement('div');
    wrap.className = 'ctx-chips';
    Object.entries(options).forEach(([val, meta]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ctx-chip' + (String(current) === val ? ' active' : '');
      b.textContent = meta.label;
      b.addEventListener('click', async () => {
        await onPick(val);
        [...wrap.children].forEach((c) => c.classList.toggle('active', c === b));
        renderAll();
      });
      wrap.appendChild(b);
    });
    menu.appendChild(wrap);
  };

  chipRow('来源', ICON_STYLES, site.iconStyle || '', async (val) => {
    await updateSite(siteId, { iconStyle: val });
  });
  chipRow('底板', { '': { label: '跟随' }, ...PLATES }, site.plate || '', async (val) => {
    await updateSite(siteId, { plate: val });
  });
  chipRow('颜色', { '': { label: '自动' }, '#1f232b': { label: '深色' }, '#ffffff': { label: '浅色' } },
    site.ink || '', async (val) => {
      await updateSite(siteId, val ? { ink: val } : { ink: '' });
    });

  const tip = document.createElement('div');
  tip.className = 'ctx-group-title';
  tip.textContent = `当前主题：${THEMES[cfg.iconTheme]?.label || '原生'}`;
  menu.appendChild(tip);

  item('编辑站点…', () => openSiteEditor(siteId));
  place(x, y);
  /* 同一次 click 里重建了菜单：把「点空白关闭」的判定推迟，避免被自己的冒泡关掉 */
  suppressHideUntil = Date.now() + 260;
}

export function openSiteMenu(e, siteId, { folderId = null } = {}) {
  const site = getSite(siteId);
  if (!site) return;
  menu.innerHTML = '';
  item('打开', () => openUrl(site.url, { newTab: true }));
  item('编辑', () => openSiteEditor(siteId));
  const px = e.clientX, py = e.clientY;
  item('图标样式', () => openIconPanel(siteId, px, py));
  item('复制网址', async () => {
    try { await navigator.clipboard.writeText(site.url); toast('已复制网址'); }
    catch (err) { toast('复制失败'); }
  });
  sep();
  const pages = getState().pages.filter((p) => p.siteIds.includes(siteId));
  const current = pages[0];
  const others = getState().pages.filter((p) => p.id !== current?.id);
  if (others.length) {
    title('移动到分页');
    others.forEach((page) => item(page.name, async () => {
      await moveItemToPage(siteId, page.id);
      renderAll();
      toast(`已移动到「${page.name}」`);
    }, { indent: true }));
    sep();
  }
  item('新建文件夹收纳', () => newFolderWith(siteId));
  item('固定到 Dock', () => window.app?.pinDock?.(siteId));
  if (folderId) {
    item('从文件夹移出', async () => {
      const { removeSiteFromFolder } = await import('./store.js');
      await removeSiteFromFolder(folderId, siteId);
      renderAll();
      toast('已移出文件夹');
    });
  }
  sep();
  item('删除', async () => {
    const ok = await confirmAction(`删除「${site.name}」？会从所有分页和文件夹中移除。`, { okText: '删除' });
    if (!ok) return;
    const snapshot = snapshotSiteLinks();
    await deleteSite(siteId);
    renderAll();
    toastAction('站点已删除', '撤销', async () => {
      await undoDeleteSite(site, snapshot);
      renderAll();
      toast('已恢复');
    });
  }, { danger: true });
  place(e.clientX, e.clientY);
}

export function openFolderMenu(e, folderId) {
  const folder = getFolder(folderId);
  if (!folder) return;
  menu.innerHTML = '';
  item('打开', () => openFolder(folderId));
  item('重命名', () => renameFolder(folderId));
  item('打开全部', () => openAllFolder(folderId));
  item('固定到 Dock', () => window.app?.pinDock?.(folderId));
  sep();
  title('外框形状');
  menu.appendChild(sizeStrip(folder, (size) => pickSize(folderId, size)));
  sep();
  item('删除文件夹', () => removeFolder(folderId), { danger: true });
  place(e.clientX, e.clientY);
}

/* ---------------- 外框形状选择条 ----------------
 * 参照 iOS 18「按住 App 图标 → 弹出菜单底部一排尺寸小图」与澎湃 OS 的文件夹变形：
 * 不给四个文字选项（还得脑补 2×1 长什么样），而是四个按真实比例画出来的小图，
 * 点一下立刻生效。以后要让单个图标也能调尺寸，换一份 size 列表就能复用。
 */
function sizeStrip(folder, onPick) {
  const current = folderSizeOf(folder);
  const wrap = document.createElement('div');
  wrap.className = 'ctx-sizes';
  FOLDER_SIZES.forEach((size) => {
    const meta = FOLDER_SIZE_META[size];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ctx-size' + (size === current ? ' active' : '');
    btn.dataset.size = size;
    btn.title = `${meta.label} ${meta.w}×${meta.h}`;
    btn.setAttribute('aria-pressed', size === current ? 'true' : 'false');
    btn.innerHTML = `<span class="cs-stage"><span class="cs-shape cs-${size}"><i></i><i></i><i></i><i></i></span></span><span class="cs-label">${meta.label}</span>`;
    btn.addEventListener('click', (e) => { e.stopPropagation(); onPick(size); });
    wrap.appendChild(btn);
  });
  return wrap;
}

async function pickSize(folderId, size) {
  const ok = await setFolderSize(folderId, size);
  if (ok) hide();
}

/** 长按文件夹卡片：直接在卡片下方弹出尺寸条（不经过右键菜单，少一步） */
export function openFolderSizes(folderId, anchorEl) {
  const folder = getFolder(folderId);
  if (!folder) return;
  menu.innerHTML = '';
  title(`外框形状 · ${folder.name || '文件夹'}`);
  menu.appendChild(sizeStrip(folder, (size) => pickSize(folderId, size)));
  const tip = document.createElement('div');
  tip.className = 'cs-tip';
  tip.textContent = '点一下即生效，点空白处关闭';
  menu.appendChild(tip);
  const rect = anchorEl?.getBoundingClientRect?.();
  suppressHideUntil = Date.now() + 420;
  place(rect ? rect.left + rect.width / 2 - 20 : 220, rect ? rect.bottom + 8 : 240);
}

export function openPageMenu(e, pageId) {
  const page = getState().pages.find((p) => p.id === pageId);
  if (!page) return;
  menu.innerHTML = '';
  title(`分页：${page.name}`);
  item('切换到这一页', () => { setCurrentPage(pageId); renderAll(); });
  item('重命名', async () => {
    const name = await askText({ title: '重命名分页', value: page.name, okText: '保存' });
    if (!name) return;
    await renamePage(pageId, name);
    renderAll();
  });
  item('新建分页', async () => {
    const p = await addPage();
    setCurrentPage(p.id);
    renderAll();
    toast(`已新建「${p.name}」`);
  });
  sep();
  item('删除分页', async () => {
    if (getState().pages.length <= 1) { toast('至少保留一个分页'); return; }
    const ok = await confirmAction('删除这个分页？页面里的站点会移动到第 1 页，不会丢失。', { okText: '删除' });
    if (!ok) return;
    try {
      await deletePage(pageId);
      renderAll();
      toast('分页已删除，内容已移到第 1 页');
    } catch (err) { toast(err.message || '删除失败'); }
  }, { danger: true });
  place(e.clientX, e.clientY);
}

export function openWidgetMenu(e, widgetId) {
  const map = {
    'widget-weather': '天气', 'widget-todo': '待办事项', 'widget-note': '笔记',
    'widget-folder': '文件夹', 'widget-settings': '设置',
  };
  if (!map[widgetId]) return;
  menu.innerHTML = '';
  title(map[widgetId]);
  item('打开', () => {
    const action = {
      'widget-weather': 'openWeather', 'widget-todo': 'openTodo', 'widget-note': 'openNote',
      'widget-folder': 'openFolders', 'widget-settings': 'openSettings',
    }[widgetId];
    window.app?.[action]?.();
  });
  item('固定到 Dock', () => window.app?.pinDock?.(widgetId));
  const others = getState().pages.filter((p) => p.id !== getCurrentPageId());
  if (others.length) {
    sep();
    title('移动到分页');
    others.forEach((page) => item(page.name, async () => {
      const { moveItemToPage } = await import('./store.js');
      await moveItemToPage(widgetId, page.id);
      renderAll();
      toast(`已移动到「${page.name}」`);
    }, { indent: true }));
  }
  place(e.clientX, e.clientY);
}

function getCurrentPageId() {
  const app = window.app;
  return app?.pageId ? app.pageId() : null;
}

/** 本机工具（画板这类）在文件夹里的右键菜单 */
export function openToolMenu(e, toolId, { folderId = null } = {}) {
  const tool = getTool(toolId.slice(5));
  if (!tool) return;
  menu.innerHTML = '';
  title(tool.name);
  item('打开', () => window.app?.openTool?.(tool.id));
  item('固定到 Dock', () => window.app?.pinDock?.(toolId));
  if (folderId) {
    item('从文件夹移出', async () => {
      const { removeSiteFromFolder } = await import('./store.js');
      await removeSiteFromFolder(folderId, toolId);
      renderAll();
      toast(`「${tool.name}」已移出文件夹`);
    });
  }
  place(e.clientX, e.clientY);
}

export function initContextMenu() {
  document.addEventListener('click', (e) => {
    if (Date.now() < suppressHideUntil) return;   /* 长按松手补发的 click，不算「点空白」 */
    /* 点「图标样式」会当场把这一项换成面板，原按钮已从 DOM 移除；
       这一次 click 继续冒泡到这里时 closest 必然为 null，会误判成「点空白」把新面板关掉。 */
    if (!document.contains(e.target)) return;
    if (!e.target.closest('#ctx-menu')) hide();
  });
  document.addEventListener('contextmenu', (e) => {
    if (e.defaultPrevented) return;
    if (!e.target.closest('#ctx-menu')) hide();
  });
  document.addEventListener('scroll', hide, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hide(); });
}
