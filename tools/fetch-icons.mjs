/* tools/fetch-icons.mjs — 拉取图标素材（构建期执行一次，产物进 icons/）
 *
 * 三层来源：
 *   icons/lib/{lucide,tabler,phosphor}/*.svg   概念图标（三套风格）
 *   icons/brand/*.svg                          品牌单色（Simple Icons）
 *   icons/lib/index.json                       概念 → 三套库的文件名；品牌 → 域名 → 文件名
 *
 * 只用 unpkg，版本写死，避免构建期结果漂移。
 * 用法：node tools/fetch-icons.mjs [--brand-only|--lib-only] [--check]
 */
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const LIB_DIR = join(ROOT, 'icons', 'lib');
const BRAND_DIR = join(ROOT, 'icons', 'brand');

const LUCIDE_VER = '0.544.0';
const TABLER_VER = '3.35.0';
const PHOSPHOR_VER = '2.1.1';

/* 概念表：key → [lucide, tabler, phosphor]。
 * 选词标准是「这个站点的用途」，不是品牌名——品牌走 icons/brand。 */
const CONCEPTS = {
  search:      ['search', 'search', 'magnifying-glass'],
  mail:        ['mail', 'mail', 'envelope'],
  calendar:    ['calendar', 'calendar', 'calendar'],
  clock:       ['clock', 'clock', 'clock'],
  star:        ['star', 'star', 'star'],
  heart:       ['heart', 'heart', 'heart'],
  folder:      ['folder', 'folder', 'folder'],
  settings:    ['settings', 'settings', 'gear'],
  user:        ['user', 'user', 'user'],
  home:        ['house', 'home', 'house'],
  link:        ['link', 'link', 'link'],
  lock:        ['lock', 'lock', 'lock'],
  shield:      ['shield', 'shield', 'shield'],
  globe:       ['globe', 'world', 'globe'],
  tag:         ['tag', 'tag', 'tag'],
  video:       ['video', 'video', 'video-camera'],
  play:        ['play', 'player-play', 'play'],
  music:       ['music', 'music', 'music-notes'],
  image:       ['image', 'photo', 'image'],
  camera:      ['camera', 'camera', 'camera'],
  film:        ['film', 'movie', 'film-strip'],
  pen:         ['pencil', 'pencil', 'pencil-simple'],
  book:        ['book', 'book', 'book'],
  newspaper:   ['newspaper', 'news', 'newspaper'],
  mic:         ['mic', 'microphone', 'microphone'],
  gamepad:     ['gamepad-2', 'device-gamepad-2', 'game-controller'],
  palette:     ['palette', 'palette', 'palette'],
  type:        ['type', 'typography', 'text-t'],
  layers:      ['layers', 'stack-2', 'stack'],
  briefcase:   ['briefcase', 'briefcase', 'briefcase'],
  file:        ['file-text', 'file-text', 'file-text'],
  table:       ['table', 'table', 'table'],
  presentation:['presentation', 'presentation', 'presentation-chart'],
  check:       ['circle-check', 'checkbox', 'check-square'],
  note:        ['sticky-note', 'note', 'note-pencil'],
  chart:       ['chart-column', 'chart-bar', 'chart-bar'],
  kanban:      ['kanban', 'layout-kanban', 'kanban'],
  cloud:       ['cloud', 'cloud', 'cloud'],
  weather:     ['cloud-sun', 'sun', 'cloud-sun'],
  download:    ['download', 'download', 'download-simple'],
  upload:      ['upload', 'upload', 'upload-simple'],
  code:        ['code', 'code', 'code'],
  terminal:    ['terminal', 'terminal-2', 'terminal-window'],
  database:    ['database', 'database', 'database'],
  server:      ['server', 'server', 'hard-drives'],
  cpu:         ['cpu', 'cpu', 'cpu'],
  git:         ['git-branch', 'git-branch', 'git-branch'],
  package:     ['package', 'package', 'package'],
  bug:         ['bug', 'bug', 'bug'],
  sparkles:    ['sparkles', 'sparkles', 'sparkle'],
  bot:         ['bot', 'robot', 'robot'],
  cart:        ['shopping-cart', 'shopping-cart', 'shopping-cart'],
  wallet:      ['wallet', 'wallet', 'wallet'],
  utensils:    ['utensils', 'tools-kitchen-2', 'fork-knife'],
  plane:       ['plane', 'plane', 'airplane'],
  train:       ['train-front', 'train', 'train'],
  hotel:       ['hotel', 'bed', 'bed'],
  map:         ['map', 'map', 'map-trifold'],
  ticket:      ['ticket', 'ticket', 'ticket'],
  gift:        ['gift', 'gift', 'gift'],
  truck:       ['truck', 'truck', 'truck'],
  coffee:      ['coffee', 'coffee', 'coffee'],
  landmark:    ['landmark', 'building-bank', 'bank'],
  receipt:     ['receipt', 'receipt', 'receipt'],
  award:       ['award', 'certificate', 'certificate'],
  scale:       ['scale', 'scale', 'scales'],
  building:    ['building-2', 'building', 'buildings'],
  seal:        ['badge-check', 'badge', 'seal-check'],
  stamp:       ['stamp', 'rosette', 'stamp'],
  users:       ['users', 'users', 'users'],
  graduation:  ['graduation-cap', 'school', 'graduation-cap'],
  bookopen:    ['book-open', 'book', 'book-open'],
  searchuser:  ['user-search', 'user-search', 'user-focus'],
  message:     ['message-circle', 'message-circle', 'chat-circle'],
  share:       ['share-2', 'share', 'share-network'],
  trophy:      ['trophy', 'trophy', 'trophy'],
  wrench:      ['wrench', 'tool', 'wrench'],
  monitor:     ['monitor', 'device-desktop', 'desktop'],
  filter:      ['filter', 'filter', 'funnel'],
  list:        ['list', 'list', 'list'],
  grid:        ['layout-grid', 'layout-grid', 'squares-four'],
};

