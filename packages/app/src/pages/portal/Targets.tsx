/* =========================================================
   全部标的——移植 asset-lease-v2/portal/targets.html
   胶囊点选即筛，条件同步 URL，已选条件条可删可清空；
   标的列表＝数据总线「全部项目的全部标的」（batches.allTargets()）。
   分页：每页 12 条（3 行 × 4 列），页码同步 URL（?page=），筛选条件变化回到第 1 页；
   标的详情在新标签页打开（见 nav.ts）。
   ========================================================= */

import React, { useMemo, useRef, useState } from 'react';
import { Button, Input } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { batches, useStoreVersion } from '../../domain';
import type { TargetView } from '../../domain';
import { openTab } from '../../nav';
import { Chips, Crumb, Empty, SelectedBar } from './ui';
import { TargetCard } from './TargetCard';
import { DateField } from '../admin/datetime-fields';

const PAGE_SIZE = 12;
const CATEGORIES = ['住宅/公寓', '商铺/写字楼', '厂房/仓库', '车辆/运输工具', '机器/设备', '电子/办公设备', '家具/家电', '库存/物资', '无形资产', '其他资产'];
const STATE_TEXT: Record<string, string> = { wait: '即将开始', process: '正在进行', closed: '报价/报名截止', ended: '已结束' };
const DATE_LABEL: Record<string, string> = { '7d': '近 7 天', '30d': '近 30 天', custom: '自定义' };

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString().slice(0, 10);
}

