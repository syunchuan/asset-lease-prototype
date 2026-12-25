/* =========================================================
   标的豆腐块共用组件（门户首页 / 全部标的列表共用同一卡片）
   样式对齐 v2 .target-card；色值为视觉占位，
   正式取值由行采大平台下发的 CSS 变量替换，禁止硬编码。
   ========================================================= */

import React from 'react';
import styled from 'styled-components';
import { rules, type TargetView } from '../../domain';
import { CardPrice, Pill, StateTag } from './ui';

const HEAD = '#1B2330';
const TEXT = '#3D4655';
const TEXT2 = '#8B93A3';

/* 标的卡片：hover 上浮阴影（对齐 v2 .target-card） */
const CardBox = styled.article`
  background: #fff;
  border: 1px solid #e4e8ef;
  border-radius: 8px;
  overflow: hidden;
  transition: 0.2s;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  &:hover {
    box-shadow: 0 8px 24px rgba(27, 35, 48, 0.12);
    transform: translateY(-2px);
    border-color: #cbd9ee;
  }
`;

export function TargetCard({ t, onOpen }: { t: TargetView; onOpen: () => void }) {
  return (
    <CardBox onClick={onOpen}>
      <div style={{ position: 'relative', height: 158, background: 'linear-gradient(135deg, #DCE7F7, #EEF3FA)', flex: 'none' }}>
        <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: '#A8B6CC', fontSize: 12 }}>
          <svg width="26" height="26" viewBox="0 0 26 26" fill="none">
            <rect x="3" y="3" width="20" height="20" rx="3" stroke="#A8B6CC" strokeWidth="1.4" />
            <path d="M3 17l6-5 5 4 4-3 5 4" stroke="#A8B6CC" strokeWidth="1.4" strokeLinejoin="round" />
          </svg>
          <span>标的图片</span>
        </div>
        <div style={{ position: 'absolute', left: 12, top: 12, display: 'flex', gap: 6 }}>
          <Pill style={{ background: '#EAF2FE', color: '#3A7BD5' }}>{t.flowText}</Pill>
          {/* 2026-11-26 用户裁决：一次报价标的的竞价模式标签不带完整成交方式文案，
              需评分的只追加「（评分）」二字 */}
          <Pill style={{ background: '#E6F6F5', color: '#1B7A72' }}>
            {t.bidText}
          </Pill>
        </div>
        <div style={{ position: 'absolute', right: 12, top: 12 }}>
          <StateTag s={t.status} text={t.statusText} />
        </div>
      </div>
      <div style={{ padding: '14px 16px 16px', display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
        <div
          style={{
            fontSize: 15,
            lineHeight: '22px',
            fontWeight: 500,
            color: HEAD,
            minHeight: 44,
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
          title={t.name}
        >
          {t.name}
        </div>
        {/* 2026-12-25 用户裁决：项目名称与编号移至标的名称下方各占一行（覆盖 C-104 上方一行口径） */}
        {t.projectName && (
          <div
            style={{ fontSize: 13, color: TEXT2, lineHeight: '18px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            title={'所属项目：' + t.projectName}
          >
            所属项目：{t.projectName}
          </div>
        )}
        {t.groupNo && (
          <div
            style={{ fontSize: 13, color: TEXT2, lineHeight: '18px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
            title={'项目编号：' + t.groupNo}
          >
            项目编号：{t.groupNo}
          </div>
        )}
        {t.flowMode === 'lease' ? (
          <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span style={{ fontSize: 12, color: TEXT2 }}>底价（月租金）</span>
              <CardPrice value={t.monthRent} unit="元/月" />
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span style={{ fontSize: 12, color: TEXT2 }}>租赁单价</span>
              <CardPrice value={t.price} unit={t.pricingMode === 'perAreaMonth' ? '元/月' : '元/平方米/月'} />
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
              <span style={{ fontSize: 12, color: TEXT2 }}>底价</span>
              <CardPrice value={t.price} unit="元" />
            </div>
          </>
        )}
        <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
          {/* 2026-12-25 用户裁决（REQ-137B）：已结束标的底部新增一行实际交易结果（成交方：XXX / 废标 / 流标） */}
          {t.resultText && (
            <div
              style={{ fontSize: 13, lineHeight: '18px', color: TEXT, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
              title={t.resultText}
            >
              {t.resultText}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: TEXT2 }}>
            <span>{t.endText}</span>
            <span>{t.views || 0} 人围观</span>
          </div>
        </div>
      </div>
    </CardBox>
  );
}
