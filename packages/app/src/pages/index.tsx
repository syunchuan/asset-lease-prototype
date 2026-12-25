/* =========================================================
   路由注册（V3 移植已收官：管理端 26 页 + 门户 10 页全部接入；
   管理端剩余 pending 为用户裁决不移植页——参数/目录/统计/工具沿用老系统，
   资产三页对接其他服务资产管理，见 2026-11-09 裁决）
   已移植：门户首页 / 全部标的 / 标的详情 / 公告详情（D-6：公告信息页已删除，入口在标的详情）/ 竞拍大厅（iframe 外框）/
           操作手册 / 栏目页 / 静态说明页 / 通用结果页 /
           项目列表 / 项目详情 / 组织形式选择 / 填写信息 / 预览发布 / 补遗 /
           执行证明报告 / 资格审核 / 变更成交结果 / 标的评审页 /
           开标结果确认 / 结果公告发布 / 报价大屏 /
           可参与标的 / 已参与标的 / 网上报名须知 / 报价须知 / 竞拍须知 / 网上报名-报价 /
           结算记录 / 结算详情 / 保证金信息 / 打印三页 / 成交通知书管理（C-90）
   ========================================================= */

import React from 'react';
import { PendingPage } from '../ui';
import { PortalHomePage } from './portal/Home';
import { TargetsPage } from './portal/Targets';
import { TargetDetailPage } from './portal/TargetDetail';
import { NoticeDetailPage } from './portal/NoticeDetail';
import { AuctionHallPage } from './portal/AuctionHall';
import { ManualPage } from './portal/Manual';
import { ColumnPage } from './portal/Column';
import { StaticPagePage } from './portal/StaticPage';
import { ResultPage } from './portal/Result';
import { FillInformationPage } from './admin/FillInformation';
import { AddendumPage } from './admin/Addendum';
import { AddendumNoticePreviewPage } from './admin/AddendumNoticePreview';
import { PreviewPublishPage } from './admin/PreviewPublish';
import { NoticePreviewPage } from './admin/NoticePreview';
import { ProjectListPage } from './admin/ProjectList';
import { ProjectDetailPage } from './admin/ProjectDetail';
import { ProjectViewPage } from './admin/ProjectView';
import { OrganizationTypeChoosePage } from './admin/OrganizationTypeChoose';
import { ExecProofReportPage } from './admin/ExecProofReport';
import { RegistrationPage } from './admin/Registration';
import { ReviewTargetPage } from './admin/ReviewTarget';
import { OpenResultPage } from './admin/OpenResult';
import { ResultNoticePage } from './admin/ResultNotice';
import { DashboardPage } from './admin/Dashboard';
import { AvailableTargetsPage } from './admin/AvailableTargets';
import { ParticipatedTargetsPage } from './admin/ParticipatedTargets';
import { SignupNoticePage } from './admin/SignupNotice';
import { QuoteNoticePage } from './admin/QuoteNotice';
import { AuctionNoticePage } from './admin/AuctionNotice';
import { SignupQuotePage } from './admin/SignupQuote';
import { SettlementListPage } from './admin/SettlementList';
import { SettlementDetailPage } from './admin/SettlementDetail';
import { GuaranteeDetailPage } from './admin/GuaranteeDetail';
import { PrintOpenAuditPage } from './admin/PrintOpenAudit';
import { PrintDealResultPage } from './admin/PrintDealResult';
import { PrintEvaluatePage } from './admin/PrintEvaluate';
import { AwardManagePage } from './admin/AwardManage';
import { AwardEditPage } from './admin/AwardEditPage';
import { AwardSignPage } from './admin/AwardSignPage';
import { AwardReceivePage } from './admin/AwardReceivePage';
import { AwardViewPage } from './admin/AwardViewPage';

export interface RouteEntry {
  path: string;
  element: React.ReactNode;
}

const pending = (path: string, title?: string): RouteEntry => ({
  path: path.replace('/admin/', '').replace('/portal/', ''),
  element: <PendingPage path={path} title={title} />,
});

