/* =========================================================
   《资产租售》动态原型 V4 · 数据总线（基于 asset-lease-v3 domain.ts 改造）
   ---------------------------------------------------------
   V4 核心变化（docs/需求文档-V4.md）：**取消「项目」概念，全部流程以「标的」为单位**。
   存储单元重定义为「发布批次」Batch：同一次「发布租售公告」动作中的一批标的共享一个
   项目编号 groupNo（FZ-2026-xxx），批次上只承载公共信息（收付款账户 / 联系人 / 出租方/处置方 /
   代理机构），存储时等价于复制进每个标的（D-7：实现期可单独建表存同批次公共数据、
   通过批次号关联）。公告（挂牌 / 变更 / 结果）均为标的级：公告名称 noticeName 默认＝
   标的名称（REQ-V4-03），公告类型 noticeType 挂在标的上。

   三层结构（避免双份字段维护）：
     ① 权威层 = 公告编辑页录入模型的原样字段（mode / evaluation / 各时间值…）
     ② 规则层 = rules：由组合派生文案、阶段、流标口径（唯一口径来源）
     ③ 视图层 = view(gIdx, tIdx)：下游页面直接消费的展示字段

   时间口径（REQ-25 ④）：
     · 在线竞价 → signupStart / signupEnd / auctionStart / auctionEnd
     · 一次报价 / 综合评审 → quoteStart / quoteEnd（无报名与预审环节）
   阶段不落库，一律由时间推导（rules.phaseOf），改时间即可改变演示态。

   存储与协议采购原型一致：localStorage + useSyncExternalStore 订阅。
   ========================================================= */

import { useSyncExternalStore } from 'react';

/* ---------- 类型 ---------- */

export type FlowMode = 'lease' | 'dispose';
/** 竞价方式两值（D-19，2026-11-19：综合评审并入一次报价·评分最高成交） */
export type BidMode = 'one-time' | 'auction';
/** 一次报价的成交方式：报价最高 / 评分最高（评分最高＝原综合评审口径） */
export type WinRule = 'price' | 'score';
export type AuctionSubMode = 'standard' | 'countdown';
export type TargetStatus = 'wait' | 'process' | 'ended';
/** 门户展示四态：即将开始 / 正在进行 / 报名截止·报价截止 / 已结束（2026-11-10 用户口径） */
export type PortalDispStatus = 'wait' | 'process' | 'closed' | 'ended';
export type Phase = 'signup' | 'review' | 'bidding' | 'quoteWait' | 'quoteOpen' | 'quoteClosed' | 'ended';

export interface BidRecord {
  no: string;
  amt: number;
  time: string;
}

/** 2026-12-21 C-100 自动延期轮次（数据表每轮留存，相关公告与门户仅展示最近一次） */
export interface DelayRound {
  round: number;
  no: string;
  at: string;
  days: number;
  from: string;
  to: string;
}

export interface Target {
  code: string;
  short: string;
  name: string;
  category: string;
  area: string | number;
  province: string;
  city: string;
  district: string;
  address: string;
  desc: string;
  mode: BidMode;
  auctionSubMode: AuctionSubMode;
  evaluation: 'yes' | 'no';
  price: number;
  floorPrice: string | number;
  deposit: number;
  priceIncrement: number;
  stockLimit: number;
  minBidders: number;
  pricingMode: 'perSqmMonth' | 'perAreaMonth' | 'total';
  leaseDuration: number;
  freeRentStart: number;
  freeRentEnd: number;
  escalationMode: string;
  escalationStart: string;
  escalationCycle: string;
  escalationRate: string;
  depositWay: string;
  /** 是否缴纳竞租 / 竞买保证金（2026-12-25 用户裁决 Q6；缺省＝缴纳） */
  depositRequired?: boolean;
  buyerType: string;
  quals: string[];
  bidRequirements: string;
  responseRequired: boolean;
  responseNote: string;
  priorityRight: boolean;
  priorityTenant: string;
  /* 原承租人在库 / 不在库（2026-11-23 C-97：REQ-18D ①），默认在库 */
  priorityInLibrary: boolean;
  /* 不在库时的证件号（统一社会信用代码 / 身份证号） */
  priorityTenantCert: string;
  status: TargetStatus;
  statusText: string;
  /* V4：公告为标的级（REQ-V4-03），公告名称默认＝标的名称（tgt() 兜底） */
  noticeName: string;
  noticeType: string;
  /* V4：相关附件下沉标的信息（REQ-V4-04），[文件名, 大小]；演示态不入侧表 */
  attaches?: [string, string][];
  imgs: number;
  filled: boolean;
  views: number;
  pub: string;
  records: BidRecord[];
  signupStart: string;
  signupEnd: string;
  auctionStart: string;
  auctionEnd: string;
  quoteStart: string;
  quoteEnd: string;
  /* 发布表单扩展字段（按标的录入，见 fill-information / addendum） */
  regDuration?: number;
  quoteHours?: number;
  quoteMinutes?: number;
  /** 倒计时竞价（长期挂网）资格审核时长（小时，发布页默认 24，2026-11-26 用户裁决新增） */
  auditDuration?: number;
  /** 延时周期（分钟，发布页默认 5，2026-11-26 用户裁决新增；竞价截止时点以延时时间为最终结束时间） */
  delayCycle?: number;
  quoteTimeMode?: 'pub_notice' | 'specified_time';
  signupStartMode?: string;
  signupAuditEnd?: string;
  /** 一次报价成交方式（D-19）：报价最高 / 评分最高；在线竞价恒为报价最高 */
  winRule?: WinRule;
  /** 保证金账户（D-17：整体下沉标的信息，逐标的设置） */
  depositBank?: string;
  depositAccountName?: string;
  depositAccountNo?: string;
  /** D-20 复制建议修改标记：复制标的后须重点核对处（name/area/address/imgs/desc/attaches/deposit），修改后清除 */
  copyFlags?: string[];
  /** 2026-12-21 C-100：一次报价是否启用自动延期（默认否；仅一次报价可配置） */
  autoDelay?: boolean;
  /** 2026-12-21 C-100：自动延期时间（天，正整数、无上限；启用时必填） */
  delayTimeValue?: number | string;
  /** 2026-12-21 C-101：取消长期挂网时间（写入后终止自动延期 / 报名倒计时，报名入口不再开放） */
  longTermCancelledAt?: string;
  /** 2026-12-21 C-101 演示：倒计时竞价报名人数（无人报名＝0；缺省按演示池 6 家） */
  signupCount?: number;
}

/**
 * 公告类型对外归类（2026-11-10 用户裁决）：租售公告 / 变更公告 / 结果公告 三类。
 * 询价/公开竞价/挂牌 → 租售公告；延期/补遗/取消/作废 → 变更公告；成交/结果 → 结果公告。
 * 仅用于门户展示与筛选，不改变标的存储的 noticeType（view() 的结果公告判定仍用存储原值）。
 */
export function noticeGroup(type: string | null | undefined, flowMode?: FlowMode): string {
  const t = String(type || '');
  if (t === '结果公告' || t === '成交公告') return '结果公告';
  if (t === '变更公告' || t === '延期公告' || t === '补遗公告' || t === '取消公告' || t === '作废公告') return '变更公告';
  return flowMode === 'lease' ? '招租公告' : '处置公告';
}

/** 按流转方式切换的主体 / 公告术语（2026-12-25 用户裁决 Q1：租赁＝出租方 / 受托方 / 竞租方 / 成交方 / 公开招租；处置＝处置方 / 受托方 / 竞买方 / 成交方 / 公开处置；文件＝租售文件） */
export function flowTerms(flow: FlowMode) {
  const lease = flow === 'lease';
  return {
    lease,
    lessor: lease ? '出租方' : '处置方',
    executor: '受托方',
    party: lease ? '竞租方' : '竞买方',
    deal: '成交方',
    action: lease ? '公开招租' : '公开处置',
    deposit: lease ? '竞租保证金' : '竞买保证金',
    noticeType: lease ? '招租公告' : '处置公告',
    flowText: lease ? '资产租赁' : '资产处置',
  };
}

/** 标的级公告标题：默认加【公开招租】/【公开处置】前缀（2026-12-25 用户裁决 Q10） */
export function noticeTitle(name: string, flowMode: FlowMode): string {
  const str = String(name || '').trim();
  if (!str) return '';
  if (/^(【公开招租】|【公开处置】|\[变更\]|\[延期\]|\[取消\])/.test(str)) return str;
  return (flowMode === 'lease' ? '【公开招租】' : '【公开处置】') + str;
}

/**
 * 发布批次（V4：原「项目」存储单元重定义）：同一次「发布租售公告」中的一批标的。
 * 项目编号 groupNo＝FZ-2026-xxx（同批次同号，发布时生成；暂存 / 待发布批次为空）。
 * 批次上只承载公共信息（REQ-V4-05：收付款账户 / 受托方·出租方/处置方联系人 / 出租方/处置方 / 代理机构），
 * 存储（D-7）：等价于复制进每个标的，实现期可单独建表通过批次号关联。
 */
export interface Batch {
  flowMode: FlowMode;
  groupNo: string;
  /** 批次级项目名称（D-15：公告标题 / 分组展示名；不恢复项目制） */
  projectName?: string;
  /** 项目级租售公告自定义名称（2026-12-24 用户裁决：留空默认派生；发布租售公告页可编辑） */
  listingNoticeName?: string;
  /** 项目级结果公告自定义名称（2026-12-24 用户裁决：留空默认派生；结果公告发布页可编辑） */
  resultNoticeName?: string;
  /** 项目级结果公告是否已发布（2026-12-24：结果公告链接仅在项目级发布后显示，C-103） */
  projectResultPublished?: boolean;
  publishTime: string;
  currentIdx: number;
  targets: Target[];
  lessor: string;
  execOrg: string;
  contact: string;
  /** 组织形式（REQ-75 委托流转）：agent＝委托代理机构（开标结果需提交委托方确认）；self＝自主组织（出租方/处置方自行组织，无委托环节）。缺省＝agent（历史批次口径） */
  orgType?: 'self' | 'agent';
  /** 演示旗标：本批次评审已全部完成（结果已确认的待发布结果批次，评审数据走 done 形态，2026-11-12 用户裁决） */
  reviewAllDone?: boolean;
  /** 其余批次级公共信息字段（联系人三项 / 代理机构 / 收付款账户等）允许动态扩展 */
  [key: string]: any;
}

export interface Db {
  seedVersion: number;
  /** 演示数据生成日期（YYYY-MM-DD）：跨天首次访问自动重新 seed，时间相对当前时刻重算（2026-11-11 用户裁决） */
  seedDay?: string;
  currentBatchIdx: number;
  role?: string;
  batches: Batch[];
  /** 评审单组结论，key＝标的编号（reviews.* 懒初始化） */
  reviews?: Record<string, TargetReview>;
  /** 开标结果（成交 / 废标 / 流标），key＝标的编号（openResults.* 懒初始化） */
  openResults?: Record<string, OpenResult>;
  /** 成交通知书（C-90），key＝标的编号（当前有效）；作废历史带 :vN 后缀 */
  awardNotices?: Record<string, AwardNotice>;
  /** 分组级状态覆盖（取消项目置「作废」，D-23②），key＝批次下标 */
  groupStates?: Record<string, GroupStateOverride>;
  /** 评审材料（名单+评审报告，D-24①），key＝批次下标 */
  reviewMaterials?: Record<string, ReviewMaterial>;
  /** 自动发布流标公告记录（2026-11-24 用户裁决：全组标的均因参与人数不足自动定标时自动发布），key＝批次下标 */
  failNotices?: Record<string, string>;
  /** 结果公告暂存草稿（2026-11-26 用户裁决），key＝批次下标 */
  resultDrafts?: Record<string, ResultDraft>;
  /** 结果公示开关落库（2026-11-26 用户裁决：发布结果公告时写入，key＝标的编号） */
  resultNoticeOpts?: Record<string, ResultNoticeOpt>;
  /** 2026-12-21 C-100 自动延期公告轮次（每轮留存，展示仅取最近一次），key＝标的编号 */
  delayNotices?: Record<string, DelayRound[]>;
  [key: string]: any;
}

/* ---------- 时间工具 ---------- */

