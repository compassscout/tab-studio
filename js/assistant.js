/* assistant.js — 内置 STUDIO 助手：MCP 风格工具注册表 + 左下角对话浮层
 *
 * 设计：把工作台能力公布成一份标准工具清单（name / 中文描述 / JSON Schema / 本地 handler）。
 *       Host 把 tools 交给模型选，工具全部在本机执行，模型不直接触碰数据。
 *       语义与 MCP Server 的 tools 对齐，但扩展版不引 SDK（MV3 无 Node / CSP 限制）。
 *       将来桌面端要接真 MCP Server，把这里的 handler 换成一次 client 调用即可。
 *
 * 三级降级：原生 function calling → 严格 JSON 指令 → 本地关键词规则（完全离线）。
 * 联网：仅在 aiEnabled + aiBaseUrl / aiApiKey / aiModel 齐全时发生，复用设置页已有配置。
 *       发给模型的只有「当前状态 + 工具清单 + 用户这句话」，站点名单要模型主动调 list_sites 才发。
 */
import {
  getState, getCurrentPage, addSite, addTodo, updateFolder, pendingTodoCount,
} from './store.js';
import { loadConfig } from './config.js';
import { renderAll } from './render.js';
import { PRESET_SITES, presetsByScope } from './presets.js';
import { switchWorkspace, workspaces, activeWorkspace } from './workspaces.js';
import { organizeWithRules } from './smartgroup.js';
import { quickAddFolder } from './folder.js';
import { openTool, TOOLS } from './tools.js';
import { randomNext } from './wallpaper.js';
import { normalizeUrl, hostNameOf, hasChrome } from './utils.js';

const short = (s, n = 160) => {
  const v = String(s == null ? '' : s).trim();
  return v.length > n ? v.slice(0, n) + '…' : v;
};

/* 常见口语简称 → 主域名：让「B 站」这类说法也能精确落到站点库条目，
   否则模糊搜索会命中「必剪」「飞瓜数据」等描述里带 B 站的条目。 */
const SITE_ALIASES = [
  [/^(?:b\s*站|bilibili|哔哩哔哩)$/i, 'bilibili.com'],
  [/^(?:b\s*站创作中心|创作中心)$/i, 'member.bilibili.com'],
  [/^(?:小红书|红书|xhs)$/i, 'xiaohongshu.com'],
  [/^(?:抖音|douyin|dy)$/i, 'douyin.com'],
  [/^(?:知乎|zhihu)$/i, 'zhihu.com'],
  [/^(?:微博|weibo)$/i, 'weibo.com'],
  [/^(?:豆包|doubao)$/i, 'doubao.com'],
  [/^(?:剪映|capcut)$/i, 'capcut.cn'],
  [/^(?:github|gh|git\s*hub)$/i, 'github.com'],
  [/^(?:谷歌|google)$/i, 'google.com'],
  [/^(?:百度|baidu)$/i, 'baidu.com'],
];

function findByHost(host) {
  return PRESET_SITES.find((s) => {
    try { return new URL(s.url).hostname.replace(/^www\./, '') === host; }
    catch (e) { return false; }
  }) || null;
}

function resolvePreset(keyword) {
  const kw = String(keyword || '').trim();
  if (!kw) return { hit: null, hits: [] };
  for (const [re, host] of SITE_ALIASES) {
    if (re.test(kw)) {
      const hit = findByHost(host);
      if (hit) return { hit, hits: [hit] };
    }
  }
  const hits = presetsByScope('all', 'all', kw);
  if (hits.length === 1) return { hit: hits[0], hits };
  return { hit: null, hits: hits.slice(0, 8) };
}

function modelReady() {
  const c = loadConfig();
  return !!(c.aiEnabled && c.aiBaseUrl && c.aiApiKey && c.aiModel);
}

