/** Domain order and copy are independent of project Markdown content. */
export const portfolioDomains = [
  { id: 'cpu', title: 'CPU 与体系结构', description: '通过 RISC-V 实践理解指令在硬件中的执行过程。' },
  { id: 'fpga', title: 'FPGA 与 RTL', description: '学习 Verilog、接口设计和硬件验证，关注 AXI、DMA、FIFO 和 UART。' },
  { id: 'ai', title: 'AI 硬件加速', description: '关注 Attention 硬件加速及软硬件协同设计。' },
  { id: 'systems', title: '系统与开源', description: '学习 Linux 和一生一芯，把硬件、程序和运行环境串起来。' },
] as const;

export const portfolioIntroduction = '我学集成电路，做过 RISC-V 五级流水线 CPU，也在整理 CATS-R4 的数据通路与接口。';
