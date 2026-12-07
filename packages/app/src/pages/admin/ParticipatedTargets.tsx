/* =========================================================
   已参与标的（供应商侧）——移植 asset-lease-v2/admin/participated-targets.html
   行数据从 domain 总线派生（编号 / 项目 / 标的 / 时间窗与门户端同源，
   跳转以 ?p=&i= 精确命中对应标的）；「我的参与状态」为供应商侧演示轮换，
   已结束行取真实 ended 阶段标的用于「查看结果公告」。
   待办筛选（6 项，带数量统计，点击真实联动查询条件与列表，REQ-147 / AC-61）
   + 撤回二次确认 + 响应澄清弹窗（REQ-149D：澄清附件必传校验 / 截止校验 / 提交后列表刷新）
   + 待澄清演示数据（REQ-67C 评审澄清，仅挂在待评审标的行）+ 租售结果抽屉
   + 报名 / 报价明细抽屉（2026-11-12 用户裁决：统一使用抽屉，对齐采购人端明细形态；
     竞买方视角只看自己，「我」＝最高价记录，同「租售结果」抽屉口径；
     凡已报名的行都出「查看报名明细」、已报价的行都出「查看报价明细」）。
   ========================================================= */

import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, Drawer, Input, Modal, Select, Table, Tag, Upload, message } from 'antd';
import type { UploadFile } from 'antd/es/upload/interface';
import { useNavigate } from 'react-router-dom';
import { PageWrap } from '../../ui';
import { go, openTab } from '../../nav';
import { batches } from '../../domain';
import type { TargetView } from '../../domain';
import { STATUS_META } from './Registration';
import type { SignupStatus } from './Registration';
import {
  FieldGrid,
  FileBar,
  MaterialBar,
  SignupDetailBody,
  SignupAuditTrail,
  addHours,
  money,
  quoteBuyers,
  signupDetails,
} from './bid-detail-shared';
import type { QuoteBuyerDetail, SignupDetail } from './bid-detail-shared';

type PartState =
  | '报名审核中' | '报名审核未通过' | '已报名' | '已报价'
  | '等待参与竞价' | '已参与竞价' | '已撤回';

type PartRow = TargetView & { gIdx: number; tIdx: number; state: PartState; clarifyPending?: boolean; clarifyDemo?: ClarifyDemo };

/** 澄清邀请演示数据（REQ-67C：执行方评审阶段发起 → 竞买方响应，发起时间/截止时间按演示时钟派生） */
interface ClarifyDemo {
  reason: string;
  startedAt: string;
  deadline: string;
  deadlineTs: number;
}

const STATE_COLOR: Record<PartState, string> = {
  报名审核中: 'orange',
  报名审核未通过: 'error',
  已报名: 'success',
  已报价: 'processing',
  等待参与竞价: 'processing',
  已参与竞价: 'success',
  已撤回: 'default',
};

/** 'YYYY-MM-DD HH:mm' / ISO → 'MM-DD HH:mm' 短格式 */
function short(s: string): string {
  return (s || '').replace('T', ' ').slice(5, 16);
}

/** 演示轮换：进行中标的按序分配供应商参与状态（domain 不承载供应商侧状态） */
const LIVE_STATES: PartState[] = ['报名审核中', '报名审核未通过', '已报名', '已报价', '等待参与竞价'];

/** 状态 → 操作列（v2 各状态行的操作集合；存在待响应澄清邀请时追加「响应澄清」，REQ-149A ⑫）
    2026-11-12 用户裁决：凡已报名的行都出「查看报名明细」、已报价的行都出「查看报价明细」 */
function opsOf(r: PartRow): string[] {
  switch (r.state) {
    case '报名审核中':
      return ['查看报名明细', '修改报名', '撤回报名'];
    case '报名审核未通过':
      return ['补充资料，重新报名', '查看报名明细'];
    case '已报名':
      return r.bidText === '在线公开竞价' ? ['查看报名明细', '撤回报名'] : ['首轮报价', '查看报名明细', '撤回报名'];
    case '已报价': {
      // 澄清仅发生在报价截止后的评审环节，此时不可再修改 / 撤回报价（2026-11-11 用户裁决）
      if (r.clarifyPending) return ['查看报名明细', '查看报价明细', '响应澄清'];
      return ['修改报价', '查看报名明细', '查看报价明细', '撤回报价'];
    }
    case '等待参与竞价':
      // 竞拍大厅＝在线竞价环节，竞价窗口开始后才出「参与竞价」入口
      return quoteOpen(r) ? ['参与竞价', '查看报名明细'] : ['查看报名明细'];
    case '已参与竞价':
      return ['查看结果公告', '查看租售结果', '查看报名明细', '查看报价明细'];
    case '已撤回':
      return ['重新报名', '查看报名明细'];
  }
}

