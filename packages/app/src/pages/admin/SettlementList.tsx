/* =========================================================
   结算记录列表——移植 asset-lease-v2/admin/settlement-list.html
   服务费与退费结算情况；待办筛选 + 重试二次确认（入账/退费/支付）。
   ========================================================= */

import React, { useState } from 'react';
import { Alert, Button, Input, Modal, Pagination, Select, Table, Tag, message } from 'antd';
import { useNavigate } from 'react-router-dom';
import { PageWrap, TodoTabs } from '../../ui';
import { openTab } from '../../nav';

type PayStatus = '已支付已入账' | '入账失败' | '已取消' | '已支付未入账' | '支付失败';
type RefundStatus = '无需退费' | '退款失败' | '退款处理中';

interface Row {
  project: string;
  /** 项目编号（V4：无项目概念，XM 项目编号替换为项目编号） */
  groupNo: string;
  no: string;
  flow: string;
  bid: string;
  target: string;
  winner: string;
  kind: string;
  amount: string;
  fee: string;
  pay: PayStatus;
  payNote?: string;
  refund: RefundStatus;
  refundNote?: string;
  time: string;
}

const PAY_COLOR: Record<PayStatus, string> = {
  已支付已入账: '#52c41a',
  入账失败: '#ff4d4f',
  已取消: 'rgba(0,0,0,.45)',
  已支付未入账: '#faad14',
  支付失败: '#ff4d4f',
};
const REFUND_COLOR: Record<RefundStatus, string> = {
  无需退费: 'rgba(0,0,0,.45)',
  退款失败: '#ff4d4f',
  退款处理中: '#faad14',
};

const ROWS: Row[] = [
  {
    project: '渝中区国有闲置资产专场（第一批）', groupNo: 'FZ-2026-001', no: 'XJZC-2026-0031',
    flow: '资产租赁', bid: '在线竞价', target: '渝中区解放碑临街门面 3 年租赁权',
    winner: '重庆渝中商贸有限公司', kind: '机构', amount: '¥ 92,500.00', fee: '¥ 2,775.00',
    pay: '已支付已入账', refund: '无需退费', time: '2026-10-15 15:20:31',
  },
  {
    project: '大渡口区闲置厂房租赁权专场', groupNo: 'FZ-2026-006', no: 'XJZC-2026-0025',
    flow: '资产租赁', bid: '一次报价（综合评审）', target: '大渡口区建桥工业园 A 区厂房租赁权',
    winner: '重庆大渡口工业投资有限公司', kind: '机构', amount: '¥ 168,000.00', fee: '¥ 8,400.00',
    pay: '入账失败', payNote: '银行返回：账号信息有误', refund: '无需退费', time: '2026-09-29 10:12:08',
  },
  {
    project: '江北区观音桥商圈商铺租赁（第二批）', groupNo: 'FZ-2026-003', no: 'XJZC-2026-0034',
    flow: '资产租赁', bid: '在线竞价', target: '观音桥商圈北城天街商铺租赁权',
    winner: '重庆江北商业运营有限公司', kind: '机构', amount: '¥ 240,000.00', fee: '¥ 12,000.00',
    pay: '已支付已入账', refund: '退款失败', refundNote: '退费类型：结果变更', time: '2026-10-08 16:41:52',
  },
  {
    project: '北碚区老旧门面租赁专场', groupNo: 'FZ-2026-009', no: 'XJZC-2026-0011',
    flow: '资产租赁', bid: '在线竞价', target: '北碚区朝阳街道老旧门面租赁权',
    winner: '重庆北碚商贸有限公司', kind: '机构', amount: '¥ 36,000.00', fee: '¥ 1,080.00',
    pay: '已取消', refund: '退款处理中', time: '2026-08-08 11:32:19',
  },
  {
    project: '南岸区闲置办公用房处置专场', groupNo: 'FZ-2026-004', no: 'XJZC-2026-0028',
    flow: '资产处置', bid: '一次报价（价高者得）', target: '南岸区南坪西路办公用房（三层）',
    winner: '陈*明', kind: '个人', amount: '¥ 1,280,000.00', fee: '¥ 12,800.00',
    pay: '已支付未入账', refund: '无需退费', time: '2026-10-08 17:02:44',
  },
  {
    project: '九龙坡区闲置仓库租赁专场', groupNo: 'FZ-2026-008', no: 'XJZC-2026-0014',
    flow: '资产租赁', bid: '在线竞价', target: '九龙坡区西彭镇仓储用房租赁权',
    winner: '重庆九龙坡物流有限公司', kind: '机构', amount: '¥ 0.00', fee: '¥ 0.00',
    pay: '支付失败', payNote: '余额不足', refund: '无需退费', time: '2026-08-22 10:05:37',
  },
];

