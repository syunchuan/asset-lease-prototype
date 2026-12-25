/* =========================================================
   发布租售公告（发布流程第 3 步＝公告预览页；V4 重构自 v3 预览与发布页）
   - REQ-V4-07：取消项目摘要；按标的分选项卡展示每个标的的公告预览；取消底部标的信息豆腐块
   - REQ-V4-09：公告按标的独立，正文（rules.noticeBody）直接含标的级信息，与门户公告详情同源
   - 「模拟单位参数『公告需要审核』」决定按钮文案（发布 / 提交审核）
   - 发布 → 导入资产管理弹窗（自行录入标的）；提交审核 → 审核意见弹窗（必填）
   - 2026-11-23 用户裁决：取消「标的推荐」板块；预览内容改为复用门户「标的详情」
     共享组件（TargetDetailContent 预览态），与门户标的详情内容一致，仅无操作按钮
   ========================================================= */

import { useState } from 'react';
import { Alert, Button, Checkbox, Input, Modal, message } from 'antd';
import { useNavigate } from 'react-router-dom';
import { PageWrap, StickyActionBar } from '../../ui';
import { batch, flowTerms, useStoreVersion } from '../../domain';
import { ProjectListingPreview, TargetDetailContent, TargetTabs } from '../portal/TargetDetail';

const STEPS: [string, 'done' | 'current' | ''][] = [
  ['填写标的信息', 'done'],
  ['发布公告', 'current'],
  ['报名 / 竞价', ''],
  ['开标与定标', ''],
  ['发布结果公告', ''],
];

