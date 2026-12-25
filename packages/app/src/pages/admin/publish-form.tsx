/* =========================================================
   发布表单共享组件（填写信息页 与 补遗编辑页共用，C-86 全量对齐 + C-87）
   - 补遗页 = 复制发布页 + 按例外禁用字段（locks 按分区传入）
   - 全部为受控组件：值来自总线模型，变更即时写回
   - 2026-11-19（C-96）：D-16 删公告名称与竞买须知录入；D-17 保证金设置下沉标的信息；
     D-18 分区重排（基本信息→竞价方式→租赁/价格→附件→时间→成交规则→保证金→竞买要求）；
     D-19 竞价方式两值合并（一次报价可选成交方式：报价最高/评分最高）；D-20 复制建议修改标记
   ========================================================= */

import React from 'react';
import { Alert, Button, Input, InputNumber, Radio, Select, Switch } from 'antd';
import type { Target } from '../../domain';
import { flowTerms, rules } from '../../domain';
import { openTab } from '../../nav';
import { QualSettingsModal } from './QualSettingsModal';
import { PriorityTenantFields } from './PriorityTenantFields';
import { CountdownBidFields, RegCountdownFields, SignupStartFields, TargetImagesFields } from './trade-fields';
import { DateTimeField } from './datetime-fields';

/* ---------- 常量 ---------- */

/** 表单页次按钮：样式类定义见 antd-theme.css（btn-soft） */
export const btnSecondary = 'btn-soft';

/** 不动产类需录入面积，其余类别不出现面积字段 */
export const AREA_REQUIRED = ['住宅/公寓', '商铺/写字楼', '厂房/仓库'];
export const CATEGORIES = [
  '住宅/公寓', '商铺/写字楼', '厂房/仓库', '车辆/运输工具', '机器/设备', '电子/办公设备',
  '家具/家电', '库存/物资', '无形资产', '其他资产',
];
export const DEPOSIT_WAYS = ['电子保函（推荐）', '转账', '以上全部方式'];
export function depositInfo(isLease: boolean): Record<string, { label: string; desc: string }> {
  const ft = flowTerms(isLease ? 'lease' : 'dispose');
  const party = ft.party;
  const lessor = ft.lessor;
  const dep = ft.deposit;
  return {
    '电子保函（推荐）': {
      label: '方式简介',
      desc: '启用电子保函后，' + party + '可在线一键申请，办理高效便捷，省去保证金收缴、退还的繁琐流程。如发生违约情形，由保函出具金融机构按约定直接赔付，有效防范履约风险，降低纠纷处置成本。',
    },
    转账: {
      label: '说明',
      desc: '参与本标的的' + party + '须在报价截止前通过电子转账的方式向' + dep + '收款账户缴纳' + dep + '，具体收款账户以项目或标的设置为准。',
    },
    '以上全部方式': {
      label: '方式简介',
      desc: '参与本标的的' + party + '可选择在本平台在线申请电子保函，也可直接通过电子转账向' + dep + '收款账户缴纳' + dep + '；' + lessor + '可在线查看保函开具情况，或一键导出已开具保函的' + party + '。',
    },
  };
}
/** 保证金账户默认演示值（D-17：逐标的设置，复制标的时一并带入） */
export const DEFAULT_DEPOSIT_ACCOUNT = {
  bank: '中国工商银行重庆解放碑支行',
  name: '重庆市渝中区机关事务管理局',
  no: '3100 0213 0920 0045 678',
};
const DISTRICTS = ['解放碑街道', '七星岗街道'];

/* ---------- 工具 ---------- */

/** 租赁时长换算：36 →「3 年 0 个月」（老系统时长换算结果） */
export function monthText(m: number | string | undefined): string {
  const v = Number(m) || 0;
  const y = Math.floor(v / 12);
  const mm = v % 12;
  if (y && mm) return y + ' 年 ' + mm + ' 个月';
  if (y) return y + ' 年';
  return mm + ' 个月';
}

/** 租赁底价（总价）：按每平方米/月＝面积 × 时长 × 月租金；按总面积/月＝时长 × 月租金（`REQ-23A` ⑦、老系统底价公式） */
export function leaseTotal(t: Pick<Target, 'stockLimit' | 'leaseDuration' | 'pricingMode' | 'area'>): string {
  const m = Number(t.stockLimit) || 0;
  const months = Number(t.leaseDuration) || 0;
  if (!m || !months) return '';
  const total = t.pricingMode === 'perAreaMonth' ? months * m : (Number(t.area) || 0) * months * m;
  return total ? String(Math.round(total * 100) / 100) : '';
}

/** 新增空白标的（C-73 恢复「＋ 添加标的」） */
export function blankTarget(): Target {
  return {
    code: '',
    short: '',
    name: '',
    category: '商铺/写字楼',
    area: '',
    province: '重庆市',
    city: '渝中区',
    district: '解放碑街道',
    address: '',
    desc: '',
    noticeName: '',
    noticeType: '租售公告',
    mode: 'auction',
    auctionSubMode: 'standard',
    winRule: 'price',
    price: 0,
    floorPrice: '',
    deposit: 0,
    stockLimit: 0,
    signupStart: '',
    signupEnd: '',
    regDuration: 24,
    quoteHours: 1,
    quoteMinutes: 0,
    auditDuration: 24,
    delayCycle: 5,
    priceIncrement: 500,
    quoteStart: '',
    quoteEnd: '',
    /* 2026-12-21 C-100 一次报价自动延期配置（默认否；启用时延期天数必填正整数、无上限） */
    autoDelay: false,
    delayTimeValue: '',
    auctionEnd: '',
    quoteTimeMode: 'pub_notice',
    evaluation: 'no',
    bidRequirements: '',
    responseRequired: false,
    responseNote: '',
    priorityRight: false,
    priorityTenant: '',
    priorityInLibrary: true,
    priorityTenantCert: '',
    depositWay: '电子保函（推荐）',
    depositRequired: true,
    buyerType: 'enterprise',
    quals: [],
    pricingMode: 'perSqmMonth',
    leaseDuration: 12,
    freeRentStart: 0,
    freeRentEnd: 0,
    escalationMode: 'none',
    escalationStart: '',
    escalationCycle: '',
    escalationRate: '',
    signupAuditEnd: '',
    auctionStart: '',
    imgs: 0,
    minBidders: 3,
    signupStartMode: 'publish',
    attaches: [],
    filled: false,
    records: [],
    status: 'wait',
    statusText: '即将开始',
    views: 0,
    pub: '',
  };
}

