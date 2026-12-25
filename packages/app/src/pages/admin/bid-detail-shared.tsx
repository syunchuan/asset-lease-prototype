/* =========================================================
   报名 / 报价明细共用件（2026-11-11 用户裁决：原报价详情 / 报名详情独立页
   取消，明细整合进标的详情页的「报名列表」「报价列表」，共用本文件数据派生）
   数据口径（与既有流程页同源，不另立名单）：
   - 报价明细 = openQuotes(pIdx, tIdx)，与开标结果确认页一致
   - 报名明细 = makeSignups(tIdx)，与报名管理 / 资格审核页一致
   紧急联系电话、资格文件、响应文件、保证金凭证、审核记录为演示派生值，
   不写入 domain 总线（后端返回真实数据后替换本文件）。
   ========================================================= */

import React, { useState } from 'react';
import { Timeline } from 'antd';
import { openQuotes } from '../../domain';
import type { TargetView } from '../../domain';
import { AttachmentPreview, downloadDemoFile } from '../attachment';
import { makeSignups, missingOf, SIGNUP_REQUIRE_ITEMS, STATUS_META } from './Registration';
import type { SignupFile, SignupRow } from './Registration';

export function money(n: number): string {
  return '¥ ' + Number(n).toLocaleString('zh-CN', { minimumFractionDigits: 2 });
}

/* ---------- 附件条（预览弹框 + 真实下载占位文件） ---------- */

export function FileBar({ files, empty }: { files: string[]; empty: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  if (!files.length) return <span style={{ color: 'rgba(0,0,0,.45)' }}>{empty}</span>;
  return (
    <>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {files.map((f) => (
          <span
            key={f}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 8px',
              border: '1px solid #e8e8e8', borderRadius: 4, background: '#fafafa', fontSize: 12,
            }}
          >
            <span style={{ color: '#1890ff' }}>📄</span>
            <a onClick={() => setPreview(f)}>{f}</a>
            <a onClick={() => downloadDemoFile(f)} style={{ color: 'rgba(0,0,0,.45)' }}>下载</a>
          </span>
        ))}
      </div>
      <AttachmentPreview name={preview} onClose={() => setPreview(null)} />
    </>
  );
}

/* ---------- 材料条：资质附件按「材料名称 · 文件名」展示（含义以材料项为准，C-93/C-94） ---------- */

export function MaterialBar({
  kind,
  files,
  empty,
}: {
  kind: '机构' | '个人';
  files: SignupFile[];
  empty: string;
}) {
  const [preview, setPreview] = useState<string | null>(null);
  const miss = missingOf(kind, files);
  if (!files.length && !miss.length) return <span style={{ color: 'rgba(0,0,0,.45)' }}>{empty}</span>;
  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-start' }}>
        {files.map((f) => (
          <span
            key={f.req}
            style={{
              display: 'inline-flex', alignItems: 'center', gap: 6, padding: '3px 8px',
              border: '1px solid #e8e8e8', borderRadius: 4, background: '#fafafa', fontSize: 12,
            }}
          >
            <span style={{ color: '#1890ff' }}>📄</span>
            <span style={{ color: 'rgba(0,0,0,.55)' }}>{f.req}</span>
            <span style={{ color: 'rgba(0,0,0,.25)' }}>·</span>
            <a onClick={() => setPreview(f.name)}>{f.name}</a>
            <a onClick={() => downloadDemoFile(f.name)} style={{ color: 'rgba(0,0,0,.45)' }}>下载</a>
          </span>
        ))}
        {miss.map((m) => (
          <span key={m} style={{ fontSize: 12, color: '#ff4d4f' }}>
            {m}（必传，缺失）
          </span>
        ))}
      </div>
      <AttachmentPreview name={preview} onClose={() => setPreview(null)} />
    </>
  );
}

/* ---------- 报价明细数据（按竞租方/竞买方聚合；auction 多次出价取最高价） ---------- */

const LINK_TELS = ['023-6388 1201', '023-6772 3088', '023-6890 4156', '023-6361 7720'];

export interface QuoteBuyerDetail {
  buyer: string;
  kind: '机构' | '个人';
  contact: string;
  phone: string;
  linkTels: string;
  maxAmt: number;
  at: string;
  pass: boolean | null;
  bids: { no: string; amt: number; time: string }[];
  requalFiles: SignupFile[];
  responseFiles: string[];
}

/** 资格文件的演示文件名（竞租方/竞买方自命名，含义以材料项为准） */
const REQ_DEMO_FILE: Record<string, string> = {
  '营业执照（副本）': '微信图片_20261005101233.jpg',
  法定代表人身份证明: '扫描件(1).pdf',
  近三年审计报告: '审计报告2023-2025.pdf',
  身份证明: '身份证.jpg',
};

export function quoteBuyers(pIdx: number, v: TargetView): QuoteBuyerDetail[] {
  const rows = openQuotes(pIdx, v.idx);
  const map = new Map<string, QuoteBuyerDetail>();
  rows.forEach((q, i) => {
    const bid = { no: q.id, amt: q.amt, time: q.time };
    const hit = map.get(q.buyer);
    if (!hit) {
      map.set(q.buyer, {
        buyer: q.buyer,
        kind: q.kind,
        contact: q.contact,
        phone: q.phone,
        linkTels: LINK_TELS[i % LINK_TELS.length],
        maxAmt: q.amt,
        at: q.time,
        pass: q.pass,
        bids: [bid],
        requalFiles: SIGNUP_REQUIRE_ITEMS[q.kind].map((it) => ({
          req: it.label,
          required: it.required,
          name: REQ_DEMO_FILE[it.label] || it.label + '.pdf',
          size: it.required ? '642 KB' : '5.6 MB',
        })),
        responseFiles: v.responseRequired ? ['响应文件.pdf'] : [],
      });
      return;
    }
    hit.bids.push(bid);
    if (q.amt > hit.maxAmt) {
      hit.maxAmt = q.amt;
      hit.at = q.time;
      hit.pass = q.pass;
    }
  });
  return Array.from(map.values()).sort((a, b) => b.maxAmt - a.maxAmt);
}