function pad(n: number): string {
  return n < 10 ? '0' + n : '' + n;
}
function fmtDT(d: Date): string {
  return (
    d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
    ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
  );
}
function fmtD(d: Date): string {
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
/** 相对当前时刻的偏移（天, 小时），用于让演示阶段不随时间失效 */
function rel(days: number, hours?: number): Date {
  return new Date(Date.now() + days * 86400000 + (hours || 0) * 3600000);
}

const DEFAULT_QUALS = ['营业执照副本（三证合一）', '法定代表人身份证明', '无不良信用记录承诺函'];

/** 演示数据版本：seed 的标的组合调整即递增 */
/* C-89（2026-11-10）：同一项目统一交易设置（竞价方式 / 时间 / 成交规则 / 保证金缴纳方式），各项目内标的状态按统一时间线重排 */
const SEED_VERSION = 22; /* 21：2026-12-25 补齐已结束废标 / 流标演示标的（FZ-2026-018：0082 流标、新增 0088 废标）；20：2026-12-21 C-100/C-101 新增「一次报价·自动延期」批次 FZ-2026-020 与「倒计时竞价·无人报名」批次 FZ-2026-021，并预置 0085 三轮自动延期留存数据 */
const KEY = 'asset-lease-v4/demo-batch';

/** 竞价记录（竞买号与出价时间随演示时间滚动，落在竞价 / 报价区间内） */
function rec(seq: string, amt: number, days: number, hh: number, mm: number): BidRecord {
  const d = new Date(Date.now() + days * 86400000 + (hh || 0) * 3600000 + (mm || 0) * 60000);
  const stamp = String(d.getFullYear()) + pad(d.getMonth() + 1) + pad(d.getDate());
  return { no: 'JM' + stamp + seq, amt, time: fmtDT(d) + ':00' };
}

/* ---------- 标的构造 ---------- */

interface RawTarget {
  code: string;
  short: string;
  name: string;
  category: string;
  area?: string | number;
  city?: string;
  district: string;
  address: string;
  desc: string;
  mode: BidMode;
  auctionSubMode?: AuctionSubMode;
  evaluation?: 'yes' | 'no';
  price: number;
  floorPrice?: string | number;
  deposit: number;
  step?: number;
  stockLimit?: number;
  minBidders?: number;
  pricingMode?: 'perSqmMonth' | 'perAreaMonth' | 'total';
  leaseDuration?: number;
  freeRentStart?: number;
  escalationMode?: string;
  depositWay?: string;
  /** 是否缴纳保证金（2026-12-25 用户裁决 Q6：先选是否缴纳，收取才展开方式 / 金额 / 账户） */
  depositRequired?: boolean;
  quals?: string[];
  bidRequirements?: string;
  responseRequired?: boolean;
  responseNote?: string;
  priorityRight?: boolean;
  priorityTenant?: string;
  priorityInLibrary?: boolean;
  priorityTenantCert?: string;
  winRule?: WinRule;
  status: TargetStatus;
  statusText: string;
  /** 标的级公告名称（REQ-V4-03：默认＝标的名称） */
  noticeName?: string;
  noticeType?: string;
  imgs?: number;
  filled?: boolean;
  views?: number;
  pub?: number;
  records?: BidRecord[];
  /** 时间窗元组＝[相对天数, 小时]；倒计时竞价（长期挂网）无固定报名截止 / 竞价起止时间，允许缺省 */
  signupStart?: [number, number];
  signupEnd?: [number, number];
  auctionStart?: [number, number];
  auctionEnd?: [number, number];
  quoteStart?: [number, number];
  quoteEnd?: [number, number];
  /** 倒计时竞价报名倒计时（小时，发布页默认 24） */
  regDuration?: number;
  /** 2026-12-21 C-100 一次报价自动延期配置 */
  autoDelay?: boolean;
  delayTimeValue?: number;
  /** 2026-12-21 C-101 演示：倒计时竞价无人报名（0）/ 已报名人数 */
  signupCount?: number;
}

function tgt(o: RawTarget): Target {
  const t: Target = {
    code: o.code,
    short: o.short,
    name: o.name,
    category: o.category,
    area: o.area || '',
    province: '重庆市',
    city: o.city || '渝中区',
    district: o.district,
    address: o.address,
    desc: o.desc,
    mode: o.mode,
    auctionSubMode: o.auctionSubMode || 'standard',
    evaluation: o.evaluation || 'no',
    price: o.price,
    floorPrice: o.floorPrice || '',
    deposit: o.deposit,
    priceIncrement: o.step || 500,
    stockLimit: o.stockLimit || 0,
    minBidders: o.minBidders || 3,
    pricingMode: o.pricingMode || 'perSqmMonth',
    leaseDuration: o.leaseDuration || 12,
    freeRentStart: o.freeRentStart || 0,
    freeRentEnd: 0,
    escalationMode: o.escalationMode || 'none',
    escalationStart: '',
    escalationCycle: '',
    escalationRate: '',
    depositWay: o.depositWay === '无' ? '电子保函（推荐）' : o.depositWay === '保函或转账' || o.depositWay === '以上全部方式' ? '以上全部方式' : o.depositWay || '电子保函（推荐）',
    depositRequired: o.depositRequired !== undefined ? o.depositRequired : o.depositWay !== '无',
    buyerType: 'enterprise',
    quals: o.quals || DEFAULT_QUALS.slice(),
    bidRequirements: o.bidRequirements || '',
    responseRequired: !!o.responseRequired,
    responseNote: o.responseNote || '',
    priorityRight: !!o.priorityRight,
    priorityTenant: o.priorityTenant || '',
    priorityInLibrary: o.priorityInLibrary !== false,
    priorityTenantCert: o.priorityTenantCert || '',
    winRule: o.winRule || 'price',
    status: o.status,
    statusText: o.statusText,
    /* V4 标的级公告（REQ-V4-03）：公告名称默认＝标的名称 */
    noticeName: o.noticeName || o.name,
    noticeType: o.noticeType || '租售公告',
    imgs: o.imgs || 0,
    filled: !!o.filled,
    views: o.views || 0,
    pub: fmtD(rel(o.pub || 0, 0)),
    records: o.records || [],
    signupStart: '',
    signupEnd: '',
    auctionStart: '',
    auctionEnd: '',
    quoteStart: '',
    quoteEnd: '',
  };
  /* 评分最高成交强制评审与响应文件必传（原综合评审口径，老系统 RuleInfo；D-19） */
  if (rules.evalLocked(t.mode, t.winRule)) {
    t.evaluation = 'yes';
    t.responseRequired = true;
  }
  if (t.depositRequired === undefined) t.depositRequired = true;
  if (t.mode === 'auction') {
    t.signupStart = o.signupStart ? fmtDT(rel(o.signupStart[0], o.signupStart[1])) : '';
    t.signupEnd = o.signupEnd ? fmtDT(rel(o.signupEnd[0], o.signupEnd[1])) : '';
    t.auctionStart = o.auctionStart ? fmtDT(rel(o.auctionStart[0], o.auctionStart[1])) : '';
    t.auctionEnd = o.auctionEnd ? fmtDT(rel(o.auctionEnd[0], o.auctionEnd[1])) : '';
  } else {
    t.quoteStart = fmtDT(rel(o.quoteStart![0], o.quoteStart![1]));
    t.quoteEnd = fmtDT(rel(o.quoteEnd![0], o.quoteEnd![1]));
  }
  t.regDuration = o.regDuration || 24;
  t.autoDelay = !!o.autoDelay;
  t.delayTimeValue = o.delayTimeValue ?? '';
  t.signupCount = o.signupCount;
  return t;
}

/* ---------- 默认演示数据（首次打开 / 重置后） ---------- */

const DEFAULT_ORG = {
  lessor: '重庆市渝中区机关事务管理局',
  execOrg: '重庆市渝中区公共资源交易中心',
  contact: '王老师　023-6388 1234',
};

/**
 * 列表行专用精简批次（2026-11-09，V4 改造）：
 * 《我的租售标的》演示行按标的展开，行所属批次由 listBatch 构造（groupNo＝发布项目编号），
 * 批次内标的明细互不重复。字段口径与手工批次一致，仅标的描述从简。
 */
function listBatch(o: {
  /** 项目编号（FZ-2026-xxx）；暂存 / 待发布批次传 ''（发布时才生成） */
  groupNo: string;
  /** 批次级项目名称（D-15）：历史项目选择等展示场景使用 */
  projectName?: string;
  noticeType: string;
  flowMode: FlowMode;
  bidMode: BidMode;
  /** 在线竞价子模式（2026-11-26 公告公示口径）：缺省＝固定期限竞价 */
  auctionSubMode?: AuctionSubMode;
  /** 倒计时竞价报名倒计时（小时，缺省 24） */
  regDuration?: number;
  /** 出租方/处置方联系串「姓名　电话」；非空＝出租方/处置方与受托方联系信息不同（公告双卡演示） */
  lessorContact?: string;
  /** 一次报价成交方式（D-19）：评分最高＝原综合评审批次 */
  winRule?: WinRule;
  /**
   * 批次统一时间线（阶段模板）：行项目的阶段按标的状态选取，
   * 保证「报名中 / 竞价中 / 已结束」与统一时间窗自洽；缺省＝已结束（时间窗全部过去）。
   * quoteWait＝报价未开始 / quote＝报价中 / quoteClosed＝报价已截止（待评审、待确认开标结果）。
   */
  phase?: 'signup' | 'auction' | 'ended' | 'quoteWait' | 'quote' | 'quoteClosed';
  priceMode?: 'perSqmMonth' | 'total';
  /** 组织形式（REQ-75）：缺省＝agent 委托代理 */
  orgType?: 'self' | 'agent';
  /** 评审完成演示旗标（reviewAllDone，见 Batch 注释） */
  reviewAllDone?: boolean;
  /** 是否启用评审（2026-11-23 新增：一次报价启用评审但不评分的演示口径） */
  evaluation?: 'yes' | 'no';
  city: string;
  district: string;
  address: string;
  minBidders?: number;
  /** 响应文件要求（C-94 配置驱动；一次报价可选、综合评审强制） */
  responseRequired?: boolean;
  responseNote?: string;
  targets: {
    code: string;
    short: string;
    name: string;
    category: string;
    area: number;
    price: number;
    deposit: number;
    status: TargetStatus;
    statusText: string;
    records?: BidRecord[];
    /** 租赁时长（月）；不传则 tgt 兜底 12 个月 */
    leaseDuration?: number;
    /** 标的发布时间（相对今天偏移天数，负数＝过去）；不传则 tgt 兜底为今天 */
    pub?: number;
    /** 2026-12-21 C-100/C-101：自动延期配置 / 演示报名人数 / 覆盖报价时间窗（自动延期后演示口径） */
    autoDelay?: boolean;
    delayTimeValue?: number;
    signupCount?: number;
    quoteStart?: [number, number];
    quoteEnd?: [number, number];
  }[];
}): Batch {
  const auction = o.bidMode === 'auction';
  const phase = o.phase || 'ended';
  const win = auction
    ? /* 倒计时竞价（长期挂网）：报名已开始、无固定报名截止 / 竞价起止时间（2026-11-26 演示口径） */
      o.auctionSubMode === 'countdown'
      ? { signupStart: [-1, 9] }
      : phase === 'signup'
      ? { signupStart: [-13, 9], signupEnd: [3, 17], auctionStart: [5, 9], auctionEnd: [5, 10] }
      : phase === 'auction'
        ? { signupStart: [-12, 9], signupEnd: [-4, 17], auctionStart: [-2, 9], auctionEnd: [4, 17] }
        : { signupStart: [-21, 9], signupEnd: [-14, 17], auctionStart: [-13, 9], auctionEnd: [-12, 17] }
    : phase === 'quoteWait'
      ? { quoteStart: [3, 9], quoteEnd: [10, 17] }
      : phase === 'quote'
        ? { quoteStart: [-4, 9], quoteEnd: [9, 17] }
        : phase === 'quoteClosed'
          ? { quoteStart: [-12, 9], quoteEnd: [-5, 17] }
          : { quoteStart: [-18, 9], quoteEnd: [-12, 17] };
  return Object.assign(
    {
      flowMode: o.flowMode,
      groupNo: o.groupNo,
      projectName: o.projectName,
      orgType: o.orgType,
      reviewAllDone: o.reviewAllDone,
      publishTime: fmtDT(rel(-25, 9)),
      currentIdx: 0,
      targets: o.targets.map((t) =>
        tgt({
          code: t.code,
          short: t.short,
          name: t.name,
          category: t.category,
          area: t.area,
          city: o.city,
          district: o.district,
          address: o.address,
          desc:
            t.name + '，' + (o.flowMode === 'lease' ? '公开招租' : '公开处置') +
            '，现状交付，具体以标的现状为准。',
          mode: o.bidMode,
          auctionSubMode: o.auctionSubMode,
          regDuration: o.regDuration,
          winRule: o.winRule,
          evaluation: o.evaluation,
          price: t.price,
          deposit: t.deposit,
          minBidders: o.minBidders || 3,
          /* 标的级公告（REQ-V4-03）：公告名称默认＝标的名称；公告类型随批次演示口径 */
          noticeType: o.noticeType,
          /* 响应文件要求（C-94 配置驱动）下发到标的 */
          responseRequired: !!o.responseRequired,
          responseNote: o.responseNote || '',
          pricingMode: o.priceMode || (o.flowMode === 'dispose' ? 'total' : 'perSqmMonth'),
          leaseDuration: t.leaseDuration,
          status: t.status,
          statusText: t.statusText,
          records: t.records || [],
          filled: true,
          imgs: 1,
          views: 128,
          pub: t.pub,
          autoDelay: !!t.autoDelay,
          delayTimeValue: t.delayTimeValue,
          signupCount: t.signupCount,
          ...(win as any),
          ...(t.quoteStart ? { quoteStart: t.quoteStart } : {}),
          ...(t.quoteEnd ? { quoteEnd: t.quoteEnd } : {}),
        } as unknown as RawTarget),
      ),
    },
    DEFAULT_ORG,
    o.lessorContact ? { lessorContact: o.lessorContact } : {},
  );
}

function seed(): Db {
  const pub = fmtDT(rel(-3, 9)); // 项目发布时间＝3 天前 09:00
  const org = DEFAULT_ORG;
  /* 成交通知书五态演示时间（C-92 补演示数据）：相对当天偏移，格式与 nowStamp 一致 */
  const awTs = (days: number, hours: number, mins: number): string => {
    const d = new Date(Date.now() + days * 86400000 + hours * 3600000 + mins * 60000);
    return fmtDT(d) + ':00';
  };
  const awDay = (days: number): string => fmtD(rel(days));
  /* 2026-12-21 C-100：自动延期演示时间点（均为报价截止时点，相对今天偏移） */
  const qd = (days: number): string => fmtDT(rel(days, 17));

  return {
    seedVersion: SEED_VERSION,
    seedDay: fmtD(new Date()),
    currentBatchIdx: 0,
    /* 开标结果预置：批次 6（结果公告）5 个成交标的，key＝标的编号，支撑通知书五态演示；
       submittedToClient＝委托流转已提交委托方（REQ-75），回开标结果确认页显示「委托方·待确认」 */
    openResults: {
      'XJZC-2026-0019': { status: '成交', buyer: '重庆启元科技发展有限公司', amt: 18400, at: awTs(-3, 9, 30), submittedToClient: true },
      'XJZC-2026-0020': { status: '成交', buyer: '重庆万景置业代理有限公司', amt: 15200, at: awTs(-3, 9, 50), submittedToClient: true },
      'XJZC-2026-0021': { status: '成交', buyer: '李*华', amt: 12800, at: awTs(-3, 10, 10), submittedToClient: true },
      'XJZC-2026-0022': { status: '成交', buyer: '重庆宏远实业有限公司', amt: 9600, at: awTs(-3, 10, 30), submittedToClient: true },
      'XJZC-2026-0023': { status: '成交', buyer: '重庆万景置业代理有限公司', amt: 21000, at: awTs(-3, 11, 0), submittedToClient: true },
      /* FZ-2026-017（自主组织·待发布结果，2026-11-26）：结果已落库确认（成交），批次无委托环节，
         项目级「发布结果公告」门控直接放行；成交方与金额取各自报价最高档（OPEN_BUYER_POOL 轮转口径） */
      'XJZC-2026-0079': { status: '成交', buyer: '重庆启元科技发展有限公司', amt: 166000, at: awTs(-2, 9, 30) },
      'XJZC-2026-0080': { status: '成交', buyer: '李*华', amt: 55000, at: awTs(-2, 9, 50) },
      /* FZ-2026-018（已结束·一次报价，2026-11-26 新增）：结果已落库确认（成交），
         成交方与金额取各自报价最高档（OPEN_BUYER_POOL 轮转口径）；
         2026-12-25 用户裁决：补齐已结束废标 / 流标演示标的——0082 流标（报价 2 家 < 最少家数 3 家）、
         新增 0088 废标（成交方未按要求提交响应文件，人工确认废标） */
      'XJZC-2026-0081': { status: '成交', buyer: '重庆宏远实业有限公司', amt: 1080000, at: awTs(-2, 11, 0) },
      'XJZC-2026-0082': { status: '流标', at: awTs(-2, 11, 5), resultDesc: '报价竞买方数量不满足项目需求' },
      'XJZC-2026-0088': { status: '废标', at: awTs(-2, 11, 8), resultDesc: '成交方未按要求提交响应文件，按废标处理。' },
    },
    /* 结果公示开关预置（2026-11-26 用户裁决：发布结果公告时落库，key＝标的编号）：
       0019 公示报价竞买方数量；0081/0082（一次报价已结束）公示数量 */
    resultNoticeOpts: {
      'XJZC-2026-0019': { showCnt: true, at: awTs(-2, 10, 0) },
      'XJZC-2026-0081': { showCnt: true, at: awTs(-2, 11, 10) },
      'XJZC-2026-0082': { showCnt: true, showRank: true, at: awTs(-2, 11, 15) },
    },
    /* 2026-12-21 C-100/C-101：0085（一次报价·启用自动延期且无人报价）已自动延期 3 轮——
       每轮延期公告数据留存，相关公告与门户仅展示最近一次（第 3 轮：报价截止由 qd(-2) 顺延至 qd(5)） */
    delayNotices: {
      'XJZC-2026-0085': [
        { round: 1, no: 'YQ-XJZC-2026-0085-1', at: qd(-16), days: 7, from: qd(-16), to: qd(-9) },
        { round: 2, no: 'YQ-XJZC-2026-0085-2', at: qd(-9), days: 7, from: qd(-9), to: qd(-2) },
        { round: 3, no: 'YQ-XJZC-2026-0085-3', at: qd(-2), days: 7, from: qd(-2), to: qd(5) },
      ],
    },
    /* 成交通知书五态演示（C-92）：0019 已领取、0021 待发放、0022 已发放、0023:v1 已作废留痕；
       0020 不预置——走懒演示值（结果公告发布自动创建暂存态的真实演示，REQ-150/103） */
    awardNotices: {
      'XJZC-2026-0019': {
        state: 'received', no: 'CJTZ-XJZC-2026-0019', title: '成交通知书',
        generationMode: 'system', hasDeptSign: false,
        signDate: awDay(-3), execDays: 20,
        signMode: 'online',
        createdAt: awTs(-3, 9, 35), originalAt: awTs(-3, 9, 35),
        sealedAt: awTs(-3, 10, 0), issuedAt: awTs(-3, 10, 5), receivedAt: awTs(-2, 9, 12),
      },
      'XJZC-2026-0021': {
        state: 'waitIssue', no: 'CJTZ-XJZC-2026-0021', title: '成交通知书',
        generationMode: 'system', hasDeptSign: false,
        signDate: awDay(-2), execDays: 20,
        signMode: 'online',
        createdAt: awTs(-2, 9, 0), originalAt: awTs(-2, 9, 0),
        sealedAt: awTs(-2, 9, 40),
      },
      'XJZC-2026-0022': {
        state: 'issued', no: 'CJTZ-XJZC-2026-0022', title: '成交通知书',
        generationMode: 'system', hasDeptSign: false,
        signDate: awDay(-2), execDays: 15,
        signMode: 'offline',
        createdAt: awTs(-2, 11, 0), originalAt: awTs(-2, 11, 0),
        sealedAt: awTs(-2, 11, 30), issuedAt: awTs(-2, 11, 32),
      },
      'XJZC-2026-0023:v1': {
        state: 'void', no: 'CJTZ-XJZC-2026-0023', title: '成交通知书',
        generationMode: 'system', hasDeptSign: false,
        signDate: awDay(-3), execDays: 20,
        signMode: 'offline',
        createdAt: awTs(-3, 14, 0), originalAt: awTs(-3, 14, 0),
        sealedAt: awTs(-3, 15, 0), issuedAt: awTs(-3, 15, 2),
      },
    },
    batches: [
      /* ===== 批次 1：资产租赁（FZ-2026-001） ===== */
      Object.assign(
        {
          flowMode: 'lease' as FlowMode,
          groupNo: 'FZ-2026-001',
          projectName: '渝中区解放碑临街门面租赁专场',
          publishTime: pub,
          currentIdx: 0,
          targets: [
            tgt({
              /* 在线竞价 · 竞价已结束（C-89：项目①统一交易设置，全体标的同一条时间线） */
              code: 'XJZC-2026-0031',
              short: '解放碑临街门面',
              name: '渝中区解放碑临街门面 3 年租赁权',
              category: '商铺/写字楼',
              area: '120.50',
              district: '解放碑街道',
              address: '民生路 28 号 1 层',
              desc: '标的位于渝中区解放碑中央商务区核心地段，临主街，人流量大，适合零售、餐饮等业态经营。租期 3 年；租金按「每平米每月」计价，报价按月租金计。租期内第 25 个月起租金按 5% 递增，每 24 个月递增一次。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 60,
              floorPrice: 75,
              deposit: 20000,
              step: 500,
              stockLimit: 60,
              minBidders: 3,
              pricingMode: 'perSqmMonth',
              leaseDuration: 36,
              freeRentStart: 2,
              escalationMode: 'year',
              priorityRight: true,
              priorityTenant: '重庆某某商贸有限公司',
              status: 'ended',
              statusText: '已结束',
              imgs: 3,
              filled: true,
              views: 1286,
              signupStart: [-21, 9],
              signupEnd: [-14, 17],
              auctionStart: [-13, 9],
              auctionEnd: [-12, 17],
              pub: -9,
              records: [
                rec('0001', 7500, -12, 9, 12),
                rec('0002', 8000, -12, 9, 28),
                rec('0003', 8500, -12, 9, 40),
                rec('0004', 9000, -12, 10, 5),
              ],
            }),
            tgt({
              /* 在线竞价 · 流拍（V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0032',
              short: '民生路商铺',
              name: '渝中区民生路临街商铺 2 年租赁权',
              category: '商铺/写字楼',
              area: '86.00',
              district: '七星岗街道',
              address: '民生路 156 号',
              desc: '临街商铺，独立门面，水电配套齐全，现状交付。租期 2 年；租金按「每平米每月」计价，报价按月租金计。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 70,
              floorPrice: 85,
              deposit: 18000,
              step: 400,
              stockLimit: 55,
              minBidders: 3,
              pricingMode: 'perSqmMonth',
              leaseDuration: 24,
              bidRequirements: '需具备合法经营资格，不接受联合体。',
              status: 'ended',
              statusText: '流拍',
              imgs: 2,
              filled: true,
              views: 864,
              signupStart: [-21, 9],
              signupEnd: [-14, 17],
              auctionStart: [-13, 9],
              auctionEnd: [-12, 17],
              pub: -6,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 已结束（C-89：统一竞价方式与时间线） */
              code: 'XJZC-2026-0033',
              short: '中山一路车库',
              name: '渝中区中山一路地下车库租赁权',
              category: '其他资产',
              area: '',
              district: '七星岗街道',
              address: '中山一路 88 号负一层',
              desc: '地下车库，共 60 个车位，配套道闸与监控，现状交付。租期 1 年；租金按「元/月」计费，报价按月租金计。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 12000,
              deposit: 24000,
              step: 200,
              stockLimit: 60,
              minBidders: 3,
              pricingMode: 'perAreaMonth',
              leaseDuration: 12,
              status: 'ended',
              statusText: '已结束',
              imgs: 0,
              filled: false,
              views: 421,
              signupStart: [-21, 9],
              signupEnd: [-14, 17],
              auctionStart: [-13, 9],
              auctionEnd: [-12, 17],
              pub: -3,
              records: [rec('0001', 12200, -12, 9, 18), rec('0002', 12600, -12, 9, 36)],
            }),
            tgt({
              /* 在线竞价 · 流拍（C-89：统一时间线） */
              code: 'XJZC-2026-0035',
              short: '较场口通道商铺',
              name: '渝中区较场口地下通道商铺 2 年租赁权',
              category: '商铺/写字楼',
              area: '45.00',
              district: '较场口街道',
              address: '中兴路 3 号',
              desc: '标的位于较场口地下人行通道商业段，紧邻轨道换乘站，客流以通勤人群为主。现状闲置，交付标准为现状交付。租期 2 年；租金按「每平米每月」计价，报价按月租金计。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 40,
              deposit: 4000,
              step: 200,
              stockLimit: 45,
              minBidders: 3,
              pricingMode: 'perSqmMonth',
              leaseDuration: 24,
              status: 'ended',
              statusText: '流拍',
              imgs: 1,
              filled: true,
              views: 302,
              signupStart: [-21, 9],
              signupEnd: [-14, 17],
              auctionStart: [-13, 9],
              auctionEnd: [-12, 17],
              pub: -7,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 已结束（编号 0053：避免与列表行项目标的重码；V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0053',
              short: '五四路仓库',
              name: '渝中区五四路仓储用房 5 年租赁权',
              category: '厂房/仓库',
              area: '640.00',
              district: '解放碑街道',
              address: '五四路 9 号',
              desc: '框架结构仓储用房，层高 6.5 米，配货梯与卸货平台，适合仓储、配送用途。租期 5 年；租金按「每平米每月」计价，报价按月租金计。免租期 3 个月。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 25,
              deposit: 40000,
              step: 1000,
              stockLimit: 640,
              minBidders: 3,
              pricingMode: 'perSqmMonth',
              leaseDuration: 60,
              freeRentStart: 3,
              bidRequirements: '需具备仓储经营资质，不接受联合体。',
              status: 'ended',
              statusText: '已结束',
              imgs: 2,
              filled: true,
              views: 1520,
              signupStart: [-21, 9],
              signupEnd: [-14, 17],
              auctionStart: [-13, 9],
              auctionEnd: [-12, 17],
              pub: -45,
              records: [
                rec('0001', 16500, -12, 9, 15),
                rec('0002', 17000, -12, 9, 33),
              ],
            }),
            tgt({
              /* 在线竞价 · 已结束（编号 0054：避免与列表行项目标的重码；V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0054',
              short: '上清寺办公用房',
              name: '渝中区上清寺办公用房 3 年租赁权',
              category: '商铺/写字楼',
              area: '210.00',
              district: '上清寺街道',
              address: '中山三路 118 号 6 层',
              desc: '独立楼层办公用房，中央空调与电梯配套，简装交付。租期 3 年；租金按「每平米每月」计价，报价按月租金计。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 95,
              floorPrice: 110,
              deposit: 24000,
              step: 600,
              stockLimit: 210,
              minBidders: 3,
              pricingMode: 'perSqmMonth',
              leaseDuration: 36,
              status: 'ended',
              statusText: '已结束',
              imgs: 2,
              filled: true,
              views: 733,
              signupStart: [-21, 9],
              signupEnd: [-14, 17],
              auctionStart: [-13, 9],
              auctionEnd: [-12, 17],
              pub: -1,
              records: [rec('0001', 9600, -12, 9, 22), rec('0002', 10200, -12, 9, 47)],
            }),
            tgt({
              /* 在线竞价 · 流拍（无人出价，流标空态；编号 0055：避免与列表行项目标的重码；V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0055',
              short: '两路口临街商铺',
              name: '渝中区两路口临街商铺 2 年租赁权',
              category: '商铺/写字楼',
              area: '96.00',
              district: '两路口街道',
              address: '长江一路 58 号',
              desc: '临街商铺，紧邻轨道换乘站，客流稳定，水电配套齐全，现状交付。租期 2 年；租金按「每平米每月」计价，报价按月租金计。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 65,
              floorPrice: 80,
              deposit: 16000,
              step: 400,
              stockLimit: 96,
              minBidders: 3,
              pricingMode: 'perSqmMonth',
              leaseDuration: 24,
              status: 'ended',
              statusText: '流拍',
              imgs: 2,
              filled: true,
              views: 596,
              signupStart: [-21, 9],
              signupEnd: [-14, 17],
              auctionStart: [-13, 9],
              auctionEnd: [-12, 17],
              pub: -21,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 已结束（演示竞价记录中标 / 出局状态列；编号 0056：避免与列表行项目标的重码；C-89：统一时间线） */
              code: 'XJZC-2026-0056',
              short: '解放碑背街铺面',
              name: '渝中区解放碑背街铺面 2 年租赁权',
              category: '商铺/写字楼',
              area: '86.00',
              district: '解放碑街道',
              address: '民权路 22 号',
              desc: '背街铺面，紧邻解放碑步行街次入口，适合零售、轻餐饮业态经营。现状交付。租期 2 年；租金按「每平米每月」计价，报价按月租金计。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 60,
              deposit: 12000,
              step: 500,
              stockLimit: 86,
              minBidders: 3,
              pricingMode: 'perSqmMonth',
              leaseDuration: 24,
              status: 'ended',
              statusText: '已结束',
              imgs: 2,
              filled: true,
              views: 1685,
              signupStart: [-21, 9],
              signupEnd: [-14, 17],
              auctionStart: [-13, 9],
              auctionEnd: [-12, 17],
              pub: -12,
              records: [
                rec('0001', 5500, -12, 9, 12),
                rec('0002', 6000, -12, 9, 41),
                rec('0003', 6500, -12, 10, 5),
                rec('0004', 7000, -12, 10, 38),
              ],
            }),
            tgt({
              /* 在线竞价 · 流拍（V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0050',
              short: '长江一路办公楼',
              name: '渝中区长江一路办公楼 3 年租赁权',
              category: '商铺/写字楼',
              area: '320.00',
              district: '两路口街道',
              address: '长江一路 100 号 8 层',
              desc: '独立楼层办公用房，简装交付，配中央空调与两部电梯。租期 3 年；租金按「每平米每月」计价，报价按月租金计。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 120,
              floorPrice: 140,
              deposit: 38000,
              step: 1000,
              stockLimit: 320,
              minBidders: 3,
              pricingMode: 'perSqmMonth',
              leaseDuration: 36,
              bidRequirements: '需具备合法经营资格，不接受联合体。',
              status: 'ended',
              statusText: '流拍',
              imgs: 2,
              filled: true,
              views: 468,
              signupStart: [-21, 9],
              signupEnd: [-14, 17],
              auctionStart: [-13, 9],
              auctionEnd: [-12, 17],
              pub: -2,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 流拍（V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0051',
              short: '大坪正街商铺',
              name: '渝中区大坪正街商铺 2 年租赁权',
              category: '商铺/写字楼',
              area: '150.00',
              district: '大坪街道',
              address: '大坪正街 78 号',
              desc: '临主街商铺，双开间门面，客流稳定，水电配套齐全，现状交付。租期 2 年；租金按「每平米每月」计价，报价按月租金计。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 55,
              floorPrice: 65,
              deposit: 22000,
              step: 800,
              stockLimit: 150,
              minBidders: 3,
              pricingMode: 'perSqmMonth',
              leaseDuration: 24,
              bidRequirements: '需具备合法经营资格，不接受联合体。',
              status: 'ended',
              statusText: '流拍',
              imgs: 3,
              filled: true,
              views: 731,
              signupStart: [-21, 9],
              signupEnd: [-14, 17],
              auctionStart: [-13, 9],
              auctionEnd: [-12, 17],
              pub: -5,
              records: [],
            }),
          ],
        },
        org,
      ),

      /* ===== 项目②：资产处置 ===== */
      Object.assign(
        {
          flowMode: 'dispose' as FlowMode,
          groupNo: 'FZ-2026-002',
          projectName: '大渡口区建桥产业园资产处置专场',
          publishTime: pub,
          currentIdx: 0,
          targets: [
            tgt({
              /* 在线竞价 · 预审中（批次统一交易设置，全体标的同一条时间线，竞价未开始） */
              code: 'XJZC-2026-0041',
              short: '建桥产业园厂房',
              name: '大渡口区建桥产业园闲置厂房整体处置',
              category: '厂房/仓库',
              area: '4200.00',
              city: '大渡口区',
              district: '建桥工业园',
              address: '金桥路 12 号',
              desc: '钢混结构标准厂房，单层 4200 ㎡，层高 9 米，配行车与货梯。整体处置，现状交付，成交后 30 日内完成移交。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 12800000,
              floorPrice: 16000000,
              deposit: 500000,
              step: 50000,
              minBidders: 2,
              pricingMode: 'total',
              status: 'wait',
              statusText: '即将开始',
              imgs: 4,
              filled: true,
              views: 2103,
              /* 2026-11-11 用户裁决：项目②改为「即将开始」演示态（报名未开始），保证门户四态每日齐全（与存储 statusText「即将开始」一致） */
              signupStart: [1, 9],
              signupEnd: [8, 17],
              auctionStart: [10, 9],
              auctionEnd: [10, 10],
              pub: -8,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 预审中（V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0042',
              short: '鱼洞老旧办公楼',
              name: '巴南区鱼洞街道老旧办公楼处置',
              category: '商铺/写字楼',
              area: '1850.00',
              city: '巴南区',
              district: '鱼洞街道',
              address: '巴县大道 66 号',
              desc: '地上 5 层办公楼，建筑面积 1850 ㎡，房龄较长，需受让方自行评估后参与。整体处置，现状交付。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 6600000,
              floorPrice: 8200000,
              deposit: 300000,
              step: 20000,
              minBidders: 2,
              pricingMode: 'total',
              status: 'wait',
              statusText: '即将开始',
              imgs: 3,
              filled: true,
              views: 964,
              /* 2026-11-11 用户裁决：项目②改为「即将开始」演示态（报名未开始），保证门户四态每日齐全（与存储 statusText「即将开始」一致） */
              signupStart: [1, 9],
              signupEnd: [8, 17],
              auctionStart: [10, 9],
              auctionEnd: [10, 10],
              pub: -4,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 预审中（V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0044',
              short: '杨家坪仓储用房',
              name: '九龙坡区杨家坪仓储用房处置',
              category: '厂房/仓库',
              area: '2300.00',
              city: '九龙坡区',
              district: '杨家坪街道',
              address: '西郊路 20 号',
              desc: '框架结构仓储用房，配卸货平台与消防栓系统，适合仓储、配送用途。整体处置，现状交付。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 4200000,
              floorPrice: 5600000,
              deposit: 200000,
              step: 15000,
              minBidders: 2,
              pricingMode: 'total',
              bidRequirements: '受让方须具备独立法人资格，不接受联合体。',
              status: 'wait',
              statusText: '即将开始',
              imgs: 2,
              filled: true,
              views: 512,
              /* 2026-11-11 用户裁决：项目②改为「即将开始」演示态（报名未开始），保证门户四态每日齐全（与存储 statusText「即将开始」一致） */
              signupStart: [1, 9],
              signupEnd: [8, 17],
              auctionStart: [10, 9],
              auctionEnd: [10, 10],
              pub: -2,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 预审中（V4：在线竞价·固定期限，竞价未开始无出价记录） */
              code: 'XJZC-2026-0043',
              short: '磁器口配套用房',
              name: '沙坪坝区磁器口配套用房整体处置',
              category: '商铺/写字楼',
              area: '1200.00',
              city: '沙坪坝区',
              district: '磁器口街道',
              address: '磁童路 5 号',
              desc: '景区配套商业用房，共 3 层，建筑面积 1200 ㎡。整体处置，现状交付。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 8800000,
              deposit: 400000,
              step: 30000,
              minBidders: 2,
              pricingMode: 'total',
              bidRequirements: '受让方须具备商业运营经验，不接受联合体。',
              status: 'wait',
              statusText: '即将开始',
              imgs: 2,
              filled: true,
              views: 1876,
              /* 2026-11-11 用户裁决：项目②改为「即将开始」演示态（报名未开始），保证门户四态每日齐全（与存储 statusText「即将开始」一致） */
              signupStart: [1, 9],
              signupEnd: [8, 17],
              auctionStart: [10, 9],
              auctionEnd: [10, 10],
              pub: -27,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 预审中（V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0045',
              short: '回兴设备资产包',
              name: '渝北区回兴街道闲置设备资产包处置',
              category: '机器/设备',
              area: '',
              city: '渝北区',
              district: '回兴街道',
              address: '宝圣大道 21 号',
              desc: '含数控机床、空压机、货架等闲置设备一批，按资产包整体处置，明细以现场踏勘为准。现状交付，成交后 15 日内完成移交。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 950000,
              floorPrice: 1200000,
              deposit: 80000,
              step: 5000,
              minBidders: 2,
              pricingMode: 'total',
              status: 'wait',
              statusText: '即将开始',
              imgs: 2,
              filled: true,
              views: 288,
              /* 2026-11-11 用户裁决：项目②改为「即将开始」演示态（报名未开始），保证门户四态每日齐全（与存储 statusText「即将开始」一致） */
              signupStart: [1, 9],
              signupEnd: [8, 17],
              auctionStart: [10, 9],
              auctionEnd: [10, 10],
              pub: -23,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 预审中（V4：固定期限竞价） */
              code: 'XJZC-2026-0046',
              short: '港城报废车辆',
              name: '江北区港城园区报废运输车辆处置',
              category: '车辆/运输工具',
              area: '',
              city: '江北区',
              district: '港城园区',
              address: '港城南路 8 号',
              desc: '报废运输车辆 12 台，已达强制报废标准，仅可按废旧物资回收处置，受让方须具备报废机动车回收拆解资质。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 420000,
              deposit: 40000,
              step: 3000,
              minBidders: 2,
              pricingMode: 'total',
              bidRequirements: '受让方须具备报废机动车回收拆解资质。',
              status: 'wait',
              statusText: '即将开始',
              imgs: 1,
              filled: true,
              views: 275,
              /* 2026-11-11 用户裁决：项目②改为「即将开始」演示态（报名未开始），保证门户四态每日齐全（与存储 statusText「即将开始」一致） */
              signupStart: [1, 9],
              signupEnd: [8, 17],
              auctionStart: [10, 9],
              auctionEnd: [10, 10],
              pub: -3,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 预审中（V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0047',
              short: '茶园电子设备',
              name: '南岸区茶园新区电子设备及配件处置',
              category: '电子/办公设备',
              area: '',
              city: '南岸区',
              district: '茶园新区',
              address: '玉马路 15 号',
              desc: '含服务器、交换机、办公电脑及配件一批，按资产包整体处置，现状交付。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 760000,
              deposit: 60000,
              step: 5000,
              minBidders: 2,
              pricingMode: 'total',
              bidRequirements: '受让方须具备电子废弃物处理或相关经营范围。',
              status: 'wait',
              statusText: '即将开始',
              imgs: 2,
              filled: true,
              views: 204,
              /* 2026-11-11 用户裁决：项目②改为「即将开始」演示态（报名未开始），保证门户四态每日齐全（与存储 statusText「即将开始」一致） */
              signupStart: [1, 9],
              signupEnd: [8, 17],
              auctionStart: [10, 9],
              auctionEnd: [10, 10],
              pub: -4,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 预审中（C-89：统一时间线，竞价未开始） */
              code: 'XJZC-2026-0048',
              short: '机关办公家具',
              name: '渝中区机关事务管理局办公家具一批处置',
              category: '家具/家电',
              area: '',
              city: '渝中区',
              district: '解放碑街道',
              address: '和平路 211 号',
              desc: '办公桌椅、文件柜、会议桌等办公家具一批，成色一般，按资产包整体处置，现状交付。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 180000,
              deposit: 36000,
              step: 2000,
              minBidders: 2,
              pricingMode: 'total',
              status: 'wait',
              statusText: '即将开始',
              imgs: 1,
              filled: true,
              views: 342,
              /* 2026-11-11 用户裁决：项目②改为「即将开始」演示态（报名未开始），保证门户四态每日齐全（与存储 statusText「即将开始」一致） */
              signupStart: [1, 9],
              signupEnd: [8, 17],
              auctionStart: [10, 9],
              auctionEnd: [10, 10],
              pub: -10,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 预审中（C-89：统一时间线，竞价未开始；中标 / 出局演示由项目① 0056 承担） */
              code: 'XJZC-2026-0049',
              short: '南坪商圈商铺',
              name: '南岸区南坪商圈临街商铺整体处置',
              category: '商铺/写字楼',
              area: '860.00',
              city: '南岸区',
              district: '南坪街道',
              address: '江南大道 18 号',
              desc: '临街商业用房，共 2 层，建筑面积 860 ㎡，紧邻南坪步行街，现状交付。整体处置，成交后 30 日内完成移交。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 5600000,
              deposit: 300000,
              step: 20000,
              minBidders: 2,
              pricingMode: 'total',
              status: 'wait',
              statusText: '即将开始',
              imgs: 3,
              filled: true,
              views: 1342,
              /* 2026-11-11 用户裁决：项目②改为「即将开始」演示态（报名未开始），保证门户四态每日齐全（与存储 statusText「即将开始」一致） */
              signupStart: [1, 9],
              signupEnd: [8, 17],
              auctionStart: [10, 9],
              auctionEnd: [10, 10],
              pub: -14,
              records: [],
            }),
            tgt({
              /* 在线竞价 · 预审中（V4：在线竞价·固定期限） */
              code: 'XJZC-2026-0052',
              short: '歇马厂房',
              name: '北碚区歇马街道闲置厂房整体处置',
              category: '厂房/仓库',
              area: '1800.00',
              city: '北碚区',
              district: '歇马街道',
              address: '歇马路 66 号',
              desc: '单层钢结构厂房，建筑面积 1800 ㎡，层高 8 米，配装卸平台。整体处置，现状交付。',
              mode: 'auction',
              auctionSubMode: 'standard',
              evaluation: 'no',
              price: 3200000,
              deposit: 150000,
              step: 10000,
              minBidders: 2,
              pricingMode: 'total',
              bidRequirements: '受让方须具备独立法人资格，不接受联合体。',
              status: 'wait',
              statusText: '即将开始',
              imgs: 2,
              filled: true,
              views: 196,
              /* 2026-11-11 用户裁决：项目②改为「即将开始」演示态（报名未开始），保证门户四态每日齐全（与存储 statusText「即将开始」一致） */
              signupStart: [1, 9],
              signupEnd: [8, 17],
              auctionStart: [10, 9],
              auctionEnd: [10, 10],
              pub: -1,
              records: [],
            }),
          ],
        },
        org,
      ),

      /* ===== 以下为《我的租售标的》列表行专用标的（2026-11-09） ===== */
      /* 行 2：江北区观音桥商圈商铺租赁（第二批） */
      listBatch({
        groupNo: 'FZ-2026-003',
        projectName: '江北区观音桥商圈商铺租赁专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'auction',
        phase: 'signup', /* C-89：报名中 ↔ 报名窗口未截止（时间窗自洽） */
        city: '江北区',
        district: '观音桥街道',
        address: '建新北路 8 号',
        targets: [
          {
            code: 'XJZC-2026-0034', short: '观音桥商圈商铺',
            name: '江北区观音桥商圈临街商铺 3 年租赁权',
            category: '商铺/写字楼', area: 120, price: 95, deposit: 30000,
            status: 'process', statusText: '报名中',
            pub: -13,
          },
        ],
      }),

      /* 行 3：南岸区闲置办公用房处置专场 */
      listBatch({
        groupNo: 'FZ-2026-004',
        projectName: '南岸区闲置办公用房处置专场',
        noticeType: '租售公告',
        flowMode: 'dispose',
        bidMode: 'one-time',
        city: '南岸区',
        district: '南坪街道',
        address: '南坪西路 12 号',
        /* 一次报价：标的级「响应文件要求」开启（REQ-V4-04 推翻 v3 C-89；C-94 页面对齐） */
        responseRequired: true,
        responseNote: '请上传响应文件（报价函、资信材料等），格式不限，单文件 ≤50MB。',
        targets: [
          {
            code: 'XJZC-2026-0028', short: '南坪办公用房',
            name: '南岸区南坪商圈办公用房（整层）处置',
            category: '商铺/写字楼', area: 860, price: 1200000, deposit: 60000,
            status: 'ended', statusText: '已结束',
            pub: -26,
            records: [rec('01', 1210000, -13, 10, 12), rec('02', 1225000, -12, 15, 40)],
          },
          {
            code: 'XJZC-2026-0029', short: '南坪老旧办公楼',
            name: '南岸区南坪老旧办公楼处置',
            category: '商铺/写字楼', area: 520, price: 560000, deposit: 28000,
            status: 'ended', statusText: '已结束',
            pub: -25,
            records: [rec('03', 568000, -12, 9, 30)],
          },
          {
            code: 'XJZC-2026-0030', short: '茶园配套用房',
            name: '南岸区茶园新区配套用房处置',
            category: '其他资产', area: 310, price: 880000, deposit: 44000,
            status: 'ended', statusText: '已结束',
            pub: -24,
            records: [rec('04', 886000, -12, 11, 5)],
          },
        ],
      }),

      /* 行 4：渝北区国有商业用房租赁专场 */
      listBatch({
        groupNo: 'FZ-2026-005',
        projectName: '渝北区国有商业用房租赁专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'auction',
        phase: 'auction', /* C-89：竞价中 ↔ 竞价窗口进行中（时间窗自洽） */
        city: '渝北区',
        district: '龙溪街道',
        address: '红黄路 88 号',
        targets: [
          {
            code: 'XJZC-2026-0036', short: '龙溪商业用房',
            name: '渝北区龙溪街道商业用房 5 年租赁权',
            category: '商铺/写字楼', area: 260, price: 78, deposit: 40000,
            status: 'process', statusText: '竞价中',
            pub: -15,
            records: [rec('05', 20800, -1, 9, 20), rec('06', 21300, -1, 9, 45)],
          },
          {
            code: 'XJZC-2026-0037', short: '花卉园临街铺面',
            name: '渝北区花卉园临街铺面 3 年租赁权',
            category: '商铺/写字楼', area: 96, price: 105, deposit: 20000,
            status: 'process', statusText: '竞价中',
            pub: -16,
            records: [rec('07', 10300, -1, 9, 32)],
          },
          {
            code: 'XJZC-2026-0038', short: '冉家坝办公用房',
            name: '渝北区冉家坝办公用房 3 年租赁权',
            category: '商铺/写字楼', area: 340, price: 52, deposit: 22000,
            status: 'process', statusText: '竞价中',
            pub: -17,
            records: [rec('13', 18000, -1, 10, 8), rec('14', 18500, -1, 10, 26)],
          },
          {
            code: 'XJZC-2026-0039', short: '回兴仓储用房',
            name: '渝北区回兴街道仓储用房 2 年租赁权',
            category: '厂房/仓库', area: 720, price: 28, deposit: 18000,
            status: 'process', statusText: '竞价中',
            pub: -18,
            records: [rec('15', 20500, -1, 10, 15), rec('16', 21000, -1, 10, 44)],
          },
        ],
      }),

      /* 行 5：大渡口区闲置厂房租赁权专场（综合评审，1 个标的自动废标）；
         reviewAllDone＝评审已全部完成（2026-11-12 用户裁决：待发布结果状态下不得残留未评审报价，
         0025 结果已确认成交，评审数据走 done 形态） */
      listBatch({
        groupNo: 'FZ-2026-006',
        projectName: '大渡口区闲置厂房租赁权专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'one-time',
        winRule: 'score',
        reviewAllDone: true,
        city: '大渡口区',
        district: '建桥工业园',
        address: '建桥大道 5 号',
        minBidders: 3,
        targets: [
          {
            code: 'XJZC-2026-0025', short: '建桥标准厂房',
            name: '大渡口区建桥工业园标准厂房 5 年租赁权',
            category: '厂房/仓库', area: 2400, price: 22, deposit: 50000,
            status: 'ended', statusText: '已结束',
            pub: -28,
            records: [rec('08', 56000, -13, 14, 10), rec('09', 57200, -12, 16, 25)],
          },
          {
            code: 'XJZC-2026-0026', short: '八桥仓储厂房',
            name: '大渡口区八桥镇仓储厂房 3 年租赁权',
            category: '厂房/仓库', area: 1500, price: 18, deposit: 30000,
            status: 'ended', statusText: '流拍',
            pub: -27,
          },
        ],
      }),

      /* 行 6：沙坪坝区临街商铺 5 年租赁权（已发布结果公告；5 个标的全部成交，
         通知书五态演示：t0 已领取 / t1 暂存(懒值) / t2 待发放 / t3 已发放 / t4 已作废留痕，C-92） */
      listBatch({
        groupNo: 'FZ-2026-007',
        projectName: '沙坪坝区临街商铺 5 年租赁权专场',
        noticeType: '结果公告',
        flowMode: 'lease',
        bidMode: 'auction',
        city: '沙坪坝区',
        district: '渝碚路街道',
        address: '沙正街 21 号',
        targets: [
          {
            code: 'XJZC-2026-0019', short: '沙正街临街商铺',
            name: '沙坪坝区沙正街临街商铺 5 年租赁权',
            category: '商铺/写字楼', area: 180, price: 88, deposit: 35000, leaseDuration: 60,
            status: 'ended', statusText: '已结束',
            pub: -26,
            records: [rec('10', 16400, -13, 10, 5), rec('11', 17400, -12, 10, 40), rec('12', 18400, -12, 10, 58)],
          },
          {
            code: 'XJZC-2026-0020', short: '沙正街商铺二层',
            name: '沙坪坝区沙正街临街商铺二层 5 年租赁权',
            category: '商铺/写字楼', area: 120, price: 88, deposit: 22000, leaseDuration: 60,
            status: 'ended', statusText: '已结束',
            pub: -26,
            records: [rec('02', 14800, -13, 11, 5), rec('06', 15200, -12, 11, 40)],
          },
          {
            code: 'XJZC-2026-0021', short: '天陈路商铺',
            name: '沙坪坝区天陈路临街商铺 3 年租赁权',
            category: '商铺/写字楼', area: 95, price: 92, deposit: 18000, leaseDuration: 36,
            status: 'ended', statusText: '已结束',
            pub: -26,
            records: [rec('09', 12400, -13, 14, 20), rec('14', 12800, -12, 15, 5)],
          },
          {
            code: 'XJZC-2026-0022', short: '小龙坎街角商铺',
            name: '沙坪坝区小龙坎街角商铺 3 年租赁权',
            category: '商铺/写字楼', area: 80, price: 96, deposit: 15000, leaseDuration: 36,
            status: 'ended', statusText: '已结束',
            pub: -26,
            records: [rec('16', 9200, -13, 10, 30), rec('17', 9600, -12, 10, 55)],
          },
          {
            code: 'XJZC-2026-0023', short: '天陈路临街门面',
            name: '沙坪坝区天陈路临街门面 4 年租赁权',
            category: '商铺/写字楼', area: 110, price: 90, deposit: 26000, leaseDuration: 48,
            status: 'ended', statusText: '已结束',
            pub: -26,
            records: [rec('18', 20400, -13, 16, 10), rec('19', 21000, -12, 16, 45)],
          },
        ],
      }),

      /* 行 7：九龙坡区闲置仓库租赁专场（流拍） */
      listBatch({
        groupNo: 'FZ-2026-008',
        projectName: '九龙坡区闲置仓库租赁专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'auction',
        city: '九龙坡区',
        district: '杨家坪街道',
        address: '西郊路 33 号',
        minBidders: 5,
        targets: [
          {
            code: 'XJZC-2026-0014', short: '西郊路仓库',
            name: '九龙坡区西郊路仓储用房 2 年租赁权',
            category: '厂房/仓库', area: 900, price: 26, deposit: 16000,
            status: 'ended', statusText: '流拍',
            pub: -30,
          },
          {
            code: 'XJZC-2026-0015', short: '黄桷坪仓库',
            name: '九龙坡区黄桷坪仓储用房 2 年租赁权',
            category: '厂房/仓库', area: 640, price: 24, deposit: 12000,
            status: 'ended', statusText: '流拍',
            pub: -29,
          },
        ],
      }),

      /* 行 8：北碚区老旧门面租赁专场（已作废） */
      listBatch({
        groupNo: 'FZ-2026-009',
        projectName: '北碚区老旧门面租赁专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'auction',
        city: '北碚区',
        district: '天生街道',
        address: '碚峡路 9 号',
        targets: [
          {
            code: 'XJZC-2026-0011', short: '碚峡路门面',
            name: '北碚区碚峡路老旧门面 3 年租赁权',
            category: '商铺/写字楼', area: 76, price: 42, deposit: 9000,
            status: 'wait', statusText: '已终止',
            pub: -31,
          },
        ],
      }),

      /* =========================================================
         行项目配套总线项目（2026-11-11 用户裁决）：
         0058～0061 行原先绑定到在线竞价项目，导致详情页标的「竞价方式」与行的
         「一次报价 / 综合评审」不一致、也演示不出「一次报价不评审」的 6 步流程。
         这里为这四行各补一个竞价方式 / 评审开关一致的独立项目（下标 9～12）。
         ========================================================= */

      /* 行 9：江北区智能仓储中心租赁（草稿 · 综合评审，报价未开始） */
      listBatch({
        groupNo: '',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'one-time',
        winRule: 'score',
        phase: 'quoteWait',
        city: '江北区',
        district: '港城工业园区',
        address: '港城南路 18 号',
        minBidders: 3,
        targets: [
          {
            code: 'XJZC-2026-0058', short: '智能仓储 A 库',
            name: '江北区智能仓储中心 A 库 3 年租赁权',
            category: '厂房/仓库', area: 3200, price: 30, deposit: 40000,
            status: 'wait', statusText: '即将开始',
            pub: -2,
          },
          {
            code: 'XJZC-2026-0063', short: '智能仓储 B 库',
            name: '江北区智能仓储中心 B 库 3 年租赁权',
            category: '厂房/仓库', area: 2400, price: 28, deposit: 32000,
            status: 'wait', statusText: '即将开始',
            pub: -2,
          },
        ],
      }),

      /* 行 10：九龙坡区地面停车场 3 年租赁权（一次报价 · 待发布公告） */
      listBatch({
        groupNo: '',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'one-time',
        phase: 'quoteWait',
        city: '九龙坡区',
        district: '谢家湾街道',
        address: '谢家湾正街 66 号',
        responseRequired: true,
        responseNote: '请上传响应文件（报价函、资信材料等），格式不限，单文件 ≤50MB。',
        targets: [
          {
            code: 'XJZC-2026-0059', short: '地面停车场',
            name: '九龙坡区谢家湾地面停车场 3 年租赁权',
            category: '其他资产', area: 1800, price: 15, deposit: 20000,
            status: 'wait', statusText: '即将开始',
            pub: -1,
          },
        ],
      }),

      /* 行 11：南岸区社区配套用房租赁专场（一次报价 · 报价中 · 不启用评审） */
      listBatch({
        groupNo: 'FZ-2026-010',
        projectName: '南岸区社区配套用房租赁专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'one-time',
        phase: 'quote',
        city: '南岸区',
        district: '花园路街道',
        address: '南城大道 88 号',
        responseRequired: true,
        responseNote: '请上传响应文件（报价函、资信材料等），格式不限，单文件 ≤50MB。',
        targets: [
          {
            code: 'XJZC-2026-0060', short: '社区配套用房 A 栋',
            name: '南岸区花园路社区配套用房 A 栋 3 年租赁权',
            category: '商铺/写字楼', area: 320, price: 42, deposit: 18000,
            status: 'process', statusText: '报价中',
            pub: -6,
            records: [rec('21', 13440, -3, 10, 12), rec('22', 13880, -2, 15, 30), rec('23', 14120, -1, 9, 45)],
          },
          {
            code: 'XJZC-2026-0064', short: '社区配套用房 B 栋',
            name: '南岸区花园路社区配套用房 B 栋 3 年租赁权',
            category: '商铺/写字楼', area: 260, price: 38, deposit: 15000,
            status: 'process', statusText: '报价中',
            pub: -6,
            records: [rec('24', 9880, -2, 11, 20), rec('25', 10140, -1, 14, 5)],
          },
        ],
      }),

      /* 行 12：大渡口区文体场馆 5 年租赁权（综合评审 · 报价已截止 · 待评审） */
      listBatch({
        groupNo: 'FZ-2026-011',
        projectName: '大渡口区文体场馆 5 年租赁权专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'one-time',
        winRule: 'score',
        phase: 'quoteClosed',
        city: '大渡口区',
        district: '九宫庙街道',
        address: '文体路 12 号',
        minBidders: 3,
        targets: [
          {
            code: 'XJZC-2026-0061', short: '文体场馆主馆',
            name: '大渡口区文体场馆主馆 5 年租赁权',
            category: '商铺/写字楼', area: 2400, price: 22, deposit: 50000,
            status: 'process', statusText: '待评审',
            pub: -18,
          },
          {
            code: 'XJZC-2026-0066', short: '文体场馆副馆',
            name: '大渡口区文体场馆副馆 5 年租赁权',
            category: '商铺/写字楼', area: 1500, price: 18, deposit: 32000,
            status: 'process', statusText: '待评审',
            pub: -18,
          },
          {
            code: 'XJZC-2026-0067', short: '文体场馆配套用房',
            name: '大渡口区文体场馆配套用房 5 年租赁权',
            category: '其他资产', area: 1200, price: 16, deposit: 26000,
            status: 'process', statusText: '待评审',
            pub: -18,
          },
        ],
      }),

      /* 行 13：巴南区闲置设备资产处置专场（2026-11-12 用户裁决新增：非委托〔自主组织〕演示分组，
         orgType='self'——开标结果确认页无委托流转环节，结果确认后可直接发布结果公告，
         列表「发布结果公告」不走委托方确认门控；待发布结果阶段，1 个标的自动废标演示） */
      listBatch({
        groupNo: 'FZ-2026-012',
        orgType: 'self',
        projectName: '巴南区闲置设备资产处置专场',
        noticeType: '租售公告',
        flowMode: 'dispose',
        bidMode: 'one-time',
        city: '巴南区',
        district: '鱼洞街道',
        address: '巴滨路 18 号',
        minBidders: 3,
        targets: [
          {
            code: 'XJZC-2026-0068', short: '鱼洞闲置设备',
            name: '巴南区鱼洞街道闲置设备资产处置',
            category: '其他资产', area: 800, price: 960000, deposit: 48000,
            status: 'ended', statusText: '已结束',
            pub: -24,
            records: [rec('01', 985000, -11, 10, 15), rec('02', 998000, -10, 14, 32)],
          },
          {
            code: 'XJZC-2026-0069', short: '南泉旧库房设备',
            name: '巴南区南泉街道旧库房设备处置',
            category: '其他资产', area: 620, price: 520000, deposit: 26000,
            status: 'ended', statusText: '流拍',
            pub: -23,
          },
        ],
      }),

      /* 行 14：渝北区空港物流园仓储租赁专场（2026-11-12 用户裁决新增：在线竞价
         「待确认竞价结果」演示——竞价已结束、结果未确认，列表状态与待办计数按此状态统计） */
      listBatch({
        groupNo: 'FZ-2026-013',
        projectName: '渝北区空港物流园仓储租赁专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'auction',
        city: '渝北区',
        district: '人和街道',
        address: '空港大道 66 号',
        targets: [
          {
            code: 'XJZC-2026-0070', short: '空港物流仓库 A',
            name: '渝北区空港物流园仓库 A 区 3 年租赁权',
            category: '厂房/仓库', area: 1800, price: 30, deposit: 24000, leaseDuration: 36,
            status: 'ended', statusText: '已结束',
            pub: -22,
            records: [rec('21', 33600, -13, 10, 8), rec('22', 34200, -12, 15, 22), rec('23', 34800, -12, 16, 40)],
          },
          {
            code: 'XJZC-2026-0071', short: '空港物流仓库 B',
            name: '渝北区空港物流园仓库 B 区 3 年租赁权',
            category: '厂房/仓库', area: 1200, price: 28, deposit: 18000, leaseDuration: 36,
            status: 'ended', statusText: '已结束',
            pub: -22,
            records: [rec('24', 21400, -13, 11, 15), rec('25', 22000, -12, 15, 48)],
          },
          {
            code: 'XJZC-2026-0072', short: '空港综合办公楼',
            name: '渝北区空港物流园综合办公楼 5 年租赁权',
            category: '商铺/写字楼', area: 2600, price: 26, deposit: 30000, leaseDuration: 60,
            status: 'ended', statusText: '已结束',
            pub: -22,
            records: [rec('26', 42000, -13, 9, 32), rec('27', 42600, -12, 14, 20), rec('28', 43200, -12, 16, 55)],
          },
        ],
      }),

      /* 行 15：江北区港城工业园标准厂房租赁专场（2026-11-12 用户裁决新增：非委托〔自主组织〕
         「待确认竞价结果」演示——在线竞价、竞价已结束、结果未确认，orgType='self'，
         开标结果确认页无委托流转环节，结果确认后可直接发布结果公告） */
      listBatch({
        groupNo: 'FZ-2026-014',
        orgType: 'self',
        projectName: '江北区港城工业园标准厂房租赁专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'auction',
        city: '江北区',
        district: '寸滩街道',
        address: '港城东路 20 号',
        targets: [
          {
            code: 'XJZC-2026-0073', short: '港城厂房 A',
            name: '江北区港城工业园标准厂房 A 栋 3 年租赁权',
            category: '厂房/仓库', area: 1500, price: 24, deposit: 20000, leaseDuration: 36,
            status: 'ended', statusText: '已结束',
            pub: -22,
            records: [rec('29', 31200, -13, 10, 5), rec('30', 31800, -12, 9, 48), rec('31', 32400, -12, 14, 10)],
          },
          {
            code: 'XJZC-2026-0074', short: '港城厂房 B',
            name: '江北区港城工业园标准厂房 B 栋 3 年租赁权',
            category: '厂房/仓库', area: 1100, price: 21, deposit: 16000, leaseDuration: 36,
            status: 'ended', statusText: '已结束',
            pub: -22,
            records: [rec('32', 22600, -13, 11, 12), rec('33', 23200, -12, 10, 25)],
          },
        ],
      }),

      /* 行 16：沙坪坝区闲置仓储设备处置专场（2026-11-12 用户裁决新增：非委托〔自主组织〕
         「待确认开标结果」演示——一次报价、报价已截止、结果未确认，orgType='self'，
         开标结果确认页无委托流转环节，结果确认后可直接发布结果公告） */
      listBatch({
        groupNo: 'FZ-2026-015',
        orgType: 'self',
        projectName: '沙坪坝区闲置仓储设备处置专场',
        noticeType: '租售公告',
        flowMode: 'dispose',
        bidMode: 'one-time',
        phase: 'quoteClosed',
        city: '沙坪坝区',
        district: '井口街道',
        address: '井口工业园 8 号',
        minBidders: 2,
        targets: [
          {
            code: 'XJZC-2026-0075', short: '井口仓储设备',
            name: '沙坪坝区井口街道闲置仓储设备一批处置',
            category: '其他资产', area: 620, price: 320000, deposit: 16000,
            status: 'ended', statusText: '已结束',
            pub: -18,
            records: [rec('34', 332000, -10, 10, 15), rec('35', 338000, -8, 15, 42)],
          },
          {
            code: 'XJZC-2026-0076', short: '青杠老库房',
            name: '沙坪坝区井口街道老库房及附属设施处置',
            category: '厂房/仓库', area: 900, price: 260000, deposit: 13000,
            status: 'ended', statusText: '已结束',
            pub: -18,
            records: [rec('36', 268000, -9, 9, 30), rec('37', 274000, -6, 14, 8)],
          },
        ],
      }),

      /* 行 17：两江新区水土产业园资产租赁专场（2026-11-23 新增：「待评审·不评分」演示——
         一次报价启用评审但不评分（evaluation='yes'、winRule=price），报价已截止、评审未开始；
         承载资格审核外「一键通过（不评分）」与批量下载竞买方评审结果的功能演示） */
      listBatch({
        groupNo: 'FZ-2026-016',
        projectName: '两江新区水土产业园资产租赁专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'one-time',
        winRule: 'score',
        phase: 'quoteClosed',
        city: '渝北区',
        district: '水土街道',
        address: '水土高新技术产业园云汉大道 5 号',
        minBidders: 2,
        targets: [
          {
            code: 'XJZC-2026-0077', short: '水土标准厂房',
            name: '两江新区水土产业园标准厂房 3 年租赁权',
            category: '厂房/仓库', area: 1100, price: 28, deposit: 24000,
            status: 'ended', statusText: '已结束',
            pub: -16,
            records: [rec('38', 512000, -10, 10, 8), rec('39', 518000, -8, 15, 40)],
          },
          {
            code: 'XJZC-2026-0078', short: '水土办公楼',
            name: '两江新区水土街道闲置办公楼 3 年租赁权',
            category: '办公用房', area: 680, price: 35, deposit: 16000,
            status: 'ended', statusText: '已结束',
            pub: -16,
            records: [rec('40', 388000, -10, 11, 12), rec('41', 392000, -7, 16, 5)],
          },
        ],
      }),

      /* 行 18：北碚区闲置办公设备资产处置专场（2026-11-26 新增：非委托〔自主组织〕「待发布结果」
         演示——一次报价、报价数≥最少家数（不被自动定标流标）、开标结果已落库确认，
         承载项目选项卡「待发布结果公告」待办计数与项目级「发布结果公告」操作演示） */
      listBatch({
        groupNo: 'FZ-2026-017',
        orgType: 'self',
        projectName: '北碚区闲置办公设备资产处置专场',
        noticeType: '租售公告',
        flowMode: 'dispose',
        bidMode: 'one-time',
        phase: 'quoteClosed',
        city: '北碚区',
        district: '蔡家岗街道',
        address: '蔡同路 66 号',
        minBidders: 3,
        targets: [
          {
            code: 'XJZC-2026-0079', short: '蔡家办公设备',
            name: '北碚区蔡家岗街道闲置办公设备一批处置',
            category: '其他资产', area: 500, price: 150000, deposit: 8000,
            status: 'ended', statusText: '已结束',
            pub: -20,
            records: [rec('42', 158000, -9, 10, 12), rec('43', 163000, -8, 11, 30), rec('44', 166000, -6, 14, 20)],
          },
          {
            code: 'XJZC-2026-0080', short: '蔡家打印设备',
            name: '北碚区蔡家岗街道旧打印复印设备处置',
            category: '其他资产', area: 200, price: 50000, deposit: 3000,
            status: 'ended', statusText: '已结束',
            pub: -20,
            records: [rec('45', 50000, -9, 10, 40), rec('46', 53000, -8, 13, 22), rec('47', 55000, -6, 15, 8)],
          },
        ],
      }),

      /* 行 20：渝中区两路口闲置商铺处置专场（2026-11-26 新增：已结束·一次报价门户演示——
         门户「全部标的」已结束筛选此前仅有在线竞价标的；本批次公告类型＝结果公告、
         开标结果与公示开关已预置，承载标的详情「结果信息」选项卡演示） */
      listBatch({
        groupNo: 'FZ-2026-018',
        projectName: '渝中区两路口闲置商铺处置专场',
        noticeType: '结果公告',
        flowMode: 'dispose',
        bidMode: 'one-time',
        phase: 'ended',
        city: '渝中区',
        district: '两路口街道',
        address: '中山支路 16 号',
        minBidders: 3,
        responseRequired: true,
        responseNote: '请上传响应文件（报价函、资信材料等），格式不限，单文件 ≤50MB。',
        targets: [
          {
            code: 'XJZC-2026-0081', short: '两路口商铺',
            name: '渝中区两路口街道临街商铺处置',
            category: '商铺/写字楼', area: 240, price: 980000, deposit: 50000,
            status: 'ended', statusText: '已结束',
            pub: -20,
            records: [rec('48', 980000, -12, 9, 40), rec('49', 1030000, -12, 10, 26), rec('50', 1080000, -12, 11, 5)],
          },
          {
            code: 'XJZC-2026-0082', short: '两路口库房',
            name: '渝中区两路口街道闲置库房处置',
            category: '厂房/仓库', area: 420, price: 620000, deposit: 30000,
            status: 'ended', statusText: '已结束',
            pub: -20,
            records: [rec('51', 620000, -12, 9, 55), rec('52', 650000, -12, 10, 40)],
          },
          {
            /* 2026-12-25 用户裁决：已结束废标演示标的（实际结果见 openResults「XJZC-2026-0088」＝废标） */
            code: 'XJZC-2026-0088', short: '两路口沿街门面',
            name: '渝中区两路口街道沿街门面处置',
            category: '商铺/写字楼', area: 130, price: 560000, deposit: 28000,
            status: 'ended', statusText: '已结束',
            pub: -20,
            records: [rec('53', 560000, -12, 9, 30), rec('54', 585000, -12, 10, 15)],
          },
        ],
      }),

      /* 行 21：江北区闲置门市租赁专场（2026-11-26 新增：在线竞价·倒计时〔长期挂网〕演示——
         报名中、无固定报名截止 / 竞价起止时间，无人报名则长期挂网，
         承载公告正文竞价模式公示与门户长期挂网状态演示） */
      listBatch({
        groupNo: 'FZ-2026-019',
        projectName: '江北区闲置门市租赁专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'auction',
        auctionSubMode: 'countdown',
        regDuration: 24,
        /* 出租方/处置方联系串非空＝出租方/处置方与受托方联系信息不同，公告联系方式双卡演示 */
        lessorContact: '李强　139 8300 2022',
        phase: 'signup',
        city: '江北区',
        district: '大石坝街道',
        address: '盘溪路 20 号',
        minBidders: 2,
        targets: [
          {
            code: 'XJZC-2026-0083', short: '大石坝门市',
            name: '江北区大石坝街道临街门市 3 年租赁权',
            category: '商铺/写字楼', area: 95, price: 85, deposit: 20000,
            status: 'process', statusText: '报名中',
            pub: -1,
          },
          {
            code: 'XJZC-2026-0084', short: '盘溪门市',
            name: '江北区盘溪路闲置门市 2 年租赁权',
            category: '商铺/写字楼', area: 68, price: 72, deposit: 15000,
            status: 'process', statusText: '报名中',
            pub: -1,
          },
        ],
      }),

      /* 行 22：渝北区回兴街道闲置商业用房处置专场（2026-12-21 C-100/C-101 新增：
         一次报价·自动延期演示——0085 启用自动延期、无人报价，已自动延期 3 轮（数据留存仅展示最近一次）；
         0086 同启用自动延期但已有 2 条报价，不满足「取消长期挂网」门控） */
      listBatch({
        groupNo: 'FZ-2026-020',
        orgType: 'self',
        projectName: '渝北区回兴街道闲置商业用房处置专场',
        noticeType: '租售公告',
        flowMode: 'dispose',
        bidMode: 'one-time',
        phase: 'quote',
        city: '渝北区',
        district: '回兴街道',
        address: '兴科大道 88 号',
        minBidders: 3,
        targets: [
          {
            code: 'XJZC-2026-0085', short: '回兴闲置商业用房',
            name: '渝北区回兴街道闲置商业用房处置',
            category: '商铺/写字楼', area: 520, price: 780000, deposit: 40000,
            status: 'process', statusText: '报价中',
            pub: -18,
            autoDelay: true, delayTimeValue: 7,
            quoteStart: [-18, 9], quoteEnd: [5, 17],
            records: [],
          },
          {
            code: 'XJZC-2026-0086', short: '回兴闲置库房',
            name: '渝北区回兴街道闲置库房处置',
            category: '厂房/仓库', area: 360, price: 420000, deposit: 25000,
            status: 'process', statusText: '报价中',
            pub: -18,
            autoDelay: true, delayTimeValue: 7,
            quoteStart: [-18, 9], quoteEnd: [5, 17],
            records: [rec('53', 430000, -9, 10, 15), rec('54', 436000, -7, 11, 40)],
          },
        ],
      }),

      /* 行 23：北碚区歇马街道闲置门面租赁专场（2026-12-21 C-101 新增：
         在线竞价·模式 B 倒计时、报名进行中且无人报名（signupCount=0）——可「取消长期挂网」） */
      listBatch({
        groupNo: 'FZ-2026-021',
        orgType: 'self',
        projectName: '北碚区歇马街道闲置门面租赁专场',
        noticeType: '租售公告',
        flowMode: 'lease',
        bidMode: 'auction',
        auctionSubMode: 'countdown',
        regDuration: 24,
        phase: 'signup',
        city: '北碚区',
        district: '歇马街道',
        address: '歇马路 36 号',
        minBidders: 2,
        targets: [
          {
            code: 'XJZC-2026-0087', short: '歇马临街门面',
            name: '北碚区歇马街道临街门面 2 年租赁权',
            category: '商铺/写字楼', area: 82, price: 58, deposit: 12000,
            status: 'process', statusText: '报名中',
            pub: -2,
            signupCount: 0,
          },
        ],
      }),
    ],
  };
}

/* ---------- 读写与订阅 ---------- */

function clone<T>(o: T): T {
  return JSON.parse(JSON.stringify(o));
}

function read(): Db | null {
  try {
    const raw = window.localStorage ? localStorage.getItem(KEY) : null;
    if (!raw) return null;
    const d = JSON.parse(raw) as Db;
    if (!(d && d.batches && d.batches.length)) return null;
    if (d.seedVersion !== SEED_VERSION) return null;
    /* 跨天重置（2026-11-11 用户裁决）：演示时间为 seed 当天的相对偏移落库值，
       隔天不重置会导致四态分布漂移（全部退化为已结束），故非当天数据视为失效重新 seed */
    if (d.seedDay !== fmtD(new Date())) return null;
    return d.batches.every((p) => p && p.targets && p.targets.length) ? d : null;
  } catch {
    return null;
  }
}

function write(d: Db) {
  try {
    if (window.localStorage) localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* 隐私模式 / 配额不足：退化为本页内存态 */
  }
  notify();
}

let cache: Db | null = null;
const listeners = new Set<() => void>();
let version = 0;

function notify() {
  version++;
  listeners.forEach((l) => l());
}

function db(): Db {
  if (!cache) cache = read() || seed();
  return cache;
}

/** 供 React 订阅（useSyncExternalStore） */
export function subscribeStore(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function storeVersion(): number {
  return version;
}
export function useStoreVersion(): number {
  return useSyncExternalStore(subscribeStore, storeVersion, storeVersion);
}

/* =========================================================
   规则层：由组合派生（唯一口径来源）
   三个维度：流转方式（批次级）× 竞价方式（标的级）× 评审环节（标的级）
   ========================================================= */

export const rules = {
  /* 流转方式 */
  flowText: { lease: '资产租赁', dispose: '资产处置' } as Record<FlowMode, string>,

  /* 竞价方式（D-19 两值） */
  bidText: { 'one-time': '一次报价', auction: '在线竞价' } as Record<BidMode, string>,

  /** 竞价方式完整展示文案（2026-12-25 用户裁决 Q2：一次报价（价高者得）/ 一次报价（综合评审）/ 在线竞价） */
  modeText(bidMode: BidMode, winRule?: WinRule): string {
    if (bidMode === 'auction') return '在线竞价';
    return winRule === 'score' ? '一次报价（综合评审）' : '一次报价（价高者得）';
  },

  /* 竞价方式文案 → 枚举（列表行以文案驱动时使用） */
  modeOfText(text: string): BidMode {
    if (text === '在线竞价') return 'auction';
    return 'one-time';
  },

  /* 是否存在（报名 + 预审）环节：仅在线竞价有 */
  hasSignup(bidMode: BidMode): boolean {
    return bidMode === 'auction';
  },

  /* 是否展示评审环节：一次报价显示，在线竞价不显示 */
  showEval(bidMode: BidMode): boolean {
    return bidMode !== 'auction';
  },

  /* 评分最高成交：强制开启评审与响应文件必传（原综合评审口径，老系统 RuleInfo；D-19） */
  evalLocked(bidMode: BidMode, winRule?: WinRule): boolean {
    return bidMode === 'one-time' && winRule === 'score';
  },

  /* ---------- 流程步骤条（受托方生命周期）----------
     2026-11-11 用户裁决：按「竞价方式 × 是否启用评审」分支
     · 在线竞价：报名 → 资格审核 → 在线竞价 → 确认竞价结果 → 发布结果公告（无评审）
     · 一次报价（要评审）/ 综合评审：报价 → 开标 → 评审 → 确认开标结果 → 发布结果公告
     · 一次报价（不评审）：报价 → 开标 → 确认开标结果 → 发布结果公告（「开标」为虚拟环节） */
  flowSteps(bidMode: BidMode, evalOn: boolean, flowMode: FlowMode = 'dispose'): string[] {
    /* V4（REQ-V4-01）：第一步＝填写标的信息、第二步＝发布租售公告 */
    const party = flowMode === 'lease' ? '竞租方' : '竞买方';
    const head = ['填写标的信息', flowMode === 'lease' ? '发布招租公告' : '发布处置公告'];
    if (bidMode === 'auction') {
      return [...head, party + '报名', '资格审核', '在线竞价', '确认竞价结果', '发布结果公告'];
    }
    return evalOn
      ? [...head, party + '报价', '开标', '评审', '确认开标结果', '发布结果公告']
      : [...head, party + '报价', '开标', '确认开标结果', '发布结果公告'];
  },

  /* 行状态 → 已完成步骤数（步骤条打勾数量），按竞价方式 × 是否评审派生 */
  flowStepDone(bidMode: BidMode, evalOn: boolean, status: string, flowMode: FlowMode = 'dispose'): number {
    const steps = this.flowSteps(bidMode, evalOn, flowMode);
    /** 某步之前的已完成步数（0 基下标＝该步尚未完成） */
    const before = (label: string) => {
      const i = steps.indexOf(label);
      return i < 0 ? 1 : i;
    };
    const quoteBid = before((flowMode === 'lease' ? '竞租方' : '竞买方') + '报价');
    switch (status) {
      case '暂存':
      case '退回':
      case '待发布需求公告':
        return 1;
      case '作废':
      case '已发布需求公告':
        return before(flowMode === 'lease' ? '发布招租公告' : '发布处置公告') + 1;
      case '报名待审核':
        return bidMode === 'auction' ? before('资格审核') : quoteBid;
      case '待竞价':
      case '竞价中':
        return bidMode === 'auction' ? before('在线竞价') : quoteBid;
      case '待评审':
        return evalOn ? before('评审') : before('确认开标结果');
      /* 待确认竞价结果（在线竞价专用状态，2026-11-12 用户裁决）与待确认开标结果同一步骤 */
      case '待确认竞价结果':
      case '待确认开标结果':
        return bidMode === 'auction' ? before('确认竞价结果') : before('确认开标结果');
      case '待发布结果':
        return before('发布结果公告');
      case '已发布结果公告':
      case '竞拍结束':
        return steps.length;
      default:
        return 1;
    }
  },

  /* 成交方式：只读派生（D-19：一次报价可选拍价最高 / 评分最高，在线竞价恒报价最高） */
  winRule(bidMode: BidMode, winRule?: WinRule): string {
    return this.evalLocked(bidMode, winRule) ? '评分最高' : '报价最高';
  },

  /* 交易时间口径文案 */
  timeText(bidMode: BidMode): string {
    return bidMode === 'auction' ? '竞价时间' : '报价时间';
  },

  /* 交易时间区间文案 */
  rangeText(bidMode: BidMode): string {
    return bidMode === 'auction' ? '竞价区间' : '报价区间';
  },

  /* 竞租方 / 竞买方数量口径文案 */
  countText(bidMode: BidMode, flowMode: FlowMode = 'dispose'): string {
    const party = flowMode === 'lease' ? '竞租方' : '竞买方';
    return bidMode === 'auction' ? '报名' + party + '数量' : '报价' + party + '数量';
  },

  /* 流标说明（2026-11-12 用户裁决·定稿）：
     在线竞价 → 报名竞买方数量不满足项目需求；
     一次报价 / 综合评审 → 报价竞买方数量不满足项目需求 */
  failReason(bidMode: BidMode, flowMode: FlowMode = 'dispose'): string {
    const party = flowMode === 'lease' ? '竞租方' : '竞买方';
    return bidMode === 'auction'
      ? '报名' + party + '数量不满足项目需求'
      : '报价' + party + '数量不满足项目需求';
  },

  /* ---------- 公告正文 ----------（公告预览页与门户公告详情页共用本函数）
     V4（REQ-V4-09）：公告为标的级，标的级信息（编号/名称/面积/起拍价/保证金金额等）
     直接在正文中展示，入参改为单个标的视图。
     2026-11-25 用户裁决：章节结构与配色对齐老系统 PreViewDetail.tsx，按当前标的设置动态渲染——
     开场引言（红字竞价方式）→ 竞买方要求 → 报名时间(竞价) → 报价/竞价时间 → 保证金
     → 响应文件要求(报价类) → 其他要求及说明（红字成交原则/报价说明）→ 联系方式 → 责任声明。
     2026-11-26 用户裁决：取消「标的物介绍」板块（标的级信息由标的详情「标的介绍」Tab 展示，
     targetIntroHtml 单源保留给结果公告正文与标的介绍 Tab）；章节编号自竞买方要求起顺延。
    2026-11-26 用户裁决：长期挂网（倒计时竞价）公示资格审核时长 / 竞价时长 / 延时周期，
    并在报名倒计时下方公示时间节点计算方式（标的详情倒计时区与公告正文共用 longTermNoticeText 单源）。 */
  /* 倒计时竞价（长期挂网）时间节点说明（标的详情倒计时区与公告正文共用，单源；
     2026-11-26 用户裁决：时间节点逐项整理、分行展示，更直观） */
  longTermNoticeLines(v0: TargetView): string[] {
    const provider = v0.flowMode === 'lease' ? '竞租方' : '竞买方';
    return [
      '①报名：有' + provider + '报名后自动开始报名倒计时（' + v0.regDuration + ' 小时），倒计时结束时截止报名与报价；',
      '②资格审核：报名倒计时结束后自动开始资格审核，资格审核时长 ' + v0.auditDuration + ' 小时，届满后结束资格审核；',
      '③竞价：资格审核结束后自动开始竞价，竞价时长 ' + v0.quoteHours + ' 小时 ' + v0.quoteMinutes + ' 分钟；',
      '④延时周期：竞价时长届满前一个延时周期（' + v0.delayCycle + ' 分钟）内有人出价的，竞价倒计时自动顺延一个延时周期，竞价截止时点以竞价倒计时所产生的延时时间为最终结束时间；',
      '⑤长期挂网：无人报名时本标的长期挂网，报名入口持续开放；',
      /* 2026-12-07 用户裁决（REQ-V4-21）：长期挂网闭环——预审 / 竞价环节人数为 0 时重开报名入口 */
      '⑥报名入口重新开启：资格审核结束后通过预审的' + provider + '数量为 0，或竞价结束后参与竞价的' + provider +
        '数量为 0 时，报名入口重新开启，标的继续挂网。',
    ];
  },
  noticeBody(v0: TargetView): string {
    if (!v0) return '<p>暂无公告正文内容。</p>';

    const isLease = v0.flowMode === 'lease';
    const isAuction = v0.bidMode === 'auction';
    const action = isLease ? '公开招租' : '公开处置';
    const provider = isLease ? '竞租方' : '竞买方';
    const lessorLabel = isLease ? '出租方' : '处置方';
    const depName = isLease ? '竞租保证金' : '竞买保证金';
    /* 联系人串口径同 resultBodyHtml：「姓名　电话」 */
    const ct = String(v0.contact || '').trim().split(/\s+/);

    /* 配色（2026-12-07 用户裁决：取消大面积红字，改「加粗深色强调 + 少量警示色」）：
       em＝加粗深色（模式名、买家类型、操作要求）；warn＝警示色（仅"否则报价无效"等硬性后果行）；
       callout＝琥珀提示框（长期挂网等需要框出的说明）；灰说明、#3f3d3d 内容、联系卡灰底沿用老系统 */
    const em = (s: string) => '<span style="font-weight:bold;color:#3f3d3d">' + s + '</span>';
    const warn = (s: string) => '<span style="color:#d46b08;font-weight:bold">' + s + '</span>';
    const callout = (s: string) =>
      '<div style="margin:8px 0;padding:10px 12px;background:#FFF7E6;border-left:3px solid #d46b08;color:#874d00;line-height:1.9">' + s + '</div>';
    /* 「标签：值」行（老系统 desTitle 灰 / desContent 深灰） */
    const kv = (k: string, v: string) =>
      '<div><span style="display:inline-block;color:#999;line-height:30px">' + k + '：</span>' +
      '<span style="color:#3f3d3d;padding-left:10px">' + v + '</span></div>';
    /* 章节框（老系统 containerBox：18px 加粗标题 + 灰说明 + padding 内容） */
    const secBox = (title: string, body: string, hint?: string) =>
      '<div style="margin:10px 0"><h2 style="font-size:18px;font-weight:bold;margin:0">' + title +
      (hint ? '<span style="color:#999;font-size:14px;font-weight:normal;margin-left:6px">（' + hint + '）</span>' : '') +
      '</h2><div style="padding:20px 0 4px">' + body + '</div></div>';
    /* 联系卡（老系统 orgCard：灰底信息块） */
    const orgCard = (rows: [string, string][]) =>
      '<div style="padding:14px;background:#f0f0f0;min-width:400px;width:fit-content">' +
      rows.map(([k, v]) => kv(k, v)).join('') + '</div>';

    /* 竞买方要求（第二节：必传清单深灰＋加粗前缀 + 其他须知；全空兜底文案） */
    const reqBody =
      v0.quals.map((q, i) => '<div style="color:#3f3d3d">（' + (i + 1) + '）' + em('报价时必须上传：') + q + '</div>').join('') +
      (v0.bidRequirements
        ? '<div style="margin-top:20px"><div>其他' + provider + '须知：</div><div style="color:#3f3d3d">' + v0.bidRequirements + '</div></div>'
        : '') +
      (!v0.quals.length && !v0.bidRequirements
        ? '<div style="margin-top:20px">无其他' + provider + '资质要求</div>'
        : '');

    /* 开场引言（老系统 intro：委托关系 + 竞价模式红字收尾） */
    let h =
      '<p style="padding:20px 0;color:#666">' + v0.execOrg + '（受托方）受' + v0.lessor +
      '（' + lessorLabel + '）委托，对' + v0.name + '（标的）采用' + v0.bidText +
      '模式发起了' + action + '，欢迎符合本标的公告要求的' + provider + '参与' + em(v0.bidText) + '。</p>';

    h += secBox(
      '一、' + provider + '要求',
      reqBody,
      '参加本标的的' + provider + '必须在“本平台”注册，成为有效用户（' + em(v0.buyerTypeText) + '）。'
    );

    /* 二、报名时间（老系统仅 AUCTION 显示本节；审核开始时间＝报名截止时间；
       2026-11-26 公示口径：倒计时竞价〔长期挂网〕无固定报名截止，公示报名倒计时长，
       长期挂网说明放在报名倒计时下方） */
    if (isAuction) {
      const longTerm = v0.auctionSubMode === 'countdown';
      h += secBox(
        '二、报名时间',
        longTerm
          ? kv('报名开始时间', v0.signupStartText || '--') +
              kv('报名倒计时', v0.regDuration + ' 小时') +
              callout('本标的采用倒计时竞价（无人参与则长期挂网）模式：' +
              '有' + provider + '报名后自动开始报名倒计时，倒计时结束时截止报名与报价；无人报名时本标的长期挂网，报名入口持续开放；' +
              '资格审核通过人数或参与竞价人数为 0 时，报名入口重新开启，标的继续挂网。')
          : kv('报名开始时间', v0.signupStartText || '--') +
              kv('报名截止时间', v0.signupEndIso || '--') +
              kv('报名审核开始时间', v0.signupEndIso || '--') +
              kv('报名审核截止时间', v0.signupAuditEndText || '--'),
        longTerm
          ? undefined
          : '请在报名有效时间段' +
              em('按标的公告要求上传附件及完善联系方式进行报名，' + provider + '审核通过后才能参与报价竞价。')
      );
    }

    /* 二/三、报价（竞价）时间（老系统 quoteTimeMode＝公示即可报价时开始时间替换文案；
       2026-11-26 用户裁决：固定期限竞价取消「不自动延期」句，公示延时周期与延时截止口径；
       倒计时竞价〔长期挂网〕公示资格审核时长 / 竞价时长 / 延时周期与时间节点计算方式） */
    if (isAuction) {
      const longTerm = v0.auctionSubMode === 'countdown';
      h += secBox(
        '三、竞价时间',
        longTerm
          ? kv('竞价模式', '倒计时竞价（无人参与则长期挂网）') +
              kv('资格审核时长', v0.auditDuration + ' 小时') +
              kv('竞价时长', v0.quoteHours + ' 小时 ' + v0.quoteMinutes + ' 分钟') +
              kv('延时周期', v0.delayCycle + ' 分钟') +
              '<div style="margin-top:8px">' + em('时间节点计算说明：') + '</div>' +
              rules.longTermNoticeLines(v0).map((l) => '<div style="color:#3f3d3d">' + l + '</div>').join('')
          : kv('竞价模式', '固定期限竞价') +
              kv('竞价开始时间', v0.start || '--') +
              kv('竞价截止时间', v0.end || '--') +
              kv('延时周期', v0.delayCycle + ' 分钟') +
              '<div style="color:#3f3d3d;margin-top:8px">在项目规定的报价时间截止后将进入5分钟的竞价倒计时阶段，若在倒计时内有更高的报价，则自动顺延5分钟计算倒计时，直到倒计时内无更高报价，则竞价结束。</div>',
        '请在报名有效时间段' + em('按标的公告要求上传附件及完善联系方式后，进入竞价大厅参与在线竞价。')
      );
    } else {
      h += secBox(
        '二、报价时间',
        kv('报价开始时间', v0.quoteTimeMode === 'pub_notice' ? '公告发布后即可报价' : v0.start || '--') +
          kv('报价截止时间', v0.end || '--'),
        '请在报名有效时间段进行报价'
      );
    }

    /* 三/四、竞租 / 竞买保证金（2026-12-25 用户裁决 Q6：新增是否缴纳；缴纳方式仅电子保函 / 转账 / 以上全部方式） */
    let depBody = '';
    if (!v0.depositRequired) {
      depBody = '本标的无需缴纳' + depName;
    } else {
      if (v0.depositWay === '以上全部方式') {
        depBody += kv('方案一（推荐）', provider + '在线申请保函，由保函代替保证金') + kv('方案二', '直接缴纳保证金');
      }
      if (v0.depositWay === '转账' || v0.depositWay === '以上全部方式') {
        depBody += orgCard([
          ['开户行', v0.depositBank || '--'],
          ['账户名', v0.depositAccountName || '--'],
          ['账号', v0.depositAccountNo || '--'],
        ]);
      }
      if (v0.depositWay === '电子保函（推荐）') {
        depBody += '<div>' + provider + '在线申请保函，由保函代替保证金</div>';
      }
      depBody +=
        '<div style="margin-top:8px">' + warn('注：请' + provider + '按本标的公告要求' +
        (v0.depositWay === '电子保函（推荐）'
          ? '在线申请保函'
          : v0.depositWay === '以上全部方式'
            ? '在线申请保函或缴纳保证金'
            : '缴纳保证金') +
        '，否则报价无效。') + '</div>';
    }
    h += secBox(isAuction ? '四、' + depName : '三、' + depName, depBody);

    /* 四、响应文件要求（老系统仅报价类显示本节） */
    if (!isAuction) {
      h += secBox(
        '四、响应文件要求',
        kv('响应文件', v0.responseRequired ? '必须上传' : '不要求上传') +
          (v0.responseRequired ? kv('响应文件要求', v0.responseNote || '—') : '')
      );
    }

    /* 五、其他要求及说明（成交原则 + 报价说明，老系统整段红字；原承租人信息不公示，仅公示权利说明） */
    const sameTop = v0.winRuleVal === 'score' ? '评分' : '报价';
    let otherBody = '<div>（一）成交原则说明</div>';
    if (isAuction) {
      /* 2026-11-26 公示口径：在线竞价亦可启用原承租人优先承租权（C-97），同价时按原承租人优先 */
      otherBody += '<p style="color:#3f3d3d">在符合标的公告要求' + em('按报价最高的原则推荐成交') + provider +
        '。如出现两个及以上' + provider + '报价相同且均为最高，' +
        (v0.priorityRight ? '则' + em('按原承租人优先承租的原则') + '推荐成交' + provider + '。</p>' : '则由' + lessorLabel + '自主选定成交' + provider + '。</p>');
      /* 2026-11-26 用户裁决：不公示原承租人信息，仅公示其权利说明（与其他内容对齐、不缩进、不特别提醒不公示） */
      if (v0.priorityRight) {
        otherBody += '<div style="color:#3f3d3d">' + em('原承租人优先承租权说明：') + '本标的设置原承租人优先承租权，' +
          '原承租人可在竞价过程中按当前最高价等价出价（与最高价一致、不加价）；如出现两个及以上' + provider +
          '报价相同且均为最高，按原承租人优先承租的原则推荐成交' + provider + '。</div>';
      }
    } else {
      otherBody +=
        '<p style="color:#3f3d3d">在符合标的公告要求的' + provider + '数量不少于“' + em(v0.minBidders + '家') +
        '”的前提下，按“' + em(v0.winRule) + '”的原则推荐成交' + provider + '。如出现两个及以上' + provider + sameTop +
        '相同且均为最高，' +
        (v0.priorityRight ? '则' + em('按原承租人优先承租的原则') + '推荐成交' + provider + '。</p>' : '则由' + lessorLabel + '自主选定成交' + provider + '。</p>');
      /* 2026-11-26 用户裁决：不公示原承租人信息，仅公示其权利说明（与其他内容对齐、不缩进、不特别提醒不公示） */
      if (v0.priorityRight) {
        otherBody += '<div style="color:#3f3d3d">' + em('原承租人优先承租权说明：') + '本标的设置原承租人优先承租权，' +
          '如出现两个及以上' + provider + '报价相同且均为最高，按原承租人优先承租的原则推荐成交' + provider + '。</div>';
      }
    }
    otherBody += '<p>（二）报价说明</p>';
    if (isAuction) {
      otherBody +=
        '<p style="color:#3f3d3d">本标的采用“' + em(v0.bidText) + '”竞价模式，' + provider +
        '须在本标的公告规定的报价有效时间段内，在线上传资格及响应文件（不含报价）并完成初始报价后，进入竞价大厅参与多次匿名公开竞价（加价幅度为' +
        em(money0(v0.step) + '元') + '），每一次报价须按加价幅度的整数倍调增，最后提交的竞价价将作为最终报价。</p>';
    } else {
      otherBody +=
        '<p style="color:#3f3d3d">本标的采用“' + em(v0.bidText) + '”竞价模式，' + provider +
        '须在本标的公告规定的报价有效时间段内进行在线报价，在报价截止前可修改报价，报价时所提交的金额（报价总额与明细报价金额）必须与响应文件中报价金额一致，' +
        warn('否则报价无效。') + '</p>';
    }
    h += secBox('五、其他要求及说明', otherBody);

    /* 六、联系方式（老系统 orgCard：受托方 + 出租方/处置方；
       2026-11-26 用户裁决：出租方/处置方与受托方一致时只显示受托方一张卡，不同时两者都显示） */
    const sameLessor = !String(v0.lessorContact || '').trim();
    h += secBox(
      '六、联系方式',
      '<div>受托方</div>' +
        orgCard([
          ['单位名称', v0.execOrg || '--'],
          ['联系人', ct[0] || '--'],
          ['联系方式', ct.slice(1).join(' ') || '--'],
        ]) +
        (sameLessor
          ? ''
          : '<div style="margin-top:20px">' + lessorLabel + '</div>' +
            orgCard([
              ['单位名称', v0.lessor || '--'],
              ['联系人', (v0.lessorContact || v0.contact).trim().split(/\s+/)[0] || '--'],
              ['联系方式', (v0.lessorContact || v0.contact).trim().split(/\s+/).slice(1).join(' ') || '--'],
            ]))
    );

    h +=
      '<div style="margin:10px 0;padding-bottom:10px"><div style="color:#666">' + em('责任声明：') +
      lessorLabel + '、第三方专业服务机构在本页面发布的所有信息必须真实、完整、有效，并对此承担相应的法律责任。</div></div>';
    return h;
  },

  /* ---------- 倒计时阶段分支 ---------- */
  cd(
    bidMode: BidMode,
    phase: Phase,
  ): { label: string; suffix: string; range: string; from: string; to: string; over: string } | null {
    if (phase === 'ended') return null;
    const map: Record<string, { label: string; suffix: string; range: string; from: string; to: string; over: string }> = {
      'auction.signup': { label: '距报名截止', suffix: '后截止报名', range: '报名区间', from: 'signup', to: 'signupEndIso', over: '已到报名截止时间（等待资格审核）' },
      'auction.review': { label: '距竞价开始', suffix: '后开始竞价', range: '竞价区间', from: 'start', to: 'startIso', over: '竞价即将开始' },
      'auction.bidding': { label: '距竞价截止', suffix: '后截止竞价', range: '竞价区间', from: 'start', to: 'endIso', over: '已到竞价截止时间（竞拍延时中）' },
      'quote.wait': { label: '距报价开始', suffix: '后开始报价', range: '报价区间', from: 'start', to: 'startIso', over: '报价即将开始' },
      /* 2026-11-26 用户裁决：距报价截止不再显示「后截止报价」后缀（suffix=''）；
         endText 推导对空 suffix 的兜底结果仍为「报价截止」，不受影响 */
      'quote.open': { label: '距报价截止', suffix: '', range: '报价区间', from: 'start', to: 'endIso', over: '已到报价截止时间（等待开标）' },
    };
    const isAuction = bidMode === 'auction';
    return (
      map[(isAuction ? 'auction.' : 'quote.') + phase] ||
      (isAuction ? map['auction.bidding'] : map['quote.open'])
    );
  },

  /* 该标的在当前时刻所处的阶段（由时间推导） */
  phaseOf(t: Target): Phase {
    const now = Date.now();
    if (t.status === 'ended') return 'ended';
    /* 2026-12-21 C-101：取消长期挂网后终止自动延期 / 报名倒计时，报名与报价入口不再开放 */
    if (t.longTermCancelledAt) return 'ended';
    /* 倒计时竞价（长期挂网）：无固定竞价截止，报名入口持续开放（2026-11-26 演示口径） */
    if (t.mode === 'auction' && t.auctionSubMode === 'countdown' && !t.auctionEnd) return 'signup';
    if (!rules.hasSignup(t.mode)) {
      if (t.quoteStart && now < new Date(t.quoteStart).getTime()) return 'quoteWait';
      if (t.quoteEnd && now >= new Date(t.quoteEnd).getTime()) return 'ended';
      return 'quoteOpen';
    }
    if (t.signupEnd && now < new Date(t.signupEnd).getTime()) return 'signup';
    if (t.auctionStart && now < new Date(t.auctionStart).getTime()) return 'review';
    if (t.auctionEnd && now >= new Date(t.auctionEnd).getTime()) return 'ended';
    return 'bidding';
  },
};

/* ---------- 视图层 ---------- */

function fmt(v: string): string {
  return v ? String(v).replace('T', ' ') : '';
}
/** datetime-local 加 N 分钟（与 publish-form.addMin 同式）：竞拍截止时间按「竞价开始＋竞价时长」派生 */
function addMin(dt: string, mins: number): string {
  if (!dt) return '';
  const d = new Date(dt.replace(' ', 'T'));
  if (isNaN(d.getTime())) return '';
  const out = new Date(d.getTime() + mins * 60000);
  const p = (x: number) => (x < 10 ? '0' + x : '' + x);
  return out.getFullYear() + '-' + p(out.getMonth() + 1) + '-' + p(out.getDate()) + 'T' + p(out.getHours()) + ':' + p(out.getMinutes());
}
function toISO(v: string): string {
  if (!v) return '';
  const s = String(v).replace(' ', 'T');
  return s.length === 16 ? s + ':00' : s;
}
function range(a: string, b: string): string {
  return a && b ? fmt(a) + ' ～ ' + fmt(b) : '';
}
function money0(n: number | string | undefined): string {
  if (n === '' || n == null) return '面议';
  return '¥ ' + Number(n).toLocaleString('zh-CN');
}

const PRICE_MODE_TEXT: Record<string, string> = {
  perSqmMonth: '元/平方米/月',
  perAreaMonth: '元/月',
  total: '总价',
};

export interface TargetView {
  code: string;
  short: string;
  name: string;
  idx: number;
  /** 所属发布批次下标（V4：gIdx＝批次，batch 编号见 groupNo） */
  gIdx: number;
  flowMode: FlowMode;
  flowText: string;
  /** 流转方式术语（2026-12-25 用户裁决 Q1：出租方 / 处置方、竞租方 / 竞买方、竞租保证金 / 竞买保证金…） */
  terms: ReturnType<typeof flowTerms>;
  /** 公告类型展示文案：招租公告 / 处置公告 / 变更公告 / 结果公告 */
  noticeTypeText: string;
  /** 竞租保证金 / 竞买保证金名称（Q12） */
  depositName: string;
  /** 是否缴纳保证金（Q6） */
  depositRequired: boolean;
  /** 发布项目编号（同批次标的同号；暂存 / 待发布批次为空） */
  groupNo: string;
  /** 批次级项目名称（透传自 Batch.projectName，豆腐块「所属项目：{名称}」用，C-104） */
  projectName: string;
  /** 标的级公告（REQ-V4-03：公告名称默认＝标的名称） */
  noticeName: string;
  noticeType: string;
  lessor: string;
  execOrg: string;
  publishTime: string;
  contact: string;
  /** 出租方/处置方联系串「姓名　电话」（?sameAsLessor=false 时由发布页录入；空＝与受托方同） */
  lessorContact: string;
  bidMode: BidMode;
  bidText: string;
  hasSignup: boolean;
  showEval: boolean;
  evalLocked: boolean;
  evaluation: 'yes' | 'no';
  evalText: string;
  evalOn: boolean;
  winRule: string;
  winRuleVal: 'price' | 'score';
  timeText: string;
  rangeText: string;
  signup: string;
  signupStartIso: string;
  signupEndIso: string;
  /** 报名开始时间展示值（按发布页模式派生：公告发布后即可 / 半小时 / 自定义具体时间） */
  signupStartText: string;
  start: string;
  end: string;
  startIso: string;
  endIso: string;
  /** 报价时间模式（仅一次报价 / 综合评审有值）：pub_notice＝公告发布后即可报价 */
  quoteTimeMode?: 'pub_notice' | 'specified_time';
  /* 竞买要求类字段（公告正文引用，2026-11-11 用户裁决：标的级数据进正文、该标红的标红） */
  depositWay: string;
  buyerTypeText: string;
  quals: string[];
  bidRequirements: string;
  responseRequired: boolean;
  responseNote: string;
  price: number;
  floorPrice: string | number;
  deposit: number;
  priceText: string;
  /** C-88 单价制派生：月租金（元/月）、年租金参考、报价记录单位、租赁月数、限价（含单位） */
  monthRent: number;
  monthRentText: string;
  yearRentText: string;
  recordUnit: string;
  leaseMonths: number;
  pricingMode: 'perSqmMonth' | 'perAreaMonth' | 'total';
  floorPriceText: string;
  /** 底价（月租金）＝发布页录入 stockLimit（含计价单位）；底价（总价）＝底价公式计算 */
  limitRentText: string;
  limitTotalText: string;
  /** 底价（月租金）原始值（底价合计等按 stockLimit 口径计算） */
  stockLimit: number;
  depositText: string;
  step: number;
  area: string | number;
  minBidders: number;
  city: string;
  addr: string;
  category: string;
  freeRent: string;
  priceModeText: string;
  /** 租赁计价方式可读描述（带金额，金额从总线派生，2026-11-10 用户口径） */
  priceModeDesc: string;
  priority: string;
  status: PortalDispStatus;
  statusText: string;
  /* 存储侧原始状态：门户展示四态由时间窗推导；管理端终局文案（流拍 / 已终止）走 raw 字段 */
  rawStatus: TargetStatus;
  rawStatusText: string;
  phase: Phase;
  cd: ReturnType<typeof rules.cd>;
  endText: string;
  /** 已结束标的交易结果展示文案（2026-12-25 用户裁决，REQ-137B，豆腐块底部一行）：
      成交＝「成交方：{竞买方}」，废标＝「废标」，流标＝「流标」；未结束为空串 */
  resultText: string;
  desc: string;
  descHtml: string;
  records: BidRecord[];
  /** 标的级附件（REQ-V4-04；公告预览页展示实际录入附件） */
  attaches: [string, string][];
  filled: boolean;
  views: number;
  pub: string;
  /* 公告正文（noticeBody）按老系统 PreViewDetail 动态渲染所需字段 */
  /** 报名审核截止时间（未设置＝空串） */
  signupAuditEndText: string;
  /** 保证金转账账户（D-17 下沉标的信息） */
  depositBank: string;
  depositAccountName: string;
  depositAccountNo: string;
  /** 原承租人优先承租权启用标记（2026-11-26 用户裁决：原承租人信息不公示，公告仅公示权利说明） */
  priorityRight: boolean;
  /** 租金递增描述（仅资产租赁且递增时有值） */
  escalationText: string;
  /* 2026-11-26 公示口径新增 */
  /** 在线竞价子模式：standard＝固定期限竞价（到点截止不自动延期）／countdown＝倒计时竞价（无人参与则长期挂网） */
  auctionSubMode: AuctionSubMode;
  /** 倒计时竞价报名倒计时（小时，默认 24） */
  regDuration: number;
  /** 倒计时竞价资格审核时长（小时，默认 24） */
  auditDuration: number;
  /** 竞价时长（小时 / 分钟，发布页录入，缺省 1 小时 0 分钟） */
  quoteHours: number;
  quoteMinutes: number;
  /** 延时周期（分钟，默认 5） */
  delayCycle: number;
  /** 2026-12-21 C-100 一次报价自动延期配置（默认否；延期天数正整数、无上限） */
  autoDelay: boolean;
  delayTimeValue: number;
  /** 2026-12-21 C-101 演示：倒计时竞价报名人数（无人报名＝0；缺省演示池 6 家） */
  signupCount: number;
  /** 2026-12-21 C-101 已取消长期挂网（终止自动延期 / 报名倒计时） */
  longTermCancelled: boolean;
}

/** 门户展示四态文案（2026-11-10 口径）：已结束＝项目已发布结果公告；报名/报价截止按竞价方式区分；管理端走 rawStatusText */
const DISP_STATUS_TEXT: Record<PortalDispStatus, string> = {
  wait: '即将开始',
  process: '正在进行',
  closed: '', // 报名截止 / 报价截止，按竞价方式在 view() 内区分
  ended: '已结束',
};

/** @param i 标的下标（默认当前标的）；@param gIdx 发布批次下标（默认当前演示批次） */
function view(i?: number, gIdx?: number): TargetView {
  const d = db();
  const pi = gIdx == null ? d.currentBatchIdx : gIdx;
  const p = d.batches[pi] || d.batches[0];
  const idx = i == null ? p.currentIdx : i;
  const t = p.targets[idx] || p.targets[0];
  const m = t.mode;
  const isAuction = m === 'auction';
  const isLease = p.flowMode === 'lease';

  const start = isAuction ? fmt(t.auctionStart) : fmt(t.quoteStart);
  /* 2026-11-25：竞拍截止时间在发布页是「竞价开始＋竞价时长」的只读计算值、不落库——此处按同式派生；
     auctionEnd 已有值（演示数据 / 历史落库）时优先取原值 */
  const auctionEndCalc = t.auctionEnd || addMin(t.auctionStart, (Number(t.quoteHours ?? 1) || 0) * 60 + (Number(t.quoteMinutes ?? 0) || 0));
  const end = isAuction ? fmt(auctionEndCalc) : fmt(t.quoteEnd);
  const phase = rules.phaseOf(t);
  /* 倒计时竞价（长期挂网）无固定截止：不显示倒计时条（2026-11-26 演示口径） */
  const countdownMode = isAuction && t.auctionSubMode === 'countdown';
  const cd = countdownMode ? null : rules.cd(m, phase);

  let cdAt = '';
  if (cd) {
    if (cd.to === 'signupEndIso') cdAt = fmt(t.signupEnd);
    else if (cd.to === 'startIso') cdAt = start;
    else cdAt = end;
  }
  /* 结束文案写明结束环节（2026-11-11 用户口径）：在线竞价＝结束竞拍，一次性 / 综合评审＝结束报价；
     「报名截止、竞价未开始」阶段有「距竞价开始」倒计时，不落到本文案 */
  const endText = t.longTermCancelledAt
    ? isAuction
      ? '已取消长期挂网：报名倒计时已终止'
      : '已取消长期挂网：自动延期已终止'
    : countdownMode
    ? '长期挂网中'
    : !cd
    ? '已于 ' + end + (isAuction ? ' 结束竞拍' : ' 结束报价')
    : cdAt + ' ' +
      (/报名/.test(cd.suffix) ? '报名' : /竞价/.test(cd.suffix) ? '竞价' : '报价') +
      (/开始/.test(cd.suffix) ? '开始' : '截止');

  /* 展示四态推导（2026-11-10 用户口径）：
     即将开始＝公告已发布但报名 / 报价未开始；
     正在进行＝报名或报价已开始且未截止；
     已结束＝项目已发布结果公告；
     报名截止 / 报价截止＝时间窗已截止但结果公告未发布（按竞价方式区分文案）。
     时间窗缺失时回退存储状态。 */
  const nowMs = Date.now();
  const dispStart = rules.hasSignup(m) ? t.signupStart : t.quoteStart;
  const dispEnd = rules.hasSignup(m) ? t.signupEnd : t.quoteEnd;
  const dispStartMs = dispStart ? new Date(toISO(dispStart)).getTime() : NaN;
  const dispEndMs = dispEnd ? new Date(toISO(dispEnd)).getTime() : NaN;
  const resultPublished = t.noticeType === '结果公告';
  let dispStatus: PortalDispStatus;
  let dispStatusText: string;
  if (t.longTermCancelledAt && !resultPublished) {
    /* 2026-12-21 C-101：取消长期挂网后展示为已终止（不再重新开放报名 / 报价） */
    dispStatus = 'closed';
    dispStatusText = '取消长期挂网';
  } else if (!isNaN(dispStartMs) && nowMs < dispStartMs) {
    dispStatus = 'wait';
    dispStatusText = DISP_STATUS_TEXT.wait;
  } else if (!isNaN(dispEndMs) && nowMs >= dispEndMs) {
    dispStatus = resultPublished ? 'ended' : 'closed';
    dispStatusText = resultPublished ? DISP_STATUS_TEXT.ended : rules.hasSignup(m) ? '报名截止' : '报价截止';
  } else if (isNaN(dispEndMs)) {
    dispStatus = t.status;
    dispStatusText = DISP_STATUS_TEXT[t.status] || t.statusText;
  } else {
    dispStatus = 'process';
    dispStatusText = DISP_STATUS_TEXT.process;
  }

  /* 2026-12-25 用户裁决（REQ-137B）：已结束标的豆腐块展示实际交易结果——
     成交＝「成交方：{成交方}」，废标＝「废标」，流标＝「流标」（取 openResults 实际结果）；
     非已结束或无结果为空串 */
  let resultText = '';
  if (dispStatus === 'ended') {
    const r = openResults.get(pi, idx);
    if (r && r.status === '成交') resultText = '成交方：' + (r.buyer || '—');
    else if (r) resultText = r.status;
  }

  /* C-88 单价制派生：月租金＝单价×面积（按月计费即单价本身）；年租金＝月租金×12 */
  const monthRent = isLease
    ? (t.pricingMode === 'perAreaMonth' ? t.price : t.price * (Number(t.area) || 0))
    : 0;

  return {
    code: t.code,
    short: t.short,
    name: t.name,
    idx,
    gIdx: pi,
    flowMode: p.flowMode,
    flowText: rules.flowText[p.flowMode],
    terms: flowTerms(p.flowMode),
    noticeTypeText: noticeGroup(t.noticeType, p.flowMode),
    depositName: flowTerms(p.flowMode).deposit,
    depositRequired: t.depositRequired !== false,
    groupNo: p.groupNo || '',
    projectName: p.projectName || '',
    noticeName: noticeTitle(t.noticeName || t.name, p.flowMode),
    noticeType: t.noticeType || '租售公告',
    lessor: p.lessor,
    execOrg: p.execOrg,
    publishTime: p.publishTime,
    contact: p.contact || '',
    lessorContact: p.lessorContact || '',
    bidMode: m,
    bidText: rules.modeText(m, t.winRule),
    hasSignup: rules.hasSignup(m),
    showEval: rules.showEval(m),
    evalLocked: rules.evalLocked(m, t.winRule),
    evaluation: (rules.evalLocked(m, t.winRule) ? 'yes' : 'no') as 'yes' | 'no',
    evalText: rules.evalLocked(m, t.winRule)
      ? '启用评审'
      : rules.showEval(m)
        ? '未启用评审'
        : '不适用（无线上评审）',
    evalOn: rules.evalLocked(m, t.winRule),
    winRule: rules.winRule(m, t.winRule),
    winRuleVal: t.winRule === 'score' ? 'score' : 'price',
    timeText: rules.timeText(m),
    rangeText: rules.rangeText(m),
    signup: isAuction ? range(t.signupStart, t.signupEnd) : '',
    signupStartIso: isAuction ? toISO(t.signupStart) : '',
    signupEndIso: isAuction ? toISO(t.signupEnd) : '',
    /* 报名开始时间按发布页「报名开始时间」模式派生（发布公告后即可 / 半小时 / 自定义具体时间） */
    signupStartText:
      isAuction
        ? (t.signupStartMode || 'publish') === 'custom'
          ? fmt(t.signupStart)
          : (t.signupStartMode || 'publish') === 'halfHour'
            ? '公告发布后半小时'
            : '公告发布后即可报名'
        : '',
    start,
    end,
    startIso: isAuction ? toISO(t.auctionStart) : toISO(t.quoteStart),
    endIso: isAuction ? toISO(auctionEndCalc) : toISO(t.quoteEnd),
    /* 报价时间模式与发布页表单同口径兜底（2026-12-07 修复：未落库的标的按表单默认
       pub_notice 展示，否则公告预览「报价开始时间」显示为 '--'，须手动改时间才正确） */
    quoteTimeMode: isAuction ? undefined : t.quoteTimeMode || 'pub_notice',
    depositWay: t.depositWay || '电子保函（推荐）',
    buyerTypeText: t.buyerType === 'both' ? '企业用户或个人用户' : '仅企业用户',
    quals: t.quals || [],
    bidRequirements: t.bidRequirements || '',
    responseRequired: !!t.responseRequired,
    responseNote: t.responseNote || '',
    price: t.price,
    floorPrice: t.floorPrice,
    deposit: t.deposit,
    priceText: isLease
      ? (t.pricingMode === 'perAreaMonth' ? money0(t.price) + ' 元/月' : money0(t.price) + ' 元/平方米/月')
      : money0(t.price) + ' 元（总价）',
    /* C-88 单价制派生展示 */
    monthRent,
    monthRentText: isLease ? money0(monthRent) + ' 元/月' : '',
    yearRentText: isLease ? money0(monthRent * 12) + ' 元/年' : '',
    recordUnit: isLease ? ' / 月' : '',
    leaseMonths: t.leaseDuration || 12,
    pricingMode: isLease ? (t.pricingMode === 'perAreaMonth' ? 'perAreaMonth' : 'perSqmMonth') : 'total',
    floorPriceText:
      typeof t.floorPrice === 'number' && t.floorPrice
        ? isLease
          ? money0(t.floorPrice) + (t.pricingMode === 'perAreaMonth' ? ' 元/月' : ' 元/平方米/月')
          : money0(t.floorPrice) + ' 元'
        : '无',
    /* 底价两档（2026-11-25：公告正文改读发布页实际录入——「底价（月租金）」＝stockLimit（单位随计价方式），
       「底价（总价）」＝底价公式，与 publish-form.leaseTotal 同式；floorPrice 为评估价，不进公告正文） */
    limitRentText:
      isLease && Number(t.stockLimit)
        ? money0(Number(t.stockLimit)) + (t.pricingMode === 'perAreaMonth' ? ' 元/月' : ' 元/平方米/月')
        : '',
    limitTotalText:
      isLease && Number(t.stockLimit) && Number(t.leaseDuration)
        ? money0(
            t.pricingMode === 'perAreaMonth'
              ? Number(t.leaseDuration) * Number(t.stockLimit)
              : (Number(t.area) || 0) * Number(t.leaseDuration) * Number(t.stockLimit)
          )
        : '',
    depositText: money0(t.deposit),
    stockLimit: Number(t.stockLimit) || 0,
    step: t.priceIncrement,
    area: t.area,
    minBidders: t.minBidders,
    city: t.city,
    addr: [t.province, t.city, t.district, t.address].filter(Boolean).join(' '),
    category: t.category,
    /* 免租期含「前 / 后」两段（2026-11-25：原先只展示 freeRentStart） */
    freeRent:
      Number(t.freeRentStart) || Number(t.freeRentEnd)
        ? [
            Number(t.freeRentStart) ? '前 ' + t.freeRentStart + ' 个月' : '',
            Number(t.freeRentEnd) ? '后 ' + t.freeRentEnd + ' 个月' : '',
          ]
            .filter(Boolean)
            .join('、')
        : '无',
    priceModeText: isLease
      ? PRICE_MODE_TEXT[t.pricingMode] || PRICE_MODE_TEXT.perSqmMonth
      : PRICE_MODE_TEXT.total,
    /* Implements: [REQ-23A] 租赁计价方式描述（2026-11-10 用户口径：可读描述 + 金额） */
    priceModeDesc: isLease
      ? t.pricingMode === 'perAreaMonth'
        ? '按月计费（月租金 ' + money0(t.price) + '）'
        : '按每平米每月计费（租金单价 ' + money0(t.price) + '/㎡，月租金 ' + money0(monthRent) + '）'
      : '按总价计费',
    /* 2026-11-26 用户裁决：原承租人信息不公示，仅展示优先权启用与权利说明 */
    priority: t.priorityRight ? '已启用 · 同价时原承租人优先成交' : '无',
    signupAuditEndText: fmt(t.signupAuditEnd || ''),
    /* 转账账户：发布页输入框缺省展示默认账户（DEFAULT_DEPOSIT_ACCOUNT），未改动时落库为空——
       公告正文按发布页实际显示口径取默认账户（2026-11-25 与发布页口径对齐） */
    depositBank: t.depositBank || '中国工商银行重庆解放碑支行',
    depositAccountName: t.depositAccountName || '重庆市渝中区机关事务管理局',
    depositAccountNo: t.depositAccountNo || '3100 0213 0920 0045 678',
    escalationText:
      isLease && t.escalationMode && t.escalationMode !== 'none'
        ? '自第 ' + (t.escalationStart || '--') + ' ' + (t.escalationMode === 'month' ? '月' : '年') +
          '起，每 ' + (t.escalationCycle || '--') + ' ' + (t.escalationMode === 'month' ? '月' : '年') +
          '递增 ' + (t.escalationRate || '--') + '%'
        : '',
    status: dispStatus,
    statusText: dispStatusText,
    rawStatus: t.status,
    rawStatusText: t.statusText,
    phase,
    cd,
    endText,
    resultText,
    desc: t.desc,
    descHtml: String(t.desc || '')
      .split('。')
      .filter((s) => s.trim())
      .map((s) => '<p>' + s + '。</p>')
      .join(''),
    records: t.records || [],
    attaches: (t.attaches || []) as [string, string][],
    filled: t.filled,
    views: t.views || 0,
    pub: t.pub || '',
    /* 竞价子模式与报名倒计时（2026-11-26 公示口径，noticeBody / 标的详情长期挂网态共用） */
    auctionSubMode: t.auctionSubMode || 'standard',
    regDuration: Number(t.regDuration) || 24,
    auditDuration: Number(t.auditDuration) || 24,
    quoteHours: Number(t.quoteHours ?? 1) || 0,
    quoteMinutes: Number(t.quoteMinutes ?? 0) || 0,
    delayCycle: Number(t.delayCycle) || 5,
    priorityRight: !!t.priorityRight,
    autoDelay: !!t.autoDelay,
    delayTimeValue: Number(t.delayTimeValue) || 0,
    signupCount: t.signupCount == null ? 6 : t.signupCount,
    longTermCancelled: !!t.longTermCancelledAt,
  };
}

/* =========================================================
   当前批次 API：store.batch.*（当前演示批次）
   ========================================================= */

export const batch = {
  get(): Batch {
    const d = db();
    return d.batches[d.currentBatchIdx] || d.batches[0];
  },
  /** 整体替换（谨慎：会覆盖全部录入） */
  set(p: Batch): Batch {
    const d = db();
    d.batches[d.currentBatchIdx] = p;
    write(d);
    return p;
  },
  /** 批次级公共信息字段合并写入 */
  patch(patch: Partial<Batch>): Batch {
    const p = batch.get();
    Object.keys(patch).forEach((k) => {
      (p as any)[k] = (patch as any)[k];
    });
    write(db());
    return p;
  },
  targets(): Target[] {
    return batch.get().targets;
  },
  current(): TargetView {
    return view();
  },
  setCurrent(i: number): number {
    const p = batch.get();
    p.currentIdx = Math.max(0, Math.min(i, p.targets.length - 1));
    write(db());
    return p.currentIdx;
  },
  /** 标的级字段合并写入 */
  patchTarget(i: number, patch: Partial<Target>): Target | null {
    const t = batch.targets()[i];
    if (!t) return null;
    Object.keys(patch).forEach((k) => {
      (t as any)[k] = (patch as any)[k];
    });
    write(db());
    return t;
  },
  /** 重置全部演示数据（含全部默认批次） */
  reset(): Batch {
    cache = seed();
    write(cache);
    return batch.get();
  },
  view,
};

/* =========================================================
   批次集合：store.batches.*（跨批次聚合；门户「全部标的」等）
   ========================================================= */

/** 相关公告条目（2026-11-10 用户口径：同一项目的公告，替代 v2「其他项目公告」语义）
 *  kind：listing＝标的租售公告（正文 noticeBody）；change＝变更 / 补遗公告（正文为变更对照式）；
 *  projectListing＝项目级租售公告（2026-12-21 C-103：随批次发布自动生成、恒在，正文＝各标的一览表）；
 *  projectResult＝项目结果公告（发布后才显示）；
 *  2026-11-26 用户裁决：取消「标的结果公告」独立条目——标的结果信息以标的详情「结果信息」选项卡展示 */
export interface RelatedNotice {
  nIdx: number;
  kind: 'listing' | 'change' | 'projectListing' | 'projectResult';
  type: string;
  title: string;
  date: string;
  /** 2026-12-21 C-100：自动延期公告条目附带最近一轮延期信息（供公告详情渲染延期模板） */
  delay?: DelayRound;
}

/* =========================================================
   2026-12-21 C-100 自动延期公告轮次（数据表每轮留存，
   相关公告与门户仅展示最近一次）
   ========================================================= */
export const delayNotices = {
  list(pIdx: number, tIdx: number): DelayRound[] {
    const t = db().batches[pIdx]?.targets[tIdx];
    if (!t) return [];
    return db().delayNotices?.[t.code] || [];
  },
  latest(pIdx: number, tIdx: number): DelayRound | null {
    const arr = this.list(pIdx, tIdx);
    return arr.length ? arr[arr.length - 1] : null;
  },
  add(pIdx: number, tIdx: number, r: Omit<DelayRound, 'round' | 'no'>): DelayRound {
    const d = db();
    const t = d.batches[pIdx]?.targets[tIdx];
    if (!t) throw new Error('标的不存在');
    d.delayNotices = d.delayNotices || {};
    const arr = d.delayNotices[t.code] || [];
    const round = arr.length + 1;
    const row: DelayRound = { ...r, round, no: 'YQ-' + t.code + '-' + round };
    arr.push(row);
    d.delayNotices[t.code] = arr;
    write(d);
    return row;
  },
};

export const batches = {
  list(): Batch[] {
    return db().batches;
  },
  count(): number {
    return db().batches.length;
  },
  idx(): number {
    return db().currentBatchIdx;
  },
  select(i: number): number {
    const d = db();
    d.currentBatchIdx = Math.max(0, Math.min(i, d.batches.length - 1));
    write(d);
    return d.currentBatchIdx;
  },
  /** 跨批次聚合全部标的，每项＝该标的的视图对象 + gIdx（批次）/ tIdx（批次内下标） */
  allTargets(): (TargetView & { gIdx: number; tIdx: number })[] {
    const out: (TargetView & { gIdx: number; tIdx: number })[] = [];
    db().batches.forEach((p, gi) => {
      p.targets.forEach((_, ti) => {
        out.push(Object.assign(view(ti, gi), { gIdx: gi, tIdx: ti }));
      });
    });
    return out;
  },
  /** 标的级公告聚合（V4：每标的一条公告），按发布时间倒序。
   *  type 为对外三类归类 noticeGroup()，非存储原值 */
  notices(): { gIdx: number; tIdx: number; targetNo: string; type: string; title: string; date: string; unit: string; groupNo: string; flowText: string; views: number }[] {
    const out: { gIdx: number; tIdx: number; targetNo: string; type: string; title: string; date: string; unit: string; groupNo: string; flowText: string; views: number }[] = [];
    db().batches.forEach((p, gi) => {
      p.targets.forEach((t, ti) => {
        out.push({
          gIdx: gi,
          tIdx: ti,
          targetNo: t.code,
          type: noticeGroup(t.noticeType, p.flowMode),
          title: noticeTitle(t.noticeName || t.name, p.flowMode),
          date: String(t.pub || p.publishTime || '').slice(0, 10),
          unit: p.lessor || '',
          groupNo: p.groupNo || '',
          flowText: rules.flowText[p.flowMode],
          views: t.views || 0,
        });
      });
    });
    return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  },
  /** 相关公告＝该标的已发布的公告（挂牌 + 补遗 / 延期 / 变更 / 取消 + 项目级租售公告 + 项目结果公告），按发布时间倒序；
   *  挂牌公告来自标的字段；补遗页发布的公告原型不落库，变更公告用确定性演示数据；
   *  2026-12-21 C-103：标的详情相关公告增加「项目级租售公告」（随批次发布自动生成、恒在）与
   *  「项目级结果公告」（发布后才显示）两条项目级链接 */
  relatedNotices(gIdx: number, tIdx: number): RelatedNotice[] {
    const d = db();
    const p = d.batches[gIdx] || d.batches[0];
    const t = p && p.targets[tIdx];
    if (!p || !t) return [];
    /* 2026-11-26 用户裁决：不再有「标的结果公告」——主条目恒为该标的的租售公告 */
    const mainDate = String(t.pub || p.publishTime || '').slice(0, 10);
    const projectTitle = p.projectName || t.name;
    const ft = flowTerms(p.flowMode);
    /* 2026-12-21 C-103：项目级招租 / 处置公告随批次发布自动生成（恒在），正文＝各标的一览表 */
    const list: Omit<RelatedNotice, 'nIdx'>[] = [
      {
        kind: 'projectListing',
        type: '项目' + ft.noticeType,
        title: p.listingNoticeName || '「' + projectTitle + '」' + ft.noticeType,
        date: mainDate,
      },
      {
        kind: 'listing',
        type: ft.noticeType,
        title: noticeTitle(t.noticeName || t.name, p.flowMode),
        date: mainDate,
      },
    ];
    /* 演示：标的 0031 附一条变更公告（补遗·变更演示，D-4：公告挂标的） */
    if (t.code === 'XJZC-2026-0031') {
      list.push({
        kind: 'change',
        type: '变更公告',
        title: '[变更] ' + noticeTitle(t.noticeName || t.name, p.flowMode) + '变更公告',
        date: '2026-10-12',
      });
    }
    /* 2026-12-21 C-100/C-101：自动延期公告复用变更公告类型、标题前缀 [延期]；
       每轮数据均留存（delayNotices），相关公告与门户仅展示最近一次 */
    const latestDelay = delayNotices.latest(gIdx, tIdx);
    if (latestDelay) {
      list.push({
        kind: 'change',
        type: '变更公告',
        title: '[延期] ' + noticeTitle(t.noticeName || t.name, p.flowMode) + '延期公告（第 ' + latestDelay.round + ' 轮）',
        date: latestDelay.at.slice(0, 10),
        delay: latestDelay,
      });
    }
    /* 2026-11-24 用户裁决：项目已发布结果公告（组内任一标的为结果公告 / 全组自动定标已自动发布
       流标公告）→ 相关公告追加「项目结果公告」条目（2026-12-21 C-103：发布后才显示）；
       2026-12-24：项目级结果公告发布时落 projectResultPublished 标记，标题支持自定义 resultNoticeName */
    if (p.projectResultPublished || p.targets.some((x) => x.noticeType === '结果公告') || failNotices.has(gIdx)) {
      list.push({
        kind: 'projectResult',
        type: '项目结果公告',
        title: p.resultNoticeName || '「' + projectTitle + '」项目结果公告',
        date: mainDate,
      });
    }
    /* 排序：项目租售公告(projectListing)置顶 → 标的租售公告(listing) → 变更 → 项目结果公告 */
    return list
      .sort((a, b) => {
        const rank = (k: string) => (k === 'projectListing' ? 0 : k === 'listing' ? 1 : 2);
        const ra = rank(a.kind), rb = rank(b.kind);
        if (ra !== rb) return ra - rb;
        return a.date < b.date ? 1 : a.date > b.date ? -1 : 0;
      })
      .map((n, nIdx) => ({ ...n, nIdx }));
  },
};

/* =========================================================
   全局态：角色（演示用，按角色切换菜单）
   ========================================================= */

export function getRole(): string {
  return db().role || '受托方';
}
export function setRole(role: string) {
  const d = db();
  d.role = role;
  write(d);
}

export function cloneBatch(): Batch {
  return clone(batch.get());
}

/* =========================================================
   评审单组结论（C-79：每报价仅一组「通过 / 不通过」+ 不通过原因必填；
   综合评审模式另录综合得分与评审小组成员名单）
   V4：key＝标的编号（以标的为单位，REQ-V4-13）；get 不落库（懒演示值），
   save 才持久化，供评审室（进度汇总）与标的评审页（逐条结论）共享。
   ========================================================= */

export type ReviewClarify = 'none' | 'pending' | 'responded' | 'timeout';

/** 单轮澄清记录（发起 → 响应；每竞买人每标的最多 3 轮，按发起时间正序留痕） */
export interface ClarifyRound {
  /** 轮次序号，从 1 开始 */
  round: number;
  /** 澄清原因 */
  reason: string;
  start: string;
  end: string;
  status: 'pending' | 'responded' | 'timeout';
  /** 竞买人响应时间 */
  respondedAt?: string;
  /** 响应内容（只读留痕） */
  response?: string;
  /** 响应附件 [文件名, 大小] */
  files?: [string, string][];
}

export interface ReviewBid {
  id: string;
  buyer: string;
  kind: '机构' | '个人';
  contact: string;
  depositWay: '电子保函' | '转账待核对';
  amt: number;
  time: string;
  /** 通过 / 不通过；null＝待评审 */
  pass: boolean | null;
  reason?: string;
  score?: number | null;
  clarify: ReviewClarify;
  /** 已发起澄清次数（≥3 视为用完轮次，按钮置灰） */
  clarifyRounds: number;
  clarifyReason?: string;
  clarifyStart?: string;
  clarifyEnd?: string;
  /** 各轮澄清与响应的完整留痕（最新一轮与上方 clarify* 字段同值） */
  clarifyHistory?: ClarifyRound[];
}

export interface TargetReview {
  rows: ReviewBid[];
  /** 评审小组成员名单（综合评审模式必填） */
  members: string[];
}

/** 标的是否需要评审（启用评审环节的标的才进入评审室流程） */
export function needEval(t: Target): boolean {
  return rules.evalLocked(t.mode, t.winRule);
}

/** 项目编号自动生成（2026-11-24 用户裁决：发布页项目编号非必填，留空自动生成＝现有最大序号 +1，格式沿用 FZ-YYYY-xxx） */
export function nextGroupNo(): string {
  const year = String(new Date().getFullYear());
  let max = 0;
  for (const b of db().batches) {
    const m = /^FZ-(\d{4})-(\d+)$/.exec(b.groupNo || '');
    if (m && m[1] === year && parseInt(m[2], 10) > max) max = parseInt(m[2], 10);
  }
  return 'FZ-' + year + '-' + String(max + 1).padStart(3, '0');
}

/** 按批次下标 + 批次内下标取标的（V4：侧表 key 以标的编号为锚，此为解析入口） */
function targetAt(pIdx: number, tIdx: number): Target | null {
  const p = db().batches[pIdx];
  return (p && p.targets[tIdx]) || null;
}

const PRESET_MEMBERS = ['张*敏（组长）', '李*强', '王*梅'];

/** 演示竞买方池：竞买方 / 联系方式 / 保证金缴纳方式 / 报价逐字取自 v2 review-target.html
 *  形态（2026-11-12 用户裁决）：none＝未评审（全部待评审）；partial＝「1 通过 / 1 不通过 / 2 待评审」
 *  评审室演示态；done＝评审全部完成（批次 reviewAllDone：结果已确认的待发布结果批次，
 *  在 partial 基础上补齐 R3 / R4 结论，消除「结果已确认仍有未评审报价」的数据矛盾） */
function demoReviewRows(kind: 'none' | 'partial' | 'done'): ReviewBid[] {
  const base: ReviewBid[] = [
    { id: 'R1', buyer: '重庆启元科技发展有限公司', kind: '机构', contact: '张*（138****2233）', depositWay: '电子保函', amt: 1286000, time: '2026-10-19 15:22:41', pass: null, score: null, clarify: 'none', clarifyRounds: 0 },
    { id: 'R2', buyer: '重庆瑞达物业管理有限公司', kind: '机构', contact: '李*（139****7781）', depositWay: '电子保函', amt: 1255000, time: '2026-10-19 16:03:12', pass: null, score: null, clarify: 'none', clarifyRounds: 0 },
    { id: 'R3', buyer: '重庆万景置业代理有限公司', kind: '机构', contact: '王*（135****0092）', depositWay: '转账待核对', amt: 1240000, time: '2026-10-20 09:41:05', pass: null, score: null, clarify: 'none', clarifyRounds: 0 },
    { id: 'R4', buyer: '李*华', kind: '个人', contact: '李*华（137****4510）', depositWay: '电子保函', amt: 1198000, time: '2026-10-20 10:12:33', pass: null, score: null, clarify: 'none', clarifyRounds: 0 },
  ];
  if (kind === 'none') return base;
  /* 首个需评审标的：预置 v2 演示结论（1 通过 / 1 不通过 / 2 待评审，含多轮澄清响应留痕） */
  base[0] = {
    ...base[0], pass: true, score: 92.5, clarify: 'responded', clarifyRounds: 2,
    clarifyReason: '租赁业绩证明第 3 页两处租赁合同的起止日期存在交叉，请书面确认',
    clarifyStart: '2026-10-19 17:40:02', clarifyEnd: '2026-10-20 17:40:02',
    clarifyHistory: [
      {
        round: 1,
        reason: '资质附件中租赁业绩证明材料需确认签署日期',
        start: '2026-10-17 15:10:26', end: '2026-10-18 15:10:26',
        status: 'responded', respondedAt: '2026-10-18 09:20:14',
        response: '我司提交的《租赁业绩证明》签署日期为 2026-08-16，材料原件可随时核验。',
        files: [['补充说明-盖章件.pdf', '412 KB']],
      },
      {
        round: 2,
        reason: '租赁业绩证明第 3 页两处租赁合同的起止日期存在交叉，请书面确认',
        start: '2026-10-19 17:40:02', end: '2026-10-20 17:40:02',
        status: 'responded', respondedAt: '2026-10-20 10:32:45',
        response:
          '我司提交的《租赁业绩证明》签署日期为 2026-08-16，其中第 3 页载明的两处租赁合同起始日期分别为 2023-09-01 与 2024-09-01。' +
          '上述材料未涉及报价金额与响应文件核心承诺的任何修改，特此说明。',
        files: [['补充说明-盖章件.pdf', '412 KB'], ['租赁合同首页扫描件.pdf', '1.1 MB']],
      },
    ],
  };
  base[1] = {
    ...base[1], pass: false,
    reason: '响应文件中未载明拟经营业态与投入计划',
    clarify: 'pending', clarifyRounds: 3,
    clarifyReason: '响应文件中未载明拟经营业态与投入计划',
    clarifyStart: '2026-10-20 09:12:33', clarifyEnd: '2026-10-21 09:12:33',
    clarifyHistory: [
      {
        round: 1,
        reason: '报价表未按要求签字盖章，请补正后重新提交',
        start: '2026-10-16 10:02:11', end: '2026-10-17 10:02:11',
        status: 'responded', respondedAt: '2026-10-16 16:41:08',
        response: '已补正报价表签字盖章件，报价金额与响应文件其他内容未作调整。',
        files: [['报价表-盖章件.pdf', '860 KB']],
      },
      {
        round: 2,
        reason: '资质附件营业执照经营范围与拟经营业态不一致，请说明',
        start: '2026-10-18 09:30:05', end: '2026-10-19 09:30:05',
        status: 'responded', respondedAt: '2026-10-19 08:12:40',
        response: '营业执照经营范围已覆盖拟经营业态，附市场监督管理部门经营范围规范表述截图一份。',
        files: [['经营范围规范表述截图.pdf', '520 KB']],
      },
      {
        round: 3,
        reason: '响应文件中未载明拟经营业态与投入计划',
        start: '2026-10-20 09:12:33', end: '2026-10-21 09:12:33',
        status: 'pending',
      },
    ],
  };
  base[2] = {
    ...base[2], clarify: 'timeout', clarifyRounds: 3,
    clarifyReason: '报价表签章缺失校验',
    clarifyStart: '2026-10-18 11:05:19', clarifyEnd: '2026-10-19 11:05:19',
    clarifyHistory: [
      {
        round: 1,
        reason: '竞租保证金/竞买保证金缴纳凭证未上传，请补传',
        start: '2026-10-16 14:20:38', end: '2026-10-17 14:20:38',
        status: 'responded', respondedAt: '2026-10-17 09:05:52',
        response: '已补传转账凭证扫描件，到账时间以银行回单为准。',
        files: [['保证金转账凭证.pdf', '340 KB']],
      },
      {
        round: 2,
        reason: '报价表第 2 页签章缺失，请补正',
        start: '2026-10-17 16:44:10', end: '2026-10-18 16:44:10',
        status: 'timeout',
      },
      {
        round: 3,
        reason: '报价表签章缺失校验',
        start: '2026-10-18 11:05:19', end: '2026-10-19 11:05:19',
        status: 'timeout',
      },
    ],
  };
  if (kind === 'partial') return base;
  /* done：补齐 R3 / R4 评审结论（综合得分），全量评审完成 */
  base[2] = { ...base[2], pass: true, score: 85.5 };
  base[3] = { ...base[3], pass: true, score: 78.0 };
  return base;
}

export const reviews = {
  /** V4：侧表 key＝标的编号（全局唯一） */
  key(pIdx: number, tIdx: number): string {
    const t = targetAt(pIdx, tIdx);
    return t ? t.code : pIdx + ':' + tIdx;
  },
  /** 该批次首个需评审标的的演示形态（见 demoReviewRows）：none＝未预置 / partial＝评审室
   *  「1 完成 1 未完成」演示态 / done＝评审全部完成（批次 reviewAllDone，2026-11-12 用户裁决） */
  demoKind(pIdx: number, tIdx: number): 'none' | 'partial' | 'done' {
    const p = db().batches[pIdx];
    if (!p) return 'none';
    if (p.targets.findIndex((t) => needEval(t)) !== tIdx) return 'none';
    /* 一次报价启用评审但不评分（2026-11-23 演示口径）：无预置结论，评审结论全部待录入 */
    const t = p.targets[tIdx];
    if (t && !rules.evalLocked(t.mode, t.winRule)) return 'none';
    return p.reviewAllDone ? 'done' : 'partial';
  },
  /** 读取评审结论：已保存取存储值，否则返回懒演示值（不落库） */
  get(pIdx: number, tIdx: number): TargetReview {
    const d = db();
    const k = reviews.key(pIdx, tIdx);
    if (d.reviews && d.reviews[k]) return d.reviews[k];
    const kind = reviews.demoKind(pIdx, tIdx);
    const p = d.batches[pIdx];
    const t = p ? p.targets[tIdx] : null;
    return {
      rows: demoReviewRows(kind),
      members: kind !== 'none' && t && rules.evalLocked(t.mode, t.winRule) ? PRESET_MEMBERS.slice() : [],
    };
  },
  /** 保存评审结论（整体替换，页面在本地改完再整体写回） */
  save(pIdx: number, tIdx: number, r: TargetReview): TargetReview {
    const d = db();
    if (!d.reviews) d.reviews = {};
    d.reviews[reviews.key(pIdx, tIdx)] = r;
    write(d);
    return r;
  },
};

/* =========================================================
   开标报价与开标结果（C-78 两步定标：开标室工作台 + 标的级开标结果确认页共享）
   key＝项目下标:标的下标；get 不落库（懒演示值），save 才持久化。
   流标口径按竞价方式确定：在线竞价取「报名竞买方数量」，
   一次报价 / 综合评审无报名环节取「报价 / 入围竞买方数量」（REQ-25 ④、REQ-67A）。
   ========================================================= */

export interface OpenQuote {
  id: string;
  buyer: string;
  kind: '机构' | '个人';
  contact: string;
  phone: string;
  amt: number;
  time: string;
  /** 评审结论：启用评审标的取 reviews（false＝评审未通过）；未启用评审恒 true */
  pass: boolean | null;
}

export interface OpenResult {
  status: '成交' | '废标' | '流标';
  /** 成交方（仅成交） */
  buyer?: string;
  /** 成交金额（仅成交） */
  amt?: number;
  /** 确认时间 */
  at?: string;
  /** 逐竞买方成交 / 未成交理由（key＝报价 id；2026-11-12 用户裁决随结果落库，成交结果会签单打印真实数据） */
  reasons?: Record<string, string>;
  /** 废标 / 流标说明（仅废标 / 流标；废标＝未履约/其他说明，流标＝流标口径说明） */
  resultDesc?: string;
  /** 委托项目流转（REQ-75）：受托方已「提交给委托方确认」（提交后受托方不可修改，委托方确认后发布 / 不发布） */
  submittedToClient?: boolean;
  /** 系统自动定标标记（2026-11-24 用户裁决：非长期挂网且参与人数不足的标的，系统自动完成定标） */
  autoDone?: boolean;
  /** 2026-12-21 C-101：受托方「取消长期挂网」出具的结果（废标 / 流标；结果公告正文含取消长期挂网说明） */
  cancelLongTerm?: boolean;
}

/** 演示竞买方池：竞买方 / 联系人 / 电话逐字取自 v2 open-result.html 报价表 */
const OPEN_BUYER_POOL = [
  { buyer: '重庆宏远实业有限公司', kind: '机构' as const, contact: '周*', phone: '138****1029' },
  { buyer: '重庆万景置业代理有限公司', kind: '机构' as const, contact: '陈*', phone: '139****3321' },
  { buyer: '重庆启元科技发展有限公司', kind: '机构' as const, contact: '张*', phone: '138****2233' },
  { buyer: '李*华', kind: '个人' as const, contact: '李*华', phone: '137****4510' },
];

/** 标的开标报价集合（推荐排名＝金额降序；启用评审标的逐字取 reviews 单组结论） */
export function openQuotes(pIdx: number, tIdx: number): OpenQuote[] {
  const d = db();
  const p = d.batches[pIdx];
  const t = p ? p.targets[tIdx] : null;
  if (!p || !t) return [];
  if (needEval(t)) {
    return reviews
      .get(pIdx, tIdx)
      .rows.map((b) => {
        /* ReviewBid.contact＝「姓名（手机号）」，开标结果表拆为联系人 / 联系电话两列 */
        const m = /^(.*)（(\d{3}\*{4}\d{4})）$/.exec(b.contact);
        return {
          id: b.id,
          buyer: b.buyer,
          kind: b.kind,
          contact: m ? m[1] : b.contact,
          phone: m ? m[2] : '--',
          amt: b.amt,
          time: b.time,
          pass: b.pass,
        };
      })
      .sort((a, b) => b.amt - a.amt);
  }
  /* 未启用评审 / 无线上评审：报价取总线竞价记录，竞买方演示值按标的轮转 */
  return (t.records || [])
    .map((r, i) => {
      const b = OPEN_BUYER_POOL[(tIdx + i) % OPEN_BUYER_POOL.length];
      return {
        id: r.no,
        buyer: b.buyer,
        kind: b.kind,
        contact: b.contact,
        phone: b.phone,
        amt: r.amt,
        time: r.time,
        pass: true,
      };
    })
    .sort((a, b) => b.amt - a.amt)
    .map((q, i) =>
      /* 第 1 名取原承租人（同价优先成交，对齐 v2 open-result 首行演示态：优先权标记 + 人工确认） */
      i === 0 && t.priorityRight && t.priorityTenant
        ? { ...OPEN_BUYER_POOL[0], buyer: t.priorityTenant, kind: '机构' as const, id: q.id, amt: q.amt, time: q.time, pass: true }
        : q,
    );
}

function nowStamp(): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const d = new Date();
  return (
    d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
  );
}

export const openResults = {
  /** V4：侧表 key＝标的编号（全局唯一） */
  key(pIdx: number, tIdx: number): string {
    const t = targetAt(pIdx, tIdx);
    return t ? t.code : pIdx + ':' + tIdx;
  },
  /** 读取开标结果：已确认取存储值，否则返回懒演示值（不落库） */
  get(pIdx: number, tIdx: number): OpenResult | null {
    const d = db();
    const k = openResults.key(pIdx, tIdx);
    if (d.openResults && d.openResults[k]) return d.openResults[k];
    /* 懒演示值：该批次首个有报价的标的预置「成交」（系统推荐＝最高报价竞买方），
       其余标的未确认——对齐 v2 open-room「1 已确认 2 未确认」演示态 */
    const p = d.batches[pIdx];
    if (!p) return null;
    const first = p.targets.findIndex((_, i) => openQuotes(pIdx, i).length > 0);
    if (first !== tIdx) return null;
    const quotes = openQuotes(pIdx, tIdx);
    if (!quotes.length) return null;
    return { status: '成交', buyer: quotes[0].buyer, amt: quotes[0].amt, at: nowStamp() };
  },
  /** 是否已持久化开标结果（不含懒演示值，2026-11-12 用户裁决）：
      评审页对已落库结果的标的锁定评审结论——「变更成交结果」流程中评审结果不可变更 */
  saved(pIdx: number, tIdx: number): boolean {
    const d = db();
    return !!(d.openResults && d.openResults[openResults.key(pIdx, tIdx)]);
  },
  /** 保存开标结果（开标结果确认页提交时整体写回） */
  save(pIdx: number, tIdx: number, r: OpenResult): OpenResult {
    const d = db();
    if (!d.openResults) d.openResults = {};
    d.openResults[openResults.key(pIdx, tIdx)] = r;
    write(d);
    return r;
  },
};

/* ---------- 自动定标（2026-11-24 用户裁决）：
   ①非长期挂网（倒计时竞价无人报价长期挂网）且参与人数不足（报价 / 竞买方数量 < 流标口径最少家数）的标的，
   系统自动完成定标＝流标结果落库（autoDone 标记，无需人工确认）；
   ②同一项目所有标的均因参与人数不足自动完成定标时，自动发布流标公告（failNotices 记录，
   项目列表 / 标的行公告栏据此叠加流标公告、项目状态置「已发布结果公告」） ---------- */

/** 自动发布流标公告侧表，key＝批次下标 */
export const failNotices = {
  has(pIdx: number): boolean {
    return !!db().failNotices?.[String(pIdx)];
  },
  at(pIdx: number): string {
    return db().failNotices?.[String(pIdx)] || '';
  },
  save(pIdx: number): void {
    const d = db();
    if (!d.failNotices) d.failNotices = {};
    d.failNotices[String(pIdx)] = nowStamp();
    write(d);
  },
};

/**
 * 自动定标（幂等）：对指定批次内「非长期挂网且参与人数不足」且未落库结果的标的自动完成定标；
 * 全部标的均自动定标（autoDone 流标）时自动发布流标公告。
 * 触发时机＝进入开标 / 竞价结果确认页或项目列表（原型以页面挂载承接系统自动动作）。
 */
export function autoFinalize(pIdx: number): { done: number; publishedFail: boolean } {
  const d = db();
  const p = d.batches[pIdx];
  if (!p) return { done: 0, publishedFail: false };
  let done = 0;
  p.targets.forEach((t, i) => {
    const k = openResults.key(pIdx, i);
    if (d.openResults?.[k]) return; // 已落库（人工确认或此前自动定标），幂等跳过
    const v = view(i, pIdx);
    const count = openQuotes(pIdx, i).length;
    const min = v.bidMode === 'auction' ? 1 : t.minBidders;
    const longTerm = v.bidMode === 'auction' && t.auctionSubMode === 'countdown';
    /* 2026-12-21 C-100：一次报价启用自动延期且未取消长期挂网的标的，人数不足时走自动延期，不参与自动废标 */
    if (v.bidMode === 'one-time' && t.autoDelay && !t.longTermCancelledAt) return;
    if (!longTerm && count < min) {
      openResults.save(pIdx, i, {
        status: '流标',
        at: nowStamp(),
        resultDesc: rules.failReason(v.bidMode),
        autoDone: true,
      });
      done++;
    }
  });
  /* 全组自动定标 → 自动发布流标公告（重新读库判定：openResults.save 写回后 d 可能不是最新引用） */
  const fresh = db();
  let publishedFail = false;
  if (
    p.targets.length > 0 &&
    p.targets.every((_, i) => {
      const r = fresh.openResults?.[openResults.key(pIdx, i)];
      return !!r && r.status === '流标' && !!r.autoDone;
    }) &&
    !failNotices.has(pIdx)
  ) {
    failNotices.save(pIdx);
    publishedFail = true;
  }
  return { done, publishedFail };
}

/* =========================================================
   2026-12-21 C-100 一次报价 · 自动延期（REQ-26B~26E / SCN-10 / AC-68~72）
   ——标的级配置 autoDelay + delayTimeValue（天，正整数、无上限）；
   ——报价截止时参与人数不足且启用自动延期（未取消长期挂网）→ 自动发布 [延期] 公告、
     报价截止顺延 N 天、重新开放报价、保留原报价数据、不执行自动废标；
   ——同一截止时点幂等；每轮延期公告数据留存，展示层仅展示最近一次。
   ========================================================= */

/** 自动延期检查（幂等）：挂载项目列表 / 打开确认页时触发；返回本次新增延期轮数 */
export function autoDelayCheck(pIdx: number): { delayed: number; rounds: string[] } {
  const d = db();
  const p = d.batches[pIdx];
  if (!p) return { delayed: 0, rounds: [] };
  let delayed = 0;
  const rounds: string[] = [];
  p.targets.forEach((t, i) => {
    if (t.mode !== 'one-time' || !t.autoDelay || t.longTermCancelledAt) return;
    if (openResults.saved(pIdx, i)) return;
    const endMs = t.quoteEnd ? new Date(String(t.quoteEnd).replace(' ', 'T')).getTime() : NaN;
    if (isNaN(endMs) || Date.now() < endMs) return;
    const count = openQuotes(pIdx, i).length;
    if (count >= (t.minBidders || 3)) return; // 人数满足 → 照常截止
    const days = Number(t.delayTimeValue);
    if (!(Number.isInteger(days) && days > 0)) return; // 非法配置不触发（保存时已拦截）
    const arr = d.delayNotices?.[t.code] || [];
    const last = arr.length ? arr[arr.length - 1] : null;
    if (last && last.from === t.quoteEnd) return; // 同一截止时点幂等
    const to = fmtDT(new Date(endMs + days * 86400000));
    const at = nowStamp();
    const round = arr.length + 1;
    const row: DelayRound = {
      round,
      no: 'YQ-' + t.code + '-' + round,
      at,
      days,
      from: t.quoteEnd,
      to,
    };
    arr.push(row);
    d.delayNotices = { ...(d.delayNotices || {}), [t.code]: arr };
    t.quoteEnd = to; // 顺延报价截止时间，重新开放报价（原报价数据保留）
    delayed++;
    rounds.push(row.no);
  });
  if (delayed) write(d);
  return { delayed, rounds };
}

/** C-101 取消长期挂网门控：仅两类情形可执行，其余不展示入口 */
export function canCancelLongTerm(pIdx: number, tIdx: number): { ok: boolean; reason: string } {
  const t = db().batches[pIdx]?.targets[tIdx];
  if (!t) return { ok: false, reason: '标的不存在' };
  if (t.longTermCancelledAt) return { ok: false, reason: '已取消长期挂网' };
  if (t.noticeType === '结果公告' || openResults.saved(pIdx, tIdx)) {
    return { ok: false, reason: '该标的已出具结果' };
  }
  if (t.mode === 'one-time') {
    if (!t.autoDelay) return { ok: false, reason: '仅启用自动延期的一次报价标的可取消长期挂网' };
    if (openQuotes(pIdx, tIdx).length > 0) return { ok: false, reason: '当前已有有效报价，不可取消长期挂网' };
    return { ok: true, reason: '' };
  }
  if (t.mode === 'auction') {
    if (t.auctionSubMode !== 'countdown') return { ok: false, reason: '仅在线竞价模式 B（倒计时）可取消长期挂网' };
    if (rules.phaseOf(t) !== 'signup') return { ok: false, reason: '仅报名进行中可取消长期挂网' };
    const signups = t.signupCount == null ? 6 : t.signupCount;
    if (signups > 0) return { ok: false, reason: '当前已有竞买方报名，不可取消长期挂网' };
    return { ok: true, reason: '' };
  }
  return { ok: false, reason: '' };
}

/** C-101 取消长期挂网：终止自动延期 / 报名倒计时（入口不再开放），按废标（报价类）/ 流标（竞价类）落结果 */
export function cancelLongTerm(pIdx: number, tIdx: number): OpenResult | null {
  if (!canCancelLongTerm(pIdx, tIdx).ok) return null;
  const d = db();
  const t = d.batches[pIdx].targets[tIdx];
  const at = nowStamp();
  t.longTermCancelledAt = at;
  write(d);
  const auction = t.mode === 'auction';
  return openResults.save(pIdx, tIdx, {
    status: auction ? '流标' : '废标',
    at,
    cancelLongTerm: true,
    resultDesc: '取消长期挂网：' + (auction ? '报名倒计时终止，按流标处理。' : '自动延期终止，按废标处理。'),
  });
}

/* =========================================================
   分组级状态覆盖（Implements: [D-23②] 我的租售项目选项卡「取消」：
   整组置「作废」——PROJECT_ROWS 为静态演示行，取消后的状态经此侧表覆盖展示）
   key＝批次下标（演示布局中分组与批次一一对应）
   ========================================================= */
export interface GroupStateOverride {
  status: string;
  statusCls: 'process' | 'wait' | 'success' | 'cancel';
  /** 取消原因（2026-11-24 用户裁决：项目级取消对齐标的级口径——录入取消原因、发布项目级与标的级取消公告） */
  cancelReason?: string;
}

export const groupStates = {
  /** 读取覆盖状态：未取消过返回 null（展示 PROJECT_ROWS 原状态） */
  get(pIdx: number): GroupStateOverride | null {
    const d = db();
    return (d.groupStates && d.groupStates[String(pIdx)]) || null;
  },
  /** 保存覆盖状态（取消项目时写回） */
  save(pIdx: number, s: GroupStateOverride): void {
    const d = db();
    if (!d.groupStates) d.groupStates = {};
    d.groupStates[String(pIdx)] = s;
    write(d);
  },
};

/* =========================================================
   评审材料（Implements: [D-24①] 结果公告发布页「评审材料」区块：
   针对项目录入评审小组成员名单 + 评审报告〔自行上传或系统生成〕，
   名单+评审报告未完成不能发布结果公告）key＝批次下标
   ========================================================= */
export interface ReviewMaterial {
  /** 评审小组成员名单（从标的评审页迁移至此录入，D-25） */
  members: string[];
  /** 评审报告：source＝upload 自行上传 / generated 系统生成 */
  report?: { source: 'upload' | 'generated'; name: string };
}

export const reviewMaterials = {
  /** 读取评审材料（未录入返回空名单） */
  get(pIdx: number): ReviewMaterial {
    const d = db();
    return (d.reviewMaterials && d.reviewMaterials[String(pIdx)]) || { members: [] };
  },
  /** 保存评审材料（名单 / 评审报告变更时整体写回） */
  save(pIdx: number, m: ReviewMaterial): void {
    const d = db();
    if (!d.reviewMaterials) d.reviewMaterials = {};
    d.reviewMaterials[String(pIdx)] = m;
    write(d);
  },
  /** 是否满足发布条件：名单非空且评审报告已提供（自行上传或系统生成） */
  ready(m: ReviewMaterial): boolean {
    return m.members.length > 0 && !!m.report;
  },
};

/* =========================================================
   结果公告正文（V4 改造：以标的为单位，REQ-V4-13/14）：
   每标的一份结果公告，正文直接含标的级信息（标的编号 / 名称 / 保证金金额等）。
   管理端发布页结构化预览与门户公告详情共用本函数。
   老系统事实源（用户截图，处置/招租公告详情页）：导语 → 竞卖方案
   → 报名/竞价时间（或报价时间）→ 保证金 → 响应文件要求
   → 其他要求及说明（成交原则说明 / 报价说明）→ 联系方式（受托方 + 出租方/处置方）
   → 责任声明。
   措辞租售域适配（竞卖方案→竞买方案、「采购」语境清除）；
   成交金额口径维持 C-88（租赁＝月租金，处置＝总价）。
   老系统两个发布开关（成交候选人排名表 / 报价竞买方数量公示）由发布页承载
  （REQ-V4-18，2026-11-12 用户裁决：排名表只公示排名 / 竞买方名称，取消价格列）。
   在线竞价固定带延时提示语（与挂牌公告正文同口径）。
   ========================================================= */

/** 标的底价合计（老系统卡片头红字 totalPrice）：按 C-88 计价方式派生 */
export function floorTotal(v: TargetView): number {
  /* 底价（2026-11-25 用户裁决）：租赁＝发布页录入「底价（月租金）」stockLimit 按底价公式合计
     （与 publish-form.leaseTotal 同式）；处置＝起始限价 price。原实现误用报价单价 price */
  const limit = v.pricingMode === 'total' ? Number(v.price) || 0 : Number(v.stockLimit) || 0;
  if (v.pricingMode === 'total') return limit;
  if (v.pricingMode === 'perAreaMonth') return limit * (v.leaseMonths || 0);
  return limit * (Number(v.area) || 0) * (v.leaseMonths || 0);
}

/** 标的结果卡片状态（与开标结果确认 / 门户结果卡片共用派生口径） */
export type ResultCardState =
  | { kind: 'win'; result: OpenResult; quotes: OpenQuote[] }
  | { kind: 'reject'; result: OpenResult }
  | { kind: 'fail'; result: OpenResult }
  | { kind: 'unset'; quotes: OpenQuote[] }
  | { kind: 'auto'; count: number; min: number };

/** 逐标的结果卡片状态集合（发布页预览与门户结果公告共用；count 限制标的数，默认全部） */
export function resultCardStates(
  pIdx: number,
  count?: number,
): Array<{ v: TargetView; st: ResultCardState; min: number; tCount: number }> {
  const d = db();
  const p = d.batches[pIdx] || d.batches[0];
  if (!p) return [];
  const n = count == null ? p.targets.length : Math.min(count, p.targets.length);
  return p.targets.slice(0, n).map((t, i) => {
    const v = view(i, pIdx);
    /* 流标口径最小家数与开标结果确认页一致：在线竞价＝系统常量 1 */
    const min = v.bidMode === 'auction' ? 1 : t.minBidders;
    const tCount = (t.records || []).length;
    const quotes = openQuotes(pIdx, v.idx);
    const result = openResults.get(pIdx, v.idx);
    let st: ResultCardState;
    if (result?.status === '成交') st = { kind: 'win', result, quotes };
    else if (result?.status === '废标') st = { kind: 'reject', result };
    else if (result?.status === '流标') st = { kind: 'fail', result };
    /* 未确认：总线无报价记录 → 自动废标演示态（对齐 v2 result-notice 标的 2；
       启用评审标的的 openQuotes 会回退 reviews 演示行，故以报价记录为准；
       2026-11-24：倒计时竞价（长期挂网）无人报价不自动定标，显示为待确认；
       2026-12-21 C-100：一次报价启用自动延期且未取消长期挂网的标的，不自动废标，显示为待确认） */
    else if (
      tCount === 0 &&
      !(v.bidMode === 'auction' && t.auctionSubMode === 'countdown') &&
      !(v.bidMode === 'one-time' && t.autoDelay && !t.longTermCancelledAt)
    )
      st = { kind: 'auto', count: 0, min };
    else st = { kind: 'unset', quotes };
    return { v, st, min, tCount };
  });
}

/* ---------- 结果公告暂存（2026-11-26 用户裁决）：发布页「暂存」保存当前粒度 / 模式 / 公告设置，
   再次进入本页自动恢复上次暂存内容；发布成功后清除。key＝批次下标 ---------- */
export interface ResultDraft {
  scope: 'project' | 'target';
  /** 暂存时定位的标的编号（scope=target） */
  no: string;
  mode: 'structured' | 'rich';
  showRank: boolean;
  showCnt: boolean;
  hideCnt: boolean;
  /** 富文本模式下编辑器当前 HTML（structured 模式＝空串，重进按结构化数据重新生成） */
  richHtml: string;
  /** 项目级结果公告自定义名称（2026-12-24，留空默认派生） */
  noticeTitle?: string;
  at: string;
}

export const resultDrafts = {
  get(pIdx: number): ResultDraft | null {
    return db().resultDrafts?.[String(pIdx)] || null;
  },
  save(pIdx: number, d: ResultDraft): void {
    const dbv = db();
    if (!dbv.resultDrafts) dbv.resultDrafts = {};
    dbv.resultDrafts[String(pIdx)] = d;
    write(dbv);
  },
  clear(pIdx: number): void {
    const dbv = db();
    if (dbv.resultDrafts && dbv.resultDrafts[String(pIdx)]) {
      delete dbv.resultDrafts[String(pIdx)];
      write(dbv);
    }
  },
};

/* ---------- 结果公示开关侧表（2026-11-26 用户裁决）：发布结果公告时落库（key＝标的编号），
   门户 / 预览页标的详情「结果信息」选项卡按其渲染；未发布＝无记录＝不显示选项卡 ---------- */
export interface ResultNoticeOpt {
  /** 是否公示成交候选人排名（仅启用评审的标的生效） */
  showRank?: boolean;
  /** 是否公示报价竞买方数量 */
  showCnt?: boolean;
  /** 不显示参与人数（C-51，仅参与人数不足自动废标的标的） */
  hideCnt?: boolean;
  /** 发布时间 */
  at: string;
}

export const resultNoticeOpts = {
  /** 侧表 key＝标的编号（全局唯一，与 openResults 同式） */
  key(pIdx: number, tIdx: number): string {
    const t = targetAt(pIdx, tIdx);
    return t ? t.code : pIdx + ':' + tIdx;
  },
  /** 读取公示开关：仅已落库值（发布前返回 null＝「结果信息」选项卡不出现） */
  get(pIdx: number, tIdx: number): ResultNoticeOpt | null {
    const d = db();
    return d.resultNoticeOpts?.[resultNoticeOpts.key(pIdx, tIdx)] || null;
  },
  save(pIdx: number, tIdx: number, opt: ResultNoticeOpt): ResultNoticeOpt {
    const d = db();
    if (!d.resultNoticeOpts) d.resultNoticeOpts = {};
    d.resultNoticeOpts[resultNoticeOpts.key(pIdx, tIdx)] = opt;
    write(d);
    return opt;
  },
};

/** 项目结果公告正文（2026-11-24 用户裁决：相关公告区分标的结果公告 / 项目结果公告，
 *  项目结果公告正文＝项目名称 / 编号 / 发布日期 + 各标的结果一览表；
 *  2026-11-26 用户裁决：导语改「按照本采购项目成交原则」、删尾部免责说明，
 *  项目受托方 / 联系人 / 联系方式显示在标的结果一览表下方（一行一条），
 *  发布页自定义富文本（项目级）与门户公告详情同源引用本函数） */
export function resultProjectBodyHtml(gIdx: number): string {
  const p = db().batches[gIdx] || db().batches[0];
  if (!p) return '<p>暂无公告正文内容。</p>';
  /* 受托方联系串「姓名　电话」（全角空格分隔，与 resultBodyHtml 联系方式区同口径） */
  const ct = String(p.contact || '').trim().split(/\s+/);
  let h =
    '<p>项目名称：' + (p.projectName || '—') + '　　项目编号：' + (p.groupNo || '—') +
    '　　公告发布日期：以实际发布时间为准</p>' +
    '<p>按照本采购项目成交原则，现将采购结果公示如下：</p>' +
    '<table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse">' +
    '<thead><tr>' +
    ['标的编号', '标的名称', '竞价方式', '采购结果', '成交方', '成交金额'].map((s) => '<th style="background:#fafafa;font-weight:600">' + s + '</th>').join('') +
    '</tr></thead><tbody>';
  let hasCancelLT = false;
  resultCardStates(gIdx).forEach((c) => {
    const st = c.st;
    /* 2026-12-21 C-101：取消长期挂网按废标（报价类）/ 流标（竞价类）出具，项目级一览表标注口径 */
    const cancelled = (st.kind === 'reject' || st.kind === 'fail') && !!st.result.cancelLongTerm;
    if (cancelled) hasCancelLT = true;
    const kind =
      st.kind === 'win' ? '成交'
      : cancelled ? st.result.status + '（取消长期挂网）'
      : st.kind === 'reject' ? '废标'
      : st.kind === 'fail' ? '流标'
      : st.kind === 'auto' ? '废标（参与人数不足）'
      : '待确认';
    h +=
      '<tr><td>' + c.v.code + '</td><td>' + c.v.name + '</td><td>' + c.v.bidText + '</td><td>' + kind + '</td><td>' +
      (st.kind === 'win' ? st.result.buyer || '—' : '—') + '</td><td>' +
      (st.kind === 'win' && st.result.amt != null ? '¥ ' + st.result.amt.toLocaleString('zh-CN', { minimumFractionDigits: 2 }) : '—') +
      '</td></tr>';
  });
  h += '</tbody></table>';
  if (hasCancelLT) {
    h += '<p style="margin:8px 0 0">说明：标注「取消长期挂网」的标的，系因无人报价（报名），受托方终止自动延期 / 报名倒计时后，按废标（报价类）/ 流标（竞价类）处理。</p>';
  }
  /* 项目受托方 / 联系人 / 联系方式（2026-11-26 用户裁决：显示在标的结果一览表下方，一行一条，
     标题加粗、字重与一览表表头一致） */
  h += '<p style="margin:12px 0 0"><span style="font-weight:600">项目受托方：</span>' + (p.execOrg || '—') + '</p>';
  h += '<p style="margin:4px 0 0"><span style="font-weight:600">联系人：</span>' + (ct[0] || '—') + '</p>';
  h += '<p style="margin:4px 0 0"><span style="font-weight:600">联系方式：</span>' + (ct.slice(1).join(' ') || '—') + '</p>';
  return h;
}

/** 项目级（批次级）汇总租售公告正文（2026-12-21 C-103 用户裁决：随批次发布自动生成）：
 *  项目名称 / 编号 / 发布日期 + 各标的一览表（标的编号 / 标的名称 / 竞价方式 / 租赁或处置条件等）；
 *  与项目级结果公告（resultProjectBodyHtml）同类汇总表口径，仅正文内容不同 */
export function projectListingBodyHtml(gIdx: number): string {
  const p = db().batches[gIdx] || db().batches[0];
  if (!p) return '<p>暂无公告正文内容。</p>';
  const ct = String(p.contact || '').trim().split(/\s+/);
  let h =
    '<p>项目名称：' + (p.projectName || '—') + '　　项目编号：' + (p.groupNo || '—') +
    '　　公告发布日期：' + (String(p.publishTime || '').slice(0, 10) || '以实际发布时间为准') + '</p>' +
    '<p>现将本项目各标的公开租售信息汇总公告如下：</p>' +
    '<table border="1" cellspacing="0" cellpadding="6" style="width:100%;border-collapse:collapse">' +
    '<thead><tr>' +
    ['标的编号', '标的名称', '流转方式', '竞价方式', '租赁 / 处置条件', '底价'].map((s) => '<th style="background:#fafafa;font-weight:600">' + s + '</th>').join('') +
    '</tr></thead><tbody>';
  p.targets.forEach((t, ti) => {
    const v = view(ti, gIdx);
    const cond = v.flowMode === 'lease'
      ? (v.monthRentText || v.priceText || '—') + '；租赁时长 ' + (v.leaseMonths || '—') + ' 个月'
      : (v.area != null && String(v.area) !== '' ? '面积 ' + v.area + ' ㎡' : '—');
    h +=
      '<tr><td>' + v.code + '</td><td>' + v.name + '</td><td>' + v.flowText + '</td><td>' + v.bidText +
      '</td><td>' + cond + '</td><td>' + (v.priceText || '—') + '</td></tr>';
  });
  h += '</tbody></table>';
  h += '<p style="margin:12px 0 0"><span style="font-weight:600">受托方：</span>' + (p.execOrg || '—') + '</p>';
  h += '<p style="margin:4px 0 0"><span style="font-weight:600">联系人：</span>' + (ct[0] || '—') + '</p>';
  h += '<p style="margin:4px 0 0"><span style="font-weight:600">联系方式：</span>' + (ct.slice(1).join(' ') || '—') + '</p>';
  return h;
}

/** 标的信息卡（2026-11-26 抽取单源）：门户标的详情「标的介绍」Tab 共用的标的信息平铺两列卡
 *  （2026-11-25 用户裁决：不用卡式结构）；
 *  2026-11-26 用户裁决：取消「图片展示」行；租售公告正文同日裁决取消「标的物介绍」板块，
 *  本函数不再用于租售公告正文（同日起标的结果信息亦不再含标的信息）；
 *  floor＝附加「底价合计」行（老系统结果公告 PackageCard 标题栏口径，结果公告传） */
export function targetIntroHtml(v0: TargetView, floor?: boolean): string {
  const isLease = v0.flowMode === 'lease';
  const isAuction = v0.bidMode === 'auction';
  const red = (s: string) => '<span style="color:red">' + s + '</span>';
  /* 价格值：金额主体深灰、单位红字（老系统 renderUnitLeasePrice / renderTotalLeasePrice） */
  const redUnit = (s: string) => {
    const i = s.indexOf('元');
    return i > -1 ? s.slice(0, i) + red(s.slice(i)) : s === '无' ? '无' : red(s);
  };
  const cell = (label: string, value: string, span2?: boolean) =>
    '<div' + (span2 ? ' style="grid-column:1/-1"' : '') + '><span style="color:rgba(0,0,0,.45)">' + label + '：</span>' +
    '<span style="color:#3f3d3d">' + value + '</span></div>';
  /* 租赁/处置两分支字段行（老系统 PackageCard 按 stockDirType 分支，V4 按 flowMode） */
  const cells: string[] = [cell('标的物名称', v0.name), cell('资产类别', v0.category)];
  cells.push(cell('所在地', v0.addr, true));
  if (isLease) {
    cells.push(
      cell('租赁面积', v0.area + ' ' + red('㎡')),
      cell('租赁时长', v0.leaseMonths + ' ' + red('个月') + (v0.freeRent !== '无' ? '（免租期 ' + v0.freeRent + '）' : '')),
      cell('月租金计价方式', v0.priceModeDesc),
      cell('租金递增', v0.escalationText || '不递增'),
      cell('底价（月租金）', v0.limitRentText ? redUnit(v0.limitRentText) : '无'),
      cell('底价（总价）', v0.limitTotalText ? red(v0.limitTotalText) + red(' 元') : '--')
    );
  } else {
    cells.push(cell('底价', redUnit(v0.priceText)));
  }
  cells.push(cell(v0.depositName, v0.depositRequired === false ? '无需缴纳' : red(v0.depositText)));
  if (floor) cells.push(cell('底价合计', red('¥ ' + floorTotal(v0).toLocaleString('zh-CN', { minimumFractionDigits: 2 }) + ' 元')));
  cells.push(cell('标的详情描述', v0.descHtml || '—', true));
  return '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px 16px">' + cells.join('') + '</div>';
}

/** 标的结果信息正文（V4：以标的为单位，入参＝标的视图；REQ-V4-13/14）。
 *  2026-11-26 用户裁决：取消「标的信息」显示（标的信息见标的详情「标的介绍」选项卡），
 *  结构＝结果信息 → 联系方式；联系方式与租售公告同口径（orgCard 卡片，
 *  出租方/处置方与受托方一致时只显示受托方，不同时两者都显示）；
 *  opt.showRank / showCnt / hideCnt＝发布页公示开关透传（随发布落库，见 resultNoticeOpts） */
export function resultBodyHtml(v0: TargetView, opt?: { showRank?: boolean; showCnt?: boolean; hideCnt?: boolean }): string {
  if (!v0) return '<p>暂无公告正文内容。</p>';

  /* 按标的编号反查批次：结果信息与报价由 openResults / openQuotes 统一派生（门户与发布页同源） */
  const d = db();
  const pi = d.batches.findIndex((p) => p.targets.some((t) => t.code === v0.code));
  const ti = pi > -1 ? d.batches[pi].targets.findIndex((t) => t.code === v0.code) : -1;
  const card = pi > -1 ? resultCardStates(pi).find((c) => c.v.idx === ti) || null : null;
  const quotes = pi > -1 && ti > -1 ? openQuotes(pi, ti) : [];
  const st = card?.st;

  const row = (k: string, val: string) =>
    '<p style="margin:4px 0"><span style="color:rgba(0,0,0,.45)">' + k + '：</span>' + val + '</p>';
  const ct = String(v0.contact || '').trim().split(/\s+/);
  const cntLabel = v0.bidMode === 'auction' ? '参与竞价的竞买方数量' : '报价竞买方数量';
  const amt = (n: number | null | undefined) =>
    n != null ? '¥ ' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2 }) : '—';

  let sec = 0;
  const secTitle = (t: string) => '<h2>' + ++sec + '、' + t + '</h2>';

  /* 导语（老系统 PreViewDetail 逐字口径） */
  let h = '<p>按照本采购项目成交原则，现将采购结果公示如下：</p>';

  /* 一、结果信息（老系统 PackageCard「采购结果信息」段；V4 结果由 openResults 派生） */
  h += secTitle('结果信息');
  if (opt?.showCnt) h += row(cntLabel, quotes.length + ' 家');
  if (v0.evalOn) h += row('入围拟成交方数量', quotes.filter((q) => q.pass === true).length + ' 家');
  if (card) h += row('标的要求最少竞买方数量', card.min + ' 家');
  if (st?.kind === 'win') {
    h += row('采购结果', '成交');
    h += row('成交方', st.result.buyer || '—');
    h += row('报价时间', st.result.at || '—');
    h += row('成交金额', amt(st.result.amt));
  } else if (st && (st.kind === 'reject' || st.kind === 'fail')) {
    h += row('采购结果', st.result.status);
    h += row('说明', st.result.cancelLongTerm
      ? '该标的因取消长期挂网，按' + st.result.status + '处理，不展示成交方与成交金额。'
      : '该标的' + st.result.status + '，不展示成交方与成交金额。');
  } else if (st?.kind === 'auto') {
    h += row('采购结果', '废标（参与人数不足，自动）');
    h += row('参与人数', opt?.hideCnt ? '不显示（C-51）' : st.count + ' 家，不足要求最少 ' + st.min + ' 家');
  } else {
    h += row('采购结果', '待确认');
    h += row('说明', '开标结果确认后本预览将按确认结果自动生成。');
  }
  /* 评审小组成员名单（老系统 PackageCard 口径；D-24 针对项目录入，录入过才展示） */
  const members = pi > -1 ? reviewMaterials.get(pi).members : [];
  if (members.length) h += row('评审小组成员名单', members.join('、'));

  /* 成交候选人排名（Implements: [REQ-V4-18.2] 仅报价类 + 成交 + 公示开关开启；
     排名表只显示排名 / 竞买方名称，取消价格列，2026-11-12 用户裁决；
     2026-12-24：去掉 evalOn 额外门槛，报价最高未启用评审时开关开启同样公示排名） */
  if (opt?.showRank && st?.kind === 'win' && quotes.length) {
    h += '<div style="margin-top:12px"><div style="color:rgba(0,0,0,.45)">成交候选人排名：</div>' +
      '<div style="color:red;margin:4px 0">备注：排名优先级为：' + (v0.evalOn ? '综合得分更高' : '报价金额更高') + '</div>' +
      '<table border="1" cellspacing="0" cellpadding="6" style="border-collapse:collapse;min-width:420px">' +
      '<thead><tr><th style="background:#fafafa;font-weight:600">排名</th><th style="background:#fafafa;font-weight:600">竞买方名称</th></tr></thead><tbody>' +
      quotes.map((q, i) => '<tr><td style="text-align:center">' + (i + 1) + '</td><td>' + q.buyer + '</td></tr>').join('') +
      '</tbody></table></div>';
  }

  /* 二、联系方式（2026-11-26 用户裁决：与租售公告同口径 orgCard 卡片；
     出租方/处置方与受托方一致时只显示受托方，不同时两者都显示） */
  const sameLessor = !String(v0.lessorContact || '').trim();
  const orgCard = (title: string, org: string, c: string[]) =>
    '<div style="margin-top:10px"><div>' + title + '</div>' +
    '<div style="padding:14px;background:#f0f0f0;min-width:400px;width:fit-content">' +
    '<div><span style="display:inline-block;color:#999;line-height:30px">单位名称：</span>' +
    '<span style="color:#3f3d3d;padding-left:10px">' + (org || '--') + '</span></div>' +
    '<div><span style="display:inline-block;color:#999;line-height:30px">联系人：</span>' +
    '<span style="color:#3f3d3d;padding-left:10px">' + (c[0] || '--') + '</span></div>' +
    '<div><span style="display:inline-block;color:#999;line-height:30px">联系方式：</span>' +
    '<span style="color:#3f3d3d;padding-left:10px">' + (c.slice(1).join(' ') || '--') + '</span></div>' +
    '</div></div>';
  h += secTitle('联系方式');
  h += orgCard('受托方', v0.execOrg, ct);
  if (!sameLessor) {
    h += orgCard(flowTerms(v0.flowMode).lessor, v0.lessor, String(v0.lessorContact || v0.contact).trim().split(/\s+/));
  }
  return h;
}

/* =========================================================
   成交通知书（Implements: [REQ-150~156][C-90][C-91]）
   结果公告发布后按成交标的自动创建（状态＝暂存）；
   受托方 编辑（生成方式/标题/部门落款/落款日期）→ 签章发放页
   （在线签订=亲笔签电子印章 / 线下签订后上传）→「发布通知书」（可撤回 / 重签）；
   竞买方「领取通知书」→ 领取页进入即自动领取并下载（REQ-154，C-91）。
   V4：key＝标的编号（以标的为单位）；发布 / 写操作持久化，已发布结果公告的
   成交标的走懒演示值（与 openResults 同模式）。
   ========================================================= */

export type AwardState = 'save' | 'waitIssue' | 'issued' | 'received' | 'void';

export const AWARD_STATE_TEXT: Record<AwardState, string> = {
  save: '保存草稿',
  waitIssue: '待发放',
  issued: '已发放（待领取）',
  received: '已领取',
  void: '已作废',
};

export interface AwardNotice {
  state: AwardState;
  no: string;
  title: string;
  /** 通知书生成方式：系统生成 / 自行上传（REQ-151，C-91） */
  generationMode: 'system' | 'upload';
  /** 自行上传的电子档文件名（generationMode=upload） */
  uploadName?: string;
  /** 是否包含部门落款（REQ-151，C-91）；关闭时落款＝受托方 */
  hasDeptSign: boolean;
  /** 落款部门名称（hasDeptSign 时必填） */
  deptName?: string;
  /** 落款日期（YYYY-MM-DD） */
  signDate: string;
  /** 履行起始期限（天，默认 20，REQ-102/151） */
  execDays: number;
  signMode?: 'online' | 'offline';
  createdAt: string;
  originalAt: string;
  sealedAt?: string;
  issuedAt?: string;
  receivedAt?: string;
}

export interface AwardRow {
  /** 发布批次下标 */
  gIdx: number;
  tIdx: number;
  v: TargetView;
  notice: AwardNotice;
  winner: string;
  amt?: number;
}

function pad2(n: number): string {
  return n < 10 ? '0' + n : '' + n;
}

function awardNo(t: Target): string {
  return 'CJTZ-' + t.code;
}

/** 懒演示值（不落库）：已发布结果公告的成交标的 → 暂存通知书（REQ-103/150） */
function lazyAward(pIdx: number, tIdx: number): AwardNotice | null {
  const d = db();
  const t = targetAt(pIdx, tIdx);
  if (!t) return null;
  /* 未发布结果公告的标的不生成（REQ-103） */
  if (t.noticeType !== '结果公告') return null;
  const r = openResults.get(pIdx, tIdx);
  if (!r || r.status !== '成交') return null;
  return {
    state: 'save',
    no: awardNo(t),
    title: '成交通知书',
    generationMode: 'system',
    hasDeptSign: false,
    signDate: fmtD(new Date()),
    execDays: 20,
    createdAt: nowStamp(),
    originalAt: nowStamp(),
  };
}

export const awards = {
  /** V4：侧表 key＝标的编号（全局唯一） */
  key(pIdx: number, tIdx: number): string {
    const t = targetAt(pIdx, tIdx);
    return t ? t.code : pIdx + ':' + tIdx;
  },
  /** 读取通知书：已持久化取存储值（旧演示数据补默认字段），否则返回懒演示值（不落库） */
  get(pIdx: number, tIdx: number): AwardNotice | null {
    const d = db();
    const k = awards.key(pIdx, tIdx);
    const stored = d.awardNotices && d.awardNotices[k];
    if (stored) {
      /* C-91 字段迁移：早期演示数据缺生成方式 / 部门落款字段时补默认值 */
      if (stored.generationMode == null || stored.hasDeptSign == null) {
        const fixed: AwardNotice = {
          ...stored,
          generationMode: stored.generationMode || 'system',
          hasDeptSign: !!stored.hasDeptSign,
        };
        d.awardNotices![k] = fixed;
        write(d);
        return fixed;
      }
      return stored;
    }
    return lazyAward(pIdx, tIdx);
  },
  /** 结果公告发布钩子（ResultNotice 调用）：为成交标的创建暂存通知书；
   *  V4 每次发布以标的为单位（REQ-V4-13），onlyTIdx 限定单标的，缺省＝该批次全部成交标的 */
  createForBatch(pIdx: number, onlyTIdx?: number): number {
    const d = db();
    const p = d.batches[pIdx];
    if (!p) return 0;
    if (!d.awardNotices) d.awardNotices = {};
    let n = 0;
    p.targets.forEach((_, ti) => {
      if (onlyTIdx != null && ti !== onlyTIdx) return;
      const r = openResults.get(pIdx, ti);
      if (r && r.status === '成交') {
        const lazy = lazyAward(pIdx, ti);
        if (lazy) {
          d.awardNotices![awards.key(pIdx, ti)] = lazy;
          n++;
        }
      }
    });
    if (n) write(d);
    return n;
  },
  /** 变更成交结果钩子（确定开标结果页变更模式调用，REQ-155；原 ChangeResult 页已下线）：
   *  批次内未作废通知书全部作废留痕，并按当前成交结果重建暂存通知书 */
  rebuildForBatch(pIdx: number): { voided: number; created: number } {
    const d = db();
    const p = d.batches[pIdx];
    if (!p) return { voided: 0, created: 0 };
    if (!d.awardNotices) d.awardNotices = {};
    let voided = 0;
    let created = 0;
    p.targets.forEach((_, ti) => {
      const base = awards.key(pIdx, ti);
      const cur = d.awardNotices![base];
      if (cur && cur.state !== 'void') {
        /* 原记录改名留痕（:vN 后缀），状态置已作废 */
        let seq = 1;
        while (d.awardNotices![base + ':v' + seq]) seq++;
        d.awardNotices![base + ':v' + seq] = { ...cur, state: 'void' };
        voided++;
      }
      const r = openResults.get(pIdx, ti);
      if (r && r.status === '成交') {
        const lazy = lazyAward(pIdx, ti);
        if (lazy) {
          d.awardNotices![base] = lazy;
          created++;
        }
      }
    });
    if (voided || created) write(d);
    return { voided, created };
  },
  /** 写操作统一入口（编辑 / 签章 / 发放 / 撤回 / 重签 / 领取）：懒演示值落库后合并 */
  patch(pIdx: number, tIdx: number, patch: Partial<AwardNotice>): AwardNotice | null {
    const d = db();
    if (!d.awardNotices) d.awardNotices = {};
    const k = awards.key(pIdx, tIdx);
    const cur = d.awardNotices[k] || lazyAward(pIdx, tIdx);
    if (!cur) return null;
    const next = { ...cur, ...patch } as AwardNotice;
    d.awardNotices[k] = next;
    write(d);
    return next;
  },
  /** 跨批次列表（受托方 / 竞租方/竞买方共用；含作废历史行） */
  list(): AwardRow[] {
    const d = db();
    const out: AwardRow[] = [];
    d.batches.forEach((p, gi) => {
      p.targets.forEach((_, ti) => {
        const n = awards.get(gi, ti);
        if (n) {
          const r = openResults.get(gi, ti);
          out.push({ gIdx: gi, tIdx: ti, v: view(ti, gi), notice: n, winner: (r && r.buyer) || '', amt: r ? r.amt : undefined });
        }
      });
    });
    /* 作废历史行（:vN 后缀 key，标的编号:vN） */
    Object.keys(d.awardNotices || {}).forEach((k) => {
      if (!/:v\d+$/.test(k)) return;
      const base = k.replace(/:v\d+$/, '');
      const hit = d.batches
        .flatMap((p, gi) => p.targets.map((t, ti) => ({ t, gi, ti })))
        .find((x) => x.t.code === base);
      if (!hit) return;
      const n = d.awardNotices![k];
      const r = openResults.get(hit.gi, hit.ti);
      out.push({ gIdx: hit.gi, tIdx: hit.ti, v: view(hit.ti, hit.gi), notice: n, winner: (r && r.buyer) || '', amt: r ? r.amt : undefined });
    });
    return out.sort((a, b) => (a.notice.createdAt < b.notice.createdAt ? 1 : -1));
  },
  /** 单行读取（独立操作页用）：列表行含视图 / 竞买方 / 成交金额上下文 */
  getRow(pIdx: number, tIdx: number): AwardRow | null {
    const d = db();
    const p = d.batches[pIdx];
    if (!p || !p.targets[tIdx]) return null;
    const n = awards.get(pIdx, tIdx);
    if (!n) return null;
    const r = openResults.get(pIdx, tIdx);
    return { gIdx: pIdx, tIdx, v: view(tIdx, pIdx), notice: n, winner: (r && r.buyer) || '', amt: r ? r.amt : undefined };
  },
};
