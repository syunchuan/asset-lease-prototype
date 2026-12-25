/* =========================================================
   成交通知书共享组件（C-91 对齐电子竞采老前端 award 模块）
   Implements: [REQ-150~156][C-90][C-91]
   步骤条沿用老系统 AwardStepsEnum 文案：
   编辑通知书 → 发放通知书 → 竞租方/竞买方接收通知书
   状态呈现＝Badge（圆点＋文字）；状态色 token 标注见 guidelines。
   ========================================================= */

import React from 'react';
import { Badge, Steps } from 'antd';
import { AWARD_STATE_TEXT } from '../../../domain';
import type { AwardNotice, AwardRow, AwardState } from '../../../domain';

/** 状态色（Badge 圆点）：待确认——语义 token 待 `00` §4 收录后替换 */
export const AWARD_STATE_COLOR: Record<AwardState, string> = {
  save: 'gray',
  waitIssue: 'orange',
  issued: 'blue',
  received: 'green',
  void: 'red',
};

export function StateBadge({ state }: { state: AwardState }) {
  return <Badge color={AWARD_STATE_COLOR[state]} text={AWARD_STATE_TEXT[state]} />;
}

export function money(n?: number): string {
  return n == null ? '—' : Number(n).toLocaleString('zh-CN');
}

/** 成交价（C-88 口径）：租赁＝成交月租金（报价记录金额）；处置＝总价 */
export function dealText(r: AwardRow): string {
  return r.v.flowMode === 'lease'
    ? '¥ ' + money(r.amt ?? r.v.monthRent) + ' 元/月（租期 ' + r.v.leaseMonths + ' 个月）'
    : '¥ ' + money(r.amt) + ' 元（总价）';
}

export function nowStamp(): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const d = new Date();
  return (
    d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
  );
}

/** 状态 → 步骤条定位：暂存＝编辑通知书；待发放＝发放通知书；已发放 / 已领取＝竞租方/竞买方接收通知书 */
export function awardStepOf(state: AwardState): 0 | 1 | 2 {
  if (state === 'save') return 0;
  if (state === 'waitIssue') return 1;
  return 2;
}

/** 步骤条（老系统 AwardStepsEnum 文案） */
export function AwardSteps({ current }: { current: 0 | 1 | 2 }) {
  return (
    <Steps
      size="small"
      current={current}
      items={[{ title: '编辑通知书' }, { title: '发放通知书' }, { title: '竞租方/竞买方接收通知书' }]}
      style={{ marginBottom: 24 }}
    />
  );
}

/* ---------- 固定模板文书预览（REQ-102：模板固定不可配置；正文删除合同句） ---------- */
/** 文书卡片样式；bare＝嵌入 PDF 预览器白纸内（去掉自身边框与背景） */
function docWrapStyle(bare?: boolean): React.CSSProperties {
  return bare
    ? { fontSize: 13, lineHeight: '26px', color: 'rgba(0,0,0,.85)' }
    : { background: '#fff', border: '1px solid #e8e8e8', borderRadius: 4, padding: '32px 40px', fontSize: 14, lineHeight: '28px', color: 'rgba(0,0,0,.85)' };
}

export function AwardNoticeDoc({ row, sealed, bare }: { row: AwardRow; sealed: boolean; bare?: boolean }) {
  const v = row.v;
  const n: AwardNotice = row.notice;
  /* 自行上传模式：正文区展示电子档占位（实现期渲染上传的 PDF，待确认-1） */
  if (n.generationMode === 'upload') {
    return (
      <div style={docWrapStyle(bare)}>
        <div style={{ fontSize: 18, fontWeight: 700, marginBottom: 16 }}>{n.title}</div>
        <div style={{ padding: '40px 0', color: 'rgba(0,0,0,.45)', textAlign: 'center' }}>
          自行上传的成交通知书电子档：{n.uploadName || '（未上传）'}（PDF）
        </div>
      </div>
    );
  }
  /* 无评审环节标的措辞不同（模板口径） */
  const verb = v.evalOn ? '经过评审并最终确定为成交方' : '符合要求并最终确定为成交方';
  const amtText =
    (v.flowMode === 'lease' ? '月租金 ' : '总价 ') +
    money(row.amt ?? v.monthRent) + ' 元' +
    (v.flowMode === 'lease' ? '（租期 ' + v.leaseMonths + ' 个月）' : '');
  return (
    <div style={{ background: '#fff', border: '1px solid #e8e8e8', borderRadius: 4, padding: '32px 40px', fontSize: 14, lineHeight: '28px', color: 'rgba(0,0,0,.85)' }}>
      <div style={{ textAlign: 'center', fontSize: 24, fontWeight: 700, letterSpacing: 6, marginBottom: 28 }}>{n.title}</div>
      <p><b>{row.winner || '—'}</b>：</p>
      <p style={{ textIndent: 32 }}>
        你方在（{v.groupNo}）{v.name}
        {v.flowText}项目中，{verb}。请按照《租售文件》和《响应文件》的约定履行成交人义务，并按成交通知书规定的时间开始履行。
      </p>
      <p>成交金额：{amtText}</p>
      <p>履行起始时间：成交通知书发出之日起 {n.execDays} 日内</p>
      <p style={{ marginTop: 24 }}>特此通知</p>
      <div style={{ position: 'relative', textAlign: 'right', paddingRight: 8, marginTop: 16 }}>
        {/* 落款：包含部门落款时落款＝部门名，否则＝受托方（REQ-151，C-91） */}
        <div>{n.hasDeptSign && n.deptName ? n.deptName : v.execOrg}</div>
        <div style={{ marginTop: 8 }}>{n.signDate}</div>
        {sealed && (
          <div
            style={{
              position: 'absolute',
              right: 36,
              top: -34,
              width: 92,
              height: 92,
              borderRadius: '50%',
              border: '2px solid #e04a48',
              color: '#e04a48',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16,
              fontWeight: 700,
              letterSpacing: 4,
              transform: 'rotate(-12deg)',
              opacity: 0.85,
              background: 'rgba(224,74,72,.04)',
            }}
          >
            签章
          </div>
        )}
      </div>
      {n.signMode && (
        <div style={{ marginTop: 16, fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
          签订方式：{n.signMode === 'online' ? '在线签订（电子签章）' : '线下签订后上传'}
        </div>
      )}
    </div>
  );
}

