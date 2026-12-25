/* =========================================================
   补遗（类型选择 / 编辑 / 发布三合一）——V4 单标的（REQ-V4-10 / D-4）
   每次补遗只针对一个标的：入口＝标的详情 / 标的列表行 / 资格审核（延期），
   ?no=标的编号 直接锁定；未带参数时步骤 1 先选标的再选类型。
   补遗门槛（C-93 / REQ-34 v4 口径）＝该标的无有效报名、无有效报价——
   不再看报名 / 报价是否已截止，已撤回报名与未通过资格审核的报名不计入。
   页面布局与公告发布页完全一致（2026-11-19 用户裁决）：基础信息区 +
   标的信息区一个卡片（D-18 分区顺序：基本信息 → 竞价方式 → 租赁设置 → 价格 →
   相关附件 → 时间设置 → 成交规则 → 保证金设置 → 竞买要求；交易设置 / 附件 /
   保证金设置均收入标的信息区，REQ-V4-04 / D-17）；
   每标的一条独立公告（D-4），变更公告挂标的（标的详情「相关公告」可见）。
   预览步骤的「变更内容摘要」与公告正文摘要由填写步骤的实际修改动态派生。
   ========================================================= */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Checkbox, Input, InputNumber, Modal, Radio, Select, Switch, Tag } from 'antd';
import styled from 'styled-components';
import { StickyActionBar } from '../../ui';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { message } from 'antd';
import { PageWrap } from '../../ui';
import { openTab } from '../../nav';
import { OrgPicker } from '../org-picker';
import { batches, rules, type BidMode, flowTerms } from '../../domain';
import { btnSecondary, CATEGORIES, ModeCard } from './publish-form';
import { CountdownBidFields, RegCountdownFields, SignupStartFields, TargetImagesFields } from './trade-fields';
import { DateTimeField } from './datetime-fields';
import { QualSettingsModal } from './QualSettingsModal';
import { PriorityTenantFields, type PriorityTenantValue } from './PriorityTenantFields';
import { findTargetRow, STATUS_COLOR, targetRows, type TargetRow } from './project-rows';
import { copySections as buildCopySections, CopyToTargetModal, fieldCopyable, incompatibleDetail, type CopyField, type CopySection, type CopyTargetItem, type ModeInfo } from './copy-to-target';
import { AddendumNoticeTabs, saveAddendumPreviewSnapshot, type AddendumPreviewSnapshot, type PreviewTarget } from './AddendumNoticePreview';

type AddType = 'fix' | 'late' | 'cancel';

/** 变更行：[字段名, 修改前, 修改后] */
type DiffRow = [string, string, string];

