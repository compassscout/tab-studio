/* presets.js — 内置站点库（本地，无网络），图标统一走本地 svg 索引 / 在线 favicon，失败回退品牌色 + 首字
 *
 * 结构：场景分组（GROUPS）→ 细分分类（CATEGORIES）→ 站点（PRESET_SITES）。
 * 每个站点只归属一个分类，URL 全局唯一；「热门推荐」不单独存条目，用 featured 标记跨组精选。
 * 新增站点请沿用 https 主域名（避免易变的深层路径），并保证 cat 在 CATEGORIES 里存在。
 *
 * 「行业纵深」与「政务办事」两组按「从业者 / 办事人真正会打开什么」整理，不是大众导航：
 *  - 行业纵深：平台创作者后台、影视与短视频行业数据、审片/转码/字幕工具链、
 *    商用素材与字体授权、内容合规备案、器材与行业社区；
 *  - 政务办事：个人办证与社保税务、企业工商与发票备案，以及裁判文书、国家标准全文、
 *    专利检索、法院案例库等偏门但权威的公共查询入口。
 *  这类入口 URL 易变，改动前建议核对官方公告（例如网信办新技术新应用备案系统
 *  beian.cac.gov.cn 于 2026-11 整合了原算法/区块链备案系统）。
 */

/** 一级场景：添加面板第一行 chips，点开后第二行只显示该组的细分分类 */
export const GROUPS = [
  { id: 'all', label: '全部' },
  { id: 'daily', label: '常用' },
  { id: 'create', label: 'AI 与创作' },
  { id: 'industry', label: '行业纵深' },
  { id: 'content', label: '内容社区' },
  { id: 'work', label: '工作学习' },
  { id: 'gov', label: '政务办事' },
  { id: 'life', label: '生活消费' },
];

/** 二级分类：按用途拆细，国内 / 海外分开，不再用「应用」「其他」这类大杂烩 */
export const CATEGORIES = [
  { id: 'popular', label: '热门推荐', group: 'daily', icon: 'i-star' },
  { id: 'search', label: '搜索与导航', group: 'daily', icon: 'i-globe' },
  { id: 'tools', label: '实用工具', group: 'daily', icon: 'i-gear' },
  { id: 'office', label: '效率协作', group: 'daily', icon: 'i-note' },

  { id: 'ai-cn', label: 'AI 工具·国内', group: 'create', icon: 'i-star' },
  { id: 'ai-global', label: 'AI 工具·海外', group: 'create', icon: 'i-globe' },
  { id: 'video', label: '剪辑与视频', group: 'create', icon: 'i-star' },
  { id: 'assets', label: '素材资源', group: 'create', icon: 'i-folder' },
  { id: 'design', label: '设计与原型', group: 'create', icon: 'i-folder' },

  /* 行业纵深：内容/影视/短剧从业者日常真正会打开的平台，不做大众导航 */
  { id: 'creator-backstage', label: '创作者后台', group: 'industry', icon: 'i-gear' },
  { id: 'industry-data', label: '行业数据与榜单', group: 'industry', icon: 'i-star' },
  { id: 'post', label: '后期制作与交付', group: 'industry', icon: 'i-folder' },
  { id: 'licensing', label: '商用授权与版权', group: 'industry', icon: 'i-folder' },
  { id: 'compliance', label: '内容合规与备案', group: 'industry', icon: 'i-note' },
  { id: 'pro-community', label: '行业社区与器材', group: 'industry', icon: 'i-globe' },

  { id: 'video-cn', label: '影音平台·国内', group: 'content', icon: 'i-star' },
  { id: 'video-global', label: '影音平台·海外', group: 'content', icon: 'i-globe' },
  { id: 'social-cn', label: '社区社交·国内', group: 'content', icon: 'i-globe' },
  { id: 'social-global', label: '社区社交·海外', group: 'content', icon: 'i-globe' },
  { id: 'news-cn', label: '资讯·国内', group: 'content', icon: 'i-note' },
  { id: 'news-global', label: '资讯·海外', group: 'content', icon: 'i-note' },
  { id: 'reading', label: '阅读写作', group: 'content', icon: 'i-note' },
  { id: 'game', label: '游戏娱乐', group: 'content', icon: 'i-star' },

  { id: 'dev', label: '开发技术', group: 'work', icon: 'i-gear' },
  { id: 'edu', label: '学习课程', group: 'work', icon: 'i-note' },
  { id: 'job', label: '求职招聘', group: 'work', icon: 'i-folder' },
  { id: 'finance', label: '金融财经', group: 'work', icon: 'i-globe' },

  /* 政务办事：个人日常办证 / 企业经营合规 / 偏门但权威的公共查询 */
  { id: 'gov-person', label: '个人政务', group: 'gov', icon: 'i-note' },
  { id: 'gov-biz', label: '企业政务', group: 'gov', icon: 'i-folder' },
  { id: 'gov-data', label: '公共数据与法规', group: 'gov', icon: 'i-globe' },

  { id: 'shopping-cn', label: '购物·国内', group: 'life', icon: 'i-folder' },
  { id: 'shopping-global', label: '购物·海外', group: 'life', icon: 'i-globe' },
  { id: 'music', label: '音乐音频', group: 'life', icon: 'i-star' },
  { id: 'life', label: '生活出行', group: 'life', icon: 'i-note' },
  { id: 'sports', label: '体育健身', group: 'life', icon: 'i-star' },
];

/** 分类 → 场景组，供筛选使用 */
export function categoryGroup(catId) {
  return CATEGORIES.find((c) => c.id === catId)?.group || 'daily';
}

/** 默认首屏站点（首次安装写入）：搜索 / 内容平台 / AI / 创作协作 / 购物，一屏够用又不花 */
export const DEFAULT_SITES = [
  { name: '百度', url: 'https://www.baidu.com', color: '#2932e1', cat: 'search' },
  { name: '哔哩哔哩', url: 'https://www.bilibili.com', color: '#fb7299', cat: 'video-cn' },
  { name: '知乎', url: 'https://www.zhihu.com', color: '#0066ff', cat: 'social-cn' },
  { name: '小红书', url: 'https://www.xiaohongshu.com', color: '#ff2741', cat: 'social-cn' },
  { name: '抖音', url: 'https://www.douyin.com', color: '#111111', cat: 'video-cn' },
  { name: '微博', url: 'https://weibo.com', color: '#e6162d', cat: 'social-cn' },
  { name: '豆包', url: 'https://www.doubao.com', color: '#4c8bf5', cat: 'ai-cn' },
  { name: 'DeepSeek', url: 'https://chat.deepseek.com', color: '#4d6bfe', cat: 'ai-cn' },
  { name: '即梦 AI', url: 'https://jimeng.jianying.com', color: '#7c5cff', cat: 'ai-cn' },
  { name: 'GitHub', url: 'https://github.com', color: '#24292f', cat: 'dev' },
  { name: 'Notion', url: 'https://www.notion.so', color: '#000000', cat: 'office' },
  { name: '淘宝', url: 'https://www.taobao.com', color: '#ff5000', cat: 'shopping-cn' },
];

