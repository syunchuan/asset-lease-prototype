/* =========================================================
   领取通知书（独立页，步骤条 step 2＝供应商接收通知书）
   Implements: [REQ-154][C-91] 对齐老前端 awardRecive：
   进入页面即自动领取（无确认弹窗），Toast「已自动设置通知书状态为"已领取"」；
   「下载通知书」（签章后文件，无则原始文件）＋ 文书预览 ＋ 取消。
   领取为纯确认行为（不涉及费用，REQ-154）。
   ========================================================= */

import React, { useEffect, useRef } from 'react';
import { Alert, Button, Tag, message } from 'antd';
import { PageWrap, Section } from '../../ui';
import { awards, useStoreVersion } from '../../domain';
import type { AwardRow } from '../../domain';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AwardNoticeDoc, AwardSteps, nowStamp } from './award/award-shared';
import { downloadDemoFile } from '../attachment';

export function AwardReceivePage() {
  useStoreVersion();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const pIdx = Number(sp.get('p'));
  const tIdx = Number(sp.get('t'));

  const row = awards.getRow(pIdx, tIdx);
  /* 自动领取只执行一次（REQ-154，C-91） */
  const autoDone = useRef(false);
  useEffect(() => {
    if (autoDone.current || !row) return;
    autoDone.current = true;
    if (row.notice.state === 'issued') {
      awards.patch(row.gIdx, row.tIdx, { state: 'received', receivedAt: nowStamp() });
      message.success('已自动设置通知书状态为"已领取"', 3);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!row) {
    return (
      <PageWrap title="领取通知书">
        <Alert type="warning" showIcon message="通知书不存在或未生成" style={{ marginBottom: 16 }} />
        <Button onClick={() => nav('/admin/award-manage')}>返回列表</Button>
      </PageWrap>
    );
  }

  const n = row.notice;
  const sealed = !!n.signMode && !!n.sealedAt;
  const fileName = sealed ? n.no + '-成交通知书（签章后文件）.pdf' : n.no + '-成交通知书（原始文件）.pdf';

  return (
    <PageWrap title="领取通知书" extra={<Tag>{row.v.name} / {row.v.name}</Tag>}>
      <AwardSteps current={2} />
      {n.state === 'save' || n.state === 'waitIssue' ? (
        <>
          <Alert type="warning" showIcon style={{ marginBottom: 16 }} message="通知书尚未发放，暂不可领取" />
          <Button onClick={() => nav('/admin/award-manage')}>返回列表</Button>
        </>
      ) : (
        <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
          <div style={{ flex: 1, background: '#fff', padding: 24 }}>
            <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 16 }}>领取通知书</div>
            <div style={{ color: 'rgba(0,0,0,.65)', lineHeight: '26px', marginBottom: 16 }}>
              您（{row.winner || '—'}）在（{row.v.groupNo}）{row.v.name}
              {row.v.flowText}项目「{row.v.name}」标的的成交通知书已发放，进入本页时系统已自动将通知书状态设置为「已领取」；
              请下载通知书并按「履行起始时间：成交通知书发出之日起 {n.execDays} 日内」开始履行。
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <Button type="primary" onClick={() => downloadDemoFile(fileName)}>下载通知书</Button>
              <Button onClick={() => nav('/admin/award-manage')}>取消</Button>
            </div>
            <div style={{ marginTop: 12, color: 'rgba(0,0,0,.45)', fontSize: 12 }}>
              领取为确认行为，不涉及费用（服务费已在结果公告环节结算）；重复下载内容一致（REQ-104）。
            </div>
          </div>
          <div style={{ width: 480 }}>
            <Section title={sealed ? '签章后文件预览' : '原始文件预览'}>
              <AwardNoticeDoc row={row} sealed={sealed} />
            </Section>
          </div>
        </div>
      )}
    </PageWrap>
  );
}

