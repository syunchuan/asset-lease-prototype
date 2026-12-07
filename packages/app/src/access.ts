/* =========================================================
   角色与菜单（参照协议采购原型 access.ts 的模式）
   单一数据源 role 字符串 + 纯函数按角色返回菜单树。
   角色模型沿用 spec REQ-115：平台方 / 执行方（采购人）/ 代理机构 / 竞买方。
   ========================================================= */

import type { NavigationGroup, NavigationItem, NavigationLeaf } from '@prototype/common';

export const roles = ['执行方（采购人）', '代理机构', '平台方', '供应商'] as const;

export function normalizeRole(role: string): string {
  if (role === '采购人' || role === '执行方' || role === 'STOCK') return '执行方（采购人）';
  if (role === '代理' || role === 'AGENT') return '代理机构';
  if (role === '平台运营' || role === 'PLATORG') return '平台方';
  /* 竞买方对外称供应商（2026-11-09 菜单方案裁定） */
  if (role === '供应商' || role === '竞买人' || role === '竞买方') return '供应商';
  return (roles as readonly string[]).includes(role) ? role : '执行方（采购人）';
}

/** 发布侧权限：执行方与代理机构可发布租售公告 */
export function canPublish(role: string): boolean {
  return role === '执行方（采购人）' || role === '代理机构';
}
/** 竞买侧权限：仅供应商（原竞买方） */
export function canBid(role: string): boolean {
  return normalizeRole(role) === '供应商';
}

const item = (key: string, label: string): NavigationLeaf => ({ key, label });
const group = (key: string, label: string, children: NavigationItem[]): NavigationGroup => ({
  key,
  label,
  children,
});

const P = '/admin/';

/* =========================================================
   菜单方案（用户 2026-11-09 裁定）：只保留一级入口，二级页面
   （标的详情 / 组织形式选择 / 填写标的信息 / 发布租售公告 / 补遗 等）
   通过页面内操作跳转，不在菜单中体现；不展示资产管理菜单。
   V4（REQ-V4-11）：「我的租售项目」→「我的租售标的」。
   ========================================================= */

/* ---------- 执行方（采购人、代理机构） ---------- */
const executorGroups: NavigationGroup[] = [
  group('publish', '发起', [item(P + 'organization-type-choose', '发起资产租售')]),
  group('target', '标的', [
    item(P + 'project-list', '我的租售标的'),
    item(P + 'award-manage', '中标通知书管理'),
  ]),
];

/* ---------- 平台方 ---------- */
const platformGroups: NavigationGroup[] = [
  group('target', '查询', [item(P + 'project-list', '租售标的查询')]),
];

/* ---------- 供应商（竞买方） ---------- */
const bidderGroups: NavigationGroup[] = [
  group('quote', '报价', [item(P + 'available-targets', '资产租售报价（报名）')]),
  group('mine', '我的', [
    item(P + 'participated-targets', '我的报价（报名）'),
    item(P + 'award-manage', '中标通知书管理'),
  ]),
];

/** 按角色返回菜单树 */
export function menus(role: string): NavigationGroup[] {
  const r = normalizeRole(role);
  if (r === '平台方') return platformGroups;
  if (r === '供应商') return bidderGroups;
  /* 执行方（采购人）与代理机构同权限范围 */
  return executorGroups;
}

/* ---------- 面包屑标题 ---------- */

const PAGE_TITLES: Record<string, string> = {
  '/admin/asset-list': '我的资产',
  '/admin/asset-detail': '资产详情',
  '/admin/asset-dashboard': '资产统计看板',
  '/admin/project-list': '标的列表',
  '/admin/project-detail': '标的详情',
  '/admin/exec-proof-report': '租售执行证明报告（打印）',
  '/admin/organization-type-choose': '组织形式选择',
  '/admin/fill-information': '填写标的信息（发布）',
  '/admin/preview-publish': '发布租售公告',
  '/admin/notice-preview': '公告预览（只读）',
  '/admin/addendum': '补遗（变更 / 延期 / 取消）',
  '/admin/registration': '资格预审',
  '/admin/review-target': '标的评审页',
  '/admin/open-result': '开标结果确认（定标）',
  '/admin/result-notice': '结果公告发布',
  '/admin/award-manage': '中标通知书管理',
  '/admin/award-edit': '编辑通知书',
  '/admin/award-sign': '发放通知书',
  '/admin/award-receive': '领取通知书',
  '/admin/award-view': '查看通知书',
  '/admin/settlement-list': '结算记录列表',
  '/admin/settlement-detail': '结算详情',
  '/admin/guarantee-detail': '保证金信息',
  '/admin/catalog-setting': '目录设置',
  '/admin/params-config': '参数设置',
  '/admin/statistics': '统计报表',
  '/admin/tools-reindex': '重新分词（索引重建）',
  '/admin/tools-notice-sync': '项目公告同步',
  '/admin/tools-archive': '项目电子档案',
  '/admin/dashboard': '报价大屏',
  '/admin/available-targets': '竞买方工作台 · 可参与标的',
  '/admin/participated-targets': '竞买方工作台 · 已参与标的',
  '/admin/signup-notice': '网上报名须知',
  '/admin/quote-notice': '报价须知',
  '/admin/auction-notice': '竞拍须知',
  '/admin/signup-quote': '网上报名-报价',
  '/admin/print-open-audit': '开标结果审核表（打印）',
  '/admin/print-deal-result': '成交结果会签单（打印）',
  '/admin/print-evaluate': '评审结果（打印）',
};

export function pageTitle(path: string): string {
  return PAGE_TITLES[path] || '工作台';
}

export function isBusinessPage(path: string): boolean {
  return path.startsWith('/admin/');
}
