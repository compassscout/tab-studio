/* tools/audit-icons.mjs — 图标系统审计（构建前跑一次）
 *
 * 检查项：
 *   1. 索引引用的 SVG 是否都存在、是否为空文件
 *   2. 是否有「概念在某套库里缺图」（index 里为 null）
 *   3. CSS 里用到的 --tint-* 是否都有定义
 *   4. JS 里是否还残留已废弃的 iconStyle 'auto'
 *   5. 图标资源总体积
 *   6. SVG 内容是否含外部引用（营销/追踪/远程字体）
 */
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const fail = [];
const warn = [];
const ok = [];

const lib = JSON.parse(readFileSync(join(ROOT, 'icons/lib/index.json'), 'utf8'));
const brand = JSON.parse(readFileSync(join(ROOT, 'icons/brand/index.json'), 'utf8'));

/* 1 + 2：概念图标 */
let conceptFiles = 0;
const missing = [];
for (const [name, sets] of Object.entries(lib.concepts)) {
  for (const set of ['lucide', 'tabler', 'phosphor']) {
    const file = sets[set];
    if (!file) { missing.push(`${name}/${set}`); continue; }
    const p = join(ROOT, 'icons/lib', set, file);
    if (!existsSync(p)) { fail.push(`概念图标缺失：${name}/${set} → ${file}`); continue; }
    if (statSync(p).size < 40) { fail.push(`概念图标异常小：${set}/${file}`); continue; }
    conceptFiles += 1;
  }
}
if (missing.length) fail.push(`索引里为 null 的概念：${missing.join(', ')}`);
ok.push(`概念图标 ${Object.keys(lib.concepts).length} 个 × 3 套 = ${conceptFiles} 个文件`);

/* 品牌图标 */
let brandFiles = 0;
for (const [domain, slug] of Object.entries(brand.domains)) {
  const p = join(ROOT, 'icons/brand', `${slug}.svg`);
  if (!existsSync(p)) { fail.push(`品牌图标缺失：${domain} → ${slug}.svg`); continue; }
  brandFiles += 1;
}
const brandOnDisk = readdirSync(join(ROOT, 'icons/brand')).filter((f) => f.endsWith('.svg')).length;
ok.push(`品牌域名 ${Object.keys(brand.domains).length} 条，文件 ${brandOnDisk} 个（复用 ${brandFiles - brandOnDisk >= 0 ? '' : ''}）`);
if (brandOnDisk > brandFiles) warn.push(`有 ${brandOnDisk - brandFiles} 个品牌 SVG 没有被索引引用（可清理）`);

/* 3：CSS 变量 */
const cssFiles = readdirSync(join(ROOT, 'css')).filter((f) => f.endsWith('.css'));
const cssAll = cssFiles.map((f) => readFileSync(join(ROOT, 'css', f), 'utf8')).join('\n');
const themeSrc = readFileSync(join(ROOT, 'js/theme.js'), 'utf8');
const slots = [...themeSrc.matchAll(/^\s{2}(\w+): '#[0-9a-f]{6}',$/gim)].map((m) => m[1]);
const usedTints = new Set([...cssAll.matchAll(/--tint-([a-z]+)/g)].map((m) => m[1]).filter((s) => s !== 'fallback'));
for (const slot of usedTints) {
  if (!slots.includes(slot)) fail.push(`CSS 用了 --tint-${slot}，但 theme.js 的调色板里没有`);
}
ok.push(`CSS 引用 ${usedTints.size} 个分类色槽，调色板定义 ${slots.length} 个`);

/* 4：残留 auto */
const jsFiles = readdirSync(join(ROOT, 'js')).filter((f) => f.endsWith('.js'));
for (const f of jsFiles) {
  const src = readFileSync(join(ROOT, 'js', f), 'utf8');
  if (/iconStyle\s*[:=]\s*'auto'/.test(src)) fail.push(`js/${f} 仍把 iconStyle 设成 'auto'（已改为 '' 跟随主题）`);
  if (/iconTile|FOLDER_SIZE_META\s*\(/.test(src)) warn.push(`js/${f} 出现可疑引用`);
}
ok.push(`JS ${jsFiles.length} 个文件，无 iconStyle='auto' 残留`);

/* 5：体积 */
function dirSize(dir) {
  let total = 0;
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    const st = statSync(p);
    if (st.isDirectory()) total += dirSize(p);
    else total += st.size;
  }
  return total;
}
const libSize = dirSize(join(ROOT, 'icons/lib'));
const brandSize = dirSize(join(ROOT, 'icons/brand'));
ok.push(`图标体积：概念 ${(libSize / 1024).toFixed(0)}KB + 品牌 ${(brandSize / 1024).toFixed(0)}KB = ${((libSize + brandSize) / 1024).toFixed(0)}KB`);
if (libSize + brandSize > 3 * 1024 * 1024) fail.push('图标体积超过 3MB，扩展包会明显变大');

/* 6：外部引用 */
const badSvg = [];
function scanSvg(dir) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) { scanSvg(p); continue; }
    if (!f.endsWith('.svg')) continue;
    const s = readFileSync(p, 'utf8');
    if (/https?:\/\//.test(s.replace(/xmlns="[^"]*"/g, ''))) badSvg.push(p.slice(ROOT.length + 1));
  }
}
scanSvg(join(ROOT, 'icons/lib'));
scanSvg(join(ROOT, 'icons/brand'));
if (badSvg.length) fail.push(`SVG 含外部引用（隐私风险）：${badSvg.slice(0, 5).join(', ')}`);
else ok.push('所有图标 SVG 均为自包含，无外部引用');

console.log('--- 图标系统审计 ---');
ok.forEach((l) => console.log('  ok   ' + l));
warn.forEach((l) => console.log('  warn ' + l));
fail.forEach((l) => console.log('  FAIL ' + l));
console.log(fail.length ? `\n${fail.length} 项未通过` : '\n全部通过');
process.exit(fail.length ? 1 : 0);
