import { profile } from './profile';
import { sitePaths } from '../lib/site-paths';

export const site = {
  name: profile.displayName,
  title: profile.name,
  description: 'Evan Wu 的个人网站：记录 RISC-V、CATS-R4、FPGA、计算机系统的学习与实践，也分享阅读、故事和成长。',
  github: 'https://github.com/4520-Ui',
  navigation: [{label:'首页',href:sitePaths.home},{label:'作品集',href:sitePaths.portfolio},{label:'记录',href:sitePaths.notes},{label:'关于我',href:sitePaths.about}],
  footerNote: '这里是 Evan 的项目、笔记和兴趣收藏。欢迎交流。',
};

export const pageDescriptions = {
  home: 'Evan Wu 的个人主页，记录 RISC-V、CATS-R4、FPGA 与计算机系统的学习和实践。',
  portfolio: `${profile.name} 的 CPU、CATS-R4、FPGA 与计算机系统实践。`,
  about: `${profile.name} 的兴趣、经历、阅读与故事收藏。`,
  contact: `联系 ${profile.name}，交流技术、项目与新的想法。`,
  notes: `${profile.displayName} 的公开知识与成长记录，整理学习、实践与思考。`,
  knowledge: `按主题浏览 ${profile.displayName} 的学习方法与技术实践笔记。`,
  journal: `${profile.displayName} 的阶段总结、成长思考与新的尝试。`,
};