/* ---------- 基础布局件 ---------- */

export function SectionTitle({ n, title, id }: { n: number; title: string; id?: string }) {
  return (
    <div
      id={id}
      style={{
        scrollMarginTop: 120, /* 顶部应用栏(64) + 标的选项卡悬浮栏，避免锚点定位后被遮挡 */
        display: 'flex',
        alignItems: 'center',
        gap: 8,
        fontSize: 15,
        fontWeight: 600,
        margin: '26px 0 16px',
        paddingBottom: 12,
        borderBottom: '1px solid #f0f0f0',
        marginTop: n === 1 ? 0 : undefined,
      }}
    >
      <span
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 22,
          height: 22,
          background: '#1890ff',
          color: '#fff',
          borderRadius: '50%',
          fontSize: 12,
        }}
      >
        {n}
      </span>
      {title}
    </div>
  );
}

export function FormItem({
  label,
  required,
  full,
  help,
  disabled,
  wide,
  error,
  fieldId,
  marker,
  children,
}: {
  label: React.ReactNode;
  required?: boolean;
  full?: boolean;
  help?: React.ReactNode;
  disabled?: boolean;
  /** 长内容字段（卡片组 / 富文本 / 图片 / 多列组合 / 资质列表）内容放宽到 720px */
  wide?: boolean;
  /** 校验错误（2026-11-25 用户裁决：老系统 rc-form 口径——输入框下方红色文字提示） */
  error?: string;
  /** 滚动定位锚点（「下一步」校验不通过时 scrollIntoView 到首个错误项；渲染为 id="f-<fieldId>"） */
  fieldId?: string;
  /** 输入框右侧附加标记（2026-11-25 用户裁决：「建议修改」标记从标签移到输入框后面） */
  marker?: React.ReactNode;
  children?: React.ReactNode;
}) {
  /* 2026-11-19 排版调整：左标签（固定 160px）+ 右输入（默认 420px，wide 时 720px），一行仍只放一个输入框 */
  return (
    <div
      id={fieldId ? 'f-' + fieldId : undefined}
      style={{
        display: 'flex',
        gridColumn: full ? '1 / -1' : undefined,
        marginBottom: 12,
        opacity: disabled ? 0.55 : undefined,
        scrollMarginTop: 88, /* 顶部应用栏(64)+缓冲，锚点定位不被遮挡 */
      }}
    >
      <label style={{ flex: '0 0 160px', paddingTop: 5, lineHeight: '22px', color: 'rgba(0,0,0,.65)' }}>
        {required && <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>}
        {label}
      </label>
      {/* minHeight 32 + 垂直居中：让只读文本 / 开关 / 单选与 32px 高的输入框、标签对齐 */}
      <div style={{ flex: 1, minWidth: 0, maxWidth: wide ? 720 : 420, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 32 }}>
        {marker ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <div style={{ flex: 1, minWidth: 0 }}>{children}</div>
            {marker}
          </div>
        ) : (
          children
        )}
        {error && <div style={{ fontSize: 12, color: '#ff4d4f', marginTop: 4 }}>{error}</div>}
        {help && <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>{help}</div>}
      </div>
    </div>
  );
}

