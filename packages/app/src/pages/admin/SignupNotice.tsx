/* =========================================================
   网上报名须知（供应商侧）——移植 asset-lease-v2/admin/signup-notice.html
   2026-11-12 用户裁决：仅服务在线公开竞价的报名环节（报价类走报价须知）；
   正文与保证金区直接搬用竞拍须知内容（AuctionNoticeBody / AuctionNoticeDeposit），
   标的详情「竞买须知」Tab 同源复用。勾选同意后「同意并继续」进入网上报名-报价页。
   ========================================================= */

import React, { useMemo, useState } from 'react';
import { Alert, Button, Card, Checkbox, Tag } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap } from '../../ui';
import { openTab } from '../../nav';
import { batches } from '../../domain';
import { AuctionNoticeBody, AuctionNoticeDeposit } from './AuctionNotice';

export function SignupNoticePage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const [agree, setAgree] = useState(false);
  /** 来源标的上下文（?no= 命中 domain 总线标的） */
  const ctx = useMemo(() => {
    const no = sp.get('no');
    return no ? batches.allTargets().find((v) => v.code === no) : undefined;
  }, [sp]);

  /** 时间窗校验：在线公开竞价＝报名窗；未开始 / 已截止均不可进入报名页 */
  const win = useMemo(() => {
    if (!ctx) return null;
    const s = new Date(String(ctx.signupStartIso).replace(' ', 'T')).getTime();
    const e = new Date(String(ctx.signupEndIso).replace(' ', 'T')).getTime();
    return { s, e };
  }, [ctx]);
  const nowMs = Date.now();
  const notOpen = !!win && nowMs < win.s;
  const closed = !!win && nowMs >= win.e;
  const winStartText = ctx ? String(ctx.signupStartIso).replace('T', ' ') : '';

  return (
    <PageWrap title="报名须知">
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        <a onClick={() => openTab('/portal/target-detail')}>公告详情</a>
        <span style={{ margin: '0 8px', color: 'rgba(0,0,0,.25)' }}>/</span>
        <span>报名须知</span>
      </div>

      {notOpen && (
        <Alert
          type="warning"
          showIcon
          style={{ maxWidth: 980, marginBottom: 16 }}
          message={'报名尚未开始，报名开始时间：' + winStartText + '。请在报名时间开始后再进入网上报名。'}
        />
      )}
      {closed && (
        <Alert
          type="warning"
          showIcon
          style={{ maxWidth: 980, marginBottom: 16 }}
          message={'报名已截止，不可再提交报名。'}
        />
      )}

      <Card
        size="small"
        style={{ marginBottom: 16, maxWidth: 980 }}
        title={<span style={{ fontSize: 15, fontWeight: 500 }}>{(ctx ? ctx.name : '解放碑片区门面招租项目') + ' · 网上报名须知'}</span>}
        extra={<Tag color="orange">须知 / 协议</Tag>}
      >
        <div style={{ maxWidth: 900 }}>
          <AuctionNoticeBody />
        </div>
      </Card>

      <AuctionNoticeDeposit ctx={ctx} />

      {/* 同意栏 */}
      <div
        style={{
          maxWidth: 980, padding: '16px 24px', background: '#fff', border: '1px solid #f0f0f0',
          borderRadius: 8, display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          gap: 16, marginTop: 20,
        }}
      >
        <Checkbox checked={agree} onChange={(e) => setAgree(e.target.checked)}>
          我已阅读并同意以上须知
        </Checkbox>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button onClick={() => navigate(-1)}>取消</Button>
          <Button
            type="primary"
            disabled={!agree || notOpen || closed}
            onClick={() => navigate('/admin/signup-quote' + (sp.get('no') ? '?no=' + sp.get('no') : ''))}
          >
            同意并继续
          </Button>
        </div>
      </div>
    </PageWrap>
  );
}