/* ---------- 报名明细数据（在资格审核名单上补齐报名明细字段） ---------- */

export interface SignupDetail extends SignupRow {
  contact: string;
  phone: string;
  linkTels: string;
  auditAt: string;
  depositFiles: string[];
}

function parseContact(sub: string, name: string): { contact: string; phone: string } {
  const phone = /\d{3}\*{4}\d{4}/.exec(sub);
  const person = /联系人：([^　|]+)/.exec(sub);
  return { contact: person ? person[1].trim() : name, phone: phone ? phone[0] : '—' };
}

/** 报名时间 + 小时（演示审核时点 / 审核截止） */
export function addHours(time: string, hours: number): string {
  const t = new Date(time.replace(' ', 'T')).getTime();
  if (isNaN(t)) return time;
  const d = new Date(t + hours * 3600000);
  const p = (n: number) => String(n).padStart(2, '0');
  return (
    d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
  );
}

export function signupDetailOf(s: SignupRow, i: number, tIdx: number): SignupDetail {
  const { contact, phone } = parseContact(s.sub, s.name);
  return {
    ...s,
    contact,
    phone,
    linkTels: LINK_TELS[(tIdx + i) % LINK_TELS.length],
    /* 审核时点：已审核（通过 / 退回）才有值 */
    auditAt: s.status === 'passed' || s.status === 'rejected' ? addHours(s.time, 2 + (i % 5)) : '—',
    depositFiles: [(tIdx + i) % 2 === 0 ? '保证金转账凭证.pdf' : '电子保函.pdf'],
  };
}

export function signupDetails(v: TargetView): SignupDetail[] {
  return makeSignups(v.idx, v.responseRequired, v.signupCount).map((s, i) => signupDetailOf(s, i, v.idx));
}

/* ---------- 审核记录时间线 ---------- */

export function SignupAuditTrail({ s }: { s: SignupDetail }) {
  const meta = STATUS_META[s.status];
  return (
    <Timeline style={{ marginTop: 8 }}>
      <Timeline.Item color="blue">
        <b>提交报名</b>
        <span style={{ marginLeft: 8, fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{s.time}</span>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.55)' }}>报名单位：{s.name}</div>
      </Timeline.Item>
      <Timeline.Item color={s.status === 'passed' ? 'green' : s.status === 'rejected' ? 'red' : 'gray'}>
        <b>{meta.text}</b>
        {s.auditAt !== '—' && (
          <span style={{ marginLeft: 8, fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{s.auditAt}</span>
        )}
        {s.reason && <div style={{ fontSize: 12, color: '#B4342F' }}>退回理由：{s.reason}</div>}
      </Timeline.Item>
    </Timeline>
  );
}

/** 明细字段网格（标签在上、值在下，表格化的紧凑排布；cols=1 时纵向一行一条，用于详情抽屉） */
export function FieldGrid({ items, cols = 4 }: { items: { label: string; value: React.ReactNode }[]; cols?: number }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '10px 16px', fontSize: 13 }}>
      {items.map((it) => (
        <div key={it.label}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 2 }}>{it.label}</div>
          <div>{it.value}</div>
        </div>
      ))}
    </div>
  );
}

/* ---------- 报名详情抽屉正文（2026-11-12 用户裁决：资格审核页与标的详情页共用同一抽屉） ---------- */

/** 报名详情正文：字段区一行一条 + 保证金凭证 / 资质附件 / 响应文件 / 审核记录；extra 追加标的详情页专属的出价记录等 */
export function SignupDetailBody({ s, extra }: { s: SignupDetail; extra?: React.ReactNode }) {
  return (
    <>
      {/* 2026-11-12 用户裁决：报名详情字段区纵向排列，一行一条 */}
      <FieldGrid
        cols={1}
        items={[
          { label: '竞租方/竞买方', value: s.name + '（' + s.kind + '）' },
          { label: '联系人', value: s.contact },
          { label: '联系电话', value: s.phone },
          { label: '紧急联系电话', value: s.linkTels },
          { label: '报名时间', value: s.time },
          { label: '审核状态', value: STATUS_META[s.status].text },
        ]}
      />
      {/* 2026-11-12 用户裁决：保证金凭证与资质附件纵向分块，不并排 */}
      <div style={{ marginTop: 16 }}>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>保证金缴纳凭证</div>
        <FileBar files={s.depositFiles} empty="暂无凭证" />
      </div>
      <div style={{ marginTop: 16 }}>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>资质附件（材料名称 · 文件名）</div>
        <MaterialBar kind={s.kind} files={s.files} empty="受托方无竞租方/竞买方必传资格要求" />
      </div>
      {(s.respFiles.length > 0 || s.respRequired) && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>响应文件</div>
          <FileBar
            files={s.respFiles.map((f) => f.name)}
            empty={s.respRequired ? '响应文件（必传，未上传）' : '受托方无响应文件要求'}
          />
        </div>
      )}
      <div style={{ marginTop: 16 }}>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>审核记录</div>
        <SignupAuditTrail s={s} />
      </div>
      {extra}
    </>
  );
}
