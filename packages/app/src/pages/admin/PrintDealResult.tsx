/* =========================================================
   成交结果会签单（打印）——对照老系统 OpenSale/PrintEnquiryResult.tsx 全量单标的化
   （2026-11-12 用户裁决：标题改「成交结果会签单」；标的信息块 + 结果信息表 +
     竞租方/竞买方报价信息表 + 会签意见手填 + 报价详情（勾选是否打印）+ 成交结果说明）
   老系统以项目为单位打印（逐包区块），V4 以标的为单位：
   - 项目信息（租售编号/创建日期/项目名称/报价起止/项目受托方）
     → 全部并入「标的信息」表（标的编号/项目编号/发布时间/标的名称/报价起止/项目受托方）
   - 「包 N」层级 → 单标的区块（V4 无包概念）
   数据：?no=标的编号 定位（缺省＝已发布结果公告行 0019 首个标的）；
   结果 / 逐竞租方/竞买方理由 / 废标流标说明取总线 openResults（2026-11-12 落库），
   理由缺省按开标结果确认页默认口径派生。
   金额口径：租赁＝月租金（C-88），处置＝总价；小计＝底价合计（floorTotal）。
   ========================================================= */

import React, { useState } from 'react';
import { Checkbox, Input } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { batch, batches, openQuotes, openResults, reviews, floorTotal, useStoreVersion } from '../../domain';
import type { OpenQuote, TargetView } from '../../domain';
import { findTargetRow } from './project-rows';
import { PrintH1, PrintShell, PrintTable } from './print-shell';

const { TextArea } = Input;

const fmtAmt = (n?: number) =>
  n == null ? '—' : Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2 });

/** 价格强调文本（对照老系统 PriceText 红字） */
const PRICE: React.CSSProperties = { color: '#B4342F', fontWeight: 700 };

/** 会签单区块标题（对照老系统 SectionTitle） */
const SectionTitle: React.CSSProperties = { fontSize: 15, fontWeight: 700, margin: '22px 0 10px' };

/** 报价详情卡片（对照老系统 QuoteDetailItem：边框盒） */
const QuoteItem: React.CSSProperties = { border: '1px solid #333', padding: 15, marginBottom: 20 };

