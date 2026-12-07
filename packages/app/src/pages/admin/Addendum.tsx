/* =========================================================
   补遗（类型选择 / 编辑 / 发布三合一）——V4 单标的（REQ-V4-10 / D-4）
   每次补遗只针对一个标的：入口＝标的详情 / 标的列表行 / 资格预审（延期），
   ?no=标的编号 直接锁定；未带参数时步骤 1 先选标的再选类型。
   补遗门槛（C-93 / REQ-34 v4 口径）＝该标的无有效报名、无有效报价——
   不再看报名 / 报价是否已截止，已撤回报名与未通过资格预审的报名不计入。
   页面布局与公告发布页完全一致（2026-11-19 用户裁决）：基础信息区 +
   标的信息区一个卡片（D-18 分区顺序：基本信息 → 竞价方式 → 租赁设置 → 价格 →
   相关附件 → 时间设置 → 成交规则 → 保证金设置 → 竞买要求；交易设置 / 附件 /
   保证金设置均收入标的信息区，REQ-V4-04 / D-17）；
   每标的一条独立公告（D-4），变更公告挂标的（标的详情「相关公告」可见）。
   预览步骤的「变更内容摘要」与公告正文摘要由填写步骤的实际修改动态派生。
   ========================================================= */

import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Card, Input, InputNumber, Modal, Radio, Select, Switch, Tag } from 'antd';
import styled from 'styled-components';
import { StickyActionBar } from '../../ui';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { message } from 'antd';
import { PageWrap } from '../../ui';
import { openTab } from '../../nav';
import { OrgPicker } from '../org-picker';
import { batches, rules, type BidMode } from '../../domain';
import { btnSecondary, CATEGORIES, ModeCard } from './publish-form';
import { CountdownBidFields, RegCountdownFields, SignupStartFields, TargetImagesFields } from './trade-fields';
import { QualSettingsModal } from './QualSettingsModal';
import { PriorityTenantFields, type PriorityTenantValue } from './PriorityTenantFields';
import { findTargetRow, targetRows, type TargetRow } from './project-rows';

type AddType = 'fix' | 'late' | 'cancel';

/** 变更行：[字段名, 修改前, 修改后] */
type DiffRow = [string, string, string];

const TYPE_CFG: Record<AddType, { name: string; prefix: string; tag: string; tagColor: string; hint: string; secs: string[] }> = {
  fix: {
    name: '更正（变更）', prefix: '[变更]', tag: '变更公告', tagColor: 'geekblue',
    hint: '仅可修改标的信息各分区（含面积）；基础信息只读展示（2026-11-26 用户裁决：补遗不允许修改基础信息）；标的信息分区顺序与公告发布页一致；修改仅对本标的生效；流转方式不可改。',
    secs: ['basic', 'target'],
  },
  late: {
    name: '延期', prefix: '[延期]', tag: '变更公告', tagColor: 'geekblue',
    hint: '仅本标的「报名设置 / 竞价时间」分区可修改（含报名审核截止时间、竞价开始时间；竞拍截止时间按竞价时长自动重算）；其余分区只读展示；标题自动追加 [延期] 前缀。',
    secs: ['basic', 'target'],
  },
  cancel: {
    name: '取消', prefix: '[取消]', tag: '取消公告', tagColor: 'error',
    hint: '仅填写取消原因，其他字段只读；提交前二次确认。',
    secs: ['cancelReason'],
  },
};

const fmtTime = (d: Date) => {
  const p = (n: number) => (n < 10 ? '0' + n : '' + n);
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
};
const parseTime = (s: string) => new Date(String(s).replace(/-/g, '/') + ':00');
const addMin = (dt: string, mins: number) => {
  const d = parseTime(dt);
  return isNaN(d.getTime()) ? '' : fmtTime(new Date(d.getTime() + mins * 60000));
};

/* ---------- 通用小件 ---------- */

/** 编辑区容器：原生 input 补齐 antd Input 的聚焦态（边框 / 光晕），与发布表单视觉一致 */
const FormArea = styled.div`
  input:not([type='checkbox']):not([type='radio']) {
    transition: border-color 0.3s, box-shadow 0.3s;
  }
  input:not([type='checkbox']):not([type='radio']):focus {
    border-color: #40a9ff;
    box-shadow: 0 0 0 2px rgba(24, 144, 255, 0.2);
    outline: none;
  }
`;

/** datetime-local 取值需要 'T' 分隔，页面内部沿用 'YYYY-MM-DD HH:mm' */
const toLocal = (s: string) => String(s || '').replace(' ', 'T');
const fromLocal = (s: string) => String(s || '').replace('T', ' ');

function FsTitle({ n, title, extra, id }: { n: number; title: string; extra?: React.ReactNode; id?: string }) {
  return (
    <div
      id={id}
      style={{
        display: 'flex', alignItems: 'center', gap: 8,
        fontSize: 15, fontWeight: 600, margin: '26px 0 16px', marginTop: n === 1 ? 0 : undefined,
        paddingBottom: 12, borderBottom: '1px solid #f0f0f0', scrollMarginTop: 88,
      }}
    >
      <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#1677ff', color: '#fff', fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{n}</span>
      {title}
      {extra && <span style={{ marginLeft: 'auto' }}>{extra}</span>}
    </div>
  );
}

function FI({ label, required, full, help, locked, wide, children }: {
  label: React.ReactNode; required?: boolean; full?: boolean; help?: React.ReactNode; locked?: boolean; /** 长内容字段（卡片组 / 富文本 / 图片 / 多列组合 / 资质列表）内容放宽到 720px */ wide?: boolean; children?: React.ReactNode;
}) {
  /* 与公告发布页 FormItem 一致：左标签（固定 160px）+ 右输入（默认 420px，wide 时 720px） */
  return (
    <div style={{ display: 'flex', gridColumn: full ? '1 / -1' : undefined, marginBottom: 12, opacity: locked ? 0.55 : undefined }}>
      <label style={{ flex: '0 0 160px', paddingTop: 5, lineHeight: '22px', color: 'rgba(0,0,0,.65)' }}>
        {required && <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>}
        {label}
      </label>
      {/* minHeight 32 + 垂直居中：让只读文本 / 开关 / 单选与 32px 高的输入框、标签对齐 */}
      <div style={{ flex: 1, minWidth: 0, maxWidth: wide ? 720 : 420, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 32 }}>
        {children}
        {help && <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>{help}</div>}
      </div>
    </div>
  );
}

