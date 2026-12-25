/* =========================================================
   共享 UI 基件（页面级容器 / 字段 / 状态标签 / 倒计时 / 待办按钮组）
   ========================================================= */

import React, { useEffect, useState } from 'react';
import { Card, Descriptions, Tabs, Tag, Typography } from 'antd';
import styled from 'styled-components';
import { pageTitle } from './access';

/* ---------- 页面容器 ---------- */

const PageWrapBox = styled.div`
  padding: 16px 24px 32px;
`;

export function PageWrap({
  title,
  extra,
  children,
  className,
}: {
  title?: React.ReactNode;
  extra?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <PageWrapBox className={className}>
      {(title || extra) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 16,
          }}
        >
          <Typography.Title level={4} style={{ margin: 0 }}>
            {title}
          </Typography.Title>
          <div>{extra}</div>
        </div>
      )}
      {children}
    </PageWrapBox>
  );
}

export function Section({
  title,
  extra,
  children,
  style,
}: {
  title?: React.ReactNode;
  extra?: React.ReactNode;
  children: React.ReactNode;
  style?: React.CSSProperties;
}) {
  return (
    <Card
      size="small"
      style={{ marginBottom: 16, ...style }}
      title={title}
      extra={extra}
    >
      {children}
    </Card>
  );
}

/* ---------- 字段 ---------- */

const FieldRow = styled.div<{ $block?: boolean }>`
  display: ${(p) => (p.$block ? 'block' : 'flex')};
  margin-bottom: 12px;
`;

export function Field({
  label,
  required,
  block,
  children,
}: {
  label: React.ReactNode;
  required?: boolean;
  block?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <FieldRow $block={block}>
      <span style={{ flex: '0 0 auto', color: 'rgba(0,0,0,.65)' }}>
        {required && <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>}
        {label}
        {children != null && <span style={{ margin: '0 8px 0 2px' }}>：</span>}
      </span>
      {children != null && <span style={{ flex: '1 1 auto', minWidth: 0 }}>{children}</span>}
    </FieldRow>
  );
}

export function FieldGrid({
  children,
  columns = 3,
}: {
  children: React.ReactNode;
  columns?: number;
}) {
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
        columnGap: 24,
        rowGap: 4,
      }}
    >
      {children}
    </div>
  );
}

export function KeyValues({
  items,
  columns = 3,
}: {
  items: { label: React.ReactNode; value?: React.ReactNode; span?: number }[];
  columns?: number;
}) {
  return (
    <Descriptions size="small" column={columns} colon>
      {items
        .filter((i) => i.value !== undefined)
        .map((i, k) => (
          <Descriptions.Item key={k} label={i.label} span={i.span}>
            {i.value}
          </Descriptions.Item>
        ))}
    </Descriptions>
  );
}

/* ---------- 状态标签（全站统一映射，禁止各页自绘配色漂移） ---------- */

const STATUS_COLOR: Record<string, string> = {
  /* 标的推导状态（门户四态） */
  wait: 'orange',
  process: 'processing',
  closed: 'default',
  ended: 'default',
  /* 业务状态（项目行 / 竞租方/竞买方侧 / 结果类） */
  即将开始: 'orange',
  正在进行: 'processing',
  报名截止: 'default',
  报价截止: 'default',
  已结束: 'default',
  报名中: 'cyan',
  报名审核中: 'orange',
  报名审核未通过: 'error',
  报名未被审核: 'orange',
  已报名: 'cyan',
  已报价: 'processing',
  等待参与竞价: 'cyan',
  已参与竞价: 'success',
  竞价中: 'processing',
  报价中: 'processing',
  成交: 'success',
  已成交: 'success',
  流拍: 'error',
  废标: 'error',
  已终止: 'default',
  竞拍结束: 'default',
  已发布结果公告: 'success',
};

export function StatusTag({ status, text }: { status: string; text?: string }) {
  return <Tag color={STATUS_COLOR[status] || 'default'}>{text || status}</Tag>;
}