export function PrintDealResultPage() {
  const [sp] = useSearchParams();
  useStoreVersion();
  /* 是否打印报价详情（对照老系统工具栏勾选；不勾时报价详情与成交结果说明不参与打印） */
  const [showQuoteDetail, setShowQuoteDetail] = useState(true);

  const trow = findTargetRow(sp.get('no')) || findTargetRow('XJZC-2026-0019');
  const list = batches.list();
  const pIdx = Math.min(Math.max(trow ? trow.g.pIdx : Number(sp.get('p') || 0), 0), list.length - 1);
  const p = list[pIdx] || list[0];
  const v: TargetView = batch.view(trow ? trow.tIdx : 0, pIdx);
  const isLease = v.flowMode === 'lease';
  const PT = v.terms.party;
  const scoring = v.evalLocked;

  const quotes: OpenQuote[] = openQuotes(pIdx, v.idx);
  const stored = openResults.get(pIdx, v.idx);
  const review = reviews.get(pIdx, v.idx);
  const passed = quotes.filter((q) => q.pass === true).length;
  /* 流标口径最小家数与开标结果确认页一致：在线竞价＝系统常量 1 */
  const min = v.bidMode === 'auction' ? 1 : v.minBidders;

  /* 成交方在推荐排名中的位置（成交结果说明「是否成交」列） */
  const winIdx = stored?.buyer ? quotes.findIndex((q) => q.buyer === stored.buyer) : -1;
  /* 理由：已落库取真实值；缺省按确认页默认口径派生（成交＝报价最高，其余＝存在更高报价） */
  const reasonOf = (q: OpenQuote, i: number) =>
    (stored?.reasons && stored.reasons[q.id]) ||
    (i === winIdx ? (scoring ? '综合得分最高' : '报价最高') : '存在更高报价');

  const isWin = stored?.status === '成交';
  /* 综合评审标的：得分取评审室单组结论（openQuotes 按金额排序，得分按报价 id 对齐） */
  const scoreOf = (id: string) => review.rows.find((r) => r.id === id)?.score;

  return (
    <PrintShell
      backTo={'/admin/project-detail?no=' + (trow?.no || v.code)}
      extra={
        <Checkbox checked={showQuoteDetail} onChange={(e) => setShowQuoteDetail(e.target.checked)}>
          是否打印报价详情
        </Checkbox>
      }
    >
      <h1 style={PrintH1}>成交结果会签单</h1>

      {/* 标的信息（老系统项目信息区的标的口径替换 + 包 N 区块合并；V4 无目录 / 包概念） */}
      <PrintTable
        caption="标的信息"
        head={['项目', '内容']}
        rows={[
          ['标的编号', v.code],
          ['项目编号', p.groupNo || '—'],
          ['发布时间', v.pub || p.publishTime || '—'],
          ['报价开始时间', v.start || '—'],
          ['报价截止时间', v.end || '—'],
          ['项目受托方', v.execOrg || '—'],
          ['标的类别', v.category || '—'],
          ['标的物名称', v.name + ((v.city + ' ' + v.addr).trim() ? '（' + (v.city + ' ' + v.addr).trim() + '）' : '')],
          ...(isLease
            ? [
                /* 2026-11-25 用户裁决：底价使用 stockLimit（租赁＝底价（月租金），处置＝起始限价），评估价不进底价 */
                ['租赁单价（底价）', <span style={PRICE}>{v.limitRentText || '—'}</span>],
                ['租赁面积', v.area ? v.area + '（㎡）' : '—'],
                ['租赁时长', (v.leaseMonths || 0) + ' 个月'],
              ]
            : [
                ['底价（单价）', <span style={PRICE}>{v.priceText || '—'}</span>],
                ['数量', '1（宗）'],
              ]),
          ['竞买保证金', v.depositText || '—'],
          ['小计', <span style={PRICE}>{fmtAmt(floorTotal(v))}</span>],
        ]}
      />

      {/* 结果信息表（对照老系统 DescriptionsWrap 逐项） */}
      <PrintTable
        caption="结果信息"
        head={['项目', '内容']}
        rows={[
          [`报价${PT}数量`, String(quotes.length)],
          ...(v.evalOn ? [['入围拟成交方数量', String(passed)]] : []),
          [`标的要求最少${PT}数量`, min + ' 家'],
          ['系统推荐成交结果', quotes.length ? '成交' : '流标'],
          ...(quotes.length ? [['系统推荐成交方', quotes[0].buyer]] : []),
          ['成交结果', stored ? stored.status : '未确认'],
          ...(isWin
            ? [
                ['成交方', stored?.buyer || '—'],
                ['成交金额（' + (isLease ? '元 / 月' : '元') + '）', <span style={PRICE}>{fmtAmt(stored?.amt)}</span>],
              ]
            : []),
          ...(stored && !isWin
            ? [[(stored.status === '废标' ? '废标说明' : '流标说明'), stored.resultDesc || '—']]
            : []),
          ...(isWin ? [['成交说明', '详见成交结果说明']] : []),
        ]}
      />

      {/* 竞租方/竞买方报价信息表（对照老系统 ResultTable：得分模式带综合得分列） */}
      {quotes.length > 0 && (
        <PrintTable
          caption={v.evalOn ? `入围${PT}报价信息` : `${PT}报价信息`}
          head={[
            ...(scoring ? ['综合得分'] : []),
            '报价（' + (isLease ? '元 / 月' : '元') + '）',
            '报价时间',
            `${PT}`,
          ]}
          rows={quotes.map((q) => {
            const score = scoreOf(q.id);
            return [
              ...(scoring ? [<span style={{ color: '#389E0D' }}>{score != null ? score.toFixed(2) : '—'}</span>] : []),
              <span style={PRICE}>{fmtAmt(q.amt)}</span>,
              q.time,
              <span>
                {q.buyer}
                <span style={{ display: 'block', color: 'rgba(0,0,0,.45)' }}>（{q.contact}，{q.phone}）</span>
              </span>,
            ];
          })}
        />
      )}

      {/* 会签意见（打印前手填，对照老系统 Input.TextArea） */}
      <div style={SectionTitle}>会签意见</div>
      <TextArea rows={4} placeholder="会签意见（打印前填写）" />

      {/* 报价详情（分页区块；不勾选「是否打印报价详情」时不参与打印） */}
      <div className={showQuoteDetail ? undefined : 'print-skip'}>
        <div style={{ ...SectionTitle, marginTop: 40, borderTop: '1px dashed #d9d9d9', paddingTop: 24 }}>
          {v.evalOn ? `入围${PT}报价详情` : `${PT}报价详情`}
        </div>
        {quotes.length ? (
          quotes.map((q) => (
            <div key={q.id} style={QuoteItem}>
              <div style={{ fontWeight: 700, marginBottom: 8 }}>{PT}名称：{q.buyer}</div>
              <div
                style={{
                  display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '8px 24px', fontSize: 13, marginBottom: 10,
                }}
              >
                <span>合计：<span style={PRICE}>{fmtAmt(q.amt)}</span></span>
                <span>报价时间：{q.time}</span>
                <span>联系人：{q.contact}</span>
                <span>联系电话：{q.phone}</span>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr>
                    {['报价（' + (isLease ? v.recordUnit : '元') + '）', '数量 / 面积', ...(isLease ? ['租赁时长（月）'] : []), '小计'].map(
                      (h) => (
                        <th key={h} style={{ border: '1px solid #333', background: '#f5f5f5', padding: 8, textAlign: 'left' }}>
                          {h}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td style={{ border: '1px solid #333', padding: 8 }}>{fmtAmt(q.amt)}</td>
                    <td style={{ border: '1px solid #333', padding: 8 }}>{isLease ? (v.area || '—') + '（㎡）' : '1（宗）'}</td>
                    {isLease && <td style={{ border: '1px solid #333', padding: 8 }}>{v.leaseMonths || 0}</td>}
                    <td style={{ border: '1px solid #333', padding: 8 }}>
                      <span style={PRICE}>{fmtAmt(q.amt)}</span>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          ))
        ) : (
          <div style={{ textAlign: 'center', padding: 40, color: 'rgba(0,0,0,.45)' }}>无{PT}报价</div>
        )}
      </div>

      {/* 成交结果说明（有成交时输出；不勾选「是否打印报价详情」时不参与打印，同老系统） */}
      {isWin && (
        <div
          className={showQuoteDetail ? undefined : 'print-skip'}
          style={{ borderTop: '1px dashed #d9d9d9', paddingTop: 24 }}
        >
          <div style={SectionTitle}>成交结果说明</div>
          <div style={{ fontSize: 13, marginBottom: 10 }}>
            推荐{PT}排名，排序优先级为：{scoring ? `${PT}综合得分更高` : `${PT}报价金额更高`}
            {isLease ? '；当出现相同最高报价时，原承租人优先' : ''}。
          </div>
          <PrintTable
            caption=""
            head={[
              '推荐排名',
              `报价${PT}`,
              ...(scoring ? ['综合得分'] : [`${PT}报价（` + (isLease ? '元 / 月' : '元') + '）']),
              '是否成交',
              '成交 / 未成交理由',
            ]}
            rows={quotes.map((q, i) => {
              const score = scoreOf(q.id);
              return [
                <b style={i === 0 ? { color: '#B4342F' } : undefined}>{i + 1}</b>,
                q.buyer,
                ...(scoring
                  ? [<span style={{ color: '#389E0D' }}>{score != null ? score.toFixed(2) : '—'}</span>]
                  : [<span style={PRICE}>{fmtAmt(q.amt)}</span>]),
                <span style={{ color: i === winIdx ? '#389E0D' : '#B4342F' }}>{i === winIdx ? '成交' : '未成交'}</span>,
                reasonOf(q, i) || '—',
              ];
            })}
          />
        </div>
      )}
    </PrintShell>
  );
}
