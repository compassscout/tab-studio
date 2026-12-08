/* iconlib.js — 图标解析：品牌单色 / 概念图形 / 首字兜底
 *
 * 五级来源（优先级从高到低）：
 *   1. 用户上传       site.iconType === 'upload'   → 原图，永远彩色
 *   2. 真实 favicon   现有链路（本地库 / 缓存 / 在线 / Chrome）
 *   3. 品牌单色       icons/brand/*.svg（Simple Icons，CC0）
 *   4. 概念图形       icons/lib/{lucide|tabler|phosphor}/*.svg
 *   5. 首字          哈希取色 + 站点首字
 *
 * 3、4 都是单色 SVG，渲染时走 CSS mask 着色（见 favicon.js）：
 * 一套文件能变出任意颜色，不需要「黑白两套」。
 */
import { hostNameOf } from './utils.js';
import { PRESET_SITES } from './presets.js';

export const ICON_SETS = {
  lucide: { label: '细线', desc: '2px 线性，最克制' },
  tabler: { label: '实线', desc: '线性偏密，覆盖最广' },
  phosphor: { label: '粗线', desc: '字重更实，远看更清楚' },
};

export const ICON_STYLES = {
  '': { label: '跟随主题', desc: '由当前主题决定用哪一层' },
  brand: { label: '彩色', desc: '真实图标 + 中性白底' },
  mono: { label: '单色', desc: '品牌单色，统一墨色' },
  concept: { label: '符号', desc: '按用途给一个图形' },
  letter: { label: '首字', desc: '只用首字母，最安静' },
};

export const PLATES = {
  brand: { label: '品牌色', desc: '用站点自己的主色' },
  tint: { label: '分类色', desc: '同一类用同一种颜色' },
  flat: { label: '统一色', desc: '全部同一个颜色' },
  none: { label: '无底板', desc: '图形直接浮在壁纸上' },
};

/* ---------- 索引 ---------- */

let libIndex = { concepts: {}, categoryConcept: {}, sets: ['lucide'] };
let brandIndex = { domains: {} };
let ready = false;

function assetUrl(path) {
  try {
    if (typeof chrome !== 'undefined' && chrome.runtime?.getURL) return chrome.runtime.getURL(path);
  } catch (e) { /* 非扩展环境 */ }
  return path;
}

export async function loadIconIndex() {
  if (ready) return { libIndex, brandIndex };
  const grab = (p) => fetch(assetUrl(p)).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
  const [lib, brand] = await Promise.all([grab('icons/lib/index.json'), grab('icons/brand/index.json')]);
  libIndex = Object.assign({ concepts: {}, categoryConcept: {}, sets: ['lucide'] }, lib);
  brandIndex = Object.assign({ domains: {} }, brand);
  ready = true;
  return { libIndex, brandIndex };
}

export function iconIndexReady() {
  return ready;
}

/* ---------- 域名 → 品牌 slug ---------- */

const SECOND_LEVEL = ['co.uk', 'com.cn', 'org.cn', 'net.cn', 'gov.cn', 'com.au', 'co.jp', 'com.hk', 'com.tw'];

function hostCandidates(host) {
  const out = [];
  const parts = host.split('.');
  for (let i = 0; i < parts.length - 1; i += 1) {
    const cand = parts.slice(i).join('.');
    if (SECOND_LEVEL.includes(cand)) break;
    out.push(cand);
  }
  return out;
}

export function brandSlugOf(url) {
  const host = hostNameOf(url).split(':')[0].replace(/^www\./, '');
  if (!host) return null;
  for (const cand of hostCandidates(host)) {
    const slug = brandIndex.domains[cand];
    if (slug) return slug;
  }
  return null;
}

/* ---------- 分类 ---------- */