export function Grid({ children, cols = 1 }: { children: React.ReactNode; cols?: number }) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`,
        columnGap: 24,
      }}
    >
      {children}
    </div>
  );
}

/** 富文本占位（原型：多行文本 + 工具条示意） */
export function RichArea({
  value,
  onChange,
  disabled,
  rows = 4,
}: {
  value?: string;
  onChange?: (v: string) => void;
  disabled?: boolean;
  rows?: number;
}) {
  return (
    <div style={{ border: '1px solid #d9d9d9', borderRadius: 4 }}>
      <div style={{ display: 'flex', gap: 14, padding: '8px 12px', borderBottom: '1px solid #f0f0f0', color: 'rgba(0,0,0,.45)', fontSize: 13 }}>
        <span>B</span><span><i>I</i></span><span>U</span><span>≡</span><span>≣</span><span>图</span>
      </div>
      <Input.TextArea
        autoSize={{ minRows: rows }}
        value={value}
        disabled={disabled}
        bordered={false}
        onChange={(e) => onChange?.(e.target.value)}
        placeholder="请输入内容（可嵌图）"
      />
    </div>
  );
}

/* ---------- 竞价方式卡片单选 ---------- */

export function ModeCard({
  title,
  desc,
  active,
  onClick,
  disabled,
}: {
  title: string;
  desc: React.ReactNode;
  active: boolean;
  onClick?: () => void;
  disabled?: boolean;
}) {
  return (
    <div
      onClick={disabled ? undefined : onClick}
      style={{
        border: '1px solid ' + (active ? '#1890ff' : '#d9d9d9'),
        borderRadius: 6,
        padding: '12px 14px',
        background: active ? '#e6f7ff' : '#fff',
        cursor: disabled ? 'not-allowed' : 'pointer',
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14 }}>
        <span
          style={{
            width: 8,
            height: 8,
            borderRadius: '50%',
            border: '1px solid #1890ff',
            background: active ? '#1890ff' : '#fff',
          }}
        />
        {title}
      </div>
      <div style={{ marginTop: 6, fontSize: 12, color: 'rgba(0,0,0,.55)', lineHeight: '18px' }}>{desc}</div>
    </div>
  );
}

/* ---------- 分区锁 ---------- */

export interface SectionLocks {
  /** 标的基本信息 */
  basic?: boolean;
  /** 竞价方式 / 竞价模式 */
  mode?: boolean;
  /** 租赁设置 */
  lease?: boolean;
  /** 价格 */
  price?: boolean;
  /** 时间设置 */
  time?: boolean;
  /** 成交规则 */
  rule?: boolean;
  /** 保证金设置 */
  deposit?: boolean;
  /** 竞买要求 */
  req?: boolean;
}

/* ---------- 标的面板（2026-11-19 D-18 重排，分区顺序＝①基本信息 → ②竞价方式 → ③租赁设置 → ④价格 → ⑤相关附件 → ⑥时间设置 → ⑦成交规则（报价类）→ ⑧保证金设置（D-17）→ ⑨竞买要求；
   D-16 已删公告名称与竞买须知录入；D-19 竞价方式两值（一次报价可选成交方式）；D-20 复制建议修改标记） ---------- */

export function TargetPanel({
  t,
  onChange,
  locks,
  isLease,
  onToast,
  errs,
  errBase,
}: {
  t: Target;
  onChange: (patch: Partial<Target>) => void;
  locks?: SectionLocks;
  isLease: boolean;
  onToast: (msg: string) => void;
  /** 「下一步」校验错误 map（key＝字段名，value＝红色提示文案；2026-11-25 用户裁决：输入框下方红字 + 自动定位） */
  errs?: Record<string, string>;
  /** 错误锚点前缀（滚动定位 id 前缀，如 't0.'） */
  errBase?: string;
}) {
  const L: SectionLocks = { basic: false, mode: false, lease: false, price: false, time: false, rule: false, deposit: false, req: false, ...locks };
  const ft = flowTerms(isLease ? 'lease' : 'dispose');
  const isAuction = t.mode === 'auction';
  const sub = t.auctionSubMode || 'standard';
  /* 推荐加价幅度按底价（租赁＝底价公式总价；处置＝底价）的 0.1%~3% 推导 */
  const recBase = isLease ? Number(leaseTotal(t)) || 0 : Number(t.price) || 0;
  const areaRequired = AREA_REQUIRED.indexOf(t.category) !== -1;
  /* D-19：评分最高成交（原综合评审）强制开启评审与响应文件必传（老系统 RuleInfo）；
     放在 effect 中执行，避免渲染期间触发父组件 setState（React 警告） */
  const scoreLock = !isAuction && t.winRule === 'score';
  /* 必传资质上传要求设置弹窗（新增 / 修改均走弹窗，三方式 + 分组管理） */
  const [qualOpen, setQualOpen] = React.useState(false);
  React.useEffect(() => {
    if (!scoreLock) return;
    if (!t.responseRequired) onChange({ responseRequired: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scoreLock, t.responseRequired]);
  /* D-20 复制建议修改标记：命中字段旁标红，用户改动对应字段后自动清除 */
  const flags = t.copyFlags || [];
  const mk = (k: string) =>
    flags.indexOf(k) !== -1 ? (
      <span
        style={{
          marginLeft: 6,
          fontSize: 12,
          lineHeight: '18px',
          color: '#fff',
          background: '#ff4d4f',
          borderRadius: 3,
          padding: '0 6px',
          verticalAlign: 'middle',
        }}
      >
        建议修改
      </span>
    ) : null;
  const emit = (patch: Partial<Target>) => {
    const ks = Object.keys(patch).filter((k) => ['name', 'area', 'address', 'imgs', 'desc', 'attaches', 'deposit', 'priorityTenant', 'priorityTenantCert'].indexOf(k) !== -1);
    onChange(ks.length ? { ...patch, copyFlags: flags.filter((f) => ks.indexOf(f) === -1) } : patch);
  };
  /* 分区编号按渲染顺序累计（D-18） */
  let n = 1;
  const sec = (title: string, id?: string) => {
    n += 1;
    return <SectionTitle key={title} n={n} title={title} id={id} />;
  };

  return (
    <div>
      {flags.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }}
          message="本标的由复制生成：红色「建议修改」标记处与源标的差异明显，请逐项核对调整（标的名称 / 面积 / 详细地址 / 标的图片——复制不携带图片，须重新上传；相关附件 / 原承租人名称与证件号——带入源标的内容，须核对更新）。"
        />
      )}

      {/* ① 竞价方式（2026-11-19 排版调整：分区顺序改为竞价方式在前） */}
      <SectionTitle n={1} title="竞价方式" id="sec-mode" />
      <FormItem label="竞价方式" required wide disabled={L.mode}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
          <ModeCard
            title={'一次报价（' + ((t.winRule || 'price') === 'score' ? '综合评审' : '价高者得') + '）'}
            desc={(t.winRule || 'price') === 'score'
              ? '参与主体须在指定报价时段内提交有效报价，成交原则为综合评审得分最高者得。'
              : '参与主体须在指定报价时段内提交有效报价，成交原则为价高者得。'}
            active={!isAuction}
            disabled={L.mode}
            onClick={() => onChange({ mode: 'one-time' })}
          />
          <ModeCard
            title="在线竞价"
            desc={ft.party + '报名审核通过后进入竞拍大厅，多轮实时公开竞价，当前最高价对所有' + ft.party + '可见。'}
            active={isAuction}
            disabled={L.mode}
            onClick={() => onChange({ mode: 'auction' })}
          />
        </div>
      </FormItem>
      {!isAuction && (
        <FormItem
          label="成交方式"
          required
          wide
          help="评分最高启用后，评审环节与响应文件必传自动开启且不可关闭（方式名称显示为一次报价（综合评审））"
          disabled={L.mode}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
            <ModeCard
              title="报价最高"
              desc={'价高者得：报价最高且满足成交条件的' + ft.party + '成交（方式名称：一次报价（价高者得））。'}
              active={(t.winRule || 'price') === 'price'}
              disabled={L.mode}
              onClick={() => onChange({ winRule: 'price' })}
            />
            <ModeCard
              title="评分最高"
              desc="评审综合得分最高者成交（方式名称：一次报价（综合评审））；启用后评审环节与响应文件必传自动开启且不可关闭。"
              active={t.winRule === 'score'}
              disabled={L.mode}
              onClick={() => onChange({ winRule: 'score' })}
            />
          </div>
        </FormItem>
      )}
      {isAuction && (
        <FormItem label="竞价模式" wide disabled={L.mode}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12 }}>
            <ModeCard
              title="固定期限竞价"
              desc={
                <>
                  设定报名截止时间，报名审核通过后统一进入竞拍大厅，在固定时间段内多轮竞价。
                  <b>竞价结束前一个延时周期内有人出价的，竞价倒计时自动顺延一个延时周期</b>；确需调整报名 / 竞价时间的，须另行发布<b>延期公告</b>。
                </>
              }
              active={(t.auctionSubMode || 'standard') === 'standard'}
              disabled={L.mode}
              onClick={() => onChange({ auctionSubMode: 'standard' })}
            />
            <ModeCard
              title="倒计时竞价（无人参与则长期挂网）"
              desc={
                <>
                  有人提交报价后自动开始报名倒计时，倒计时期间其他人仍可报名报价，倒计时结束后关闭报名。
                  <b>无人报价时报名入口持续开放，标的长期挂网</b>；若希望到期自动结束，请改选固定期限竞价。
                </>
              }
              active={(t.auctionSubMode || 'standard') === 'countdown'}
              disabled={L.mode}
              onClick={() => onChange({ auctionSubMode: 'countdown' })}
            />
          </div>
        </FormItem>
      )}
      {isAuction && (
        <>
          <FormItem label="成交原则">
            <span>至少一人报名一人出价，且满足成交条件；报价最高成为成交方</span>
          </FormItem>
          <FormItem label="成交方式">
            <span>{rules.winRule(t.mode, t.winRule)}</span>
          </FormItem>
        </>
      )}

      {/* ② 标的基本信息 */}
      {sec('标的基本信息', 'sec-basic')}
      <Grid>
        <FormItem label="标的名称" required disabled={L.basic} marker={mk('name')} {...fe(errs, errBase, 'name')}>
          <Input value={t.name} disabled={L.basic} placeholder="请输入标的名称" onChange={(e) => emit({ name: e.target.value })} />
        </FormItem>
        <FormItem label="标的类别" required disabled={L.basic}>
          <Select
            value={t.category}
            disabled={L.basic}
            onChange={(v) => emit({ category: v })}
            options={CATEGORIES.map((c) => ({ value: c, label: c }))}
          />
        </FormItem>
        {areaRequired && (
          <FormItem label="面积" required disabled={L.basic} marker={mk('area')} {...fe(errs, errBase, 'area')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
              <InputNumber
                style={{ flex: 1 }}
                value={t.area === '' ? undefined : Number(t.area)}
                disabled={L.basic}
                placeholder="请输入面积"
                onChange={(v) => emit({ area: (v ?? '') as unknown as string })}
              />
              <span>㎡</span>
            </div>
          </FormItem>
        )}
      </Grid>
      <FormItem label="所在地" required wide disabled={L.basic}>
        <div style={{ display: 'flex', gap: 8 }}>
          <Select style={{ width: 160 }} value={t.province} disabled={L.basic} onChange={(v) => emit({ province: v })} options={[{ value: '重庆市', label: '重庆市' }]} />
          <Select style={{ width: 160 }} value={t.city} disabled={L.basic} onChange={(v) => emit({ city: v })} options={[{ value: '渝中区', label: '渝中区' }]} />
          <Select style={{ width: 200 }} value={t.district} disabled={L.basic} onChange={(v) => emit({ district: v })} options={DISTRICTS.map((d) => ({ value: d, label: d }))} />
        </div>
      </FormItem>
      <FormItem label="详细地址" required disabled={L.basic} marker={mk('address')} {...fe(errs, errBase, 'address')}>
        <Input value={t.address} disabled={L.basic} placeholder="不超过 200 个字符" onChange={(e) => emit({ address: e.target.value })} />
      </FormItem>
      <FormItem label="标的描述" required wide help="嵌图每张 ≤5MB、每个标的 ≤10 张" disabled={L.basic} marker={mk('desc')} {...fe(errs, errBase, 'desc')}>
        <RichArea value={t.desc} disabled={L.basic} onChange={(v) => emit({ desc: v })} />
      </FormItem>
      {/* 标的图片（2026-11-26 用户裁决：与补遗页共用单源 trade-fields.tsx，样式统一） */}
      <TargetImagesFields
        count={t.imgs || 0}
        disabled={L.basic}
        onChange={(n) => emit({ imgs: n })}
        marker={mk('imgs')}
        help="单张 ≤5MB、最多 10 张，支持 JPG / PNG；复制标的时不复制图片，须重新上传。"
      />

      {/* ③ 竞价设置（在线竞价）/ 价格设置（一次报价）；资产租赁的租赁设置字段并入本分区 */}
      {isAuction ? sec('竞价设置', 'sec-price') : sec('价格设置', 'sec-price')}
      {isLease && (
        <>
          <FormItem label="租赁时长" required help={'正整数，默认 12；换算结果：' + monthText(t.leaseDuration || 12)} disabled={L.lease}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
              <InputNumber min={1} style={{ width: '100%', flex: 1 }} value={t.leaseDuration || 12} disabled={L.lease} onChange={(v) => emit({ leaseDuration: Number(v) || 12 })} />
              <span>个月</span>
            </div>
          </FormItem>
          <FormItem label="免租期" disabled={L.lease}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: '100%' }}>
              <span>前</span>
              <InputNumber min={0} style={{ flex: 1 }} value={t.freeRentStart || undefined} disabled={L.lease} placeholder="0" onChange={(v) => emit({ freeRentStart: Number(v) || 0 })} />
              <span>个月</span>
              <span>后</span>
              <InputNumber min={0} style={{ flex: 1 }} value={t.freeRentEnd || undefined} disabled={L.lease} placeholder="0" onChange={(v) => emit({ freeRentEnd: Number(v) || 0 })} />
              <span>个月</span>
            </div>
          </FormItem>
          <FormItem label="租金递增" required disabled={L.lease}>
            <Radio.Group
              value={t.escalationMode || 'none'}
              disabled={L.lease}
              onChange={(e) => emit({ escalationMode: e.target.value })}
              options={[
                { value: 'none', label: '不递增' },
                { value: 'month', label: '按月递增' },
                { value: 'year', label: '按年递增' },
              ]}
            />
          </FormItem>
          {(t.escalationMode === 'month' || t.escalationMode === 'year') && (
            <>
              <FormItem label={'递增开始（第 N ' + (t.escalationMode === 'month' ? '月' : '年') + '）'} required disabled={L.lease}>
                <InputNumber style={{ width: '100%' }} value={Number(t.escalationStart) || undefined} disabled={L.lease} placeholder="大于 1，不超过租赁时长" onChange={(v) => emit({ escalationStart: String(v ?? '') })} />
              </FormItem>
              <FormItem label={'递增周期（每 N ' + (t.escalationMode === 'month' ? '月' : '年') + '）'} required disabled={L.lease}>
                <InputNumber style={{ width: '100%' }} value={Number(t.escalationCycle) || undefined} disabled={L.lease} placeholder="≥1，不超过租赁时长" onChange={(v) => emit({ escalationCycle: String(v ?? '') })} />
              </FormItem>
              <FormItem label="递增率" required disabled={L.lease}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
                  <InputNumber style={{ flex: 1 }} value={Number(t.escalationRate) || undefined} disabled={L.lease} placeholder="最多两位小数" onChange={(v) => emit({ escalationRate: String(v ?? '') })} />
                  <span>%</span>
                </div>
              </FormItem>
            </>
          )}
          {areaRequired && (
            <FormItem label="月租金计价方式" help="切换后下方限价单位与底价公式同步变化，须重新录入月租金限价" disabled={L.price}>
              <Radio.Group
                value={t.pricingMode === 'perAreaMonth' ? 'perAreaMonth' : 'perSqmMonth'}
                disabled={L.price}
                onChange={(e) => emit({ pricingMode: e.target.value })}
              >
                <Radio value="perSqmMonth">按每平方米 / 月</Radio>
                <Radio value="perAreaMonth">按总面积（{t.area || '—'} 平方米）/ 月</Radio>
              </Radio.Group>
            </FormItem>
          )}
          <FormItem
            label="底价（月租金）"
            required
            help="单位由上方计价方式决定；切换后须重新录入"
            disabled={L.price}
            {...fe(errs, errBase, 'stockLimit')}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320 }}>
              <InputNumber
                style={{ flex: 1 }}
                value={Number(t.stockLimit) || undefined}
                disabled={L.price}
                placeholder="请输入底价（月租金）"
                onChange={(v) => emit({ stockLimit: Number(v) || 0 })}
              />
              <span>{t.pricingMode === 'perAreaMonth' ? '元 / 月' : '元 / 平方米 / 月'}</span>
            </div>
          </FormItem>
          <FormItem label="底价（总价）" required help={'按底价公式自动计算：' + (t.pricingMode === 'perAreaMonth' ? '租赁时长 × 底价（月租金）' : '租赁面积 × 租赁时长 × 底价（月租金）')} disabled={L.price}>
            <span>{leaseTotal(t) ? leaseTotal(t) + ' 元' : '—'}</span>
          </FormItem>
          {isAuction && (
            <>
              <FormItem label="加价幅度" help="每次出价须比当前最高价高出此金额；单次涨幅须为加价幅度的整数（1~9）倍" disabled={L.price}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
                  <InputNumber style={{ flex: 1 }} value={t.priceIncrement || 500} disabled={L.price} onChange={(v) => emit({ priceIncrement: Number(v) || 500 })} />
                  <span>元</span>
                </div>
              </FormItem>
              <FormItem
                label="推荐加价幅度"
                help={'加价幅度说明：1.' + ft.party + '单次报价涨幅须为加价幅度的整数（1~9）倍；2.为提升报价效率，引入充分竞争，建议加价幅度设置为底价的0.1%~3%'}
                disabled={L.price}
              >
                <span>{recBase ? Math.round(recBase * 0.001) + ' ~ ' + Math.round(recBase * 0.03) + ' 元' : '—'}</span>
              </FormItem>
            </>
          )}
        </>
      )}
      {!isLease && isAuction && (
        <>
          <FormItem label="底价" required disabled={L.price} {...fe(errs, errBase, 'price')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320 }}>
              <InputNumber style={{ flex: 1 }} value={Number(t.price) || undefined} disabled={L.price} placeholder={ft.party + '出价不得低于此价格'} onChange={(v) => emit({ price: Number(v) || 0 })} />
              <span>元</span>
            </div>
          </FormItem>
          <FormItem label="加价幅度" help="每次出价须比当前最高价高出此金额；单次涨幅须为加价幅度的整数（1~9）倍" disabled={L.price}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
              <InputNumber style={{ flex: 1 }} value={t.priceIncrement || 500} disabled={L.price} onChange={(v) => emit({ priceIncrement: Number(v) || 500 })} />
              <span>元</span>
            </div>
          </FormItem>
          <FormItem
            label="推荐加价幅度"
            help={'加价幅度说明：1.' + ft.party + '单次报价涨幅须为加价幅度的整数（1~9）倍；2.为提升报价效率，引入充分竞争，建议加价幅度设置为底价的0.1%~3%'}
            disabled={L.price}
          >
            <span>{recBase ? Math.round(recBase * 0.001) + ' ~ ' + Math.round(recBase * 0.03) + ' 元' : '—'}</span>
          </FormItem>
        </>
      )}
      {!isLease && !isAuction && (
        <>
          <FormItem label="底价" required disabled={L.price} {...fe(errs, errBase, 'price')}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 320 }}>
              <InputNumber
                style={{ flex: 1 }}
                value={Number(t.price) || undefined}
                disabled={L.price}
                placeholder={t.mode === 'one-time' ? ft.party + '报价不得低于此金额' : '报价低于此金额的响应文件将被拒绝'}
                onChange={(v) => emit({ price: Number(v) || 0 })}
              />
              <span>元</span>
            </div>
          </FormItem>
        </>
      )}

      {/* ⑤/⑥ 报名设置与竞价时间（在线竞价）／⑤ 报价时间（一次报价） */}
      {isAuction && (
        <>
          {sec('报名设置', 'sec-signup')}
          <SignupFields t={t} onChange={emit} disabled={L.time} errs={errs} errBase={errBase} />
          {/* 竞价时间（2026-11-26 用户裁决：倒计时模式亦公示竞价时长 / 延时周期设置） */}
          {sec('竞价时间', 'sec-bidtime')}
          <AuctionTimeFields t={t} onChange={emit} disabled={L.time} errs={errs} errBase={errBase} />
        </>
      )}
      {!isAuction && (
        <>
          {sec('报价时间', 'sec-quotetime')}
          <QuoteTimeFields t={t} onChange={emit} disabled={L.time} scoreLock={scoreLock} errs={errs} errBase={errBase} />
        </>
      )}

      {/* ⑦ 成交规则（仅一次报价；成交方式已在「竞价方式」分区选择，D-19） */}
      {!isAuction && (
        <>
          {sec('成交规则', 'sec-rule')}
          <Grid>
            <FormItem label={'参与且满足要求' + ft.party + '（不少于）'} required disabled={L.rule} help="报价截止后不足则本标的自动废标">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 200 }}>
                <InputNumber min={1} style={{ flex: 1 }} value={t.minBidders || 3} disabled={L.rule} onChange={(v) => emit({ minBidders: Number(v) || 3 })} />
                <span>家</span>
              </div>
            </FormItem>
            <FormItem
              label="响应文件"
              disabled={L.rule || scoreLock}
              help={scoreLock ? '评分最高成交强制必传' : '默认否'}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <Switch
                  checked={!!t.responseRequired}
                  disabled={L.rule || scoreLock}
                  onChange={(v) => emit({ responseRequired: v })}
                />
                {t.responseRequired && <span style={{ color: 'rgba(0,0,0,.45)' }}>开启后须填写响应文件要求</span>}
              </div>
            </FormItem>
            {t.responseRequired && (
              <FormItem label="响应文件要求" required full disabled={L.rule} {...fe(errs, errBase, 'responseNote')}>
                <Input.TextArea rows={2} value={t.responseNote} disabled={L.rule} placeholder="请填写响应文件要求" onChange={(e) => emit({ responseNote: e.target.value })} />
              </FormItem>
            )}
          </Grid>
        </>
      )}

      {/* ⑦ 竞买要求 */}
      {sec(ft.party + '要求', 'sec-req')}
      <FormItem label={ft.party + '用户类型要求'} required disabled={L.req}>
        <Radio.Group
          value={t.buyerType === 'both' ? 'both' : 'enterprise'}
          disabled={L.req}
          onChange={(e) => emit({ buyerType: e.target.value })}
        >
          <Radio value="enterprise">仅企业用户</Radio>
          <Radio value="both">企业用户或个人用户</Radio>
        </Radio.Group>
      </FormItem>
      <FormItem label="必传资质上传要求" wide help={'支持手动新增、从常用分组或历史项目带入；单条 ≤200 字符，' + ft.party + '报名时须逐项上传'} disabled={L.req}>
        <div>
          {(t.quals || []).map((q, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px dashed #f0f0f0' }}>
              <span style={{ flex: 1 }}>{q}</span>
              <Button type="primary" size="small" disabled={L.req} onClick={() => setQualOpen(true)}>
                编辑
              </Button>
              <Button className="btn-danger-tint" size="small" disabled={L.req} onClick={() => emit({ quals: t.quals.filter((_, j) => j !== i) })}>
                移除
              </Button>
            </div>
          ))}
          <Button type="primary" style={{ marginTop: 8 }} disabled={L.req} onClick={() => setQualOpen(true)}>
            ＋ 新增资质上传要求
          </Button>
        </div>
      </FormItem>
      {qualOpen && (
        <QualSettingsModal
          value={t.quals || []}
          onConfirm={(next) => {
            emit({ quals: next });
            setQualOpen(false);
          }}
          onClose={() => setQualOpen(false)}
        />
      )}
      {/* 2026-11-23 C-97：在线竞价亦可启用原承租人优先承租权（竞拍大厅侧原承租人按最高价等价出价，另一服务实施） */}
      {isAuction && (
        <Alert
          type="info"
          showIcon
          style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }}
          message={<>在线竞价亦可启用原承租人优先承租权：竞拍大厅中原承租人可按当前竞拍最高价等价出价（与最高价一致、不加价）。</>}
        />
      )}
      <FormItem
        label="原承租人优先承租权"
        help="＝是时须填写原承租人；同等条件下优先承租"
        disabled={L.req}
      >
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <Switch checked={!!t.priorityRight} disabled={L.req} onChange={(v) => emit({ priorityRight: v })} />
          <span>启用</span>
        </div>
      </FormItem>
      {t.priorityRight && (
        <PriorityTenantFields
          buyerType={t.buyerType === 'both' ? 'both' : 'enterprise'}
          disabled={L.req}
          value={{ inLibrary: t.priorityInLibrary !== false, name: t.priorityTenant || '', cert: t.priorityTenantCert || '' }}
          onChange={(v) => emit({ priorityInLibrary: v.inLibrary, priorityTenant: v.name, priorityTenantCert: v.cert })}
          markers={{ name: mk('priorityTenant'), cert: mk('priorityTenantCert') }}
        />
      )}
      <FormItem label={'其他' + ft.party + '要求'} disabled={L.req}>
        <Input.TextArea
          rows={2}
          value={t.bidRequirements}
          disabled={L.req}
          placeholder={'对' + ft.party + '的特殊要求或限制，例如：需具备建筑工程施工总承包二级及以上资质、不接受联合体'}
          onChange={(e) => emit({ bidRequirements: e.target.value })}
        />
      </FormItem>

      {/* ⑧ 竞租 / 竞买保证金（2026-12-25 用户裁决 Q6 / Q12） */}
      {sec(ft.deposit, 'sec-deposit')}
      <FormItem label="是否缴纳保证金" required full disabled={L.deposit}>
        <Radio.Group
          value={t.depositRequired === false ? 'no' : 'yes'}
          disabled={L.deposit}
          onChange={(e) => emit({ depositRequired: e.target.value === 'yes' })}
        >
          <Radio value="yes">是</Radio>
          <Radio value="no">否</Radio>
        </Radio.Group>
      </FormItem>
      {t.depositRequired !== false && (
        <>
          <FormItem label={ft.deposit + '缴纳方式'} required full disabled={L.deposit}>
            <Radio.Group
              value={t.depositWay || DEPOSIT_WAYS[0]}
              disabled={L.deposit}
              onChange={(e) => emit({ depositWay: e.target.value })}
              options={DEPOSIT_WAYS.map((w) => ({ value: w, label: w }))}
            />
          </FormItem>
          {(() => {
            const dinfo = depositInfo(isLease)[t.depositWay || DEPOSIT_WAYS[0]];
            return dinfo && dinfo.desc ? (
              <Alert
                type="info"
                showIcon
                style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }}
                message={
                  <div>
                    <div>
                      <b>{dinfo.label}：</b>
                      <span dangerouslySetInnerHTML={{ __html: dinfo.desc }} />
                    </div>
                  </div>
                }
              />
            ) : null;
          })()}
          <Grid>
            <FormItem label={ft.deposit + '金额'} required disabled={L.deposit} marker={mk('deposit')} {...fe(errs, errBase, 'deposit')}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
                <InputNumber style={{ flex: 1 }} value={Number(t.deposit) || undefined} disabled={L.deposit} onChange={(v) => emit({ deposit: Number(v) || 0 })} />
                <span>元</span>
              </div>
            </FormItem>
            <FormItem label="开户行" required disabled={L.deposit}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', maxWidth: 420 }}>
                <Input
                  style={{ flex: 1 }}
                  value={t.depositBank ?? DEFAULT_DEPOSIT_ACCOUNT.bank}
                  disabled={L.deposit}
                  onChange={(e) => emit({ depositBank: e.target.value })}
                />
                <Button type="primary" disabled={L.deposit} onClick={() => openTab('/admin/guarantee-detail')}>
                  账户设置
                </Button>
              </div>
            </FormItem>
            <FormItem label="账户名" required disabled={L.deposit}>
              <Input
                value={t.depositAccountName ?? DEFAULT_DEPOSIT_ACCOUNT.name}
                disabled={L.deposit}
                onChange={(e) => emit({ depositAccountName: e.target.value })}
              />
            </FormItem>
            <FormItem label="账号" required disabled={L.deposit}>
              <Input
                value={t.depositAccountNo ?? DEFAULT_DEPOSIT_ACCOUNT.no}
                disabled={L.deposit}
                onChange={(e) => emit({ depositAccountNo: e.target.value })}
              />
            </FormItem>
          </Grid>
        </>
      )}

      {/* ⑨ 相关附件（Q8：附件分区放页面最后） */}
      {sec('相关附件', 'sec-attach')}
      <div style={{ marginLeft: 160, maxWidth: 720 }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <Button
            type="primary"
            disabled={!!L.basic}
            onClick={() => emit({ attaches: [...(t.attaches || []), ['标的附件-' + ((t.attaches || []).length + 1) + '.pdf', '318 KB']] as [string, string][] })}
          >
            ＋ 点击上传
          </Button>
          {mk('attaches')}
        </div>
        <div style={{ fontSize: 13, lineHeight: '30px', marginTop: 8 }}>
          {(t.attaches || []).map(([nm, sz], i) => (
            <div key={i}>
              {nm}　<span style={{ color: 'rgba(0,0,0,.45)' }}>{sz}</span>　
              <a style={{ color: '#1890ff' }} onClick={() => emit({ attaches: (t.attaches || []).filter((_, j) => j !== i) })}>移除</a>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 10, fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
          最多 5 个、单个 ≤50MB，支持 doc/docx/xls/xlsx/ppt/pptx/txt/pdf/图片/rar/zip。
        </div>
      </div>

    </div>
  );
}

/* ---------- 标的时间字段组（2026-11-19 排版调整：原「时间设置」拆分为「报名设置 / 竞价时间 / 报价时间」三个分区） ---------- */

/** datetime 字符串加 N 分钟（竞价结束时间自动重算用） */
function addMin(dt: string, mins: number) {
  if (!dt) return '';
  const d = new Date(dt.replace(' ', 'T'));
  if (isNaN(d.getTime())) return '';
  const out = new Date(d.getTime() + mins * 60000);
  const p = (x: number) => (x < 10 ? '0' + x : '' + x);
  return out.getFullYear() + '-' + p(out.getMonth() + 1) + '-' + p(out.getDate()) + 'T' + p(out.getHours()) + ':' + p(out.getMinutes());
}

interface TimeFieldsProps {
  t: Target;
  onChange: (patch: Partial<Target>) => void;
  disabled?: boolean;
  /** 「下一步」校验错误 map（key＝字段名，value＝红色提示文案；2026-11-25 用户裁决） */
  errs?: Record<string, string>;
  /** 错误锚点前缀（滚动定位 id 前缀，如 't0.'） */
  errBase?: string;
}

/** 校验错误小工具：error 文案 + 滚动锚点 id */
function fe(errs: TimeFieldsProps['errs'], errBase: TimeFieldsProps['errBase'], k: string) {
  return { error: errs?.[k], fieldId: errs?.[k] ? errBase + k : undefined };
}

/** 报名设置字段（仅在线竞价；倒计时模式无固定报名截止时间；字段组件单源见 trade-fields.tsx） */
function SignupFields({ t, onChange, disabled, errs, errBase }: TimeFieldsProps) {
  if ((t.auctionSubMode || 'standard') === 'countdown') {
    return (
      <>
        {/* 2026-11-26 用户裁决：长期挂网模式报名开始时间设置与非长期挂网模式一致 */}
        <SignupStartFields
          mode={t.signupStartMode}
          start={t.signupStart}
          disabled={disabled}
          onChange={onChange}
          error={errs?.['signupStart']}
          fieldId={errs?.['signupStart'] ? errBase + 'signupStart' : undefined}
        />
        <RegCountdownFields regDuration={t.regDuration || 24} auditDuration={t.auditDuration ?? 24} disabled={disabled} onChange={onChange} />
      </>
    );
  }
  return (
    <>
      <SignupStartFields
        mode={t.signupStartMode}
        start={t.signupStart}
        disabled={disabled}
        before={t.signupEnd}
        onChange={onChange}
        error={errs?.['signupStart']}
        fieldId={errs?.['signupStart'] ? errBase + 'signupStart' : undefined}
      />
      <FormItem label="报名截止时间" required disabled={disabled} {...fe(errs, errBase, t.signupStart && t.signupEnd && t.signupEnd <= t.signupStart ? 'signupOrder' : 'signupEnd')}>
        <DateTimeField value={t.signupEnd} sep="T" after={t.signupStart || undefined} before={t.signupAuditEnd || undefined} disabled={disabled} title="须晚于报名开始时间" onChange={(v) => onChange({ signupEnd: v })} />
      </FormItem>
      <FormItem label="报名审核起止时间" wide help="审核开始＝报名截止时间；审核截止须晚于报名截止，建议至少间隔 1 小时" disabled={disabled}>
        <div style={{ display: 'flex', gap: 8 }}>
          {/* 审核开始＝报名截止时间（只读展示） */}
          <DateTimeField value={t.signupEnd} sep="T" disabled />
          <DateTimeField value={t.signupAuditEnd || ''} sep="T" after={t.signupEnd || undefined} before={t.auctionStart || undefined} disabled={disabled} onChange={(v) => onChange({ signupAuditEnd: v })} />
        </div>
      </FormItem>
    </>
  );
}

/** 竞价时间字段（仅在线竞价；倒计时模式＝竞价时长 / 延时周期设置，固定期限＝起止时间） */
function AuctionTimeFields({ t, onChange, disabled, errs, errBase }: TimeFieldsProps) {
  /* 倒计时竞价（长期挂网）：无固定竞价起止时间，公示竞价时长与延时周期（2026-11-26 用户裁决） */
  if ((t.auctionSubMode || 'standard') === 'countdown') {
    return (
      <CountdownBidFields
        quoteHours={t.quoteHours ?? 1}
        quoteMinutes={t.quoteMinutes ?? 0}
        delayCycle={t.delayCycle ?? 5}
        disabled={disabled}
        onChange={onChange}
        error={errs?.['bidDuration']}
        fieldId={errs?.['bidDuration'] ? errBase + 'bidDuration' : undefined}
      />
    );
  }
  return (
    <>
      <FormItem label="竞价开始时间" required disabled={disabled} {...fe(errs, errBase, t.signupEnd && t.auctionStart && t.auctionStart <= t.signupEnd ? 'auctionOrder' : 'auctionStart')}>
        <DateTimeField value={t.auctionStart} sep="T" after={t.signupAuditEnd || t.signupEnd || undefined} hourRange={['9:00', '18:00']} disabled={disabled} title="可选范围 9:00~18:00" onChange={(v) => onChange({ auctionStart: v })} />
      </FormItem>
      <FormItem label="竞价时长" required help="竞拍大厅开放后的竞价持续时长，不能短于 1 小时" disabled={disabled} {...fe(errs, errBase, 'bidDuration')}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', maxWidth: 320 }}>
          <InputNumber min={0} style={{ flex: 1, minWidth: 0 }} value={t.quoteHours ?? 1} disabled={disabled} onChange={(v) => onChange({ quoteHours: Number(v) || 0 })} />
          <span style={{ whiteSpace: 'nowrap' }}>小时</span>
          <InputNumber min={0} style={{ flex: 1, minWidth: 0 }} value={t.quoteMinutes ?? 0} disabled={disabled} onChange={(v) => onChange({ quoteMinutes: Number(v) || 0 })} />
          <span style={{ whiteSpace: 'nowrap' }}>分钟</span>
        </div>
      </FormItem>
      <FormItem label="竞拍截止时间" help="按「竞价时长」随竞价开始时间自动重算、只读">
        <Input
          value={(() => {
            const end = addMin(t.auctionStart, (t.quoteHours ?? 1) * 60 + (t.quoteMinutes ?? 0));
            return end ? end.replace('T', ' ') : '—';
          })()}
          readOnly
          style={{ background: '#fafafa', maxWidth: 260 }}
        />
      </FormItem>
      <FormItem label="延时周期" help="竞价结束前 5 分钟内出价则延时 5 分钟" disabled={disabled}>
        <span>5 分钟</span>
      </FormItem>
    </>
  );
}

/** 报价时间字段（一次报价） */
function QuoteTimeFields({ t, onChange, disabled, scoreLock, errs, errBase }: TimeFieldsProps & { scoreLock?: boolean }) {
  return (
    <>
      <FormItem label="报价时间模式" required disabled={disabled}>
        <Radio.Group
          value={t.quoteTimeMode || 'pub_notice'}
          disabled={disabled}
          onChange={(e) => onChange({ quoteTimeMode: e.target.value })}
        >
          <Radio value="pub_notice">公告发布后即可报价</Radio>
          <Radio value="specified_time">指定时间范围内报价</Radio>
        </Radio.Group>
      </FormItem>
      <FormItem label="报价开始时间" required disabled={disabled} {...fe(errs, errBase, 'quoteStart')}>
        {(t.quoteTimeMode || 'pub_notice') === 'specified_time' ? (
          <DateTimeField value={t.quoteStart} sep="T" before={t.quoteEnd || undefined} disabled={disabled} title="须早于报价截止时间" onChange={(v) => onChange({ quoteStart: v })} />
        ) : (
          <Input value="公告发布后" disabled />
        )}
      </FormItem>
      <FormItem
        label="报价截止时间"
        required
        disabled={disabled}
        help={scoreLock ? '响应文件、评分材料与报价须在截止时间前提交' : '密封报价须在截止时间前提交，截止时间即为开标时间'}
        {...fe(errs, errBase, t.quoteStart && t.quoteEnd && t.quoteEnd <= t.quoteStart ? 'quoteOrder' : 'quoteEnd')}
      >
        <DateTimeField
          value={t.quoteEnd}
          sep="T"
          after={t.quoteStart || undefined}
          disabled={disabled}
          title={scoreLock ? '响应文件、评分材料与报价须在截止时间前提交' : '密封报价须在截止时间前提交，截止时间即为开标时间'}
          onChange={(v) => onChange({ quoteEnd: v })}
        />
      </FormItem>
      {/* 2026-12-21 C-100 一次报价·自动延期标的级配置（与时间设置同区；在线竞价不提供） */}
      <FormItem
        label="是否启用自动延期"
        disabled={disabled}
        help="启用自动延期后，如项目流标，项目将根据延期时间值自动延期"
      >
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <Switch
            checked={!!t.autoDelay}
            disabled={disabled}
            onChange={(v) => onChange({ autoDelay: v })}
          />
        </div>
      </FormItem>
      {t.autoDelay && (
        <FormItem
          label="延期时间（天）"
          required
          disabled={disabled}
          help="正整数、无上限；报价截止时参与人数不足则自动延期相应天数并重新开放报价，原报价数据保留"
          {...fe(errs, errBase, 'delayTimeValue')}
        >
          <InputNumber
            style={{ width: 200 }}
            value={t.delayTimeValue === '' || t.delayTimeValue == null ? null : Number(t.delayTimeValue)}
            disabled={disabled}
            placeholder="请输入延期天数"
            onChange={(v) => onChange({ delayTimeValue: v == null ? '' : v })}
          />
        </FormItem>
      )}
      <Alert
        type="info"
        showIcon
        style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }}
        message={
          t.autoDelay ? (
            <>已启用自动延期：报价截止时参与人数不足将自动延期 <b>{t.delayTimeValue || '—'}</b> 天并重新开放报价（不自动废标）；每轮延期公告留存、仅展示最近一次。</>
          ) : (
            <>建议公示期不少于 <b>7 日</b>；报价截止到点自动截止，未启用自动延期时参与人数不足将自动废标。</>
          )
        }
      />
    </>
  );
}
