/* =========================================================
   查看通知书（独立页，双方通用，只读）
   Implements: [REQ-150][C-91] 对齐老前端 awardView：
   步骤条按状态定位 ＋「查看通知书」＋ 文书预览 ＋ 取消（无写操作按钮）。
   ========================================================= */

import React from 'react';
import { Alert, Button, Tag } from 'antd';
import { PageWrap, Section } from '../../ui';
import { awards, useStoreVersion } from '../../domain';
import type { AwardRow } from '../../domain';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AwardNoticeDoc, AwardSteps, awardStepOf } from './award/award-shared';

export function AwardViewPage() {
  useStoreVersion();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const pIdx = Number(sp.get('p'));
  const tIdx = Number(sp.get('t'));

  const row = awards.getRow(pIdx, tIdx);
  if (!row) {
    return (
      <PageWrap title="查看通知书">
        <Alert type="warning" showIcon message="通知书不存在或未生成" style={{ marginBottom: 16 }} />
        <Button onClick={() => nav('/admin/award-manage')}>返回列表</Button>
      </PageWrap>
    );
  }

  const n = row.notice;
  const sealed = !!n.signMode && !!n.sealedAt;
  return (
    <PageWrap title="查看通知书" extra={<Tag>{row.v.name} / {row.v.name}</Tag>}>
      <AwardSteps current={awardStepOf(n.state)} />
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, background: '#fff', padding: 24 }}>
          <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>查看通知书</div>
          <div style={{ color: 'rgba(0,0,0,.65)', lineHeight: '26px' }}>
            通知书编号：{n.no}；项目：{row.v.name}（{row.v.groupNo}）；标的：{row.v.name}；
            成交竞买方：{row.winner || '—'}；生成方式：{n.generationMode === 'upload' ? '自行上传' : '系统生成'}；
            签订方式：{n.signMode === 'online' ? '在线签订' : n.signMode === 'offline' ? '线下签订后上传' : '未签订'}。
          </div>
          <div style={{ marginTop: 16 }}>
            <Button onClick={() => nav('/admin/award-manage')}>取消</Button>
          </div>
        </div>
        <div style={{ width: 480 }}>
          <Section title={sealed ? '签章后文件预览' : '原始文件预览'}>
            <AwardNoticeDoc row={row} sealed={sealed} />
          </Section>
        </div>
      </div>
    </PageWrap>
  );
}

