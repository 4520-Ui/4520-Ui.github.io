/**
 * 关于页的兴趣内容。图片只给精选作品使用，其余作品保留文字卡片，
 * 这样页面有真实的视觉入口，也不会为了凑数量抓取整套作品库。
 */
export const interests = [
  { id: 'movement', title: '喜欢健身，也想探索更多', short: '健身与探索', category: '运动', color: 'blue', symbol: '↗', tags: ['保持运动', '身体练习'], description: '健身是我比较喜欢的运动，跑酷也是兴趣之一。还想尝试爬山、潜水和羽毛球，慢慢探索更多爱好。', photoLabel: '动作练习', image: '/images/about/about-collage.jpg', imageAlt: '蓝橙纸贴拼贴中的运动与学习场景' },
  { id: 'stories', title: '喜欢动漫与游戏', short: '动漫与游戏', category: '故事', color: 'purple', symbol: '✦', tags: ['动漫', '游戏', '世界观'], description: '喜欢有意思的世界观，也会因为一个角色记住整部作品。游戏里尤其喜欢探索的过程。', photoLabel: '作品墙', image: '/images/interests/anime/sword-art-online.jpg', imageAlt: '刀剑神域宣传封面' },
  { id: 'reading', title: '阅读，也认识自己', short: '阅读与成长', category: '阅读', color: 'green', symbol: 'Aa', tags: ['阅读', '自我成长'], description: '常看成长、心理学和沟通相关的书。读到有用的地方就记下来，看看能不能用在自己的生活里。', photoLabel: '阅读记录', image: '/images/interests/books/atomic-habits.jpg', imageAlt: '原子习惯书籍封面' },
  { id: 'conversation', title: '好奇人与人的连接', short: '心理学与沟通', category: '交流', color: 'orange', symbol: '…', tags: ['心理学', '沟通'], description: '对心理学和沟通挺感兴趣。想多理解一点别人，也练习把自己的想法讲明白。', photoLabel: '观察与表达', image: '/images/about/about-collage.jpg', imageAlt: '带有阅读笔记的蓝橙纸贴拼贴' },
] as const;

export const journeys = {
  stories: {
    label: '动画与游戏',
    title: '喜欢的故事，喜欢的角色。',
    description: '从《刀剑神域》到《孤独摇滚》，我喜欢的作品挺杂。麻衣、三玖、山田凉、蕾塞和薇尔莉特，都是想单独放在这里的角色。',
    note: '游戏这边，先收下《空洞骑士》《丝之歌》和《奥日与黑暗森林》。',
  },
  reading: {
    label: '阅读',
    title: '读书的时候，也想想自己。',
    description: '习惯怎么养成，遇到压力怎么调整，跟别人沟通时哪里容易出问题，这些都是我读书时关心的话题。',
    note: '下面是我喜欢的书。笔记和实践心得会继续放到“记录”里。',
  },
} as const;

export type FavoriteWork = {
  title: string;
  meta: string;
  line: string;
  category: '动画' | '游戏' | '书籍';
  mark: string;
  tone: 'blue' | 'orange' | 'purple' | 'green';
  image?: string;
  imageAlt?: string;
  sourceLabel?: string;
  sourceUrl?: string;
};

