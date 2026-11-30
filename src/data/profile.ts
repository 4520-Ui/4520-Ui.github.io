/** Public profile. Keep private résumé fields out of the published site. */
export const profile = {
  name: 'Evan Wu',
  displayName: 'Evan',
  initials: 'EW',
  tagline: '边学边做，认真记录。',
  bio: '我是 Evan Wu，集成电路专业本科生，主要在学 CPU 架构、FPGA 和计算机系统。做过 RISC-V 五级流水线 CPU，目前在整理 CATS-R4 架构。平时喜欢健身、阅读和动漫。',
  email: 'whystop0909@gmail.com',
  location: '欢迎线上交流',
  education: [
    {
      period: '本科阶段',
      title: '集成电路与集成系统',
      organization: '持续学习中',
      description: '学习数字设计、计算机体系结构和计算机系统，通过项目加深理解。',
    },
  ],
  awards: [
    { year: '2025–2026', title: '国家奖学金', level: '校级记录' },
    { year: '大学期间', title: '数学竞赛省三等奖', level: '省级' },
    { year: '大学期间', title: '美国大学生数学建模竞赛 S 奖', level: '国际赛事' },
  ],
  experiences: [
    {
      period: '技术实践',
      title: '从计算机体系结构到 RISC-V',
      organization: 'RISC-V / FPGA',
      description: '自学计算机体系结构，自主搭建 RISC-V 五级流水线 CPU，把学习推进到具体的硬件实现。',
    },
    {
      period: '架构探索',
      title: 'CATS-R4 结构整理',
      organization: 'AI 硬件与数据流',
      description: '整理数据通路、上下文管理和模块接口，记录设计思路与待解决的问题。',
    },
    {
      period: '跨域探索',
      title: '数学、建模与嵌入式系统',
      organization: '学习与实践',
      description: '也接触数学建模和嵌入式系统，练习拆解问题和验证想法。',
    },
    {
      period: '课堂之外',
      title: '健身、阅读与探索',
      organization: '生活练习',
      description: '喜欢健身、阅读和动漫，也想尝试爬山、潜水和羽毛球。',
    },
  ],
  skills: [
    {
      title: '数字设计',
      items: ['Verilog', 'RISC-V', '五级流水线 CPU', 'FPGA'],
    },
    {
      title: '系统与接口',
      items: ['C', 'AXI', 'DMA', 'FIFO', 'UART'],
    },
    {
      title: '正在探索',
      items: ['ysyx（一生一芯）', 'Linux', 'Attention 硬件加速', '软硬件协同'],
    },
  ],
  interests: ['健身与运动探索', '阅读与自我成长', '心理学与沟通', '动漫与故事'],
  now: [
    { label: '架构', text: '整理 CATS-R4 架构，记录模块关系和设计中的问题。' },
    { label: '写作', text: '分享 Obsidian + Codex 知识系统、工程 Skills 和 Overdefense 的完整笔记。' },
    { label: '生活', text: '继续健身和阅读，慢慢尝试新的爱好。' },
  ],
  socials: [] as { label: string; url: string }[],
  resumeUrl: undefined as string | undefined,
};