/* ---------------- 状态上下文（每次对话自动带上，不含站点 URL 清单） ---------------- */
function status() {
  const st = getState();
  const ws = activeWorkspace();
  const page = getCurrentPage();
  const idx = Math.max(0, st.pages.findIndex((p) => p.id === page?.id));
  return {
    workspace: ws?.name || '通用',
    workspaceId: ws?.id || 'default',
    page: page?.name || '—',
    pageIndex: idx + 1,
    pageCount: st.pages.length,
    sites: st.sites.length,
    folders: st.folders.length,
    todos: st.todos.length,
    pendingTodos: pendingTodoCount(),
    modelConfigured: modelReady(),
  };
}

function formatStatus() {
  const s = status();
  return `工作台「${s.workspace}」，第 ${s.pageIndex}/${s.pageCount} 页「${s.page}」，站点 ${s.sites} 个、文件夹 ${s.folders} 个、待办 ${s.todos} 条（待完成 ${s.pendingTodos}）`;
}

/* ---------------- 工具注册表（≈ MCP Server 的 tools） ----------------
 * 每项：name / description / parameters(JSON Schema) / run(args)
 * run 统一返回 { ok, message, ... }，message 会展示给用户，也会回灌给模型。
 */
export const AGENT_TOOLS = [
  {
    name: 'get_status',
    description: '查看当前工作台、分页、站点数、文件夹数、待办数与助手模式。回答「现在什么情况」时用。',
    parameters: { type: 'object', properties: {} },
    run: async () => ({ ok: true, message: formatStatus(), data: status() }),
  },
  {
    name: 'list_sites',
    description: '列出当前工作台已有的站点（名称与域名）。回答「我有哪些站点」时用。',
    parameters: {
      type: 'object',
      properties: { limit: { type: 'integer', description: '最多列几条，默认 40' } },
    },
    run: async ({ limit } = {}) => {
      const { sites } = getState();
      const n = Math.min(60, Math.max(1, Number(limit) || 40));
      const list = sites.slice(0, n);
      const text = list.length
        ? list.map((s, i) => `${i + 1}. ${s.name} · ${hostNameOf(s.url)}`).join('\n')
        : '（当前工作台还没有站点）';
      const more = sites.length > list.length ? `，这里列出前 ${list.length} 个` : '';
      return { ok: true, message: `当前工作台共 ${sites.length} 个站点${more}：\n${text}`, data: list.map((s) => ({ name: s.name, host: hostNameOf(s.url) })) };
    },
  },
  {
    name: 'search_presets',
    description: `在 ${presetsByScope('all', 'all', '').length} 条内置站点库里按名称或关键词查找，返回候选。添加站点前先查这个。`,
    parameters: {
      type: 'object',
      properties: { keyword: { type: 'string', description: '站点名或关键词，如「B 站」「灯塔」「备案」' } },
      required: ['keyword'],
    },
    run: async ({ keyword } = {}) => {
      const { hits } = resolvePreset(keyword);
      if (!hits.length) return { ok: true, message: `内置站点库里没找到「${short(keyword, 30)}」`, data: [] };
      return {
        ok: true,
        message: `找到 ${hits.length} 个候选：\n${hits.map((h) => `· ${h.name} ${hostNameOf(h.url)} — ${h.desc || ''}`).join('\n')}`,
        data: hits.map((h) => ({ name: h.name, url: h.url, desc: h.desc || '' })),
      };
    },
  },
  {
    name: 'add_site',
    description: '把一个站点加入当前工作台。可给 name（先查内置站点库）或直接给完整 url。找不到唯一匹配时会返回候选而不擅自添加。',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '站点名称或关键词' },
        url: { type: 'string', description: '完整网址，http/https' },
      },
    },
    run: async ({ name, url } = {}) => {
      let target = null;
      if (url) {
        const safe = String(normalizeUrl(url) || '');
        if (!/^https?:\/\//i.test(safe)) return { ok: false, message: '网址不合法，只接受 http/https' };
        target = { name: String(name || hostNameOf(safe)), url: safe, color: '#4c8bf5' };
      } else if (name) {
        const kw = String(name).trim();
        const { hit, hits } = resolvePreset(kw);
        if (!hits.length) return { ok: false, message: `内置站点库里没找到「${short(kw, 30)}」，请给出完整网址` };
        if (!hit && hits.length > 1) {
          return {
            ok: false,
            message: `找到 ${hits.length} 个候选，请说得更具体：\n${hits.slice(0, 6).map((h) => `· ${h.name} ${hostNameOf(h.url)}`).join('\n')}`,
            data: hits.slice(0, 6).map((h) => ({ name: h.name, url: h.url })),
          };
        }
        const h = hit || hits[0];
        target = { name: h.name, url: h.url, color: h.color, description: h.desc || '' };
      } else {
        return { ok: false, message: '需要站点名称或网址' };
      }
      const r = await addSite(target);
      renderAll();
      return { ok: true, message: `已把「${target.name}」加到当前工作台${r.moved ? '（当前页已满，放到了下一页）' : ''}` };
    },
  },
  {
    name: 'create_folder',
    description: '在当前工作台新建一个文件夹。可给 name 指定名字，不给则用默认名。',
    parameters: {
      type: 'object',
      properties: { name: { type: 'string', description: '文件夹名称，最多 40 字' } },
    },
    run: async ({ name } = {}) => {
      const folder = await quickAddFolder([], { inline: false });
      const label = String(name || '').trim().slice(0, 40);
      if (label) {
        await updateFolder(folder.id, { name: label });
        renderAll();
      }
      return { ok: true, message: `已新建文件夹「${label || folder.name}」` };
    },
  },
  {
    name: 'organize_sites',
    description: '用内置规则把散放的站点按主题整理进文件夹（会弹确认框，用户可取消）。',
    parameters: { type: 'object', properties: {} },
    run: async () => {
      const before = getState().folders.length;
      await organizeWithRules();
      const after = getState().folders.length;
      return { ok: true, message: after > before ? `整理完成，新增 ${after - before} 个文件夹` : '整理流程已结束（可能在确认框取消，或没有散放站点）' };
    },
  },
  {
    name: 'switch_workspace',
    description: '切换工作台。可给 name（中英文名称）或 id。切换后这个工作台的站点、分页、待办会整体换过来。',
    parameters: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '工作台名称，如「创作者」「开发者」「通用」' },
        id: { type: 'string', description: '工作台 id' },
      },
    },
    run: async ({ name, id } = {}) => {
      const list = workspaces();
      const kw = String(name || '').trim();
      const target = list.find((w) => w.id === id)
        || list.find((w) => w.name === kw)
        || (kw && list.find((w) => w.name.includes(kw) || kw.includes(w.name)));
      if (!target) return { ok: false, message: `没有这个工作台。可选：${list.map((w) => w.name).join('、')}` };
      if (target.id === loadConfig().activeWorkspace) return { ok: true, message: `已经在「${target.name}」工作台了` };
      await switchWorkspace(target.id);
      return { ok: true, message: `已切换到「${target.name}」，现在 ${formatStatus()}` };
    },
  },
  {
    name: 'add_todo',
    description: '添加一条待办到当前工作台。',
    parameters: {
      type: 'object',
      properties: { text: { type: 'string', description: '待办内容' } },
      required: ['text'],
    },
    run: async ({ text } = {}) => {
      const t = await addTodo(text);
      if (!t) return { ok: false, message: '待办内容为空' };
      renderAll();
      return { ok: true, message: `已添加待办：${t.text}` };
    },
  },
  {
    name: 'list_todos',
    description: '列出当前工作台的待办。',
    parameters: { type: 'object', properties: {} },
    run: async () => {
      const { todos } = getState();
      const list = todos.slice(-20);
      const text = list.length ? list.map((t) => `${t.done ? '✓' : '○'} ${t.text}`).join('\n') : '（还没有待办）';
      return { ok: true, message: `共 ${todos.length} 条，待完成 ${pendingTodoCount()} 条：\n${text}` };
    },
  },
  {
    name: 'open_tool',
    description: '打开本机工具（如画板）。可给 id 或 name，不给则打开第一个。',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '工具 id，如 whiteboard' },
        name: { type: 'string', description: '工具名称' },
      },
    },
    run: async ({ id, name } = {}) => {
      const tool = TOOLS.find((t) => t.id === id) || TOOLS.find((t) => t.name === name) || TOOLS[0];
      if (!tool) return { ok: false, message: '没有可用的本机工具' };
      openTool(tool.id);
      return { ok: true, message: `已打开「${tool.name}」` };
    },
  },
  {
    name: 'change_wallpaper',
    description: '随机换一张壁纸。',
    parameters: { type: 'object', properties: {} },
    run: async () => {
      const wp = randomNext();
      return wp ? { ok: true, message: `已换壁纸：${wp.name || '自定义'}` } : { ok: false, message: '壁纸库是空的' };
    },
  },
];

