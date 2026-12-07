/* =========================================================
   发放通知书（签章发放页，独立页，步骤条 step 1）
   Implements: [REQ-152][REQ-153][C-91] 对齐老前端 awardSign 布局：
   分区标题「签订方式选择」→ 签订方式 Radio.Button（在线签订（免费）〔默认〕/
   线下签订后上传（不推荐））＋ 虚线框电子签章引导条；
   分区标题「签订通知书」→「当前签章状态：未签章（红）/已签章（绿）」＋
   「亲笔签电子印章」「重签」两按钮常显按状态禁用（老系统同）；
   线下＝「当前上传状态」＋「下载通知书原件」＋上传已签订的通知书；
   文书 PDF 预览器（深色工具栏＋缩略图栏＋白纸）；
   底部按钮左对齐：← 上一步 / ✓ 发布通知书 / ▢ 取消。
   ========================================================= */

import React, { useState } from 'react';
import { Alert, Button, Modal, Radio, Tag, Upload, message } from 'antd';
import { PageWrap } from '../../ui';
import { awards, useStoreVersion } from '../../domain';
import type { AwardRow } from '../../domain';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AwardNoticeDoc, AwardSteps, nowStamp } from './award/award-shared';
import { downloadDemoFile } from '../attachment';

/** 分区标题（对齐老前端 pageUI.Title：加粗＋下边线） */
function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        color: 'rgba(0,0,0,.85)',
        fontSize: 16,
        fontWeight: 600,
        paddingBottom: 12,
        borderBottom: '1px solid rgba(0,0,0,.09)',
        marginBottom: 16,
      }}
    >
      {children}
    </div>
  );
}

/** 文书 PDF 预览器（对齐老前端 PDF.js 深色查看器外观；演示态用模板文书渲染白纸页） */
function PdfViewer({ row, sealed }: { row: AwardRow; sealed: boolean }) {
  const iconStyle: React.CSSProperties = { color: '#c8c8c8', fontSize: 13, cursor: 'default' };
  return (
    <div style={{ border: '1px solid #d9d9d9', background: '#525659' }}>
      {/* 深色工具栏：文件列表 / 页码 / 缩放 / 旋转等 / 下载打印 */}
      <div
        style={{
          height: 40,
          background: '#383838',
          color: '#c8c8c8',
          fontSize: 12,
          display: 'flex',
          alignItems: 'center',
          padding: '0 12px',
          gap: 16,
        }}
      >
        <span style={iconStyle}>☰</span>
        <span style={iconStyle}>files</span>
        <span style={{ flex: 1, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10 }}>
          <span>1 / 1</span>
          <span style={{ opacity: 0.5 }}>|</span>
          <span>−</span>
          <span>85%</span>
          <span>+</span>
          <span style={{ opacity: 0.5 }}>|</span>
          <span style={iconStyle}>⟳</span>
          <span style={iconStyle}>▤</span>
          <span style={iconStyle}>↶</span>
          <span style={iconStyle}>↷</span>
          <span style={{ opacity: 0.5 }}>|</span>
          <span style={iconStyle}>⤓</span>
          <span style={iconStyle}>⎙</span>
          <span style={iconStyle}>⋮</span>
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'stretch' }}>
        {/* 左侧缩略图栏 */}
        <div style={{ width: 132, background: '#323232', padding: 10, flexShrink: 0 }}>
          <div
            style={{
              background: '#fff',
              height: 150,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 10,
              color: '#bbb',
              gap: 6,
              padding: '0 12px',
              textAlign: 'center',
            }}
          >
            <span style={{ fontWeight: 600, color: '#555' }}>{row.notice.title}</span>
            <span>{row.notice.no}</span>
          </div>
          <div style={{ textAlign: 'center', color: '#c8c8c8', fontSize: 11, marginTop: 8 }}>1</div>
        </div>
        {/* 右侧文书页 */}
        <div style={{ flex: 1, padding: 20, display: 'flex', justifyContent: 'center', alignItems: 'flex-start' }}>
          <div style={{ background: '#fff', width: '100%', maxWidth: 620, minHeight: 660, padding: '40px 44px' }}>
            <AwardNoticeDoc row={row} sealed={sealed} bare />
          </div>
        </div>
      </div>
    </div>
  );
}

