/* =========================================================
   资格审核——移植 asset-lease-v2/admin/registration.html
   入口：标的列表「资格审核」/ 标的详情「资格审核」，携带 ?no=<标的编号>（新标签页打开）
   - 概要条：标的、报名家数、待审核/已通过/已退回、竞价方式、报名截止、审核截止、竞价开始
   - 报名列表：勾选、通过、退回（理由必填）、查看详情、报名材料预览
   - 「报名材料」列：资质附件条目＝「材料名称 · 文件名」（C-93）直接平铺不挂组名，
     响应文件＝文件名（C-94）保留组名；必传项缺失红字提示；在线竞价无响应文件组
   - 报名详情抽屉与标的详情页共用 SignupDetailBody（2026-11-12 用户裁决）
   - 延长审查时间：按 C-85 口径只跳转补遗·延期，不弹窗、不独立保存
   - 批量下载资质附件：模拟打包当前标的全部报名竞租方/竞买方上传的文件
     （压缩包按竞租方/竞买方名称分组，资质附件以材料项命名、响应文件保留原文件名；
     在线竞价本就无响应文件，报价类按 responseRequired 配置出现）
   - 一键通过：弹框确认后一次性通过全部材料齐全的「审核中」记录，
     存在必传材料缺失的记录默认剔除、提示人工逐条审核（2026-11-23 用户裁决）
   ========================================================= */

import React, { useMemo, useState } from 'react';
import { SignupDetailBody, signupDetailOf } from './bid-detail-shared';
import { Alert, Button, Checkbox, Drawer, Input, Modal, Select, Table, Tag, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap, TargetTabs } from '../../ui';
import { batch, batches, rules, useStoreVersion } from '../../domain';
import type { Batch, TargetView } from '../../domain';
import { findRow } from './project-rows';
import { FlowSteps } from './flow-steps';

const { TextArea } = Input;

export type SignupStatus = 'reviewing' | 'passed' | 'rejected' | 'expired';

export interface SignupFile {
  /** 材料名称（项目资质要求清单项，见 SIGNUP_REQUIRE_ITEMS）——附件含义以此判定，不看文件名 */
  req: string;
  name: string;
  size: string;
  required: boolean;
}

export interface SignupRow {
  id: string;
  name: string;
  kind: '机构' | '个人';
  sub: string;
  time: string;
  /** 资质附件（按材料项） */
  files: SignupFile[];
  /** 响应文件（无分册清单，仅文件名；在线竞价为空） */
  respFiles: { name: string; size: string }[];
  /** 项目配置「响应文件」 */
  respRequired: boolean;
  status: SignupStatus;
  reason?: string;
}

/** 项目资质要求清单（`QuoteRequire` 演示口径）：报名报价页按此逐项上传，审核页据此标注附件含义 */
export const SIGNUP_REQUIRE_ITEMS: Record<'机构' | '个人', { label: string; required: boolean }[]> = {
  机构: [
    { label: '营业执照（副本）', required: true },
    { label: '法定代表人身份证明', required: true },
    { label: '近三年审计报告', required: false },
  ],
  个人: [{ label: '身份证明', required: true }],
};

/** 按身份 + 已传材料列出缺失的必传材料项（`REQ-45`，审核页 / 报名详情 / 报价详情共用） */
export function missingOf(kind: '机构' | '个人', files: SignupFile[]): string[] {
  return SIGNUP_REQUIRE_ITEMS[kind]
    .filter((it) => it.required && !files.some((f) => f.req === it.label))
    .map((it) => it.label);
}

/** 该报名缺失的必传材料项（审核页红字提示 / 退回依据，`REQ-45`） */
export function missingRequires(r: SignupRow): string[] {
  return missingOf(r.kind, r.files);
}

/** 响应文件是否缺失（配置必传但未上传，`REQ-55`） */
export function missingResponse(r: SignupRow): boolean {
  return r.respRequired && r.respFiles.length === 0;
}

