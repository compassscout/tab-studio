/* blueprint.js — 内置工作台的「三页默认桌面」
 *
 * 目的：新装 / 第一次切到某个工作台时，不要只给一页孤零零的图标，
 * 而是按这个工作台真正要干的活，直接铺好三页——常用、专业、资讯各自成页。
 *
 * 写法：页面里只写站点名（必须与 presets.js 里的 name 完全一致），
 * 颜色 / 描述 / 图标由预设库带过来，避免同一份信息维护两遍。
 * 文件夹写成 { folder: '名字', sites: [...] }，在网格里占 1 格。
 *
 * 约束：每页 15~16 个条目（文件夹算一个条目），默认 3×6=18 格，
 * 再扣掉「系统工具」文件夹与右下角的「＋添加」，一页不会顶满，视觉上留得出气口。
 */

import { PRESET_SITES } from './presets.js';

export const BLUEPRINT_VERSION = 1;

export const BLUEPRINTS = {
  /* ---------------- 通用：一个普通人的桌面 ---------------- */
  default: [
    {
      name: '常用',
      items: [
        {
          folder: 'AI 助手',
          sites: ['豆包', 'DeepSeek', 'Kimi', '通义千问', '秘塔 AI 搜索', 'ChatGPT', 'Claude', '即梦 AI'],
        },
        '百度', '哔哩哔哩', '知乎', '小红书', '抖音', '微博',
        '淘宝', '京东', '高德地图', '豆瓣', '微信读书', '12306', '中国天气', '美团',
      ],
    },
    {
      name: '工作与效率',
      items: [
        {
          folder: '办公协作',
          sites: ['飞书', '钉钉', '企业微信', '腾讯文档', '石墨文档', '语雀', 'Notion', 'WPS'],
        },
        {
          folder: '邮箱与日程',
          sites: ['Gmail', 'Outlook', 'Google 日历', '滴答清单', 'Google 文档'],
        },
        '腾讯会议', 'Trello', 'Miro', 'Obsidian', 'Slack', 'Discord', 'DeepL',
        'Smallpdf', 'iLovePDF', 'TinyPNG', '草料二维码', 'remove.bg', '百度翻译',
      ],
    },
    {
      name: '资讯与生活',
      items: [
        '澎湃新闻', '36氪', '虎嗅', 'IT之家', '少数派', '新华网', '财新网', '第一财经',
        '大众点评', '携程旅行', '饿了么', '下厨房', '丁香医生', '网易云音乐', '喜马拉雅',
      ],
    },
  ],

  /* ---------------- 创作者：剪辑 / 画板 / 素材 / 交付 ---------------- */
  creator: [
    {
      name: '创作台',
      items: [
        {
          folder: 'AI 生成',
          sites: ['即梦 AI', '可灵 AI', '海螺 AI', '豆包', '腾讯智影', 'Midjourney', 'Runway', 'Pika', 'Luma', 'Suno'],
        },
        '剪映', 'CapCut', '必剪',
        '抖音创作者中心', 'B站创作中心', '小红书创作服务', '视频号助手', 'YouTube Studio',
        '百家号', '头条号', '巨量算数', '新榜', '蝉妈妈', '飞瓜数据',
      ],
    },
    {
      name: '素材与设计',
      items: [
        {
          folder: '图片素材',
          sites: ['Unsplash', 'Pexels', 'Pixabay', '花瓣网', '站酷', '千图网', '包图网', '觅元素', 'Iconfont', 'Google Fonts'],
        },
        {
          folder: '版权与音乐',
          sites: ['视觉中国', '图虫', 'Artgrid', 'Storyblocks', 'Envato Elements', 'Pond5', 'Artlist', 'Epidemic Sound', '方正字库', '汉仪字库'],
        },
        'Figma', 'Canva', '稿定设计', '创客贴', '即时设计', 'Dribbble', 'Behance',
        'Coolors', '中国色', 'Adobe Express', 'Clipchamp', 'Descript', 'DaVinci Resolve',
      ],
    },
    {
      name: '后期与合规',
      items: [
        {
          folder: '后期工具',
          sites: ['HandBrake', 'Shutter Encoder', 'FFmpeg', 'MediaInfo', 'MKVToolNix', 'Aegisub', '字幕库', 'OpenSubtitles', 'Frame.io', 'Filestage'],
        },
        '影视工业网', '新片场', 'V 电影', 'Blackmagic Design', 'ARRI', 'RED', 'DJI',
        'B&H', 'CineD', 'No Film School', 'PetaPixel',
        '中国版权保护中心', '广电总局', '网络视听备案系统',
      ],
    },
  ],

  /* ---------------- 开发者：写代码 / 查文档 / 学新东西 ---------------- */
  developer: [
    {
      name: '日常开发',
      items: [
        'GitHub', 'GitLab', 'Gitee', 'Stack Overflow', 'MDN', '掘金', 'CSDN', 'V2EX',
        'SegmentFault', 'npm', 'PyPI', 'Docker Hub', 'Vercel', 'CodePen', 'Postman',
      ],
    },
    {
      name: '文档与效率',
      items: [
        {
          folder: 'AI 编码助手',
          sites: ['ChatGPT', 'Claude', 'Gemini', 'Copilot', 'Perplexity', 'Hugging Face', 'Ollama', 'NotebookLM'],
        },
        'Notion', 'Obsidian', 'Trello', 'Miro', 'Slack', 'Discord', 'DeepL',
        'TinyPNG', 'Smallpdf', 'remove.bg', '草料二维码', 'Google 翻译', '百度翻译', '菜鸟教程',
      ],
    },
    {
      name: '学习与资讯',
      items: [
        {
          folder: '技术社区',
          sites: ['Hacker News', 'Product Hunt', 'DEV Community', 'Reddit', 'Medium', 'InfoQ'],
        },
        '36氪', '少数派', 'IT之家', '虎嗅', '钛媒体',
        'freeCodeCamp', 'Coursera', 'edX', 'Udemy', 'Khan Academy',
        'LeetCode', '慕课网', '中国大学 MOOC', '学堂在线', '牛客网',
      ],
    },
  ],
};

