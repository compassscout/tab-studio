/* smartgroup.js — 智能整理：内置规则库（离线） + 可选 AI 接口（长尾兜底）
   设计目标：不依赖任何服务也能用；愿意填 API 的用户可以让模型判断复杂站点。
   只处理“还没进任何文件夹”的散放站点，不动已有分组。 */
import { getState, addFolder, updateFolder, detachItemFromPages } from './store.js';
import { loadConfig } from './config.js';
import { THEME_RULES, URL_RULES, NAME_KEYWORDS, FALLBACK_THEME } from './theme-rules.js';
import { hostNameOf, toast } from './utils.js';
import { confirmAction } from './dialog.js';
import { renderAll } from './render.js';

/* ---------------- 规则分类 ---------------- */
function bareHost(url) {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h.replace(/^www\d*\./, '');
  } catch (e) { return ''; }
}

export function classify(site) {
  const url = String(site.url || '').toLowerCase();
  for (const [frag, theme] of URL_RULES) {
    if (url.includes(frag)) return theme;
  }
  const host = bareHost(site.url);
  if (host) {
    let best = null;
    for (const rule of THEME_RULES) {
      for (const raw of rule.hosts) {
        const cand = raw.toLowerCase().replace(/^www\d*\./, '');
        if (host === cand || host.endsWith('.' + cand)) {
          if (!best || cand.length > best.len) best = { theme: rule.name, len: cand.length };
        }
      }
    }
    if (best) return best.theme;
  }
  const name = String(site.name || '');
  for (const [kw, theme] of NAME_KEYWORDS) {
    if (name.includes(kw)) return theme;
  }
  return FALLBACK_THEME;
}

/* 散放站点：既不在文件夹里，也不是小组件 */
export function looseSites() {
  const { sites, folders } = getState();
  const grouped = new Set(folders.flatMap((f) => f.iconIds || []));
  return sites.filter((s) => !grouped.has(s.id));
}

/* ---------------- 本地规则方案 ---------------- */
export function localPlan(candidates) {
  const map = new Map();
  candidates.forEach((s) => {
    const theme = classify(s);
    if (!map.has(theme)) map.set(theme, []);
    map.get(theme).push(s.id);
  });
  return Array.from(map, ([name, ids]) => ({ name, ids })).sort((a, b) => b.ids.length - a.ids.length);
}

/* ---------------- AI 方案（可选） ---------------- */
function extractJson(text) {
  const raw = String(text || '').trim();
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const body = fenced ? fenced[1] : raw;
  const start = body.search(/[[{]/);
  if (start < 0) throw new Error('AI 返回内容不是 JSON');
  const end = Math.max(body.lastIndexOf(']'), body.lastIndexOf('}'));
  return JSON.parse(body.slice(start, end + 1));
}

export async function aiPlan(candidates) {
  const cfg = loadConfig();
  if (!cfg.aiEnabled) throw new Error('没有开启 AI 判断，请先在设置里打开「智能整理 AI」');
  if (!cfg.aiBaseUrl || !cfg.aiApiKey || !cfg.aiModel) throw new Error('AI 接口地址 / Key / 模型名还没填完整');
  const base = String(cfg.aiBaseUrl).replace(/\/+$/, '');
  const url = /\/chat\/completions$/.test(base) ? base : base + '/chat/completions';
  const items = candidates.slice(0, 400).map((s, i) => `${i + 1}. ${s.name} | ${hostNameOf(s.url)} | ${s.url}`);
  const system = '你是浏览器书签整理助手。把给定的书签按“单一主题”分组，每组只能有一个主题，不要出现“杂项/其他/工具”这类混合主题。'
    + '主题名用中文，4 到 10 个字，例如「AI 视频生成」「素材图库」「政务办事」。返回严格 JSON：{"groups":[{"name":"主题名","ids":[1,2,3]}]}，不要输出任何解释。';
  const user = `共 ${items.length} 条书签，格式为 序号 | 标题 | 域名 | 网址：\n${items.join('\n')}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60000);
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${cfg.aiApiKey}` },
      body: JSON.stringify({
        model: cfg.aiModel,
        temperature: 0,
        messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
      }),
      signal: ctrl.signal,
    });
  } catch (e) {
    throw new Error(`AI 接口请求失败：${e && e.message ? e.message : e}`);
  } finally { clearTimeout(timer); }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`AI 接口返回 ${res.status}：${String(text).slice(0, 120)}`);
  }
  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || '';
  const parsed = extractJson(content);
  const groups = Array.isArray(parsed) ? parsed : parsed.groups;
  if (!Array.isArray(groups)) throw new Error('AI 返回结构不符合预期');

  const out = [];
  const covered = new Set();
  groups.forEach((g) => {
    const ids = (Array.isArray(g.ids) ? g.ids : [])
      .map((n) => candidates[Number(n) - 1])
      .filter(Boolean)
      .map((s) => s.id)
      .filter((id) => !covered.has(id));
    if (!ids.length) return;
    ids.forEach((id) => covered.add(id));
    out.push({ name: String(g.name || '未命名主题').slice(0, 16), ids });
  });
  /* AI 漏掉的站点用内置规则补，避免有站点没被处理 */
  const rest = candidates.filter((s) => !covered.has(s.id));
  if (rest.length) localPlan(rest).forEach((p) => out.push({ name: p.name, ids: p.ids }));
  return out;
}

/* ---------------- 应用方案 ---------------- */
function existingFolderByName(name) {
  return getState().folders.find((f) => f.name === name);
}

export async function applyPlan(plan) {
  const { folders } = getState();
  let created = 0;
  let merged = 0;
  for (const item of plan) {
    if (!item.ids.length) continue;
    const hit = existingFolderByName(item.name);
    if (hit) {
      const set = new Set(hit.iconIds || []);
      const add = item.ids.filter((id) => !set.has(id));
      if (add.length) {
        await updateFolder(hit.id, { iconIds: [...(hit.iconIds || []), ...add] });
        merged += add.length;
      }
    } else {
      await addFolder(item.name, item.ids);
      created += 1;
    }
    for (const id of item.ids) await detachItemFromPages(id);
  }
  renderAll();
  return { created, merged, folders: folders.length };
}

async function runSmart(useAI) {
  const candidates = looseSites();
  if (!candidates.length) {
    toast('没有散放的站点，全部已经在文件夹里了');
    return;
  }
  let plan;
  try {
    plan = useAI ? await aiPlan(candidates) : localPlan(candidates);
  } catch (e) {
    toast(e && e.message ? e.message : '整理方案生成失败', 5200);
    return;
  }
  const total = plan.reduce((n, p) => n + p.ids.length, 0);
  const lines = plan.slice(0, 10).map((p) => `· ${p.name}（${p.ids.length} 个）`).join('\n');
  const more = plan.length > 10 ? `\n… 共 ${plan.length} 个主题` : '';
  const ok = await confirmAction(
    `将把 ${total} 个散放站点分成 ${plan.length} 个主题文件夹：\n${lines}${more}\n\n确认后自动创建文件夹并收纳，已有同名的会合并。`,
    { okText: '开始整理', danger: false },
  );
  if (!ok) return;
  const r = await applyPlan(plan);
  toast(`整理完成：新建 ${r.created} 个文件夹，并入 ${r.merged} 个站点`);
}

export function organizeWithRules() { return runSmart(false); }
export function organizeWithAI() { return runSmart(true); }
