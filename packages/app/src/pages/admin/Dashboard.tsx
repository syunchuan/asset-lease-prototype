/* =========================================================
   报价大屏 —— 移植 asset-lease-v2/admin/dashboard.html
   入口：标的列表 / 标的详情「报价大屏」（演示新窗口），携带 ?no=<标的编号>&t=<标的下标>
   - 极简容器三态演示：加载中 / 加载成功（远端组件占位）/ 加载失败（手动重试）
   - 大屏内不展示竞租方/竞买方名称，仅展示竞买号；图表由远端组件提供，本平台不重复实现
   ========================================================= */

import React, { useState } from 'react';
import { Button } from 'antd';
import styled from 'styled-components';
import { useSearchParams } from 'react-router-dom';
import { PageWrap } from '../../ui';
import { batch, batches, useStoreVersion } from '../../domain';
import type { Batch, TargetView } from '../../domain';
import { findRow } from './project-rows';

/* 大屏容器（v2 .screen-wrap：深色底、去边框极简容器） */
const ScreenWrap = styled.div`
  background: #0c1420;
  border: 1px solid #1e2b3d;
  border-radius: 8px;
  min-height: 520px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 16px;
  text-align: center;
  color: #8fa3bd;
  font-size: 14px;
  padding: 40px;
`;
const ScreenTitle = styled.div`
  color: #dce6f2;
  font-size: 18px;
  font-weight: 500;
`;
const Spinner = styled.div`
  width: 28px;
  height: 28px;
  border-radius: 50%;
  border: 2px solid rgba(143, 163, 189, 0.3);
  border-top-color: #4c8dee;
  margin: 0 auto 16px;
  animation: v3-spin 0.8s linear infinite;
  @keyframes v3-spin {
    to {
      transform: rotate(360deg);
    }
  }
`;
/* 远端大屏指标节点（v2 深色节点样式） */
const RelNode = styled.div`
  background: #111c2b;
  border: 1px solid #1e2b3d;
  color: #dce6f2;
  padding: 18px 20px;
  border-radius: 8px;
  font-size: 14px;
  small {
    display: block;
    margin-top: 8px;
    color: #8fa3bd;
    font-size: 12px;
  }
`;

export function DashboardPage() {
  const [sp] = useSearchParams();
  useStoreVersion();

  const row = findRow(sp.get('no'));
  const list = batches.list();
  const pIdx = Math.min(Math.max(row ? row.pIdx : Number(sp.get('p') || 0), 0), list.length - 1);
  const p: Batch = list[pIdx] || list[0];
  const no = row?.no || p.groupNo;

  const allViews: TargetView[] = p.targets.map((_, i) => batch.view(i, pIdx));
  const views = row?.targetCount ? allViews.slice(0, row.targetCount) : allViews;
  const tIdx = Math.min(Math.max(Number(sp.get('t') || 0), 0), views.length - 1);
  const v = views[tIdx];

  /* 三态演示（v2 setState）：加载中 / 加载成功 / 加载失败 */
  const [state, setState] = useState<'loading' | 'ok' | 'fail'>('loading');
  const retry = () => {
    setState('loading');
    setTimeout(() => setState('ok'), 1200);
  };

  return (
    <PageWrap
      title="报价大屏"
      extra={
        <div style={{ display: 'flex', gap: 8 }}>
          <Button onClick={() => setState('loading')}>加载中</Button>
          <Button onClick={() => setState('ok')}>加载成功</Button>
          <Button onClick={() => setState('fail')}>加载失败</Button>
        </div>
      }
    >
      {/* 项目上下文 */}
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        {row?.name || (p.targets[0]?.name || '')}（{no}）· {v.bidText} ·{' '}
        {v.bidMode === 'auction' ? '竞价时段' : '报价时段'} {v.start} ~ {v.end}
      </div>

      {/* 极简容器：去边框、透明背景（v2 注释口径） */}
      <ScreenWrap>
        {state === 'loading' && (
          <div>
            <Spinner />
            <ScreenTitle>正在加载大屏数据…</ScreenTitle>
          </div>
        )}

        {state === 'ok' && (
          <div style={{ width: '100%' }}>
            <ScreenTitle style={{ marginBottom: 8 }}>远端大屏组件渲染区（SystemJS 动态加载）</ScreenTitle>
            <div style={{ fontSize: 13, lineHeight: '22px', maxWidth: 760, margin: '0 auto' }}>
              节点：报价实时榜（竞买号 / 报价金额 / 出价时间）· 竞价倒计时 · 参与人数 · 出价次数曲线。
              <br />
              大屏内<b>不展示竞租方/竞买方名称</b>，仅展示竞买号；所有图表由远端组件提供，本平台不重复实现。
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                gap: 16,
                marginTop: 28,
              }}
            >
              <RelNode>
                当前最高报价
                <small>
                  {v.records.length
                    ? '¥ ' + Math.max(...v.records.map((r) => r.amt)).toLocaleString('zh-CN', { minimumFractionDigits: 2 }) + v.recordUnit +
                      '（竞买号 ' + v.records.slice().sort((a, b) => b.amt - a.amt)[0].no + '）'
                    : '暂无出价'}
                </small>
              </RelNode>
              <RelNode>
                剩余时间
                <small>00 时 42 分 18 秒</small>
              </RelNode>
              <RelNode>
                参与竞租方/竞买方数
                <small>8 人 · 出价 23 次</small>
              </RelNode>
            </div>
          </div>
        )}

        {state === 'fail' && (
          <div>
            <ScreenTitle style={{ color: '#F19B9B' }}>大屏组件加载失败</ScreenTitle>
            <div>请检查网络或稍后重试（不自动重试，需手动点击）。</div>
            <Button type="primary" style={{ marginTop: 6 }} onClick={retry}>
              重试
            </Button>
          </div>
        )}
      </ScreenWrap>

      <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 14 }}>
        提示：大屏为独立页面，常驻新窗口；关闭窗口不影响管理端操作。数据刷新方式（轮询 / 推送）与间隔以远端组件配置为准。
      </div>
    </PageWrap>
  );
}

