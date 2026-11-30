/** Homepage copy uses only the public identity and projects selected for this site. */
export const home = {
  name: 'Evan Wu',
  greeting: '你好，我是',
  zineLead: '学计算机系统，也动手做点东西。',
  editorLine: ['边学边做，', '把问题弄明白。'],
  introNotes: ['集成电路专业本科生', '搭建 RISC-V 五级流水线 CPU', '正在整理 CATS-R4 与公开知识分享'],
  headline: ['用好奇心', '与动手实践', '理解计算机系统'],
  tags: ['CPU 架构', 'FPGA / RTL', '系统探索'],
  welcome: '欢迎来到我的个人网站！',
  introduction: '你好，我是 Evan Wu。',
  subtitle: '这里放项目、笔记，也放我的兴趣。',
  points: [
    { emphasis: '我正在学习集成电路与计算机系统', text: '，关注数字设计、计算机体系结构和软硬件协同。' },
    { emphasis: '我搭建过 RISC-V 五级流水线 CPU', text: '，接下来会把设计和调试中遇到的问题详细记下来。' },
    { emphasis: '我也在整理 CATS-R4 架构', text: '，关注模块怎么配合、数据怎么走，以及接口需要满足什么条件。' },
    { emphasis: '我喜欢健身、阅读和动漫', text: '，也想在这里分享技术之外的生活。' },
  ],
};

export const experiences = [
  {
    id: 'education', icon: 'graduation', short: '学习与成长', organization: '集成电路与系统',
    unit: '数字设计 · 计算机体系结构', role: '持续学习中', period: '本科阶段',
    points: ['正在学数字电路、计算机体系结构和系统基础。', '通过做项目，看看课上学的概念实际怎么用。', '把没弄懂的问题和后来的理解一起记下来。'],
    tags: ['集成电路', '数字设计', '体系结构', '持续学习'],
  },
  {
    id: 'riscv', icon: 'chip', short: '硬件实践', organization: 'RISC-V',
    unit: '五级流水线 CPU', role: '自主设计与搭建', period: '项目复盘整理中',
    points: ['从一条指令的执行过程出发，理解取指、译码、执行、访存和写回之间的联系。', '把自学到的计算机体系结构知识推进到具体的硬件实现。', '具体实现细节、验证过程与成果材料将在整理后补充。'],
    tags: ['RISC-V', 'Verilog', 'CPU', '项目实践'],
  },
  {
    id: 'cats', icon: 'spark', short: '架构探索', organization: 'CATS-R4',
    unit: 'AI 硬件与数据流', role: '架构整理', period: '持续整理中',
    points: ['正在梳理数据通路、上下文管理和模块接口。', '先把架构目标和模块之间的关系讲清楚。', '有了验证结果，再补上具体细节。'],
    tags: ['架构', '数据流', 'AI 硬件', '技术写作'],
  },
  {
    id: 'life', icon: 'run', short: '课堂之外', organization: '健身 · 阅读 · 探索',
    unit: '兴趣与观察', role: '保持好奇', period: '持续进行中',
    points: ['健身是我比较喜欢的日常爱好，也给阅读和其他兴趣留一些时间。', '跑酷是其中一种爱好，以后还想探索爬山、潜水和羽毛球。', '也喜欢动漫和心理学，欢迎来聊喜欢的角色或最近读的书。'],
    tags: ['健身', '阅读', '故事', '新的尝试'],
  },
] as const;

export const skillGroups = [
  { heading: '实践', groups: [
    { label: '数字设计', items: [
      { name: 'Verilog', icon: 'code', practiced: true }, { name: 'RISC-V', icon: 'chip', practiced: true },
      { name: '五级流水线 CPU', icon: 'layers', practiced: true }, { name: 'FPGA', icon: 'chip', practiced: true },
    ] },
    { label: '编程与系统', items: [
      { name: 'C', icon: 'code', practiced: true }, { name: 'Linux', icon: 'terminal', practiced: false },
      { name: 'ysyx / 一生一芯', icon: 'chip', practiced: false },
    ] },
    { label: '接口与数据流', items: [
      { name: 'AXI', icon: 'network', practiced: false }, { name: 'DMA', icon: 'arrow', practiced: false },
      { name: 'FIFO', icon: 'layers', practiced: false }, { name: 'UART', icon: 'network', practiced: false },
    ] },
    { label: '正在探索', items: [
      { name: 'Attention 硬件加速', icon: 'spark', practiced: false }, { name: '软硬件协同', icon: 'network', practiced: false },
      { name: '计算机系统', icon: 'terminal', practiced: false }, { name: '开源实践', icon: 'code', practiced: false },
    ] },
  ] },
  { heading: '兴趣', groups: [
    { label: '表达与记录', items: [
      { name: '技术写作', icon: 'pen', practiced: false }, { name: '知识整理', icon: 'book', practiced: true },
      { name: '阅读', icon: 'book', practiced: true },
    ] },
    { label: '课堂之外', items: [
      { name: '健身', icon: 'heart', practiced: true }, { name: '动漫与故事', icon: 'heart', practiced: true },
      { name: '心理学', icon: 'chat', practiced: false }, { name: '沟通与协作', icon: 'chat', practiced: true },
    ] },
  ] },
];