/* 说明：featured:true 的站点会被「热门推荐」跨组收进来，不重复存条目。 */
export const PRESET_SITES = [
  /* ---------------- 搜索与导航 ---------------- */
  { name: '百度', url: 'https://www.baidu.com', desc: '中文搜索引擎与综合服务入口', color: '#2932e1', cat: 'search', featured: true },
  { name: 'Google', url: 'https://www.google.com', desc: '全球搜索引擎', color: '#4285f4', cat: 'search' },
  { name: 'Bing', url: 'https://www.bing.com', desc: '微软搜索与 AI 问答', color: '#008373', cat: 'search' },
  { name: 'DuckDuckGo', url: 'https://duckduckgo.com', desc: '注重隐私的搜索引擎', color: '#de5833', cat: 'search' },
  { name: '搜狗搜索', url: 'https://www.sogou.com', desc: '中文搜索与微信内容检索', color: '#fb6b28', cat: 'search' },
  { name: '360 搜索', url: 'https://www.so.com', desc: '中文综合搜索', color: '#19b955', cat: 'search' },
  { name: 'Brave Search', url: 'https://search.brave.com', desc: '独立索引的隐私搜索', color: '#fb542b', cat: 'search' },
  { name: 'Ecosia', url: 'https://www.ecosia.org', desc: '用搜索收益种树的搜索引擎', color: '#008009', cat: 'search' },
  { name: 'Yandex', url: 'https://yandex.com', desc: '俄语区与国际搜索', color: '#fc3f1d', cat: 'search' },

  /* ---------------- 实用工具 ---------------- */
  { name: '高德地图', url: 'https://ditu.amap.com', desc: '出行地图与路线导航', color: '#00a6a0', cat: 'tools', featured: true },
  { name: '百度地图', url: 'https://map.baidu.com', desc: '地图、公交与周边生活', color: '#2b7cf3', cat: 'tools' },
  { name: 'Google Maps', url: 'https://maps.google.com', desc: '全球地图与街景', color: '#34a853', cat: 'tools' },
  { name: '12306', url: 'https://www.12306.cn', desc: '铁路客票查询与购买', color: '#1a6fc4', cat: 'tools' },
  { name: '中国天气', url: 'https://www.weather.com.cn', desc: '中国天气网官方预报', color: '#4a90d9', cat: 'tools' },
  { name: 'Google 翻译', url: 'https://translate.google.com', desc: '多语言在线翻译', color: '#4285f4', cat: 'tools' },
  { name: 'DeepL', url: 'https://www.deepl.com', desc: '高质量机器翻译与写作', color: '#0f2b46', cat: 'tools' },
  { name: '有道翻译', url: 'https://fanyi.youdao.com', desc: '中英日韩在线翻译', color: '#e8423a', cat: 'tools' },
  { name: '百度翻译', url: 'https://fanyi.baidu.com', desc: '多语种翻译与文档翻译', color: '#2932e1', cat: 'tools' },
  { name: 'Smallpdf', url: 'https://smallpdf.com', desc: 'PDF 转换、压缩与编辑', color: '#e5322d', cat: 'tools' },
  { name: 'iLovePDF', url: 'https://www.ilovepdf.com', desc: '在线 PDF 工具合集', color: '#e5322d', cat: 'tools' },
  { name: 'TinyPNG', url: 'https://tinypng.com', desc: 'PNG / JPEG 图片压缩', color: '#1b1b1b', cat: 'tools' },
  { name: '草料二维码', url: 'https://cli.im', desc: '二维码生成与活码管理', color: '#2e9e5b', cat: 'tools' },
  { name: 'remove.bg', url: 'https://www.remove.bg', desc: '一键抠图去背景', color: '#f6a623', cat: 'tools' },

  /* ---------------- 效率协作 ---------------- */
  { name: '飞书', url: 'https://www.feishu.cn', desc: '文档、会议与团队协作', color: '#3370ff', cat: 'office' },
  { name: '钉钉', url: 'https://www.dingtalk.com', desc: '企业沟通与组织协同', color: '#1677ff', cat: 'office' },
  { name: '企业微信', url: 'https://work.weixin.qq.com', desc: '企业即时通讯与客户联系', color: '#2c7bf5', cat: 'office' },
  { name: '腾讯文档', url: 'https://docs.qq.com', desc: '在线文档与表格协作', color: '#1677ff', cat: 'office' },
  { name: 'WPS', url: 'https://www.wps.cn', desc: '办公套件与云文档', color: '#d63a2f', cat: 'office' },
  { name: '石墨文档', url: 'https://shimo.im', desc: '轻量在线文档协作', color: '#2d9c6a', cat: 'office' },
  { name: '语雀', url: 'https://www.yuque.com', desc: '知识库与团队文档', color: '#19b955', cat: 'office' },
  { name: 'Notion', url: 'https://www.notion.so', desc: '笔记、文档与知识库', color: '#000000', cat: 'office', featured: true },
  { name: 'Google 文档', url: 'https://docs.google.com', desc: '云端文档与表格协作', color: '#0f9d58', cat: 'office' },
  { name: 'Google 日历', url: 'https://calendar.google.com', desc: '在线日程管理', color: '#1a73e8', cat: 'office' },
  { name: 'Gmail', url: 'https://mail.google.com', desc: '网页邮箱', color: '#ea4335', cat: 'office' },
  { name: 'Outlook', url: 'https://outlook.live.com', desc: '微软邮箱与日历', color: '#0078d4', cat: 'office' },
  { name: 'Slack', url: 'https://slack.com', desc: '团队频道式沟通', color: '#4a154b', cat: 'office' },
  { name: 'Discord', url: 'https://discord.com', desc: '社群语音与频道聊天', color: '#5865f2', cat: 'office' },
  { name: 'Trello', url: 'https://trello.com', desc: '看板式任务管理', color: '#0079bf', cat: 'office' },
  { name: '滴答清单', url: 'https://dida365.com', desc: '待办清单与习惯打卡', color: '#2b7cf3', cat: 'office' },
  { name: '腾讯会议', url: 'https://meeting.tencent.com', desc: '在线视频会议', color: '#2b7cf3', cat: 'office' },
  { name: 'Miro', url: 'https://miro.com', desc: '无限画布与头脑风暴', color: '#ffdd33', cat: 'office' },
  { name: 'Obsidian', url: 'https://obsidian.md', desc: '本地双向链接笔记', color: '#7c3aed', cat: 'office' },

  /* ---------------- AI 工具·国内 ---------------- */
  { name: '豆包', url: 'https://www.doubao.com', desc: '字节通用 AI 助手', color: '#4c8bf5', cat: 'ai-cn', featured: true },
  { name: 'DeepSeek', url: 'https://chat.deepseek.com', desc: '深度推理与代码助手', color: '#4d6bfe', cat: 'ai-cn', featured: true },
  { name: '通义千问', url: 'https://tongyi.aliyun.com', desc: '阿里云通用大模型', color: '#615ced', cat: 'ai-cn' },
  { name: 'Kimi', url: 'https://kimi.moonshot.cn', desc: '长文本阅读与资料整理', color: '#1a1a1a', cat: 'ai-cn' },
  { name: '智谱清言', url: 'https://chatglm.cn', desc: 'GLM 系列对话助手', color: '#3859ff', cat: 'ai-cn' },
  { name: '文心一言', url: 'https://yiyan.baidu.com', desc: '百度通用对话大模型', color: '#2932e1', cat: 'ai-cn' },
  { name: '腾讯混元', url: 'https://hunyuan.tencent.com', desc: '腾讯大模型助手', color: '#1677ff', cat: 'ai-cn' },
  { name: '讯飞星火', url: 'https://xinghuo.xfyun.cn', desc: '语音与多模态助手', color: '#2b7cf3', cat: 'ai-cn' },
  { name: '秘塔 AI 搜索', url: 'https://metaso.cn', desc: '无广告的 AI 检索与溯源', color: '#1a6fc4', cat: 'ai-cn' },
  { name: '纳米 AI 搜索', url: 'https://www.n.cn', desc: '多模型 AI 搜索', color: '#f5662d', cat: 'ai-cn' },
  { name: '即梦 AI', url: 'https://jimeng.jianying.com', desc: 'AI 图片与视频生成', color: '#7c5cff', cat: 'ai-cn', featured: true },
  { name: '可灵 AI', url: 'https://klingai.com', desc: '快手 AI 视频生成', color: '#ff5c38', cat: 'ai-cn' },
  { name: '海螺 AI', url: 'https://hailuoai.com', desc: 'MiniMax 视频与语音生成', color: '#3b5bff', cat: 'ai-cn' },
  { name: '腾讯智影', url: 'https://zenvideo.qq.com', desc: '在线视频剪辑与数字人', color: '#1677ff', cat: 'ai-cn' },
  { name: 'MiniMax', url: 'https://www.minimaxi.com', desc: '多模态大模型开放平台', color: '#e8384f', cat: 'ai-cn' },

  /* ---------------- AI 工具·海外 ---------------- */
  { name: 'ChatGPT', url: 'https://chatgpt.com', desc: 'OpenAI 通用对话助手', color: '#10a37f', cat: 'ai-global' },
  { name: 'Claude', url: 'https://claude.ai', desc: 'Anthropic 长文本助手', color: '#d97757', cat: 'ai-global' },
  { name: 'Gemini', url: 'https://gemini.google.com', desc: 'Google 多模态助手', color: '#4285f4', cat: 'ai-global' },
  { name: 'Perplexity', url: 'https://www.perplexity.ai', desc: '带引用的 AI 答案引擎', color: '#20808d', cat: 'ai-global' },
  { name: 'Copilot', url: 'https://copilot.microsoft.com', desc: '微软 AI 助手', color: '#0078d4', cat: 'ai-global' },
  { name: 'Midjourney', url: 'https://www.midjourney.com', desc: '高质量 AI 图像生成', color: '#111111', cat: 'ai-global' },
  { name: 'Hugging Face', url: 'https://huggingface.co', desc: '开源模型与数据集社区', color: '#ff9d00', cat: 'ai-global' },
  { name: 'Poe', url: 'https://poe.com', desc: '多模型对话聚合', color: '#5d5ce2', cat: 'ai-global' },
  { name: 'NotebookLM', url: 'https://notebooklm.google.com', desc: '基于资料的 AI 笔记', color: '#4285f4', cat: 'ai-global' },
  { name: 'Runway', url: 'https://runwayml.com', desc: 'AI 视频生成与编辑', color: '#111111', cat: 'ai-global' },
  { name: 'Pika', url: 'https://pika.art', desc: 'AI 短视频生成', color: '#2fbf9b', cat: 'ai-global' },
  { name: 'Luma', url: 'https://lumalabs.ai', desc: 'Dream Machine 视频生成', color: '#111111', cat: 'ai-global' },
  { name: 'ElevenLabs', url: 'https://elevenlabs.io', desc: 'AI 配音与语音克隆', color: '#111111', cat: 'ai-global' },
  { name: 'Suno', url: 'https://suno.com', desc: 'AI 音乐生成', color: '#111111', cat: 'ai-global' },
  { name: 'Adobe Firefly', url: 'https://firefly.adobe.com', desc: '可商用生成式设计', color: '#e5322d', cat: 'ai-global' },
  { name: 'Ideogram', url: 'https://ideogram.ai', desc: '带文字排版的 AI 作图', color: '#6b4dff', cat: 'ai-global' },
  { name: 'Gamma', url: 'https://gamma.app', desc: 'AI 生成演示与文档', color: '#7c3aed', cat: 'ai-global' },
  { name: 'Grammarly', url: 'https://www.grammarly.com', desc: '英文写作润色与校对', color: '#15c39a', cat: 'ai-global' },
  { name: 'Mistral', url: 'https://chat.mistral.ai', desc: '欧洲开源模型助手', color: '#fa520f', cat: 'ai-global' },
  { name: 'Ollama', url: 'https://ollama.com', desc: '本机运行开源大模型', color: '#111111', cat: 'ai-global' },

  /* ---------------- 剪辑与视频 ---------------- */
  { name: '剪映', url: 'https://www.capcut.cn', desc: '国内版视频剪辑与模板', color: '#111111', cat: 'video' },
  { name: 'CapCut', url: 'https://www.capcut.com', desc: '海外版在线视频编辑器', color: '#111111', cat: 'video' },
  { name: '必剪', url: 'https://bcut.bilibili.cn', desc: 'B 站UP主剪辑工具', color: '#fb7299', cat: 'video' },
  { name: 'Clipchamp', url: 'https://clipchamp.com', desc: '微软网页版视频剪辑', color: '#3b4ee0', cat: 'video' },
  { name: 'Adobe Express', url: 'https://www.adobe.com/express', desc: '快速图文与短视频制作', color: '#e5322d', cat: 'video' },
  { name: 'Descript', url: 'https://www.descript.com', desc: '按文字稿剪辑音视频', color: '#111111', cat: 'video' },
  { name: 'Veed', url: 'https://www.veed.io', desc: '在线字幕与视频编辑', color: '#5b4cff', cat: 'video' },
  { name: 'FlexClip', url: 'https://www.flexclip.com', desc: '模板化在线视频制作', color: '#2b7cf3', cat: 'video' },
  { name: 'InVideo', url: 'https://invideo.io', desc: 'AI 文案转视频', color: '#3b5bff', cat: 'video' },
  { name: 'WeVideo', url: 'https://www.wevideo.com', desc: '云端协作视频编辑', color: '#1f8ded', cat: 'video' },
  { name: 'DaVinci Resolve', url: 'https://www.blackmagicdesign.com/products/davinciresolve', desc: '专业调色与剪辑软件', color: '#111111', cat: 'video' },

  /* ---------------- 素材资源 ---------------- */
  { name: 'Unsplash', url: 'https://unsplash.com', desc: '高质量免费摄影图片', color: '#111111', cat: 'assets' },
  { name: 'Pexels', url: 'https://www.pexels.com', desc: '免费图片与视频素材', color: '#05a081', cat: 'assets' },
  { name: 'Pixabay', url: 'https://pixabay.com', desc: '免费图片、矢量与视频', color: '#1f9f55', cat: 'assets' },
  { name: '花瓣网', url: 'https://huaban.com', desc: '设计灵感与采集画板', color: '#ec5163', cat: 'assets' },
  { name: '站酷', url: 'https://www.zcool.com.cn', desc: '设计师作品与灵感', color: '#e60012', cat: 'assets' },
  { name: '千图网', url: 'https://www.58pic.com', desc: '中文设计素材下载', color: '#ff6a00', cat: 'assets' },
  { name: '包图网', url: 'https://www.ibaotu.com', desc: '视频、AE 与平面素材', color: '#ff5c38', cat: 'assets' },
  { name: '觅元素', url: 'https://www.51yuansu.com', desc: '免抠 PNG 与设计元素', color: '#2b7cf3', cat: 'assets' },
  { name: 'Iconfont', url: 'https://www.iconfont.cn', desc: '阿里矢量图标库', color: '#ff6a00', cat: 'assets' },
  { name: 'Font Awesome', url: 'https://fontawesome.com', desc: '常用开源图标集', color: '#339af0', cat: 'assets' },
  { name: 'Google Fonts', url: 'https://fonts.google.com', desc: '免费开源字体', color: '#4285f4', cat: 'assets' },
  { name: 'Coverr', url: 'https://coverr.co', desc: '免费商用视频片段', color: '#111111', cat: 'assets' },
  { name: 'Mixkit', url: 'https://mixkit.co', desc: '免费视频、音乐与模板', color: '#8a2be2', cat: 'assets' },
  { name: 'Videvo', url: 'https://www.videvo.net', desc: '动态图形与视频素材', color: '#2b7cf3', cat: 'assets' },
  { name: 'Freesound', url: 'https://freesound.org', desc: '开放授权音效库', color: '#f26a2e', cat: 'assets' },
  { name: '爱给网', url: 'https://www.aigei.com', desc: '中文音效与游戏素材', color: '#2b7cf3', cat: 'assets' },
  { name: 'Epidemic Sound', url: 'https://www.epidemicsound.com', desc: '免版权音乐与音效', color: '#111111', cat: 'assets' },
  { name: 'Coolors', url: 'https://coolors.co', desc: '快速生成配色方案', color: '#111111', cat: 'assets' },
  { name: 'Adobe Color', url: 'https://color.adobe.com', desc: '色轮与配色提取', color: '#e5322d', cat: 'assets' },
  { name: '中国色', url: 'https://zhongguose.com', desc: '传统中式色彩对照', color: '#a6392f', cat: 'assets' },

  /* ---------------- 设计与原型 ---------------- */
  { name: 'Figma', url: 'https://www.figma.com', desc: '在线协作界面设计', color: '#f24e1e', cat: 'design' },
  { name: 'Canva', url: 'https://www.canva.com', desc: '在线平面与海报设计', color: '#00c4cc', cat: 'design' },
  { name: '稿定设计', url: 'https://www.gaoding.com', desc: '中文模板化作图', color: '#2b7cf3', cat: 'design' },
  { name: '创客贴', url: 'https://www.chuangkit.com', desc: '在线海报与图文设计', color: '#ff6a00', cat: 'design' },
  { name: '即时设计', url: 'https://js.design', desc: '中文协作 UI 设计', color: '#2b7cf3', cat: 'design' },
  { name: 'MasterGo', url: 'https://mastergo.com', desc: '国产在线产品设计', color: '#5b4cff', cat: 'design' },
  { name: 'Pixso', url: 'https://pixso.cn', desc: '一体化设计协作', color: '#3b5bff', cat: 'design' },
  { name: '墨刀', url: 'https://modao.cc', desc: '原型与交互演示', color: '#2b7cf3', cat: 'design' },
  { name: 'Excalidraw', url: 'https://excalidraw.com', desc: '手绘风白板流程图', color: '#6965db', cat: 'design' },
  { name: 'Dribbble', url: 'https://dribbble.com', desc: '设计师作品与招聘', color: '#ea4c89', cat: 'design' },
  { name: 'Behance', url: 'https://www.behance.net', desc: '创意作品集社区', color: '#1769ff', cat: 'design' },
  { name: 'Awwwards', url: 'https://www.awwwards.com', desc: '优秀网页设计评选', color: '#111111', cat: 'design' },

  /* ---------------- 影音平台·国内 ---------------- */
  { name: '哔哩哔哩', url: 'https://www.bilibili.com', desc: '视频弹幕社区与创作者平台', color: '#fb7299', cat: 'video-cn', featured: true },
  { name: '抖音', url: 'https://www.douyin.com', desc: '短视频与直播平台', color: '#111111', cat: 'video-cn', featured: true },
  { name: '快手', url: 'https://www.kuaishou.com', desc: '短视频与 live 社区', color: '#ff4906', cat: 'video-cn' },
  { name: '爱奇艺', url: 'https://www.iqiyi.com', desc: '长视频综合平台', color: '#00be06', cat: 'video-cn' },
  { name: '优酷', url: 'https://youku.com', desc: '长视频综合平台', color: '#1989fa', cat: 'video-cn' },
  { name: '腾讯视频', url: 'https://v.qq.com', desc: '影视综艺在线观看', color: '#ff6a00', cat: 'video-cn' },
  { name: '芒果 TV', url: 'https://www.mgtv.com', desc: '湖南卫视长视频平台', color: '#ff8800', cat: 'video-cn' },
  { name: '西瓜视频', url: 'https://www.ixigua.com', desc: '中长视频与创作者平台', color: '#f04142', cat: 'video-cn' },
  { name: '央视网', url: 'https://www.cctv.com', desc: '央视节目与直播', color: '#c0392b', cat: 'video-cn' },
  { name: '喜马拉雅', url: 'https://www.ximalaya.com', desc: '有声书与播客平台', color: '#f86442', cat: 'video-cn' },

  /* ---------------- 影音平台·海外 ---------------- */
  { name: 'YouTube', url: 'https://www.youtube.com', desc: '全球视频分享平台', color: '#ff0000', cat: 'video-global' },
  { name: 'Netflix', url: 'https://www.netflix.com', desc: '流媒体影视剧', color: '#e50914', cat: 'video-global' },
  { name: 'Twitch', url: 'https://www.twitch.tv', desc: '游戏与实况直播', color: '#9146ff', cat: 'video-global' },
  { name: 'Vimeo', url: 'https://vimeo.com', desc: '创作者高质量视频', color: '#1ab7ea', cat: 'video-global' },
  { name: 'TikTok', url: 'https://www.tiktok.com', desc: '海外短视频平台', color: '#111111', cat: 'video-global' },
  { name: 'Prime Video', url: 'https://www.primevideo.com', desc: '亚马逊流媒体影视', color: '#00a8e1', cat: 'video-global' },
  { name: 'Dailymotion', url: 'https://www.dailymotion.com', desc: '欧洲视频分享平台', color: '#0066dc', cat: 'video-global' },
  { name: 'TED', url: 'https://www.ted.com', desc: '演讲与思想视频', color: '#e62b1e', cat: 'video-global' },
  { name: 'Disney+', url: 'https://www.disneyplus.com', desc: '迪士尼流媒体', color: '#113ccf', cat: 'video-global' },
  { name: 'Hulu', url: 'https://www.hulu.com', desc: '美国流媒体影视', color: '#1ce783', cat: 'video-global' },

  /* ---------------- 社区社交·国内 ---------------- */
  { name: '知乎', url: 'https://www.zhihu.com', desc: '问答式知识社区', color: '#0066ff', cat: 'social-cn', featured: true },
  { name: '微博', url: 'https://weibo.com', desc: '公共舆论场与热点社交', color: '#e6162d', cat: 'social-cn', featured: true },
  { name: '小红书', url: 'https://www.xiaohongshu.com', desc: '生活方式分享社区', color: '#ff2741', cat: 'social-cn', featured: true },
  { name: '豆瓣', url: 'https://www.douban.com', desc: '书影音评论与兴趣小组', color: '#2eaf6d', cat: 'social-cn' },
  { name: '百度贴吧', url: 'https://tieba.baidu.com', desc: '兴趣主题讨论社区', color: '#2932e1', cat: 'social-cn' },
  { name: 'NGA', url: 'https://bbs.nga.cn', desc: '游戏与硬件玩家社区', color: '#c0392b', cat: 'social-cn' },
  { name: '什么值得买', url: 'https://www.smzdm.com', desc: '消费决策与好价分享', color: '#e1251b', cat: 'social-cn' },
  { name: '酷安', url: 'https://www.coolapk.com', desc: '应用发现与数码社区', color: '#19b955', cat: 'social-cn' },
  { name: '公众号平台', url: 'https://mp.weixin.qq.com', desc: '微信公众号创作后台', color: '#07c160', cat: 'social-cn' },
  { name: 'LOFTER', url: 'https://www.lofter.com', desc: '兴趣创作与同人社区', color: '#2b7cf3', cat: 'social-cn' },

  /* ---------------- 社区社交·海外 ---------------- */
  { name: 'X', url: 'https://x.com', desc: '短讯式社交网络', color: '#111111', cat: 'social-global' },
  { name: 'Reddit', url: 'https://www.reddit.com', desc: '话题社区与讨论', color: '#ff4500', cat: 'social-global' },
  { name: 'LinkedIn', url: 'https://www.linkedin.com', desc: '职业社交网络', color: '#0a66c2', cat: 'social-global' },
  { name: 'Instagram', url: 'https://www.instagram.com', desc: '图片与短视频社交', color: '#e1306c', cat: 'social-global' },
  { name: 'Facebook', url: 'https://www.facebook.com', desc: '全球社交网络', color: '#1877f2', cat: 'social-global' },
  { name: 'Medium', url: 'https://medium.com', desc: '长文写作与阅读社区', color: '#111111', cat: 'social-global' },
  { name: 'Quora', url: 'https://www.quora.com', desc: '英文问答社区', color: '#b92b27', cat: 'social-global' },
  { name: 'Pinterest', url: 'https://www.pinterest.com', desc: '图片灵感收藏', color: '#e60023', cat: 'social-global' },
  { name: 'Threads', url: 'https://www.threads.net', desc: '轻量文字社交', color: '#111111', cat: 'social-global' },
  { name: 'Mastodon', url: 'https://joinmastodon.org', desc: '去中心化社交网络', color: '#6364ff', cat: 'social-global' },
  { name: 'Product Hunt', url: 'https://www.producthunt.com', desc: '新产品发布与发现', color: '#da552f', cat: 'social-global' },
  { name: 'Hacker News', url: 'https://news.ycombinator.com', desc: '技术与创业资讯讨论', color: '#ff6600', cat: 'social-global' },
  { name: 'DEV Community', url: 'https://dev.to', desc: '开发者写作社区', color: '#111111', cat: 'social-global' },

  /* ---------------- 资讯·国内 ---------------- */
  { name: '新华网', url: 'https://www.xinhuanet.com', desc: '国家通讯社新闻门户', color: '#c0392b', cat: 'news-cn' },
  { name: '人民网', url: 'http://www.people.com.cn', desc: '中央重点新闻网站', color: '#b03a2e', cat: 'news-cn' },
  { name: '澎湃新闻', url: 'https://www.thepaper.cn', desc: '时政与思想类新闻', color: '#2c3e50', cat: 'news-cn' },
  { name: '腾讯新闻', url: 'https://news.qq.com', desc: '综合新闻资讯', color: '#1677ff', cat: 'news-cn' },
  { name: '36氪', url: 'https://36kr.com', desc: '科技创投资讯', color: '#4285f4', cat: 'news-cn' },
  { name: '央视新闻', url: 'https://news.cctv.com', desc: '央视权威新闻报道', color: '#c0392b', cat: 'news-cn' },
  { name: '界面新闻', url: 'https://www.jiemian.com', desc: '商业与财经新闻', color: '#2b7cf3', cat: 'news-cn' },
  { name: '财新网', url: 'https://www.caixin.com', desc: '深度财经报道', color: '#c0392b', cat: 'news-cn' },
  { name: '第一财经', url: 'https://www.yicai.com', desc: '财经资讯与数据', color: '#d43d33', cat: 'news-cn' },
  { name: '虎嗅', url: 'https://www.huxiu.com', desc: '商业科技深度评论', color: '#ff6a00', cat: 'news-cn' },
  { name: '钛媒体', url: 'https://www.tmtpost.com', desc: '科技与产业资讯', color: '#2b7cf3', cat: 'news-cn' },
  { name: 'InfoQ', url: 'https://www.infoq.cn', desc: '企业级技术资讯', color: '#1677ff', cat: 'news-cn' },
  { name: 'IT之家', url: 'https://www.ithome.com', desc: '科技资讯与数码新闻', color: '#3f8cff', cat: 'news-cn' },
  { name: '少数派', url: 'https://sspai.com', desc: '数字工具与效率方法论', color: '#d54354', cat: 'news-cn' },

  /* ---------------- 资讯·海外 ---------------- */
  { name: 'BBC', url: 'https://www.bbc.com', desc: '英国广播公司新闻', color: '#bb1919', cat: 'news-global' },
  { name: 'Reuters', url: 'https://www.reuters.com', desc: '国际通讯社财经与时事', color: '#ff8000', cat: 'news-global' },
  { name: 'The Verge', url: 'https://www.theverge.com', desc: '科技与数码评测', color: '#e5322d', cat: 'news-global' },
  { name: 'TechCrunch', url: 'https://techcrunch.com', desc: '创业与投融资资讯', color: '#0a9e01', cat: 'news-global' },
  { name: 'WIRED', url: 'https://www.wired.com', desc: '科技文化与趋势', color: '#111111', cat: 'news-global' },
  { name: 'AP News', url: 'https://apnews.com', desc: '美联社新闻报道', color: '#d43d33', cat: 'news-global' },
  { name: 'Bloomberg', url: 'https://www.bloomberg.com', desc: '全球财经与市场', color: '#111111', cat: 'news-global' },
  { name: 'Ars Technica', url: 'https://arstechnica.com', desc: '深度技术报道', color: '#ff4e00', cat: 'news-global' },
  { name: 'Engadget', url: 'https://www.engadget.com', desc: '消费电子资讯', color: '#2b7cf3', cat: 'news-global' },
  { name: 'The New York Times', url: 'https://www.nytimes.com', desc: '国际综合新闻', color: '#111111', cat: 'news-global' },
  { name: 'The Guardian', url: 'https://www.theguardian.com', desc: '英国综合新闻与评论', color: '#052962', cat: 'news-global' },

  /* ---------------- 阅读写作 ---------------- */
  { name: '微信读书', url: 'https://weread.qq.com', desc: '在线电子书阅读', color: '#07c160', cat: 'reading' },
  { name: '起点中文网', url: 'https://www.qidian.com', desc: '网络文学连载平台', color: '#c81e27', cat: 'reading' },
  { name: '豆瓣读书', url: 'https://book.douban.com', desc: '图书书评与书单', color: '#31a55f', cat: 'reading' },
  { name: '知乎日报', url: 'https://daily.zhihu.com', desc: '精选问答每日推送', color: '#0084ff', cat: 'reading' },
  { name: '简书', url: 'https://www.jianshu.com', desc: '中文创作与阅读社区', color: '#ea6f5a', cat: 'reading' },
  { name: '百度百科', url: 'https://baike.baidu.com', desc: '中文百科词条', color: '#2932e1', cat: 'reading' },
  { name: 'Wikipedia', url: 'https://www.wikipedia.org', desc: '多语言自由百科全书', color: '#111111', cat: 'reading' },
  { name: '中国知网', url: 'https://www.cnki.net', desc: '学术文献检索', color: '#1a6fc4', cat: 'reading' },
  { name: '古诗文网', url: 'https://www.gushiwen.cn', desc: '古诗词文与注解', color: '#8a6d3b', cat: 'reading' },
  { name: 'Substack', url: 'https://substack.com', desc: '英文邮件订阅写作', color: '#ff6719', cat: 'reading' },

  /* ---------------- 游戏娱乐 ---------------- */
  { name: 'Steam', url: 'https://store.steampowered.com', desc: 'PC 游戏数字发行平台', color: '#1b2838', cat: 'game' },
  { name: 'TapTap', url: 'https://www.taptap.cn', desc: '手游发现与社区', color: '#2d3a4b', cat: 'game' },
  { name: '4399', url: 'https://www.4399.com', desc: '休闲网页小游戏', color: '#e8a13a', cat: 'game' },
  { name: 'Epic Games', url: 'https://store.epicgames.com', desc: '游戏商店与每周免费游戏', color: '#111111', cat: 'game' },
  { name: 'GOG', url: 'https://www.gog.com', desc: '无 DRM 游戏商店', color: '#a342a3', cat: 'game' },
  { name: 'itch.io', url: 'https://itch.io', desc: '独立游戏发布平台', color: '#fa5c5c', cat: 'game' },
  { name: 'PlayStation', url: 'https://www.playstation.com', desc: '主机游戏与商店', color: '#0070d1', cat: 'game' },
  { name: 'Xbox', url: 'https://www.xbox.com', desc: '微软游戏与商店', color: '#107c10', cat: 'game' },
  { name: 'Nintendo', url: 'https://www.nintendo.com', desc: '任天堂游戏与商店', color: '#e60012', cat: 'game' },
  { name: '米游社', url: 'https://www.miyoushe.com', desc: '米哈游玩家社区', color: '#4a90d9', cat: 'game' },
  { name: '3DM', url: 'https://www.3dmgame.com', desc: '单机游戏资讯与论坛', color: '#2b7cf3', cat: 'game' },
  { name: '游民星空', url: 'https://www.gamersky.com', desc: '游戏资讯与攻略', color: '#e5322d', cat: 'game' },

  /* ---------------- 开发技术 ---------------- */
  { name: 'GitHub', url: 'https://github.com', desc: '代码托管与开源社区', color: '#24292f', cat: 'dev', featured: true },
  { name: 'Gitee', url: 'https://gitee.com', desc: '国内代码托管平台', color: '#c71d23', cat: 'dev' },
  { name: 'GitLab', url: 'https://gitlab.com', desc: 'DevOps 一体化平台', color: '#fc6d26', cat: 'dev' },
  { name: 'Stack Overflow', url: 'https://stackoverflow.com', desc: '程序员问答社区', color: '#f48024', cat: 'dev' },
  { name: 'MDN', url: 'https://developer.mozilla.org', desc: 'Web 技术权威文档', color: '#111111', cat: 'dev' },
  { name: '掘金', url: 'https://juejin.cn', desc: '中文技术内容社区', color: '#1e80ff', cat: 'dev' },
  { name: 'CSDN', url: 'https://www.csdn.net', desc: '中文开发者博客', color: '#fc5531', cat: 'dev' },
  { name: 'V2EX', url: 'https://www.v2ex.com', desc: '开发者与创意工作者社区', color: '#333333', cat: 'dev' },
  { name: 'SegmentFault', url: 'https://segmentfault.com', desc: '中文技术问答', color: '#009a61', cat: 'dev' },
  { name: 'npm', url: 'https://www.npmjs.com', desc: 'JavaScript 包仓库', color: '#cb3837', cat: 'dev' },
  { name: 'PyPI', url: 'https://pypi.org', desc: 'Python 包仓库', color: '#3775a9', cat: 'dev' },
  { name: 'Docker Hub', url: 'https://hub.docker.com', desc: '容器镜像仓库', color: '#2496ed', cat: 'dev' },
  { name: 'Vercel', url: 'https://vercel.com', desc: '前端部署与托管', color: '#111111', cat: 'dev' },
  { name: 'CodePen', url: 'https://codepen.io', desc: '前端代码演示与灵感', color: '#111111', cat: 'dev' },
  { name: 'LeetCode', url: 'https://leetcode.cn', desc: '算法练习与面试题库', color: '#ffa116', cat: 'dev' },
  { name: '牛客网', url: 'https://www.nowcoder.com', desc: '刷题与校招准备', color: '#2b7cf3', cat: 'dev' },
  { name: 'Postman', url: 'https://www.postman.com', desc: 'API 调试与协作', color: '#ff6c37', cat: 'dev' },
  { name: '菜鸟教程', url: 'https://www.runoob.com', desc: '中文编程入门教程', color: '#4caf50', cat: 'dev' },

  /* ---------------- 学习课程 ---------------- */
  { name: '中国大学 MOOC', url: 'https://www.icourse163.org', desc: '名校在线课程平台', color: '#c0392b', cat: 'edu' },
  { name: '慕课网', url: 'https://www.imooc.com', desc: 'IT 编程技能学习', color: '#ff6700', cat: 'edu' },
  { name: '学堂在线', url: 'https://next.xuetangx.com', desc: '清华发起的慕课平台', color: '#2b7cf3', cat: 'edu' },
  { name: '网易云课堂', url: 'https://study.163.com', desc: '职业技能在线课程', color: '#e60026', cat: 'edu' },
  { name: 'Coursera', url: 'https://www.coursera.org', desc: '全球名校与认证课程', color: '#0056d2', cat: 'edu' },
  { name: 'edX', url: 'https://www.edx.org', desc: '大学开放课程', color: '#02262b', cat: 'edu' },
  { name: 'Udemy', url: 'https://www.udemy.com', desc: '实用技能课程市场', color: '#a435f0', cat: 'edu' },
  { name: 'Khan Academy', url: 'https://www.khanacademy.org', desc: '免费基础学科课程', color: '#14bf96', cat: 'edu' },
  { name: 'freeCodeCamp', url: 'https://www.freecodecamp.org', desc: '免费编程实战课程', color: '#0a0a23', cat: 'edu' },
  { name: 'Duolingo', url: 'https://www.duolingo.com', desc: '游戏化语言学习', color: '#58cc02', cat: 'edu' },

  /* ---------------- 求职招聘 ---------------- */
  { name: 'BOSS 直聘', url: 'https://www.zhipin.com', desc: '在线招聘求职', color: '#269245', cat: 'job' },
  { name: '智联招聘', url: 'https://www.zhaopin.com', desc: '综合招聘与简历', color: '#2b7cf3', cat: 'job' },
  { name: '前程无忧', url: 'https://www.51job.com', desc: '综合求职平台', color: '#e5322d', cat: 'job' },
  { name: '猎聘', url: 'https://www.liepin.com', desc: '中高端职位与猎头', color: '#f5662d', cat: 'job' },
  { name: '拉勾', url: 'https://www.lagou.com', desc: '互联网招聘', color: '#00b38a', cat: 'job' },
  { name: '脉脉', url: 'https://maimai.cn', desc: '职场社交与内推', color: '#2b7cf3', cat: 'job' },
  { name: 'Indeed', url: 'https://www.indeed.com', desc: '全球职位搜索', color: '#2557a7', cat: 'job' },
  { name: 'Glassdoor', url: 'https://www.glassdoor.com', desc: '公司评价与薪资', color: '#0caa41', cat: 'job' },

  /* ---------------- 金融财经 ---------------- */
  { name: '支付宝', url: 'https://www.alipay.com', desc: '支付与生活金融服务', color: '#1677ff', cat: 'finance' },
  { name: '同花顺', url: 'https://www.10jqka.com.cn', desc: '证券行情与财经数据', color: '#d43d33', cat: 'finance' },
  { name: '雪球', url: 'https://xueqiu.com', desc: '投资交流与行情', color: '#1e6fff', cat: 'finance' },
  { name: '东方财富', url: 'https://www.eastmoney.com', desc: '财经资讯与行情', color: '#e1251b', cat: 'finance' },
  { name: '天天基金', url: 'https://fund.eastmoney.com', desc: '基金净值与筛选', color: '#ff6a00', cat: 'finance' },
  { name: '富途牛牛', url: 'https://www.futunn.com', desc: '港美股行情与交易', color: '#ff6a00', cat: 'finance' },
  { name: '老虎证券', url: 'https://www.tigerbrokers.com', desc: '全球市场行情', color: '#f5a623', cat: 'finance' },
  { name: 'Yahoo Finance', url: 'https://finance.yahoo.com', desc: '全球市场数据与新闻', color: '#6001d2', cat: 'finance' },
  { name: 'Investing.com', url: 'https://www.investing.com', desc: '多市场行情与日历', color: '#2b7cf3', cat: 'finance' },
  { name: 'TradingView', url: 'https://www.tradingview.com', desc: '图表分析与社区观点', color: '#131722', cat: 'finance' },
  { name: 'CoinMarketCap', url: 'https://coinmarketcap.com', desc: '加密资产行情', color: '#f0b90b', cat: 'finance' },

  /* ---------------- 购物·国内 ---------------- */
  { name: '淘宝', url: 'https://www.taobao.com', desc: '综合网络零售购物平台', color: '#ff5000', cat: 'shopping-cn', featured: true },
  { name: '京东', url: 'https://www.jd.com', desc: '自营电商与物流配送', color: '#e1251b', cat: 'shopping-cn', featured: true },
  { name: '天猫', url: 'https://www.tmall.com', desc: '品牌旗舰店购物', color: '#ff0036', cat: 'shopping-cn' },
  { name: '拼多多', url: 'https://www.pinduoduo.com', desc: '拼团社交电商', color: '#e02e24', cat: 'shopping-cn' },
  { name: '美团', url: 'https://www.meituan.com', desc: '本地生活服务与团购', color: '#ffc300', cat: 'shopping-cn' },
  { name: '当当', url: 'https://www.dangdang.com', desc: '网上图书百货商城', color: '#d94235', cat: 'shopping-cn' },
  { name: '唯品会', url: 'https://www.vip.com', desc: '品牌特卖电商', color: '#e4007f', cat: 'shopping-cn' },
  { name: '苏宁易购', url: 'https://www.suning.com', desc: '家电与综合电商', color: '#ffaa00', cat: 'shopping-cn' },
  { name: '闲鱼', url: 'https://www.goofish.com', desc: '二手闲置交易平台', color: '#ffcc00', cat: 'shopping-cn' },
  { name: '得物', url: 'https://www.dewu.com', desc: '潮流商品与鉴别', color: '#111111', cat: 'shopping-cn' },
  { name: '1688', url: 'https://www.1688.com', desc: '批发与源头货源', color: '#ff6a00', cat: 'shopping-cn' },

  /* ---------------- 购物·海外 ---------------- */
  { name: 'Amazon', url: 'https://www.amazon.com', desc: '全球综合电商', color: '#ff9900', cat: 'shopping-global' },
  { name: 'eBay', url: 'https://www.ebay.com', desc: '拍卖与二手交易', color: '#e53238', cat: 'shopping-global' },
  { name: 'Etsy', url: 'https://www.etsy.com', desc: '手作与设计品电商', color: '#f1641e', cat: 'shopping-global' },
  { name: 'AliExpress', url: 'https://www.aliexpress.com', desc: '跨境零售平台', color: '#e62e04', cat: 'shopping-global' },
  { name: 'Walmart', url: 'https://www.walmart.com', desc: '美国综合零售', color: '#0071ce', cat: 'shopping-global' },
  { name: 'Shopee', url: 'https://shopee.com', desc: '东南亚电商平台', color: '#ee4d2d', cat: 'shopping-global' },
  { name: 'Rakuten', url: 'https://www.rakuten.com', desc: '日本综合电商', color: '#bf0000', cat: 'shopping-global' },
  { name: 'Temu', url: 'https://www.temu.com', desc: '跨境低价电商', color: '#fb7701', cat: 'shopping-global' },
  { name: 'SHEIN', url: 'https://www.shein.com', desc: '跨境时尚电商', color: '#111111', cat: 'shopping-global' },
  { name: 'Costco', url: 'https://www.costco.com', desc: '会员制仓储零售', color: '#e31837', cat: 'shopping-global' },
  { name: 'Best Buy', url: 'https://www.bestbuy.com', desc: '消费电子零售', color: '#0046be', cat: 'shopping-global' },
  { name: 'IKEA', url: 'https://www.ikea.com', desc: '家居与家具', color: '#0058a3', cat: 'shopping-global' },

  /* ---------------- 音乐音频 ---------------- */
  { name: '网易云音乐', url: 'https://music.163.com', desc: '在线音乐流媒体社区', color: '#e60026', cat: 'music', featured: true },
  { name: 'QQ 音乐', url: 'https://y.qq.com', desc: '正版数字音乐平台', color: '#31c27c', cat: 'music' },
  { name: 'Spotify', url: 'https://open.spotify.com', desc: '全球音乐流媒体', color: '#1db954', cat: 'music' },
  { name: 'Apple Music', url: 'https://music.apple.com', desc: '苹果音乐流媒体', color: '#fa243c', cat: 'music' },
  { name: '酷狗音乐', url: 'https://www.kugou.com', desc: '在线音乐与听歌识曲', color: '#2b7cf3', cat: 'music' },
  { name: '酷我音乐', url: 'https://www.kuwo.cn', desc: '在线音乐平台', color: '#ff6a00', cat: 'music' },
  { name: '咪咕音乐', url: 'https://music.migu.cn', desc: '中国移动音乐平台', color: '#e60026', cat: 'music' },
  { name: 'SoundCloud', url: 'https://soundcloud.com', desc: '独立音乐人作品', color: '#ff5500', cat: 'music' },
  { name: 'Bandcamp', url: 'https://bandcamp.com', desc: '独立音乐与唱片', color: '#1da0c3', cat: 'music' },
  { name: 'YouTube Music', url: 'https://music.youtube.com', desc: '谷歌音乐流媒体', color: '#ff0000', cat: 'music' },
  { name: '蜻蜓 FM', url: 'https://www.qingting.fm', desc: '有声内容与播客', color: '#ff6a00', cat: 'music' },

  /* ---------------- 生活出行 ---------------- */
  { name: '下厨房', url: 'https://www.xiachufang.com', desc: '菜谱与做饭社区', color: '#e26643', cat: 'life' },
  { name: '豆瓣同城', url: 'https://www.douban.com/location', desc: '同城活动与兴趣', color: '#42bd56', cat: 'life' },
  { name: '携程旅行', url: 'https://www.ctrip.com', desc: '机票酒店旅游预订', color: '#2577e3', cat: 'life' },
  { name: '马蜂窝', url: 'https://www.mafengwo.cn', desc: '旅游攻略与目的地社区', color: '#c8372d', cat: 'life' },
  { name: '飞猪', url: 'https://www.fliggy.com', desc: '在线旅行预订', color: '#ff6a00', cat: 'life' },
  { name: '去哪儿', url: 'https://www.qunar.com', desc: '机票酒店比价', color: '#2b7cf3', cat: 'life' },
  { name: '大众点评', url: 'https://www.dianping.com', desc: '本地商户评价与团购', color: '#ff6633', cat: 'life' },
  { name: '饿了么', url: 'https://www.ele.me', desc: '外卖与即时配送', color: '#0095ff', cat: 'life' },
  { name: 'Keep', url: 'https://www.gotokeep.com', desc: '健身课程与运动记录', color: '#19b955', cat: 'life' },
  { name: '丁香医生', url: 'https://dxy.com', desc: '健康科普与问诊', color: '#2b7cf3', cat: 'life' },
  { name: '好大夫在线', url: 'https://www.haodf.com', desc: '医生咨询与挂号', color: '#2b7cf3', cat: 'life' },

  /* ---------------- 体育健身 ---------------- */
  { name: '虎扑', url: 'https://www.hupu.com', desc: '体育赛事与球迷社区', color: '#177245', cat: 'sports' },
  { name: '懂球帝', url: 'https://www.dongqiudi.com', desc: '足球资讯与数据', color: '#2b7cf3', cat: 'sports' },
  { name: '直播吧', url: 'https://www.zhibo8.cc', desc: '赛事直播与讨论', color: '#e5322d', cat: 'sports' },
  { name: '腾讯体育', url: 'https://sports.qq.com', desc: '赛事直播与新闻', color: '#1677ff', cat: 'sports' },
  { name: '新浪体育', url: 'https://sports.sina.com.cn', desc: '综合体育资讯', color: '#e6162d', cat: 'sports' },
  { name: 'ESPN', url: 'https://www.espn.com', desc: '全球体育新闻与比分', color: '#d50a0a', cat: 'sports' },
  { name: 'NBA', url: 'https://www.nba.com', desc: 'NBA 官方赛事与数据', color: '#1d428a', cat: 'sports' },

  /* ---------------- 创作者后台与投放（平台内部入口） ---------------- */
  { name: 'B站创作中心', url: 'https://member.bilibili.com', desc: 'UP 主投稿、数据与稿件管理', color: '#fb7299', cat: 'creator-backstage' },
  { name: '抖音创作者中心', url: 'https://creator.douyin.com', desc: '作品数据、变现与创作工具', color: '#111111', cat: 'creator-backstage' },
  { name: '小红书创作服务', url: 'https://creator.xiaohongshu.com', desc: '笔记数据、蒲公英与商业合作', color: '#ff2741', cat: 'creator-backstage' },
  { name: '视频号助手', url: 'https://channels.weixin.qq.com', desc: '视频号内容、直播与数据后台', color: '#07c160', cat: 'creator-backstage' },
  { name: 'YouTube Studio', url: 'https://studio.youtube.com', desc: '频道数据、评论与收益后台', color: '#ff0000', cat: 'creator-backstage' },
  { name: '百家号', url: 'https://baijiahao.baidu.com', desc: '百度内容创作与分发后台', color: '#2932e1', cat: 'creator-backstage' },
  { name: '头条号', url: 'https://mp.toutiao.com', desc: '今日头条内容创作后台', color: '#e1251b', cat: 'creator-backstage' },
  { name: '巨量引擎', url: 'https://www.oceanengine.com', desc: '字节广告投放与营销平台', color: '#2b7cf3', cat: 'creator-backstage' },
  { name: '巨量星图', url: 'https://www.xingtu.cn', desc: '达人商单与内容合作平台', color: '#111111', cat: 'creator-backstage' },
  { name: '巨量算数', url: 'https://trendinsight.oceanengine.com', desc: '官方内容趋势与人群画像', color: '#325ab4', cat: 'creator-backstage' },
  { name: '腾讯广告', url: 'https://e.qq.com', desc: '腾讯系广告投放后台', color: '#1677ff', cat: 'creator-backstage' },
  { name: '百度营销', url: 'https://e.baidu.com', desc: '搜索与信息流广告投放', color: '#2932e1', cat: 'creator-backstage' },
  { name: '阿里妈妈', url: 'https://www.alimama.com', desc: '淘系营销与达摩盘', color: '#ff6a00', cat: 'creator-backstage' },

  /* ---------------- 行业数据与榜单（影视 / 短视频 / 市场研究） ---------------- */
  { name: '灯塔专业版', url: 'https://dengta.taopiaopiao.com', desc: '阿里影视宣发与票房数据', color: '#ff6a00', cat: 'industry-data' },
  { name: '猫眼专业版', url: 'https://pro.maoyan.com', desc: '实时票房、排片与宣发数据', color: '#f03d37', cat: 'industry-data' },
  { name: '艺恩数据', url: 'https://www.endata.com.cn', desc: '影视内容与市场研究数据', color: '#2b7cf3', cat: 'industry-data' },
  { name: '云合数据', url: 'https://www.enlightent.cn', desc: '正片有效播放与剧集评级', color: '#1a6fc4', cat: 'industry-data' },
  { name: '中国票房', url: 'http://www.cbooo.cn', desc: '国内电影票房历史数据', color: '#c0392b', cat: 'industry-data' },
  { name: 'Box Office Mojo', url: 'https://www.boxofficemojo.com', desc: '全球电影票房数据库', color: '#f8c51c', cat: 'industry-data' },
  { name: '新榜', url: 'https://www.newrank.cn', desc: '新媒体账号价值与内容榜单', color: '#2b7cf3', cat: 'industry-data' },
  { name: '蝉妈妈', url: 'https://www.chanmama.com', desc: '抖音直播电商与商品数据', color: '#ff6a00', cat: 'industry-data' },
  { name: '飞瓜数据', url: 'https://feigua.cn', desc: '抖快 B 站达人投放分析', color: '#ff6a00', cat: 'industry-data' },
  { name: '灰豚数据', url: 'https://www.huitun.com', desc: '直播电商选品与达人筛查', color: '#5b4cff', cat: 'industry-data' },
  { name: '百度指数', url: 'https://index.baidu.com', desc: '关键词搜索趋势与人群画像', color: '#2932e1', cat: 'industry-data' },
  { name: '艾瑞网', url: 'https://www.iresearch.com.cn', desc: '互联网与新兴产业研究报告', color: '#2b7cf3', cat: 'industry-data' },
  { name: '易观分析', url: 'https://www.analysys.cn', desc: '数智化产业研究与报告', color: '#2b7cf3', cat: 'industry-data' },
  { name: '199IT', url: 'https://www.199it.com', desc: '行业数据报告聚合', color: '#e5322d', cat: 'industry-data' },
  { name: 'IT 桔子', url: 'https://www.itjuzi.com', desc: '创投融资与竞品数据库', color: '#ff6a00', cat: 'industry-data' },

  /* ---------------- 后期制作与交付（行业内工具链） ---------------- */
  { name: 'Frame.io', url: 'https://frame.io', desc: '逐帧审片批注与版本比对', color: '#5b4cff', cat: 'post' },
  { name: 'Filestage', url: 'https://filestage.io', desc: '客户审片与审批留痕', color: '#3b5bff', cat: 'post' },
  { name: 'Wipster', url: 'https://wipster.io', desc: '视频时间线评论与交付', color: '#00b38a', cat: 'post' },
  { name: 'iconik', url: 'https://www.iconik.io', desc: '云端媒体资产与代理审片', color: '#2b7cf3', cat: 'post' },
  { name: 'Shutter Encoder', url: 'https://www.shutterencoder.com', desc: '剪辑师做的转码 / 代理 / 挂字幕工具', color: '#e5322d', cat: 'post' },
  { name: 'HandBrake', url: 'https://handbrake.fr', desc: '开源视频转码与压缩', color: '#d3392b', cat: 'post' },
  { name: 'MediaInfo', url: 'https://mediaarea.net/en/MediaInfo', desc: '查看素材编码参数与交付规格', color: '#2b7cf3', cat: 'post' },
  { name: 'FFmpeg', url: 'https://ffmpeg.org', desc: '音视频处理命令行工具链', color: '#4c8bf5', cat: 'post' },
  { name: 'MKVToolNix', url: 'https://mkvtoolnix.download', desc: 'MKV 封装、轨道与字幕处理', color: '#2b7cf3', cat: 'post' },
  { name: 'Aegisub', url: 'https://aegisub.org', desc: '专业字幕制作与时间轴', color: '#2b7cf3', cat: 'post' },
  { name: 'OpenSubtitles', url: 'https://www.opensubtitles.org', desc: '多语言字幕库', color: '#e8a13a', cat: 'post' },
  { name: '字幕库', url: 'https://www.zimuku.cn', desc: '中文影视剧字幕下载', color: '#2b7cf3', cat: 'post' },
  { name: 'ACES Central', url: 'https://acescentral.com', desc: 'ACES 色彩管理与工作流社区', color: '#111111', cat: 'post' },
  { name: 'SMPTE', url: 'https://www.smpte.org', desc: '影视技术标准与规范组织', color: '#1a6fc4', cat: 'post' },

  /* ---------------- 商用授权与版权（素材能不能商用的关键） ---------------- */
  { name: 'Artgrid', url: 'https://artgrid.io', desc: '订阅制商用视频素材', color: '#111111', cat: 'licensing' },
  { name: 'Storyblocks', url: 'https://www.storyblocks.com', desc: '商用视频 / 音频 / 图片订阅', color: '#2b7cf3', cat: 'licensing' },
  { name: 'Envato Elements', url: 'https://elements.envato.com', desc: '模板 / 素材 / 字体订阅授权', color: '#19b955', cat: 'licensing' },
  { name: 'Pond5', url: 'https://www.pond5.com', desc: '影视级素材与音乐授权', color: '#e5322d', cat: 'licensing' },
  { name: 'Artlist', url: 'https://artlist.io', desc: '商用音乐与音效订阅', color: '#111111', cat: 'licensing' },
  { name: 'Musicbed', url: 'https://www.musicbed.com', desc: '影视配乐授权', color: '#111111', cat: 'licensing' },
  { name: 'Soundstripe', url: 'https://www.soundstripe.com', desc: '创作者商用音乐库', color: '#5b4cff', cat: 'licensing' },
  { name: 'AudioJungle', url: 'https://audiojungle.net', desc: '单曲购买式音乐音效', color: '#19b955', cat: 'licensing' },
  { name: '视觉中国', url: 'https://www.vcg.com', desc: '中文商业图库与版权管理', color: '#2b7cf3', cat: 'licensing' },
  { name: '图虫', url: 'https://tuchong.com', desc: '摄影社区与正版图片', color: '#2b7cf3', cat: 'licensing' },
  { name: 'Getty Images', url: 'https://www.gettyimages.com', desc: '国际商业图片与素材', color: '#111111', cat: 'licensing' },
  { name: 'Shutterstock', url: 'https://www.shutterstock.com', desc: '国际图库与视频素材', color: '#e5322d', cat: 'licensing' },
  { name: '方正字库', url: 'https://www.foundertype.com', desc: '中文字体商用授权查询', color: '#c0392b', cat: 'licensing' },
  { name: '汉仪字库', url: 'https://www.hanyi.com.cn', desc: '中文字体授权与购买', color: '#c0392b', cat: 'licensing' },
  { name: 'Adobe Fonts', url: 'https://fonts.adobe.com', desc: 'CC 订阅内含商用字体', color: '#e5322d', cat: 'licensing' },

  /* ---------------- 内容合规与备案（做内容绕不开的官方入口） ---------------- */
  { name: '中国版权保护中心', url: 'https://www.ccopyright.com.cn', desc: '作品著作权登记与公告', color: '#1a6fc4', cat: 'compliance' },
  { name: '国家版权局', url: 'https://www.ncac.gov.cn', desc: '版权政策与作品登记机关名录', color: '#c0392b', cat: 'compliance' },
  { name: '广电总局', url: 'https://www.nrta.gov.cn', desc: '网络视听与剧片管理政策', color: '#c0392b', cat: 'compliance' },
  { name: '网络视听备案系统', url: 'https://wlbeian.abp2003.cn', desc: '微短剧 / 网络电影规划备案', color: '#2b7cf3', cat: 'compliance' },
  { name: '中央网信办', url: 'https://www.cac.gov.cn', desc: '内容治理与算法 / AI 政策', color: '#c0392b', cat: 'compliance' },
  { name: '新技术新应用备案', url: 'https://beian.cac.gov.cn', desc: '生成式 AI / 算法 / 深度合成备案', color: '#1a6fc4', cat: 'compliance' },
  { name: '国家新闻出版署', url: 'https://www.nppa.gov.cn', desc: '游戏版号与出版物审批', color: '#c0392b', cat: 'compliance' },
  { name: '中国互联网辟谣平台', url: 'https://www.piyao.org.cn', desc: '核实网传信息与谣言', color: '#2b7cf3', cat: 'compliance' },

  /* ---------------- 行业社区与器材 ---------------- */
  { name: '影视工业网', url: 'https://www.107cine.com', desc: '影视制作技术与器材社区', color: '#111111', cat: 'pro-community' },
  { name: '新片场', url: 'https://www.xinpianchang.com', desc: '创作人作品与创作社区', color: '#111111', cat: 'pro-community' },
  { name: 'V 电影', url: 'https://www.vmovier.com', desc: '短片展映与创作灵感', color: '#111111', cat: 'pro-community' },
  { name: 'Blackmagic Design', url: 'https://www.blackmagicdesign.com', desc: '达芬奇 / 摄影机与后期硬件', color: '#111111', cat: 'pro-community' },
  { name: 'ARRI', url: 'https://www.arri.com', desc: '电影摄影机与灯光资料', color: '#c0392b', cat: 'pro-community' },
  { name: 'RED', url: 'https://www.red.com', desc: '数字电影机与素材工作流', color: '#c0392b', cat: 'pro-community' },
  { name: 'DJI', url: 'https://www.dji.com', desc: '航拍与稳定器设备', color: '#111111', cat: 'pro-community' },
  { name: 'B&H', url: 'https://www.bhphotovideo.com', desc: '影视器材与参数选购', color: '#e8a13a', cat: 'pro-community' },
  { name: 'CineD', url: 'https://www.cined.com', desc: '器材实测与影视技术报道', color: '#2b7cf3', cat: 'pro-community' },
  { name: 'No Film School', url: 'https://nofilmschool.com', desc: '独立 filmmaker 实操经验', color: '#111111', cat: 'pro-community' },
  { name: 'PetaPixel', url: 'https://petapixel.com', desc: '影像器材与行业动态', color: '#e5322d', cat: 'pro-community' },

  /* ---------------- 个人政务 ---------------- */
  { name: '中国政府网', url: 'https://www.gov.cn', desc: '国务院政策与文件库', color: '#c0392b', cat: 'gov-person' },
  { name: '国家政务服务平台', url: 'https://gjzwfw.www.gov.cn', desc: '跨省通办与电子证照', color: '#c0392b', cat: 'gov-person' },
  { name: '国家社保公共服务平台', url: 'https://si.12333.gov.cn', desc: '社保查询、转移与待遇测算', color: '#1a6fc4', cat: 'gov-person' },
  { name: '国家税务总局', url: 'https://www.chinatax.gov.cn', desc: '个税、政策与办税入口', color: '#1a6fc4', cat: 'gov-person' },
  { name: '央行征信中心', url: 'https://www.pbccrc.org.cn', desc: '个人信用报告查询', color: '#c0392b', cat: 'gov-person' },
  { name: '12315', url: 'https://www.12315.cn', desc: '消费投诉与举报', color: '#e5322d', cat: 'gov-person' },
  { name: '国家医保局', url: 'https://www.nhsa.gov.cn', desc: '医保政策与药品目录', color: '#1a6fc4', cat: 'gov-person' },
  { name: '学信网', url: 'https://www.chsi.com.cn', desc: '学历学籍与成绩认证', color: '#1a6fc4', cat: 'gov-person' },
  { name: '中国人事考试网', url: 'http://www.cpta.com.cn', desc: '职业资格考试报名与成绩', color: '#1a6fc4', cat: 'gov-person' },
  { name: '国家移民管理局', url: 'https://www.nia.gov.cn', desc: '出入境证件与签注预约', color: '#1a6fc4', cat: 'gov-person' },

  /* ---------------- 企业政务 ---------------- */
  { name: '国家企业信用公示系统', url: 'https://www.gsxt.gov.cn', desc: '工商登记、年报与经营异常', color: '#c0392b', cat: 'gov-biz' },
  { name: '信用中国', url: 'https://www.creditchina.gov.cn', desc: '失信名单与红黑名单', color: '#c0392b', cat: 'gov-biz' },
  { name: '发票查验平台', url: 'https://inv-veri.chinatax.gov.cn', desc: '全国增值税发票真伪查验', color: '#1a6fc4', cat: 'gov-biz' },
  { name: '电子税务局', url: 'https://etax.chinatax.gov.cn', desc: '企业申报、开票与税务数字账户', color: '#1a6fc4', cat: 'gov-biz' },
  { name: 'ICP 备案查询', url: 'https://beian.miit.gov.cn', desc: '域名 / App 备案与接入查询', color: '#1a6fc4', cat: 'gov-biz' },
  { name: '工业和信息化部', url: 'https://www.miit.gov.cn', desc: '电信与互联网行业管理', color: '#c0392b', cat: 'gov-biz' },
  { name: '国家知识产权局', url: 'https://www.cnipa.gov.cn', desc: '专利、商标与地理标志', color: '#c0392b', cat: 'gov-biz' },
  { name: '中国商标网', url: 'https://sbj.cnipa.gov.cn', desc: '商标查询与注册申请', color: '#1a6fc4', cat: 'gov-biz' },
  { name: '中国政府采购网', url: 'https://www.ccgp.gov.cn', desc: '政府采购公告与中标结果', color: '#c0392b', cat: 'gov-biz' },
  { name: '全国公共资源交易平台', url: 'https://www.ggzy.gov.cn', desc: '招投标与交易信息汇总', color: '#1a6fc4', cat: 'gov-biz' },
  { name: '中国国际贸易单一窗口', url: 'https://www.singlewindow.cn', desc: '报关、退税与跨境贸易', color: '#1a6fc4', cat: 'gov-biz' },
  { name: '海关总署', url: 'http://www.customs.gov.cn', desc: '进出口监管与统计数据', color: '#c0392b', cat: 'gov-biz' },
  { name: '国家外汇管理局', url: 'https://www.safe.gov.cn', desc: '跨境收支与外汇政策', color: '#c0392b', cat: 'gov-biz' },
  { name: '统一社会信用代码查询', url: 'https://www.cods.org.cn', desc: '组织机构代码的权威核验', color: '#1a6fc4', cat: 'gov-biz' },

  /* ---------------- 公共数据与法规（偏门但权威） ---------------- */
  { name: '国家法律法规数据库', url: 'https://flk.npc.gov.cn', desc: '法律、行政法规权威文本', color: '#c0392b', cat: 'gov-data' },
  { name: '中国裁判文书网', url: 'https://wenshu.court.gov.cn', desc: '法院公开裁判文书检索', color: '#c0392b', cat: 'gov-data' },
  { name: '中国执行信息公开网', url: 'https://zxgk.court.gov.cn', desc: '失信被执行人与限高查询', color: '#c0392b', cat: 'gov-data' },
  { name: '人民法院案例库', url: 'https://rmfyalk.court.gov.cn', desc: '最高法权威参考案例', color: '#c0392b', cat: 'gov-data' },
  { name: '国家标准全文公开系统', url: 'https://openstd.samr.gov.cn', desc: 'GB 国家标准全文免费查阅', color: '#1a6fc4', cat: 'gov-data' },
  { name: '全国标准信息公共服务平台', url: 'https://std.samr.gov.cn', desc: '国标 / 行标 / 地标检索', color: '#1a6fc4', cat: 'gov-data' },
  { name: '专利检索及分析', url: 'https://pss-system.cponline.cnipa.gov.cn', desc: '专利全文与技术趋势分析', color: '#1a6fc4', cat: 'gov-data' },
  { name: '国家统计局数据', url: 'https://data.stats.gov.cn', desc: '宏观 / 行业 / 地区统计数据', color: '#c0392b', cat: 'gov-data' },
  { name: '巨潮资讯网', url: 'https://www.cninfo.com.cn', desc: '上市公司公告与财报原文', color: '#c0392b', cat: 'gov-data' },
  { name: '全国股转系统', url: 'https://www.neeq.com.cn', desc: '新三板挂牌公司披露', color: '#1a6fc4', cat: 'gov-data' },
  { name: '市场监管处罚文书网', url: 'https://cfws.samr.gov.cn', desc: '行政处罚决定书检索', color: '#1a6fc4', cat: 'gov-data' },
  { name: '国家图书馆', url: 'https://www.nlc.cn', desc: '数字资源、古籍与文献服务', color: '#c0392b', cat: 'gov-data' },
  { name: '北大法宝', url: 'https://www.pkulaw.com', desc: '法律检索与司法案例库', color: '#1a6fc4', cat: 'gov-data' },
  { name: '万方数据', url: 'https://www.wanfangdata.com.cn', desc: '学术与学位论文检索', color: '#1a6fc4', cat: 'gov-data' },
  { name: '天眼查', url: 'https://www.tianyancha.com', desc: '企业股权与风险关系图谱', color: '#2b7cf3', cat: 'gov-data' },
  { name: '企查查', url: 'https://www.qcc.com', desc: '企业工商与实控人穿透', color: '#2b7cf3', cat: 'gov-data' },
  { name: '爱企查', url: 'https://aiqicha.baidu.com', desc: '免费企业基础信息核验', color: '#2932e1', cat: 'gov-data' },
];

/** 组合筛选：场景组 + 细分分类 + 关键词。关键词非空时跨全库搜索（与旧行为一致）。 */
export function presetsByScope(groupId = 'all', catId = 'all', keyword = '') {
  const kw = String(keyword || '').trim().toLowerCase();
  const isFeatured = catId === 'popular';
  return PRESET_SITES.filter((s) => {
    if (kw) {
      return s.name.toLowerCase().includes(kw)
        || String(s.desc || '').toLowerCase().includes(kw)
        || s.url.toLowerCase().includes(kw);
    }
    const groupOk = isFeatured || !groupId || groupId === 'all' || categoryGroup(s.cat) === groupId;
    const catOk = !catId || catId === 'all' || (isFeatured ? !!s.featured : s.cat === catId);
    return groupOk && catOk;
  });
}

/** 兼容旧调用：单分类筛选 */
export function presetsByCategory(catId, keyword = '') {
  return presetsByScope('all', catId, keyword);
}
