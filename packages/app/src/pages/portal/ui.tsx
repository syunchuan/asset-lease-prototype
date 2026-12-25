/* =========================================================
   门户端共用小组件：胶囊筛选（Chips）/ 富文本（Rich）/ 空态
   胶囊语义对齐 v2 .pick-filter：单选组点「全部」清空该组；多选组（category）
   逗号拼接写入 URL；已选条件条支持单个 ✕ 删除与清空。
   ========================================================= */

import React from 'react';
import styled from 'styled-components';

/* 标签胶囊（对齐 v2 .tag：高 24、radius 4、12px） */
export const Pill = styled.span`
  display: inline-flex;
  align-items: center;
  height: 24px;
  padding: 0 8px;
  border-radius: 4px;
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
`;

/* 标的状态角标配色（门户四态：wait 黄 / process 蓝 / closed 灰 / ended 描边） */
const STATE_COLORS: Record<string, { bg: string; fg: string; border?: string }> = {
  wait: { bg: '#FDF3E3', fg: '#A9660D' },
  process: { bg: '#EAF2FE', fg: '#14508F' },
  closed: { bg: '#F2F3F5', fg: '#6E7683' },
  ended: { bg: '#fff', fg: '#8B93A3', border: '1px solid #E4E8EF' },
};

/** 标的状态角标（2026-11-26 抽单源：门户首页豆腐块与标的详情标签区共用同一配色） */
export function StateTag({ s, text }: { s: string; text: string }) {
  const c = STATE_COLORS[s] || STATE_COLORS.ended;
  return <Pill style={{ background: c.bg, color: c.fg, border: c.border }}>{text}</Pill>;
}

export interface ChipOpt {
  label: string;
  value: string;
}

/** 单行胶囊组：value=当前选中值（多选组为逗号拼接） */
export function Chips({
  options,
  value,
  onChange,
  multi,
  cat,
}: {
  options: ChipOpt[];
  value: string;
  onChange: (v: string) => void;
  multi?: boolean;
  cat?: boolean;
}) {
  const cur = (value || '').split(',').filter(Boolean);
  const active = (o: ChipOpt) => (o.value ? cur.indexOf(o.value) > -1 : cur.length === 0);
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => (
        <span
          key={o.value || '__all'}
          onClick={() => {
            if (multi) {
              if (!o.value) return onChange('');
              const next = cur.indexOf(o.value) > -1 ? cur.filter((x) => x !== o.value) : cur.concat(o.value);
              onChange(next.join(','));
            } else {
              onChange(value === o.value ? '' : o.value);
            }
          }}
          style={{
            padding: '3px 14px', fontSize: 13, borderRadius: 14, cursor: 'pointer', userSelect: 'none',
            border: '1px solid ' + (active(o) ? '#1890ff' : '#d9d9d9'),
            background: active(o) ? '#1890ff' : cat && !active(o) ? '#fff' : 'transparent',
            color: active(o) ? '#fff' : 'rgba(0,0,0,.65)',
          }}
        >
          {o.label}
        </span>
      ))}
    </div>
  );
}

/** 已选条件条：tags＝[显示文本, 组名, 值][] */
export function SelectedBar({
  tags,
  onDrop,
  onClear,
}: {
  tags: [string, string, string][];
  onDrop: (group: string, value: string) => void;
  onClear: () => void;
}) {
  if (!tags.length) return null;
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
      <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>已选条件</span>
      {tags.map(([label, group, value]) => (
        <span
          key={group + ':' + value}
          style={{ background: '#f5f5f5', borderRadius: 12, padding: '2px 10px', fontSize: 12, color: 'rgba(0,0,0,.65)' }}
        >
          {label}
          <a onClick={() => onDrop(group, value)} style={{ marginLeft: 6, color: 'rgba(0,0,0,.45)' }}>
            ✕
          </a>
        </span>
      ))}
      <a onClick={onClear} style={{ fontSize: 12, color: '#1890ff' }}>
        清空全部
      </a>
    </div>
  );
}

