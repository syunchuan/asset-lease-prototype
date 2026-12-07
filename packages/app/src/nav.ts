/* =========================================================
   页面跳转口径（2026-11-10 用户裁决）
   详情类页面（标的详情 / 公告详情 / 项目详情 / 结算详情 / 保证金信息 /
   标的评审页 / 执行证明报告 / 打印单据）一律新标签页打开，列表页保留可继续浏览；
   流程页（填写信息 / 补遗 / 报名 / 标的评审 / 开标结果确认 / 结果公告 / 报价大屏）仍在当前页内跳转。
   2026-11-12 用户裁决：资格预审页从列表 / 标的详情进入时不在当前页打开，视同详情类新标签页。
   HashRouter 下统一用 '#/xxx' 相对地址：浏览器只替换 hash，部署在子路径也安全
   （不要写 '/#/xxx'，那样会绑死站点根路径）。
   ========================================================= */

import type { NavigateFunction } from 'react-router-dom';

/** 详情类路由前缀（按 path 匹配，忽略 query） */
const DETAIL_PATHS = [
  '/portal/target-detail',
  '/portal/notice-detail',
  '/admin/project-detail',
  '/admin/settlement-detail',
  '/admin/guarantee-detail',
  '/admin/review-target',
  '/admin/exec-proof-report',
  '/admin/registration',
  '/admin/print-',
];

export function isDetailPath(path: string): boolean {
  const p = path.split('?')[0];
  return DETAIL_PATHS.some((d) => p === d || (d.endsWith('-') && p.indexOf(d) === 0));
}

/** 新标签页打开（详情类页面的唯一入口） */
export function openTab(path: string): void {
  window.open('#' + path, '_blank', 'noopener');
}

/** 详情类走新标签页，其余留在当前页 */
export function go(navigate: NavigateFunction, path: string): void {
  if (isDetailPath(path)) openTab(path);
  else navigate(path);
}
