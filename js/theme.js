/* theme.js — 图标主题：底板策略 + 墨色规则 + 分类调色板
 *
 * 设计要点（为什么主题只是一个「变量表」）：
 *   图标的底色与墨色如果写死在每个节点上，切主题就得重建 426 个 DOM。
 *   这里把「能跟着主题变的颜色」全部收敛成 :root 上的 CSS 变量，
 *   切主题只重写变量 → 一次样式计算就完成，没有重排、没有网络请求。
 *
 *   跟随主题的：分类底板色（--tint-*）、统一底板色（--plate-flat）、两种墨色（--ink-on-*）
 *   不跟随的：品牌色底板（每站自己的 site.color，本身就是品牌标识，不该被主题改）
 */

/* ---------- 对比度 ---------- */

function hexToRgb(hex) {
  let h = String(hex || '').trim();
  if (h.startsWith('#')) h = h.slice(1);
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHex([r, g, b]) {
  const h = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + h(r) + h(g) + h(b);
}

/** WCAG 相对亮度（必须线性化，不能直接加权 sRGB，否则中间调会判错） */
export function relativeLuminance(color) {
  const rgb = typeof color === 'string' ? hexToRgb(color) : color;
  if (!rgb) return 1;
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** 对比度比（1 ~ 21） */
export function contrastRatio(a, b) {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const hi = Math.max(la, lb);
  const lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * 挑一个在给定底色上看得清的墨色。
 * 优先用主题给的两种墨（保持整体色感），不够 3:1 再退到纯黑/纯白。
 * 3:1 是 WCAG 对「非文本图形」的要求，比正文的 4.5:1 宽松，正适合图标。
 */
export function pickInk(bg, onLight = '#22262e', onDark = '#ffffff', min = 3) {
  const candidates = [onLight, onDark, '#000000', '#ffffff'];
  let best = candidates[0];
  let bestRatio = 0;
  for (const c of candidates) {
    const r = contrastRatio(bg, c);
    if (r >= min) return c;
    if (r > bestRatio) { bestRatio = r; best = c; }
  }
  return best;
}

/** 把色值朝黑/白推到满足对比度为止（用于自动修正调色板） */
export function ensureContrast(bg, ink = '#ffffff', min = 3) {
  if (contrastRatio(bg, ink) >= min) return bg;
  const target = relativeLuminance(ink) > 0.5 ? [255, 255, 255] : [0, 0, 0];
  const start = hexToRgb(bg);
  if (!start) return bg;
  let out = bg;
  for (let t = 0.08; t <= 1; t += 0.08) {
    const mixed = start.map((v, i) => v + (target[i] - v) * t);
    out = rgbToHex(mixed);
    if (contrastRatio(out, ink) >= min) return out;
  }
  return out;
}

/* ---------- 调色板 ---------- */

/* 12 个色槽：按「行业气质」分，不按彩虹顺序排，避免相邻分类撞色 */
export const TINT_BASE = {
  blue: '#3b6fe0',
  indigo: '#4c5fd5',
  purple: '#7c5cd6',
  pink: '#b84e88',
  red: '#c94f4b',
  orange: '#c96a34',
  amber: '#9d7420',
  green: '#37875f',
  teal: '#2b8080',
  cyan: '#2a7f96',
  lime: '#63882f',
  slate: '#5b6579',
};

/* 35 个分类 → 12 个色槽 */
export const CAT_SLOT = {
  office: 'blue', 'ai-global': 'purple', 'ai-cn': 'purple', assets: 'pink',
  dev: 'indigo', 'gov-data': 'slate', 'industry-data': 'slate', licensing: 'amber',
  tools: 'teal', 'news-cn': 'red', post: 'orange', 'gov-biz': 'indigo',
  'social-cn': 'pink', 'social-global': 'pink', 'creator-backstage': 'teal',
  'video-cn': 'red', 'shopping-cn': 'orange', design: 'purple', game: 'green',
  'shopping-global': 'orange', video: 'red', 'news-global': 'red', finance: 'green',
  music: 'pink', life: 'lime', 'pro-community': 'slate', search: 'blue',
  'video-global': 'red', reading: 'amber', edu: 'cyan', 'gov-person': 'indigo',
  job: 'teal', compliance: 'slate', sports: 'green',
};

/* ---------- 主题 ---------- */

/**
 * plate：底板策略
 *   brand  用站点自己的品牌色（现状，辨识度最高）
 *   tint   用分类色（整页统一但不单调）
 *   flat   全部同一色（最克制）
 *   none   无底板，图形直接浮在壁纸上（「透明 PNG」效果）
 * ink：auto 按底板算对比度；或给具体色值
 */
export const THEMES = {
  native: {
    label: '原生',
    desc: '品牌色圆底，黑白自动',
    plate: 'brand',
    ink: 'auto',
    style: 'auto',
    onLight: '#1f232b',
    onDark: '#ffffff',
    set: 'lucide',
  },
  ink: {
    label: '墨线',
    desc: '无底板，图形浮在壁纸上',
    plate: 'none',
    ink: 'auto',
    style: 'mono',
    /* 无底板时底色就是壁纸，靠阴影托一层，所以墨色要更实 */
    onLight: '#1b1f27',
    onDark: '#ffffff',
    set: 'lucide',
  },
  tile: {
    label: '色块',
    desc: '分类色块 + 白墨，像手机桌面',
    plate: 'tint',
    ink: '#ffffff',
    style: 'mono',
    onLight: '#ffffff',
    onDark: '#ffffff',
    set: 'tabler',
  },
};

export const THEME_IDS = Object.keys(THEMES);

export function themeOf(cfg = {}) {
  const base = THEMES[cfg.iconTheme] || THEMES.native;
  return {
    ...base,
    plate: cfg.iconPlate || base.plate,
    ink: cfg.iconInk || base.ink,
    set: cfg.iconSet || base.set,
    plateColor: cfg.iconPlateColor || '#3f4654',
    tint: cfg.iconTint !== false,
    style: cfg.iconStyle || base.style || 'auto',
  };
}

/* ---------- 落到 CSS 变量 ---------- */

/** 由 config.applyConfig 调用；只写变量，不碰 DOM 结构 */
export function applyThemeVars(cfg = {}) {
  const root = document.documentElement.style;
  if (!root) return;
  const t = themeOf(cfg);
  const set = (k, v) => root.setProperty(k, v);

  set('--ink-on-light', t.onLight);
  set('--ink-on-dark', t.onDark);
  set('--icon-ink-fixed', t.ink === 'auto' ? '' : t.ink);
  set('--plate-flat', ensureContrast(t.plateColor, '#ffffff'));

  /* 调色板：先按白墨修正对比度，再写变量，避免「浅色块 + 白字」看不清 */
  for (const [slot, hex] of Object.entries(TINT_BASE)) {
    set(`--tint-${slot}`, ensureContrast(hex, '#ffffff'));
  }
  /* 关掉分类配色时，所有分类共用 slate，整页只剩一种底板色 */
  set('--tint-fallback', t.tint ? '' : ensureContrast(TINT_BASE.slate, '#ffffff'));

  if (document.body) {
    document.body.dataset.iconTheme = cfg.iconTheme || 'native';
    document.body.dataset.plate = t.plate;
  }
}

export function tintColor(slot) {
  return ensureContrast(TINT_BASE[slot] || TINT_BASE.slate, '#ffffff');
}

export function slotOfCategory(cat) {
  return CAT_SLOT[cat] || 'slate';
}