/* 分类 → 概念：站点没有品牌图标时，按分类给一个统一概念图标 */
const CATEGORY_CONCEPT = {
  office: 'briefcase', 'ai-global': 'sparkles', 'ai-cn': 'sparkles',
  assets: 'layers', dev: 'code', 'gov-data': 'chart', 'industry-data': 'chart',
  licensing: 'award', tools: 'wrench', 'news-cn': 'newspaper', post: 'upload',
  'gov-biz': 'landmark', 'social-cn': 'message', 'social-global': 'message',
  'creator-backstage': 'monitor', 'video-cn': 'video', 'shopping-cn': 'cart',
  design: 'palette', game: 'gamepad', 'shopping-global': 'cart', video: 'video',
  'news-global': 'newspaper', finance: 'wallet', music: 'music', life: 'home',
  'pro-community': 'users', search: 'search', 'video-global': 'video',
  reading: 'book', edu: 'graduation', 'gov-person': 'landmark', job: 'searchuser',
  compliance: 'shield', sports: 'trophy',
};

const args = new Set(process.argv.slice(2));
const CHECK_ONLY = args.has('--check');
const BRAND_ONLY = args.has('--brand-only');
const LIB_ONLY = args.has('--lib-only');

async function get(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url, { redirect: 'follow' });
      if (!res.ok) return null;
      const text = await res.text();
      if (!/<svg[\s>]/i.test(text)) return null;
      return text;
    } catch (e) {
      if (i === tries - 1) return null;
      await new Promise((r) => setTimeout(r, 400 * (i + 1)));
    }
  }
  return null;
}

/* 统一清洗：去掉 class / width / height / 注释，保证有 xmlns 与 viewBox */
function cleanSvg(raw) {
  let s = raw.replace(/<!--[\s\S]*?-->/g, '');
  s = s.replace(/\sclass="[^"]*"/g, '');
  s = s.replace(/\s(width|height)="[^"]*"/g, '');
  s = s.replace(/\sdata-[\w-]+="[^"]*"/g, '');
  if (!/xmlns=/.test(s)) s = s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
  s = s.replace(/\s+/g, ' ').replace(/>\s+</g, '><').trim();
  return s + '\n';
}

const jobs = [];
function addJob(dir, name, url) {
  jobs.push({ path: join(dir, `${name}.svg`), url });
}