export function AwardSignPage() {
  useStoreVersion();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const pIdx = Number(sp.get('p'));
  const tIdx = Number(sp.get('t'));

  const row = awards.getRow(pIdx, tIdx);
  if (!row) {
    return (
      <PageWrap title="发放通知书">
        <Alert type="warning" showIcon message="通知书不存在或未生成" style={{ marginBottom: 16 }} />
        <Button onClick={() => nav('/admin/award-manage')}>返回列表</Button>
      </PageWrap>
    );
  }
  return <AwardSignForm row={row} nav={nav} />;
}

function AwardSignForm({ row, nav }: { row: AwardRow; nav: ReturnType<typeof useNavigate> }) {
  const n = row.notice;
  const allowed = n.state === 'save' || n.state === 'waitIssue';

  const [mode, setMode] = useState<'online' | 'offline'>(n.signMode || 'online');
  const [uploadName, setUploadName] = useState<string | undefined>(undefined);
  const [guide, setGuide] = useState(false);
  const sealed = !!n.sealedAt;

  /* 变更签订方式：已签章时须确认"变更签订方式需要重新签订"（C-91） */
  const switchMode = (next: 'online' | 'offline') => {
    if (next === mode) return;
    if (sealed) {
      Modal.confirm({
        title: '签订方式变更确认',
        content: '变更签订方式需要重新签订通知书，请确认是否继续？',
        okText: '确定',
        cancelText: '取消',
        onOk: () => {
          setMode(next);
          awards.patch(row.gIdx, row.tIdx, { signMode: next, state: 'save', sealedAt: undefined });
        },
      });
    } else {
      setMode(next);
      awards.patch(row.gIdx, row.tIdx, { signMode: next });
    }
  };

  /* 在线签订：发起电子签章（演示＝立即生成签章后文件）→ 待发放 */
  const doSign = () => {
    awards.patch(row.gIdx, row.tIdx, { signMode: 'online', state: 'waitIssue', sealedAt: nowStamp() });
    message.success('电子签章完成，已生成签章后文件');
  };

  /* 重签：回退暂存并删除签章后文件（REQ-150/152） */
  const resign = () => {
    Modal.confirm({
      title: '确定重签吗？',
      content: '重签后签章后文件将被删除，须重新完成签订后才能发布通知书。',
      okText: '确定',
      cancelText: '取消',
      onOk: () => {
        awards.patch(row.gIdx, row.tIdx, { state: 'save', sealedAt: undefined });
        nav('/admin/award-edit?p=' + row.gIdx + '&t=' + row.tIdx);
      },
    });
  };

  /* 线下签订后上传：上传成功即生成签章后文件 → 待发放 */
  const doUpload = (name: string) => {
    setUploadName(name);
    awards.patch(row.gIdx, row.tIdx, { signMode: 'offline', state: 'waitIssue', sealedAt: nowStamp() });
    message.success('上传成功，已生成签章后文件');
  };

  /* 发布通知书 ＝ 发放（REQ-153）：须已签章 */
  const publish = () => {
    if (!sealed) {
      message.error('请先完成签订（在线签订或线下签订后上传），再发布通知书');
      return;
    }
    awards.patch(row.gIdx, row.tIdx, { state: 'issued', issuedAt: nowStamp() });
    message.success('发布成功：通知书已发放，系统已短信通知成交竞买方「' + (row.winner || '—') + '」登录领取');
    nav('/admin/award-manage');
  };

  const back = () => {
    if (sealed) resign();
    else nav('/admin/award-edit?p=' + row.gIdx + '&t=' + row.tIdx);
  };

  const stateText = mode === 'online' ? (sealed ? '已签章' : '未签章') : (sealed ? '已上传' : '未上传');

  return (
    <PageWrap title="发放通知书" extra={<Tag>{row.v.name} / {row.v.name}</Tag>}>
      <AwardSteps current={1} />
      {!allowed && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="当前状态不可签章 / 发布（暂存或待发放态可操作）"
        />
      )}

      {/* 分区 1：签订方式选择 */}
      <SectionTitle>签订方式选择</SectionTitle>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16 }}>
        <span style={{ width: 90, textAlign: 'right', marginRight: 12, color: 'rgba(0,0,0,.65)' }}>
          <i style={{ color: '#ff4d4f' }}>*</i> 签订方式：
        </span>
        <Radio.Group
          optionType="button"
          buttonStyle="solid"
          value={mode}
          disabled={!allowed}
          onChange={(e) => switchMode(e.target.value)}
          options={[
            { label: '在线签订（免费）', value: 'online' },
            { label: '线下签订后上传（不推荐）', value: 'offline' },
          ]}
        />
      </div>
      {/* 电子签章引导条（老前端 ContractCAEntrance：虚线框＋详情链接） */}
      <div
        style={{
          border: '1px dashed #d9d9d9',
          padding: '8px 12px',
          color: 'rgba(0,0,0,.65)',
          marginBottom: 24,
          background: '#fafafa',
        }}
      >
        平台已全面上线电子签章服务，欢迎采购广大采购人及代理机构免费使用。
        <a
          style={{ color: '#1890ff', marginLeft: 4 }}
          onClick={(e) => {
            e.preventDefault();
            setGuide(true);
          }}
        >
          点击查看详情
        </a>
      </div>

      {/* 分区 2：签订通知书 */}
      <SectionTitle>签订通知书</SectionTitle>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16 }}>
        <div style={{ width: '42%', fontSize: 18, fontWeight: 600, color: 'rgba(0,0,0,.85)' }}>
          当前{mode === 'online' ? '签章' : '上传'}状态：
          <span style={{ color: sealed ? '#00A854' : '#FF0000' }}>{stateText}</span>
        </div>
        <div style={{ display: 'flex', gap: 12 }}>
          {mode === 'online' ? (
            <>
              <Button type="primary" disabled={!allowed || sealed} onClick={doSign}>
                亲笔签电子印章
              </Button>
              <Button danger disabled={!allowed || !sealed} onClick={resign}>
                重签
              </Button>
            </>
          ) : (
            <>
              <Button
                disabled={!allowed}
                onClick={() =>
                  downloadDemoFile(
                    n.generationMode === 'upload'
                      ? (n.uploadName || '成交通知书电子档.pdf')
                      : n.no + '-成交通知书（原始文件）.pdf',
                  )
                }
              >
                下载通知书原件
              </Button>
              <Upload
                accept=".pdf"
                maxCount={1}
                showUploadList={false}
                disabled={!allowed}
                beforeUpload={(f) => {
                  doUpload((f as File).name);
                  return false;
                }}
              >
                <Button type="primary" disabled={!allowed}>
                  {sealed ? '重新上传已签订的通知书' : '上传已签订的通知书'}
                </Button>
              </Upload>
            </>
          )}
        </div>
      </div>
      {mode === 'offline' && !sealed && (
        <div style={{ color: 'rgba(0,0,0,.45)', fontSize: 13, marginBottom: 12 }}>
          请下载通知书原件，完成签订后上传已签订的通知书附件（PDF，≤ 50M，1 个）。
        </div>
      )}
      {mode === 'offline' && sealed && uploadName && (
        <div style={{ color: 'rgba(0,0,0,.65)', fontSize: 13, marginBottom: 12 }}>已上传：{uploadName}</div>
      )}

      <PdfViewer row={row} sealed={sealed} />

      {/* 底部按钮（右对齐，间隔 10px；2026-11-11 用户裁定覆盖老前端左对齐形态） */}
      <div style={{ marginTop: 40, display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
        <Button disabled={!allowed} onClick={back}>
          上一步
        </Button>
        <Button type="primary" disabled={!allowed} onClick={publish}>
          发布通知书
        </Button>
        <Button onClick={() => nav('/admin/award-manage')}>
          取消
        </Button>
      </div>

      <Modal
        title="电子签章服务说明（原型演示）"
        visible={guide}
        footer={null}
        onCancel={() => setGuide(false)}
      >
        <p>平台已全面上线电子签章服务，执行方可在本页直接对成交通知书完成电子签章。</p>
        <p style={{ color: 'rgba(0,0,0,.45)' }}>
          原型演示：点「亲笔签电子印章」即生成签章后文件（实现期对接第三方电子签章服务）。
        </p>
      </Modal>
    </PageWrap>
  );
}

