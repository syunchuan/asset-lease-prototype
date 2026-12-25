/* =========================================================
   租售执行证明报告（打印页）
   来源：老系统 xcjassets-manage/project-report-manage → EnquiryReport
   V4 单标的化（2026-11-12 用户裁决）：取消项目概念——?no= 标的编号定位单个标的，
   老系统「招标信息」中的项目级字段与各板块内嵌的「包 N / 标的明细」统一收进
   「一、标的信息」板块，投标 / 评标 / 定标板块不再重复罗列标的明细。
   区块：标的信息 / 报价信息 / 开标信息 / 评标信息 / 定标信息 / 时效信息 / 公示信息
   入口：标的列表已发布结果公告行的「打印执行证明报告」（新窗口打开）
   数据：全部取自数据总线当前标的（?no=标的编号；缺省 0019 首个标的）
   ========================================================= */

import React from 'react';
import { Button, Table } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { batch, batches, floorTotal, rules, useStoreVersion } from '../../domain';
import type { Batch, TargetView } from '../../domain';
import { findTargetRow } from './project-rows';
import { StatusTag } from '../../ui';

const money = (n: number) =>
  '¥ ' + Number(n || 0).toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** 打印样式：隐藏操作区、去除滚动容器限制（打印时由浏览器分页） */
const PRINT_CSS = `
@media print {
  .no-print { display: none !important; }
  header, aside { display: none !important; }
  /* 侧栏为固定定位，打印时内容区不再让出 240px */
  .ant-layout-content { margin-left: 0 !important; }
  body { background: #fff !important; }
}
`;

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section style={{ marginBottom: 18 }}>
      <div style={{ fontSize: 14, fontWeight: 600, borderLeft: '3px solid #333', paddingLeft: 8, marginBottom: 10 }}>{title}</div>
      {children}
    </section>
  );
}

/** 描述项（两列栅格） */
function Des({ items, cols = 2 }: { items: [string, React.ReactNode][]; cols?: number }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: '8px 24px', fontSize: 13, marginBottom: 10 }}>
      {items.map(([k, v]) => (
        <div key={k} style={{ display: 'flex', gap: 8 }}>
          <span style={{ color: 'rgba(0,0,0,.55)', flex: '0 0 120px' }}>{k}</span>
          <span>{v || '—'}</span>
        </div>
      ))}
    </div>
  );
}

