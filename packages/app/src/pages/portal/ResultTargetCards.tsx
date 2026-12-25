/* =========================================================
   标的结果卡片——门户结果公告详情「标的信息」区与管理端发布页
   结构化预览共用的标的级展示组件。
   分层原则（V4：公告以标的为单位，REQ-V4-03）：公告正文＝标的级内容；
   标的级内容（基本信息 + 交易结果）全部在本组件呈现。
   卡片设计自定（用户授权）：卡片头标的编号＋红字底价合计；
   标的物信息区（租赁 / 处置两分支）＋交易结果信息区。
   ========================================================= */
import React from 'react';
import { Tag } from 'antd';
import { floorTotal, resultCardStates, reviews, rules } from '../../domain';
import type { ResultCardState, TargetView } from '../../domain';

function money(n: number): string {
  return '¥ ' + Number(n).toLocaleString('zh-CN');
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
  return (
    <p style={{ margin: '4px 0' }}>
      <span style={{ color: 'rgba(0,0,0,.45)' }}>{k}：</span>
      {children}
    </p>
  );
}

function Card({ pIdx, v, st, min, tCount, hideCnt }: { pIdx: number; v: TargetView; st: ResultCardState; min: number; tCount: number; hideCnt?: Record<number, boolean> }) {
  const isWin = st.kind === 'win';
  const isReject = st.kind === 'reject';
  const isFail = st.kind === 'fail';
  const auto = st.kind === 'auto';
  const subtotal = floorTotal(v);
  const winner = isWin ? st.quotes.find((q) => q.buyer === st.result.buyer) : null;
  const buyerKind = isWin ? st.quotes.find((q) => q.buyer === st.result.buyer)?.kind || '机构' : '';

  return (
    <div
      style={{
        border: '1px solid ' + (auto ? '#F6E3BC' : '#e5e7eb'),
        background: auto ? '#FFFDF8' : '#fff',
        borderRadius: 6,
        padding: '16px 20px',
        marginBottom: 16,
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          paddingBottom: 10,
          borderBottom: '1px dashed #f0f0f0',
        }}
      >
        <strong>
          标的 {v.idx + 1}（{v.code}）
        </strong>
        <span style={{ color: '#ff413f' }}>底价合计：{money(subtotal)} 元</span>
      </div>

      {/* 标的物信息区（租赁 / 处置两分支 + 所在地 / 保证金等标的级字段） */}
      <div style={{ marginTop: 10, fontSize: 13, lineHeight: '24px' }}>
        <Row k="标的目录">{v.category || '—'}</Row>
        <Row k="标的物名称">{v.name}</Row>
        <Row k="所在地">
          {v.city || '—'}
          {v.addr ? ' ' + v.addr : ''}
        </Row>
        {v.flowMode === 'lease' ? (
          <>
            <Row k="月租金计价方式">{v.priceModeDesc || v.priceModeText}</Row>
            <Row k="租赁单价">{v.priceText}</Row>
            <Row k="租赁面积">{v.area || 0}（㎡）</Row>
            <Row k="租赁时长">{v.leaseMonths || 0} 个月</Row>
          </>
        ) : (
          <Row k="底价（元）">{money(Number(v.price) || 0)}</Row>
        )}
        <Row k="保证金">{v.depositText || '—'}</Row>
        <Row k="小计（元）">{money(subtotal)} 元</Row>

        {/* 交易结果信息区 */}
        <div style={{ borderTop: '1px dashed #f0f0f0', marginTop: 10, paddingTop: 10 }}>
          <Row k={v.bidMode === 'auction' ? '参与竞价的竞租方/竞买方数量' : '报价竞租方/竞买方数量'}>
            {isReject
              ? '不显示' /* 手工废标：竞租方/竞买方信息不进入结果公告 */
              : auto
                ? hideCnt && hideCnt[v.idx]
                  ? '不显示'
                  : tCount + ' 家'
                : 'quotes' in st
                  ? st.quotes.length + ' 家'
                  : '—'}
          </Row>
          {v.evalOn && 'quotes' in st && (
            <Row k="入围拟成交方数量">{st.quotes.filter((q) => q.pass === true).length} 家</Row>
          )}
          <Row k="标的要求最少竞租方/竞买方数量">{min} 家</Row>
          <Row k="交易结果">
            {isWin ? '成交' : isReject || auto ? '废标' : isFail ? '流标' : '未确认'}
          </Row>
          {isFail && <Row k="流标说明">{rules.failReason(v.bidMode)}</Row>}
          {isReject && <Row k="废标说明">—</Row>}
          {auto && <Row k="废标说明">参与人数不足最小家数（{tCount} &lt; {min}）</Row>}
          {isWin && (
            <>
              <Row k="成交方">
                {st.result.buyer || '—'} {buyerKind === '个人' ? <Tag>个人</Tag> : buyerKind ? <Tag>机构</Tag> : null}
              </Row>
              <Row k="报价时间">{winner ? winner.time : '—'}</Row>
              <Row k="成交金额">
                <span style={{ color: '#ff413f' }}>
                  {money(st.result.amt || 0)}
                  {v.recordUnit}
                </span>
              </Row>
            </>
          )}
          {v.evalOn &&
            (() => {
              const members = reviews.get(pIdx, v.idx).members || [];
              return members.length ? <Row k="评审小组成员名单">{members.join('、')}</Row> : null;
            })()}
        </div>
      </div>
    </div>
  );
}

export function ResultTargetCards({
  pIdx,
  count,
  hideCnt,
}: {
  pIdx: number;
  count?: number;
  hideCnt?: Record<number, boolean>;
}) {
  const cards = resultCardStates(pIdx, count);
  if (!cards.length) return null;
  return (
    <div>
      {cards.map(({ v, st, min, tCount }) => (
        <Card key={v.idx} pIdx={pIdx} v={v} st={st} min={min} tCount={tCount} hideCnt={hideCnt} />
      ))}
    </div>
  );
}