export const STATUS_META: Record<SignupStatus, { text: string; color?: string }> = {
  reviewing: { text: '审核中', color: 'orange' },
  passed: { text: '已通过', color: 'success' },
  rejected: { text: '已退回', color: 'error' },
  expired: { text: '报名未审核' },
};

/** 材料大类小标题（报名材料列 / 预览弹窗共用，C-94） */
const GROUP_TITLE: React.CSSProperties = { fontSize: 12, color: 'rgba(0,0,0,.45)' };

/* 竞租方/竞买方演示池：按标的序号轮转，保证不同标的看到不同报名名单 */
const BUYER_POOL: Omit<SignupRow, 'id' | 'time' | 'files' | 'respFiles' | 'respRequired' | 'status'>[] = [
  { name: '重庆渝中商贸有限公司', kind: '机构', sub: '联系人：王*军　|　138****6621' },
  { name: '重庆江北置业发展有限公司', kind: '机构', sub: '联系人：刘*莉　|　139****3388' },
  { name: '陈*明', kind: '个人', sub: '个人竞买（需符合项目说明）　|　137****9902' },
  { name: '重庆南岸商业管理有限公司', kind: '机构', sub: '联系人：周*华　|　136****7719' },
  { name: '重庆九龙坡物资有限公司', kind: '机构', sub: '联系人：何*平　|　135****2208' },
  { name: '重庆沙坪坝实业有限公司', kind: '机构', sub: '联系人：赵*敏　|　133****5566' },
  { name: '李*芳', kind: '个人', sub: '个人竞买（需符合项目说明）　|　130****1188' },
  { name: '重庆巴南建设投资有限公司', kind: '机构', sub: '联系人：孙*强　|　132****4477' },
];

const STATUS_CYCLE: SignupStatus[] = ['reviewing', 'reviewing', 'reviewing', 'passed', 'passed', 'rejected'];

/** 演示文件名（刻意混杂竞租方/竞买方自命名：同一材料项的文件名并不统一） */
const FILE_NAMES: Record<string, { names: string[]; size: string }> = {
  '营业执照（副本）': { names: ['营业执照（副本）.pdf', '微信图片_20261005101233.jpg', 'IMG_20261003_164420.jpg'], size: '642 KB' },
  法定代表人身份证明: { names: ['法定代表人身份证明.pdf', '扫描件(1).pdf', '身份证正反面.jpg'], size: '318 KB' },
  近三年审计报告: { names: ['近三年审计报告.pdf', '审计报告2023-2025.pdf'], size: '5.6 MB' },
  身份证明: { names: ['身份证明.jpg', '身份证.jpg'], size: '186 KB' },
};

/** 响应文件演示文件名（无分册清单，竞租方/竞买方自命名） */
const RESP_NAMES = ['响应文件.pdf', '响应文件-盖章件.pdf', '扫描全能王 2026-10-05 15.20.pdf'];

/** 报名演示数据源（项目详情「报名情况 / 报名明细」与资格审核页共用，保证口径一致）
 *  2026-12-21 C-101：count 缺省 6 家；无人报名标的传 0（取消长期挂网门控演示） */