function buildRows(): PartRow[] {
  const all = batches.allTargets();
  const live = all.filter((v) => v.phase !== 'ended');
  const ended = all.filter((v) => v.phase === 'ended');
  const rows: PartRow[] = live.slice(0, 5).map((v, i) => ({ ...v, state: LIVE_STATES[i % LIVE_STATES.length] }));
  if (ended.length) rows.push({ ...ended[0], state: '已参与竞价' });
  // 待澄清演示：挂在「报价已截止 · 待评审」的标的上（评审环节中的澄清邀请，REQ-67C）。
  // 执行方仅在评审阶段发起澄清，竞买方仅在此阶段可响应（2026-11-11 用户裁决），
  // 项目状态显示为「待评审」而非「报名报价中」。
  const fmt = (d: Date) => {
    const p = (n: number) => String(n).padStart(2, '0');
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  };
  const reviewRow = all.find(reviewStage);
  if (reviewRow && !rows.some((r) => r.code === reviewRow.code)) {
    const deadlineTs = Date.now() + 90 * 60000; // 演示：90 分钟后截止（恒触发「距截止不足 2 小时」）
    rows.push({
      ...reviewRow,
      state: '已报价',
      clarifyPending: true,
      clarifyDemo: {
        reason: '响应文件中未载明拟经营业态与投入计划',
        startedAt: fmt(new Date(Date.now() - 30 * 60000)),
        deadline: fmt(new Date(deadlineTs)),
        deadlineTs,
      },
    });
  }
  return rows;
}

const INITIAL_ROWS: PartRow[] = buildRows();

/* 待办项（v2 todoGroup + mapState：待报名/待报价→已报名，待竞价→等待参与竞价，待审核→报名审核中，待澄清/已结束→全部）
   数量按行真实统计（REQ-147 带数量统计 / AC-61 点击后条数与计数一致） */
const TODOS: { name: string; state: string }[] = [
  { name: '待报名', state: '已报名' },
  { name: '待报价', state: '已报名' },
  { name: '待竞价', state: '等待参与竞价' },
  { name: '待审核', state: '报名审核中' },
  { name: '待澄清', state: '全部' },
  { name: '已结束', state: '全部' },
];

/** 报价/竞价时间窗是否已开始且未结束 */
function quoteOpen(r: PartRow): boolean {
  const s = new Date(r.startIso).getTime();
  const e = new Date(r.endIso).getTime();
  const now = Date.now();
  return !isNaN(s) && !isNaN(e) && now >= s && now <= e;
}

/** 评审阶段（报价已截止，标的原始状态＝待评审）：澄清邀请只发生在这个阶段（2026-11-11 用户裁决） */
function reviewStage(r: { rawStatusText: string }): boolean {
  return r.rawStatusText === '待评审';
}

/** 待办分类 → 行匹配口径（REQ-147：待澄清筛出存在待响应澄清邀请的标的） */
function todoPred(name: string, r: PartRow): boolean {
  switch (name) {
    case '待审核':
      return r.state === '报名审核中';
    case '待报名':
      return r.state === '已报名' && !quoteOpen(r);
    case '待报价':
      return r.state === '已报名' && quoteOpen(r);
    case '待竞价':
      return r.state === '等待参与竞价';
    case '待澄清':
      return !!r.clarifyPending;
    case '已结束':
      return r.phase === 'ended' && !reviewStage(r);
    default:
      return true;
  }
}

const STATE_OPTIONS = [
  '全部', '报名审核中', '报名审核未通过', '报名未被审核',
  '已报名', '已报价', '等待参与竞价', '已参与竞价', '已撤回',
];