const TYPE_CFG: Record<AddType, { name: string; prefix: string; tag: string; tagColor: string; hint: string; secs: string[] }> = {
  fix: {
    name: '更正', prefix: '[变更]', tag: '变更公告', tagColor: 'geekblue',
    hint: '可变更项目级基础信息（变更则为每个标的生成变更公告），也可按标的选项卡逐个修改所选标的信息，支持「从已有标的带入」；仅变更过的标的生成 [变更] 公告；流转方式不可改。',
    secs: ['basic', 'target'],
  },
  late: {
    name: '延期', prefix: '[延期]', tag: '变更公告', tagColor: 'geekblue',
    hint: '可按标的选项卡逐个修改所选标的的时间设置，支持「从已有标的带入」；仅变更过的标的生成 [延期] 公告；标题自动追加 [延期] 前缀。',
    secs: ['basic', 'target'],
  },
  cancel: {
    name: '取消', prefix: '[取消]', tag: '取消公告', tagColor: 'error',
    hint: '可勾选需要取消的标的（不可取消的标的禁止选择并显示原因），录入统一取消原因或逐标的调整；未选择标的不可下一步；提交前二次确认。',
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
      <span style={{ width: 22, height: 22, borderRadius: '50%', background: '#1890ff', color: '#fff', fontSize: 12, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{n}</span>
      {title}
      {extra && <span style={{ marginLeft: 'auto' }}>{extra}</span>}
    </div>
  );
}

function FI({ label, required, full, help, locked, wide, fill, children }: {
  label: React.ReactNode; required?: boolean; full?: boolean; help?: React.ReactNode; locked?: boolean; /** 长内容字段（卡片组 / 富文本 / 图片 / 多列组合 / 资质列表）内容放宽到 720px */ wide?: boolean; /** 内容铺满可用宽度（表格） */ fill?: boolean; children?: React.ReactNode;
}) {
  /* 与公告发布页 FormItem 一致：左标签（固定 160px）+ 右输入（默认 420px，wide 时 720px） */
  return (
    <div style={{ display: 'flex', gridColumn: full ? '1 / -1' : undefined, marginBottom: 12, opacity: locked ? 0.55 : undefined }}>
      <label style={{ flex: '0 0 160px', paddingTop: 5, lineHeight: '22px', color: 'rgba(0,0,0,.65)' }}>
        {required && <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>}
        {label}
      </label>
      {/* minHeight 32 + 垂直居中：让只读文本 / 开关 / 单选与 32px 高的输入框、标签对齐 */}
      <div style={{ flex: 1, minWidth: 0, maxWidth: fill ? undefined : wide ? 720 : 420, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 32 }}>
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
  /** 处置标的的底价 / 限价（演示值） */
  price: string;
  signupCnt: number;
  quoteCnt: number;
}

/** 底价展示值：千分位 + 元 */
function fmtYuan(v: number): string {
  return v.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' 元';
}
/** 推荐加价幅度：底价的 0.1% ~ 3% */
function recBaseOf(total: number): string {
  return Math.floor(total * 0.001) + ' ~ ' + Math.ceil(total * 0.03) + ' 元';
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

const BID_MODE_TEXT: Record<string, string> = { 'one-time': '一次报价', 'auction': '在线竞价' };
/* 2026-11-26 用户裁决：模式标注用完整文案，不用 A/B 内部简称 */
const SUB_MODE_TEXT: Record<string, string> = { standard: '固定期限竞价', countdown: '倒计时竞价（长期挂网）' };
const PRICING_TEXT: Record<string, string> = { perSqmMonth: '按每平方米 / 月', perAreaMonth: '按总面积 / 月' };
const INC_TEXT: Record<string, string> = { none: '不递增', month: '按月递增', year: '按年递增' };
const REVIEW_TEXT: Record<string, string> = { yes: '是', no: '否' };
const QUOTE_MODE_TEXT: Record<string, string> = { pub: '公告发布后即可报价', spec: '指定时间范围内报价' };
const USER_TYPE_TEXT: Record<string, string> = { ent: '仅企业用户', both: '企业用户或个人用户' };

/* 标的面板：单标的渲染一套表单结构，分区顺序与公告发布页完全一致（D-18）：
   ①标的基本信息 → ②竞价方式 → ③租赁设置 → ④价格 → ⑤相关附件 → ⑥时间设置
   → ⑦成交规则（仅一次报价） → ⑧保证金设置 → ⑨竞买要求。
   全字段受控（初始＝公告原值），变更项经 onDiff / onTradeDiff 上报页面，
   供预览步骤动态生成变更对照与公告正文摘要；保证金设置（缴纳方式 / 金额 / 开户行账户）
   与相关附件一并收入本面板（D-17 / REQ-V4-04） */
function TargetForm({ t, late, isLease, bidMode, setBidMode, auctionSub, setAuctionSub, depositPay, setDepositPay, depositAccount, setDepositAccount, attaches, setAttaches, onDiff, onTradeDiff, applyFields }: {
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
  /** 2026-12-24：「应用到所有标的 / 从已有标的带入」把当前标的的变更按字段标签应用到本标的初始值 */
  applyFields?: Record<string, string>;
}) {
  const af = (label: string, fallback: string) => (applyFields && applyFields[label] !== undefined ? applyFields[label] : fallback);
  const ft = flowTerms(isLease ? 'lease' : 'dispose');
  /* —— 竞价方式 / 时间设置 / 成交规则（原独立 TradeForm，随分区并入面板） —— */
  /** 一次报价成交方式：报价最高 / 评分最高（一次报价·评分最高成交） */
  const [winRule, setWinRule] = useState<'price' | 'score'>(af('成交方式', '报价最高') === '评分最高' ? 'score' : 'price');
  const [timeWarn, setTimeWarn] = useState(false);
  const [signupStartMode, setSignupStartMode] = useState('custom');
  const [signupStart, setSignupStart] = useState(af('报名开始时间', '2026-10-01 09:00'));
  const [signupEnd, setSignupEnd] = useState(af('报名截止时间', '2026-10-09 17:00'));
  const [auditEnd, setAuditEnd] = useState(af('报名审核截止时间', '2026-10-10 17:00'));
  const [bidStart, setBidStart] = useState(af('竞价开始时间', '2026-10-12 09:00'));
  const [bidHours, setBidHours] = useState(af('竞价时长', '1 小时 0 分钟').match(/(\d+) 小时/)?.[1] || '1');
  const [bidMinutes, setBidMinutes] = useState(af('竞价时长', '1 小时 0 分钟').match(/(\d+) 分钟/)?.[1] || '0');
  const [countdownB, setCountdownB] = useState(af('报名倒计时', '8'));
  /* 2026-11-26 用户裁决：长期挂网新增资格审核时长 / 延时周期（与发布页同兜底口径） */
  const [auditDuration, setAuditDuration] = useState(af('资格审核时长', '24'));
  const [delayCycle, setDelayCycle] = useState(af('延时周期', '5'));
  const [quoteMode, setQuoteMode] = useState(af('报价时间模式', '公告发布后即可报价') === '指定时间范围内报价' ? 'spec' : 'pub');
  const [quoteStart, setQuoteStart] = useState(af('报价开始时间', '公告发布后') === '公告发布后' ? '2026-10-01 09:00' : af('报价开始时间', '2026-10-01 09:00'));
  const [quoteEnd, setQuoteEnd] = useState(af('报价截止时间', '2026-10-09 17:00'));
  const [minBuyers, setMinBuyers] = useState(af('参与且满足要求' + ft.party + '（不少于）', '3'));
  const [respFile, setRespFile] = useState(af('响应文件', '否') === '是');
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

  const [priorityOn, setPriorityOn] = useState(af('原承租人优先承租权', '未启用') === '启用');
  /* 原承租人录入（2026-12-25 Q8：组织机构选择 + 手动录入，是否在库由系统内部判定） */
  const [prio, setPrio] = useState<PriorityTenantValue>({ inLibrary: false, name: '', cert: '' });
  /* 受控编辑值（初始＝公告原值，或「应用到所有标的 / 从已有标的带入」应用的字段值） */
  const [name, setName] = useState(af('标的名称', t.name));
  const [category, setCategory] = useState(af('标的类别', '商铺/写字楼'));
  const [area, setArea] = useState(af('面积（㎡）', t.area));
  const [addr, setAddr] = useState(af('详细地址', t.addr));
  const [loc, setLoc] = useState(af('所在地', '重庆市 渝中区 解放碑街道').split(' '));
  const [desc, setDesc] = useState(af('标的描述', t.desc));
  /** 已上传标的图片数（上传/移除真实增减） */
  const [imgCount, setImgCount] = useState(0);
  const [leaseMonths, setLeaseMonths] = useState(af('租赁时长', '36'));
  const [freeBefore, setFreeBefore] = useState(af('免租期', '前 0 / 后 1 个月').match(/前 (\d+)/)?.[1] || '0');
  const [freeAfter, setFreeAfter] = useState(af('免租期', '前 0 / 后 1 个月').match(/后 (\d+)/)?.[1] || '1');
  const [rentInc, setRentInc] = useState(af('租金递增', '不递增') === '按月递增' ? 'month' : af('租金递增', '不递增') === '按年递增' ? 'year' : 'none');
  const [pricing, setPricing] = useState(af('月租金计价方式', '按每平方米 / 月') === '按总面积 / 月' ? 'perAreaMonth' : 'perSqmMonth');
  const [limitMonthly, setLimitMonthly] = useState(af('底价（月租金）', t.limitMonthly));
  const [stepPrice, setStepPrice] = useState(af('加价幅度', '500'));
  /** 处置标的：底价 / 限价、评估价 */
  const [salePrice, setSalePrice] = useState(af('底价', t.price));
  const [depositAmt, setDepositAmt] = useState(af(ft.deposit + '金额', '20000'));
  const [depositRequired, setDepositRequired] = useState(af('是否缴纳保证金', '是') !== '否');
  const [userType, setUserType] = useState(af(ft.party + '用户类型要求', '仅企业用户') === '企业用户或个人用户' ? 'both' : 'ent');
  const [saleReq, setSaleReq] = useState(af('其他' + ft.party + '要求', '需具备合法经营资质，不接受联合体报名。'));
  /** 必传资质上传要求 */
  const [quals, setQuals] = useState<string[]>(af('必传资质上传要求', '营业执照副本扫描件').split('、').filter(Boolean));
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
    push('竞价方式', '在线竞价', rules.modeText(bidMode, winRule));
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
    push('资格审核时长', '24', auditDuration, ' 小时');
    push('延时周期', '5', delayCycle, ' 分钟');
    push('报价时间模式', '公告发布后即可报价', quoteMode === 'pub' ? '公告发布后即可报价' : '指定时间范围内报价');
    push('报价开始时间', '公告发布后', quoteMode === 'pub' ? '公告发布后' : quoteStart);
    push('报价截止时间', '2026-10-09 17:00', quoteEnd);
    push('参与且满足要求' + ft.party + '（不少于）', '3', minBuyers, ' 家');
    push('响应文件', '否', respFile ? '是' : '否');
    return rows;
  }, [bidMode, winRule, auctionSub, signupStartMode, signupStart, signupEnd, auditEnd, bidStart, bidEnd, bidHours, bidMinutes, countdownB, auditDuration, delayCycle, quoteMode, quoteStart, quoteEnd, minBuyers, respFile, ft.party]);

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
      push('底价（月租金）', t.limitMonthly, limitMonthly, pricing === 'perSqmMonth' ? ' 元/平方米/月' : ' 元/月');
    }
    if (isAuction) push('加价幅度', '500', stepPrice, ' 元');
    if (!isLease) {
      push('底价', t.price, salePrice, ' 元');
    }
    push(ft.party + '用户类型要求', '仅企业用户', USER_TYPE_TEXT[userType]);
    push('其他' + ft.party + '要求', '需具备合法经营资质，不接受联合体报名。', saleReq);
    push('必传资质上传要求', '营业执照副本扫描件', quals.join('、') || '（无）');
    push('原承租人优先承租权', '未启用', priorityOn ? '启用' : '未启用');
    if (priorityOn) push('原承租人', '—', prio.name || '（待录入）');
    push('是否缴纳保证金', '是', depositRequired ? '是' : '否');
    if (depositRequired) {
      push(ft.deposit + '金额', '20000', depositAmt, ' 元');
      /* 保证金设置（D-17：整体下沉标的信息，逐标的设置） */
      push(ft.deposit + '缴纳方式', '电子保函（推荐）', depositPay);
      push('开户行', '中国银行重庆渝中支行', depositAccount.bank);
      push('账户名', '渝中区国有资本投资运营有限公司', depositAccount.name);
      push('账号', '1234 5678 9012 3456 789', depositAccount.no);
    }
    return rows;
  }, [t, isLease, isAuction, name, category, area, addr, loc, desc, imgCount, leaseMonths, freeBefore, freeAfter, rentInc, pricing, limitMonthly, stepPrice, salePrice, depositRequired, depositAmt, userType, saleReq, quals, priorityOn, prio, depositPay, depositAccount]);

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
            title={'一次报价（' + (winRule === 'score' ? '综合评审' : '价高者得') + '）'}
            desc={winRule === 'score'
              ? '参与主体须在指定报价时段内提交有效报价，成交原则为综合评审得分最高者得。'
              : '参与主体须在指定报价时段内提交有效报价，成交原则为价高者得。'}
            active={bidMode === 'one-time'}
            disabled={late}
            onClick={() => switchMode('one-time')}
          />
          <ModeCard
            title="在线竞价"
            desc={ft.party + '报名审核通过后进入竞拍大厅，多轮实时公开竞价，当前最高价对所有' + ft.party + '可见。'}
            active={bidMode === 'auction'}
            disabled={late}
            onClick={() => switchMode('auction')}
          />
        </div>
      </FI>
      {!isAuction && (
        <FI label="成交方式" required wide locked={late} help="评分最高启用后，评审环节与响应文件必传自动开启且不可关闭（方式名称显示为一次报价（综合评审））">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
            <ModeCard
              title="报价最高"
              desc={'价高者得：报价最高且满足成交条件的' + ft.party + '成交（方式名称：一次报价（价高者得））。'}
              active={(winRule || 'price') === 'price'}
              disabled={late}
              onClick={() => setWinRule('price')}
            />
            <ModeCard
              title="评分最高"
              desc="评审综合得分最高者成交（方式名称：一次报价（综合评审））；启用后评审环节与响应文件必传自动开启且不可关闭。"
              active={winRule === 'score'}
              disabled={late}
              onClick={() => { setWinRule('score'); setRespFile(true); }}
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
          <FI label="成交原则"><div style={{ fontSize: 14, lineHeight: '22px' }}>至少一人报名一人出价，且满足成交条件；报价最高成为成交方</div></FI>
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
      <FI label="标的描述" required wide locked={late}>
        <Input.TextArea style={{ minHeight: 120 }} value={desc} disabled={late} onChange={(e) => setDesc(e.target.value)} />
      </FI>
      {/* 标的图片（2026-11-26 用户裁决：与发布页共用单源 trade-fields.tsx，样式统一） */}
      <TargetImagesFields
        count={imgCount}
        disabled={late}
        onChange={(n) => setImgCount(Math.max(0, Math.min(10, n)))}
        help="单张 ≤5MB、最多 10 张，支持 JPG / PNG"
      />

      {/* ③ 竞价设置（在线竞价）/ 价格设置（一次报价）；资产租赁的租赁设置字段并入本分区 */}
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
          <FI label="月租金计价方式" locked={late} help="切换后下方「底价（月租金）」单位与底价公式同步变化，须重新录入">
            <Radio.Group disabled={late} value={pricing} onChange={(e) => setPricing(e.target.value)}>
              <Radio value="perSqmMonth">按每平方米 / 月</Radio>
              <Radio value="perAreaMonth">按总面积（{t.area} 平方米）/ 月</Radio>
            </Radio.Group>
          </FI>
          <FI label="底价（月租金）" required locked={late}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320 }}>
              <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} type="number" value={limitMonthly} readOnly={late} onChange={(e) => setLimitMonthly(e.target.value)} />
              <span style={unitCls}>{pricing === 'perSqmMonth' ? '元 / 平方米 / 月' : '元 / 月'}</span>
            </div>
          </FI>
          <FI label="底价（总价）" required help="按底价公式自动计算：租赁面积 × 租赁时长 × 底价（月租金）">
            <div style={{ fontSize: 14 }}>{t.limitTotal}</div>
          </FI>
        </>
      )}
      {isAuction && (
        <>
          {!isLease && (
            <FI label="底价" required locked={late}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320 }}>
                <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} type="number" value={salePrice} readOnly={late} onChange={(e) => setSalePrice(e.target.value)} />
                <span style={unitCls}>元</span>
              </div>
            </FI>
          )}
          <FI label="加价幅度" locked={late} help="每次出价须比当前最高价高出此金额；单次涨幅须为加价幅度的整数（1~9）倍">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
              <input style={inputCls(late)} type="number" value={stepPrice} readOnly={late} onChange={(e) => setStepPrice(e.target.value)} /><span style={unitCls}>元</span>
            </div>
          </FI>
          <FI
            label="推荐加价幅度"
            help={'加价幅度说明：1.' + ft.party + '单次报价涨幅须为加价幅度的整数（1~9）倍；2.为提升报价效率，引入充分竞争，建议加价幅度设置为底价的0.1%~3%'}
          >
            <div style={{ fontSize: 14 }}>{isLease ? t.recBase : recBaseOf(Number(salePrice) || 0)}</div>
          </FI>
        </>
      )}
      {!isLease && (
        <>
          {!isAuction && (
            <FI label="底价" required locked={late}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320 }}>
                <input style={{ ...inputCls(late), flex: 1, minWidth: 0 }} type="number" value={salePrice} readOnly={late} onChange={(e) => setSalePrice(e.target.value)} />
                <span style={unitCls}>元</span>
              </div>
            </FI>
          )}
        </>
      )}

      {/* ⑤/⑥ 报名设置与竞价时间（在线竞价）／⑤ 报价时间（一次报价）；延期类型下时间字段可改 */}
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
                before={signupEnd}
                onChange={(p) => {
                  if (p.signupStartMode !== undefined) setSignupStartMode(p.signupStartMode);
                  if (p.signupStart !== undefined) { setSignupStart(fromLocal(p.signupStart)); setTimeWarn(true); }
                }}
              />
              <FI label="报名截止时间" required locked={late} help="已有报名时调整须给出确认提示">
                <DateTimeField value={signupEnd} after={signupStart} before={auditEnd} title="须晚于报名开始时间" onChange={(v) => { setSignupEnd(v); setTimeWarn(true); }} />
              </FI>
              <FI label="报名审核起止时间" wide locked={late} help="审核开始＝报名截止（自动带入，只读）；审核截止可改，须晚于报名截止">
                <div style={{ display: 'flex', gap: 8 }}>
                  {/* 审核开始＝报名截止（自动带入，只读展示） */}
                  <DateTimeField value={signupEnd} disabled />
                  <DateTimeField value={auditEnd} after={signupEnd} before={bidStart} onChange={(v) => { setAuditEnd(v); setTimeWarn(true); }} />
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
            /* 倒计时竞价〔长期挂网〕：报名开始时间与固定期限一致 + 报名倒计时 + 资格审核时长（共用单源） */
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
                <DateTimeField value={bidStart} after={auditEnd} hourRange={['9:00', '18:00']} title="可选范围 9:00~18:00" onChange={(v) => { setBidStart(v); setTimeWarn(true); }} />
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
              <DateTimeField value={quoteStart} before={quoteEnd} title="须早于报价截止时间" onChange={(v) => { setQuoteStart(v); setTimeWarn(true); }} />
            ) : (
              <Input style={{ maxWidth: 260 }} value="公告发布后" disabled />
            )}
          </FI>
          <FI label="报价截止时间" required locked={late} help="已有报名 / 报价时调整须给出确认提示">
            <DateTimeField value={quoteEnd} after={quoteStart} title="须晚于报价开始时间" onChange={(v) => { setQuoteEnd(v); setTimeWarn(true); }} />
          </FI>
          <Alert type="info" showIcon style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }} message={<>建议公示期不少于 <b>7 日</b>；报价截止到点自动截止。</>} />
        </>
      )}
      {timeWarn && (
        <Alert type="warning" showIcon style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }} message={<>已产生报名 / 报价记录，修改时间将影响已报名 / 报价用户。</>} />
      )}

      {/* ⑥ 成交规则（仅一次报价；编号随分区动态顺延） */}
      {!isAuction && (
        <>
          <FsTitle n={nRule} id="sec-rule" title="成交规则" extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>报价截止后判定</span>} />
          <FI label="参与且满足要求竞租方/竞买方（不少于）" required locked={late} help="报价截止后逐标的判定，不足则本标的自动废标">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 200 }}>
              <InputNumber min={1} style={{ flex: 1 }} value={Number(minBuyers)} disabled={late} onChange={(v) => setMinBuyers(String(Number(v) || 1))} />
              <span style={unitCls}>家</span>
            </div>
          </FI>
          <FI label="响应文件" locked={late}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Switch disabled={late || winRule === 'score'} checked={winRule === 'score' ? true : respFile} onChange={setRespFile} /><span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{winRule === 'score' ? '综合评审强制必传' : '默认否'}</span>
            </div>
          </FI>
          <FI label="成交方式">
            <div style={{ fontSize: 14 }}>{rules.winRule(bidMode, winRule)}</div>
          </FI>
        </>
      )}

      {/* ⑦ 竞租方 / 竞租方/竞买方要求（保证金设置独立分区，在其后） */}
      <FsTitle n={nReq} title={ft.party + '要求'} id="sec-req" />
      <FI label={ft.party + '用户类型要求'} required locked={late}>
        <Radio.Group disabled={late} value={userType} onChange={(e) => setUserType(e.target.value)}>
          <Radio value="ent">仅企业用户</Radio>
          <Radio value="both">企业用户或个人用户</Radio>
        </Radio.Group>
      </FI>
      <FI label="必传资质上传要求" wide locked={late}>
        <div style={{ fontSize: 13, lineHeight: '28px' }}>
          {quals.length ? (
            quals.map((q, i) => (
              <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '5px 0' }}>
                <span style={{ flex: 1 }}>{q}</span>
                <Button type="primary" size="small" disabled={late} onClick={() => setQualOpen(true)}>
                  编辑
                </Button>
                <Button
                  className="btn-danger-tint"
                  size="small"
                  disabled={late}
                  onClick={() => { setQuals((list) => list.filter((_, j) => j !== i)); message.success('已移除资质要求'); }}
                >
                  移除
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
      <FI label="原承租人优先承租权" locked={late} help="＝是时须填写原承租人；同等条件下优先承租">
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Switch checked={priorityOn} disabled={late} onChange={(v) => setPriorityOn(v)} />
          <span style={{ fontSize: 14 }}>{priorityOn ? '启用' : '未启用'}</span>
        </div>
      </FI>
      {/* 2026-11-23 C-97：在线竞价亦可启用（竞拍大厅侧原承租人按最高价等价出价，另一服务实施）；录入与公告发布页共用组件全量对齐（C-86） */}
      {priorityOn && (
        <PriorityTenantFields
          buyerType={userType === 'both' ? 'both' : 'enterprise'}
          disabled={late}
          value={prio}
          onChange={setPrio}
        />
      )}
      <FI label={'其他' + ft.party + '要求'} locked={late}>
        <Input.TextArea rows={2} value={saleReq} disabled={late} onChange={(e) => setSaleReq(e.target.value)} />
      </FI>
      <Alert type="info" showIcon style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }} message={<>在线竞价亦可启用原承租人优先承租权（竞拍大厅中原承租人按当前最高价等价出价、不加价）；一次报价（含综合评审）标的在更正中可变更该设置。</>} />

      {/* ⑧ 竞租 / 竞买保证金（2026-12-25 Q6 / Q12） */}
      <FsTitle n={nDeposit} title={ft.deposit} id="sec-deposit" />
      <FI label="是否缴纳保证金" required locked={late}>
        <Radio.Group disabled={late} value={depositRequired ? 'yes' : 'no'} onChange={(e) => setDepositRequired(e.target.value === 'yes')}>
          <Radio value="yes">是</Radio>
          <Radio value="no">否</Radio>
        </Radio.Group>
      </FI>
      {depositRequired && (
        <>
          <FI label={ft.deposit + '缴纳方式'} required locked={late}>
            <Radio.Group disabled={late} value={depositPay} onChange={(e) => setDepositPay(e.target.value)}>
              <Radio value="电子保函（推荐）">电子保函（推荐）</Radio>
              <Radio value="转账">转账</Radio>
              <Radio value="以上全部方式">以上全部方式</Radio>
            </Radio.Group>
          </FI>
          <FI label={ft.deposit + '金额'} required locked={late}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
              <input style={inputCls(late)} type="number" value={depositAmt} readOnly={late} onChange={(e) => setDepositAmt(e.target.value)} /><span style={unitCls}>元</span>
            </div>
          </FI>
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

      {/* 相关附件（2026-12-25 Q8：附件分区放页面最后） */}
      <FsTitle n={nDeposit + 1} title="相关附件" id="sec-attach" />
      <FI label="相关附件" wide locked={late} help="单个 ≤20MB">
        <div style={{ fontSize: 13, lineHeight: '30px' }}>
          {attaches.length ? (
            attaches.map(([n, sz], i) => (
              <div key={n}>
                {n}　<span style={{ color: 'rgba(0,0,0,.45)' }}>{sz}</span>　
                <a
                  style={{ color: '#1890ff' }}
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
        <Button type="primary" style={{ marginTop: 8, alignSelf: 'flex-start' }} disabled={late} onClick={() => setAttaches((list) => [...list, [(late ? '延期附件-' : '更正附件-') + (list.length + 1) + '.pdf', '520 KB']])}>＋ 上传附件</Button>
      </FI>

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
        <p style={{ color: 'rgba(0,0,0,.65)' }}>切换须满足更正门槛：该标的「无有效报名、无有效报价」，报名 / 报价是否已截止不影响判断。</p>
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

/** 2026-12-24：由当前标的变更字段构建字段级复制分区（与公告发布页共用 copySections 口径，2026-12-25 按流转方式动态术语） */
function copySectionsForDiffs(srcFields: Record<string, string>, flowMode: 'lease' | 'dispose'): {
  sections: CopySection[];
  labelByKey: Map<string, string>;
} {
  const labelByKey = new Map<string, string>();
  const matched = new Set<string>();
  const sections: CopySection[] = buildCopySections(flowMode).map((s) => ({
    ...s,
    fields: s.fields.filter((f) => {
      const label = [f.label, ...(f.aliases || [])].find((l) => srcFields[l] !== undefined);
      if (!label) return false;
      labelByKey.set(f.key, label);
      matched.add(label);
      return true;
    }),
  })).filter((s) => s.fields.length > 0);
  const extra = Object.keys(srcFields).filter((k) => !matched.has(k));
  if (extra.length) {
    sections.push({
      key: 'other',
      label: '其他变更字段',
      fields: extra.map((label): CopyField => {
        labelByKey.set(label, label);
        return { key: label, label, scope: 'all' };
      }),
    });
  }
  return { sections, labelByKey };
}

/** 由标的行取竞价方式/竞价模式（域名与发布页同源） */
function modeOfRow(r: TargetRow): ModeInfo {
  const bt = batches.list()[r.g.pIdx]?.targets?.[r.tIdx];
  return {
    mode: bt?.mode === 'one-time' ? 'one-time' : 'auction',
    auctionSubMode: bt?.auctionSubMode,
    winRule: bt?.winRule,
  };
}

/** 取消禁选原因（按标的当前环节派生）：一次报价已开标 / 在线竞价已开始竞拍 */
function cancelBlockReason(r: TargetRow): string | null {
  const st = r.status;
  if (String(r.g.bid).indexOf('一次报价') >= 0) {
    if (['待评审', '待确认开标结果', '待发布结果', '已发布结果公告'].includes(st)) {
      return '一次报价标的已开标（价格已公开），不可取消';
    }
  } else if (['竞价中', '待确认竞价结果', '竞拍结束', '已发布结果公告'].includes(st)) {
    return '在线竞价标的已开始竞拍，不可取消';
  }
  return null;
}

/** 标的选择表格：更正/延期步骤 1 与取消页「选择取消标的」共用；取消页传 reasonValue/onReasonChange 显示末列取消原因 */
function TargetSelectTable({ rows, selectedNos, onChange, disabledReason, selectableNos, reasonValue, onReasonChange }: {
  rows: TargetRow[];
  selectedNos: string[];
  onChange: (nos: string[]) => void;
  disabledReason?: (r: TargetRow) => string | null;
  selectableNos?: string[];
  reasonValue?: (r: TargetRow) => string;
  onReasonChange?: (no: string, v: string) => void;
}) {
  const selectable = selectableNos || rows.filter((r) => !disabledReason?.(r)).map((r) => r.no);
  const checkedCount = selectable.filter((no) => selectedNos.includes(no)).length;
  const allChecked = selectable.length > 0 && checkedCount === selectable.length;
  const toggle = (no: string, checked: boolean) =>
    onChange(checked ? Array.from(new Set([...selectedNos, no])) : selectedNos.filter((x) => x !== no));
  return (
    <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse', border: '1px solid #f0f0f0' }}>
      <thead>
        <tr style={{ background: '#fafafa', color: 'rgba(0,0,0,.65)' }}>
          <th style={{ textAlign: 'left', padding: '10px 12px', width: 56 }}>
            <Checkbox
              indeterminate={checkedCount > 0 && !allChecked}
              checked={allChecked}
              disabled={!selectable.length}
              onChange={(e) => onChange(e.target.checked ? selectable : [])}
            />
          </th>
          <th style={{ textAlign: 'left', padding: '10px 12px', width: 170 }}>标的编号</th>
          <th style={{ textAlign: 'left', padding: '10px 12px' }}>标的名称</th>
          <th style={{ textAlign: 'left', padding: '10px 12px', width: 130 }}>竞价方式</th>
          <th style={{ textAlign: 'left', padding: '10px 12px', width: 280 }}>当前状态</th>
          {reasonValue && <th style={{ textAlign: 'left', padding: '10px 12px', width: 240 }}>取消原因</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const reason = disabledReason?.(r) || null;
          const checked = selectedNos.includes(r.no);
          return (
            <tr
              key={r.no}
              onClick={(e) => {
                /* 2026-12-25 用户裁决：点击「当前状态」「取消原因」列（含输入框，含禁用态/拖选）不影响标的选中状态 */
                if ((e.target as HTMLElement).closest('[data-col="status"], [data-col="reason"], input, textarea, button, a, label')) return;
                if (!reason) toggle(r.no, !checked);
              }}
              style={{ borderTop: '1px solid #f0f0f0', cursor: reason ? 'not-allowed' : 'pointer', background: checked ? '#e6f7ff' : '#fff' }}
            >
              <td style={{ padding: '10px 12px' }} onClick={(e) => e.stopPropagation()}>
                <Checkbox disabled={!!reason} checked={checked} onChange={(e) => toggle(r.no, e.target.checked)} />
              </td>
              <td style={{ padding: '10px 12px', color: 'rgba(0,0,0,.65)' }}>{r.no}</td>
              <td style={{ padding: '10px 12px' }}>{r.name}</td>
              <td style={{ padding: '10px 12px', color: 'rgba(0,0,0,.65)' }}>{r.g.bid}</td>
              <td data-col="status" style={{ padding: '10px 12px' }} onClick={(e) => e.stopPropagation()}>
                {reason ? <span style={{ color: '#ff4d4f' }}>{reason}</span> : <Tag color={STATUS_COLOR[r.statusCls]}>{r.status}</Tag>}
              </td>
              {reasonValue && (
                <td data-col="reason" style={{ padding: '10px 12px' }} onClick={(e) => e.stopPropagation()}>
                  <Input
                    size="small"
                    disabled={!!reason || !selectedNos.includes(r.no)}
                    value={reasonValue(r)}
                    placeholder={reason ? '不可取消' : !selectedNos.includes(r.no) ? '勾选后可填写' : '请填写取消原因'}
                    onChange={(e) => onReasonChange?.(r.no, e.target.value)}
                  />
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

type TargetDiffs = { target: DiffRow[]; trade: DiffRow[] };

/** 由标的所属分组编号取批次级项目名称（DemoRow 不含该字段） */
const projectNameOf = (r?: TargetRow) => {
  if (!r) return '';
  const p = batches.list().find((x) => x.groupNo === r.groupNo);
  return p?.projectName || '';
};

export function AddendumPage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  /** 入口来源：target＝标的列表/标的详情进入（默认仅当前标的）；project＝项目列表进入（默认全部标的） */
  const from = sp.get('from') === 'target' ? 'target' : 'project';
  const initType = (sp.get('type') as AddType) || null;
  const initNo = sp.get('no') || sp.get('target') || '';
  const allRows = useMemo(() => targetRows(), []);
  /** 本批次标的集合：由 ?no= 定位所属批次，未带参数取全部 */
  const batchRows = useMemo(() => {
    const g = initNo ? findTargetRow(initNo)?.g : null;
    return g ? allRows.filter((r) => r.g.pIdx === g.pIdx) : allRows;
  }, [allRows, initNo]);

  /** 可取消标的：一次报价已开标 / 在线竞价已开始竞拍的标的禁止取消 */
  const cancellableNos = useMemo(
    () => batchRows.filter((r) => !cancelBlockReason(r)).map((r) => r.no),
    [batchRows],
  );
  /** 更正/延期进入编辑的标的：标的列表默认当前标的，项目列表默认不选；单标的直接选中 */
  const [pickedNos, setPickedNos] = useState<string[]>(() =>
    batchRows.length === 1 ? [batchRows[0].no] : from === 'target' && initNo ? [initNo] : [],
  );
  const [selNo, setSelNo] = useState(initNo || pickedNos[0] || batchRows[0]?.no || '');
  /** 取消直达编辑页；更正/延期多标的先选标的，仅 1 个标的直达编辑页 */
  const [step, setStep] = useState(() =>
    !initType || (initType !== 'cancel' && batchRows.length > 1) ? 1 : 2,
  );
  const [type, setType] = useState<AddType | null>(initType);
  /** 取消类型：勾选的标的（单标的默认该标的；标的列表默认当前标的；
      2026-12-25 用户裁决：从项目列表进入多标的时不再默认全选，须自行勾选） */
  const [cancelNos, setCancelNos] = useState<string[]>(() =>
    batchRows.length === 1 ? batchRows.map((r) => r.no)
      : from === 'target' && initNo ? (cancellableNos.includes(initNo) ? [initNo] : [])
      : [],
  );
  /** 取消原因：统一原因 + 逐标的自定义原因（留空则沿用统一原因） */
  const [cancelReason, setCancelReason] = useState('');
  const [cancelReasons, setCancelReasons] = useState<Record<string, string>>({});
  const [cancelModal, setCancelModal] = useState(false);

  /* 记忆化：targetRows() 每次调用都构造新数组/新行对象，若每渲染重建 row，
     demo→TargetForm diffs→onDiff 上报 会形成 setState 环（Maximum update depth exceeded） */
  const row = useMemo(() => findTargetRow(selNo), [selNo]);
  const demo = useMemo(() => (row ? demoFor(row) : null), [row]);

  /* 项目级基础信息编辑值（2026-12-24 用户裁决：补遗更正可变更项目级基础信息，变更则为每个标的生成补遗公告） */
  const [reqSame, setReqSame] = useState(true);
  const [execContact, setExecContact] = useState('张明');
  const [execMobile, setExecMobile] = useState('138 8300 1021');
  const [rentContact, setRentContact] = useState('李强');
  const [rentMobile, setRentMobile] = useState('139 8300 2022');
  const [bidMode, setBidMode] = useState<BidMode>('auction');
  const [auctionSub, setAuctionSub] = useState<'standard' | 'countdown'>('standard');
  useEffect(() => {
    if (demo) { setBidMode(demo.mode); setAuctionSub('standard'); }
  }, [demo]);
  const isLease = row ? String(row.g.flow) !== '资产处置' : true;
  const flowMode: 'lease' | 'dispose' = isLease ? 'lease' : 'dispose';
  const ft = flowTerms(flowMode);
  const orgTerms = ft;
  const [agent, setAgent] = useState('重庆渝中租售代理有限公司');
  const [depositPay, setDepositPay] = useState('电子保函（推荐）');
  /* 2026-12-25 用户裁决：更正 / 延期页面回显当前项目名称（原初始为空未显示）——
     更正类型可在此基础上修改，延期类型只读展示；切换标的批次时同步为该批次项目名称 */
  const curProjectName = projectNameOf(row);
  const [projectName, setProjectName] = useState(curProjectName);
  useEffect(() => {
    setProjectName(curProjectName);
  }, [curProjectName]);
  const [depositAccount, setDepositAccount] = useState({
    bank: '中国银行重庆渝中支行',
    name: '渝中区国有资本投资运营有限公司',
    no: '1234 5678 9012 3456 789',
  });
  const [orgName, setOrgName] = useState('重庆市渝中区国有资产管理中心');
  const [orgOpen, setOrgOpen] = useState(false);
  const [attaches, setAttaches] = useState<[string, string][]>([
    ['国有资产租赁合同（模板）.pdf', '286 KB'],
    ['资产权属证明扫描件.pdf', '1.4 MB'],
  ]);

  /** 每个标的的变更项（key＝标的编号），由 TargetForm 上报；切换标的后保留 */
  const [diffsByTarget, setDiffsByTarget] = useState<Record<string, TargetDiffs>>({});
  const selNoRef = useRef(selNo);
  selNoRef.current = selNo;
  const handleTargetDiff = useCallback((rows: DiffRow[]) => {
    const key = selNoRef.current;
    setDiffsByTarget((prev) => {
      const old = prev[key] || { target: [], trade: [] };
      if (old.target.length === rows.length && old.target.every((r, i) => r.join('|') === rows[i].join('|'))) return prev;
      return { ...prev, [key]: { ...old, target: rows } };
    });
  }, []);
  const handleTradeDiff = useCallback((rows: DiffRow[]) => {
    const key = selNoRef.current;
    setDiffsByTarget((prev) => {
      const old = prev[key] || { target: [], trade: [] };
      if (old.trade.length === rows.length && old.trade.every((r, i) => r.join('|') === rows[i].join('|'))) return prev;
      return { ...prev, [key]: { ...old, trade: rows } };
    });
  }, []);
  /** 从已有标的带入：key＝标的编号 → 字段标签→新值 */
  const [applyByTarget, setApplyByTarget] = useState<Record<string, Record<string, string>>>({});
  const [applyVersion, setApplyVersion] = useState(0);
  const [copyToOpen, setCopyToOpen] = useState(false);
  const [copyTargetNos, setCopyTargetNos] = useState<string[]>([]);
  const [copyFields, setCopyFields] = useState<string[]>([]);
  const applyFields = applyByTarget[selNo];

  const cfg = type ? TYPE_CFG[type] : null;
  const late = type === 'late';
  /** 2026-12-25 用户裁决：取消页仅 2 个步骤（填写取消内容 → 预览并发布；标的选择与取消原因在编辑区内完成）；
      更正 / 延期仍 3 步（选择标的 → 填写{类型}内容 → 预览并发布） */
  const stepNames = type === 'cancel'
    ? ['填写取消内容', '预览并发布']
    : ['选择标的', '填写' + (cfg ? cfg.name : '更正') + '内容', '预览并发布'];
  /** 步骤条当前序号：取消编辑 step=2 对应第 1 步、预览 step=3 对应第 2 步 */
  const stepCur = type === 'cancel' ? step - 1 : step;
  /** 更正/延期页面只显示用户选择的标的；取消页显示全部标的供勾选并标示禁选原因 */
  const editRows = useMemo(
    () => (type === 'cancel' ? batchRows : batchRows.filter((r) => pickedNos.includes(r.no))),
    [type, batchRows, pickedNos],
  );

  /* 延期：进入编辑步骤即定位到「时间设置」区 */
  useEffect(() => {
    if (type !== 'late' || step !== 2) return;
    const timer = window.setTimeout(() => {
      document.getElementById('sec-time')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [type, step]);

  /* ---------- 将生成公告的标的 ---------- */
  const pageDiffs = useMemo<DiffRow[]>(() => {
    if (!type || type === 'cancel') return [];
    const rows: DiffRow[] = [];
    const push = (label: string, before: string | number, after: string | number) => {
      if (String(before) !== String(after)) rows.push([label, String(before), String(after)]);
    };
    if (projectName) push('项目名称', projectNameOf(row) || '（未填）', projectName);
    push('是否与' + orgTerms.lessor + '一致', '是', reqSame ? '是' : '否');
    if (!reqSame) {
      push(orgTerms.lessor, '重庆市渝中区国有资产管理中心', orgName);
      push(orgTerms.lessor + '联系人', '李强', rentContact);
      push(orgTerms.lessor + '联系手机号', '139 8300 2022', rentMobile);
    }
    push('受托方联系人', '张明', execContact);
    push('受托方联系手机号', '138 8300 1021', execMobile);
    push('代理机构', '重庆渝中租售代理有限公司', agent);
    return rows;
  }, [type, row, demo, reqSame, orgName, rentContact, rentMobile, execContact, execMobile, agent, projectName]);
  const basicChanged = pageDiffs.length > 0;
  const targetChangedNos = useMemo(
    () => editRows.filter((r) => {
      const d = diffsByTarget[r.no];
      return !!d && (d.target.length > 0 || d.trade.length > 0);
    }).map((r) => r.no),
    [editRows, diffsByTarget],
  );
  /** 项目级基础信息变更→全批次生成公告；仅标的信息变更→只为选中标的中实际变更的标的生成 */
  const affectedNos = useMemo(() => {
    if (type === 'cancel') return cancelNos;
    return basicChanged ? batchRows.map((r) => r.no) : targetChangedNos;
  }, [type, basicChanged, batchRows, targetChangedNos, cancelNos]);

  const curDiffs = (no: string): DiffRow[] => {
    if (type === 'cancel') {
      const reason = cancelReasons[no] || cancelReason || '（未填写）';
      const r = findTargetRow(no);
      return [['标的状态', r?.g.status || '已发布需求公告', '作废'], ['取消原因', '—', reason]];
    }
    const d = diffsByTarget[no] || { target: [], trade: [] };
    const rows: DiffRow[] = [];
    if (basicChanged) pageDiffs.forEach((x) => rows.push(['基础信息·' + x[0], x[1], x[2]]));
    d.trade.forEach((x) => rows.push(['交易设置·' + x[0], x[1], x[2]]));
    d.target.forEach((x) => rows.push(['标的信息·' + x[0], x[1], x[2]]));
    return rows;
  };

  /** 取消标的勾选变化（2026-12-25 用户裁决：未勾选行不同步统一取消原因；
      勾选时把统一原因带入该标的取消原因框，框内已有内容不覆盖；取消勾选保留已填内容） */
  const changeCancelNos = (nos: string[]) => {
    const added = nos.filter((no) => !cancelNos.includes(no));
    setCancelNos(nos);
    if (!added.length) return;
    setCancelReasons((prev) => {
      const next = { ...prev };
      added.forEach((no) => {
        if (!(next[no] || '').trim()) next[no] = cancelReason;
      });
      return next;
    });
  };

  /** 取消页必填校验（2026-12-25 用户裁决：「下一步」与「预览」共用同一校验与提示，
      按页面顺序先「取消原因」再「选择取消标的」）：已选标的按逐标原因优先、缺省沿用统一原因；
      未选标的时仅能校验统一取消原因 */
  const validateCancel = () => {
    const reasonMissing = cancelNos.length
      ? cancelNos.some((no) => !((cancelReasons[no] || cancelReason).trim()))
      : !cancelReason.trim();
    if (reasonMissing) {
      message.warning('请填写取消原因');
      return false;
    }
    if (!cancelNos.length) {
      message.warning('请至少选择一个需要取消的标的');
      return false;
    }
    return true;
  };

  /** 进入下一步 / 打开只读预览前的共用校验（2026-12-25 用户裁决：更正 / 延期「预览」与「下一步」一致——
      未修改任何内容时提示并阻断，不进入预览步骤 / 不打开只读预览页；取消页走必填校验） */
  const validateNoticeEdit = () => {
    if (type === 'cancel') return validateCancel();
    if (!affectedNos.length) {
      message.warning('本次未修改任何内容，请修改后再进入下一步');
      return false;
    }
    return true;
  };

  const gotoStep = (n: number) => {
    /* 取消仅 2 步（填写取消内容 → 预览并发布），不存在可返回的「选择标的」步 */
    if (type === 'cancel' && n === 1) return;
    if (n === 2 && !type) setType('fix');
    if (n === 3 && !validateNoticeEdit()) return;
    setStep(n);
    window.scrollTo({ top: 0 });
  };

  const sourceMode: ModeInfo = row ? modeOfRow(row) : { mode: 'auction' };
  const copyTargetItems: CopyTargetItem[] = editRows.filter((r) => r.no !== selNo).map((r) => ({
    key: r.no,
    label: r.no + '　' + r.name,
    mode: modeOfRow(r),
  }));
  const d = diffsByTarget[selNo] || { target: [], trade: [] };
  const srcFields = Object.fromEntries([...d.target, ...d.trade].map((r) => [r[0], r[2]])) as Record<string, string>;
  const { sections: copySections, labelByKey } = copySectionsForDiffs(srcFields, isLease ? 'lease' : 'dispose');
  const openCopyTo = () => {
    setCopyTargetNos(editRows.filter((r) => r.no !== selNo).map((r) => r.no));
    setCopyFields([]);
    setCopyToOpen(true);
  };
  const doCopyTo = () => {
    if (!copyTargetNos.length) { message.warning('请选择目标标的'); return; }
    if (!copyFields.length) { message.warning('请选择要复制的条目'); return; }
    const allFields = copySections.flatMap((s) => s.fields);
    const chosen = allFields.filter((f) => copyFields.includes(f.key));
    const issues = incompatibleDetail(sourceMode, copyTargetItems, copyTargetNos, copyFields, copySections);
    const writable = copyTargetNos.filter((no) => {
      const tm = copyTargetItems.find((t) => t.key === no)?.mode;
      return !!tm && chosen.some((f) => fieldCopyable(f.scope, sourceMode, tm));
    });
    if (!writable.length) { message.warning('所选条目因竞价方式或竞价模式不一致均无法复制，请调整选择'); return; }
    const patchFor = (no: string) => {
      const tm = copyTargetItems.find((t) => t.key === no)?.mode;
      const patch: Record<string, string> = {};
      if (!tm) return patch;
      chosen.filter((f) => fieldCopyable(f.scope, sourceMode, tm)).forEach((f) => {
        const label = labelByKey.get(f.key);
        if (label !== undefined) patch[label] = srcFields[label];
      });
      return patch;
    };
    const skipped = issues.reduce((n, x) => n + x.fields.length, 0);
    Modal.confirm({
      title: '从已有标的带入',
      content: '将把所选字段覆盖写入 ' + writable.length + ' 个已有标的' +
        (skipped ? '；另有 ' + issues.length + ' 个标的因竞价方式/模式不一致，' + skipped + ' 处内容将自动跳过' : '') +
        '，是否继续？',
      okText: '确认覆盖',
      cancelText: '取消',
      onOk: () => {
        setApplyByTarget((prev) => {
          const next = { ...prev };
          next[selNo] = { ...(next[selNo] || {}), ...srcFields };
          writable.forEach((no) => { next[no] = { ...(next[no] || {}), ...patchFor(no) }; });
          return next;
        });
        setApplyVersion((v) => v + 1);
        setCopyToOpen(false);
        message.success('已将所选条目覆盖写入 ' + writable.length + ' 个已有标的' + (skipped ? '，自动跳过 ' + skipped + ' 处不兼容内容' : ''));
      },
    });
  };

  const publish = () => {
    if (!affectedNos.length) return;
    if (type === 'cancel') { setCancelModal(true); return; }
    if (type === 'late') {
      message.success('延期公告已发布：已为 ' + affectedNos.length + ' 个标的生成 [延期] 公告，竞拍任务已同步更新，短信通知已发送给已报名' + ft.party);
    } else {
      message.success('更正公告发布成功：已为 ' + affectedNos.length + ' 个标的生成 [变更] 公告' +
        (basicChanged ? '（含项目级基础信息变更，覆盖本批次全部标的）' : ''));
    }
    setTimeout(() => navigate('/admin/project-list'), 900);
  };

  /** 公告正文快照（C-117/C-118）：步骤 3 与只读预览页共用同一份数据，保证两处公告内容完全一致 */
  const previewSnap: AddendumPreviewSnapshot = {
    type: type || 'fix',
    groupNo: row?.groupNo || batchRows[0]?.groupNo || '',
    publishTime: '2026-10-09 09:46:00',
    orgName,
    execContact,
    execMobile,
    targets: affectedNos.map((no): PreviewTarget => {
      const r = findTargetRow(no);
      return {
        no,
        name: r ? r.name : no,
        flow: r ? r.g.flow : '资产租赁',
        diffs: curDiffs(no).map((x): [string, string, string] => [x[0], x[1], x[2]]),
        cancelReason: cancelReasons[no] || cancelReason || '',
      };
    }),
  };

  /** 编辑态快照→新标签只读公告预览页（C-117） */
  const openNoticePreview = () => {
    /* 2026-12-25 用户裁决：更正 / 延期 / 取消点「预览」与「下一步」一致执行校验，不通过不打开预览页 */
    if (!validateNoticeEdit()) return;
    saveAddendumPreviewSnapshot(previewSnap);
    openTab('/admin/addendum-notice-preview?type=' + (type || 'fix'));
  };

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
  if (cfg?.secs.includes('basic')) navItems.push({ href: 'sec-basic', label: type === 'fix' ? '基础信息' : '基础信息（只读）' });
  if (cfg?.secs.includes('target')) {
    navItems.push({ href: 'sec-target', label: late ? '标的信息（仅时间可改）' : '标的信息' });
    navItems.push({ href: 'sec-mode', label: '竞价方式', sub: true });
    navItems.push({ href: 'sec-tbasic', label: '标的基本信息', sub: true });
    navItems.push({ href: 'sec-price', label: bidMode === 'auction' ? '竞价设置' : '价格设置', sub: true });
    if (bidMode === 'auction') {
      navItems.push({ href: 'sec-time', label: '报名设置', sub: true });
      if (auctionSub === 'standard') navItems.push({ href: 'sec-bidtime', label: '竞价时间', sub: true });
    } else {
      navItems.push({ href: 'sec-time', label: '报价时间', sub: true });
      navItems.push({ href: 'sec-rule', label: '成交规则', sub: true });
    }
    navItems.push({ href: 'sec-req', label: ft.party + '要求', sub: true });
    navItems.push({ href: 'sec-deposit', label: ft.deposit, sub: true });
    navItems.push({ href: 'sec-attach', label: '相关附件', sub: true });
  }
  if (cfg?.secs.includes('cancelReason')) navItems.push({ href: 'sec-cancelReason', label: batchRows.length === 1 ? '取消原因' : '取消标的与取消原因' });

  /* ---------- 步骤条（2026-12-25 用户裁决：取消 2 步 / 更正·延期 3 步） ---------- */
  const renderStepBar = (right: React.ReactNode) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 24, padding: '14px 24px', background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 20, fontSize: 13 }}>
      {stepNames.map((name, idx) => {
        const i = idx + 1;
        return (
          <React.Fragment key={i}>
            {i > 1 && <span style={{ color: '#C9D2E0' }}>→</span>}
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, color: i <= stepCur ? '#1890ff' : 'rgba(0,0,0,.45)', fontWeight: i === stepCur ? 500 : 400 }}>
              <span style={{ width: 22, height: 22, borderRadius: '50%', background: i <= stepCur ? '#1890ff' : '#f0f2f5', color: i <= stepCur ? '#fff' : 'rgba(0,0,0,.45)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 11 }}>{i}</span>
              {name}
            </span>
          </React.Fragment>
        );
      })}
      <div style={{ marginLeft: 'auto', fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{right}</div>
    </div>
  );

  /* ---------- 步骤 2 编辑视图（步骤 3 时隐藏常驻，保证往返切换编辑不丢失） ---------- */
  const editorView = cfg ? (
    <>
      {/* 流程导航 */}
      {renderStepBar(
        <>
          {projectNameOf(row) && <span style={{ marginRight: 12 }}>项目名称：{projectNameOf(row)}</span>}
          分组编号 {row?.groupNo || '—'}　|　{type === 'cancel' ? '批次共 ' + batchRows.length + ' 个标的' : '已选 ' + editRows.length + ' 个标的'}
        </>,
      )}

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

          {/* #basic 基础信息（2026-12-24 用户裁决：补遗更正可变更项目级基础信息，变更则为每个标的生成补遗公告；延期/取消仍只读） */}
          <Section id="sec-basic" title="基础信息" show={!!cfg.secs.includes('basic')}
            extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{type === 'fix' ? '项目级基础信息可修改，变更后为本批次全部标的生成变更公告' : '本区只读展示'}</span>}
          >
            <FI label={<>流转方式　<span style={{ fontSize: 11, background: '#f0f2f5', padding: '1px 6px', borderRadius: 3, color: 'rgba(0,0,0,.45)' }}>只读</span></>} required>
              <input style={inputCls(true)} value={row?.g.flow || '资产租赁'} readOnly />
            </FI>
            <FI label="项目名称" required locked={type !== 'fix'}>
              <input style={inputCls(type !== 'fix')} value={projectName} readOnly={type !== 'fix'} placeholder="请输入项目名称" onChange={(e) => setProjectName(e.target.value)} />
            </FI>
            <div style={{ maxWidth: 860 }}>
              <Grid cols={2}>
                <FI label="受托方" required>
                  <input style={inputCls(true)} value="重庆市渝中区机关事务管理局" readOnly />
                </FI>
                <FI label={'是否与' + ft.lessor + '一致'} locked={type !== 'fix'}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Switch checked={reqSame} disabled={type !== 'fix'} onChange={setReqSame} />
                    <span style={{ fontSize: 14 }}>{reqSame ? '是' : '否'}</span>
                  </div>
                </FI>
              </Grid>
            </div>
            <FI label="受托方联系人" required locked={type !== 'fix'}><input style={inputCls(type !== 'fix')} value={execContact} readOnly={type !== 'fix'} onChange={(e) => setExecContact(e.target.value)} /></FI>
            <FI label="受托方联系手机号" required locked={type !== 'fix'}><input style={inputCls(type !== 'fix')} value={execMobile} readOnly={type !== 'fix'} onChange={(e) => setExecMobile(e.target.value)} /></FI>
            {!reqSame && (
              <>
                <FI label={ft.lessor} required locked={type !== 'fix'}>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', maxWidth: 420 }}>
                    <input style={{ ...inputCls(type !== 'fix'), flex: 1 }} value={orgName} readOnly />
                    <Button className={btnSecondary} disabled={type !== 'fix'} onClick={() => setOrgOpen(true)}>选择</Button>
                  </div>
                </FI>
                <FI label={ft.lessor + '联系人'} required locked={type !== 'fix'}><input style={inputCls(type !== 'fix')} value={rentContact} readOnly={type !== 'fix'} onChange={(e) => setRentContact(e.target.value)} /></FI>
                <FI label={ft.lessor + '联系手机号'} required locked={type !== 'fix'}><input style={inputCls(type !== 'fix')} value={rentMobile} readOnly={type !== 'fix'} onChange={(e) => setRentMobile(e.target.value)} /></FI>
              </>
            )}
            <FI label="代理机构" required locked={type !== 'fix'}>
              <Select style={{ width: 320 }} disabled={type !== 'fix'} value={agent} onChange={(v) => setAgent(v)} options={['重庆渝中租售代理有限公司', '重庆市公共资源交易中心'].map((s) => ({ value: s, label: s }))} />
            </FI>
          </Section>

          {/* #target 标的信息：标的选项卡 + 从已有标的带入（2026-12-24 用户裁决：样式对齐发布页 FillInformation） */}
          <Section id="sec-target" title="标的信息" show={!!cfg.secs.includes('target')}>
            {demo && (
              <div style={{ border: '1px solid #d9d9d9', borderRadius: '8px 8px 0 0' }}>
                <div style={{ position: 'sticky', top: 64, zIndex: 10, background: '#fff' }}>
                  <div style={{ display: 'flex', alignItems: 'flex-end', padding: '12px 12px 0', background: '#E9EEF6', borderRadius: '7px 7px 0 0' }}>
                    <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 6, overflowX: 'auto' }}>
                      {editRows.map((r, i) => {
                        const d = diffsByTarget[r.no];
                        const changed = !!d && (d.target.length > 0 || d.trade.length > 0);
                        const active = r.no === selNo;
                        return (
                          <div key={r.no} title={r.name} onClick={() => setSelNo(r.no)} style={{
                            padding: '9px 14px', fontSize: 13, cursor: 'pointer', whiteSpace: 'nowrap',
                            display: 'flex', alignItems: 'center', gap: 6,
                            background: active ? '#fff' : '#f0f2f5',
                            border: '1px solid #d9d9d9',
                            borderBottom: active ? '1px solid #fff' : '1px solid #d9d9d9',
                            borderRadius: '6px 6px 0 0',
                            color: active ? '#1890ff' : undefined,
                          }}>
                            <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: changed ? '#fa8c16' : '#d9d9d9' }} />
                            <span>标的 {i + 1} · {r.name}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 12px', background: '#fff' }}>
                    <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
                      当前：标的 {editRows.findIndex((r) => r.no === selNo) + 1} · {row?.name || '未命名标的'}
                    </span>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <Button onClick={openCopyTo}>从已有标的带入</Button>
                    </div>
                  </div>
                </div>
                <div style={{ borderTop: '1px solid #d9d9d9', padding: '20px 24px 24px', background: '#fff', borderRadius: '0 0 8px 8px' }}>
                  <TargetForm
                    key={selNo + ':' + applyVersion}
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
                    applyFields={applyFields}
                    onDiff={handleTargetDiff}
                    onTradeDiff={handleTradeDiff}
                  />
                </div>
              </div>
            )}
          </Section>

          {/* #cancelReason 取消原因（上方统一录入并带入表格末列）+ 取消标的勾选（禁选原因） */}
          <Section id="sec-cancelReason" title={batchRows.length === 1 ? '取消原因' : '取消标的与取消原因'} show={!!cfg.secs.includes('cancelReason')}>
            <Alert style={{ marginBottom: 16 }} type="warning" showIcon message={<>取消后所选标的将<b>作废</b>：退还预支付费用、取消竞拍任务、按标的生成取消公告并写入流转记录。</>} />
            <FI label="取消原因" required full fill help={batchRows.length === 1 ? undefined : '填写后带入各标的，可在下方表格末列逐标的调整'}>
              <Input.TextArea
                rows={3}
                value={cancelReason}
                placeholder="请填写取消原因（必填）"
                onChange={(e) => {
                  const v = e.target.value;
                  setCancelReason(v);
                  setCancelReasons((prev) => {
                    /* 2026-12-25 用户裁决：仅同步已勾选标的，未勾选行不显示统一取消原因 */
                    if (!cancelNos.length) return prev;
                    const next = { ...prev };
                    cancelNos.forEach((no) => { next[no] = v; });
                    return next;
                  });
                }}
              />
            </FI>
            {batchRows.length > 1 ? (
              <FI label="选择取消标的" required full fill>
                <TargetSelectTable
                  rows={batchRows}
                  selectedNos={cancelNos}
                  onChange={changeCancelNos}
                  disabledReason={cancelBlockReason}
                  selectableNos={cancellableNos}
                  reasonValue={(r) => cancelReasons[r.no] ?? ''}
                  onReasonChange={(no, v) => setCancelReasons((prev) => ({ ...prev, [no]: v }))}
                />
              </FI>
            ) : (
              cancelBlockReason(batchRows[0]) &&
              <Alert style={{ marginBottom: 16 }} type="error" showIcon message={cancelBlockReason(batchRows[0])!} />
            )}
          </Section>

        <div style={{ height: 56 }} />
        <StickyActionBar>
          {/* 2026-12-25 用户裁决：取消仅 2 步（填写取消内容 → 预览并发布），编辑步不提供「上一步」 */}
          {type !== 'cancel' && <Button size="large" onClick={() => gotoStep(1)}>上一步</Button>}
          <Button size="large" onClick={() => openNoticePreview()}>预览公告</Button>
          <Button size="large" onClick={() => message.success('已保存草稿（跳过必填校验）')}>保存草稿</Button>
          <Button size="large" type="primary" onClick={() => gotoStep(3)}>下一步</Button>
        </StickyActionBar>
        </FormArea>
      </div>

      {/* 组织机构选择器 */}
      <OrgPicker
        open={orgOpen}
        title={'选择' + ft.lessor}
        current={orgName}
        onClose={() => setOrgOpen(false)}
        onPick={(n) => { setOrgName(n); setOrgOpen(false); message.success('已选择' + ft.lessor + '：' + n); }}
      />

      {/* 2026-12-24：从已有标的带入（字段级勾选 + 竞价方式/模式兼容提示，与公告发布页共用） */}
      <CopyToTargetModal
        open={copyToOpen}
        sourceMode={sourceMode}
        targets={copyTargetItems}
        sections={copySections}
        selectedTargets={copyTargetNos}
        selectedFields={copyFields}
        onTargetsChange={setCopyTargetNos}
        onFieldsChange={setCopyFields}
        onCancel={() => setCopyToOpen(false)}
        onOk={doCopyTo}
      />
    </>
  ) : null;

  /* ==================== 步骤 1：选择标的 ==================== */
  const step1View = (
    <>
        {/* 流程导航 */}
        {renderStepBar(
          <>
            {projectNameOf(batchRows[0]) && <span style={{ marginRight: 12 }}>项目名称：{projectNameOf(batchRows[0])}</span>}
            分组编号 {batchRows[0]?.groupNo || '—'}　|　批次共 {batchRows.length} 个标的
          </>,
        )}

        <Section title="选择标的" id="panel0" show
          extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{from === 'target' ? '默认选择当前标的，可改选或全选' : '请自行选择需要' + (type === 'late' ? '延期' : '更正') + '的标的'}</span>}
        >
          <TargetSelectTable rows={batchRows} selectedNos={pickedNos} onChange={setPickedNos} />
        </Section>

        <div style={{ height: 56 }} />
        <StickyActionBar>
          <Button size="large" className={btnSecondary} onClick={() => window.close()}>取消</Button>
          <Button size="large" type="primary" disabled={!pickedNos.length} onClick={() => { if (pickedNos.length && !pickedNos.includes(selNo)) setSelNo(pickedNos[0]); gotoStep(2); }}>下一步</Button>
        </StickyActionBar>
    </>
  );

  /* ==================== 步骤 3：预览与发布 ==================== */
  const previewView = cfg ? (
    <>
        {renderStepBar(
          <>
            将生成 {affectedNos.length} 条 {cfg.tag}
            {basicChanged && type === 'fix' ? '（含项目级基础信息变更，覆盖全部标的）' : ''}
          </>,
        )}

        <Alert style={{ marginBottom: 16 }} type="warning" showIcon message="请仔细阅读以下将生成的公告内容，确认无误后发布。" />
        {previewSnap.targets.length ? (
          <div style={{ marginBottom: 20 }}>
            <AddendumNoticeTabs snap={previewSnap} />
          </div>
        ) : (
          <div style={{ border: '1px dashed #d9d9d9', borderRadius: 8, padding: 24, background: '#fff', marginBottom: 20, fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
            {'本次未修改任何内容或未选中标的，请在「' + stepNames[type === 'cancel' ? 0 : 1] + '」步骤填写后再发布。'}
          </div>
        )}
        <div style={{ height: 56 }} />
        <StickyActionBar>
          {/* 2026-11-26 用户裁决：上一步使用白底黑字（默认按钮），发布保持主按钮 */}
          <Button size="large" onClick={() => gotoStep(2)}>上一步</Button>
          <Button size="large" type="primary" onClick={publish}>{type === 'cancel' ? '确认取消并发布' : '发布' + cfg.name}</Button>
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
          <Alert type="error" showIcon style={{ marginBottom: 14 }} message={'确认要取消所选 ' + affectedNos.length + ' 个标的吗？取消后预支付费用将退还。'} />
          <div style={{ fontSize: 14 }}>所选标的将作废，逐标的生成取消公告并写入流转记录；该操作不可撤销。</div>
        </Modal>
    </>
  ) : null;

  /* 单树渲染：步骤 1 / 编辑视图 / 预览三个位置固定，编辑视图在所有步骤常驻
     （非编辑步骤 display:none 隐藏），保证往返切换后编辑值与变更项不丢失 */
  return (
    <PageWrap title={cfg ? cfg.name : '更正'}>
      {step === 1 && step1View}
      <div style={{ display: step === 2 ? undefined : 'none' }}>{editorView}</div>
      {step === 3 && previewView}
    </PageWrap>
  );
}
