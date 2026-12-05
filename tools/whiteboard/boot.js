/* boot.js — 画板窗口的启动前设置（拆成外部脚本，避免内联脚本被 CSP 拦掉）
 * 只做三件事：恢复主题、指定本地资源根目录、给窗口起名（素材库安装会复用它）。 */
(function () {
  try {
    var theme = window.localStorage.getItem('excalidraw-theme');
    if (theme === 'system') {
      theme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    if (theme === 'dark') document.documentElement.classList.add('dark');
  } catch (e) { /* 隐私模式读不到 localStorage 时按浅色 */ }

  /* 字体、素材全部走本目录，断网也能用 */
  window.EXCALIDRAW_ASSET_PATH = '/tools/whiteboard/';
  window.name = '_excalidraw';
})();