/** 富文本渲染（公告正文 / 须知 / 栏目正文共用） */
export function Rich({ html, style }: { html: string; style?: React.CSSProperties }) {
  return <div className="rich" dangerouslySetInnerHTML={{ __html: html }} style={style} />;
}

export function Empty({ text }: { text: string }) {
  return <div style={{ padding: '56px 0', textAlign: 'center', color: 'rgba(0,0,0,.45)' }}>{text}</div>;
}

export function Crumb({ items }: { items: React.ReactNode[] }) {
  return (
    <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 14 }}>
      {items.map((it, i) => (
        <span key={i}>
          {i > 0 && <span style={{ margin: '0 8px', color: '#d9d9d9' }}>/</span>}
          {it}
        </span>
      ))}
    </div>
  );
}

/** 卡片内时间只显示「月-日 时:分」（对齐 v2 notice-card md()） */
export function md(v: string): string {
  return String(v || '').replace(/^\d{4}-/, '');
}

export function money(n: number | '' | null | undefined): string {
  if (n === '' || n == null) return '—';
  return '¥ ' + Number(n).toLocaleString('zh-CN');
}

/* ---------- 豆腐块价格（2026-11-10 口径）：数值大字橙色 + 括号单位小字，不显示羊角符号 ---------- */
const CARD_CURRENCY = '#E8730C';

export function CardPrice({ value, unit }: { value: number | string; unit: string }) {
  return (
    <span style={{ color: CARD_CURRENCY, whiteSpace: 'nowrap' }}>
      <span style={{ fontSize: 18, lineHeight: '26px', fontWeight: 700 }}>{Number(value).toLocaleString('zh-CN')}</span>
      <span style={{ fontSize: 12, fontWeight: 400 }}>（{unit}）</span>
    </span>
  );
}

/* ---------- 公告类型标签配色（2026-11-10 用户口径：不同公告类型用颜色区分） ----------
   对外三类归类（domain.noticeGroup）：租售公告=蓝 / 变更公告=橙 / 结果公告=绿；
   细分类型 key 保留兼容公告详情等仍展示原值的位置。 ---------- */
const NOTICE_TYPE_STYLES: Record<string, { background: string; color: string }> = {
  租售公告: { background: '#EAF2FE', color: '#3A7BD5' },
  招租公告: { background: '#EAF2FE', color: '#3A7BD5' },
  处置公告: { background: '#EAF2FE', color: '#3A7BD5' },
  /* 2026-12-21 C-103：项目级招租 / 处置公告（随批次发布自动生成） */
  项目租售公告: { background: '#EAF2FE', color: '#3A7BD5' },
  项目招租公告: { background: '#EAF2FE', color: '#3A7BD5' },
  项目处置公告: { background: '#EAF2FE', color: '#3A7BD5' },
  公开竞价公告: { background: '#EAF2FE', color: '#3A7BD5' },
  挂牌公告: { background: '#EAF2FE', color: '#3A7BD5' },
  变更公告: { background: '#FFF7E6', color: '#D46B08' },
  延期公告: { background: '#FFF7E6', color: '#D46B08' },
  补遗公告: { background: '#FFF7E6', color: '#D46B08' },
  取消公告: { background: '#FFF7E6', color: '#D46B08' },
  结果公告: { background: '#F6FFED', color: '#389E0D' },
  项目结果公告: { background: '#F6FFED', color: '#389E0D' },
  成交公告: { background: '#F6FFED', color: '#389E0D' },
  作废公告: { background: '#F6FFED', color: '#389E0D' },
};

export function noticeTypeStyle(type: string | null | undefined): { background: string; color: string } {
  return NOTICE_TYPE_STYLES[String(type || '')] || { background: '#F5F5F5', color: 'rgba(0,0,0,.55)' };
}