export function PhaseTag({ view }: { view: { phase: string; statusText?: string } }) {
  const map: Record<string, { color: string; text: string }> = {
    signup: { color: 'cyan', text: '报名中' },
    review: { color: 'geekblue', text: '预审中' },
    bidding: { color: 'processing', text: '竞价中' },
    quoteWait: { color: 'cyan', text: '待报价' },
    quoteOpen: { color: 'processing', text: '报价中' },
    ended: { color: 'default', text: '已结束' },
  };
  const m = map[view.phase] || { color: 'default', text: view.statusText || '' };
  return <Tag color={m.color}>{m.text}</Tag>;
}

/* ---------- 金额 ---------- */

export function Money({ value, suffix }: { value: number | string | undefined; suffix?: string }) {
  if (value === '' || value == null) return <span>面议</span>;
  return (
    <span style={{ fontFamily: 'DIN Alternate, Arial, sans-serif', fontWeight: 600 }}>
      ¥ {Number(value).toLocaleString('zh-CN')}
      {suffix}
    </span>
  );
}

/* ---------- 倒计时（本地时间演示，实际必须用服务端时间校准） ---------- */

export function Countdown({
  target,
  overText = '已截止',
  suffix = '后截止',
}: {
  target: string;
  overText?: string;
  suffix?: string;
}) {
  const [, force] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => force((n) => n + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const ms = new Date(target.replace(' ', 'T')).getTime() - Date.now();
  if (isNaN(ms) || ms <= 0) return <span style={{ color: '#faad14' }}>{overText}</span>;
  const d = Math.floor(ms / 86400000);
  const h = Math.floor((ms % 86400000) / 3600000);
  const m = Math.floor((ms % 3600000) / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  return (
    <span>
      <b>{d > 0 ? d + ' 天 ' : ''}{h} 时 {m} 分 {s} 秒</b>
      <span style={{ marginLeft: 4, color: 'rgba(0,0,0,.45)' }}>{suffix}</span>
    </span>
  );
}

/* ---------- 列表待办选项卡（2026-12-25 用户裁决：全部含待办的列表统一用页签式待办并增加「全部」，
   仅「全部」页签可使用状态筛选） ---------- */

export interface TodoTabItem {
  key: string;
  label: string;
  count?: number;
  disabled?: boolean;
}

export function TodoTabs({
  items,
  value,
  onChange,
}: {
  items: TodoTabItem[];
  value: string;
  onChange: (key: string) => void;
}) {
  return (
    <Tabs
      className="admin-todo-tabs"
      activeKey={value}
      onChange={onChange}
      items={items.map((t) => ({
        key: t.key,
        label: t.count == null ? t.label : `${t.label}（${t.count}）`,
        disabled: t.disabled,
      }))}
    />
  );
}

/* ---------- 标的切换标签条（同项目标的横向切换） ---------- */

export function TargetTabs({
  shorts,
  current,
  onSelect,
}: {
  shorts: string[];
  current: number;
  onSelect: (i: number) => void;
}) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {shorts.map((s, i) => (
        <Tag.CheckableTag key={i} checked={i === current} onChange={() => onSelect(i)}>
          {s || '标的 ' + (i + 1)}
        </Tag.CheckableTag>
      ))}
    </div>
  );
}

/* ---------- 操作行 ---------- */

export function Actions({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
      {children}
    </div>
  );
}

/* ---------- 占位页（V3 移植分批进行中的路由） ---------- */

export function PendingPage({ path, title }: { path: string; title?: string }) {
  return (
    <PageWrap title={title || pageTitle(path)}>
      <Card>
        <div style={{ padding: '48px 0', textAlign: 'center', color: 'rgba(0,0,0,.45)' }}>
          该页面正在按 V3 工程移植计划分批迁移（数据总线与角色菜单已就绪）。
        </div>
      </Card>
    </PageWrap>
  );
}

/* ---------- 底部悬浮操作栏（发布向导类页面）：固定于视口底部、按钮组居中（用户 2026-11-10 裁决） ---------- */
export function StickyActionBar({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        position: 'fixed',
        left: 240, /* 避开管理端固定侧栏 */
        right: 0,
        bottom: 0,
        zIndex: 20,
        background: '#fff',
        borderTop: '1px solid #f0f0f0',
        boxShadow: '0 -2px 8px rgba(0,0,0,.06)',
        padding: '12px 24px',
        display: 'flex',
        justifyContent: 'center',
        gap: 12,
      }}
    >
      {children}
    </div>
  );
}