/* presets 的域名 → 分类，用于给老站点补 cat（只建一次） */
let hostCatMap = null;
function presetHostCats() {
  if (hostCatMap) return hostCatMap;
  hostCatMap = new Map();
  for (const p of PRESET_SITES) {
    if (!p.cat) continue;
    const host = hostNameOf(p.url).split(':')[0].replace(/^www\./, '');
    if (host && !hostCatMap.has(host)) hostCatMap.set(host, p.cat);
  }
  return hostCatMap;
}

export function categoryOf(site) {
  if (!site) return '';
  if (site.cat && libIndex.categoryConcept[site.cat]) return site.cat;
  const host = hostNameOf(site.url).split(':')[0].replace(/^www\./, '');
  if (!host) return '';
  const map = presetHostCats();
  for (const cand of hostCandidates(host)) {
    const cat = map.get(cand);
    if (cat) return cat;
  }
  return '';
}

/* ---------- 关键词 → 概念（用户自建站点用） ---------- */

const KEYWORDS = [
  ['search', /搜索|搜尋|search|bing|google 搜/i],
  ['mail', /邮箱|郵箱|邮件|mail|gmail|outlook/i],
  ['calendar', /日历|日曆|calendar/i],
  ['video', /视频|視頻|影视|video|b站|bilibili|youtube|netflix/i],
  ['music', /音乐|音樂|music|spotify|网易云/i],
  ['cart', /购物|購物|商城|淘宝|京东|亚马逊|shop|amazon|taobao/i],
  ['gamepad', /游戏|遊戲|game|steam/i],
  ['map', /地图|地圖|map/i],
  ['cloud', /云盘|雲盤|网盘|drive|dropbox/i],
  ['file', /文档|文檔|doc|notion/i],
  ['code', /代码|代碼|code|github|gitlab|gitee/i],
  ['database', /数据库|數據庫|database/i],
  ['palette', /设计|設計|design|figma|canva/i],
  ['image', /图片|圖片|图片素材|image|photo|png/i],
  ['camera', /相机|相機|camera/i],
  ['film', /剪辑|剪輯|素材|film|视频编辑/i],
  ['newspaper', /新闻|新聞|news|资讯/i],
  ['book', /读书|閱讀|阅读|book/i],
  ['graduation', /课程|課程|学习|學習|教育|edu/i],
  ['searchuser', /招聘|求职|職位|job|hire/i],
  ['landmark', /政务|政務|政府|gov|办事/i],
  ['receipt', /发票|發票|票据|receipt/i],
  ['seal', /专利|專利|商标|商標|认证/i],
  ['scale', /法律|法规|法規|裁判|law/i],
  ['message', /聊天|社交|微博|twitter|discord|微信/i],
  ['chart', /数据|數據|分析|统计|chart|analytics/i],
  ['check', /待办|待辦|todo|任务/i],
  ['note', /笔记|筆記|note/i],
  ['sparkles', /大模型|gpt|claude|智能体|aigc/i],
  ['bot', /机器人|助手|assistant|agent/i],
  ['globe', /翻译|翻譯|translate/i],
  ['train', /12306|铁路|高铁|火車|火车|metro|地铁/i],
  ['plane', /航班|机票|機票|航空|flight|机场/i],
  ['hotel', /酒店|民宿|住宿|hotel|booking|airbnb/i],
  ['utensils', /外卖|外賣|餐饮|美食|菜谱|食谱|下厨房|ele\.me|美团外卖|deliveroo/i],
  ['weather', /天气|天氣|weather|气象/i],
  ['ticket', /票务|演出|话剧|电影票|大麦|猫眼|淘票票|ticket/i],
  ['film', /电影|影评|豆瓣电影|imdb|票房|影视工业/i],
  ['wallet', /支付|钱包|錢包|银行|bank|pay|汇率|汇率|finance|证券|股票|基金|行情/i],
  ['receipt', /社保|公积金|医保|税务|个税|发票|查验/i],
  ['seal', /征信|学历|学信|备案|icp|商标|专利|版权|著作权/i],
  ['scale', /法院|裁判|法律法规|案例|司法|law/i],
  ['building', /招标|采购|企业信用|工商|企查|天眼查|企查查/i],
  ['graduation', /大学|高校|校园|慕课|课堂|题库|考研|四六级/i],
  ['truck', /物流|快递|快遞|顺丰|配送|shipping/i],
  ['gift', /礼品|礼物|抽奖|福利/i],
  ['coffee', /咖啡|茶|coffee/i],
  ['monitor', /后台|後台|控制台|创作者中心|admin|dashboard|console/i],
  ['list', /榜单|排行|热门|排行榜|rank/i],
  ['filter', /筛选|过滤|filter/i],
  ['grid', /导航|网址大全|目录|聚合/i],
];

