/* tools.js — 本机工具注册表
 *
 * 一个工具 = 一条记录 + 一个 tools/<dir>/index.html 目录。
 * Dock、右侧「我的 → 本机工具」都从这张表渲染，加新工具只需在这里加一行。
 * 工具本体各自独立存储，不写进 compass_newtab，也不进主备份的强校验路径。
 */
import { hasDesktop, hasChrome, toast } from './utils.js';

export const TOOLS = [
  {
    id: 'whiteboard',
    name: '画板',
    dir: 'whiteboard',
    icon: 'i-edit',
    desc: '离线白板：分镜草图、流程图、结构梳理都能画；图存在本机，可导出 .excalidraw 文件。',
  },
];

/* null = 未知（浏览器扩展 / 网页版按全量展示）；数组 = 桌面壳实际扫描到的目录名 */
let availableDirs = null;

export async function refreshToolAvailability() {
  if (hasDesktop() && typeof window.desktop.listTools === 'function') {
    try {
      const list = await window.desktop.listTools();
      availableDirs = Array.isArray(list) ? list : null;
    } catch (e) {
      availableDirs = null;
    }
  }
  return availableDirs;
}

export function isToolAvailable(tool) {
  return !availableDirs || availableDirs.includes(tool.dir);
}

export function visibleTools() {
  return TOOLS.filter((t) => isToolAvailable(t));
}

export function getTool(id) {
  return TOOLS.find((t) => t.id === id) || null;
}

/** Dock 用：tool-whiteboard ↔ 注册表记录 */
export function toolOfDockId(id) {
  if (typeof id !== 'string' || !id.startsWith('tool-')) return null;
  return getTool(id.slice(5));
}

/** 打开工具：桌面壳走独立窗口，扩展走新标签页，网页版直接开窗口 */
export function openTool(id) {
  const tool = getTool(id);
  if (!tool) return false;
  if (!isToolAvailable(tool)) {
    toast('这个工具目录不在了，重新安装 TAB STUDIO 即可恢复');
    return false;
  }
  if (hasDesktop() && typeof window.desktop.openTool === 'function') {
    window.desktop.openTool(tool.dir).then((res) => {
      if (!res || !res.ok) toast('工具打开失败，目录可能不完整');
    }).catch(() => toast('工具打开失败'));
    return true;
  }
  if (hasChrome()) {
    try {
      chrome.tabs.create({ url: chrome.runtime.getURL(`tools/${tool.dir}/index.html`), active: true });
      return true;
    } catch (e) { /* 落兜底 */ }
  }
  window.open(`tools/${tool.dir}/index.html`, '_blank', 'noopener');
  return true;
}