const TOOL_SPECS = AGENT_TOOLS.map((t) => ({
  type: 'function',
  function: { name: t.name, description: t.description, parameters: t.parameters },
}));

async function runTool(name, args = {}) {
  const tool = AGENT_TOOLS.find((t) => t.name === String(name || ''));
  if (!tool) return { ok: false, message: `未知工具「${short(name, 30)}」` };
  try {
    return await tool.run(args && typeof args === 'object' ? args : {});
  } catch (e) {
    return { ok: false, message: `执行「${tool.name}」失败：${short(e?.message || e, 120)}` };
  }
}

/* ---------------- 联网：复用设置页的 aiBaseUrl / aiApiKey / aiModel ---------------- */
/** 扩展版按需申请接口域名的主机权限（桌面版 CSP 已允许 https，无需申请）。
 *  在「设置 → AI 设置」保存接口地址时也会调用一次（那是用户手势，授权能成功）。 */
export async function ensureAiHostPermission(rawUrl) {
  if (!hasChrome() || typeof chrome === 'undefined' || !chrome.permissions
    || typeof chrome.permissions.request !== 'function') return true;
  let origin = '';
  try {
    const u = new URL(String(rawUrl || ''));
    if (!/^https?:$/.test(u.protocol)) return true;
    origin = `${u.protocol}//${u.host}/*`;
  } catch (e) { return true; }
  try {
    const has = await chrome.permissions.contains({ origins: [origin] });
    if (has) return true;
    return await chrome.permissions.request({ origins: [origin] });
  } catch (e) { return false; }
}

