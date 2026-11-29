import fileUi from '../extensions/nocobase-file-component-ui/locales/zh-CN.js';
import type { AppResource } from './en-US.js';
import systemZhCN from './system/zh-CN.js';

const zhCN: AppResource = {
  // The template's own copy; see `./en-US.ts`.
  ...systemZhCN,
  ...fileUi,
  app: { ...systemZhCN.app, title: '信号台' },
  'navigation.brandHome': '信号台首页',
  'auth.brandTitle': '一眼看见需要关注的状态',
  'auth.brandDescription':
    '用于查看网站、应用、服务器和计划任务状态的轻量面板。',
  signalDeckHome: {
    description: '轻量状态展示与个人提醒平台。',
  },
  taskReporting: {
    tasks: '任务上报',
    reports: '对话轮次',
    view: '查看',
    start: '开始',
    finish: '上报结果',
    viewDescription: '查看自己的任务和对话轮次。',
    startDescription: '登记新任务或开始下一轮对话。',
    finishDescription: '提交本轮结果，并可同时结单。',
    reporter: 'AI 任务上报',
    reporterDescription: '允许开始和结束上报，不允许查询任务列表。',
    role: '任务上报员',
  },
  profile: {
    title: '个人资料',
    description: '维护你在此应用中显示的名称和头像。',
    name: '显示名称',
    nameRequired: '请输入显示名称。',
    avatar: '头像',
    avatarHint: '请选择不超过 10 MB 的 JPEG、PNG 或 WebP 图片。',
    changeAvatar: '上传头像',
    removeAvatar: '移除头像',
    cropTitle: '裁剪头像',
    cropHint: '拖动图片或按方向键调整位置，可在下方缩放。',
    cropArea: '图片位置',
    zoom: '缩放',
    saveAvatar: '保存头像',
    avatarSaved: '头像已更新。',
    invalidImage: '请选择可读取且不超过 10 MB 的 JPEG、PNG 或 WebP 图片。',
    avatarFailed: '未能保存头像，请重试。',
    saved: '个人资料已保存。',
    failed: '未能保存个人资料，请重试。',
  },
  accountInvitations: {
    title: '用户邀请',
    description: '邀请用户加入本应用。对方加入后，在用户管理中分配角色。',
    email: '电子邮箱',
    submit: '邀请用户',
    existingUser: '此邮箱已有账号，未发送邀请。',
    emailSent: '邀请邮件已发送，也可私下分享邀请链接。',
    linkOnly: '未发送邮件，请私下分享此邀请链接。',
    unavailable: '未返回可分享的链接，请检查邀请或重试。',
    link: '邀请链接',
    copy: '复制链接',
    copied: '已复制邀请链接。',
    copyFailed: '未能复制链接，请选中后手动复制。',
    failed: '未能创建邀请，请检查邮箱后重试。',
  },
};

export default zhCN;
