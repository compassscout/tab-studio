/* main.js — 启动引导与全局装配 */
import { initStore, getCurrentPage, reflowPages, syncWidgetSlots, reloadFromDB, ensureWorkspaceData, saveWorkspaceSnapshot, fillWorkspaceBlueprint, backfillSiteCategories } from './store.js';
import { autoBackup, PAGE_SYNC_ID } from './db.js';
import { loadConfig, applyConfig, loadMeta, saveMeta, reloadConfig, CONFIG_KEY, restoreConfigMirror } from './config.js';
import { renderAll, initPager, initWheelPaging, initSwipePaging, initGridKeys } from './render.js';
import { initSearch } from './search.js';
import { initPanel, openPanel, closePanel } from './panel.js';
import { initSettings, refreshSettingsUI } from './settings.js';
import { initWallpaper } from './wallpaper.js';
import { initWidgets, openTodo, openNote, openWeather, openFolders } from './widgets.js';
import { initSiteEditor, initFolderModal, openSiteEditor, openFolder, closeFolder, quickAddFolder } from './folder.js';
import { loadIconIndex } from './iconlib.js';
import { initContextMenu, openSiteMenu, openFolderMenu, openPageMenu, openWidgetMenu, openToolMenu, openFolderSizes } from './contextmenu.js';
import { initDialogs, confirmAction } from './dialog.js';
import { initDrag } from './drag.js';
import { initDock, pinToDock, unpinFromDock, dockMenu } from './dock.js';
import { openHistory, openBookmarks, initBrowserData } from './browserdata.js';
import { openLibrary } from './wallpaper.js';
import { toast, toastAction, hasDesktop } from './utils.js';
import { openTool, refreshToolAvailability } from './tools.js';
import { initWorkspaceSwitcher, activeWorkspace, switchWorkspace, workspaces } from './workspaces.js';
import { initAssistant, openAssistant, closeAssistant } from './assistant.js';

/* 首次运行：数据与联网说明（商业化发布所需的披露，同时也是一次性告知） */
function showPrivacyNotice() {
  const desktop = hasDesktop();
  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop open';
  backdrop.style.zIndex = '1250';

  const modal = document.createElement('section');
  modal.className = 'modal open privacy-modal';
  modal.style.zIndex = '1260';
  modal.style.width = 'min(460px, 94vw)';
  modal.innerHTML = `
    <div class="modal-head"><h3>开始前，先说明三件事</h3></div>
    <div class="modal-body">
      <p><b>数据只存在这台电脑上。</b>站点、文件夹、分页、壁纸、待办和笔记保存在本机 IndexedDB，不上传、不需要账号。</p>
      <p><b>联网默认只用于两件事。</b>一是取网站图标（会把域名发给 favicon.im、DuckDuckGo、Google 的图标服务），二是搜索建议与天气。</p>
      <p><b>AI 助手是可选的。</b>只有在「设置 → AI 设置」里打开开关、填好接口地址 / Key / 模型名后，左下角助手才会联网：把你说的话与当前工作台状态发给你自己指定的模型服务来理解指令，站点名称与域名清单仅在模型主动查询时才发送。API Key、壁纸、待办、笔记始终只存本机；不开启时助手完全离线。</p>
      <p><b>可选权限按需申请。</b>${desktop
        ? '桌面版没有浏览器历史与书签；需要时把同一份源码作为 Chrome 扩展加载即可，不影响这里的数据。'
        : '历史记录和书签只在你主动打开对应功能时才申请，拒绝也不影响其他功能。'}</p>
    </div>
    <div class="modal-foot"><button class="btn" data-settings>去设置</button><button class="btn primary" data-ok>知道了</button></div>`;

  const finish = (toSettings) => {
    modal.remove();
    backdrop.remove();
    saveMeta({ privacyAccepted: true });
    if (!loadMeta().tipsShown) {
      setTimeout(() => {
        toast('右键空白处可添加站点；把图标拖到另一个图标上就能建文件夹', 6500);
        saveMeta({ tipsShown: true });
      }, toSettings ? 400 : 900);
    }
    if (toSettings) openPanel('settings');
  };

  modal.querySelector('[data-ok]').addEventListener('click', () => finish(false));
  modal.querySelector('[data-settings]').addEventListener('click', () => finish(true));
  document.body.appendChild(backdrop);
  document.body.appendChild(modal);
}