export function makeSignups(tIdx: number, responseRequired = false, count = 6): SignupRow[] {
  const start = (tIdx * 2) % BUYER_POOL.length;
  /* 响应文件是否必传取标的级配置 `responseRequired`（REQ-V4-04；在线竞价恒为否） */
  const respReq = responseRequired;
  const n = Math.max(0, Math.min(count, BUYER_POOL.length));
  /* 每个标的保留一条「必传项缺失」记录，供审核页红字提示演示 */
  let missingShown = false;
  return Array.from({ length: n }, (_, i) => {
    const b = BUYER_POOL[(start + i) % BUYER_POOL.length];
    const status = STATUS_CYCLE[(i + tIdx) % STATUS_CYCLE.length];
    const files: SignupFile[] = SIGNUP_REQUIRE_ITEMS[b.kind]
      /* 选传项只在部分报名里出现（未上传选传项属正常态） */
      .filter((it) => it.required || i % 3 === 0)
      .map((it) => {
        const demo = FILE_NAMES[it.label];
        return { req: it.label, required: it.required, size: demo.size, name: demo.names[i % demo.names.length] };
      });
    if (!missingShown && b.kind === '机构') {
      const k = files.findIndex((f) => f.req === '法定代表人身份证明');
      if (k >= 0) {
        files.splice(k, 1);
        missingShown = true;
      }
    }
    return {
      id: 'S' + tIdx + '-' + i,
      ...b,
      time: '2026-10-0' + ((i + tIdx) % 9 + 1) + ' 1' + (i % 9) + ':2' + (i % 9) + ':0' + (i % 9),
      files,
      respFiles: respReq ? [{ name: RESP_NAMES[(i + tIdx) % RESP_NAMES.length], size: '3.' + (i % 9) + ' MB' }] : [],
      respRequired: respReq,
      status,
      reason: status === 'rejected' ? '资质附件不清晰' : undefined,
    };
  });
}

/** 'MM-DD HH:mm' → '2026-MM-DD HH:mm'；无法解析返回原值 */
export function fullTime(v?: string): string {
  if (!v || v === '—') return '—';
  return /^\d{2}-\d{2}/.test(v) ? '2026-' + v : v;
}