export function ExecProofReportPage() {
  const [sp] = useSearchParams();
  useStoreVersion();

  /* 被点击的列表行所在的标的（?no=标的编号）；缺省回退 0019 首个标的 */
  const trow = findTargetRow(sp.get('no')) || findTargetRow('XJZC-2026-0019');
  const list = batches.list();
  const pIdx = Math.min(Math.max(trow ? trow.g.pIdx : Number(sp.get('p') || 0), 0), list.length - 1);
  const p: Batch = list[pIdx] || list[0];
  const v: TargetView = batch.view(trow ? trow.tIdx : 0, pIdx);
  const isLease = v.flowMode === 'lease';
  const PT = v.terms.party;

  const records = v.records;
  const maxAmt = records.length ? Math.max(...records.map((r) => r.amt)) : 0;
  /* signup 为「起 ～ 止」（全角～分隔，domain.range()） */
  const seg = v.signup.split('～');
  const signupStart = v.hasSignup && seg[0] ? seg[0].trim() : '—';
  const signupEnd = v.hasSignup && seg[1] ? seg[1].trim() : '—';

  return (
    <div style={{ background: '#f5f6f8', minHeight: '100vh', padding: 24 }}>
      <style>{PRINT_CSS}</style>

      {/* 打印操作区（打印时隐藏） */}
      <div className="no-print" style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginBottom: 16 }}>
        <Button onClick={() => window.print()}>打印</Button>
        <Button onClick={() => window.close()}>关闭</Button>
      </div>

      {/* 报告正文（A4 视觉宽度） */}
      <div style={{ background: '#fff', maxWidth: 900, margin: '0 auto', padding: '40px 48px', border: '1px solid #e8e8e8' }}>
        <h2 style={{ textAlign: 'center', fontSize: 22, marginBottom: 32 }}>租售执行证明报告</h2>

        {/* 一、标的信息（老系统招标信息字段 + 标的明细统一收拢，V4 单标的无包/项目概念） */}
        <Panel title="一、标的信息">
          <Des
            items={[
              ['标的名称', v.name],
              ['标的编号', v.code],
              ['项目编号', p.groupNo || '—'],
              ['标的类别', v.category || '—'],
              ['标的位置', (v.city + ' ' + v.addr).trim() || '—'],
              ['面积', v.area ? v.area + '（㎡）' : '—'],
              ['受托方', v.execOrg],
              ['受托方经办人', v.contact || '—'],
              ['出租方/处置方', v.lessor],
              ['流转方式', v.flowText],
              ['是否经过内部审核', '—'],
              ['审核领导', '—'],
              ['发布时间', v.pub || '—'],
              ['竞价模式', v.bidText],
              ['成交原则', rules.winRule(v.bidMode)],
              ['竞买保证金', v.depositText || '—'],
              /* 2026-11-25 用户裁决：竞买限价/底价使用 stockLimit（租赁＝底价（月租金），处置＝起始限价），评估价不进底价 */
              ['竞买限价（底价）', (isLease ? v.limitRentText : v.priceText) || '—'],
              [isLease ? '租赁时长' : '数量', isLease ? (v.leaseMonths || 0) + ' 个月' : '1（宗）'],
              ['底价合计', money(floorTotal(v))],
            ]}
          />
        </Panel>

        {/* 二、报价信息 */}
        <Panel title="二、报价信息">
          <Des
            items={[
              ['报名开始时间', signupStart],
              ['报名截止时间', signupEnd],
              ['报价 / 竞价开始时间', v.start || '—'],
              ['报价 / 竞价结束时间', v.end || '—'],
            ]}
          />
          <div style={{ fontSize: 13, margin: '12px 0 8px', fontWeight: 500 }}>报价信息</div>
          {records.length ? (
            <Table
              rowKey="no"
              size="small"
              bordered
              pagination={false}
              dataSource={records}
              columns={[
                { title: '竞买号', dataIndex: 'no', width: 180 },
                { title: '报价金额' + (isLease ? '（月租金）' : ''), dataIndex: 'amt', width: 160, align: 'right', render: (a: number) => money(a) },
                { title: '出价时间', dataIndex: 'time', width: 170 },
              ]}
            />
          ) : (
            <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>暂无报价记录。</div>
          )}
        </Panel>

        {/* 三、开标信息 */}
        <Panel title="三、开标信息">
          <Des items={[['开标时间', v.end || '—'], ['开标方式', '系统自动开标']]} />
        </Panel>

        {/* 四、评标信息 */}
        <Panel title="四、评标信息">
          <Des items={[['评审方式', v.evalText], ['评审结果', v.evalOn ? v.rawStatusText : '不适用（无线上评审）']]} />
        </Panel>

        {/* 五、定标信息 */}
        <Panel title="五、定标信息">
          <Des
            items={[
              ['确认结果时间', '—'],
              ['结果公示时间', '—'],
              ['经办人', v.contact || '—'],
              ['成交原则', rules.winRule(v.bidMode)],
              ['开标结果', <StatusTag status={v.rawStatus} text={v.rawStatusText} />],
              ['最高报价', records.length ? money(maxAmt) + v.recordUnit : '—'],
              ['成交方', '—'],
            ]}
          />
        </Panel>

        {/* 六、时效信息 */}
        <Panel title="六、时效信息">
          <Des
            cols={1}
            items={[
              ['公告期', (v.pub || '—') + ' ～ ' + signupEnd],
              ['开标耗时', '—'],
              ['评标耗时', '—'],
              ['定标耗时', '—'],
              ['结果公示耗时', '—'],
              ['总耗时', '—'],
            ]}
          />
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>Demo 数据未记录各环节完成时间，耗时项在接入真实数据后自动计算。</div>
        </Panel>

        {/* 七、公示信息 */}
        <Panel title="七、公示信息">
          <div style={{ fontSize: 13, lineHeight: '26px' }}>
            <div>
              [{v.noticeType}] {v.noticeName}
            </div>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
              发布时间：{v.pub || '—'}　|　链接：#/portal/notice-detail?project={encodeURIComponent(v.code)}
            </div>
          </div>
        </Panel>

        <div style={{ marginTop: 48, display: 'flex', justifyContent: 'flex-end', fontSize: 13, gap: 60 }}>
          <span>受托方（盖章）：{p.execOrg}</span>
          <span>日期：{'____-__-__'}</span>
        </div>
      </div>
    </div>
  );
}
