/* =========================================================
   组织形式选择（发布项目第 1 步；忠实移植 asset-lease-v2/admin/organization-type-choose.html）
   二选一卡片；未选时「下一步」禁用；?org=self|agent 回填；选定后跳填写信息页
   ========================================================= */

import React, { useState } from 'react';
import { Alert, Button } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap } from '../../ui';
import { message } from 'antd';

export function OrganizationTypeChoosePage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const [picked, setPicked] = useState<'self' | 'agent' | null>((sp.get('org') as 'self' | 'agent') || null);

  const card = (key: 'self' | 'agent', title: string, dd: React.ReactNode) => (
    <div
      onClick={() => setPicked(key)}
      style={{
        border: '1px solid ' + (picked === key ? '#1890ff' : '#d9d9d9'),
        borderRadius: 8,
        padding: 24,
        background: picked === key ? '#e6f7ff' : '#fff',
        cursor: 'pointer',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        <div
          style={{
            width: 44, height: 44, borderRadius: 8, display: 'flex', alignItems: 'center',
            justifyContent: 'center', background: picked === key ? '#1890ff' : '#f5f6f8',
            color: picked === key ? '#fff' : '#1890ff', fontSize: 20,
          }}
        >
          {key === 'self' ? '⌂' : '👤+'}
        </div>
        <div style={{ fontSize: 16, fontWeight: 500 }}>{title}</div>
        <span
          style={{
            marginLeft: 'auto', width: 16, height: 16, borderRadius: '50%',
            border: '1px solid #C9D2E0',
            boxShadow: picked === key ? 'inset 0 0 0 3px #fff' : undefined,
            background: picked === key ? '#1890ff' : '#fff',
          }}
        />
      </div>
      <div style={{ marginTop: 14, fontSize: 13, color: 'rgba(0,0,0,.55)', lineHeight: '22px' }}>{dd}</div>
    </div>
  );

  return (
    <PageWrap title="组织形式选择">
      <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: -8, marginBottom: 16 }}>
        第 1 步：选择组织形式 —— 决定本次租售的「受托方」由谁承担
      </div>

      {/* 3 步向导（REQ-V4-01：组织形式选择 → 填写标的信息 → 发布租售公告） */}
      <div style={{ display: 'flex', gap: 32, background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 24px', marginBottom: 20 }}>
        {[
          ['选择组织形式', true],
          ['填写标的信息', false],
          ['发布招租 / 处置公告', false],
        ].map(([label, cur], i) => (
          <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: cur ? '#1890ff' : 'rgba(0,0,0,.45)', fontWeight: cur ? 500 : 400 }}>
            <span
              style={{
                display: 'inline-flex', width: 22, height: 22, borderRadius: '50%', fontSize: 12,
                alignItems: 'center', justifyContent: 'center',
                background: cur ? '#1890ff' : '#f0f0f0', color: cur ? '#fff' : 'rgba(0,0,0,.45)',
              }}
            >
              {i + 1}
            </span>
            {label}
          </span>
        ))}
      </div>

      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 12, padding: '12px 16px', borderBottom: '1px solid #f0f0f0' }}>
          <b>组织形式</b>
        </div>
        <div style={{ padding: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 20 }}>
            {card(
              'self',
              '挂牌方自行组织',
              <>由本单位（出租方 / 处置方）<b>自行组织</b>交易流程：填写标的信息、审核报名、组织竞价与开标均由本单位完成。<br /><b>受托方与出租方 / 处置方为同一单位</b>。</>,
            )}
            {card(
              'agent',
              '委托代理机构',
              <>委托<b>代理机构</b>组织交易流程：进入填写标的信息后须选择代理机构，后续环节由该机构执行。<br /><b>受托方＝代理机构</b>。</>,
            )}
          </div>
          <Alert style={{ marginTop: 20 }} type="info" showIcon message={<>组织形式在<b>进入填写标的信息前</b>确定；如确需更换，请在填写标的信息页点击组织形式右侧的「切换」回到本页。</>} />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 24 }}>
        <Button size="large" onClick={() => navigate('/admin/project-list')}>取消</Button>
        <Button type="primary" size="large" disabled={!picked} onClick={() => picked && navigate('/admin/fill-information?org=' + picked)}>
          下一步
        </Button>
      </div>
    </PageWrap>
  );
}