/** 在 'MM-DD HH:mm' 上加天数（演示用，统一按 2026 年计算） */
export function addDays(v: string, days: number): string {
  const m = /^(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/.exec(v);
  if (!m) return fullTime(v);
  const d = new Date(2026, Number(m[1]) - 1, Number(m[2]) + days, Number(m[3]), Number(m[4]));
  const p = (n: number) => String(n).padStart(2, '0');
  return `2026-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function rangeOf(v?: string): [string, string] | null {
  if (!v || !v.includes('~')) return null;
  const [a, b] = v.split('~').map((s) => s.trim());
  return [a, b];
}

function Stat({ label, value, color }: { label: string; value: React.ReactNode; color?: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
      <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 500, color }}>{value}</span>
    </span>
  );
}

export function RegistrationPage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  useStoreVersion();

  const row = findRow(sp.get('no'));
  const list = batches.list();
  const pIdx = Math.min(Math.max(row ? row.pIdx : Number(sp.get('p') || 0), 0), list.length - 1);
  const p: Batch = list[pIdx] || list[0];
  const allViews: TargetView[] = p.targets.map((_, i) => batch.view(i, pIdx));
  const views = row?.targetCount ? allViews.slice(0, row.targetCount) : allViews;

  const [tIdx, setTIdx] = useState(0);
  const view = views[Math.min(tIdx, views.length - 1)];
  const PT = view.terms.party;

  /* 每个标的的报名数据（本地演示，操作后实时变更） */
  const [data, setData] = useState<Record<number, SignupRow[]>>({});
  const signups = useMemo(
    () => data[tIdx] || makeSignups(tIdx, view.responseRequired, view.signupCount),
    [data, tIdx, view.responseRequired, view.signupCount],
  );
  const patch = (fn: (rows: SignupRow[]) => SignupRow[]) =>
    setData((d) => ({ ...d, [tIdx]: fn(d[tIdx] || makeSignups(tIdx, view.responseRequired, view.signupCount)) }));

  /* 筛选（点「查询」才生效，与老系统一致） */
  const [kw, setKw] = useState('');
  const [st, setSt] = useState('全部');
  const [kind, setKind] = useState('全部');
  const [applied, setApplied] = useState({ kw: '', st: '全部', kind: '全部' });
  const filtered = signups.filter(
    (s) =>
      (!applied.kw || s.name.includes(applied.kw) || s.sub.includes(applied.kw)) &&
      (applied.st === '全部' || STATUS_META[s.status].text === applied.st) &&
      (applied.kind === '全部' || s.kind === applied.kind),
  );

  const stats = {
    total: signups.length,
    reviewing: signups.filter((s) => s.status === 'reviewing').length,
    passed: signups.filter((s) => s.status === 'passed').length,
    rejected: signups.filter((s) => s.status === 'rejected').length,
  };

  /* 勾选 / 批量通过 */
  const [checked, setChecked] = useState<string[]>([]);
  const [batchOpen, setBatchOpen] = useState(false);
  const [passRow, setPassRow] = useState<SignupRow | null>(null);
  const [rejectRow, setRejectRow] = useState<SignupRow | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [detailRow, setDetailRow] = useState<SignupRow | null>(null);
  const [attachRow, setAttachRow] = useState<SignupRow | null>(null);

  const passable = filtered.filter((s) => s.status === 'reviewing');
  const checkedReviewing = checked.filter((id) => signups.some((s) => s.id === id && s.status === 'reviewing'));

  /* 一键通过（2026-11-23 用户裁决）：只通过材料齐全的「审核中」记录，必传项缺失的默认剔除 */
  const [allPassOpen, setAllPassOpen] = useState(false);
  const reviewingRows = signups.filter((s) => s.status === 'reviewing');
  const incompleteReviewing = reviewingRows.filter((s) => missingRequires(s).length > 0 || missingResponse(s));
  const completeReviewing = reviewingRows.filter((s) => !incompleteReviewing.includes(s));

  const doAllPass = () => {
    const ids = completeReviewing.map((s) => s.id);
    patch((rows) => rows.map((s) => (ids.includes(s.id) && s.status === 'reviewing' ? { ...s, status: 'passed', reason: undefined } : s)));
    setAllPassOpen(false);
    message.success('一键通过已提交，共 ' + ids.length + ' 条，报名状态更新为「报名通过」');
  };

  /* 批量下载资质附件：模拟打包（原型不真实生成 zip），toast 反馈打包结果 */
  const doDownloadAll = () => {
    if (!signups.length) {
      message.warning('当前标的无报名记录，无可下载的附件');
      return;
    }
    const fileCount = signups.reduce((n, s) => n + s.files.length + s.respFiles.length, 0);
    const closeLoading = message.loading('正在打包 ' + signups.length + ` 家${PT}上传的文件…`, 0);
    setTimeout(() => {
      closeLoading();
      message.success(
        '已下载「' + view.code + '-资格审核材料.zip」（' + signups.length + ` 家${PT} / ` + fileCount + ' 个文件，' +
        `压缩包内按${PT}名称分组，资质附件以资质要求名称命名）`,
      );
    }, 900);
  };

  const doPass = (rowData: SignupRow) => {
    patch((rows) => rows.map((s) => (s.id === rowData.id ? { ...s, status: 'passed', reason: undefined } : s)));
    setPassRow(null);
    message.success('已通过，报名状态更新为「报名通过」');
  };

  const doReject = () => {
    if (!rejectRow) return;
    if (!rejectReason.trim()) {
      message.error('退回理由为必填项，请填写后再提交');
      return;
    }
    const id = rejectRow.id;
    patch((rows) => rows.map((s) => (s.id === id ? { ...s, status: 'rejected', reason: rejectReason.trim() } : s)));
    setRejectRow(null);
    setRejectReason('');
    message.success('已退回，报名状态更新为「报名未通过」');
  };

  /* 时间信息：按列表行的「报名 / 审核 / 竞价」解析；
     倒计时竞价〔长期挂网〕无固定起止时间，按长期挂网口径展示（2026-11-26 用户裁决） */
  const longTerm = view.auctionSubMode === 'countdown';
  const signupRange = rangeOf(row?.times.find((t) => t.k === '报名' || t.k === '报价')?.v);
  const auditRange = rangeOf(row?.times.find((t) => t.k === '审核')?.v);
  const bidRange = rangeOf(row?.times.find((t) => t.k === '竞价')?.v);
  const signupEnd = longTerm ? '长期挂网（无人参与则不设截止时间）' : signupRange ? fullTime(signupRange[1]) : '—';
  const auditEnd = longTerm ? '报名倒计时结束后自动开始' : auditRange ? fullTime(auditRange[1]) : signupRange ? addDays(signupRange[1], 1) : '—';
  const bidStart = longTerm ? '资格审核结束后自动开始' : bidRange ? fullTime(bidRange[0]) : '—';


  /* 步骤条：按竞价方式 × 是否启用评审派生；本页处于「资格审核」环节（报名审核） */
  const bidMode = row?.bid ? rules.modeOfText(row.bid) : views[0]?.bidMode || 'auction';
  const evalOn = rules.showEval(bidMode) && (rules.evalLocked(bidMode) || views.some((v) => v.evalOn));

  return (
    <PageWrap title="资格审核">
      {/* 项目上下文 */}
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        {row?.name || (p.targets[0]?.name || '')}　|　项目编号 {p.groupNo}
      </div>

      {/* 步骤条 */}
      <FlowSteps bidMode={bidMode} evalOn={evalOn} flowMode={view.flowMode} current="资格审核" />

      {/* 标的切换 */}
      {views.length > 1 && (
        <div style={{ marginBottom: 12 }}>
          <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginRight: 8 }}>标的</span>
          <TargetTabs
            shorts={views.map((v) => v.short)}
            current={tIdx}
            onSelect={(i) => {
              setTIdx(i);
              setChecked([]);
            }}
          />
        </div>
      )}

      {/* 概要条 */}
      <div
        style={{
          display: 'flex', flexWrap: 'wrap', gap: '10px 28px', background: '#fff',
          border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 16px', marginBottom: 12,
        }}
      >
        <Stat label="标的" value={view.code + ' ' + view.short} />
        <Stat label="报名家数" value={stats.total} />
        <Stat label="待审核" value={stats.reviewing} color="#faad14" />
        <Stat label="已通过" value={stats.passed} color="#1B7A33" />
        <Stat label="已退回" value={stats.rejected} color="#B4342F" />
        {/* 2026-11-26 用户裁决：模式标注用完整文案，不用 A/B 内部简称；一次报价无子模式不追加 */}
        <Stat label="竞价方式" value={(row?.bid || view.bidText) + (bidMode === 'auction' ? ' · ' + (longTerm ? '倒计时竞价（长期挂网）' : '固定期限竞价') : '')} />
        <Stat label="报名截止" value={signupEnd} />
        <Stat label="审核截止" value={auditEnd} />
        <Stat label="竞价开始" value={bidStart} />
      </div>

      {longTerm ? (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message={'本标的采用倒计时竞价（长期挂网）模式：有人报名后自动开始报名倒计时（' + view.regDuration + ' 小时），届满后自动开始资格审核，资格审核时长 ' + view.auditDuration + ' 小时。'}
        />
      ) : (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message={'距审核截止时间不足 24 小时（' + auditEnd + '），请尽快完成审核；超期未审的报名将自动置为「报名未审核」。'}
        />
      )}

      {/* 筛选 */}
      <div
        style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 12,
          background: '#fff', padding: 16, borderRadius: 8, border: '1px solid #f0f0f0', marginBottom: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>{PT}名称</div>
          <Input placeholder="机构名称 / 个人姓名" value={kw} onChange={(e) => setKw(e.target.value)} allowClear />
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>审核状态</div>
          <Select
            style={{ width: '100%' }}
            value={st}
            onChange={setSt}
            options={['全部', '审核中', '已通过', '已退回', '报名未审核'].map((s) => ({ value: s, label: s }))}
          />
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>身份</div>
          <Select
            style={{ width: '100%' }}
            value={kind}
            onChange={setKind}
            options={['全部', '机构', '个人'].map((s) => ({ value: s, label: s }))}
          />
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <Button type="primary" onClick={() => setApplied({ kw, st, kind })}>
            查询
          </Button>
          <Button
            onClick={() => {
              setKw('');
              setSt('全部');
              setKind('全部');
              setApplied({ kw: '', st: '全部', kind: '全部' });
            }}
          >
            重置
          </Button>
        </div>
      </div>

      {/* 报名列表（2026-11-12 用户裁决：延长审查时间 / 批量通过置于列表右上角） */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 12 }}>
          <Button onClick={doDownloadAll}>批量下载资质附件</Button>
          <Button
            onClick={() => {
              if (!reviewingRows.length) {
                message.warning('当前没有「审核中」的报名记录');
                return;
              }
              if (!completeReviewing.length) {
                message.warning('「审核中」的报名记录均存在必传材料缺失，请逐条人工审核');
                return;
              }
              setAllPassOpen(true);
            }}
          >
            一键通过
          </Button>
          <Button
            onClick={() =>
              navigate('/admin/addendum?type=late' + (row?.no ? '&no=' + row.no : '') + '&target=' + encodeURIComponent(view.code))
            }
          >
            延长审查时间
          </Button>
          <Button
            type="primary"
            onClick={() => {
              if (!checkedReviewing.length) {
                message.warning('请先勾选需要通过的报名记录');
                return;
              }
              setBatchOpen(true);
            }}
          >
            批量通过
          </Button>
        </div>
        <Table
          rowKey="id"
          size="middle"
          pagination={false}
          dataSource={filtered}
          rowSelection={{
            selectedRowKeys: checked,
            onChange: (keys) => setChecked(keys as string[]),
            getCheckboxProps: () => ({ disabled: false }),
          }}
          columns={[
            {
              title: `${PT}名称`,
              render: (_, r) => (
                <div>
                  <span>{r.name}</span> <Tag>{r.kind}</Tag>
                  <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>{r.sub}</div>
                </div>
              ),
            },
            { title: '报名时间', dataIndex: 'time', width: 170 },
            {
              title: '报名材料',
              width: 290,
              render: (_, r) => {
                const miss = missingRequires(r);
                const showResp = r.respFiles.length > 0 || r.respRequired;
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {r.files.map((f) => (
                      <div key={f.req} style={{ fontSize: 13 }}>
                        <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{f.req}</span>
                        <span style={{ margin: '0 6px', color: 'rgba(0,0,0,.25)' }}>·</span>
                        <a onClick={() => setAttachRow(r)} title={f.name}>
                          {f.name}
                        </a>
                      </div>
                    ))}
                    {miss.map((m) => (
                      <div key={m} style={{ fontSize: 12, color: '#ff4d4f' }}>
                        {m}（必传，缺失）
                      </div>
                    ))}
                    {showResp && (
                      <>
                        <div style={{ ...GROUP_TITLE, marginTop: 4 }}>响应文件</div>
                        {r.respFiles.map((f) => (
                          <div key={f.name} style={{ fontSize: 13 }}>
                            <a onClick={() => setAttachRow(r)} title={f.name}>
                              {f.name}
                            </a>
                          </div>
                        ))}
                        {missingResponse(r) && (
                          <div style={{ fontSize: 12, color: '#ff4d4f' }}>响应文件（必传，未上传）</div>
                        )}
                      </>
                    )}
                  </div>
                );
              },
            },
            {
              title: '审核状态',
              width: 160,
              render: (_, r) => (
                <div>
                  <Tag color={STATUS_META[r.status].color}>{STATUS_META[r.status].text}</Tag>
                  {r.status === 'rejected' && r.reason && (
                    <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>理由：{r.reason}</div>
                  )}
                  {r.status === 'expired' && (
                    <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>超期未审，系统自动置此状态</div>
                  )}
                </div>
              ),
            },
            {
              title: '操作',
              width: 180,
              render: (_, r) => {
                const canAct = r.status === 'reviewing';
                return (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <a
                      style={{ color: canAct ? '#1890ff' : 'rgba(0,0,0,.25)', cursor: canAct ? 'pointer' : 'not-allowed' }}
                      onClick={() => canAct && setPassRow(r)}
                    >
                      通过
                    </a>
                    <a
                      style={{ color: canAct ? '#1890ff' : 'rgba(0,0,0,.25)', cursor: canAct ? 'pointer' : 'not-allowed' }}
                      onClick={() => {
                        if (!canAct) return;
                        setRejectRow(r);
                        setRejectReason('');
                      }}
                    >
                      退回
                    </a>
                    <a style={{ color: '#1890ff' }} onClick={() => setDetailRow(r)}>
                      查看详情
                    </a>
                  </div>
                );
              },
            },
          ]}
        />
        <div style={{ marginTop: 12, fontSize: 13, color: 'rgba(0,0,0,.45)' }}>共 {filtered.length} 条</div>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginTop: 16 }}
        message="资质附件仅支持在线预览 / 下载，不支持在线编辑；退回理由必填。"
      />

      {/* 通过确认 */}
      <Modal
        open={!!passRow}
        title="确认通过报名"
        onCancel={() => setPassRow(null)}
        onOk={() => passRow && doPass(passRow)}
        okText="确认通过"
        cancelText="取消"
      >
        <div>确认将「{passRow?.name}」的报名状态置为「报名通过」？</div>
        <div style={{ marginTop: 12, fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
          通过后该{PT}将获得报价 / 竞价资格，操作记录写入流转记录。
        </div>
      </Modal>

      {/* 一键通过（材料齐全的审核中记录一次性通过，缺失项默认剔除） */}
      <Modal
        open={allPassOpen}
        title="一键通过"
        onCancel={() => setAllPassOpen(false)}
        onOk={doAllPass}
        okText="确认通过"
        cancelText="取消"
      >
        <div>
          当前标的「审核中」共 <b>{reviewingRows.length}</b> 条，其中材料齐全 <b>{completeReviewing.length}</b> 条，确认一次性通过？
        </div>
        {incompleteReviewing.length > 0 && (
          <Alert
            type="warning"
            showIcon
            style={{ marginTop: 12 }}
            message={'以下 ' + incompleteReviewing.length + ' 条存在必传材料缺失，默认不通过，需人工逐条审核：'}
            description={
              <ul style={{ margin: 0, paddingLeft: 18 }}>
                {incompleteReviewing.map((s) => {
                  const miss = [...missingRequires(s), ...(missingResponse(s) ? ['响应文件（必传，未上传）'] : [])].join('、');
                  return (
                    <li key={s.id} style={{ fontSize: 13 }}>
                      {s.name}：{miss}
                    </li>
                  );
                })}
              </ul>
            }
          />
        )}
        <div style={{ marginTop: 12, fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
          已通过 / 已退回 / 报名未审核的记录不受影响。
        </div>
      </Modal>

      {/* 批量通过 */}
      <Modal
        open={batchOpen}
        title="批量通过"
        onCancel={() => setBatchOpen(false)}
        onOk={() => {
          const ids = checkedReviewing;
          patch((rows) => rows.map((s) => (ids.includes(s.id) && s.status === 'reviewing' ? { ...s, status: 'passed' } : s)));
          setBatchOpen(false);
          setChecked([]);
          message.success('批量通过已提交，共 ' + ids.length + ' 条');
        }}
        okText="确认通过"
        cancelText="取消"
      >
        <div>
          已勾选 <b>{checkedReviewing.length}</b> 条「审核中」的报名记录，确认全部通过？
        </div>
        <div style={{ marginTop: 12, fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
          已通过 / 已退回 / 报名未审核的记录将被忽略。
        </div>
      </Modal>

      {/* 退回（理由必填） */}
      <Modal
        open={!!rejectRow}
        title="退回报名"
        onCancel={() => setRejectRow(null)}
        onOk={doReject}
        okText="确认退回"
        cancelText="取消"
        okButtonProps={{ danger: true }}
      >
        <div style={{ marginBottom: 12 }}>
          {PT}：<b>{rejectRow?.name}</b>
        </div>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>
          <span style={{ color: '#ff4d4f' }}>*</span> 退回理由
        </div>
        <TextArea
          rows={3}
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="请填写退回理由（必填）"
        />
        <div style={{ marginTop: 12, fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>常见理由</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {['资质附件缺失或不清晰', `不符合${PT}资格要求`, '保证金未按要求缴纳'].map((t) => (
            <a key={t} style={{ fontSize: 13 }} onClick={() => setRejectReason(t)}>
              {t}
            </a>
          ))}
        </div>
      </Modal>

      {/* 报名详情（2026-11-12 用户裁决：与标的详情页共用同一抽屉 SignupDetailBody） */}
      <Drawer open={!!detailRow} title="报名详情" width={680} onClose={() => setDetailRow(null)}>
        {detailRow && (
          <SignupDetailBody s={signupDetailOf(detailRow, signups.findIndex((x) => x.id === detailRow.id), view.idx)} />
        )}
      </Drawer>

      {/* 附件预览 */}
      <Modal
        open={!!attachRow}
        title="资质附件在线预览"
        width={680}
        onCancel={() => setAttachRow(null)}
        footer={[
          <Button key="dl" onClick={() => message.success('已下载附件')}>
            下载
          </Button>,
          <Button key="close" type="primary" onClick={() => setAttachRow(null)}>
            关闭
          </Button>,
        ]}
      >
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
          {PT}：{attachRow?.name}　|　仅支持预览 / 下载，不支持在线编辑
        </div>
        <div style={{ background: '#fafafa', border: '1px solid #f0f0f0', borderRadius: 6, padding: '10px 14px' }}>
          <div style={{ ...GROUP_TITLE, marginBottom: 2 }}>资质附件</div>
          {(attachRow?.files || []).map((f) => (
            <div
              key={f.req}
              style={{ display: 'flex', gap: 10, padding: '8px 0', borderBottom: '1px dashed #f0f0f0', fontSize: 13 }}
            >
              <span style={{ width: 150, flexShrink: 0, color: 'rgba(0,0,0,.45)' }}>{f.req}</span>
              <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{f.name}</span>
              <span style={{ marginLeft: 'auto', color: 'rgba(0,0,0,.45)', fontSize: 12 }}>{f.size}</span>
            </div>
          ))}
          {attachRow && missingRequires(attachRow).length > 0 && (
            <div style={{ paddingTop: 8, fontSize: 13, color: '#ff4d4f' }}>
              必传项缺失：{missingRequires(attachRow).map((m) => m + '（必传，缺失）').join('、')}
            </div>
          )}
          {attachRow && (attachRow.respFiles.length > 0 || attachRow.respRequired) && (
            <>
              <div style={{ ...GROUP_TITLE, margin: '10px 0 2px' }}>响应文件</div>
              {attachRow.respFiles.map((f) => (
                <div
                  key={f.name}
                  style={{ display: 'flex', gap: 10, padding: '8px 0', borderBottom: '1px dashed #f0f0f0', fontSize: 13 }}
                >
                  <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {f.name}
                  </span>
                  <span style={{ marginLeft: 'auto', color: 'rgba(0,0,0,.45)', fontSize: 12 }}>{f.size}</span>
                </div>
              ))}
              {missingResponse(attachRow) && (
                <div style={{ paddingTop: 8, fontSize: 13, color: '#ff4d4f' }}>响应文件（必传，未上传）</div>
              )}
            </>
          )}
        </div>
        <div
          style={{
            marginTop: 16, height: 200, border: '1px solid #f0f0f0', borderRadius: 6, background: '#fafafa',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'rgba(0,0,0,.45)', fontSize: 13,
          }}
        >
          证件影像预览区
        </div>
      </Modal>
    </PageWrap>
  );
}