async function boot() {
  await initStore();
  /* 图标索引（概念库 + 品牌单色）：必须在首次 renderAll 之前读完，
     否则第一批图标会全部落到「首字」兜底，随后才换回来（会闪一下）。 */
  try { await loadIconIndex(); } catch (e) { /* 缺索引时降级到首字，不阻塞启动 */ }
  /* 老站点没有分类字段：按预设库的域名补一次，概念图标才选得准 */
  try { await backfillSiteCategories(); } catch (e) { /* 补不上就用关键词猜 */ }
  await restoreConfigMirror(); /* 清理过浏览数据时用 IndexedDB 镜像恢复外观设置 */
  /* 工作台自检：三张工作副本表的归属必须和当前激活工作台一致。
     上次切换被中断 / 导入备份 / 恢复快照后，这里会自动载入正确工作台的数据。 */
  await ensureWorkspaceData(workspaces().map((w) => w.id));
  /* 第一次打开某个内置工作台时，把「三页默认桌面」补齐（已有三页的不动，详见 store.fillWorkspaceBlueprint） */
  try { await fillWorkspaceBlueprint(loadConfig().activeWorkspace || 'default'); }
  catch (e) { console.warn('[TAB STUDIO] 默认桌面补齐失败', e); }
  /* 自动备份失败（配额不足等）时给出提示，而不是静默跳过 */
  let backupFailed = false;
  document.addEventListener('backup-failed', () => { backupFailed = true; });
  /* 先把当前工作台最新的三张表写进存档，保证快照里各工作台存档与工作副本表自洽 */
  saveWorkspaceSnapshot()
    .catch(() => {})
    .then(() => autoBackup())
    .then((ok) => {
      if (!ok && backupFailed) toast('自动备份失败：本地空间不足，请到「我的 → 备份与恢复」手动导出', 4200);
    });
  await syncWidgetSlots();
  /* 启动只做「溢出顺延」，不回收：保留用户手动分页与手动新建的空页 */
  await reflowPages({ compact: false });
  applyConfig(loadConfig());

  initDialogs();
  initContextMenu();
  initSiteEditor();
  initFolderModal();
  initSearch();
  initPager();
  initWheelPaging();
  initSwipePaging();
  initGridKeys();
  initDrag();
  initWidgets();
  initBrowserData();
  initPanel();
  initDock();
  initWorkspaceSwitcher();
  initAssistant();
  initSettings();
  initWallpaper();

  /* 桌面壳：下载完成 / 应用级提示统一走页面 Toast */
  if (hasDesktop() && window.desktop.onToast) {
    try { window.desktop.onToast((msg) => toast(msg, 2800)); } catch (e) { /* 忽略 */ }
  }

  /* 桌面壳：应用菜单里的快捷键落到页面动作上 */
  if (hasDesktop() && window.desktop.onShortcut) {
    try {
      window.desktop.onShortcut((action) => {
        if (action === 'add') openPanel('add');
        else if (action === 'settings') openPanel('settings');
        else if (action === 'wallpaper') openLibrary('all');
        else if (action === 'folder') window.app?.newFolder?.();
        else if (action === 'search') {
          const input = document.getElementById('search-input');
          if (input) { input.focus(); input.select(); }
        }
      });
    } catch (e) { /* 忽略 */ }
  }

  /* 桌面壳：新版本检查（仅安装版会收到，点击跳转下载页） */
  if (hasDesktop() && window.desktop.onUpdateAvailable) {
    try {
      window.desktop.onUpdateAvailable((info) => {
        if (!info || !info.version) return;
        toastAction(`发现新版本 v${info.version}，点击下载`, '下载', () => {
          if (info.url) window.desktop.openExternal(info.url).catch(() => {});
        }, 12000);
      });
    } catch (e) { /* 忽略 */ }
  }

  /* 跨标签页同步：另一个新标签页改了数据，本页自动重新读取并刷新。
   * 三张工作副本表全局共享，切换工作台时会被换成目标工作台的数据；
   * 广播带上归属 ws，本页若还停留在别的工作台就忽略这条中间态消息，
   * 等下面 storage 事件把自己切过去，避免拿错数据渲染甚至写入错工作台。 */
  /* 正在就地改名时不重绘：输入框与已输入内容会被 renderAll 冲掉 */
  const inlineEditing = () => !!document.querySelector('input.cell-rename, input.fr-rename, input.inline-rename');
  if (typeof BroadcastChannel !== 'undefined') {
    const ch = new BroadcastChannel('compass-db');
    let syncTimer = 0;
    const applySync = async () => {
      if (window.__compassDrag) return; /* 拖拽中不打断 */
      if (inlineEditing()) {            /* 等编辑结束再同步，不丢用户输入 */
        syncTimer = setTimeout(applySync, 400);
        return;
      }
      await reloadFromDB();
      renderAll();
    };
    ch.addEventListener('message', (e) => {
      const d = e.data || {};
      if (d.src === PAGE_SYNC_ID) return;   /* 本页自己写的：无需重绘 */
      if (d.ws && d.ws !== (loadConfig().activeWorkspace || 'default')) return;
      clearTimeout(syncTimer);
      syncTimer = setTimeout(applySync, 250);
    });
  }

  /* 数据库升级被旧标签页占用时给出明确提示 */
  document.addEventListener('db-blocked', () => {
    toast('请关闭所有 TAB STUDIO 标签页后重新打开，数据升级才能完成', 8000);
  });

  /* 跨标签页同步：配置改动走 storage 事件，数据改动走 BroadcastChannel */
  window.addEventListener('storage', async (e) => {
    if (e.key !== CONFIG_KEY) return;
    let nextWs = null;
    let oldWs = null;
    try {
      nextWs = JSON.parse(e.newValue || '{}').activeWorkspace || null;
      oldWs = JSON.parse(e.oldValue || '{}').activeWorkspace || null;
    } catch (err) { /* 配置损坏时按普通刷新处理 */ }
    const cfg = reloadConfig();
    applyConfig(cfg);
    if (nextWs && nextWs !== oldWs) {
      /* 另一个标签页切换了工作台：底层三张表已被换成目标工作台的数据，
         本页必须重新读取，否则会拿旧工作台的 state 去渲染新工作台的按钮 */
      if (!window.__compassDrag) await reloadFromDB();
      document.dispatchEvent(new CustomEvent('configchange', { detail: { activeWorkspace: nextWs } }));
    }
    /* 普通设置变更若正赶上就地改名，跳过这次重绘（工作台切换仍照常跟随） */
    if (inlineEditing() && (!nextWs || nextWs === oldWs)) return;
    renderAll();
  });

  /* 首次运行：先讲清数据与联网，再给使用提示 */
  const meta = loadMeta();
  if (!meta.privacyAccepted) {
    showPrivacyNotice();
  } else if (!meta.tipsShown) {
    setTimeout(() => {
      toast('右键空白处可添加站点；把图标拖到另一个图标上就能建文件夹', 6500);
      saveMeta({ tipsShown: true });
    }, 1200);
  }

  window.app = {
    openPanel,
    closePanel,
    openSettings: () => openPanel('settings'),
    openAdd: () => openPanel('add'),
    openMe: () => openPanel('me'),
    openSiteEditor,
    openFolder,
    closeFolder,
    openSiteMenu,
    openFolderMenu,
    openFolderSizes,
    openPageMenu,
    openWidgetMenu,
    openToolMenu,
    openTodo,
    openNote,
    openWeather,
    openFolders,
    openHistory,
    openBookmarks,
    openWallpaperLibrary: () => openLibrary('all'),
    confirm: confirmAction,
    newFolder: async () => {
      await quickAddFolder([]);
      toast('文件夹已创建 · 直接输入可改名，点空白处保持默认名');
    },
    pinDock: pinToDock,
    unpinDock: unpinFromDock,
    openDockMenu: dockMenu,
    refreshSettings: refreshSettingsUI,
    renderAll,
    openTool,
    openWhiteboard: () => openTool('whiteboard'),
    activeWorkspace,
    switchWorkspace,
    openAssistant,
    closeAssistant,
    pageId: () => getCurrentPage()?.id,
  };

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (document.querySelector('.modal.open')) return;
    if (document.body.classList.contains('panel-open')) closePanel();
  });

  window.addEventListener('resize', () => {
    document.documentElement.style.setProperty('--search-scale', String(loadConfig().searchScale));
  });

  renderAll();
  window.__APP_BOOTED__ = true;
}

boot().catch((err) => {
  console.error('[TAB STUDIO] 启动失败', err);
  toast('初始化失败：' + (err?.message || '未知错误'));
});