export function TargetsPage() {
  const navigate = useNavigate();
  useStoreVersion();
  const [sp, setSp] = useSearchParams();
  const [kwInput, setKwInput] = useState<string | null>(null);
  const listTop = useRef<HTMLDivElement>(null);
  const kw = kwInput !== null ? kwInput : sp.get('keyword') || '';

  const all = useMemo(() => batches.allTargets(), [sp]);
  const cities = useMemo(() => Array.from(new Set(all.map((t) => t.city).filter(Boolean))), [all]);

  /** 条件变化统一回到第 1 页（page 从 URL 删除），避免停留在已不存在的页码 */
  const setParam = (k: string, v: string) => {
    const next = new URLSearchParams(sp);
    if (v) next.set(k, v);
    else next.delete(k);
    next.delete('page');
    setSp(next);
  };
  const reset = () => {
    setKwInput(null);
    setSp(new URLSearchParams());
  };

  const from = sp.get('date') === '7d' ? daysAgo(7) : sp.get('date') === '30d' ? daysAgo(30) : sp.get('dateFrom') || '';
  const to = sp.get('date') === 'custom' || sp.get('dateFrom') ? sp.get('dateTo') || '' : '';
  const cats = (sp.get('category') || '').split(',').filter(Boolean);

  const list: (TargetView & { gIdx: number; tIdx: number })[] = all.filter((t) => {
    if (kw && t.name.indexOf(kw) === -1 && (t.code || '').indexOf(kw) === -1) return false;
    if (sp.get('transferMode') && t.flowMode !== sp.get('transferMode')) return false;
    if (cats.length && cats.indexOf(t.category) === -1) return false;
    if (sp.get('bidMode') && t.bidMode !== sp.get('bidMode')) return false;
    if (sp.get('area') && t.city !== sp.get('area')) return false;
    if (sp.get('state') && t.status !== sp.get('state')) return false;
    if (from && t.pub < from) return false;
    if (to && t.pub > to) return false;
    return true;
  });

  /* 分页：页码来自 URL（?page=），越界时收敛到最后一页 */
  const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(sp.get('page') || 1) || 1), totalPages);
  const pageList = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const gotoPage = (p: number) => {
    const next = new URLSearchParams(sp);
    if (p <= 1) next.delete('page');
    else next.set('page', String(p));
    setSp(next);
    listTop.current?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  };

  const tags: [string, string, string][] = [];
  (['transferMode', 'category', 'bidMode', 'area', 'state', 'date'] as const).forEach((g) => {
    (sp.get(g) || '').split(',').filter(Boolean).forEach((v) => {
      const label =
        g === 'transferMode' ? (v === 'lease' ? '资产租赁' : '资产处置')
        : g === 'bidMode' ? (v === 'auction' ? '在线竞价' : '一次报价（价高者得 / 综合评审）')
        : g === 'state' ? STATE_TEXT[v]
        : g === 'date' ? DATE_LABEL[v] || v
        : v;
      tags.push([label, g, v]);
    });
  });
  if (kw) tags.unshift(['关键字：' + kw, 'keyword', '']);

  const row = (label: string, group: string, options: { label: string; value: string }[], multi?: boolean, cat?: boolean) => (
    <div style={{ display: 'flex', gap: 16, padding: '6px 0' }}>
      <span style={{ flex: '0 0 72px', fontSize: 13, color: 'rgba(0,0,0,.45)', lineHeight: '26px' }}>{label}</span>
      <Chips
        options={options}
        value={sp.get(group) || ''}
        multi={multi}
        cat={cat}
        onChange={(v) => {
          setParam(group, v);
          if (group === 'date' && v !== 'custom') {
            const next = new URLSearchParams(sp);
            next.delete('dateFrom');
            next.delete('dateTo');
            next.delete('page');
            if (v) next.set('date', v);
            else next.delete('date');
            setSp(next);
          }
        }}
      />
    </div>
  );

  return (
    <div style={{ width: 1200, margin: '0 auto', padding: '20px 0' }}>
      <Crumb items={[<a key="h" onClick={() => navigate('/portal/home')} style={{ cursor: 'pointer' }}>首页</a>, '全部标的']} />

      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 20px', marginBottom: 20 }}>
        <div style={{ display: 'flex', gap: 16, padding: '6px 0' }}>
          <span style={{ flex: '0 0 72px', fontSize: 13, color: 'rgba(0,0,0,.45)', lineHeight: '26px' }}>关键字</span>
          <Input
            style={{ width: 320 }}
            placeholder="标的名称 / 标的编号"
            value={kw}
            onChange={(e) => setKwInput(e.target.value)}
            onPressEnter={() => setParam('keyword', kw)}
          />
          <Button type="primary" onClick={() => setParam('keyword', kw)}>搜索</Button>
        </div>
        {row('流转方式', 'transferMode', [{ label: '全部', value: '' }, { label: '资产租赁', value: 'lease' }, { label: '资产处置', value: 'dispose' }])}
        {row('标的分类', 'category', [{ label: '全部', value: '' }].concat(CATEGORIES.map((c) => ({ label: c, value: c }))), true, true)}
        {row('竞价模式', 'bidMode', [{ label: '全部', value: '' }, { label: '在线竞价', value: 'auction' }, { label: '一次报价（价高者得 / 综合评审）', value: 'one-time' }])}
        {row('所在地', 'area', [{ label: '全部', value: '' }].concat(cities.map((c) => ({ label: c, value: c }))))}
        {row('展示状态', 'state', [{ label: '全部', value: '' }, { label: '即将开始', value: 'wait' }, { label: '正在进行', value: 'process' }, { label: '报价/报名截止', value: 'closed' }, { label: '已结束', value: 'ended' }])}
        <div style={{ display: 'flex', gap: 16, padding: '6px 0' }}>
          <span style={{ flex: '0 0 72px', fontSize: 13, color: 'rgba(0,0,0,.45)', lineHeight: '26px' }}>发布时间</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <Chips
              options={[{ label: '不限', value: '' }, { label: '近 7 天', value: '7d' }, { label: '近 30 天', value: '30d' }, { label: '自定义', value: 'custom' }]}
              value={sp.get('date') || ''}
              onChange={(v) => setParam('date', v)}
            />
            {sp.get('date') === 'custom' && (
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                {/* 2026-12-25 用户裁决：日期选择改用 antd DatePicker，开始日期不晚于结束日期（日历面板禁选） */}
                <DateField style={{ width: 150 }} value={sp.get('dateFrom') || ''} notAfter={sp.get('dateTo') || undefined} onChange={(v) => setParam('dateFrom', v)} />
                至
                <DateField style={{ width: 150 }} value={sp.get('dateTo') || ''} notBefore={sp.get('dateFrom') || undefined} onChange={(v) => setParam('dateTo', v)} />
              </span>
            )}
          </div>
        </div>
        <SelectedBar
          tags={tags}
          onDrop={(g, v) => {
            const next = new URLSearchParams(sp);
            if (g === 'keyword') next.delete('keyword');
            else if (g === 'category') {
              const rest = cats.filter((x) => x !== v);
              if (rest.length) next.set('category', rest.join(','));
              else next.delete('category');
            } else next.delete(g);
            next.delete('page');
            setKwInput(null);
            setSp(next);
          }}
          onClear={reset}
        />
      </div>

      <div ref={listTop} style={{ marginBottom: 16, fontSize: 14 }}>共 {list.length} 个标的</div>

      {list.length === 0 ? (
        <Empty text="暂时还没有您想要查看的标的，过一会再来看看吧！" />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 20 }}>
          {pageList.map((t) => (
            <TargetCard
              key={t.gIdx + ':' + t.tIdx}
              t={t}
              onOpen={() => openTab('/portal/target-detail?p=' + t.gIdx + '&i=' + t.tIdx)}
            />
          ))}
        </div>
      )}

      {list.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 20, fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
          <span>共 {list.length} 条</span>
          <span style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
            <PageBtn disabled={page === 1} onClick={() => gotoPage(page - 1)}>上一页</PageBtn>
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
              <PageBtn key={p} active={p === page} onClick={() => gotoPage(p)}>{p}</PageBtn>
            ))}
            <PageBtn disabled={page === totalPages} onClick={() => gotoPage(page + 1)}>下一页</PageBtn>
          </span>
        </div>
      )}
    </div>
  );
}

/** 分页按钮：沿用 v2 方框页码外观，补上可点击与禁用态 */
function PageBtn({ children, active, disabled, onClick }: { children: React.ReactNode; active?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <span
      onClick={disabled ? undefined : onClick}
      style={{
        padding: '3px 10px', borderRadius: 4, userSelect: 'none',
        border: '1px solid ' + (active ? '#1890ff' : '#d9d9d9'),
        color: active ? '#1890ff' : disabled ? 'rgba(0,0,0,.25)' : undefined,
        cursor: disabled ? 'not-allowed' : 'pointer',
      }}
    >
      {children}
    </span>
  );
}