/**
 * 只有「名字/网址里能读出具体用途」时才给概念图标，否则返回 null 交给首字。
 *
 * 这里刻意不做「按分类兜底」：分类只能说明「大概属于哪一块」，
 * 拿它兜底会让同一批站点全变成同一个图形（AI 分类下的 Kimi / 通义 / 秘塔 / 即梦
 * 会全是一颗星，六个里四个一样），比首字还难认。首字至少每个都不同。
 */
export function conceptOf(site) {
  if (!site) return null;
  if (brandSlugOf(site.url)) return null;      /* 有品牌图标就不降级到概念 */
  const hay = `${site.name || ''} ${site.url || ''}`;
  for (const [concept, re] of KEYWORDS) {
    if (re.test(hay)) return concept;
  }
  return null;
}

/* ---------- 解析成一条渲染指令 ---------- */

/**
 * 返回 { kind, src, slug, concept, plate, plateColor, tintSlot, ink }
 *   kind = 'img'（彩色图片）| 'mask'（单色模板）| 'letter'
 * plate 只给建议值，最终由 favicon.js 按主题决定并落成 class / inline。
 */
export function planIcon(site, theme) {
  if (!site) return { kind: 'letter' };
  if (site.iconType === 'upload' && site.iconValue) {
    return { kind: 'img', src: site.iconValue, userUploaded: true };
  }
  if (site.iconType === 'color') return { kind: 'letter' };

  const style = site.iconStyle || theme.style || 'auto';
  const slug = brandSlugOf(site.url);
  const concept = conceptOf(site);
  const set = theme.set || 'lucide';
  const file = concept ? libIndex.concepts[concept]?.[set] : null;

  if (style === 'letter') return { kind: 'letter' };
  if (style === 'concept') {
    return file ? { kind: 'mask', src: assetUrl(`icons/lib/${set}/${file}`), concept } : { kind: 'letter' };
  }
  if (style === 'mono') {
    if (slug) return { kind: 'mask', src: assetUrl(`icons/brand/${slug}.svg`), slug };
    if (file) return { kind: 'mask', src: assetUrl(`icons/lib/${set}/${file}`), concept };
    return { kind: 'letter' };
  }
  /* brand / auto：先走真实 favicon，失败再由 fallback 决定 */
  return { kind: 'img', slug, concept, conceptFile: file };
}

/** 真实图标拿不到时的兜底：品牌单色 → 概念 → 首字 */
export function fallbackIcon(site, theme) {
  const set = theme.set || 'lucide';
  const slug = brandSlugOf(site.url);
  if (slug) return { kind: 'mask', src: assetUrl(`icons/brand/${slug}.svg`), slug };
  const concept = conceptOf(site);
  const file = concept ? libIndex.concepts[concept]?.[set] : null;
  if (file) return { kind: 'mask', src: assetUrl(`icons/lib/${set}/${file}`), concept };
  return { kind: 'letter' };
}

export function conceptSrc(concept, set = 'lucide') {
  const file = libIndex.concepts[concept]?.[set];
  return file ? assetUrl(`icons/lib/${set}/${file}`) : '';
}

export function conceptKeys() {
  return Object.keys(libIndex.concepts);
}

export function brandSrc(slug) {
  return slug ? assetUrl(`icons/brand/${slug}.svg`) : '';
}