async function callModel(messages, { tools = null, timeout = 45000 } = {}) {
  const cfg = loadConfig();
  const base = String(cfg.aiBaseUrl || '').replace(/\/+$/, '');
  const url = /\/chat\/completions$/.test(base) ? base : base + '/chat/completions';
  await ensureAiHostPermission(url);
  const body = { model: cfg.aiModel, messages, temperature: 0.2, stream: false };
  if (tools) { body.tools = tools; body.tool_choice = 'auto'; }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.aiApiKey}` },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new Error(`请求失败：${short(e?.message || e, 90)}（扩展版若未授权该域名，请到「设置 → AI 设置」重存接口地址）`);
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`接口返回 ${res.status}：${short(text, 110)}`);
  }
  const data = await res.json().catch(() => ({}));
  return data?.choices?.[0]?.message || {};
}

function extractJson(text) {
  const raw = String(text || '').trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : raw;
  const start = body.search(/[{[]/);
  if (start < 0) return null;
  const end = Math.max(body.lastIndexOf('}'), body.lastIndexOf(']'));
  if (end < start) return null;
  try { return JSON.parse(body.slice(start, end + 1)); } catch (e) { return null; }
}

function systemPrompt(jsonMode = false) {
  const names = AGENT_TOOLS.map((t) => `- ${t.name}：${t.description}`).join('\n');
  const base = `你是 TAB STUDIO 新标签页工作台的内置助手。用户数据只存本机，你只能通过工具读写工作台，不要编造执行结果。\n\n当前状态：${formatStatus()}\n\n可用工具：\n${names}`;
  if (jsonMode) {
    return base + '\n\n这个接口不支持函数调用。请只输出严格 JSON，二选一：\n'
      + '{"tool":"工具名","args":{...}} 或 {"reply":"给用户的中文回复"}\n'
      + '不要输出解释、Markdown 或代码块以外的内容。';
  }
  return base + '\n\n需要读写工作台时调用工具（可多轮）；只是聊天或解释时直接用中文回复。回复简短，不要复述工具清单。';
}

/* ---------------- Host：三级降级 ---------------- */
const MAX_ROUNDS = 3;
let history = [];

async function modelTurn(text) {
  const messages = [
    { role: 'system', content: systemPrompt(false) },
    ...history.slice(-10),
    { role: 'user', content: text },
  ];
  let msg;
  try {
    msg = await callModel(messages, { tools: TOOL_SPECS });
  } catch (e) {
    /* 端点不支持 tools / 网络失败 → 退回严格 JSON 指令模式 */
    return jsonTurn(text, short(e?.message || e));
  }
  if (!msg.tool_calls?.length) {
    return { reply: String(msg.content || '（模型没有返回内容）'), acts: [], note: '' };
  }
  const acts = [];
  for (let round = 0; round < MAX_ROUNDS; round++) {
    messages.push({ role: 'assistant', content: msg.content || '', tool_calls: msg.tool_calls });
    for (const call of msg.tool_calls) {
      const fn = call.function || {};
      let args = {};
      try { args = JSON.parse(fn.arguments || '{}'); } catch (e) { args = {}; }
      const r = await runTool(fn.name, args);
      acts.push(r.message);
      messages.push({
        role: 'tool',
        tool_call_id: call.id || `call_${round}_${acts.length}`,
        content: JSON.stringify({ ok: r.ok, message: r.message }),
      });
    }
    try {
      msg = await callModel(messages, { tools: TOOL_SPECS });
    } catch (e) {
      return { reply: '工具已执行，但生成回复时模型连接失败。', acts, note: short(e?.message || e) };
    }
    if (!msg.tool_calls?.length) break;
  }
  return { reply: String(msg.content || '已完成'), acts, note: '' };
}

async function jsonTurn(text, note) {
  const messages = [
    { role: 'system', content: systemPrompt(true) },
    ...history.slice(-10),
    { role: 'user', content: text },
  ];
  let msg;
  try { msg = await callModel(messages); }
  catch (e) { return localTurn(text, `模型连接失败（${short(e?.message || e)}），已切到离线指令`); }
  const parsed = extractJson(msg.content);
  if (parsed && typeof parsed === 'object') {
    if (parsed.tool) {
      const r = await runTool(String(parsed.tool), parsed.args || {});
      return { reply: r.message, acts: [r.message], note: '接口不支持函数调用，已用 JSON 指令模式执行' };
    }
    if (parsed.reply) return { reply: String(parsed.reply), acts: [], note: '接口不支持函数调用，已用 JSON 指令模式回复' };
  }
  return { reply: short(msg.content || '模型返回了无法解析的内容', 400), acts: [], note };
}

function quoted(s) {
  const m = String(s || '').match(/「([^」]+)」|《([^》]+)》|"([^"]+)"|'([^']+)'/);
  if (!m) return '';
  return (m[1] || m[2] || m[3] || m[4] || '').trim();
}

function helpText() {
  return '我可以帮你操作这个工作台。试试这些：\n'
    + '· 现在什么状态 / 看看有哪些站点\n'
    + '· 把 B 站加到当前工作台\n'
    + '· 切到创作者 / 整理散放站点\n'
    + '· 换张壁纸 / 打开画板\n\n'
    + '在「设置 → AI 设置」打开开关并填好接口地址、Key、模型名后，就能用自然语言自由对话。';
}

async function localTurn(text, note = '') {
  const s = String(text || '').trim();
  const acts = [];
  const run = async (name, args) => {
    const r = await runTool(name, args);
    acts.push(r.message);
    return r;
  };
  let r;
  if (/状态|什么情况|现在怎样|概览|多少个/.test(s)) r = await run('get_status', {});
  else if (/有哪些站点|列出.*站点|站点列表|都有什么|看看.*站点|有哪些网站/.test(s)) r = await run('list_sites', {});
  /* 「有哪些工作台 / 切换工作台」列出可选工作台；不能靠裸「工作台」三字判断切换，
     否则「把 B 站加到当前工作台」会被误当成切换工作台。 */
  else if (/有哪些工作台|工作台.*列表|可选.*工作台|切换工作台|工作台切换/.test(s)) r = await run('switch_workspace', { name: '' });
  else if (/待办|todo/i.test(s) && /加|添加|新建|记/.test(s)) {
    const t = quoted(s) || s.replace(/^.*?(?:加|添加|新建|记一下|记)\s*(?:个|条)?待办[:：]?\s*/, '').trim();
    r = t ? await run('add_todo', { text: t }) : await run('list_todos', {});
  } else if (/待办|todo/i.test(s)) r = await run('list_todos', {});
  else if (/整理|归类|收拾|自动分组/.test(s)) r = await run('organize_sites', {});
  else if (/文件夹|建组/.test(s)) r = await run('create_folder', { name: quoted(s) });
  else if (/壁纸|背景/.test(s)) r = await run('change_wallpaper', {});
  else if (/画板|白板|本机工具/.test(s)) r = await run('open_tool', {});
  else if (/切到|切换到|换成|切至/.test(s)) {
    const m = s.match(/切(?:到|换到|换成|至)?\s*([^\s，。、「」"'']{1,12})/);
    r = await run('switch_workspace', { name: quoted(s) || (m && m[1]) || '' });
  } else if (/加|添加|收藏|放进|放到/.test(s)) {
    const name = quoted(s) || s.replace(/^.*?(?:把|加|添加|收藏|放)\s*/, '')
      .replace(/(?:加|添加|到|进|至|当前|工作台|里|上|中).*$/, '').trim();
    r = name ? await run('add_site', { name }) : await run('search_presets', { keyword: s });
  } else if (/找|搜|有没有|查一下/.test(s)) {
    r = await run('search_presets', { keyword: s.replace(/^.*?(?:找|搜|有没有|查一下)\s*/, '').trim() });
  } else {
    return { reply: helpText(), acts: [], note: note || '离线指令模式（未配置模型）' };
  }
  return { reply: r.message, acts, note: note || '离线指令模式（未配置模型）' };
}

async function turn(text) {
  return modelReady() ? modelTurn(text) : localTurn(text);
}

/* ---------------- 浮层 UI ---------------- */
const QUICK = [
  ['现在什么状态', '现在什么状态'],
  ['有哪些站点', '看看有哪些站点'],
  ['整理散放站点', '整理散放站点'],
  ['切到创作者', '切到创作者'],
  ['换张壁纸', '换张壁纸'],
  ['打开画板', '打开画板'],
];

let els = {};
let busy = false;
let thinking = null;

function isOpen() { return !!els.panel?.classList.contains('open'); }

export function openAssistant() {
  if (!els.panel) return;
  els.panel.classList.add('open');
  els.panel.setAttribute('aria-hidden', 'false');
  els.btn?.classList.add('open');
  els.btn?.setAttribute('aria-expanded', 'true');
  document.body.classList.add('assistant-open');
  refreshMode();
  setTimeout(() => { if (!busy) els.input?.focus(); }, 60);
}

export function closeAssistant() {
  if (!els.panel) return;
  els.panel.classList.remove('open');
  els.panel.setAttribute('aria-hidden', 'true');
  els.btn?.classList.remove('open');
  els.btn?.setAttribute('aria-expanded', 'false');
  document.body.classList.remove('assistant-open');
}

function toggleAssistant() { isOpen() ? closeAssistant() : openAssistant(); }

function push(role, text) {
  if (!els.log) return null;
  const d = document.createElement('div');
  d.className = 'as-msg ' + role;
  d.textContent = String(text == null ? '' : text);
  els.log.appendChild(d);
  els.log.scrollTop = els.log.scrollHeight;
  return d;
}

function setBusy(v) {
  busy = v;
  if (els.send) els.send.disabled = v;
  if (els.input) els.input.disabled = v;
  els.panel?.classList.toggle('busy', v);
}

function refreshMode() {
  if (!els.mode) return;
  const c = loadConfig();
  if (c.showAssistant === false) closeAssistant();
  const on = !!(c.aiEnabled && c.aiBaseUrl && c.aiApiKey && c.aiModel);
  els.mode.textContent = on ? `模型 · ${short(c.aiModel, 14)}` : '离线指令';
  els.mode.classList.toggle('on', on);
}

async function submit() {
  const text = String(els.input?.value || '').trim();
  if (!text || busy) return;
  els.input.value = '';
  push('user', text);
  setBusy(true);
  thinking = push('sys', '正在处理…');
  let result;
  try { result = await turn(text); }
  catch (e) { result = { reply: `处理失败：${short(e?.message || e)}`, acts: [], note: '' }; }
  thinking?.remove();
  thinking = null;
  setBusy(false);
  if (result.note) push('sys', result.note);
  if (result.acts?.length > 1) {
    push('sys', `执行了 ${result.acts.length} 步：\n${result.acts.map((a, i) => `${i + 1}. ${a}`).join('\n')}`);
  }
  push('bot', result.reply || '已完成');
  history.push({ role: 'user', content: text });
  history.push({ role: 'assistant', content: result.reply || '已完成' });
  if (history.length > 12) history = history.slice(-12);
  refreshMode();
  if (!busy) els.input?.focus();
}

export function initAssistant() {
  els = {
    btn: document.getElementById('assistant-btn'),
    panel: document.getElementById('assistant-panel'),
    log: document.getElementById('as-log'),
    quick: document.getElementById('as-quick'),
    input: document.getElementById('as-input'),
    send: document.getElementById('as-send'),
    close: document.getElementById('as-close'),
    mode: document.getElementById('as-mode'),
  };
  if (!els.btn || !els.panel) return;

  els.btn.addEventListener('click', (e) => { e.stopPropagation(); toggleAssistant(); });
  els.close?.addEventListener('click', (e) => { e.stopPropagation(); closeAssistant(); });
  els.send?.addEventListener('click', () => submit());
  els.input?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); submit(); }
  });
  document.addEventListener('click', (e) => {
    if (!isOpen()) return;
    if (els.panel.contains(e.target) || els.btn.contains(e.target)) return;
    /* 工具（如智能整理）弹确认框时不关浮层，免得用户点完确认对话就消失 */
    if (document.querySelector('.modal.open, .sheet-backdrop.open')) return;
    closeAssistant();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !isOpen()) return;
    if (document.querySelector('.modal.open, .sheet-backdrop.open')) return;
    e.preventDefault();
    closeAssistant();
  });
  document.addEventListener('configchange', refreshMode);

  if (els.quick) {
    QUICK.forEach(([label, cmd]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'as-chip';
      b.textContent = label;
      b.addEventListener('click', () => { els.input.value = cmd; submit(); });
      els.quick.appendChild(b);
    });
  }
  refreshMode();
  push('bot', '你好，我是 STUDIO 助手。可以说一句话让我操作工作台，也可以点下面的快捷指令。');
}
