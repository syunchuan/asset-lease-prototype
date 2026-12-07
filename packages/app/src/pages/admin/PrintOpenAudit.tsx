/* =========================================================
   开标结果审核表（打印）——移植 asset-lease-v2/admin/print-open-audit.html
   数据：取自数据总线（?no=标的编号 列表行 / ?p=批次下标；缺省＝已发布结果公告行 0019）
   金额口径：租赁＝月租金（C-88），处置＝总价
   ========================================================= */

import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { batch, batches, useStoreVersion } from '../../domain';
import type { TargetView } from '../../domain';
import { findRow } from './project-rows';
import { PrintH1, PrintMeta, PrintShell, PrintTable, SignRow } from './print-shell';

const DEALERS = ['重庆宏远实业有限公司（机构）', '重庆万景置业代理有限公司（机构）', '重庆启元科技发展有限公司（机构）'];

export function PrintOpenAuditPage() {
  const [sp] = useSearchParams();
  useStoreVersion();

  const row = findRow(sp.get('no')) || findRow('XJZC-2026-0019');
  const list = batches.list();
  const pIdx = Math.min(Math.max(row ? row.pIdx : Number(sp.get('p') || 0), 0), list.length - 1);
  const p = list[pIdx] || list[0];
  const all: TargetView[] = p.targets.map((_, i) => batch.view(i, pIdx));
  const views = row?.targetCount ? all.slice(0, row.targetCount) : all;
  const isLease = p.flowMode === 'lease';

  const quoteCnt = views.reduce((s, v) => s + v.records.length, 0);
  const winCnt = views.filter((v) => v.records.length > 0).length;
  const failCnt = views.filter((v) => v.records.length === 0 && v.rawStatusText !== '流拍').length;
  const liuCnt = views.filter((v) => v.records.length === 0 && v.rawStatusText === '流拍').length;

  return (
    <PrintShell backTo="/admin/project-list">
      <h1 style={PrintH1}>开标结果审核表</h1>
      <div style={PrintMeta}>
        <span>标的名称：{row?.name || (p.targets[0]?.name || '')}</span>
        <span>标的编号：{row?.no || p.groupNo}</span>
        <span>开标时间：{views.map((v) => v.end).sort().slice(-1)[0]}</span>
        <span>竞价模式：{views[0]?.bidText || '—'}</span>
      </div>

      <PrintTable
        caption="各标的开标结果"
        head={['序号', '标的名称', '成交方', '成交金额（' + (isLease ? '元 / 月' : '元') + '）', '结果状态']}
        rows={views.map((v, i) => {
          const max = v.records.length ? Math.max(...v.records.map((r) => r.amt)) : 0;
          const failText = v.rawStatusText === '流拍' ? '流标（参与家数不足）' : '废标（参与家数不足）';
          return [
            String(i + 1),
            v.name,
            v.records.length ? DEALERS[i % DEALERS.length] : '—',
            max ? <b style={{ color: '#B4342F' }}>{max.toLocaleString('zh-CN', { minimumFractionDigits: 2 })}</b> : '—',
            v.records.length ? '成交' : failText,
          ];
        })}
      />

      <PrintTable
        caption="开标情况汇总"
        head={['标的数量', '报名家数', '有效报价家数', '成交标的数', '废标标的数', '流标标的数']}
        rows={[[String(views.length), String(quoteCnt), String(quoteCnt), String(winCnt), String(failCnt), String(liuCnt)]]}
      />

      <div style={SignRow}>
        <span>开标人（签字）：________________</span>
        <span>监督人（签字）：________________</span>
        <span>日期：____年____月____日</span>
      </div>

      <div style={{ textAlign: 'center', marginTop: 28, fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
        本表由资产租售平台自动生成（打印版式，不使用 IE 打印控件）。
      </div>
    </PrintShell>
  );
}