function Grid({ children, cols = 1 }: { children: React.ReactNode; cols?: number }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0,1fr))`, columnGap: 24 }}>
      {children}
    </div>
  );
}

/** 与公告发布页共用 antd Card 版式（ui.Section 同款），仅补 id / show 控制 */
function Section({ id, title, extra, children, show }: { id: string; title: string; extra?: React.ReactNode; children: React.ReactNode; show: boolean }) {
  if (!show) return null;
  return (
    <Card size="small" id={id} title={title} extra={extra} style={{ marginBottom: 16 }}>
      {children}
    </Card>
  );
}

/* ---------- 标的面板演示数据（由选中标的行派生，缺口字段回退 v2 演示值） ---------- */

interface TargetDemo {
  no: string;
  short: string;
  name: string;
  /** 竞价方式（由批次标的派生，供页面层导航与表单联动） */
  mode: BidMode;
  area: string;
  addr: string;
  desc: string;
  limitMonthly: string;
  limitTotal: string;
  recBase: string;
  /** 处置标的的竞价起始价 / 限价（演示值） */
  price: string;
  signupCnt: number;
  quoteCnt: number;
}

/** 底价展示值：千分位 + 元 */
function fmtYuan(v: number): string {
  return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' 元';
}
/** 推荐涨价基数：底价的 0.1% ~ 1% */
function recBaseOf(total: number): string {
  return Math.floor(total * 0.001) + ' ~ ' + Math.ceil(total * 0.01) + ' 元';
}

/** 由选中标的构造表单演示值：编号 / 名称 / 面积 / 地址 / 描述等取真实行数据；演示标的均无有效报名 / 报价（C-93） */
function demoFor(row: TargetRow): TargetDemo {
  const bt = batches.list()[row.g.pIdx]?.targets?.[row.tIdx];
  const area = String(bt?.area ?? '120.5');
  const limitMonthly = String(bt?.floorPrice ?? '60');
  const total = Number(area) * 36 * Number(limitMonthly) || 260280;
  return {
    no: row.no,
    short: bt?.short || row.name,
    name: bt?.name || row.name,
    mode: bt?.mode === 'one-time' ? 'one-time' : 'auction',
    area,
    addr: bt?.address || '民权路 88 号',
    desc: bt?.desc || '建筑面积 ' + area + ' ㎡，现状闲置，水电齐全，层高 3.6m。权属清晰、无抵押。',
    limitMonthly,
    limitTotal: fmtYuan(total),
    recBase: recBaseOf(total),
    price: String(Math.round(total)),
    signupCnt: 0,
    quoteCnt: 0,
  };
}

/* 原生输入框样式：尺寸 / 圆角 / 字号 / 只读配色与公告发布页的 antd Input 一致 */
const inputCls = (locked: boolean): React.CSSProperties =>
  locked
    ? { background: 'rgba(0,0,0,.04)', color: 'rgba(0,0,0,.25)', width: '100%', height: 32, border: '1px solid #d9d9d9', borderRadius: 2, padding: '4px 11px', fontSize: 14, lineHeight: '1.5715', boxSizing: 'border-box', cursor: 'not-allowed' }
    : { background: '#fff', color: 'rgba(0,0,0,.85)', width: '100%', height: 32, border: '1px solid #d9d9d9', borderRadius: 2, padding: '4px 11px', fontSize: 14, lineHeight: '1.5715', boxSizing: 'border-box' };

/** 输入框后的单位 / 连接词：不参与伸缩、不换行（避免单位被挤压成竖排） */
const unitCls: React.CSSProperties = { fontSize: 14, whiteSpace: 'nowrap', flex: 'none' };

const BID_MODE_TEXT: Record<string, string> = { 'one-time': '一次性报价', 'auction': '在线公开竞价' };
/* 2026-11-26 用户裁决：模式标注用完整文案，不用 A/B 内部简称 */
const SUB_MODE_TEXT: Record<string, string> = { standard: '固定期限竞价', countdown: '倒计时竞价（长期挂网）' };
const PRICING_TEXT: Record<string, string> = { perSqmMonth: '按每平方米 / 月', perAreaMonth: '按总面积 / 月' };
const INC_TEXT: Record<string, string> = { none: '不递增', month: '按月递增', year: '按年递增' };
const REVIEW_TEXT: Record<string, string> = { yes: '是', no: '否' };
const QUOTE_MODE_TEXT: Record<string, string> = { pub: '公告发布后即可报价', spec: '指定时间范围内报价' };
const USER_TYPE_TEXT: Record<string, string> = { ent: '仅企业用户', both: '企业用户或个人用户' };

/* 标的面板：单标的渲染一套表单结构，分区顺序与公告发布页完全一致（D-18）：
   ①标的基本信息 → ②竞价方式 → ③租赁设置 → ④价格 → ⑤相关附件 → ⑥时间设置
   → ⑦成交规则（仅一次性报价） → ⑧保证金设置 → ⑨竞买要求。
   全字段受控（初始＝公告原值），变更项经 onDiff / onTradeDiff 上报页面，
   供预览步骤动态生成变更对照与公告正文摘要；保证金设置（缴纳方式 / 金额 / 开户行账户）
   与相关附件一并收入本面板（D-17 / REQ-V4-04） */
function TargetForm({ t, late, isLease, bidMode, setBidMode, auctionSub, setAuctionSub, depositPay, setDepositPay, depositAccount, setDepositAccount, attaches, setAttaches, onDiff, onTradeDiff }: {
  t: TargetDemo;
  late: boolean;
  /** 流转方式（资产租赁 / 资产处置），控制租赁字段与价格设置字段的显隐 */
  isLease: boolean;
  /** 竞价方式 / 竞价模式由页面层持有（左侧二级导航随模式联动） */
  bidMode: BidMode;
  setBidMode: (v: BidMode) => void;
  auctionSub: 'standard' | 'countdown';
  setAuctionSub: (v: 'standard' | 'countdown') => void;
  /** 保证金设置（整体下沉标的信息，逐标的设置；状态在页面层持有，供变更对照引用） */
  depositPay: string;
  setDepositPay: (v: string) => void;
  depositAccount: { bank: string; name: string; no: string };
  setDepositAccount: React.Dispatch<React.SetStateAction<{ bank: string; name: string; no: string }>>;
  /** 相关附件（标的级，随分区收入标的信息面板） */
  attaches: [string, string][];
  setAttaches: React.Dispatch<React.SetStateAction<[string, string][]>>;
  onDiff?: (rows: DiffRow[]) => void;
  onTradeDiff?: (rows: DiffRow[]) => void;
}) {
  /* —— 竞价方式 / 时间设置 / 成交规则（原独立 TradeForm，随分区并入面板） —— */
  /** 一次性报价成交方式：报价最高 / 评分最高（原综合评分） */
  const [winRule, setWinRule] = useState<'price' | 'score'>('price');
  const [timeWarn, setTimeWarn] = useState(false);
  const [signupStartMode, setSignupStartMode] = useState('custom');
  const [signupStart, setSignupStart] = useState('2026-10-01 09:00');
  const [signupEnd, setSignupEnd] = useState('2026-10-09 17:00');
  const [auditEnd, setAuditEnd] = useState('2026-10-10 17:00');
  const [bidStart, setBidStart] = useState('2026-10-12 09:00');
  const [bidHours, setBidHours] = useState('1');
  const [bidMinutes, setBidMinutes] = useState('0');
  const [countdownB, setCountdownB] = useState('8');
  /* 2026-11-26 用户裁决：长期挂网新增资格预审时长 / 延时周期（与发布页同兜底口径） */
  const [auditDuration, setAuditDuration] = useState('24');
  const [delayCycle, setDelayCycle] = useState('5');
  const [quoteMode, setQuoteMode] = useState('pub');
  const [quoteStart, setQuoteStart] = useState('2026-10-01 09:00');
  const [quoteEnd, setQuoteEnd] = useState('2026-10-09 17:00');
  const [minBuyers, setMinBuyers] = useState('3');
  const [reviewNeed, setReviewNeed] = useState('no');
  const [respFile, setRespFile] = useState(false);
  /** 待确认切换的竞价模式（确认弹框后写入 auctionSub） */
  const [pendingSub, setPendingSub] = useState<'standard' | 'countdown'>('standard');
  const [modeModal, setModeModal] = useState(false);
  const bidEnd = useMemo(() => addMin(bidStart, Number(bidHours) * 60 + Number(bidMinutes)), [bidStart, bidHours, bidMinutes]);
  const isAuction = bidMode === 'auction';

  /** 切换竞价方式（标的级；状态由页面层持有） */
  const switchMode = (m: BidMode) => {
    if (m === bidMode) return;
    setBidMode(m);
    message.success('已切换竞价方式：成交方式、时间设置与竞价参数已联动重算');
  };

  const [priorityOn, setPriorityOn] = useState(false);
  /* 优先权人在库 / 不在库录入（2026-11-23 C-97：与公告发布页全量对齐，C-86） */
  const [prio, setPrio] = useState<PriorityTenantValue>({ inLibrary: true, name: '', cert: '' });
  /* 受控编辑值（初始＝公告原值，用于与原值比对生成变更项） */
  const [name, setName] = useState(t.name);
  const [category, setCategory] = useState('商铺/写字楼');
  const [area, setArea] = useState(t.area);
  const [addr, setAddr] = useState(t.addr);
  const [loc, setLoc] = useState(['重庆市', '渝中区', '解放碑街道']);
  const [desc, setDesc] = useState(t.desc);
  /** 已上传标的图片数（上传/移除真实增减） */
  const [imgCount, setImgCount] = useState(0);
  const [leaseMonths, setLeaseMonths] = useState('36');
  const [freeBefore, setFreeBefore] = useState('0');
  const [freeAfter, setFreeAfter] = useState('1');
  const [rentInc, setRentInc] = useState('none');
  const [pricing, setPricing] = useState('perSqmMonth');
  const [limitMonthly, setLimitMonthly] = useState(t.limitMonthly);
  const [stepPrice, setStepPrice] = useState('500');
  /** 处置标的：竞价起始价 / 限价、评估价 */
  const [salePrice, setSalePrice] = useState(t.price);
  const [evalPrice, setEvalPrice] = useState('');
  const [depositAmt, setDepositAmt] = useState('20000');
  const [userType, setUserType] = useState('ent');
  const [saleReq, setSaleReq] = useState('需具备合法经营资质，不接受联合体报名。');
  /** 必传资质上传要求 */
  const [quals, setQuals] = useState<string[]>(['营业执照副本扫描件']);
  const [qualOpen, setQualOpen] = useState(false);

  /* 分区编号按渲染顺序累计（与公告发布页一致：竞价方式 → 标的基本信息 → 竞价设置/价格设置 →
     相关附件 → 报名设置 → 竞价时间/报价时间 → 成交规则 → 竞买要求 → 保证金设置） */
  const nRule = 6;
  const nReq = isAuction && auctionSub === 'countdown' ? 6 : 7;
  const nDeposit = isAuction && auctionSub === 'countdown' ? 7 : 8;

  /* 交易设置变更项：竞价方式 / 时间 / 成交规则（与公告原值比对，未修改不出现） */
  const tradeDiffs = useMemo<DiffRow[]>(() => {
    const rows: DiffRow[] = [];
    const push = (label: string, before: string | number, after: string | number, unit?: string) => {
      const b = String(before) + (unit || ''), a = String(after) + (unit || '');
      if (b !== a) rows.push([label, b, a]);
    };
    push('竞价方式', '在线公开竞价', BID_MODE_TEXT[bidMode]);
    if (bidMode !== 'auction') push('成交方式', '报价最高', winRule === 'score' ? '评分最高' : '报价最高');
    if (bidMode === 'auction') push('竞价模式', '固定期限竞价', SUB_MODE_TEXT[auctionSub]);
    push('报名开始时间', '2026-10-01 09:00', signupStartMode === 'custom' ? signupStart : signupStartMode === 'publish' ? '公告发布后即可报名' : '发布公告后半小时开始报名');
    push('报名截止时间', '2026-10-09 17:00', signupEnd);
    push('报名审核截止时间', '2026-10-10 17:00', auditEnd);
    push('竞价开始时间', '2026-10-12 09:00', bidStart);
    push('竞拍截止时间（自动重算）', '2026-10-12 10:00', bidEnd);
    push('竞价时长', '1 小时 0 分钟', bidHours + ' 小时 ' + bidMinutes + ' 分钟');
    push('报名倒计时', '8', countdownB, ' 小时');
    /* 2026-11-26 用户裁决：长期挂网新增设置项纳入变更摘要 */
    push('资格预审时长', '24', auditDuration, ' 小时');
    push('延时周期', '5', delayCycle, ' 分钟');
    push('报价时间模式', '公告发布后即可报价', quoteMode === 'pub' ? '公告发布后即可报价' : '指定时间范围内报价');
    push('报价开始时间', '公告发布后', quoteMode === 'pub' ? '公告发布后' : quoteStart);
    push('报价截止时间', '2026-10-09 17:00', quoteEnd);
    push('参与且满足要求竞买方（不少于）', '3', minBuyers, ' 家');
    push('是否存在评审环节', '否', reviewNeed === 'yes' ? '是' : '否');
    push('响应文件是否必须上传', '否', respFile ? '是' : '否');
    return rows;
  }, [bidMode, winRule, auctionSub, signupStartMode, signupStart, signupEnd, auditEnd, bidStart, bidEnd, bidHours, bidMinutes, countdownB, auditDuration, delayCycle, quoteMode, quoteStart, quoteEnd, minBuyers, reviewNeed, respFile]);

  useEffect(() => {
    onTradeDiff?.(tradeDiffs);
  }, [tradeDiffs, onTradeDiff]);

  /* 标的信息变更项：受控值与公告原值比对（未修改不出现；保证金设置一并上报） */
  const diffs = useMemo<DiffRow[]>(() => {
    const rows: DiffRow[] = [];
    const push = (label: string, before: string | number, after: string | number, unit?: string) => {
      const b = String(before) + (unit || ''), a = String(after) + (unit || '');
      if (b !== a) rows.push([label, b, a]);
    };
    push('标的名称', t.name, name);
    push('标的类别', '商铺/写字楼', category);
    push('面积（㎡）', t.area, area);
    push('详细地址', t.addr, addr);
    push('所在地', '重庆市 渝中区 解放碑街道', loc.join(' '));
    push('标的描述', t.desc, desc);
    if (imgCount > 0) rows.push(['标的图片', '—', '已上传 ' + imgCount + ' 张']);
    if (isLease) {
      push('租赁时长', '36', leaseMonths, ' 个月');
      push('免租期', '前 0 / 后 1 个月', '前 ' + freeBefore + ' / 后 ' + freeAfter + ' 个月');
      push('租金递增', '不递增', INC_TEXT[rentInc]);
      push('月租金计价方式', '按每平方米 / 月', PRICING_TEXT[pricing]);
      push('最低限价（月租金）', t.limitMonthly, limitMonthly, pricing === 'perSqmMonth' ? ' 元/平方米/月' : ' 元/月');
    }
    if (isAuction) push('竞价涨价基数（原加价幅度）', '500', stepPrice, ' 元');
    if (!isLease) {
      push(isAuction ? '竞价起始价' : '起始价格 / 限价', t.price, salePrice, ' 元');
      if (evalPrice) rows.push(['评估价', '—', evalPrice + ' 元']);
    }
    push('竞买方用户类型要求', '仅企业用户', USER_TYPE_TEXT[userType]);
    push('竞买要求', '需具备合法经营资质，不接受联合体报名。', saleReq);
    push('必传资质上传要求', '营业执照副本扫描件', quals.join('、') || '（无）');
    push('原承租人优先权', '未启用', priorityOn ? '启用' : '未启用');
    if (priorityOn) push('优先权人', '—', (prio.inLibrary ? '在库：' : '不在库：') + (prio.name || '（待录入）'));
    push('保证金金额', '20000', depositAmt, ' 元');
    /* 保证金设置（D-17：整体下沉标的信息，逐标的设置） */
    push('保证金缴纳方式', '电子保函（推荐）', depositPay);
    if (depositPay !== '无') {
      push('开户行', '中国银行重庆渝中支行', depositAccount.bank);
      push('账户名', '渝中区国有资本投资运营有限公司', depositAccount.name);
      push('账号', '1234 5678 9012 3456 789', depositAccount.no);
    }
    return rows;
  }, [t, isLease, isAuction, name, category, area, addr, loc, desc, imgCount, leaseMonths, freeBefore, freeAfter, rentInc, pricing, limitMonthly, stepPrice, salePrice, evalPrice, depositAmt, userType, saleReq, quals, priorityOn, prio, depositPay, depositAccount]);

  useEffect(() => {
    onDiff?.(diffs);
  }, [diffs, onDiff]);

  return (
    <>
      {/* ① 竞价方式（分区顺序与公告发布页一致：竞价方式在前） */}
      <FsTitle n={1} title="竞价方式" id="sec-mode" />
      <FI label="竞价方式" required wide locked={late}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
          <ModeCard
            title="一次性报价"
            desc="竞买人各自提交密封报价，互相不可见；成交方式可选报价最高或评分最高。"
            active={bidMode === 'one-time'}
            disabled={late}
            onClick={() => switchMode('one-time')}
          />
          <ModeCard
            title="在线公开竞价"
            desc="竞买人报名审核通过后进入竞拍大厅，多轮实时公开竞价，当前最高价对所有竞买人可见。"
            active={bidMode === 'auction'}
            disabled={late}
            onClick={() => switchMode('auction')}
          />
        </div>
      </FI>
      {!isAuction && (
        <FI label="成交方式" required wide locked={late} help="评分最高启用后，评审环节与响应文件必传自动开启且不可关闭">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
            <ModeCard
              title="报价最高"
              desc="价高者得：报价最高且满足成交条件的竞买方成交。"
              active={(winRule || 'price') === 'price'}
              disabled={late}
              onClick={() => setWinRule('price')}
            />
            <ModeCard
              title="评分最高"
              desc="评审综合得分最高者成交（原综合评分）；启用后评审环节与响应文件必传自动开启且不可关闭。"
              active={winRule === 'score'}
              disabled={late}
              onClick={() => { setWinRule('score'); setReviewNeed('yes'); setRespFile(true); }}
            />
          </div>
        </FI>
      )}
      {isAuction && (
        <FI label="竞价模式" wide locked={late}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
            <ModeCard
              title="固定期限竞价"
              desc={<>设定报名截止时间，报名审核通过后统一进入竞拍大厅，在固定时间段内多轮竞价。<b>竞价结束前一个延时周期内有人出价的，竞价倒计时自动顺延一个延时周期</b>；确需调整报名 / 竞价时间的，须另行发布<b>延期公告</b>。</>}
              active={auctionSub === 'standard'}
              disabled={late}
              onClick={() => { setPendingSub('standard'); setModeModal(true); }}
            />
            <ModeCard
              title="倒计时竞价（无人参与则长期挂网）"
              desc={<>有人提交报价后自动开始报名倒计时，倒计时期间其他人仍可报名报价，倒计时结束后关闭报名。<b>无人报价时报名入口持续开放，标的长期挂网</b>；若希望到期自动结束，请改选固定期限竞价。</>}
              active={auctionSub === 'countdown'}
              disabled={late}
              onClick={() => { setPendingSub('countdown'); setModeModal(true); }}
            />
          </div>
        </FI>
      )}
      {isAuction && (
        <>
          <FI label="成交原则"><div style={{ fontSize: 14, lineHeight: '22px' }}>至少一人报名一人出价，且满足成交条件；报价最高成为竞买方</div></FI>
          <FI label="成交方式"><div style={{ fontSize: 14 }}>{rules.winRule(bidMode, winRule)}</div></FI>
        </>
      )}

      {/* ② 标的基本信息 */}
      <FsTitle n={2} title="标的基本信息" id="sec-tbasic" />
      <FI label="标的编号"><input style={inputCls(true)} defaultValue={t.no} readOnly /></FI>
      <FI label="标的名称" required locked={late}><input style={inputCls(late)} value={name} readOnly={late} onChange={(e) => setName(e.target.value)} /></FI>
      <FI label="标的类别" required locked={late}>
        <Select style={{ width: '100%' }} disabled={late} value={category} onChange={(v) => setCategory(v)} options={CATEGORIES.map((s) => ({ value: s, label: s }))} />
      </FI>
      <FI label="面积" required locked={late}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
          <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} value={area} readOnly={late} onChange={(e) => setArea(e.target.value)} />
          <span style={unitCls}>㎡</span>
        </div>
      </FI>
      <FI label="所在地" required wide locked={late}>
        <div style={{ display: 'flex', gap: 8 }}>
          <Select style={{ width: 160 }} disabled={late} value={loc[0]} onChange={(v) => setLoc([v, loc[1], loc[2]])} options={[{ value: '重庆市', label: '重庆市' }]} />
          <Select style={{ width: 160 }} disabled={late} value={loc[1]} onChange={(v) => setLoc([loc[0], v, loc[2]])} options={[{ value: '渝中区', label: '渝中区' }]} />
          <Select style={{ width: 200 }} disabled={late} value={loc[2]} onChange={(v) => setLoc([loc[0], loc[1], v])} options={[{ value: '解放碑街道', label: '解放碑街道' }]} />
        </div>
      </FI>
      <FI label="详细地址" required locked={late}><input style={inputCls(late)} value={addr} placeholder="不超过 200 个字符" readOnly={late} onChange={(e) => setAddr(e.target.value)} /></FI>
      <FI label="标的描述（富文本）" required wide locked={late}>
        <Input.TextArea style={{ minHeight: 120 }} value={desc} disabled={late} onChange={(e) => setDesc(e.target.value)} />
      </FI>
      {/* 标的图片（2026-11-26 用户裁决：与发布页共用单源 trade-fields.tsx，样式统一） */}
      <TargetImagesFields
        count={imgCount}
        disabled={late}
        onChange={(n) => setImgCount(Math.max(0, Math.min(10, n)))}
        help="单张 ≤5MB、最多 10 张，支持 JPG / PNG"
      />

      {/* ③ 竞价设置（在线公开竞价）/ 价格设置（一次性报价）；资产租赁的租赁设置字段并入本分区 */}
      <FsTitle n={3} title={isAuction ? '竞价设置' : '价格设置'} id="sec-price" />
      {isLease && (
        <>
          <FI label="租赁时长" required locked={late}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
              <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} type="number" value={leaseMonths} readOnly={late} onChange={(e) => setLeaseMonths(e.target.value)} /><span style={unitCls}>个月</span>
            </div>
          </FI>
          <FI label="免租期" locked={late}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 440 }}>
              <span style={unitCls}>前</span>
              <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} type="number" value={freeBefore} readOnly={late} onChange={(e) => setFreeBefore(e.target.value)} />
              <span style={unitCls}>个月</span>
              <span style={unitCls}>后</span>
              <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} type="number" value={freeAfter} readOnly={late} onChange={(e) => setFreeAfter(e.target.value)} />
              <span style={unitCls}>个月</span>
            </div>
          </FI>
          <FI label="租金递增" required locked={late}>
            <Radio.Group disabled={late} value={rentInc} onChange={(e) => setRentInc(e.target.value)}>
              <Radio value="none">不递增</Radio>
              <Radio value="month">按月递增</Radio>
              <Radio value="year">按年递增</Radio>
            </Radio.Group>
          </FI>
          <FI label="月租金计价方式" locked={late} help="切换后下方「最低限价（月租金）」单位与底价公式同步变化，须重新录入">
            <Radio.Group disabled={late} value={pricing} onChange={(e) => setPricing(e.target.value)}>
              <Radio value="perSqmMonth">按每平方米 / 月</Radio>
              <Radio value="perAreaMonth">按总面积（{t.area} 平方米）/ 月</Radio>
            </Radio.Group>
          </FI>
          <FI label="最低限价（月租金）" required locked={late}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320 }}>
              <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} type="number" value={limitMonthly} readOnly={late} onChange={(e) => setLimitMonthly(e.target.value)} />
              <span style={unitCls}>{pricing === 'perSqmMonth' ? '元 / 平方米 / 月' : '元 / 月'}</span>
            </div>
          </FI>
          <FI label="最低限价（总价）" required help="按底价公式自动计算：租赁面积 × 租赁时长 × 最低限价（月租金）">
            <div style={{ fontSize: 14 }}>{t.limitTotal}</div>
          </FI>
          {isAuction && (
            <FI label="竞价起始价" required help="按底价公式自动计算">
              <div style={{ fontSize: 14 }}>{t.limitTotal}</div>
            </FI>
          )}
        </>
      )}
      {isAuction && (
        <>
          {!isLease && (
            <FI label="竞价起始价" required locked={late}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320 }}>
                <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} type="number" value={salePrice} readOnly={late} onChange={(e) => setSalePrice(e.target.value)} />
                <span style={unitCls}>元</span>
              </div>
            </FI>
          )}
          <FI label="竞价涨价基数（原加价幅度）" locked={late} help="每次出价须比当前最高价高出此金额；单次涨幅须为竞价涨价基数的整数（1~9）倍">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
              <input style={inputCls(late)} type="number" value={stepPrice} readOnly={late} onChange={(e) => setStepPrice(e.target.value)} /><span style={unitCls}>元</span>
            </div>
          </FI>
          <FI
            label="推荐涨价基数"
            help="涨价基数说明：1.竞买方单次报价涨幅须为竞价涨价基数的整数（1~9）倍；2.为提升报价效率，引入充分竞争，建议竞价涨价基数设置为包底价的0.1%~1%"
          >
            <div style={{ fontSize: 14 }}>{isLease ? t.recBase : recBaseOf(Number(salePrice) || 0)}</div>
          </FI>
        </>
      )}
      {!isLease && (
        <>
          {!isAuction && (
            <FI label="起始价格 / 限价" required locked={late}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320 }}>
                <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} type="number" value={salePrice} readOnly={late} onChange={(e) => setSalePrice(e.target.value)} />
                <span style={unitCls}>元</span>
              </div>
            </FI>
          )}
          <FI label="评估价" help="可选，用于评估成交合理性">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320 }}>
              <input style={inputCls(late)} type="number" value={evalPrice} readOnly={late} onChange={(e) => setEvalPrice(e.target.value)} />
              <span style={unitCls}>元</span>
            </div>
          </FI>
        </>
      )}

      {/* ④ 相关附件（标的级，随分区收入标的信息面板） */}
      <FsTitle n={4} title="相关附件" id="sec-attach" />
      <FI label="相关附件" wide locked={late} help="单个 ≤20MB">
        <div style={{ fontSize: 13, lineHeight: '30px' }}>
          {attaches.length ? (
            attaches.map(([n, sz], i) => (
              <div key={n}>
                {n}　<span style={{ color: 'rgba(0,0,0,.45)' }}>{sz}</span>　
                <a
                  style={{ color: '#1677ff' }}
                  onClick={() => { setAttaches((list) => list.filter((_, j) => j !== i)); message.success('已移除附件'); }}
                >
                  移除
                </a>
              </div>
            ))
          ) : (
            <div style={{ color: 'rgba(0,0,0,.45)' }}>暂无附件</div>
          )}
        </div>
        <Button type="primary" style={{ marginTop: 8, alignSelf: 'flex-start' }} disabled={late} onClick={() => setAttaches((list) => [...list, ['补遗附件-' + (list.length + 1) + '.pdf', '520 KB']])}>＋ 上传附件</Button>
      </FI>

      {/* ⑤/⑥ 报名设置与竞价时间（在线公开竞价）／⑤ 报价时间（一次性报价）；延期类型下时间字段可改 */}
      {isAuction ? (
        <>
          <FsTitle n={5} id="sec-time" title="报名设置" extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>延期类型下本区可改，仅对本标的生效</span>} />
          {auctionSub === 'standard' ? (
            <>
              {/* 报名开始时间（2026-11-26 用户裁决：与发布页共用单源 trade-fields.tsx） */}
              <SignupStartFields
                mode={signupStartMode}
                start={toLocal(signupStart)}
                disabled={late}
                onChange={(p) => {
                  if (p.signupStartMode !== undefined) setSignupStartMode(p.signupStartMode);
                  if (p.signupStart !== undefined) { setSignupStart(fromLocal(p.signupStart)); setTimeWarn(true); }
                }}
              />
              <FI label="报名截止时间" required locked={late} help="已有报名时调整须给出确认提示">
                <Input style={{ maxWidth: 260 }} type="datetime-local" value={toLocal(signupEnd)} title="须晚于报名开始时间" onChange={(e) => { setSignupEnd(fromLocal(e.target.value)); setTimeWarn(true); }} />
              </FI>
              <FI label="报名审核起止时间" wide locked={late} help="审核开始＝报名截止（自动带入，只读）；审核截止可改，须晚于报名截止">
                <div style={{ display: 'flex', gap: 8 }}>
                  <Input value="2026-10-09 17:00" disabled />
                  <Input type="datetime-local" value={toLocal(auditEnd)} onChange={(e) => { setAuditEnd(fromLocal(e.target.value)); setTimeWarn(true); }} />
                </div>
              </FI>
              {late && (
                <FI label="快捷延长时长" help="按当前审核截止时间换算并回填，可直接再改">
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    {[1, 2, 6, 12, 24].map((h) => (
                      <Button key={h} size="small" className={btnSecondary} onClick={() => setAuditEnd(addMin('2026-10-10 17:00', h * 60))}>+{h} 小时</Button>
                    ))}
                  </div>
                </FI>
              )}
            </>
          ) : (
            /* 倒计时竞价〔长期挂网〕：报名开始时间与固定期限一致 + 报名倒计时 + 资格预审时长（共用单源） */
            <SignupStartFields
              mode={signupStartMode}
              start={toLocal(signupStart)}
              disabled={late}
              onChange={(p) => {
                if (p.signupStartMode !== undefined) setSignupStartMode(p.signupStartMode);
                if (p.signupStart !== undefined) { setSignupStart(fromLocal(p.signupStart)); setTimeWarn(true); }
              }}
            />
          )}
          {auctionSub === 'countdown' && (
            <RegCountdownFields
              regDuration={Number(countdownB) || 24}
              auditDuration={Number(auditDuration) || 24}
              disabled={late}
              onChange={(p) => {
                if (p.regDuration !== undefined) setCountdownB(String(Number(p.regDuration) || 24));
                if (p.auditDuration !== undefined) setAuditDuration(String(Number(p.auditDuration) || 24));
              }}
            />
          )}
          {/* 竞价时间（2026-11-26 用户裁决：倒计时模式亦含竞价时长 / 延时周期设置，两模式均展示；与发布页分区口径一致） */}
          <FsTitle n={6} id="sec-bidtime" title="竞价时间" />
          {auctionSub === 'standard' ? (
            <>
              <FI label="竞价开始时间" required locked={late} help="手动录入、系统不自动顺延；须晚于新的报名审核截止时间">
                <Input style={{ maxWidth: 260 }} type="datetime-local" value={toLocal(bidStart)} title="可选范围 9:00~18:00" onChange={(e) => { setBidStart(fromLocal(e.target.value)); setTimeWarn(true); }} />
              </FI>
              <FI label="竞价时长" required locked={late} help="竞拍大厅开放后的竞价持续时长，不能短于 1 小时">
                <div style={{ display: 'flex', gap: 8, alignItems: 'center', maxWidth: 320 }}>
                  <InputNumber min={0} style={{ flex: 1, minWidth: 0 }} value={Number(bidHours)} onChange={(v) => setBidHours(String(Number(v) || 0))} />
                  <span style={unitCls}>小时</span>
                  <InputNumber min={0} style={{ flex: 1, minWidth: 0 }} value={Number(bidMinutes)} onChange={(v) => setBidMinutes(String(Number(v) || 0))} />
                  <span style={unitCls}>分钟</span>
                </div>
              </FI>
              <FI label={<>竞拍截止时间　<span style={{ fontSize: 11, background: '#f0f2f5', padding: '1px 6px', borderRadius: 3, color: 'rgba(0,0,0,.45)' }}>按竞价时长自动重算，只读</span></>}>
                <Input value={bidEnd} readOnly style={{ background: '#fafafa', maxWidth: 260 }} />
              </FI>
              <FI label="延时周期" help="竞价结束前 5 分钟内出价则延时 5 分钟"><div style={{ fontSize: 14 }}>5 分钟</div></FI>
            </>
          ) : (
            <CountdownBidFields
              quoteHours={Number(bidHours) || 0}
              quoteMinutes={Number(bidMinutes) || 0}
              delayCycle={Number(delayCycle) || 5}
              disabled={late}
              onChange={(p) => {
                if (p.quoteHours !== undefined) setBidHours(String(Number(p.quoteHours) || 0));
                if (p.quoteMinutes !== undefined) setBidMinutes(String(Number(p.quoteMinutes) || 0));
                if (p.delayCycle !== undefined) setDelayCycle(String(Number(p.delayCycle) || 5));
              }}
            />
          )}
        </>
      ) : (
        <>
          <FsTitle n={5} id="sec-time" title="报价时间" extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>延期类型下本区可改，仅对本标的生效</span>} />
          <FI label="报价时间模式" required locked={late}>
            <Radio.Group disabled={late} value={quoteMode} onChange={(e) => setQuoteMode(e.target.value)}>
              <Radio value="pub">公告发布后即可报价</Radio>
              <Radio value="spec">指定时间范围内报价</Radio>
            </Radio.Group>
          </FI>
          <FI label="报价开始时间" required locked={late}>
            {quoteMode === 'spec' ? (
              <Input style={{ maxWidth: 260 }} type="datetime-local" value={toLocal(quoteStart)} title="须早于报价截止时间" onChange={(e) => { setQuoteStart(fromLocal(e.target.value)); setTimeWarn(true); }} />
            ) : (
              <Input style={{ maxWidth: 260 }} value="公告发布后" disabled />
            )}
          </FI>
          <FI label="报价截止时间" required locked={late} help="已有报名 / 报价时调整须给出确认提示">
            <Input style={{ maxWidth: 260 }} type="datetime-local" value={toLocal(quoteEnd)} title="须晚于报价开始时间" onChange={(e) => { setQuoteEnd(fromLocal(e.target.value)); setTimeWarn(true); }} />
          </FI>
          <Alert type="info" showIcon style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }} message={<>建议公示期不少于 <b>7 日</b>；报价截止到点自动截止。</>} />
        </>
      )}
      {timeWarn && (
        <Alert type="warning" showIcon style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }} message={<>已产生报名 / 报价记录，修改时间将影响已报名 / 报价用户。</>} />
      )}

      {/* ⑥ 成交规则（仅一次性报价；编号随分区动态顺延） */}
      {!isAuction && (
        <>
          <FsTitle n={nRule} id="sec-rule" title="成交规则" extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>报价截止后判定</span>} />
          <FI label="参与且满足要求竞买方（不少于）" required locked={late} help="报价截止后逐标的判定，不足则本标的自动废标">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 200 }}>
              <InputNumber min={1} style={{ flex: 1 }} value={Number(minBuyers)} disabled={late} onChange={(v) => setMinBuyers(String(Number(v) || 1))} />
              <span style={unitCls}>家</span>
            </div>
          </FI>
          <FI label="是否存在评审环节" required locked={late}>
            <Radio.Group disabled={late} value={reviewNeed} onChange={(e) => setReviewNeed(e.target.value)}>
              <Radio value="yes">是</Radio>
              <Radio value="no">否</Radio>
            </Radio.Group>
          </FI>
          <FI label="响应文件是否必须上传" locked={late}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Switch disabled={late} checked={respFile} onChange={setRespFile} /><span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>默认否</span>
            </div>
          </FI>
          <FI label="成交方式">
            <div style={{ fontSize: 14 }}>{rules.winRule(bidMode, winRule)}</div>
          </FI>
        </>
      )}

      {/* ⑦ 竞买要求（保证金设置独立分区，在其后） */}
      <FsTitle n={nReq} title="竞买要求" id="sec-req" />
      <FI label="竞买方用户类型要求" required locked={late}>
        <Radio.Group disabled={late} value={userType} onChange={(e) => setUserType(e.target.value)}>
          <Radio value="ent">仅企业用户</Radio>
          <Radio value="both">企业用户或个人用户</Radio>
        </Radio.Group>
      </FI>
      <FI label="竞买要求" locked={late}>
        <Input.TextArea rows={2} value={saleReq} disabled={late} onChange={(e) => setSaleReq(e.target.value)} />
      </FI>
      <FI label="必传资质上传要求" wide locked={late}>
        <div style={{ fontSize: 13, lineHeight: '28px' }}>
          {quals.length ? (
            quals.map((q, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0' }}>
                <span style={{ flex: 1 }}>{q}</span>
                <Button type="primary" size="small" disabled={late} onClick={() => setQualOpen(true)}>
                  修改
                </Button>
                <Button
                  className="btn-danger-tint"
                  size="small"
                  disabled={late}
                  onClick={() => { setQuals((list) => list.filter((_, j) => j !== i)); message.success('已移除资质要求'); }}
                >
                  删除
                </Button>
              </div>
            ))
          ) : (
            <div style={{ color: 'rgba(0,0,0,.45)' }}>暂无资质上传要求</div>
          )}
        </div>
        <Button type="primary" style={{ marginTop: 8, alignSelf: 'flex-start' }} disabled={late} onClick={() => setQualOpen(true)}>
          ＋ 新增资质上传要求
        </Button>
      </FI>
      <FI label="原承租人优先权" locked={late} help="＝是时「优先权人」必填；同价（同分）时原承租人优先">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Switch checked={priorityOn} disabled={late} onChange={(v) => setPriorityOn(v)} />
          <span style={{ fontSize: 14 }}>{priorityOn ? '启用' : '未启用'}</span>
        </div>
      </FI>
      {/* 2026-11-23 C-97：在线公开竞价亦可启用（竞拍大厅侧优先权人按最高价等价出价，另一服务实施）；录入与公告发布页共用组件全量对齐（C-86） */}
      {priorityOn && (
        <PriorityTenantFields
          buyerType={userType === 'both' ? 'both' : 'enterprise'}
          disabled={late}
          value={prio}
          onChange={setPrio}
        />
      )}
      <Alert type="info" showIcon style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }} message={<>在线公开竞价亦可启用原承租人优先权（竞拍大厅中优先权人按当前最高价等价出价、不加价）；一次性报价（含评分最高成交）标的在补遗中可变更该设置。</>} />

      {/* ⑧ 保证金设置 */}
      <FsTitle n={nDeposit} title="保证金设置" id="sec-deposit" />
      <FI label="保证金缴纳方式" required locked={late} help="选「无」时本标的无需缴纳保证金、无需录入收款账户">
        <Radio.Group disabled={late} value={depositPay} onChange={(e) => setDepositPay(e.target.value)}>
          <Radio value="电子保函（推荐）">电子保函（推荐）</Radio>
          <Radio value="转账">转账</Radio>
          <Radio value="无">无</Radio>
        </Radio.Group>
      </FI>
      <FI label="保证金金额" required locked={late} help="缴纳方式＝「无」时无需录入">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
          <input style={inputCls(late)} type="number" value={depositAmt} readOnly={late} onChange={(e) => setDepositAmt(e.target.value)} /><span style={unitCls}>元</span>
        </div>
      </FI>
      {depositPay !== '无' && (
        <>
          <FI label="开户行" required locked={late}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 420 }}>
              <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} value={depositAccount.bank} readOnly={late} onChange={(e) => setDepositAccount((a) => ({ ...a, bank: e.target.value }))} />
              <Button type="primary" disabled={late} onClick={() => openTab('/admin/guarantee-detail')}>账户设置</Button>
            </div>
          </FI>
          <FI label="账户名" required locked={late}>
            <input style={inputCls(late)} value={depositAccount.name} readOnly={late} onChange={(e) => setDepositAccount((a) => ({ ...a, name: e.target.value }))} />
          </FI>
          <FI label="账号" required locked={late}>
            <input style={inputCls(late)} value={depositAccount.no} readOnly={late} onChange={(e) => setDepositAccount((a) => ({ ...a, no: e.target.value }))} />
          </FI>
        </>
      )}

      {/* 切换竞价模式确认 */}
      <Modal
        open={modeModal}
        title="切换竞价模式确认"
        okText="确认切换"
        cancelText="取消"
        onOk={() => { setAuctionSub(pendingSub); setModeModal(false); message.success('已切换竞价模式'); }}
        onCancel={() => setModeModal(false)}
      >
        <p>切换后：报名 / 报价门槛、时间设置与竞价参数将按新竞价模式联动重算。</p>
        <p style={{ color: 'rgba(0,0,0,.65)' }}>切换须满足更正补遗门槛：该标的「无有效报名、无有效报价」，报名 / 报价是否已截止不影响判断（C-93）。</p>
      </Modal>

      {/* 必传资质上传要求设置弹窗（与公告发布页共用，2026-11-20 用户裁决统一体验） */}
      {qualOpen && (
        <QualSettingsModal
          value={quals}
          onConfirm={(next) => {
            setQuals(next);
            setQualOpen(false);
            message.success('资质上传要求已更新');
          }}
          onClose={() => setQualOpen(false)}
        />
      )}
    </>
  );
}

export function AddendumPage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  /** 目标标的（REQ-V4-10：补遗仅针对单个标的；?no= / &target= 直入即锁定，未带参数时步骤 1 选择） */
  const [selNo, setSelNo] = useState(sp.get('no') || sp.get('target') || '');
  const [step, setStep] = useState(1);
  const [type, setType] = useState<AddType | null>((sp.get('type') as AddType) || null);
  const [bidClosed, setBidClosed] = useState(false);
  /** 演示开关：该标的已产生有效报名 / 报价（C-93 更正门槛的拒绝态） */
  const [hasSignupQuote, setHasSignupQuote] = useState(false);

  /* 记忆化：targetRows() 每次调用都构造新数组/新行对象，若每渲染重建 row，
     demo→TargetForm diffs→onDiff 上报 会形成 setState 环（Maximum update depth exceeded） */
  const row = useMemo(() => findTargetRow(selNo), [selNo]);
  /** 标的面板演示值（由选中标的派生）；标的面板编辑态在 TargetForm 内部自持并经 onDiff 上报 */
  const demo = useMemo(() => (row ? demoFor(row) : null), [row]);

  /* 基础信息编辑值（初始＝公告原值） */
  const [reqSame, setReqSame] = useState(true);
  const [execContact, setExecContact] = useState('张明');
  const [execMobile, setExecMobile] = useState('138 8300 1021');
  const [rentContact, setRentContact] = useState('李强');
  const [rentMobile, setRentMobile] = useState('139 8300 2022');
  /* 竞价方式 / 竞价模式由页面层持有（左侧二级导航随模式联动）；切换标的时重置为该标的原竞价方式 */
  const [bidMode, setBidMode] = useState<BidMode>('auction');
  const [auctionSub, setAuctionSub] = useState<'standard' | 'countdown'>('standard');
  useEffect(() => {
    if (demo) { setBidMode(demo.mode); setAuctionSub('standard'); }
  }, [demo]);
  /* 流转方式（资产租赁 / 资产处置）：控制租赁字段显隐 */
  const isLease = row ? String(row.g.flow) !== '资产处置' : true;
  const [agent, setAgent] = useState('重庆渝中招标代理有限公司');
  /** 保证金缴纳方式（D-17：下沉标的信息，逐标的设置） */
  const [depositPay, setDepositPay] = useState('电子保函（推荐）');
  /** 是否同步修改同批次其他标的（REQ-V4-16：默认＝否，仅本标的生效） */
  const [syncBasic, setSyncBasic] = useState(false);
  /** 项目名称（D-15：批次级，公告标题 / 分组展示名） */
  const [projectName, setProjectName] = useState('');
  /** 收付款账户（基础信息，REQ-V4-05，与发布页同源字段） */
  const [depositAccount, setDepositAccount] = useState({
    bank: '中国银行重庆渝中支行',
    name: '渝中区国有资本投资运营有限公司',
    no: '1234 5678 9012 3456 789',
  });
  /** 租售方（组织机构选择器） */
  const [orgName, setOrgName] = useState('重庆市渝中区国有资产管理中心');
  const [orgOpen, setOrgOpen] = useState(false);
  /** 附件（标的级，初始 2 个，上传/移除真实增减） */
  const [attaches, setAttaches] = useState<[string, string][]>([
    ['国有资产租赁合同（模板）.pdf', '286 KB'],
    ['资产权属证明扫描件.pdf', '1.4 MB'],
  ]);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelModal, setCancelModal] = useState(false);
  /** 标的面板上报的变更项 */
  const [targetDiffs, setTargetDiffs] = useState<DiffRow[]>([]);
  /** 标的交易设置上报的变更项 */
  const [tradeDiffs, setTradeDiffs] = useState<DiffRow[]>([]);

  const cfg = type ? TYPE_CFG[type] : null;
  const late = type === 'late';

  /* C-93：更正门槛＝该标的均无有效报名、无有效报价（时间是否截止不参与判断） */
  const fixBlocked = hasSignupQuote || (demo ? demo.signupCnt + demo.quoteCnt > 0 : false);

  /* 延期：本类型仅「时间设置」区可改，进入编辑步骤即定位到该区
     （延后一帧执行：App 级「路由切换回到顶部」effect 在子组件 effect 之后运行，会覆盖定位） */
  useEffect(() => {
    if (type !== 'late' || step !== 2) return;
    const timer = window.setTimeout(() => {
      document.getElementById('sec-time')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [type, step]);

  if (sp.get('type') && step === 1 && type && row) setStep(2);

  const gotoStep = (n: number) => {
    if (n === 2 && !row) { message.error('请先选择标的'); return; }
    if (n === 2 && !type) { message.error('请先选择补遗类型'); return; }
    setStep(n);
    window.scrollTo({ top: 0 });
  };

  const publish = () => {
    if (!row) return;
    if (type === 'cancel') { setCancelModal(true); return; }
    if (type === 'late') {
      message.success('延期公告已发布：竞拍任务已同步更新，短信通知已发送给已报名竞买方，变更已写入流转记录');
    } else {
      message.success('补遗公告发布成功，标的信息已更新');
    }
    setTimeout(() => openTab('/admin/project-detail?no=' + row.no), 900);
  };

  /* ---------- 基础信息变更项（与公告原值比对，未修改不出现） ---------- */
  const pageDiffs = useMemo<DiffRow[]>(() => {
    if (!type || !row) return [];
    if (type === 'cancel') {
      return [
        ['标的状态', row.g.status, '作废'],
        ['取消原因', '—', cancelReason || '（未填写）'],
      ];
    }
    const rows: DiffRow[] = [];
    const push = (label: string, before: string | number, after: string | number) => {
      if (String(before) !== String(after)) rows.push([label, String(before), String(after)]);
    };
    if (projectName) push('项目名称', demo?.name || row.name || '', projectName);
    push('是否与租售方一致', '是', reqSame ? '是' : '否');
    if (!reqSame) {
      push('租售方', '重庆市渝中区国有资产管理中心', orgName);
      push('租售方联系人', '李强', rentContact);
      push('租售方联系手机号', '139 8300 2022', rentMobile);
    }
    push('执行方联系人', '张明', execContact);
    push('执行方联系手机号', '138 8300 1021', execMobile);
    push('代理机构', '重庆渝中招标代理有限公司', agent);
    /* 保证金设置（缴纳方式 / 金额 / 开户行账户）已下沉标的信息，在 TargetForm diffs 中上报（D-17） */
    if (rows.length && syncBasic) rows.push(['同步范围', '仅本标的', '同批次其他标的一并同步（REQ-V4-16）']);
    return rows;
  }, [type, row, demo, reqSame, orgName, rentContact, rentMobile, execContact, execMobile, agent, syncBasic, projectName, cancelReason]);

  /* ---------- 变更对照（预览）：基础信息 + 标的交易设置 + 标的信息 上报的实际修改 ---------- */
  const diffRows = useMemo(() => {
    if (!type) return [] as [string, string, string, string][];
    const rows: [string, string, string, string][] = [];
    pageDiffs.forEach((r) => rows.push(['基础信息', r[0], r[1], r[2]]));
    tradeDiffs.forEach((r) => rows.push(['交易设置', r[0], r[1], r[2]]));
    targetDiffs.forEach((r) => rows.push(['标的 ' + demo?.no, r[0], r[1], r[2]]));
    return rows;
  }, [type, pageDiffs, tradeDiffs, targetDiffs, demo]);

  /* ---------- 公告正文摘要：由变更项动态生成 ---------- */
  const pvQuote = useMemo(() => {
    if (!type) return '';
    if (type === 'cancel') {
      return '因' + (cancelReason || '委托方业务调整') + '，现取消本标的，预支付费用将按规则退还。已报名竞买人的报名资格同步失效。';
    }
    if (!diffRows.length) return '本次未产生变更项，请在「填写补遗内容」步骤修改后再发布。';
    const groups: Record<string, string[]> = {};
    diffRows.forEach(([tgt, field, b, a]) => {
      (groups[tgt] = groups[tgt] || []).push(field + '由「' + b + '」调整为「' + a + '」');
    });
    const parts = Object.entries(groups).map(([tgt, items]) => tgt + '：' + items.join('；'));
    return (type === 'late' ? '本次延期调整以下内容，其他内容不变：' : '本次变更以下内容，其他内容不变：') + parts.join('。');
  }, [type, diffRows, cancelReason]);

  /* ---------- 左侧二级锚点导航（与公告发布页一致：标的信息下按竞价方式派生分区项） ---------- */
  const scrollToEl = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    /* 垂直居中基础上再上浮 200px：标题出现在视口中上部，避开顶部应用栏遮挡 */
    const top = rect.top + window.scrollY - window.innerHeight / 2 + rect.height / 2 + 200;
    window.scrollTo({ top, behavior: 'smooth' });
  };
  const navItems: { href: string; label: string; sub?: boolean }[] = [];
  if (cfg?.secs.includes('basic')) navItems.push({ href: 'sec-basic', label: '基础信息（只读）' });
  if (cfg?.secs.includes('target')) {
    navItems.push({ href: 'sec-target', label: late ? '标的信息（仅时间可改）' : '标的信息' });
    navItems.push({ href: 'sec-mode', label: '竞价方式', sub: true });
    navItems.push({ href: 'sec-tbasic', label: '标的基本信息', sub: true });
    navItems.push({ href: 'sec-price', label: bidMode === 'auction' ? '竞价设置' : '价格设置', sub: true });
    navItems.push({ href: 'sec-attach', label: '相关附件', sub: true });
    if (bidMode === 'auction') {
      navItems.push({ href: 'sec-time', label: '报名设置', sub: true });
      if (auctionSub === 'standard') navItems.push({ href: 'sec-bidtime', label: '竞价时间', sub: true });
    } else {
      navItems.push({ href: 'sec-time', label: '报价时间', sub: true });
      navItems.push({ href: 'sec-rule', label: '成交规则', sub: true });
    }
    navItems.push({ href: 'sec-req', label: '竞买要求', sub: true });
    navItems.push({ href: 'sec-deposit', label: '保证金设置', sub: true });
  }
  if (cfg?.secs.includes('cancelReason')) navItems.push({ href: 'sec-cancelReason', label: '取消原因' });

  /* ---------- 步骤 2 编辑视图（步骤 3 时隐藏常驻，保证往返切换编辑不丢失） ---------- */
  const editorView = cfg ? (
    <>
      {/* 流程导航 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 24, padding: '14px 24px', background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 20, fontSize: 13 }}>
        {[1, 2, 3].map((i) => (
          <React.Fragment key={i}>
            {i > 1 && <span style={{ color: '#C9D2E0' }}>→</span>}
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: i <= 2 ? '#1677ff' : 'rgba(0,0,0,.45)', fontWeight: i === 2 ? 500 : 400 }}>
              <span style={{ width: 22, height: 22, borderRadius: '50%', background: i <= 2 ? '#1677ff' : '#f0f2f5', color: i <= 2 ? '#fff' : 'rgba(0,0,0,.45)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11 }}>{i}</span>
              {['选择补遗类型', '填写补遗内容', '预览并发布'][i - 1]}
            </span>
          </React.Fragment>
        ))}
        <div style={{ marginLeft: 'auto', fontSize: 12, color: 'rgba(0,0,0,.45)' }}>标的：{row?.name || '—'}　|　标的编号 {row?.no || '—'}　|　项目编号 {row?.groupNo || '—'}</div>
      </div>

      <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
        {/* 左侧二级锚点导航：与公告发布页一致 */}
        <nav style={{ flex: '0 0 130px', position: 'sticky', top: 16, alignSelf: 'flex-start' }}>
          {navItems.map((item) => (
            <a
              key={item.href}
              href={'#' + item.href}
              onClick={(e) => { e.preventDefault(); scrollToEl(item.href); }}
              style={{ display: 'block', padding: item.sub ? '5px 0 5px 14px' : '8px 0', fontSize: item.sub ? 12 : 13, color: item.sub ? 'rgba(0,0,0,.55)' : 'rgba(0,0,0,.65)' }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <FormArea style={{ flex: 1, minWidth: 0 }}>
          <Alert type="info" showIcon style={{ marginBottom: 16 }} message={<><b>当前类型：{cfg.name}</b>　{cfg.hint}</>} />

          {/* #basic 基础信息（REQ-V4-05 / D-7 / REQ-V4-15）
              2026-11-26 用户裁决：补遗页面禁止修改项目基础信息——所有补遗类型下本区整体只读展示 */}
          <Section id="sec-basic" title="基础信息" show={!!cfg.secs.includes('basic')}
            extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>补遗不允许修改基础信息，本区只读展示</span>}
          >
            <FI label={<>流转方式　<span style={{ fontSize: 11, background: '#f0f2f5', padding: '1px 6px', borderRadius: 3, color: 'rgba(0,0,0,.45)' }}>只读</span></>} required>
              <input style={inputCls(true)} value={row?.g.flow || '资产租赁'} readOnly />
            </FI>
            <FI label="项目名称" required locked>
              <input style={inputCls(true)} value={projectName} readOnly onChange={(e) => setProjectName(e.target.value)} />
            </FI>
            <div style={{ maxWidth: 860 }}>
              <Grid cols={2}>
                <FI label="租售执行方" required>
                  <input style={inputCls(true)} value="重庆市渝中区机关事务管理局" readOnly />
                </FI>
                <FI label="是否与租售方一致" locked>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Switch checked={reqSame} disabled onChange={setReqSame} />
                    <span style={{ fontSize: 14 }}>{reqSame ? '是' : '否'}</span>
                  </div>
                </FI>
              </Grid>
            </div>
            <FI label="执行方联系人" required locked><input style={inputCls(true)} value={execContact} readOnly onChange={(e) => setExecContact(e.target.value)} /></FI>
            <FI label="执行方联系手机号" required locked><input style={inputCls(true)} value={execMobile} readOnly onChange={(e) => setExecMobile(e.target.value)} /></FI>
            {!reqSame && (
              <>
                <FI label="租售方" required locked>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', maxWidth: 420 }}>
                    <input style={{ ...inputCls(true), flex: 1 }} value={orgName} readOnly />
                    <Button className={btnSecondary} disabled onClick={() => setOrgOpen(true)}>选择</Button>
                  </div>
                </FI>
                <FI label="租售方联系人" required locked><input style={inputCls(true)} value={rentContact} readOnly onChange={(e) => setRentContact(e.target.value)} /></FI>
                <FI label="租售方联系手机号" required locked><input style={inputCls(true)} value={rentMobile} readOnly onChange={(e) => setRentMobile(e.target.value)} /></FI>
              </>
            )}
            <FI label="代理机构" required locked>
              <Select style={{ width: 320 }} disabled value={agent} onChange={(v) => setAgent(v)} options={['重庆渝中招标代理有限公司', '重庆市公共资源交易中心'].map((s) => ({ value: s, label: s }))} />
            </FI>
            {/* 是否同步修改同批次其他标的（REQ-V4-16）：基础信息整体只读后该选项失去意义，随裁决一并取消 */}
          </Section>

          {/* #target 标的信息（分区顺序与公告发布页一致，D-18：基本信息 → 竞价方式 → 租赁设置 → 价格
              → 相关附件 → 时间设置 → 成交规则 → 保证金设置 → 竞买要求；交易设置 / 附件 / 保证金均已收入本区） */}
          <Section id="sec-target" title="标的信息" show={!!cfg.secs.includes('target')}
            extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{late ? '仅「报名设置 / 竞价时间」分区可改，其余只读' : '面积等字段可修改；分区顺序与发布页一致'}</span>}
          >
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 16 }}>延期类型下仅时间字段可改，其余字段只读展示。</div>

            {/* 单标的面板：全字段受控（初始＝公告原值），变更项经 onDiff / onTradeDiff 上报页面供变更对照引用 */}
            {demo && (
              <TargetForm
                t={demo}
                late={late}
                isLease={isLease}
                bidMode={bidMode}
                setBidMode={setBidMode}
                auctionSub={auctionSub}
                setAuctionSub={setAuctionSub}
                depositPay={depositPay}
                setDepositPay={setDepositPay}
                depositAccount={depositAccount}
                setDepositAccount={setDepositAccount}
                attaches={attaches}
                setAttaches={setAttaches}
                onDiff={setTargetDiffs}
                onTradeDiff={setTradeDiffs}
              />
            )}
          </Section>

          {/* #cancelReason 取消原因 */}
          <Section id="sec-cancelReason" title="取消原因" show={!!cfg.secs.includes('cancelReason')}>
            <Alert style={{ marginBottom: 16 }} type="warning" showIcon message={<>取消后该标的将<b>作废</b>：退还预支付费用、取消竞拍任务、生成取消公告并写入流转记录。</>} />
            <FI label="取消原因" required full>
              <Input.TextArea rows={3} value={cancelReason} placeholder="请填写取消原因（必填）" onChange={(e) => setCancelReason(e.target.value)} />
            </FI>
          </Section>

        <div style={{ height: 56 }} />
        <StickyActionBar>
          {/* 2026-11-26 用户裁决：上一步 / 暂存使用白底黑字（默认按钮），下一步保持主按钮 */}
          <Button size="large" onClick={() => gotoStep(1)}>上一步</Button>
          <Button size="large" onClick={() => message.success('已暂存（跳过必填校验）')}>暂存</Button>
          <Button size="large" type="primary" onClick={() => gotoStep(3)}>下一步</Button>
        </StickyActionBar>
        </FormArea>
      </div>

      {/* 组织机构选择器 */}
      <OrgPicker
        open={orgOpen}
        title="选择租售方"
        current={orgName}
        onClose={() => setOrgOpen(false)}
        onPick={(n) => { setOrgName(n); setOrgOpen(false); message.success('已选择租售方：' + n); }}
      />
    </>
  ) : null;

  /* ==================== 步骤 1：选择标的 + 类型选择 ==================== */
  const step1View = (
    <>
        {/* 流程导航 */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, padding: '14px 24px', background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 20, fontSize: 13 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#1677ff', fontWeight: 500 }}>
            <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#1677ff', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11 }}>1</span>选择补遗类型
          </span>
          <span style={{ color: '#C9D2E0' }}>→</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(0,0,0,.45)' }}>
            <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#f0f2f5', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11 }}>2</span>填写补遗内容
          </span>
          <span style={{ color: '#C9D2E0' }}>→</span>
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'rgba(0,0,0,.45)' }}>
            <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#f0f2f5', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11 }}>3</span>预览并发布
          </span>
          <div style={{ marginLeft: 'auto', fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
            标的：{row?.name || '未选择'}　|　标的编号 {row?.no || '—'}　|　项目编号 {row?.groupNo || '—'}
          </div>
        </div>

        <Section title="请选择标的" id="panel0" show
          extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>REQ-V4-10：补遗（更正 / 延期 / 取消）仅针对单个标的，每标的一条独立公告（D-4）</span>}
        >
          <Select
            showSearch
            optionFilterProp="label"
            style={{ width: 560 }}
            placeholder="请选择标的（按标的编号 / 名称检索）"
            value={row?.no || undefined}
            onChange={(v) => { setSelNo(v); setType(null); }}
            options={targetRows().map((t) => ({ value: t.no, label: t.no + '　' + t.name }))}
          />
        </Section>

        <Section title="请选择补遗类型" id="panel1" show
          extra={
            <span style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 12, color: '#8A5A0B' }}>
              模拟：
              <label style={{ cursor: 'pointer' }}>
                <input type="checkbox" checked={bidClosed} onChange={(e) => { setBidClosed(e.target.checked); if (e.target.checked) setType(null); }} />
                报价已截止
              </label>
              <label style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={hasSignupQuote}
                  onChange={(e) => { setHasSignupQuote(e.target.checked); if (e.target.checked && type === 'fix') setType(null); }}
                />
                已有报名 / 报价
              </label>
            </span>
          }
        >
          <Alert
            style={{ marginBottom: 16 }}
            type="info"
            showIcon
            message="更正补遗门槛（C-93）：该标的均「无有效报名、无有效报价」时方可发起（含竞价方式 / 竞价模式切换）；报名 / 报价是否已截止不影响判断，已撤回报名与未通过资格预审的报名不计入。"
          />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: 16 }}>
            {[
              {
                k: 'fix' as AddType, t: '更正（变更）',
                d: '修改标的信息（含面积、竞价方式与竞价模式，C-87）；基础信息只读不可修改（2026-11-26 用户裁决）；交易设置已下沉标的（REQ-V4-04），修改仅对本标的生效；流转方式不可调整（INV-06），成交方式由竞价方式自动确定、只读。',
                lock: '已有报名 / 报价，不可更正',
              },
              {
                k: 'late' as AddType, t: '延期',
                d: <>延长本标的的报名 / 报价截止时间，或在线公开竞价（固定期限竞价）的报名审核截止时间与竞价开始时间（竞价结束时间按竞价时长自动重算、只读）。<b>延期仅对本标的生效</b>（REQ-V4-10）；无次数与时长上限；一次补遗只发布<b>一条</b> [延期] 公告。</>,
                lock: '报价已截止，不可延期',
              },
              {
                k: 'cancel' as AddType, t: '取消',
                d: '作废该标的，退还预支付费用。须填写取消原因，提交前二次确认。',
                lock: '报价已截止，不可取消',
              },
            ].map((c) => {
              /* 更正：该标的存在有效报名 / 报价即不可发起（C-93）；延期 / 取消：报价已截止即不可发起 */
              const blocked = c.k === 'fix' ? fixBlocked : bidClosed;
              return (
                <div
                  key={c.k}
                  onClick={() => {
                    if (!row) { message.error('请先选择标的'); return; }
                    if (c.k === 'fix' && fixBlocked) { message.error('该标的已有报名 / 报价，不可发布更正补遗'); return; }
                    if (bidClosed) { message.error('报价已截止，不可提交补遗'); return; }
                    setType(c.k);
                  }}
                  style={{
                    border: '1px solid ' + (type === c.k ? '#1677ff' : '#d9d9d9'),
                    borderRadius: 8, padding: 20, cursor: blocked ? 'not-allowed' : 'pointer',
                    background: type === c.k ? '#e6f4ff' : '#fff', opacity: blocked ? 0.5 : 1, position: 'relative',
                  }}
                >
                  {blocked && <span style={{ position: 'absolute', top: 10, right: 10, background: '#faad14', color: '#fff', fontSize: 11, padding: '1px 6px', borderRadius: 3 }}>{c.lock}</span>}
                  <div style={{ fontSize: 15, fontWeight: 500, marginBottom: 8 }}>{c.t}</div>
                  <div style={{ fontSize: 13, color: 'rgba(0,0,0,.55)', lineHeight: '22px' }}>{c.d}</div>
                </div>
              );
            })}
          </div>
        </Section>

        <div style={{ height: 56 }} />
        <StickyActionBar>
          <Button size="large" className={btnSecondary} onClick={() => openTab('/admin/project-detail' + (row ? '?no=' + row.no : ''))}>取消</Button>
          <Button size="large" type="primary" disabled={!row || !type} onClick={() => gotoStep(2)}>下一步</Button>
        </StickyActionBar>
    </>
  );

  /* ==================== 步骤 3：预览与发布 ==================== */
  const previewView = cfg ? (
    <>
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, padding: '14px 24px', background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 20, fontSize: 13 }}>
          {[1, 2, 3].map((i) => (
            <React.Fragment key={i}>
              {i > 1 && <span style={{ color: '#C9D2E0' }}>→</span>}
              <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: i <= 3 ? '#1677ff' : 'rgba(0,0,0,.45)', fontWeight: i === 3 ? 500 : 400 }}>
                <span style={{ width: 22, height: 22, borderRadius: '50%', background: i <= 3 ? '#1677ff' : '#f0f2f5', color: i <= 3 ? '#fff' : 'rgba(0,0,0,.45)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11 }}>{i}</span>
                {['选择补遗类型', '填写补遗内容', '预览并发布'][i - 1]}
              </span>
            </React.Fragment>
          ))}
          <div style={{ marginLeft: 'auto', fontSize: 12, color: 'rgba(0,0,0,.45)' }}>标的：{row?.name || '—'}　|　标的编号 {row?.no || '—'}　|　项目编号 {row?.groupNo || '—'}</div>
        </div>

        <Alert style={{ marginBottom: 16 }} type="warning" showIcon message="请仔细阅读补遗公告内容，确认无误后发布。" />
        <div style={{ border: '1px dashed #d9d9d9', borderRadius: 8, padding: 24, background: '#fff', marginBottom: 20 }}>
          <div style={{ textAlign: 'center' }}>
            <Tag color={cfg.tagColor} style={{ marginBottom: 12 }}>{cfg.tag}</Tag>
            <div style={{ fontSize: 20, fontWeight: 600 }}>
              {cfg.prefix} {row?.name || '—'}
              {type === 'fix' ? '变更公告' : type === 'late' ? '延期公告' : '取消公告'}
            </div>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 8 }}>
              <span style={{ marginRight: 16 }}>标的编号：{row?.no || '—'}</span>
              <span style={{ marginRight: 16 }}>项目编号：{row?.groupNo || '—'}</span>
              <span style={{ marginRight: 16 }}>发布单位：渝中区国有资本投资运营有限公司</span>
              <span>发布时间：2026-10-09 09:46（预览为当前时间）</span>
            </div>
          </div>
          <div style={{ marginTop: 20 }}>
            <div style={{ fontSize: 15, marginBottom: 12 }}>变更内容摘要</div>
            {diffRows.length ? (
              <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: '#fafafa' }}>
                    <th style={{ textAlign: 'left', padding: '8px 12px', width: 200 }}>标的</th>
                    <th style={{ textAlign: 'left', padding: '8px 12px', width: 180 }}>字段</th>
                    <th style={{ textAlign: 'left', padding: '8px 12px' }}>修改前</th>
                    <th style={{ textAlign: 'left', padding: '8px 12px' }}>修改后</th>
                  </tr>
                </thead>
                <tbody>
                  {diffRows.map((r, i) => (
                    <tr key={i} style={{ borderTop: '1px solid #f0f0f0' }}>
                      <td style={{ padding: '8px 12px' }}>{r[0]}</td>
                      <td style={{ padding: '8px 12px' }}>{r[1]}</td>
                      <td style={{ padding: '8px 12px' }}>{r[2]}</td>
                      <td style={{ padding: '8px 12px', color: type === 'cancel' ? '#ff4d4f' : '#1677ff' }}>{r[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <div style={{ padding: '16px 12px', fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
                本次未修改任何内容，请在「填写补遗内容」步骤修改后再发布。
              </div>
            )}
          </div>
          <div style={{ marginTop: 20 }}>
            <div style={{ fontSize: 15, marginBottom: 12 }}>公告正文（富文本）</div>
            <div style={{ fontSize: 14, lineHeight: '26px' }}>
              <p>现对标的「{row?.name || '—'}」（标的编号 {row?.no || '—'}）公告内容作如下变更，请各潜在竞买人按变更后的内容参与报名及竞价。</p>
              <blockquote style={{ borderLeft: '3px solid #d9d9d9', margin: '8px 0', padding: '4px 12px', color: 'rgba(0,0,0,.55)', whiteSpace: 'pre-wrap' }}>{pvQuote}</blockquote>
              <p>本变更公告为原租售公告不可分割的组成部分，与原公告不一致之处以本公告为准。</p>
            </div>
          </div>
        </div>
        <div style={{ height: 56 }} />
        <StickyActionBar>
          {/* 2026-11-26 用户裁决：上一步使用白底黑字（默认按钮），发布保持主按钮 */}
          <Button size="large" onClick={() => gotoStep(2)}>上一步</Button>
          <Button size="large" type="primary" onClick={publish}>{type === 'cancel' ? '确认取消并发布' : '发布补遗'}</Button>
        </StickyActionBar>

        {/* 取消二次确认 */}
        <Modal
          title="确认取消标的"
          open={cancelModal}
          onCancel={() => setCancelModal(false)}
          footer={[
            <Button key="c" onClick={() => setCancelModal(false)}>我再想想</Button>,
            <Button key="ok" type="primary" danger onClick={() => { setCancelModal(false); message.success('标的已作废，费用退还中，取消公告已生成'); setTimeout(() => navigate('/admin/project-list'), 1000); }}>确认取消标的</Button>,
          ]}
        >
          <Alert type="error" showIcon style={{ marginBottom: 14 }} message="确认要取消该标的吗？取消后预支付费用将退还。" />
          <div style={{ fontSize: 14 }}>该标的将作废，生成取消公告并写入流转记录；该操作不可撤销。</div>
        </Modal>
    </>
  ) : null;

  /* 单树渲染：步骤 1 / 编辑视图 / 预览三个位置固定，编辑视图在所有步骤常驻
     （非编辑步骤 display:none 隐藏），保证往返切换后编辑值与变更项不丢失 */
  return (
    <PageWrap title="补遗">
      {step === 1 && step1View}
      <div style={{ display: step === 2 ? undefined : 'none' }}>{editorView}</div>
      {step === 3 && previewView}
    </PageWrap>
  );
}
