/* =========================================================
   可参与标的（供应商侧）——移植 asset-lease-v2/admin/available-targets.html
   行数据从 domain 总线派生（编号 / 项目 / 标的 / 时间窗与门户端同源，
   跳转以 ?p=&i= 精确命中对应标的）；「我的参与状态」为供应商侧演示轮换。
   操作按钮按「参与状态 × 竞价模式」渲染（v2 renderOps 逐字还原）。
   ========================================================= */

import React, { useEffect, useRef, useState } from 'react';
import { Button, Input, Pagination, Select, Table, Tag, message } from 'antd';
import { PageWrap } from '../../ui';
import { openTab } from '../../nav';
import { batches } from '../../domain';
import type { TargetView } from '../../domain';

type AvailRow = TargetView & { gIdx: number; tIdx: number };

/** 'YYYY-MM-DD HH:mm' / ISO → 'MM-DD HH:mm' 短格式 */
function short(s: string): string {
  return (s || '').replace('T', ' ').slice(5, 16);
}

/** 演示轮换：供应商参与状态（domain 不承载供应商侧状态） */
function stateOf(i: number): '未报名' | '已报名未报价' {
  return i % 2 === 0 ? '未报名' : '已报名未报价';
}

const ROWS: AvailRow[] = batches
  .allTargets()
  .filter((v) => v.phase !== 'ended');

/** 报名即将截止（真实口径：报名截止时间在今天起 3 天内） */
const DUE_SOON = ROWS.filter((v) => {
  const t = new Date(v.signupEndIso.replace(' ', 'T')).getTime();
  const diff = t - Date.now();
  return !isNaN(t) && diff > 0 && diff < 3 * 86400000;
}).length;

/** 时间解析（'YYYY-MM-DD HH:mm[ss]' / ISO → ms；解析失败返回 Infinity＝不门控） */
function ts(s: string): number {
  const n = new Date(String(s || '').replace(' ', 'T')).getTime();
  return isNaN(n) ? Infinity : n;
}

/** 操作按「参与状态 × 竞价方式 × 当前时间窗」派生：
    在线公开竞价＝报名（报名须知→网上报名）→ 资格预审 → 在线竞价（竞拍须知→竞拍大厅，仅竞价窗内）；
    一次性报价 / 综合评分＝报价时间窗内报名+报价（报价须知→网上报名-报价页，2026-11-12 用户裁决） */
function mainOp(r: AvailRow): { text: string; to: string } | { wait: string } {
  const st = stateOf(ROWS.indexOf(r));
  const no = '?no=' + r.code;
  const now = Date.now();
  if (r.bidText === '在线公开竞价') {
    if (now < ts(r.signupStartIso)) return { wait: '报名未开始' };
    if (now < ts(r.signupEndIso)) {
      return st === '未报名' ? { text: '报名', to: '/admin/signup-notice' + no } : { wait: '已报名，等待资格预审' };
    }
    if (now < ts(r.start)) return { wait: '等待资格预审' };
    if (now < ts(r.end)) return { text: '参与竞价', to: '/admin/auction-notice' + no };
    return { wait: '竞价已结束' };
  }
  if (now < ts(r.start)) return { wait: '报价未开始' };
  if (now < ts(r.end)) return { text: '报价', to: '/admin/quote-notice' + no };
  return { wait: '报价已截止' };
}

function RangeCell({ v }: { v: [string, string] }) {
  return (
    <span style={{ lineHeight: '20px' }}>
      {v[0]}
      <br />
      {v[1]}
    </span>
  );
}

