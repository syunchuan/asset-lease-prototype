/* =========================================================
   打印页共用壳——移植 v2 print-* 系列的 .print-toolbar / .print-area 版式
   工具栏不参与打印（window.print() 时仅打印单据卡片）。
   ========================================================= */

import React from 'react';
import { Button } from 'antd';
import { useNavigate } from 'react-router-dom';

export function PrintShell({
  backTo,
  extra,
  children,
}: {
  /** 「返回」按钮的目标路由（项目详情 / 评审室） */
  backTo: string;
  /** 工具栏前置节点（如「是否打印报价详情」勾选，对照老系统会签单工具栏） */
  extra?: React.ReactNode;
  children: React.ReactNode;
}) {
  const navigate = useNavigate();
  return (
    <div style={{ padding: 16, background: '#F5F7FA', minHeight: '100%' }}>
      {/* 打印规则：工具栏与 .print-skip 节点不参与打印（hidden-print 语义，对照老系统 printStyles） */}
      <style>{`@media print { .print-toolbar { display: none !important; } .print-skip { display: none !important; } }`}</style>
      {/* 工具栏（打印时隐藏） */}
      <div className="print-toolbar" style={{ display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'flex-end', marginBottom: 12 }}>
        {extra}
        <Button onClick={() => navigate(backTo)}>返回</Button>
        <Button type="primary" onClick={() => window.print()}>
          打印
        </Button>
      </div>
      {/* 单据卡片 */}
      <div style={{ maxWidth: 960, margin: '0 auto', background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 40 }}>
        {children}
      </div>
    </div>
  );
}

export const PrintH1: React.CSSProperties = {
  textAlign: 'center', fontSize: 22, fontWeight: 700, margin: '0 0 16px', color: 'rgba(0,0,0,.85)',
};

export const PrintMeta: React.CSSProperties = {
  display: 'flex', flexWrap: 'wrap', gap: '4px 24px', fontSize: 13,
  color: 'rgba(0,0,0,.65)', borderBottom: '1px solid #f0f0f0', paddingBottom: 16, marginBottom: 20,
};

export const Caption: React.CSSProperties = {
  textAlign: 'left', fontSize: 14, fontWeight: 600, padding: '8px 0', color: 'rgba(0,0,0,.85)',
};

export const SignRow: React.CSSProperties = {
  display: 'flex', flexWrap: 'wrap', gap: '8px 32px', marginTop: 28, fontSize: 13, color: 'rgba(0,0,0,.65)',
};

/** 打印表格（细线版式）；标题用表格上方的独立行（<caption> 受全局样式影响位置不稳） */
export function PrintTable({ caption, head, rows }: { caption: string; head: React.ReactNode[]; rows: React.ReactNode[][] }) {
  return (
    <div style={{ marginBottom: 24 }}>
      {caption ? <div style={Caption}>{caption}</div> : null}
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
      <thead>
        <tr>
          {head.map((h, i) => (
            <th
              key={i}
              style={{ border: '1px solid #d9d9d9', background: '#fafafa', padding: '8px 10px', fontWeight: 500, textAlign: 'left' }}
            >
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={i}>
            {r.map((c, j) => (
              <td key={j} style={{ border: '1px solid #d9d9d9', padding: '8px 10px', color: 'rgba(0,0,0,.65)' }}>
                {c}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
      </table>
    </div>
  );
}