/* ---------- 门户端（9 页） ---------- */
export const portalRoutes: RouteEntry[] = [
  { path: 'home', element: <PortalHomePage /> },
  { path: 'targets', element: <TargetsPage /> },
  { path: 'target-detail', element: <TargetDetailPage /> },
  { path: 'notice-detail', element: <NoticeDetailPage /> },
  { path: 'auction-hall', element: <AuctionHallPage /> },
  { path: 'manual', element: <ManualPage /> },
  { path: 'column', element: <ColumnPage /> },
  { path: 'static-page', element: <StaticPagePage /> },
  { path: 'result', element: <ResultPage /> },
];

/* ---------- 管理端（33 页；2026-11-11 用户裁决：取消评审室 / 开标室 / 报价详情 / 报名详情独立页；2026-11-12 新增报价须知） ---------- */
export const adminRoutes: RouteEntry[] = [
  { path: 'project-list', element: <ProjectListPage /> },
  { path: 'project-detail', element: <ProjectDetailPage /> },
  { path: 'project-view', element: <ProjectViewPage /> },
  { path: 'organization-type-choose', element: <OrganizationTypeChoosePage /> },
  { path: 'fill-information', element: <FillInformationPage /> },
  { path: 'preview-publish', element: <PreviewPublishPage /> },
  { path: 'notice-preview', element: <NoticePreviewPage /> },
  { path: 'addendum', element: <AddendumPage /> },
  { path: 'addendum-notice-preview', element: <AddendumNoticePreviewPage /> },
  /* 不移植（2026-11-09 用户裁决）：资产模块后续直接对接其他服务的资产管理 */
  pending('/admin/asset-list', '我的资产（沿用其他服务资产管理）'),
  pending('/admin/asset-detail', '资产详情（沿用其他服务资产管理）'),
  pending('/admin/asset-dashboard', '资产统计看板（沿用其他服务资产管理）'),
  { path: 'registration', element: <RegistrationPage /> },
  { path: 'review-target', element: <ReviewTargetPage /> },
  { path: 'open-result', element: <OpenResultPage /> },
  { path: 'result-notice', element: <ResultNoticePage /> },
  { path: 'award-manage', element: <AwardManagePage /> },
  { path: 'award-edit', element: <AwardEditPage /> },
  { path: 'award-sign', element: <AwardSignPage /> },
  { path: 'award-receive', element: <AwardReceivePage /> },
  { path: 'award-view', element: <AwardViewPage /> },
  { path: 'settlement-list', element: <SettlementListPage /> },
  { path: 'settlement-detail', element: <SettlementDetailPage /> },
  { path: 'guarantee-detail', element: <GuaranteeDetailPage /> },
  /* 不移植（2026-11-09 用户裁决）：参数/目录/统计与工具页后续沿用老系统页面 */
  pending('/admin/catalog-setting', '目录设置（沿用老系统）'),
  pending('/admin/params-config', '参数设置（沿用老系统）'),
  pending('/admin/statistics', '统计报表（沿用老系统）'),
  pending('/admin/tools-reindex', '重新分词（沿用老系统）'),
  pending('/admin/tools-notice-sync', '项目公告同步（沿用老系统）'),
  pending('/admin/tools-archive', '项目电子档案（沿用老系统）'),
  { path: 'exec-proof-report', element: <ExecProofReportPage /> },
  { path: 'dashboard', element: <DashboardPage /> },
  { path: 'available-targets', element: <AvailableTargetsPage /> },
  { path: 'participated-targets', element: <ParticipatedTargetsPage /> },
  { path: 'signup-notice', element: <SignupNoticePage /> },
  { path: 'quote-notice', element: <QuoteNoticePage /> },
  { path: 'auction-notice', element: <AuctionNoticePage /> },
  { path: 'signup-quote', element: <SignupQuotePage /> },
  { path: 'print-open-audit', element: <PrintOpenAuditPage /> },
  { path: 'print-deal-result', element: <PrintDealResultPage /> },
  { path: 'print-evaluate', element: <PrintEvaluatePage /> },
];
