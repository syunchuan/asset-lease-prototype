/* =========================================================
   标的评审页 —— 移植 asset-lease-v2/admin/review-target.html
   入口：标的列表「评审」/ 标的详情「进入评审」，携带 ?no=<标的编号>&t=<标的下标>
   （2026-11-11 用户裁决：取消评审室工作台，入口直达本页）
   - 逐报价录入一组评审结论（C-79）：通过 / 不通过 + 不通过原因必填
   - 综合评审模式另录综合得分（评审小组成员名单已迁至结果公告发布页「评审材料」区，D-25）
   - 澄清：发起澄清 / 查看响应（2026-11-12 用户裁决：查看响应改抽屉，多轮响应按时间线分区块；
     每竞租方/竞买方每标的最多 3 轮，超时未响应按原响应文件继续评审，不阻塞流程）
   - 底部：打印评审结果 / 结束评审，进入开标结果确认（结论随评审抽屉实时保存）
   - 批量下载资格文件：模拟打包全部竞租方/竞买方上传的文件（2026-11-23 新增）——
     压缩包按「竞租方/竞买方名称 / 文件类型」两级分组，资质附件以资质名称命名、响应文件保留竞租方/竞买方自命名
   - 一键通过（不启用评分模式显示）：弹框确认后一次性通过全部「待评审」报价
   - 导入评分文件（综合评审模式显示）：弹框提供评分模板下载 + 评分文件上传，
     确认导入后按竞租方/竞买方名称匹配写入综合得分（不改「是否通过」结论）
   - 批量下载竞租方/竞买方评审结果：全部竞租方/竞买方评审完成后方可下载，模拟打包，压缩包内
     按「{竞租方/竞买方名称}-评审结果」每个竞租方/竞买方一个文件
   - 打印按钮文案＝「打印标的评审结果」（2026-11-23 用户裁决）
   ========================================================= */

import React, { useState } from 'react';
import { Alert, Button, Descriptions, Drawer, Input, Modal, Radio, Table, Tag, Timeline, Upload, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap } from '../../ui';
import { openTab } from '../../nav';
import { AttachmentPreview, downloadDemoFile } from '../attachment';
import { batch, batches, openResults, reviews, useStoreVersion } from '../../domain';
import type { Batch, ClarifyRound, ReviewBid, TargetReview, TargetView } from '../../domain';
import { findRow } from './project-rows';
import { FlowSteps } from './flow-steps';

const { TextArea } = Input;

const CLARIFY_META: Record<string, { text: string; color?: string }> = {
  pending: { text: '待响应', color: 'processing' },
  responded: { text: '已响应', color: 'success' },
  timeout: { text: '超时未响应' },
};

/** 澄清轮次（按发起时间正序）：取 clarifyHistory；旧本地缓存仅有单组字段时兜底为 1 轮 */
function clarifyRoundsOf(b: ReviewBid): ClarifyRound[] {
  if (b.clarifyHistory && b.clarifyHistory.length) {
    return b.clarifyHistory.slice().sort((x, y) => x.start.localeCompare(y.start));
  }
  if (b.clarifyRounds > 0 && b.clarifyReason) {
    return [
      {
        round: 1,
        reason: b.clarifyReason,
        start: b.clarifyStart || '',
        end: b.clarifyEnd || '',
        status: b.clarify === 'none' ? 'pending' : b.clarify,
        respondedAt: b.clarify === 'responded' ? b.clarifyEnd : undefined,
        /* 兼容旧本地缓存：历史数据仅有单组字段（含 response 文本） */
        response: (b as ReviewBid & { response?: string }).response,
        files:
          b.clarify === 'responded'
            ? [['补充说明-盖章件.pdf', '412 KB'] as [string, string]]
            : undefined,
      },
    ];
  }
  return [];
}

function Stat({ label, value, color }: { label: string; value: React.ReactNode; color?: string }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6 }}>
      <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{label}</span>
      <span style={{ fontSize: 13, fontWeight: 500, color }}>{value}</span>
    </span>
  );
}

function money(n: number): string {
  return '¥ ' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2 });
}

function plus24h(): { now: string; at: string; label: string } {
  const p = (n: number) => String(n).padStart(2, '0');
  const fmt = (d: Date) =>
    d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
  const now = new Date();
  const at = fmt(new Date(now.getTime() + 86400000));
  return { now: fmt(now), at, label: at + '（默认当前时间 + 24 小时）' };
}