/** 总线暂无报价记录时的演示兜底（「已报价」行不应出现空态）：
    「我」取报名名单第 1 条的身份；报价金额＝底价向上取整到加价幅度后再加 2 档；
    出价时间＝报价窗开始后 15 分钟；资质 / 响应文件取该报名记录的材料。 */
function synthMyQuote(v: TargetView, s: SignupDetail): QuoteBuyerDetail {
  const base = Number(v.floorPrice) || v.monthRent || v.price || 0;
  const step = v.step || 1;
  const amt = (Math.ceil(base / step) + 2) * step;
  const time = addHours(v.startIso, 0.25);
  return {
    buyer: s.name,
    kind: s.kind,
    contact: s.contact,
    phone: s.phone,
    linkTels: s.linkTels,
    maxAmt: amt,
    at: time,
    pass: true,
    bids: [{ no: 'JM-' + v.code.slice(-4) + '-01', amt, time }],
    requalFiles: s.files,
    responseFiles: s.respFiles.map((f) => f.name),
  };
}

/** 操作 → 跳转目标（报名/报价明细改抽屉展示不跳转；表单/须知类进报名-报价页；参与竞价进竞拍须知；结果公告进门户） */
function opTo(op: string, r: PartRow): string | null {
  const no = '?no=' + r.code;
  if (op === '查看结果公告') return '/portal/notice-detail?p=' + r.gIdx;
  if (op === '参与竞价') return '/admin/auction-notice' + no;
  if (op === '查看租售结果' || op === '撤回报名' || op === '撤回报价' || op === '查看报名明细' || op === '查看报价明细') return null;
  return '/admin/signup-quote' + no;
}

