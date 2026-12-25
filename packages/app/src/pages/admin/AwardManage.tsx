/* =========================================================
   成交通知书管理（文书统一命名《成交通知书》，C-90）
   Implements: [REQ-156][C-91] 列表页逐字对齐电子竞采老前端 awardManage：
   · 待办选项卡（2026-12-25 用户裁决：选项卡式并增加「全部」，仅「全部」页签可使用状态筛选；
     带数量、0 置灰；受托方＝暂存 / 待发放；竞租方/竞买方＝待领取）
   · 查询：关键字（标的名称 / 标的编号）＋ 状态下拉 ＋ 竞租方/竞买方选择（受托方）
   · 三大纵排信息列：标的信息 / 主体信息 / 成交价（红字 C-88）＋ 状态 Badge ＋ 操作（竖排 link）
   · 操作新窗口打开对应操作页（编辑 / 发放通知书（签章页）/ 领取通知书 / 查看）
   ========================================================= */

import React, { useMemo, useState } from 'react';
import { Badge, Button, Input, Popconfirm, Select, Tag } from 'antd';
import { PageWrap, TodoTabs } from '../../ui';
import { awards, getRole, useStoreVersion } from '../../domain';
import type { AwardRow, AwardState } from '../../domain';
import { normalizeRole } from '../../access';
import { openTab } from '../../nav';
import { AWARD_STATE_COLOR, StateBadge, dealText } from './award/award-shared';

const PAGE_SIZE = 10;

const STATE_LABEL: Record<AwardState, string> = {
  save: '暂存',
  waitIssue: '待发放',
  issued: '已发放（待领取）',
  received: '已领取',
  void: '已作废',
};

/** 操作页路由（新窗口打开，携标的定位） */
function awardUrl(path: string, r: AwardRow): string {
  return '/admin/' + path + '?p=' + r.gIdx + '&t=' + r.tIdx;
}

/* ---------- 三大纵排信息列（老系统 DescriptionsWrap 形态） ---------- */
function ProjectCell({ r }: { r: AwardRow }) {
  const v = r.v;
  return (
    <div>
      <div style={{ fontWeight: 500 }}>{v.name}</div>
      <div style={{ color: '#8c8c8c', fontSize: 13 }}>项目编号：{v.groupNo}</div>
      <div style={{ marginTop: 4 }}><Tag>{v.name}</Tag></div>
    </div>
  );
}

function SubjectCell({ r }: { r: AwardRow }) {
  const v = r.v;
  return (
    <div style={{ color: 'rgba(0,0,0,.65)', fontSize: 13 }}>
      <div>受托方：{v.execOrg}</div>
      <div>出租方/处置方：{v.lessor}</div>
      <div>竞租方/竞买方：{r.winner || '—'}</div>
    </div>
  );
}

/* ---------- 操作竖排链接（按状态×角色下发；2026-12-25 统一列表字体样式：与我的租售项目一致 13px <a> 链接） ---------- */
const OP_LINK_STYLE: React.CSSProperties = { color: '#1890ff' };

function ExecOps({ r }: { r: AwardRow }) {
  const st = r.notice.state;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
      {st === 'save' && (
        <a style={OP_LINK_STYLE} onClick={() => openTab(awardUrl('award-edit', r))}>
          编辑
        </a>
      )}
      {st === 'waitIssue' && (
        <a style={OP_LINK_STYLE} onClick={() => openTab(awardUrl('award-sign', r))}>
          发放通知书
        </a>
      )}
      {st === 'issued' && (
        <Popconfirm
          title="确定撤回此成交通知书的发放吗？"
          okText="确定"
          cancelText="取消"
          onConfirm={() => {
            awards.patch(r.gIdx, r.tIdx, { state: 'waitIssue' });
          }}
        >
          <a style={OP_LINK_STYLE}>撤回</a>
        </Popconfirm>
      )}
      <a style={OP_LINK_STYLE} onClick={() => openTab(awardUrl('award-view', r))}>
        查看
      </a>
    </div>
  );
}

function SupplierOps({ r }: { r: AwardRow }) {
  const st = r.notice.state;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 2 }}>
      {st === 'issued' && (
        <a style={OP_LINK_STYLE} onClick={() => openTab(awardUrl('award-receive', r))}>
          领取通知书
        </a>
      )}
      {st === 'received' && (
        <a style={OP_LINK_STYLE} onClick={() => openTab(awardUrl('award-view', r))}>
          查看
        </a>
      )}
    </div>
  );
}