/* 站点名 → 预设条目。重名时取第一个，并在下方 missingBlueprintNames() 里能查出来。 */
const BY_NAME = new Map();
export function presetByName(name) {
  if (!BY_NAME.size) {
    for (const site of PRESET_SITES) if (!BY_NAME.has(site.name)) BY_NAME.set(site.name, site);
  }
  return BY_NAME.get(name) || null;
}

/** 蓝图里引用了、但预设库里找不到的名字（打包前自查用，正常应为空数组） */
export function missingBlueprintNames() {
  const missing = [];
  Object.values(BLUEPRINTS).forEach((pages) => pages.forEach((page) => {
    page.items.forEach((item) => {
      if (typeof item === 'string') {
        if (!presetByName(item)) missing.push(item);
      } else {
        (item.sites || []).forEach((name) => { if (!presetByName(name)) missing.push(name); });
      }
    });
  }));
  return [...new Set(missing)];
}

export function hasBlueprint(wsId) {
  return !!BLUEPRINTS[wsId];
}

/** 把名字解析成完整的站点对象；解析不到的条目直接丢弃（不会画出空图标） */
export function resolveBlueprint(wsId) {
  const def = BLUEPRINTS[wsId];
  if (!def) return null;
  return def.map((page) => ({
    name: page.name,
    items: page.items.map((item) => {
      if (typeof item === 'string') {
        const site = presetByName(item);
        return site ? { kind: 'site', site } : null;
      }
      const sites = (item.sites || []).map(presetByName).filter(Boolean);
      return sites.length ? { kind: 'folder', name: item.folder, sites } : null;
    }).filter(Boolean),
  }));
}