export function ParticipatedTargetsPage() {
  const navigate = useNavigate();
  const [refreshAt, setRefreshAt] = useState('刚刚');
  const secRef = useRef(0);

  const [todo, setTodo] = useState<string | null>(null);
  const [stateSel, setStateSel] = useState('全部');
  /* REQ-V4-12：竞买方侧去「项目名称」字段 */
  const EMPTY = { state: '全部', no: '', target: '', area: '' };
  const [kw, setKw] = useState({ no: '', project: '', target: '', area: '' });
  const [applied, setApplied] = useState(EMPTY);

  const [rows, setRows] = useState<PartRow[]>(INITIAL_ROWS);
  const [wdRow, setWdRow] = useState<{ kind: '报名' | '报价'; target: string; code: string } | null>(null);
  const [clarifyRow, setClarifyRow] = useState<PartRow | null>(null);
  const [clarifyFiles, setClarifyFiles] = useState<UploadFile[]>([]);
  const [clarifyFileErr, setClarifyFileErr] = useState(false);
  const [clarifyText, setClarifyText] = useState('');
  const [clarifyErr, setClarifyErr] = useState(false);
  const [resultOpen, setResultOpen] = useState(false);
  /* 明细抽屉：报名 / 报价共用一个抽屉壳，按 kind 切内容（2026-11-12 用户裁决） */
  const [detail, setDetail] = useState<{ kind: '报名' | '报价'; row: PartRow } | null>(null);

  /* 自动刷新指示（5s 步进、30s 归零，同 v2） */
  useEffect(() => {
    const timer = setInterval(() => {
      secRef.current += 5;
      const sec = secRef.current;
      if (sec >= 30) {
        secRef.current = 0;
        setRefreshAt('刚刚');
      } else {
        setRefreshAt(sec < 60 ? sec + ' 秒前' : Math.floor(sec / 60) + ' 分钟前');
      }
    }, 5000);
    return () => clearInterval(timer);
  }, []);

  const filtered = rows.filter(
    (r) =>
      (applied.state === '全部' || r.state === (applied.state as PartState)) &&
      (!todo || todoPred(todo, r)) &&
      (!applied.no || r.code.includes(applied.no)) &&
      (!applied.target || r.name.includes(applied.target)) &&
      (!applied.area || (r.city + ' / 重庆市').includes(applied.area)),
  );

  /* 点击待办：写入对应参与状态筛选（查询条件动态变更）并清空冲突筛选字段，列表按待办口径真实过滤（REQ-147） */
  const pickTodo = (name: string, count: number) => {
    if (count === 0) return;
    const next = todo === name ? null : name;
    setTodo(next);
    const st = next ? TODOS.find((t) => t.name === next)?.state || '全部' : '全部';
    setStateSel(st);
    setKw({ no: '', project: '', target: '', area: '' });
    setApplied(next ? { ...EMPTY, state: st } : { ...kw, state: '全部' });
  };

  const openTarget = (r: PartRow) => openTab('/portal/target-detail?p=' + r.gIdx + '&i=' + r.tIdx);

  const renderOp = (op: string, r: PartRow) => {
    if (op === '撤回报名' || op === '撤回报价') {
      return (
        <a key={op} onClick={() => setWdRow({ kind: op === '撤回报名' ? '报名' : '报价', target: r.name, code: r.code })}>
          {op}
        </a>
      );
    }
    if (op === '响应澄清')
      return (
        <a
          key={op}
          onClick={() => {
            setClarifyRow(r);
            setClarifyFiles([]);
            setClarifyFileErr(false);
            setClarifyText('');
            setClarifyErr(false);
          }}
        >
          {op}
        </a>
      );
    if (op === '查看租售结果') return <a key={op} onClick={() => setResultOpen(true)}>{op}</a>;
    if (op === '查看报名明细' || op === '查看报价明细')
      return <a key={op} onClick={() => setDetail({ kind: op === '查看报名明细' ? '报名' : '报价', row: r })}>{op}</a>;
    const to = opTo(op, r);
    return (
      <a key={op} onClick={() => to && go(navigate, to)}>
        {op}
      </a>
    );
  };

  const endedRow = rows.find((r) => r.state === '已参与竞价');

  /* 明细抽屉数据（供应商视角只看自己）：
     「我」＝该标的最高价记录（quoteBuyers 排序后第 1 名，同「租售结果」抽屉口径）；
     报名取名单中与「我」对应单位，演示名单与报价名单不同池、未命中时取名单第 1 条；
     审核状态随「我的参与状态」行状态派生（演示名单自带状态与行状态可能不一致）。 */
  const detailRow = detail?.row;
  const myBuyers = detailRow ? quoteBuyers(detailRow.gIdx, detailRow) : [];
  const signups = detailRow ? signupDetails(detailRow) : [];
  const mySignupRaw = (myBuyers[0] && signups.find((s) => s.name === myBuyers[0].buyer)) || signups[0];
  const mySignup = mySignupRaw
    ? {
        ...mySignupRaw,
        status:
          detailRow?.state === '报名审核未通过'
            ? ('rejected' as SignupStatus)
            : detailRow?.state === '报名审核中'
              ? ('reviewing' as SignupStatus)
              : ('passed' as SignupStatus),
        reason: detailRow?.state === '报名审核未通过' ? mySignupRaw.reason || '资质附件不清晰' : mySignupRaw.reason,
      }
    : null;
  const myBuyer = myBuyers[0] || (detailRow && mySignupRaw ? synthMyQuote(detailRow, mySignupRaw) : null);

  return (
    <PageWrap
      title="已参与标的"
      extra={
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
            <span
              style={{
                display: 'inline-block', width: 8, height: 8, borderRadius: 4,
                background: '#52c41a', marginRight: 6,
              }}
            />
            自动刷新中 · {refreshAt}
          </span>
          <Button
            onClick={() => {
              secRef.current = 0;
              setRefreshAt('刚刚');
              message.info('列表已刷新，待办数量与状态同步更新');
            }}
          >
            刷新
          </Button>
        </div>
      }
    >
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        仅展示本账号已报名或已报价的标的（含已结束项目），按报名/报价时间倒序
      </div>

      {/* 待办筛选（带数量统计；数量为 0 时置灰不可点；重复点击已选中项 = 取消，REQ-147） */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 16 }}>
        {TODOS.map((t) => {
          const count = rows.filter((r) => todoPred(t.name, r)).length;
          const dim = count === 0 && todo !== t.name;
          return (
            <Tag.CheckableTag
              key={t.name}
              checked={todo === t.name}
              onChange={() => pickTodo(t.name, count)}
              style={dim ? { opacity: 0.4, cursor: 'not-allowed' } : undefined}
            >
              {t.name}（{count}）
            </Tag.CheckableTag>
          );
        })}
      </div>

      {/* 筛选区 */}
      <div
        style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 12,
          background: '#fff', padding: 16, borderRadius: 8, border: '1px solid #f0f0f0', marginBottom: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>标的编号</div>
          <Input placeholder="如 XJZC-2026" value={kw.no} onChange={(e) => setKw({ ...kw, no: e.target.value })} />
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>标的名称</div>
          <Input placeholder="如 沿街商铺" value={kw.target} onChange={(e) => setKw({ ...kw, target: e.target.value })} />
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>标的所在地</div>
          <Input placeholder="省 / 市 / 区" value={kw.area} onChange={(e) => setKw({ ...kw, area: e.target.value })} />
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>竞价模式</div>
          <Select
            style={{ width: '100%' }}
            defaultValue="全部"
            options={['全部', '一次性报价', '在线公开竞价'].map((s) => ({ value: s, label: s }))}
          />
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>流转方式</div>
          <Select
            style={{ width: '100%' }}
            defaultValue="全部"
            options={['全部', '资产租赁', '资产处置'].map((s) => ({ value: s, label: s }))}
          />
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>公告发布时间</div>
          <Input placeholder="日期区间" />
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>我的参与状态</div>
          <Select
            style={{ width: '100%' }}
            value={stateSel}
            onChange={(v) => {
              setStateSel(v);
              setTodo(null);
            }}
            options={STATE_OPTIONS.map((s) => ({ value: s, label: s }))}
          />
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', gridColumn: 'span 4' }}>
          <Button type="primary" onClick={() => setApplied({ ...kw, state: stateSel })}>
            查询
          </Button>
          <Button
            onClick={() => {
              setStateSel('全部');
              setTodo(null);
              setKw({ no: '', project: '', target: '', area: '' });
              setApplied(EMPTY);
            }}
          >
            重置
          </Button>
        </div>
      </div>

      <div style={{ fontSize: 14, marginBottom: 12 }}>
        共 <b>{rows.length}</b> 条已参与标的
      </div>

      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16 }}>
        <Table
          rowKey="code"
          size="middle"
          pagination={false}
          dataSource={filtered}
          scroll={{ x: 1560 }}
          columns={[
            { title: '标的名称', render: (_, r) => <a onClick={() => openTarget(r)}>{r.name}</a> },
            { title: '标的编号', dataIndex: 'code', width: 140 },
            {
              title: '流转方式', width: 96,
              render: (_, r) => <Tag color={r.flowText === '资产租赁' ? 'processing' : 'geekblue'}>{r.flowText}</Tag>,
            },
            { title: '竞价模式', dataIndex: 'bidText', width: 106, render: (v) => <Tag>{v}</Tag> },
            { title: '标的所在地', width: 110, render: (_, r) => r.city + ' / 重庆市' },
            {
              title: '报名 / 报价时间', width: 240,
              render: (_, r) => (
                /* 2026-11-26 用户裁决：倒计时竞价〔长期挂网〕按长期挂网口径展示，不显示空时间窗 */
                <span style={{ lineHeight: '20px' }}>
                  {r.auctionSubMode === 'countdown'
                    ? '报名 长期挂网（无人参与则不设截止时间）'
                    : r.signup
                      ? '报名 ' + short(r.signup) + ' ~ ' + short(r.signupEndIso)
                      : '无报名环节'}
                  <br />
                  {r.auctionSubMode === 'countdown'
                    ? '竞价时长 ' + r.quoteHours + ' 小时 ' + r.quoteMinutes + ' 分钟'
                    : (r.bidText === '在线公开竞价' ? '竞价 ' : '报价 ') + short(r.start) + ' ~ ' + short(r.end)}
                </span>
              ),
            },
            {
              title: '项目状态', width: 110,
              render: (_, r) => {
                // 报价已截止进入评审阶段后，项目状态按总线标的原始状态显示（「待评审」），不再归入「报名报价中」
                const review = reviewStage(r);
                const ok = r.phase === 'ended' && !review;
                const text = review ? r.rawStatusText : ok ? '已结束' : '报名报价中';
                return (
                  <span style={{ color: ok ? '#52c41a' : '#1677ff', fontSize: 13 }}>
                    <span
                      style={{
                        display: 'inline-block', width: 6, height: 6, borderRadius: 3,
                        background: ok ? '#52c41a' : '#1677ff', marginRight: 6,
                      }}
                    />
                    {text}
                  </span>
                );
              },
            },
            {
              title: '我的参与状态', width: 126,
              render: (_, r) => <Tag color={STATE_COLOR[r.state]}>{r.state}</Tag>,
            },
            {
              title: '操作', width: 230,
              render: (_, r) => (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
                  {opsOf(r).map((op, i) => (
                    <React.Fragment key={op}>
                      {i > 0 && <span style={{ color: 'rgba(0,0,0,.25)' }}>|</span>}
                      {renderOp(op, r)}
                    </React.Fragment>
                  ))}
                </div>
              ),
            },
          ]}
        />
        <div style={{ marginTop: 12, fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
          共 {filtered.length} 条 · 每页 10 条
        </div>
      </div>

      {/* 撤回二次确认 */}
      <Modal
        open={!!wdRow}
        title={wdRow ? '撤回' + wdRow.kind : ''}
        onCancel={() => setWdRow(null)}
        onOk={() => {
          if (wdRow) {
            setRows((list) => list.map((x) => (x.code === wdRow.code ? { ...x, state: '已撤回' } : x)));
          }
          setWdRow(null);
          message.success('已撤回，列表状态更新为「已撤回」');
        }}
        okText="确定撤回"
        cancelText="取消"
        okButtonProps={{ danger: true }}
      >
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="撤回后按规则退款 / 取消预支付；报价截止后不可撤回。"
        />
        <div>
          {wdRow?.kind === '报价'
            ? '确定撤回报价？撤回后本次报价作废，可在报价时间窗内重新报价。'
            : '确定撤回报名？撤回后按规则退款或取消预支付，可在报名截止前重新报名。'}
        </div>
      </Modal>

      {/* 澄清响应弹窗（REQ-149D：邀请信息只读 + 澄清附件必传 + 截止校验 + 提交后列表状态刷新） */}
      <Modal
        open={!!clarifyRow}
        title="响应澄清邀请"
        width={720}
        onCancel={() => setClarifyRow(null)}
        onOk={() => {
          if (!clarifyRow?.clarifyDemo) return;
          if (Date.now() > clarifyRow.clarifyDemo.deadlineTs) {
            message.error('已超过响应截止时间，不可提交');
            return;
          }
          if (!clarifyText.trim()) {
            setClarifyErr(true);
            return;
          }
          if (!clarifyFiles.length) {
            setClarifyFileErr(true);
            return;
          }
          // 提交 → 固化响应记录、列表刷新（待澄清计数与「响应澄清」入口同步消失）
          setRows((list) => list.map((x) => (x.code === clarifyRow.code ? { ...x, clarifyPending: false } : x)));
          setClarifyRow(null);
          message.success('澄清响应已提交，已通知执行方');
        }}
        okText="提交响应"
        cancelText="取消"
      >
        <div style={{ background: '#fafafa', border: '1px solid #f0f0f0', borderRadius: 6, padding: '12px 16px', fontSize: 13 }}>
          <div style={{ display: 'flex', marginBottom: 8 }}>
            <span style={{ color: 'rgba(0,0,0,.45)', width: 110, flex: '0 0 auto' }}>标的名称：</span>
            <span>{clarifyRow?.name || '—'}</span>
          </div>
          <div style={{ display: 'flex', marginBottom: 8 }}>
            <span style={{ color: 'rgba(0,0,0,.45)', width: 110, flex: '0 0 auto' }}>所属项目：</span>
            <span>{clarifyRow?.name || '—'}</span>
          </div>
          <div style={{ display: 'flex', marginBottom: 8 }}>
            <span style={{ color: 'rgba(0,0,0,.45)', width: 110, flex: '0 0 auto' }}>澄清原因：</span>
            <span>{clarifyRow?.clarifyDemo?.reason}</span>
          </div>
          <div style={{ display: 'flex', marginBottom: 8 }}>
            <span style={{ color: 'rgba(0,0,0,.45)', width: 110, flex: '0 0 auto' }}>发起时间：</span>
            <span>{clarifyRow?.clarifyDemo?.startedAt}</span>
          </div>
          <div style={{ display: 'flex' }}>
            <span style={{ color: 'rgba(0,0,0,.45)', width: 110, flex: '0 0 auto' }}>响应截止时间：</span>
            <span>
              {clarifyRow?.clarifyDemo?.deadline}
              {clarifyRow?.clarifyDemo && clarifyRow.clarifyDemo.deadlineTs - Date.now() < 2 * 3600000 && (
                <Tag color="orange" style={{ marginLeft: 8 }}>距截止不足 2 小时</Tag>
              )}
            </span>
          </div>
        </div>
        <div style={{ fontSize: 13, margin: '16px 0 4px' }}>
          <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>澄清附件
        </div>
        <Upload
          beforeUpload={() => false}
          fileList={clarifyFiles}
          onChange={({ fileList }) => {
            setClarifyFiles(fileList);
            if (clarifyFileErr) setClarifyFileErr(false);
          }}
        >
          <Button type="dashed">＋ 上传附件</Button>
        </Upload>
        {clarifyFileErr && <div style={{ fontSize: 12, color: '#ff4d4f', marginTop: 4 }}>请上传澄清附件</div>}
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>
          提交即固化，不支持修改已提交的响应（留痕不可篡改）。
        </div>
      </Modal>

      {/* 租售结果抽屉（标的 / 项目 / 编号随已结束行动态显示） */}
      <Drawer
        open={resultOpen}
        title="租售结果"
        width={480}
        onClose={() => setResultOpen(false)}
        footer={
          <div style={{ textAlign: 'right' }}>
            <Button onClick={() => setResultOpen(false)}>关闭</Button>
          </div>
        }
      >
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12 }}>标的信息</div>
        <div style={{ fontSize: 13, lineHeight: '26px' }}>
          <div>标的名称：{endedRow?.name || '—'}</div>
          <div>标的编号：{endedRow?.code || '—'}</div>
        </div>
        <div style={{ borderTop: '1px solid #f0f0f0', margin: '16px 0' }} />
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12 }}>成交信息</div>
        <div style={{ fontSize: 13, lineHeight: '26px' }}>
          <div>成交结果：<Tag color="success">成交</Tag></div>
          <div>
            成交方：重庆宏远再生资源有限公司 <Tag>机构</Tag>
          </div>
          <div style={{ fontFamily: 'DIN Alternate, Arial, sans-serif', fontWeight: 600 }}>
            成交金额：{endedRow && endedRow.records.length ? '¥ ' + Math.max(...endedRow.records.map((r) => r.amt)).toLocaleString('zh-CN', { minimumFractionDigits: 2 }) + endedRow.recordUnit : '—'}
          </div>
          <div>成交时间：2026-10-12 10:42:18</div>
          <div>优先权人成交：<Tag color="orange">是（优先权人）</Tag></div>
        </div>
        <div style={{ borderTop: '1px solid #f0f0f0', margin: '16px 0' }} />
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12 }}>我的参与信息</div>
        <div style={{ fontSize: 13, lineHeight: '26px' }}>
          <div style={{ fontFamily: 'DIN Alternate, Arial, sans-serif', fontWeight: 600 }}>
            我的报价金额：{endedRow && endedRow.records.length ? '¥ ' + endedRow.records[0].amt.toLocaleString('zh-CN', { minimumFractionDigits: 2 }) + endedRow.recordUnit : '—'}
          </div>
          <div>我的报价时间：2026-10-12 10:38:07</div>
          <div>我的参与状态：<Tag color="success">已参与竞价</Tag></div>
        </div>
      </Drawer>

      {/* 报名 / 报价明细抽屉（内容与标的详情页报名/报价列表同源同口径，仅展示「我」的数据） */}
      <Drawer
        open={!!detail}
        title={detail?.kind === '报名' ? '报名明细' : '报价明细'}
        width={720}
        onClose={() => setDetail(null)}
        footer={
          <div style={{ textAlign: 'right' }}>
            <Button onClick={() => setDetail(null)}>关闭</Button>
          </div>
        }
      >
        {detail && (
          <>
            {/* 标的上下文条 */}
            <div style={{ background: '#fafafa', border: '1px solid #f0f0f0', borderRadius: 6, padding: '12px 16px', fontSize: 13 }}>
              <div style={{ display: 'flex', marginBottom: 8 }}>
                <span style={{ color: 'rgba(0,0,0,.45)', width: 110, flex: '0 0 auto' }}>标的名称：</span>
                <span>{detail.row.name}</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center' }}>
                <span style={{ color: 'rgba(0,0,0,.45)', width: 110, flex: '0 0 auto' }}>标的编号：</span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                  {detail.row.code}
                  <Tag>{detail.row.bidText}</Tag>
                </span>
              </div>
            </div>

            {detail.kind === '报名' ? (
              mySignup ? (
                <div style={{ marginTop: 16, border: '1px solid #e5e7eb', borderRadius: 6, padding: '14px 18px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingBottom: 10, borderBottom: '1px dashed #f0f0f0' }}>
                    <b style={{ fontSize: 14 }}>{mySignup.name}（我）</b>
                    <Tag>{mySignup.kind}</Tag>
                    <Tag color={STATUS_META[mySignup.status].color}>{STATUS_META[mySignup.status].text}</Tag>
                  </div>
                  <div style={{ marginTop: 12 }}>
                    <SignupDetailBody s={mySignup} />
                  </div>
                </div>
              ) : (
                <div style={{ padding: '32px 0', textAlign: 'center', color: 'rgba(0,0,0,.45)', fontSize: 13, marginTop: 16 }}>
                  暂无报名记录。
                </div>
              )
            ) : myBuyer ? (
              <div style={{ marginTop: 16, border: '1px solid #e5e7eb', borderRadius: 6, padding: '14px 18px' }}>
                <div
                  style={{
                    display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 16,
                    paddingBottom: 10, borderBottom: '1px dashed #f0f0f0',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <b style={{ fontSize: 14 }}>{myBuyer.buyer}（我）</b>
                    <Tag>{myBuyer.kind}</Tag>
                    {myBuyer.pass === false && <Tag color="error">评审未通过</Tag>}
                  </div>
                  <div style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
                      {detail.row.bidMode === 'auction' ? '最高报价' : '报价'}
                    </div>
                    <div style={{ fontSize: 20, fontWeight: 600, color: '#E8730C' }}>
                      {money(myBuyer.maxAmt)}
                      <span style={{ fontSize: 12, fontWeight: 400 }}>{detail.row.recordUnit}</span>
                    </div>
                  </div>
                </div>
                <div style={{ marginTop: 12 }}>
                  <FieldGrid
                    items={[
                      { label: '竞买号', value: myBuyer.bids[0].no },
                      { label: '联系人', value: myBuyer.contact || '—' },
                      { label: '联系电话', value: myBuyer.phone || '—' },
                      { label: '紧急联系电话', value: myBuyer.linkTels },
                      { label: '报价时间', value: myBuyer.at },
                      { label: '出价次数', value: myBuyer.bids.length + ' 次' },
                    ]}
                  />
                  <div style={{ marginTop: 16 }}>
                    <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>
                      竞买方资格文件附件（材料名称 · 文件名）
                    </div>
                    <MaterialBar kind={myBuyer.kind} files={myBuyer.requalFiles} empty="执行方无竞买方必传资格要求" />
                  </div>
                  <div style={{ marginTop: 16 }}>
                    <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>投标（响应）文件</div>
                    <FileBar
                      files={myBuyer.responseFiles}
                      empty={detail.row.responseRequired ? '暂无附件' : '执行方无响应文件要求'}
                    />
                  </div>
                  {myBuyer.bids.length > 1 && (
                    <div style={{ marginTop: 16 }}>
                      <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>出价记录</div>
                      <Table
                        rowKey="no"
                        size="small"
                        pagination={false}
                        dataSource={myBuyer.bids.slice().sort((x, y) => (x.time < y.time ? 1 : -1))}
                        columns={[
                          { title: '竞买号', dataIndex: 'no', width: 160 },
                          {
                            title: '报价金额' + (detail.row.flowMode === 'lease' ? '（月租金）' : ''),
                            dataIndex: 'amt',
                            width: 200,
                            render: (a: number) => money(a) + detail.row.recordUnit,
                          },
                          { title: '出价时间', dataIndex: 'time' },
                        ]}
                      />
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <div style={{ padding: '32px 0', textAlign: 'center', color: 'rgba(0,0,0,.45)', fontSize: 13, marginTop: 16 }}>
                暂无报价记录。
              </div>
            )}
          </>
        )}
      </Drawer>
    </PageWrap>
  );
}