/* ---------- 概念图标 ---------- */
for (const [key, [lu, ta, ph]] of Object.entries(CONCEPTS)) {
  addJob(join(LIB_DIR, 'lucide'), lu, `https://unpkg.com/lucide-static@${LUCIDE_VER}/icons/${lu}.svg`);
  addJob(join(LIB_DIR, 'tabler'), ta, `https://unpkg.com/@tabler/icons@${TABLER_VER}/icons/outline/${ta}.svg`);
  addJob(join(LIB_DIR, 'phosphor'), ph, `https://unpkg.com/@phosphor-icons/core@${PHOSPHOR_VER}/assets/bold/${ph}-bold.svg`);
}

/* ---------- 品牌单色（Simple Icons） ---------- */
function readPresets() {
  const src = readFileSync(join(ROOT, 'js', 'presets.js'), 'utf8');
  const out = [];
  const re = /\{ name: '([^']+)', url: '([^']+)'/g;
  let m;
  while ((m = re.exec(src))) out.push({ name: m[1], url: m[2] });
  return out;
}

const SLUG_FIX = {
  'bilibili.com': 'bilibili', 'douyin.com': 'tiktok', 'xiaohongshu.com': 'xiaohongshu',
  'jianying.com': 'jianying', 'qq.com': 'tencentqq', 'weixin.qq.com': 'wechat',
  'weibo.com': 'sinaweibo', 'zhihu.com': 'zhihu', 'baidu.com': 'baidu',
  'aliyun.com': 'alibabacloud', 'taobao.com': 'taobao', 'tmall.com': 'tmall',
  'jd.com': 'jd', 'pinduoduo.com': 'pinduoduo', 'meituan.com': 'meituan',
  'douban.com': 'douban', 'kuaishou.com': 'kuaishou', 'netease.com': 'neteasecloudmusic',
  '163.com': 'neteasecloudmusic', 'xiaomi.com': 'xiaomi', 'huawei.com': 'huawei',
  'apple.com': 'apple', 'google.com': 'google', 'youtube.com': 'youtube',
  'github.com': 'github', 'gitlab.com': 'gitlab', 'gitee.com': 'gitee',
  'stackoverflow.com': 'stackoverflow', 'npmjs.com': 'npm', 'vercel.com': 'vercel',
  'figma.com': 'figma', 'openai.com': 'openai', 'notion.so': 'notion',
  'slack.com': 'slack', 'discord.com': 'discord', 'spotify.com': 'spotify',
  'netflix.com': 'netflix', 'twitch.tv': 'twitch', 'reddit.com': 'reddit',
  'medium.com': 'medium', 'pinterest.com': 'pinterest', 'linkedin.com': 'linkedin',
  'facebook.com': 'facebook', 'instagram.com': 'instagram', 'x.com': 'x',
  'twitter.com': 'x', 'amazon.com': 'amazon', 'csdn.net': 'csdn',
  'juejin.cn': 'juejin', 'steam': 'steam', 'dropbox.com': 'dropbox',
  'bytedance.com': 'bytedance', 'pypi.org': 'pypi', 'python.org': 'python',
  'docker.com': 'docker', 'trello.com': 'trello', 'redis.io': 'redis',
  'postgresql.org': 'postgresql', 'wikipedia.org': 'wikipedia', 'firefox.com': 'firefoxbrowser',
  'alipay.com': 'alipay', 'gmail.com': 'gmail', 'huggingface.co': 'huggingface',
};

/* 子域单独成品牌：mail.google.com 应该是 Gmail，不是 Google */
const HOST_FIX = {
  'mail.google.com': 'gmail', 'docs.google.com': 'googledocs', 'drive.google.com': 'googledrive',
  'calendar.google.com': 'googlecalendar', 'maps.google.com': 'googlemaps',
  'translate.google.com': 'googletranslate', 'meet.google.com': 'googlemeet',
  'play.google.com': 'googleplay', 'photos.google.com': 'googlephotos',
  'outlook.live.com': 'microsoftoutlook', 'ditu.amap.com': 'amap', 'map.baidu.com': 'baidumap',
  'search.brave.com': 'brave', 'fanyi.youdao.com': 'youdao', 'work.weixin.qq.com': 'wechat',
  'feishu.cn': 'lark', 'dingtalk.com': 'dingtalk', 'dida365.com': 'ticktick',
  'yuque.com': 'yuque', 'wps.cn': 'wps', 'kdocs.cn': 'wps',
};

function domainOf(url) {
  try {
    const u = new URL(url);
    return u.hostname.replace(/^www\./, '');
  } catch (e) {
    return '';
  }
}

function slugCandidates(host) {
  const out = new Set();
  if (HOST_FIX[host]) out.add(HOST_FIX[host]);
  if (SLUG_FIX[host]) out.add(SLUG_FIX[host]);
  const bare = host.replace(/\.(com|cn|net|org|io|co|tv|ai|me|so|dev|app|cc|xyz|info|gov|edu)(\.[a-z]{2})?$/, '');
  out.add(bare.replace(/\./g, ''));
  out.add(bare.split('.')[0]);
  out.add(bare.replace(/^www\./, ''));
  return [...out].filter(Boolean);
}

async function buildBrands() {
  const sites = readPresets();
  const hosts = [...new Set(sites.map((s) => domainOf(s.url)).filter(Boolean))];
  const map = {};
  const found = new Map(); /* slug → 有无 */

  const probe = async (slug) => {
    if (found.has(slug)) return found.get(slug);
    const text = await get(`https://cdn.simpleicons.org/${slug}`);
    const ok = !!text;
    found.set(slug, text ? cleanSvg(text) : null);
    return found.get(slug);
  };

  const queue = hosts.slice();
  const workers = Array.from({ length: 8 }, async () => {
    while (queue.length) {
      const host = queue.shift();
      for (const slug of slugCandidates(host)) {
        const svg = await probe(slug);
        if (svg) { map[host] = slug; break; }
      }
    }
  });
  await Promise.all(workers);

  if (!CHECK_ONLY) {
    mkdirSync(BRAND_DIR, { recursive: true });
    for (const [slug, svg] of found) {
      if (svg) writeFileSync(join(BRAND_DIR, `${slug}.svg`), svg);
    }
  }
  return { map, total: hosts.length, hit: Object.keys(map).length };
}

/* ---------- 主流程 ---------- */
const missing = [];

if (!BRAND_ONLY) {
  const queue = jobs.slice();
  let done = 0;
  const workers = Array.from({ length: 10 }, async () => {
    while (queue.length) {
      const job = queue.shift();
      const rel = job.path.slice(ROOT.length + 1).replace(/\\/g, '/');
      if (CHECK_ONLY) {
        if (!existsSync(job.path)) missing.push(rel);
        continue;
      }
      if (existsSync(job.path)) { done++; continue; }
      const svg = await get(job.url);
      if (!svg) { missing.push(rel); continue; }
      mkdirSync(dirname(job.path), { recursive: true });
      writeFileSync(job.path, cleanSvg(svg));
      done++;
      if (done % 30 === 0) process.stdout.write(`  ${done}/${jobs.length}\n`);
    }
  });
  await Promise.all(workers);

  const index = { concepts: {}, categoryConcept: CATEGORY_CONCEPT, sets: ['lucide', 'tabler', 'phosphor'] };
  for (const [key, [lu, ta, ph]] of Object.entries(CONCEPTS)) {
    index.concepts[key] = {
      lucide: existsSync(join(LIB_DIR, 'lucide', `${lu}.svg`)) ? `${lu}.svg` : null,
      tabler: existsSync(join(LIB_DIR, 'tabler', `${ta}.svg`)) ? `${ta}.svg` : null,
      phosphor: existsSync(join(LIB_DIR, 'phosphor', `${ph}.svg`)) ? `${ph}.svg` : null,
    };
  }
  if (!CHECK_ONLY) {
    mkdirSync(LIB_DIR, { recursive: true });
    writeFileSync(join(LIB_DIR, 'index.json'), JSON.stringify(index, null, 1) + '\n');
  }
}

let brand = { map: {}, total: 0, hit: 0 };
if (!LIB_ONLY) brand = await buildBrands();

if (!CHECK_ONLY && !LIB_ONLY) {
  const bIndex = { domains: brand.map, sets: ['brand'] };
  writeFileSync(join(BRAND_DIR, 'index.json'), JSON.stringify(bIndex, null, 1) + '\n');
}

console.log(`概念图标：${jobs.length} 个任务，缺失 ${missing.length}`);
if (missing.length) console.log('缺失：\n  ' + missing.join('\n  '));
if (!LIB_ONLY) {
  console.log(`品牌域名：${brand.total} 个，命中 ${brand.hit}（${Math.round(brand.hit / Math.max(1, brand.total) * 100)}%）`);
}