/* ---------- 页面 ---------- */
export function AwardManagePage() {
  useStoreVersion();
  const role = normalizeRole(getRole());
  const isSupplier = role === '竞租方/竞买方' || role === '竞租方/竞买方';

  const [kw, setKw] = useState('');
  const [applied, setApplied] = useState('');
  /* 待办页签（'all'＝全部）；状态筛选仅「全部」页签显示并生效 */
  const [todo, setTodo] = useState<'all' | AwardState>('all');
  const [stateFilter, setStateFilter] = useState<'all' | AwardState>('all');
  const [winner, setWinner] = useState<string | undefined>(undefined);
  const [appliedWinner, setAppliedWinner] = useState<string | undefined>(undefined);
  const [page, setPage] = useState(1);

  const all = awards.list();

  /* 竞租方/竞买方仅见已发放后的通知书（已发放·待领取 / 已领取）；暂存 / 待发放 / 已作废行不展示（REQ-154） */
  const visible = isSupplier
    ? all.filter((r) => r.notice.state === 'issued' || r.notice.state === 'received')
    : all;

  /* 待办数量（REQ-156：带数量、0 置灰；按当前角色可见行统计，与「全部」页签数量同口径） */
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    visible.forEach((r) => {
      c[r.notice.state] = (c[r.notice.state] || 0) + 1;
    });
    return c;
  }, [visible]);

  const todoItems: { value: AwardState; label: string }[] = isSupplier
    ? [{ value: 'issued', label: '待领取' }]
    : [
        { value: 'save', label: '暂存' },
        { value: 'waitIssue', label: '待发放' },
      ];

  const filtered = visible.filter((r) => {
    if (todo !== 'all') {
      if (r.notice.state !== todo) return false;
    } else if (stateFilter !== 'all' && r.notice.state !== stateFilter) {
      return false;
    }
    if (appliedWinner && r.winner !== appliedWinner) return false;
    if (applied) {
      const kwv = applied.toLowerCase();
      const hit =
        r.v.name.toLowerCase().includes(kwv) ||
        r.v.groupNo.toLowerCase().includes(kwv) ||
        r.v.name.toLowerCase().includes(kwv);
      if (!hit) return false;
    }
    return true;
  });

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const curPage = Math.min(page, totalPages);
  const pageRows = filtered.slice((curPage - 1) * PAGE_SIZE, curPage * PAGE_SIZE);

  const apply = () => {
    setApplied(kw.trim());
    setAppliedWinner(winner);
    setPage(1);
  };
  const reset = () => {
    setKw('');
    setApplied('');
    setTodo('all');
    setStateFilter('all');
    setWinner(undefined);
    setAppliedWinner(undefined);
    setPage(1);
  };

  const cols = [
    { title: '标的信息', width: 280, render: (_: unknown, r: AwardRow) => <ProjectCell r={r} /> },
    { title: '主体信息', width: 230, render: (_: unknown, r: AwardRow) => <SubjectCell r={r} /> },
    {
      title: '成交价',
      width: 180,
      render: (_: unknown, r: AwardRow) => (
        <span style={{ color: '#e04a48', fontWeight: 600 }}>{dealText(r)}</span>
      ),
    },
    { title: '状态', width: 150, render: (_: unknown, r: AwardRow) => <StateBadge state={r.notice.state} /> },
    {
      title: '操作',
      width: 130,
      render: (_: unknown, r: AwardRow) => (isSupplier ? <SupplierOps r={r} /> : <ExecOps r={r} />),
    },
  ];

  return (
    <PageWrap
      title="成交通知书管理"
      extra={<Tag color="blue">文书统一命名《成交通知书》</Tag>}
      className="admin-list-page"
    >
      {/* 待办选项卡（2026-12-25 用户裁决：选项卡式并增加「全部」，仅「全部」页签可使用状态筛选） */}
      <TodoTabs
        value={todo}
        onChange={(k) => {
          setTodo(k as 'all' | AwardState);
          setStateFilter('all');
          setPage(1);
        }}
        items={[
          { key: 'all', label: '全部', count: visible.length },
          ...todoItems.map((t) => ({
            key: t.value,
            label: t.label,
            count: counts[t.value] || 0,
            disabled: !counts[t.value],
          })),
        ]}
      />

      {/* 查询区 */}
      <div style={{ background: '#fff', padding: 16, marginBottom: 12, display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Input
          allowClear
          style={{ width: 300 }}
          placeholder="标的名称 / 标的编号"
          value={kw}
          onChange={(e) => setKw(e.target.value)}
          onPressEnter={apply}
        />
        {todo === 'all' && (
          <Select
            allowClear
            placeholder="状态"
            style={{ width: 160 }}
            value={stateFilter === 'all' ? undefined : stateFilter}
            onChange={(v) => {
              setStateFilter((v as 'all' | AwardState) || 'all');
              setPage(1);
            }}
            options={(isSupplier
              ? (['issued', 'received'] as AwardState[])
              : (['save', 'waitIssue', 'issued', 'received', 'void'] as AwardState[])
            ).map((s) => ({ value: s, label: STATE_LABEL[s] }))}
          />
        )}
        {!isSupplier && (
          <Select
            allowClear
            showSearch
            placeholder="竞租方/竞买方"
            style={{ width: 220 }}
            value={winner}
            onChange={(v) => setWinner(v)}
            options={[...new Set(all.map((r) => r.winner).filter(Boolean))].map((w) => ({ value: w as string, label: w }))}
          />
        )}
        <Button type="primary" onClick={apply}>查询</Button>
        <Button onClick={reset}>重置</Button>
        <span style={{ color: '#8c8c8c', fontSize: 13 }}>
          共找到 {filtered.length} 条
        </span>
      </div>

      <div style={{ background: '#fff' }}>
        {pageRows.length === 0 ? (
          <div style={{ padding: '48px 0', textAlign: 'center', color: '#8c8c8c', fontSize: 13 }}>
            {isSupplier
              ? '暂无可领取的成交通知书（通知书发放后可在此领取）'
              : '暂无成交通知书（结果公告发布后按成交标的自动创建）'}
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ background: '#fafafa', textAlign: 'left' }}>
                {cols.map((c) => (
                  <th key={c.title} style={{ padding: '12px 16px', fontWeight: 600, color: '#262626', borderBottom: '1px solid #f0f0f0', width: c.width }}>
                    {c.title}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pageRows.map((r) => (
                <tr key={r.gIdx + ':' + r.tIdx + ':' + r.notice.state} style={{ borderBottom: '1px solid #f0f0f0' }}>
                  <td style={{ padding: '14px 16px' }}><ProjectCell r={r} /></td>
                  <td style={{ padding: '14px 16px' }}><SubjectCell r={r} /></td>
                  <td style={{ padding: '14px 16px' }}>
                    <span style={{ color: '#e04a48', fontWeight: 600 }}>{dealText(r)}</span>
                  </td>
                  <td style={{ padding: '14px 16px' }}><StateBadge state={r.notice.state} /></td>
                  <td style={{ padding: '14px 16px' }}>
                    {isSupplier ? <SupplierOps r={r} /> : <ExecOps r={r} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* 真实分页 */}
      <div style={{ background: '#fff', padding: '12px 16px', display: 'flex', justifyContent: 'flex-end', gap: 8, alignItems: 'center' }}>
        <span style={{ color: '#8c8c8c', fontSize: 13 }}>共 {filtered.length} 条</span>
        <Button size="small" style={{ fontSize: 13 }} disabled={curPage <= 1} onClick={() => setPage(curPage - 1)}>上一页</Button>
        <span style={{ fontSize: 13 }}>{curPage} / {totalPages}</span>
        <Button size="small" style={{ fontSize: 13 }} disabled={curPage >= totalPages} onClick={() => setPage(curPage + 1)}>下一页</Button>
      </div>

      {/* Badge 状态图例（REQ-156 状态呈现） */}
      <div style={{ marginTop: 12, color: '#8c8c8c', fontSize: 13, display: 'flex', gap: 16 }}>
        {(['save', 'waitIssue', 'issued', 'received'] as AwardState[]).map((s) => (
          <Badge key={s} color={AWARD_STATE_COLOR[s]} text={STATE_LABEL[s]} />
        ))}
      </div>
    </PageWrap>
  );
}