export function AvailableTargetsPage() {
  const [isPerson, setIsPerson] = useState(false);
  const [refreshAt, setRefreshAt] = useState('刚刚');
  const secRef = useRef(0);
  const EMPTY = { no: '', target: '', area: '' };
  const [kw, setKw] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  /** 按已应用条件过滤（查询按钮生效；REQ-V4-12：竞买方侧去「项目名称」字段） */
  const rows = ROWS.filter(
    (r) =>
      (!applied.no || r.code.includes(applied.no)) &&
      (!applied.target || r.name.includes(applied.target)) &&
      (!applied.area || (r.city + ' / 重庆市').includes(applied.area)),
  );
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  /** 筛选后行数变少时页码收敛到末页 */
  const cur = Math.min(page, totalPages);
  const pagedRows = rows.slice((cur - 1) * PAGE_SIZE, cur * PAGE_SIZE);

  /* 30 秒自动刷新（仅更新时间指示，不重置筛选与分页） */
  useEffect(() => {
    const timer = setInterval(() => {
      secRef.current += 1;
      const sec = secRef.current;
      if (sec >= 30) {
        secRef.current = 0;
        setRefreshAt('刚刚');
      } else {
        setRefreshAt(sec < 60 ? sec + ' 秒前' : Math.floor(sec / 60) + ' 分钟前');
      }
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const openTarget = (r: AvailRow) => openTab('/portal/target-detail?p=' + r.gIdx + '&i=' + r.tIdx);

  return (
    <PageWrap
      title="可参与标的"
      extra={
        <Button
          onClick={() => {
            const next = !isPerson;
            setIsPerson(next);
            message.info(next ? '已切换为个人用户：不展示租售执行方 / 租售方筛选' : '已切换为供应商');
          }}
        >
          {isPerson ? '切换为供应商（PROVIDER）' : '切换为个人用户（PERSON）'}
        </Button>
      }
    >
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        仅返回已发布需求公告、报名或报价时间窗未结束、且你尚未完成参与动作的标的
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
          <Input placeholder="省 / 市 / 区（选到任意级均可）" value={kw.area} onChange={(e) => setKw({ ...kw, area: e.target.value })} />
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
          <Input placeholder="2026-10-01 至 2026-10-31" />
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <Button onClick={() => { setKw(EMPTY); setApplied(EMPTY); setPage(1); }}>重置</Button>
          <Button
            type="primary"
            onClick={() => { setApplied(kw); setPage(1); }}
          >
            查询
          </Button>
        </div>
      </div>

      {isPerson && (
        <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
          个人用户（PERSON）不展示「租售执行方 / 租售方」筛选条件（该字段后端亦不返回）。
        </div>
      )}

      {/* 计数 + 自动刷新 */}
      <div
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12,
        }}
      >
        <div style={{ fontSize: 14 }}>
          共找到 <b>{rows.length}</b> 个可参与标的
          <span style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>（其中 {DUE_SOON} 个报名即将截止）</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <span style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
            <span
              style={{
                display: 'inline-block', width: 8, height: 8, borderRadius: 4,
                background: '#52c41a', marginRight: 6,
              }}
            />
            自动刷新中 · 上次刷新 {refreshAt}
          </span>
          <Button
            onClick={() => {
              secRef.current = 0;
              setRefreshAt('刚刚');
              message.info('列表已刷新（时间窗结束的标的自动移出）');
            }}
          >
            刷新
          </Button>
        </div>
      </div>

      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16 }}>
        <Table
          rowKey="code"
          size="middle"
          pagination={false}
          dataSource={pagedRows}
          scroll={{ x: 1360 }}
          columns={[
            {
              title: '标的名称',
              render: (_, r) => <a onClick={() => openTarget(r)}>{r.name}</a>,
            },
            { title: '标的编号', dataIndex: 'code', width: 140 },
            {
              title: '流转方式', width: 100,
              render: (_, r) => <Tag color={r.flowText === '资产租赁' ? 'processing' : 'geekblue'}>{r.flowText}</Tag>,
            },
            { title: '竞价模式', dataIndex: 'bidText', width: 110, render: (v) => <Tag>{v}</Tag> },
            { title: '标的所在地', width: 130, render: (_, r) => r.city + ' / 重庆市' },
            {
              /* 2026-11-26 用户裁决：倒计时竞价〔长期挂网〕按长期挂网口径展示，不显示空时间窗 */
              title: '报名起止时间', width: 120,
              render: (_, r) =>
                r.auctionSubMode === 'countdown'
                  ? '长期挂网（报名倒计时 ' + r.regDuration + ' 小时）'
                  : r.signup
                    ? <RangeCell v={[short(r.signup), short(r.signupEndIso)]} />
                    : '—',
            },
            {
              title: '报价起止时间', width: 120,
              render: (_, r) =>
                r.auctionSubMode === 'countdown'
                  ? '竞价时长 ' + r.quoteHours + ' 小时 ' + r.quoteMinutes + ' 分钟'
                  : <RangeCell v={[short(r.start), short(r.end)]} />,
            },
            { title: '限价', width: 60, render: (_, r) => (typeof r.floorPrice === 'number' ? '有' : '无') },
            {
              title: '操作', width: 180,
              render: (_, r) => {
                const op = mainOp(r);
                return (
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <a onClick={() => openTarget(r)}>查看详情</a>
                    {'text' in op ? (
                      <>
                        <span style={{ color: 'rgba(0,0,0,.25)' }}>|</span>
                        <a onClick={() => openTab(op.to)}>{op.text}</a>
                      </>
                    ) : (
                      <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{op.wait}</span>
                    )}
                  </div>
                );
              },
            },
          ]}
        />
        <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
          <Pagination
            current={cur}
            total={rows.length}
            pageSize={PAGE_SIZE}
            showTotal={(t) => `共 ${t} 条 · 每页 10 条`}
            onChange={(p) => setPage(p)}
          />
        </div>
      </div>
    </PageWrap>
  );
}


