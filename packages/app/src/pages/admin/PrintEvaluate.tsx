/* =========================================================
   评审结果（打印）——V4 单标的版式（2026-11-12 用户裁决）
   V4 取消项目概念：一次评审只针对一个标的，打印单据聚焦单标的，
   不再罗列同批次其余标的。内容结构：
   基础信息（标的编号 / 竞价方式 / 报价起止时间 / 项目受托方）
   + 标的信息 + 报价竞租方/竞买方列表 + 评审结果（是否通过评审 / 综合评审 /
   未通过原因）+ 评审汇总 + 澄清记录（有则展示）+ 签署区。
   数据全部取自数据总线（batch.view + reviews），?no=&t= 定位当前评审标的；
   缺省＝综合评审行 0025 首个需评审标的。金额＝月租金（C-88）。
   ========================================================= */

import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { batch, batches, reviewMaterials, reviews, useStoreVersion } from '../../domain';
import type { ClarifyRound, ReviewBid, TargetView } from '../../domain';
import { findRow } from './project-rows';
import { PrintH1, PrintShell, PrintTable, SignRow } from './print-shell';

const CLARIFY_TEXT: Record<ClarifyRound['status'], string> = {
  pending: '待响应',
  responded: '已响应',
  timeout: '超时未响应',
};

const fmtAmt = (n: number) => n.toLocaleString('zh-CN', { minimumFractionDigits: 2 });