export const favoriteWorks: FavoriteWork[] = [
  { title: '刀剑神域', meta: '动画', line: '喜欢冒险，也喜欢那种走进另一个世界的感觉。', category: '动画', mark: 'SAO', tone: 'blue', image: '/images/interests/anime/sword-art-online.jpg', imageAlt: '刀剑神域宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/11757' },
  { title: '辉夜大小姐想让我告白', meta: '动画', line: '看聪明人谈恋爱也会手忙脚乱，就挺有意思。', category: '动画', mark: 'KAGUYA', tone: 'orange', image: '/images/interests/anime/kaguya.jpg', imageAlt: '辉夜大小姐想让我告白宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/101921' },
  { title: '青春猪头少年不会梦到兔女郎学姐', meta: '角色：樱岛麻衣', line: '偏爱麻衣，想给她在这里留个位置。', category: '动画', mark: 'MAI', tone: 'purple', image: '/images/interests/anime/mai.jpg', imageAlt: '青春猪头少年不会梦到兔女郎学姐宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/101291' },
  { title: '山田君与 Lv999 的恋人', meta: '动画', line: '轻松的恋爱故事，看起来很舒服。', category: '动画', mark: 'Lv999', tone: 'green', image: '/images/interests/anime/yamada-lv999.jpg', imageAlt: '山田君与 Lv999 的恋人宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/154965' },
  { title: 'CLANNAD', meta: '动画', line: '关于日常、成长，还有家。', category: '动画', mark: 'CLANNAD', tone: 'orange', image: '/images/interests/anime/clannad.jpg', imageAlt: 'CLANNAD 宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/2167' },
  { title: '玉子的爱情故事', meta: '动画电影', line: '喜欢这种慢慢靠近的日常。', category: '动画', mark: 'TAMAKO', tone: 'blue', image: '/images/interests/anime/tamako-love-story.jpg', imageAlt: '玉子的爱情故事宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/20519' },
  { title: '斩赤红之瞳', meta: '动画', line: '残酷的故事，也有让人记住的角色。', category: '动画', mark: 'AKAME', tone: 'purple', image: '/images/interests/anime/akame-ga-kill.jpg', imageAlt: '斩赤红之瞳宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/20613' },
  { title: '五等分的花嫁', meta: '角色：中野三玖', line: '五姐妹里面，我偏爱三玖。', category: '动画', mark: 'MIKU', tone: 'blue', image: '/images/interests/anime/quintessential-quintuplets.jpg', imageAlt: '五等分的花嫁宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/103572' },
  { title: '罪恶王冠', meta: '动画', line: '画面和音乐都很有记忆点。', category: '动画', mark: 'GUILTY', tone: 'orange', image: '/images/interests/anime/guilty-crown.jpg', imageAlt: '罪恶王冠宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/10793' },
  { title: '天气之子', meta: '动画电影', line: '雨天、晴天，还有青春里的选择。', category: '动画', mark: 'SUN', tone: 'green', image: '/images/interests/anime/weathering-with-you.jpg', imageAlt: '天气之子宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/106286' },
  { title: '夏洛特', meta: '角色：乙坂有宇', line: '喜欢乙坂有宇这个角色。', category: '动画', mark: 'CHARLOTTE', tone: 'purple', image: '/images/interests/anime/charlotte.jpg', imageAlt: '夏洛特宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/20997' },
  { title: '孤独摇滚', meta: '角色：山田凉', line: '最喜欢山田凉。', category: '动画', mark: 'BOCCHI', tone: 'blue', image: '/images/interests/anime/bocchi.jpg', imageAlt: '孤独摇滚乐队演出宣传图', sourceLabel: 'Alpha Coders', sourceUrl: 'https://wall.alphacoders.com/big.php?i=1296273' },
  { title: '夏日重现', meta: '角色：慎平 / 潮', line: '喜欢慎平和潮，也喜欢追着谜团看下去的感觉。', category: '动画', mark: 'SUMMER', tone: 'orange', image: '/images/interests/anime/summer-time-rendering.jpg', imageAlt: '夏日重现宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/129201' },
  { title: '电锯人', meta: '角色：蕾塞', line: '偏爱蕾塞。', category: '动画', mark: 'REZE', tone: 'purple', image: '/images/interests/anime/chainsaw-man.jpg', imageAlt: '电锯人宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/127230' },
  { title: '紫罗兰永恒花园', meta: '角色：薇尔莉特', line: '薇尔莉特是我很喜欢的角色。', category: '动画', mark: 'VIOLET', tone: 'blue', image: '/images/interests/anime/violet-evergarden.jpg', imageAlt: '紫罗兰永恒花园宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/21827' },
  { title: '四月是你的谎言', meta: '动画', line: '音乐、青春，还有告别。', category: '动画', mark: 'APRIL', tone: 'orange', image: '/images/interests/anime/your-lie-in-april.jpg', imageAlt: '四月是你的谎言宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/20665' },
  { title: '声之形', meta: '动画电影', line: '关于道歉，也关于怎么重新走近别人。', category: '动画', mark: 'VOICE', tone: 'green', image: '/images/interests/anime/a-silent-voice.jpg', imageAlt: '声之形宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/20954' },
  { title: 'DARLING in the FRANXX', meta: '角色：02', line: '喜欢 02。', category: '动画', mark: '02', tone: 'purple', image: '/images/interests/anime/darling-in-the-franxx.jpg', imageAlt: 'DARLING in the FRANXX 宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/99423' },
  { title: '你的名字。', meta: '动画电影', line: '喜欢它关于相遇和记忆的故事。', category: '动画', mark: 'KIMI', tone: 'blue', image: '/images/interests/anime/your-name.jpg', imageAlt: '你的名字。宣传封面', sourceLabel: 'AniList', sourceUrl: 'https://anilist.co/anime/21519' },
  { title: '空洞骑士', meta: '游戏', line: '探索地图、练习战斗，想继续往深处走。', category: '游戏', mark: 'HOLLOW', tone: 'blue', image: '/images/interests/games/hollow-knight.jpg', imageAlt: '空洞骑士 Steam 宣传图', sourceLabel: 'Steam', sourceUrl: 'https://store.steampowered.com/app/367520/Hollow_Knight/' },
  { title: '空洞骑士：丝之歌', meta: '游戏', line: '喜欢它的探索感，也收进这面游戏墙。', category: '游戏', mark: 'SILKSONG', tone: 'orange', image: '/images/interests/games/silksong.jpg', imageAlt: '空洞骑士：丝之歌 Steam 宣传图', sourceLabel: 'Steam', sourceUrl: 'https://store.steampowered.com/app/1030300/Hollow_Knight_Silksong/' },
  { title: '奥日与黑暗森林', meta: '游戏', line: '美术和移动的手感都很吸引我。', category: '游戏', mark: 'ORI', tone: 'green', image: '/images/interests/games/ori-blind-forest.jpg', imageAlt: '奥日与黑暗森林 Steam 宣传图', sourceLabel: 'Steam', sourceUrl: 'https://store.steampowered.com/app/261570/Ori_and_the_Blind_Forest/' },
  { title: '纳瓦尔宝典', meta: 'Eric Jorgenson', line: '关于时间、选择和长期积累，想反复翻翻。', category: '书籍', mark: 'NAVAL', tone: 'orange', image: '/images/interests/books/naval.jpg', imageAlt: '纳瓦尔宝典书籍封面', sourceLabel: 'Open Library', sourceUrl: 'https://openlibrary.org/books/OL36909903M' },
  { title: '原子习惯', meta: 'James Clear', line: '先把习惯拆小，看看今天能做哪一步。', category: '书籍', mark: 'HABITS', tone: 'green', image: '/images/interests/books/atomic-habits.jpg', imageAlt: '原子习惯书籍封面', sourceLabel: 'Open Library', sourceUrl: 'https://openlibrary.org/books/OL28288244M' },
  { title: '番茄工作法图解', meta: 'Staffan Nöteberg', line: '专注一段，休息一下，再继续。', category: '书籍', mark: '25:00', tone: 'blue', image: '/images/interests/books/pomodoro.jpg', imageAlt: '番茄工作法图解书籍封面', sourceLabel: 'Open Library', sourceUrl: 'https://openlibrary.org/works/OL16958233W/Pomodoro_Technique_illustrated' },
  { title: '心力', meta: '邓亚萍', line: '遇到压力时，怎么调整自己的状态。', category: '书籍', mark: 'FOCUS', tone: 'purple', image: '/images/interests/books/mental-strength.jpg', imageAlt: '邓亚萍《心力》书籍封面', sourceLabel: '新华书店', sourceUrl: 'https://item.xhsd.com/items/110000104506248' },
  { title: '富兰克林自传', meta: 'Benjamin Franklin', line: '看看一个人怎么记录和调整自己的生活。', category: '书籍', mark: 'B.F.', tone: 'orange', image: '/images/interests/books/benjamin-franklin.jpg', imageAlt: '富兰克林自传书籍封面', sourceLabel: 'Open Library', sourceUrl: 'https://openlibrary.org/books/OL7080181M' },
  { title: '原则', meta: 'Ray Dalio', line: '做完决定，回头看看依据是什么。', category: '书籍', mark: 'PRINCIPLES', tone: 'blue', image: '/images/interests/books/principles.jpg', imageAlt: '原则书籍封面', sourceLabel: 'Open Library', sourceUrl: 'https://openlibrary.org/books/OL29763513M' },
  { title: '穷查理宝典', meta: 'Charlie Munger', line: '换几个角度想同一个问题。', category: '书籍', mark: 'MENTAL', tone: 'green', image: '/images/interests/books/poor-charlie.jpg', imageAlt: '穷查理宝典书籍封面', sourceLabel: 'Open Library', sourceUrl: 'https://openlibrary.org/books/OL3561186M' },
  { title: '乌合之众', meta: 'Gustave Le Bon', line: '了解群体，也留意自己有没有跟着走。', category: '书籍', mark: 'CROWD', tone: 'purple', image: '/images/interests/books/crowd.jpg', imageAlt: '乌合之众英文版书籍封面', sourceLabel: 'Open Library', sourceUrl: 'https://openlibrary.org/works/OL301829W/Psychologie_des_foules?edition=ia:crowd00bong' },
  { title: '卡耐基演讲与口才', meta: 'Dale Carnegie', line: '演讲和表达，也需要反复练习。', category: '书籍', mark: 'SPEAK', tone: 'orange', image: '/images/interests/books/carnegie.jpg', imageAlt: '卡耐基演讲与口才书籍封面', sourceLabel: '三民书局', sourceUrl: 'https://www.sanmin.com.tw/product/index/002992732' },
  { title: '人性的弱点', meta: 'Dale Carnegie', line: '读沟通方法，也想想自己和别人怎么相处。', category: '书籍', mark: 'PEOPLE', tone: 'blue', image: '/images/interests/books/human-nature-weakness.jpg', imageAlt: '人性的弱点书籍封面', sourceLabel: 'Open Library', sourceUrl: 'https://openlibrary.org/books/OL36619788M' },
  { title: '洞察：精确观察和有效沟通的艺术', meta: '观察与沟通', line: '练习观察，再决定怎么回应。', category: '书籍', mark: 'NOTICE', tone: 'green', image: '/images/interests/books/visual-intelligence.jpg', imageAlt: 'Visual Intelligence 英文版书籍封面', sourceLabel: 'Open Library', sourceUrl: 'https://openlibrary.org/books/OL28878816M' },
  { title: '七堂思维成长课', meta: 'Caroline Webb', line: '换种方式思考，先别急着下结论。', category: '书籍', mark: 'THINK', tone: 'purple', image: '/images/interests/books/seven-thinking-lessons.jpg', imageAlt: '七堂思维成长课书籍封面', sourceLabel: '三民书局', sourceUrl: 'https://www.sanmin.com.tw/product/index/006848188' },
  { title: '跃迁：成为高手的技术', meta: '古典', line: '想想努力的方法，也看看自己所处的环境。', category: '书籍', mark: 'LEAP', tone: 'blue', image: '/images/interests/books/leap.jpg', imageAlt: '古典《跃迁：成为高手的技术》书籍封面', sourceLabel: '中信出版社书店', sourceUrl: 'https://detail.youzan.com/show/goods?alias=26z1h0uud1qlb&from_source=gbox_seo' },
];