type TodoKey = 'refunding' | 'refundfail' | 'payfail' | 'ledgerfail';

const TODO_FILTER: Record<TodoKey, (r: Row) => boolean> = {
  refunding: (r) => r.refund === '退款处理中',
  refundfail: (r) => r.refund === '退款失败',
  payfail: (r) => r.pay === '支付失败',
  ledgerfail: (r) => r.pay === '入账失败',
};

/** 待办页签（数量由当前记录真实统计） */
const TODOS: { key: TodoKey; label: string }[] = [
  { key: 'refunding', label: '退款处理中' },
  { key: 'refundfail', label: '退款失败' },
  { key: 'payfail', label: '支付失败' },
  { key: 'ledgerfail', label: '入账失败' },
];

/** 金额字符串 → 数值（排序用） */
const amountOf = (s: string) => Number(s.replace(/[¥,\s]/g, '')) || 0;

const Dot = ({ color }: { color: string }) => (
  <span
    style={{
      display: 'inline-block', width: 6, height: 6, borderRadius: 3, background: color, marginRight: 6,
    }}
  />
);

export function SettlementListPage() {
  const navigate = useNavigate();
  /* 待办页签（'all'＝全部）；支付状态 / 退费状态筛选仅「全部」页签显示并生效 */
  const [todo, setTodo] = useState<'all' | TodoKey>('all');
  const [retry, setRetry] = useState<{ name: string; target: string; kind: string; no: string } | null>(null);
  /** 结算记录（重试后状态真实更新） */
  const [dataRows, setDataRows] = useState(ROWS);
  const EMPTY = { kw: '', flow: '全部', pay: '全部', refund: '全部' };
  const [cond, setCond] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [sortBy, setSortBy] = useState('最新创建（默认）');

  const isAllTodo = todo === 'all';

  /** 待办 + 筛选 + 排序后的记录 */
  let rows = dataRows.filter(
    (r) =>
      (isAllTodo || TODO_FILTER[todo](r)) &&
      (!applied.kw || r.project.includes(applied.kw) || r.groupNo.includes(applied.kw) || r.no.includes(applied.kw)) &&
      (applied.flow === '全部' || r.flow === applied.flow) &&
      (!isAllTodo || applied.pay === '全部' || r.pay === applied.pay) &&
      (!isAllTodo || applied.refund === '全部' || r.refund === applied.refund),
  );
  if (sortBy === '最近退费') {
    rows = [...rows].sort((a, b) => Number(b.refund !== '无需退费') - Number(a.refund !== '无需退费'));
  } else if (sortBy === '金额从高到低') {
    rows = [...rows].sort((a, b) => amountOf(b.amount) - amountOf(a.amount));
  }

  return (
    <PageWrap title="结算记录" className="admin-list-page">
      <div style={{ fontSize: 13, color: '#8c8c8c', marginBottom: 12 }}>
        服务费与退费结算情况；异常状态支持重试，重试需二次确认
      </div>

      {/* 待办选项卡（2026-12-25 用户裁决：选项卡式并增加「全部」，仅「全部」页签可使用状态筛选） */}
      <TodoTabs
        value={todo}
        onChange={(k) => {
          setTodo(k as 'all' | TodoKey);
          setCond((c) => ({ ...c, pay: '全部', refund: '全部' }));
          setApplied((a) => ({ ...a, pay: '全部', refund: '全部' }));
        }}
        items={[
          { key: 'all', label: '全部', count: dataRows.length },
          ...TODOS.map((t) => ({
            key: t.key,
            label: t.label,
            count: dataRows.filter(TODO_FILTER[t.key]).length,
          })),
        ]}
      />

      {/* 筛选 */}
      <div
        style={{
          display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0,1fr))', gap: 12,
          background: '#fff', padding: 16, borderRadius: 8, border: '1px solid #f0f0f0', marginBottom: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 14, color: '#262626', marginBottom: 4 }}>标的编号 / 名称</div>
          <Input placeholder="模糊检索" value={cond.kw} onChange={(e) => setCond({ ...cond, kw: e.target.value })} />
        </div>
        <div>
          <div style={{ fontSize: 14, color: '#262626', marginBottom: 4 }}>流转方式</div>
          <Select
            style={{ width: '100%' }} value={cond.flow}
            onChange={(v) => setCond({ ...cond, flow: v })}
            options={['全部', '资产租赁', '资产处置'].map((s) => ({ value: s, label: s }))}
          />
        </div>
        {isAllTodo && (
          <div>
            <div style={{ fontSize: 14, color: '#262626', marginBottom: 4 }}>支付状态</div>
            <Select
              style={{ width: '100%' }} value={cond.pay}
              onChange={(v) => setCond({ ...cond, pay: v })}
              options={['全部', '待支付', '已支付未入账', '已支付已入账', '支付失败', '入账失败', '已取消'].map((s) => ({ value: s, label: s }))}
            />
          </div>
        )}
        {isAllTodo && (
          <div>
            <div style={{ fontSize: 14, color: '#262626', marginBottom: 4 }}>退费状态</div>
            <Select
              style={{ width: '100%' }} value={cond.refund}
              onChange={(v) => setCond({ ...cond, refund: v })}
              options={['全部', '退款处理中', '已退款', '退款失败', '无需退费'].map((s) => ({ value: s, label: s }))}
            />
          </div>
        )}
        <div>
          <div style={{ fontSize: 14, color: '#262626', marginBottom: 4 }}>时间范围</div>
          <Input defaultValue="2026-09-01 至 2026-10-09" />
        </div>
        <div style={{ gridColumn: 'span 5', display: 'flex', gap: 8 }}>
          <Button type="primary" onClick={() => setApplied(cond)}>查询</Button>
          <Button onClick={() => { setCond(EMPTY); setApplied(EMPTY); setSortBy('最新创建（默认）'); setTodo('all'); }}>重置</Button>
        </div>
      </div>

      {/* 计数 + 排序 */}
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
        <span style={{ fontSize: 13 }}>
          共找到 <b>{rows.length}</b> 条结算记录
        </span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: '#8c8c8c' }}>
          排序
          <Select
            style={{ width: 170 }} value={sortBy}
            onChange={setSortBy}
            options={['最新创建（默认）', '最近退费', '金额从高到低'].map((s) => ({ value: s, label: s }))}
          />
        </div>
      </div>

      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16 }}>
        <Table
          rowKey="no"
          size="middle"
          pagination={false}
          dataSource={rows}
          scroll={{ x: 1480 }}
          columns={[
            {
              title: '标的信息',
              render: (_, r) => (
                <div>
                  <div>{r.project}</div>
                  <div style={{ fontSize: 13, color: '#8c8c8c', marginTop: 2 }}>
                    {r.groupNo}　|　标的编号 {r.no}
                  </div>
                  <div style={{ fontSize: 13, color: '#8c8c8c', marginTop: 2 }}>{r.flow}　|　{r.bid}</div>
                </div>
              ),
            },
            { title: '标的', dataIndex: 'target', width: 190 },
            {
              title: '成交方', width: 200,
              render: (_, r) => (
                <span>
                  {r.winner} <Tag>{r.kind}</Tag>
                </span>
              ),
            },
            {
              title: '金额', width: 170,
              render: (_, r) => (
                <div style={{ fontSize: 13 }}>
                  <div style={{ fontFamily: 'DIN Alternate, Arial, sans-serif', fontWeight: 600 }}>{r.amount}</div>
                  <div style={{ color: '#8c8c8c', fontSize: 13 }}>服务费 {r.fee}</div>
                </div>
              ),
            },
            {
              title: '支付状态', width: 150,
              render: (_, r) => (
                <div>
                  <span style={{ fontSize: 13, color: PAY_COLOR[r.pay] }}>
                    <Dot color={PAY_COLOR[r.pay]} />
                    {r.pay}
                  </span>
                  {r.payNote && (
                    <div style={{ fontSize: 13, color: '#8c8c8c', marginTop: 4 }}>{r.payNote}</div>
                  )}
                </div>
              ),
            },
            {
              title: '退费状态', width: 140,
              render: (_, r) => (
                <div>
                  <span style={{ fontSize: 13, color: REFUND_COLOR[r.refund] }}>
                    <Dot color={REFUND_COLOR[r.refund]} />
                    {r.refund}
                  </span>
                  {r.refundNote && (
                    <div style={{ fontSize: 13, color: '#8c8c8c', marginTop: 4 }}>{r.refundNote}</div>
                  )}
                </div>
              ),
            },
            { title: '创建时间', dataIndex: 'time', width: 160 },
            {
              title: '操作', width: 130,
              render: (_, r) => {
                const canRetry = r.pay === '入账失败' || r.pay === '支付失败' || r.refund === '退款失败';
                const kind = r.refund === '退款失败' ? '退费' : r.pay === '支付失败' ? '支付' : '入账';
                return (
                  <div style={{ display: 'flex', gap: 8 }}>
                    <a
                      onClick={() =>
                        openTab(
                          '/admin/settlement-detail?no=' + r.no +
                            '&name=' + encodeURIComponent(r.project) +
                            '&target=' + encodeURIComponent(r.target),
                        )
                      }
                    >
                      查看详情
                    </a>
                    {canRetry && (
                      <>
                        <span style={{ color: 'rgba(0,0,0,.25)' }}>|</span>
                        <a
                          style={{ color: '#ff4d4f', fontWeight: 500 }}
                          onClick={() => setRetry({ name: r.project, target: r.target, kind, no: r.no })}
                        >
                          重试
                        </a>
                      </>
                    )}
                  </div>
                );
              },
            },
          ]}
        />
        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
          <Pagination total={rows.length} pageSize={10} showTotal={(t) => `共 ${t} 条 / 每页 10 条`} />
        </div>
      </div>

      <Alert
        type="info"
        showIcon
        style={{ marginTop: 16 }}
        message="状态流转：待支付 → 已支付未入账 → 已支付已入账；退款处理中 → 已退款 / 退款失败。"
      />

      {/* 重试二次确认 */}
      <Modal
        open={!!retry}
        title="确认重试"
        onCancel={() => setRetry(null)}
        onOk={() => {
          if (retry) {
            setDataRows((list) =>
              list.map((r) =>
                r.no === retry.no
                  ? r.pay === '支付失败' || r.pay === '入账失败'
                    ? { ...r, pay: '已支付未入账', payNote: undefined }
                    : { ...r, refund: '退款处理中', refundNote: undefined }
                  : r,
              ),
            );
          }
          setRetry(null);
          message.success('重试请求已提交，状态更新为处理中');
        }}
        okText="确认重试"
        cancelText="取消"
      >
        <div>
          确认对「<b>{retry?.name}</b> - <b>{retry?.target}</b>」执行<b>{retry?.kind}</b>重试？
        </div>
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 12 }}
          message="重试将重新发起外部资金通道调用，结果以实际返回为准。"
        />
      </Modal>
    </PageWrap>
  );
}
