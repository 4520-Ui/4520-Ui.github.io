/** Domain order and copy are independent of project Markdown content. */
export const portfolioDomains = [
  { id: 'cpu', title: 'CPU 与体系结构', color: 'orange', subtitle: '微架构 / RISC-V / 数字设计', description: '从计算机体系结构出发，通过自主搭建 RISC-V 五级流水线 CPU，理解一条指令如何在硬件中执行。' },
  { id: 'fpga', title: 'FPGA 与 RTL', color: 'blue', subtitle: 'Verilog / 接口 / 硬件验证', description: '继续学习 FPGA 与 RTL 设计，关注 AXI、DMA、FIFO、UART 等接口与模块。项目资料正在整理。' },
  { id: 'ai', title: 'AI 硬件加速', color: 'purple', subtitle: 'AI Accelerator / 软硬件协同', description: '关注 Attention 硬件加速与软硬件协同设计。完整项目与可公开的验证材料将在整理后补充。' },
  { id: 'systems', title: '系统与开源', color: 'gold', subtitle: 'Linux / ysyx / Technical Writing', description: '学习 Linux 与一生一芯，在系统实践中连接硬件、程序和运行环境，并逐步整理技术笔记。' },
] as const;

export const portfolioRoles = [
  { text: '集成电路学生', color: '#F06E1C' },
  { text: '硬件探索者', color: '#0058C0' },
  { text: '系统学习者', color: '#7B1897' },
  { text: '技术记录者', color: '#F6A200' },
];

/** Paragraph fragments preserve emphasis without storing HTML in content data. */
export const portfolioIntroduction: { text: string; tone?: 'orange' | 'blue' | 'purple' | 'gold' }[][] = [
  [
    { text: '我正在学习集成电路，关注 ' },
    { text: 'CPU 微架构', tone: 'orange' }, { text: '、' },
    { text: 'FPGA 与 RTL 设计', tone: 'blue' }, { text: '、' },
    { text: 'AI 硬件加速', tone: 'purple' }, { text: '与' },
    { text: '计算机系统', tone: 'gold' },
    { text: '。从数字电路到软硬件协同，我想逐步理解：一条指令、一段程序，究竟怎样在硬件上运行。' },
  ],
  [{ text: '从理解一个概念，到动手把它实现，再把过程整理成可以交流的内容。这里记录已经做过的实践，也保留继续深入的方向。当前先整理 RISC-V 五级流水线 CPU 与 CATS-R4 架构，逐步补充设计过程、遇到的问题与项目复盘。' }],
];