export function PrintEvaluatePage() {
  const [sp] = useSearchParams();
  useStoreVersion();

  const row = findRow(sp.get('no')) || findRow('XJZC-2026-0025');
  const list = batches.list();
  const pIdx = Math.min(Math.max(row ? row.pIdx : Number(sp.get('p') || 0), 0), list.length - 1);
  const p = list[pIdx] || list[0];
  const all: TargetView[] = p.targets.map((_, i) => batch.view(i, pIdx));
  const views = row?.targetCount ? all.slice(0, row.targetCount) : all;
  const tIdx = Math.min(Math.max(Number(sp.get('t') || 0), 0), views.length - 1);
  const v = views[tIdx];
  const isLease = p.flowMode === 'lease';
  const PT = (p.flowMode === 'lease' ? '竞租方' : '竞买方');

  /* 评审室总线结论：评审行 / 小组成员 / 澄清留痕；
     名单来源（D-25）：结果公告发布页「评审材料」区录入优先，未录入回退原评审页演示值 */
  const review = reviews.get(pIdx, v.idx);
  const mat = reviewMaterials.get(pIdx);
  const memberNames = mat.members.length ? mat.members : review.members;
  const rows = review.rows;
  const pass = rows.filter((r) => r.pass === true);
  const fail = rows.filter((r) => r.pass === false);
  const pending = rows.filter((r) => r.pass === null);
  const clPending = rows.filter((r) => r.clarify === 'pending').length;
  const scoring = v.evalLocked;
  const clarifies = rows.flatMap((r) => (r.clarifyHistory || []).map((c) => ({ buyer: r.buyer, ...c })));

  /* 是否进入评审：启用评审且报价竞买方数量达到最小参与家数。
     报价{PT}数量以评审页同源的 review.rows（报价列表）为准，不用 v.records（两者不同源，records 可能为空） */
  const noEvalReason = !v.evalOn
    ? '未启用评审'
    : rows.length === 0
      ? '无有效报价'
      : rows.length < v.minBidders
        ? `报价${PT}数量 ` + rows.length + ' 家，未达最小参与家数（' + v.minBidders + ' 家）'
        : undefined;

  /* 推荐成交方：综合评审取最高得分；其余按成交原则（winRule）取报价最高 */
  const best = scoring
    ? pass.slice().sort((a, b) => (b.score ?? -1) - (a.score ?? -1))[0]
    : pass.slice().sort((a, b) => b.amt - a.amt)[0];
  const conclusion = noEvalReason
    ? '无需评审（' + noEvalReason + '），不进入评审'
    : pending.length
      ? '评审进行中，尚有 ' + pending.length + ' 个报价待评审'
      : !pass.length
        ? `无通过评审的${PT}，默认流标`
        : '评审完成，进入开标结果确认（推荐成交方：' +
          best.buyer +
          (scoring && best.score != null ? '，综合得分 ' + best.score.toFixed(2) : '') +
          '）';

  const reviewRow = (r: ReviewBid, i: number): React.ReactNode[] => [
    String(i + 1),
    r.buyer + '（' + r.kind + '）',
    r.pass === null ? '待评审' : r.pass ? '通过' : '不通过',
    ...(scoring ? [r.pass === true && r.score != null ? r.score.toFixed(2) : '—'] : []),
    r.pass === false && r.reason ? r.reason : '—',
  ];

  return (
    <PrintShell backTo={'/admin/review-target?no=' + (row?.no || v.code) + '&t=' + tIdx}>
      <h1 style={PrintH1}>评审结果</h1>

      {/* 顶部基础信息并入「标的信息」表（2026-11-12 用户裁决） */}
      <PrintTable
        caption="标的信息"
        head={['项目', '内容']}
        rows={[
          ['标的编号', v.code],
          ['标的名称', v.name],
          ['标的类别', v.category || '—'],
          ['标的位置', (v.city + ' ' + v.addr).trim() || '—'],
          ['面积', v.area ? String(v.area) : '—'],
          ['计价方式', v.priceModeDesc || '—'],
          ['租赁时长', isLease ? v.leaseMonths + ' 个月' : '—'],
          ['竞买限价', (isLease ? v.limitRentText : v.priceText) || '—'],
          ['竞买保证金', v.depositText || '—'],
          ['竞价方式', v.bidText],
          ['评审方式', v.evalOn ? '启用评审' + (scoring ? '（评分最高成交）' : '') : '未启用评审'],
          ['报价开始时间', v.start || '—'],
          ['报价截止时间', v.end || '—'],
          ['项目受托方', v.execOrg || '—'],
        ]}
      />

      {noEvalReason ? (
        <div style={{ margin: 0, fontSize: 13, color: '#555', lineHeight: '22px', marginBottom: 24 }}>
          无需评审（{noEvalReason}），不进入评审。
        </div>
      ) : (
        <>
          <PrintTable
            caption={`报价${PT}列表`}
            head={['序号', `${PT}`, '联系方式', '报价金额（' + (isLease ? '元 / 月' : '元') + '）', '报价时间']}
            rows={rows.map((r, i) => [
              String(i + 1),
              r.buyer + '（' + r.kind + '）',
              r.contact,
              fmtAmt(r.amt),
              r.time,
            ])}
          />

          <PrintTable
            caption="评审结果（评审结论为单组结论）"
            head={['序号', `${PT}`, '是否通过评审', ...(scoring ? ['综合得分'] : []), '未通过原因']}
            rows={rows.map(reviewRow)}
          />

          {clarifies.length > 0 && (
            <PrintTable
              caption="澄清记录"
              head={['序号', `${PT}`, '澄清原因', '发起时间', '响应截止时间', '响应内容', '状态']}
              rows={clarifies.map((c, i) => [
                String(i + 1),
                c.buyer,
                c.reason,
                c.start || '—',
                c.end || '—',
                c.response || '—',
                CLARIFY_TEXT[c.status],
              ])}
            />
          )}
        </>
      )}

      <PrintTable
        caption="评审汇总"
        head={[`报价${PT}数量（家）`, '通过评审（家）', '不通过（家）', '待评审（家）', '待澄清响应（家）', '评审结论']}
        rows={[[String(rows.length), String(pass.length), String(fail.length), String(pending.length), String(clPending), conclusion]]}
      />

      <div style={SignRow}>
        {scoring && memberNames.length > 0 && <span>评审小组成员名单：{memberNames.join('、')}</span>}
        <span>记录人（签字）：________________</span>
        <span>日期：____年____月____日</span>
      </div>
    </PrintShell>
  );
}