export function PreviewPublishPage() {
  const navigate = useNavigate();
  useStoreVersion();
  const [needAudit, setNeedAudit] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [opinion, setOpinion] = useState('');
  /* 2026-12-24 用户裁决：选项卡置顶「项目级公告」（cur=-1），标的选项卡与编辑页一致 */
  const [curIdx, setCurIdx] = useState(-1);
  /** 项目级租售公告名称（2026-12-24 用户裁决：项目级租售公告与项目级结果公告均支持自定义公告名称；
   *  默认回填默认派生名称，可编辑；清空后仍按默认派生，发布落库与派生一致） */
  const p0 = batch.get();
  const ft = flowTerms(p0.flowMode);
  const defaultListingName = '「' + (p0.projectName || p0.targets[0]?.name || '') + '」' + ft.noticeType;
  const [listingNoticeName, setListingNoticeName] = useState(p0.listingNoticeName || defaultListingName);
  const listingTitle = listingNoticeName.trim() || defaultListingName;

  const views = batch.targets().map((_, i) => batch.view(i));
  const v = views[curIdx] || views[0];
  const select = (i: number) => {
    setCurIdx(i);
    message.info(i < 0 ? '已切换：项目级公告' : '已切换标的：' + views[i].name);
  };

  return (
    <PageWrap title={'发布' + ft.noticeType}>
      {/* 步骤条 */}
      <div style={{ display: 'flex', gap: 32, background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 24px', marginBottom: 20 }}>
        {STEPS.map(([label, st], i) => (
          <span key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, color: st === 'done' ? '#1890ff' : st === 'current' ? '#1890ff' : 'rgba(0,0,0,.45)', fontWeight: st ? 500 : 400 }}>
            <span
              style={{
                display: 'inline-flex', width: 22, height: 22, borderRadius: '50%', fontSize: 12,
                alignItems: 'center', justifyContent: 'center',
                background: st ? '#1890ff' : '#f0f0f0', color: st ? '#fff' : 'rgba(0,0,0,.45)',
              }}
            >
              {st === 'done' ? '✓' : i + 1}
            </span>
            {label}
          </span>
        ))}
      </div>

      {/* 公告预览（2026-11-23：复用门户「标的详情」内容，仅无操作按钮；无标的推荐板块） */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', margin: '24px 0 14px' }}>
        <span style={{ position: 'relative', paddingLeft: 12, fontSize: 16, fontWeight: 500 }}>
          <span style={{ position: 'absolute', left: 0, top: 4, width: 4, height: 15, background: '#1890ff', borderRadius: 2, display: 'inline-block' }} />
          <span style={{ paddingLeft: 8 }}>公告预览（1 份项目级{ft.noticeType} + {views.length} 份标的公告）</span>
        </span>
        <Checkbox checked={needAudit} onChange={(e) => { setNeedAudit(e.target.checked); message.info('已切换为「' + (e.target.checked ? '提交审核' : '直接发布') + '」模式'); }}>
          模拟单位参数「公告需要审核」
        </Checkbox>
      </div>
      <Alert style={{ marginBottom: 16 }} type="warning" showIcon message={<>请仔细阅读公告中的<b>报价时间、{ft.deposit}、成交原则</b>等信息，确认无误后发布。</>} />

      {/* 项目级租售公告名称（2026-12-24 用户裁决）：随批次自动生成的汇总租售公告标题，留空＝默认派生 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 18px', marginBottom: 16 }}>
        <span style={{ fontSize: 14, fontWeight: 500, whiteSpace: 'nowrap' }}>项目级{ft.noticeType}名称</span>
        <Input style={{ maxWidth: 480 }} value={listingNoticeName} placeholder={defaultListingName} onChange={(e) => setListingNoticeName(e.target.value)} />
      </div>

      {/* 标的选项卡（与编辑页一致，置顶「项目级公告」；REQ-V4-07） */}
      <TargetTabs views={views} cur={curIdx} onSelect={select} listingTitle={listingTitle} />

      {/* 项目级公告预览＝项目级汇总租售公告（与门户 projectListing 同源）；其余＝门户标的详情预览态 */}
      {curIdx < 0 ? (
        <ProjectListingPreview proj={batch.get()} listingTitle={listingTitle} />
      ) : (
        v && <TargetDetailContent views={views} proj={batch.get()} cur={curIdx} onSelect={select} preview atts={v.attaches} />
      )}

      {/* 底部悬浮操作栏占位（悬浮栏高约 64px，占位须大于其高；2026-11-25 用户反馈：原 56px 占位且提醒条在悬浮栏之后，页面末尾内容被遮挡） */}
      <div style={{ height: 80 }} />
      <StickyActionBar>
        <Button size="large" onClick={() => navigate('/admin/fill-information')}>上一步</Button>
        <Button type="primary" size="large" onClick={() => {
          batch.patch({ listingNoticeName: listingNoticeName.trim() && listingNoticeName.trim() !== defaultListingName ? listingNoticeName.trim() : undefined });
          if (needAudit) setAuditOpen(true); else setImportOpen(true);
        }}>
          {needAudit ? '提交审核' : '确认发布'}
        </Button>
      </StickyActionBar>

      {/* 导入资产管理弹窗 */}
      <Modal
        title="导入资产管理"
        open={importOpen}
        onCancel={() => setImportOpen(false)}
        footer={[
          <Button key="skip" onClick={() => { setImportOpen(false); message.success('已跳过导入，公告发布成功'); setTimeout(() => navigate('/admin/project-list'), 900); }}>跳过</Button>,
          <Button key="ok" type="primary" onClick={() => { setImportOpen(false); message.success('已导入资产台账，公告发布成功'); setTimeout(() => navigate('/admin/project-list'), 900); }}>确认导入并发布</Button>,
        ]}
      >
        <div style={{ marginBottom: 14, fontSize: 14 }}>
          本次发布的 {views.length} 个标的中，有 <b>1 个为自行录入标的</b>（BD2026100900312）。是否将它们导入资产台账？
        </div>
        <Alert type="info" showIcon message="导入后可在「资产管理 > 我的资产」中维护状态、到期时间等信息；取消则本次跳过，不影响公告发布。" />
      </Modal>

      {/* 审核意见弹窗 */}
      <Modal
        title="提交审核"
        open={auditOpen}
        onCancel={() => setAuditOpen(false)}
        footer={[
          <Button key="cancel" onClick={() => setAuditOpen(false)}>取消</Button>,
          <Button
            key="ok"
            type="primary"
            onClick={() => {
              if (!opinion.trim()) { message.error('审核意见为必填项，请填写后再提交'); return; }
              setAuditOpen(false);
              message.success('已提交审核，返回列表');
              setTimeout(() => navigate('/admin/project-list'), 900);
            }}
          >
            提交审核
          </Button>,
        ]}
      >
        <div style={{ marginBottom: 4, fontSize: 13 }}><span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>审核意见</div>
        <Input.TextArea rows={3} value={opinion} placeholder="请填写审核意见（必填，为空时禁止提交）" onChange={(e) => setOpinion(e.target.value)} />
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 8 }}>必填项：审核模式下，审核意见为空时禁止提交。</div>
      </Modal>
    </PageWrap>
  );
}