export function ReviewTargetPage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  useStoreVersion();

  const row = findRow(sp.get('no'));
  const list = batches.list();
  const pIdx = Math.min(Math.max(row ? row.pIdx : Number(sp.get('p') || 0), 0), list.length - 1);
  const p: Batch = list[pIdx] || list[0];
  const no = row?.no || p.groupNo;

  const allViews: TargetView[] = p.targets.map((_, i) => batch.view(i, pIdx));
  const views = row?.targetCount ? allViews.slice(0, row.targetCount) : allViews;
  const tIdx = Math.min(Math.max(Number(sp.get('t') || 0), 0), views.length - 1);
  const view = views[tIdx];
  const PT = view.terms.party;
  const scoring = view.evalLocked;

  /* 评审结论：读总线 reviews，整体改完写回 */
  const review: TargetReview = reviews.get(pIdx, view.idx);
  /* 评审锁定（2026-11-12 用户裁决）：标的已落库开标结果（openResults.saved）后评审结论不可变更——
     变更成交结果流程只改成交方 / 废标·流标，不动评审结果 */
  const locked = openResults.saved(pIdx, view.idx);
  const save = (r: TargetReview) => reviews.save(pIdx, view.idx, r);
  const patchBid = (id: string, patch: Partial<ReviewBid>) =>
    save({ ...review, rows: review.rows.map((b) => (b.id === id ? { ...b, ...patch } : b)) });

  const stats = {
    pass: review.rows.filter((b) => b.pass === true).length,
    fail: review.rows.filter((b) => b.pass === false).length,
    pending: review.rows.filter((b) => b.pass === null).length,
    clPending: review.rows.filter((b) => b.clarify === 'pending').length,
  };

  /* ---------- 评审抽屉 ---------- */
  /** 材料区附件在线预览（文件名） */
  const [previewName, setPreviewName] = useState<string | null>(null);
  const [drawBid, setDrawBid] = useState<ReviewBid | null>(null);
  const [drawPass, setDrawPass] = useState(true);
  const [drawReason, setDrawReason] = useState('');
  const [drawScore, setDrawScore] = useState('');

  const openDrawer = (b: ReviewBid) => {
    if (locked) {
      message.warning('该标的开标结果已确认，评审结果不可变更');
      return;
    }
    setDrawBid(b);
    setDrawPass(b.pass !== false);
    setDrawReason(b.reason || '');
    setDrawScore(b.score == null ? '' : String(b.score));
  };
  const saveDraw = () => {
    if (!drawBid) return;
    if (!drawPass && !drawReason.trim()) {
      message.error('请填写不通过原因');
      return;
    }
    patchBid(drawBid.id, {
      pass: drawPass,
      reason: drawPass ? undefined : drawReason.trim(),
      score: !scoring || !drawPass ? null : drawScore === '' ? null : Number(drawScore),
    });
    setDrawBid(null);
    message.success('评审结果已保存');
  };

  /* ---------- 发起澄清 / 查看响应 ---------- */
  const [clBid, setClBid] = useState<ReviewBid | null>(null);
  const [clReason, setClReason] = useState('');
  const [clDeadline, setClDeadline] = useState('');
  const [respBid, setRespBid] = useState<ReviewBid | null>(null);

  const openClarify = (b: ReviewBid) => {
    if (locked) {
      message.warning('该标的开标结果已确认，评审结果不可变更');
      return;
    }
    setClBid(b);
    setClReason('');
    setClDeadline(plus24h().label);
  };
  const doClarify = () => {
    if (!clBid) return;
    if (!clReason.trim()) {
      message.error('请填写澄清原因');
      return;
    }
    const end = plus24h();
    const nextRound = clBid.clarifyRounds + 1;
    patchBid(clBid.id, {
      clarify: 'pending',
      clarifyRounds: nextRound,
      clarifyReason: clReason.trim(),
      clarifyStart: end.now,
      clarifyEnd: end.at,
      clarifyHistory: [
        ...clarifyRoundsOf(clBid),
        { round: nextRound, reason: clReason.trim(), start: end.now, end: end.at, status: 'pending' },
      ],
    });
    setClBid(null);
    message.success('澄清邀请已发起，短信通知已发送');
  };

  /* ---------- 结束评审（结论已随评审抽屉实时保存） ---------- */
  const [incompleteOpen, setIncompleteOpen] = useState(false);
  const [submitOpen, setSubmitOpen] = useState(false);

  /* ---------- 批量操作（2026-11-23 新增四项） ---------- */
  const lockedTip = () => message.warning('该标的开标结果已确认，评审结果不可变更');

  /* 保证金明细抽屉（对齐老系统 GuaranteeDetailDrawer：概要 Descriptions + 导出确认 +
     缴纳列表；V4 无「包」概念，包号 / 包标的信息 / 包总限价 映射为标的级字段） */
  const [guaranteeOpen, setGuaranteeOpen] = useState(false);
  const depGuarantee = review.rows.filter((b) => b.depositWay === '电子保函').length;
  const depTransfer = review.rows.length - depGuarantee;

  const exportGuarantee = () => {
    Modal.confirm({
      title: '操作提醒',
      content: '确认导出包含保函情况的表格吗？',
      onOk: () => downloadDemoFile('保证金缴纳情况表.xlsx'),
    });
  };

  /* 一键通过（不启用评分模式）：只通过「待评审」报价，已评审结论不受影响 */
  const [allPassOpen, setAllPassOpen] = useState(false);
  const pendingRows = review.rows.filter((b) => b.pass === null);

  const doAllPass = () => {
    save({
      ...review,
      rows: review.rows.map((b) => (b.pass === null ? { ...b, pass: true, reason: undefined } : b)),
    });
    setAllPassOpen(false);
    message.success('一键通过已提交，共 ' + pendingRows.length + ' 条报价评审结论置为「通过」');
  };

  /* 导入评分文件（综合评审模式）：原型不解析真实文件，确认导入按竞租方/竞买方名称匹配写入演示得分 */
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState('');

  const doImportScores = () => {
    if (!importFile) {
      message.error('请先上传评分文件');
      return;
    }
    const scored = review.rows.filter((b) => b.pass !== false);
    save({
      ...review,
      rows: review.rows.map((b, i) =>
        b.pass === false ? b : { ...b, score: Number((92.5 - i * 2.4).toFixed(2)) },
      ),
    });
    setImportOpen(false);
    setImportFile('');
    message.success('评分文件已导入：' + scored.length + ` 条${PT}综合得分已写入（未匹配 0 条）`);
  };

  /* 评分模板（2026-11-23 用户裁决）：SpreadsheetML（Excel 2003 XML）生成 .xls——
     预设列宽（{PT}名称 220 / 评审结果 90 / 综合得分 80 / 不通过原因 260 pt），
     「评审结果」列 DataValidation 下拉单选（通过 / 不通过）；{PT}名称预填 */
  const downloadScoreTemplate = () => {
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const head = [`${PT}名称`, '评审结果', '综合得分', '不通过原因'];
    const widths = [220, 90, 80, 260];
    const xml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<?mso-application progid="Excel.Sheet"?>\n' +
      '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Styles><Style ss:ID="hdr"><Font ss:Bold="1"/><Interior ss:Color="#F2F2F2" ss:Pattern="Solid"/>' +
      '<Alignment ss:Vertical="Center"/></Style></Styles>' +
      '<Worksheet ss:Name="评分模板"><Table>' +
      widths.map((w) => '<Column ss:Width="' + w + '"/>').join('') +
      '<Row>' +
      head.map((h) => '<Cell ss:StyleID="hdr"><Data ss:Type="String">' + esc(h) + '</Data></Cell>').join('') +
      '</Row>' +
      review.rows
        .map(
          (b) =>
            '<Row><Cell><Data ss:Type="String">' + esc(b.buyer) + '</Data></Cell><Cell/><Cell/><Cell/></Row>',
        )
        .join('') +
      '</Table>' +
      '<WorksheetOptions xmlns="urn:schemas-microsoft-com:office:excel"/>' +
      '<DataValidation xmlns="urn:schemas-microsoft-com:office:excel">' +
      '<Range>B2:B' + (review.rows.length + 1) + '</Range>' +
      '<Type>List</Type>' +
      '<Value>"通过,不通过"</Value>' +
      '</DataValidation>' +
      '</Worksheet></Workbook>';
    const blob = new Blob(['\uFEFF' + xml], { type: 'application/vnd.ms-excel;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = '评分模板.xls';
    a.click();
    URL.revokeObjectURL(url);
  };

  /* 批量下载资格文件 / 评审结果：模拟打包（原型不真实生成 zip），toast 反馈打包结果 */
  const doDownloadQualFiles = () => {
    const closeLoading = message.loading('正在打包 ' + review.rows.length + ` 家${PT}上传的资格文件…`, 0);
    setTimeout(() => {
      closeLoading();
      message.success(
        '已下载「' + view.code + '-资格文件.zip」（' + review.rows.length + ` 家${PT}，` +
        `压缩包内按「${PT}名称 / 文件类型」分组，资质附件以资质名称命名，响应文件保留${PT}自命名）`,
      );
    }, 900);
  };

  const doDownloadResults = () => {
    if (!review.rows.length) {
      message.warning('本标的无报价记录，无可下载的评审结果');
      return;
    }
    if (stats.pending > 0) {
      message.warning('当前标的还有 ' + stats.pending + ` 家${PT}未完成评审，全部评审完成后方可下载${PT}评审结果`);
      return;
    }
    const closeLoading = message.loading('正在打包 ' + review.rows.length + ` 份${PT}评审结果…`, 0);
    setTimeout(() => {
      closeLoading();
      message.success(
        '已下载「' + view.code + '-评审结果.zip」（' + review.rows.length + ` 个文件，按「{${PT}名称}-评审结果」命名）`,
      );
    }, 900);
  };

  const clarifyRows = review.rows.filter((b) => b.clarifyRounds > 0);

  return (
    <PageWrap title="标的评审">
      {/* 标的上下文 */}
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        {view.code} {view.name}　|　{row?.name || (p.targets[0]?.name || '')}（{no}）· {view.bidText}
      </div>

      {/* 步骤条：本页处于「评审」环节 */}
      <FlowSteps bidMode={view.bidMode} evalOn={view.evalOn} flowMode={view.flowMode} current="评审" />

      {/* 标的信息条 */}
      <div
        style={{
          display: 'flex', gap: 40, flexWrap: 'wrap', background: '#fff',
          border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 16px', marginBottom: 12,
        }}
      >
        <Stat label="标的编号" value={view.code} />
        <Stat label="标的名称" value={view.name} />
        <Stat label="项目编号" value={p.groupNo || '—'} />
      </div>

      <Alert
        type="error"
        showIcon
        style={{ marginBottom: 12 }}
        message={`报价评审通过是入围拟成交方的前提条件，若本标的通过评审的${PT}数量不满足成交条件，在开标结果确认环节会默认流标。`}
      />

      {/* 评审锁定（2026-11-12 用户裁决）：已落库开标结果的标的评审结论不可变更 */}
      {locked && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="该标的开标结果已确认，评审结果已锁定不可变更（变更成交结果流程只调整成交方 / 废标·流标）。"
        />
      )}

      {/* 保证金管理提示（对齐老系统 PackageEvaluate：启用竞租保证金/竞买保证金管理时展示警告条 +
          「查看或导出保证金缴纳情况」按钮，按钮在提示条下方，页内抽屉打开） */}
      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 12 }}
        message={`本标的已启用${view.terms.deposit}管理，您可以点击下方按钮查看或导出保证金缴纳情况`}
      />
      <div style={{ marginBottom: 16 }}>
        <Button onClick={() => setGuaranteeOpen(true)}>查看或导出保证金缴纳情况</Button>
      </div>

      {/* 报价列表 */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 16 }}>
        <div
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 16px', borderBottom: '1px solid #f0f0f0',
          }}
        >
          <b>报价列表</b>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap', gap: 8 }}>
            <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>逐报价录入一组评审结论；不通过时原因必填</span>
            <Button onClick={doDownloadQualFiles}>批量下载资格文件</Button>
            {scoring && (
              <Button
                onClick={() => {
                  if (locked) {
                    lockedTip();
                    return;
                  }
                  setImportOpen(true);
                }}
              >
                导入评分文件
              </Button>
            )}
            {!scoring && (
              <Button
                onClick={() => {
                  if (locked) {
                    lockedTip();
                    return;
                  }
                  if (!pendingRows.length) {
                    message.warning('当前没有「待评审」的报价记录');
                    return;
                  }
                  setAllPassOpen(true);
                }}
              >
                一键通过
              </Button>
            )}
          </div>
        </div>
        <Table
          rowKey="id"
          size="middle"
          pagination={false}
          dataSource={review.rows}
          columns={[
            { title: '序号', key: 'seq', width: 50, render: (_: unknown, __: ReviewBid, i: number) => i + 1 },
            {
              title: `${PT}名称`,
              dataIndex: 'buyer',
              render: (_: unknown, b: ReviewBid) => (
                <span>
                  {b.buyer} <Tag>{b.kind}</Tag>
                </span>
              ),
            },
            { title: '联系方式', dataIndex: 'contact', width: 180 },
            {
              title: view.terms.deposit + '缴纳方式',
              dataIndex: 'depositWay',
              width: 130,
              render: (w: string) => <Tag color={w === '电子保函' ? 'success' : 'orange'}>{w}</Tag>,
            },
            {
              title: '是否评审通过',
              key: 'pass',
              width: 120,
              render: (_: unknown, b: ReviewBid) =>
                b.pass === null ? (
                  <span style={{ color: 'rgba(0,0,0,.45)' }}>待评审</span>
                ) : b.pass ? (
                  <Tag color="success">通过</Tag>
                ) : (
                  <Tag color="error">不通过</Tag>
                ),
            },
            ...(scoring
              ? [
                  {
                    title: '综合得分',
                    key: 'score',
                    width: 100,
                    render: (_: unknown, b: ReviewBid) =>
                      b.pass === true && b.score != null ? b.score.toFixed(2) : '--',
                  },
                ]
              : []),
            {
              title: '澄清状态',
              key: 'cl',
              width: 110,
              render: (_: unknown, b: ReviewBid) =>
                b.clarify === 'none' ? (
                  <span style={{ color: 'rgba(0,0,0,.45)' }}>无</span>
                ) : (
                  <Tag color={CLARIFY_META[b.clarify].color}>{CLARIFY_META[b.clarify].text}</Tag>
                ),
            },
            {
              title: '操作',
              key: 'op',
              width: 170,
              render: (_: unknown, b: ReviewBid) => (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <a style={{ color: '#1890ff' }} onClick={() => openDrawer(b)}>
                    {b.pass === null ? '评审' : '重新评审'}
                  </a>
                  {b.clarify === 'responded' && (
                    <a style={{ color: '#1890ff' }} onClick={() => setRespBid(b)}>
                      查看响应
                    </a>
                  )}
                  <a
                    style={{
                      color: b.clarifyRounds >= 3 ? 'rgba(0,0,0,.25)' : '#1890ff',
                      cursor: b.clarifyRounds >= 3 ? 'not-allowed' : 'pointer',
                    }}
                    title={b.clarifyRounds >= 3 ? `该${PT}已用完澄清轮次` : undefined}
                    onClick={() => b.clarifyRounds < 3 && openClarify(b)}
                  >
                    发起澄清
                  </a>
                </div>
              ),
            },
          ]}
        />
      </div>

      {/* 澄清记录 */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 16 }}>
        <div
          style={{
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
            padding: '12px 16px', borderBottom: '1px solid #f0f0f0',
          }}
        >
          <b>澄清记录（当前标的）</b>
          <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
            超时未响应将自动标记，按原响应文件继续评审，不阻塞流程
          </span>
        </div>
        <Table
          rowKey="id"
          size="middle"
          pagination={false}
          dataSource={clarifyRows}
          columns={[
            { title: `${PT}`, dataIndex: 'buyer' },
            { title: '澄清原因', dataIndex: 'clarifyReason' },
            { title: '发起时间', dataIndex: 'clarifyStart', width: 170 },
            { title: '截止时间', dataIndex: 'clarifyEnd', width: 170 },
            {
              title: '状态',
              key: 'cl',
              width: 120,
              render: (_: unknown, b: ReviewBid) => <Tag color={CLARIFY_META[b.clarify].color}>{CLARIFY_META[b.clarify].text}</Tag>,
            },
            {
              title: '操作',
              key: 'op',
              width: 110,
              render: (_: unknown, b: ReviewBid) =>
                b.clarify === 'responded' ? (
                  <a style={{ color: '#1890ff' }} onClick={() => setRespBid(b)}>
                    查看响应
                  </a>
                ) : (
                  <span style={{ color: 'rgba(0,0,0,.25)', cursor: 'not-allowed' }}>查看响应</span>
                ),
            },
          ]}
        />
      </div>

      {/* 汇总条 */}
      <div
        style={{
          display: 'flex', flexWrap: 'wrap', gap: '10px 28px', background: '#fff',
          border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 16px', marginBottom: 16,
        }}
      >
        <Stat label="通过" value={stats.pass + ' 家'} color="#1B7A33" />
        <Stat label="不通过" value={stats.fail + ' 家'} color="#B4342F" />
        <Stat label="待评审" value={stats.pending + ' 家'} color="#faad14" />
        <Stat label="待澄清响应" value={stats.clPending + ' 家'} />
      </div>

      {/* 底部操作（2026-11-11 用户裁决：打印评审结果 + 结束评审，进入开标结果确认） */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
        <Button size="large" onClick={doDownloadResults}>批量下载{PT}评审结果</Button>
        <Button size="large" onClick={() => openTab('/admin/print-evaluate?no=' + no + '&t=' + view.idx)}>打印标的评审结果</Button>
        <Button
          type="primary"
          size="large"
          onClick={() => (stats.pending > 0 ? setIncompleteOpen(true) : setSubmitOpen(true))}
        >
          结束评审，进入开标结果确认
        </Button>
      </div>

      {/* 评审抽屉 */}
      <Drawer
        open={!!drawBid}
        width={720}
        title="报价评审"
        onClose={() => setDrawBid(null)}
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
            <Button onClick={() => setDrawBid(null)}>取消</Button>
            <Button type="primary" onClick={saveDraw}>
              保存评审结果
            </Button>
          </div>
        }
      >
        {drawBid && (
          <>
            <div style={{ background: '#f5f6f8', borderRadius: 6, padding: '12px 16px', marginBottom: 18 }}>
              <div style={{ fontWeight: 500 }}>{drawBid.buyer}</div>
              <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 6 }}>
                报价金额 {money(drawBid.amt)}　|　报价时间 {drawBid.time}
              </div>
            </div>

            <div style={{ fontWeight: 500, marginBottom: 10 }}>材料区（只读，仅供查阅）</div>
            <div style={{ background: '#f5f6f8', borderRadius: 6, padding: '12px 16px', marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 8 }}>响应文件</div>
              <div style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center' }}>
                📄 响应文件-盖章件.pdf
                <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12 }}>1.2 MB</span>
                <a style={{ fontSize: 13 }} onClick={() => setPreviewName('响应文件-盖章件.pdf')}>
                  预览
                </a>
              </div>
            </div>
            <div style={{ background: '#f5f6f8', borderRadius: 6, padding: '12px 16px', marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 8 }}>{view.terms.deposit}</div>
              <Alert
                type="success"
                message={
                  <span>
                    {PT}已完成本标的保函的在线开具。
                    <a style={{ marginLeft: 8 }} onClick={() => setPreviewName('保函-电子版.pdf')}>
                      查看保函
                    </a>
                  </span>
                }
              />
            </div>
            <div style={{ background: '#f5f6f8', borderRadius: 6, padding: '12px 16px', marginBottom: 12 }}>
              <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 8 }}>资质附件（{PT}要求附件）</div>
              {[
                ['营业执照.pdf', '680 KB'],
                ['租赁业绩证明.pdf', '920 KB'],
              ].map(([n, sz]) => (
                <div key={n} style={{ fontSize: 13, display: 'flex', gap: 8, alignItems: 'center', padding: '4px 0' }}>
                  📄 {n}
                  <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12 }}>{sz}</span>
                  <a style={{ fontSize: 13 }} onClick={() => setPreviewName(n)}>
                    预览
                  </a>
                </div>
              ))}
            </div>

            <div style={{ fontWeight: 500, margin: '20px 0 10px' }}>评审结论（单组）</div>
            <div style={{ marginBottom: 12 }}>
              <div style={{ marginBottom: 6 }}>
                <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>是否通过评审
              </div>
              <Radio.Group value={drawPass ? 1 : 0} onChange={(e) => setDrawPass(e.target.value === 1)}>
                <Radio value={1}>通过</Radio>
                <Radio value={0}>不通过</Radio>
              </Radio.Group>
            </div>
            {!drawPass && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ marginBottom: 6 }}>
                  <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>不通过原因
                </div>
                <TextArea
                  rows={3}
                  value={drawReason}
                  onChange={(e) => setDrawReason(e.target.value)}
                  placeholder="请输入不通过原因（最多2000字）"
                />
              </div>
            )}
            {drawPass && scoring && (
              <div style={{ marginBottom: 12 }}>
                <div style={{ marginBottom: 6 }}>
                  <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>综合得分
                </div>
                <Input
                  style={{ width: 220 }}
                  type="number"
                  min={0}
                  max={100}
                  step={0.01}
                  value={drawScore}
                  onChange={(e) => setDrawScore(e.target.value)}
                  placeholder="请输入综合得分（0-100，最多保留两位小数）"
                />
              </div>
            )}
          </>
        )}
      </Drawer>

      {/* 发起澄清 */}
      <Modal
        open={!!clBid}
        title="发起澄清邀请"
        onCancel={() => setClBid(null)}
        onOk={doClarify}
        okText="确认发起"
        cancelText="取消"
      >
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>{PT}名称</div>
          <Input value={clBid?.buyer} readOnly style={{ background: '#f5f5f5' }} />
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>
            <span style={{ color: '#ff4d4f' }}>*</span> 澄清原因
          </div>
          <TextArea
            rows={2}
            value={clReason}
            onChange={(e) => setClReason(e.target.value)}
            placeholder="说明为何需要澄清（审计留痕）"
          />
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>
            <span style={{ color: '#ff4d4f' }}>*</span> 响应截止时间
          </div>
          <Input value={clDeadline} readOnly />
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 6 }}>
            最小值＝当前时间 + 2 小时；系统将向{PT}发送短信通知，{PT}可在线提交澄清响应。
          </div>
        </div>
      </Modal>

      {/* 查看澄清响应（抽屉：多轮响应按时间线分区留痕） */}
      <Drawer
        open={!!respBid}
        width={720}
        title="查看澄清响应"
        onClose={() => setRespBid(null)}
        footer={
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button type="primary" onClick={() => setRespBid(null)}>
              关闭
            </Button>
          </div>
        }
      >
        {respBid && (
          <>
            <div style={{ display: 'flex', gap: 40, fontSize: 13, marginBottom: 18 }}>
              <span>
                <span style={{ color: 'rgba(0,0,0,.45)' }}>{PT}：</span>
                {respBid.buyer}
              </span>
              <span>
                <span style={{ color: 'rgba(0,0,0,.45)' }}>澄清轮次：</span>
                共 {respBid.clarifyRounds} 轮（每标的每{PT}最多 3 轮）
              </span>
            </div>
            <Timeline>
              {clarifyRoundsOf(respBid).map((r) => (
                <Timeline.Item
                  key={r.round}
                  color={r.status === 'responded' ? 'green' : r.status === 'pending' ? 'blue' : 'gray'}
                >
                  <div style={{ marginBottom: 6 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
                      <b style={{ fontSize: 13 }}>第 {r.round} 轮澄清</b>
                      <Tag color={CLARIFY_META[r.status].color}>{CLARIFY_META[r.status].text}</Tag>
                      <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
                        发起 {r.start || '—'}　|　截止 {r.end || '—'}
                      </span>
                    </div>
                    <div style={{ background: '#f5f6f8', borderRadius: 6, padding: '10px 14px', marginBottom: 10 }}>
                      <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>澄清原因</div>
                      <div style={{ fontSize: 13 }}>{r.reason}</div>
                    </div>
                    {r.status === 'responded' ? (
                      <>
                        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>
                          响应时间：{r.respondedAt || '—'}
                        </div>
                        <div style={{ fontSize: 13, lineHeight: '22px', marginBottom: 10 }}>{r.response || '—'}</div>
                        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>响应附件</div>
                        {r.files && r.files.length ? (
                          r.files.map(([name, size]) => (
                            <div
                              key={name}
                              style={{
                                display: 'flex', gap: 8, alignItems: 'center', fontSize: 13,
                                background: '#f5f6f8', borderRadius: 6, padding: '8px 14px', marginBottom: 6,
                              }}
                            >
                              📄 {name}
                              <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12 }}>{size}</span>
                              <a style={{ fontSize: 13 }} onClick={() => downloadDemoFile(name)}>
                                下载
                              </a>
                            </div>
                          ))
                        ) : (
                          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>无附件</div>
                        )}
                      </>
                    ) : (
                      <Alert
                        type={r.status === 'timeout' ? 'warning' : 'info'}
                        showIcon
                        message={
                          r.status === 'timeout'
                            ? '截止时间前未收到响应，系统已标记「超时未响应」，按原响应文件继续评审。'
                            : `等待${PT}在截止时间前提交澄清响应，超时未响应将自动标记并按原响应文件继续评审。`
                        }
                      />
                    )}
                  </div>
                </Timeline.Item>
              ))}
            </Timeline>
          </>
        )}
      </Drawer>

      {/* 未完成评审：阻断提示 */}
      <Modal open={incompleteOpen} title="提示" onCancel={() => setIncompleteOpen(false)} footer={<Button type="primary" onClick={() => setIncompleteOpen(false)}>确定</Button>}>
        <Alert
          type="warning"
          showIcon
          message={'本标的仍有 ' + stats.pending + ' 个报价未评审，请完成评审后再结束评审。'}
        />
      </Modal>

      {/* 结束评审二次确认 */}
      <Modal
        open={submitOpen}
        title="确认"
        onCancel={() => setSubmitOpen(false)}
        onOk={() => {
          setSubmitOpen(false);
          message.success('评审已结束，进入开标结果确认');
          navigate('/admin/open-result?no=' + no + '&t=' + view.idx);
        }}
        okText="确定"
        cancelText="取消"
      >
        <div style={{ lineHeight: '22px' }}>
          本标的当前有 <b>{stats.fail}</b> 个报价未通过评审，未通过评审的{PT}将无法入围拟成交方，请确认操作！
        </div>
      </Modal>

      {/* 一键通过（不启用评分模式）：待评审报价一次性通过 */}
      <Modal
        open={allPassOpen}
        title="一键通过"
        onCancel={() => setAllPassOpen(false)}
        onOk={doAllPass}
        okText="确认通过"
        cancelText="取消"
      >
        <div>
          当前标的「待评审」共 <b>{pendingRows.length}</b> 条，确认全部置为「通过」？
        </div>
        <div style={{ marginTop: 12, fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
          本标的不启用评分，无需录入综合得分；已评审（通过 / 不通过）的结论不受影响。不通过的评审结论请逐条人工录入（原因必填）。
        </div>
      </Modal>

      {/* 导入评分文件（综合评审模式）：评分模板下载 + 评分文件上传 */}
      <Modal
        open={importOpen}
        title="导入评分文件"
        onCancel={() => {
          setImportOpen(false);
          setImportFile('');
        }}
        onOk={doImportScores}
        okText="确认导入"
        cancelText="取消"
      >
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>第一步：下载评分模板</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            📄 评分模板.xls
            <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12 }}>3 KB</span>
            <a style={{ fontSize: 13 }} onClick={downloadScoreTemplate}>
              下载模板
            </a>
          </div>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 6 }}>
            模板列：{PT}名称（已预填，列宽适配机构全称）· 评审结果（下拉单选「通过 / 不通过」）· 综合得分 · 不通过原因（列宽适配长文本）
          </div>
        </div>
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>
            <span style={{ color: '#ff4d4f' }}>*</span> 第二步：上传填写完成的评分文件
          </div>
          <Upload
            accept=".xlsx,.xls"
            showUploadList={false}
            beforeUpload={() => false}
            onChange={(info) => setImportFile(info.file.name)}
          >
            <Button>{importFile ? '重新上传' : '上传评分文件'}</Button>
          </Upload>
          {importFile && (
            <div style={{ marginTop: 8, fontSize: 13 }}>
              📄 {importFile}
              <a style={{ marginLeft: 10, fontSize: 12 }} onClick={() => setImportFile('')}>
                删除
              </a>
            </div>
          )}
        </div>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
          支持扩展名：.xlsx / .xls / .csv；导入后按{PT}名称匹配写入综合得分，「是否通过」结论不随导入变化，仍由评审小组逐条确认。
        </div>
      </Modal>

      {/* 保证金明细抽屉（老系统 GuaranteeDetailDrawer：宽 600、标题「保证金明细」、
          申请情况按缴纳方式着色——电子保函 #FFA500 / 转账 #D9001B） */}
      <Drawer open={guaranteeOpen} width={600} title="保证金明细" onClose={() => setGuaranteeOpen(false)}>
        <Descriptions size="small" column={1} colon>
          <Descriptions.Item label="标的编号">{view.code}</Descriptions.Item>
          <Descriptions.Item label="标的信息">{view.name}</Descriptions.Item>
          <Descriptions.Item label="底价">{money(view.price)}</Descriptions.Item>
          <Descriptions.Item label={`电子保函数 / 转账数 / 总报价${PT}数`}>
            {depGuarantee} / {depTransfer} / {review.rows.length}
          </Descriptions.Item>
        </Descriptions>
        <div style={{ margin: '16px 0' }}>
          <Button type="primary" onClick={exportGuarantee}>导出</Button>
        </div>
        <Table
          rowKey="id"
          size="small"
          pagination={false}
          dataSource={review.rows}
          columns={[
            { title: '单位名称', dataIndex: 'buyer' },
            {
              title: '申请情况',
              dataIndex: 'depositWay',
              render: (w: string) => (
                <span style={{ color: w === '电子保函' ? '#FFA500' : '#D9001B' }}>
                  {w === '电子保函' ? '电子保函' : '转账'}
                </span>
              ),
            },
            {
              title: '操作',
              align: 'center' as const,
              render: (_: unknown, b: ReviewBid) => (
                <a
                  onClick={() =>
                    setPreviewName(b.depositWay === '电子保函' ? '保函-电子版.pdf' : '保证金转账凭证.jpg')
                  }
                >
                  查看
                </a>
              ),
            },
          ]}
        />
      </Drawer>

      {/* 材料区附件在线预览 */}
      <AttachmentPreview name={previewName} onClose={() => setPreviewName(null)} />
    </PageWrap>
  );
}

