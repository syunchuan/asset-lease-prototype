/* =========================================================
   结果公告发布（V4 单标的：REQ-V4-13/14 / D-4 每标的一条结果公告）
   入口：开标结果确认「结束确认，发布结果公告」/ 列表「发布结果公告」，携带 ?no=<标的编号>
   - 2026-11-24 D-24 双粒度：页面提供「项目级结果公告」（汇总项目下所有标的结果一览，
     一次发布覆盖整组）与「标的级」（逐标的预览与设置）两种粒度选项卡
   - 2026-11-26 用户裁决（本次）：标的级预览与 target-detail / notice-preview / preview-publish
     对齐——复用 TargetDetailContent，默认显示「结果信息」选项卡；发布＝公示结果信息
     （门户标的详情出现「结果信息」选项卡），不再生成独立「标的结果公告」条目
   - 2026-11-26 用户裁决（本次）：取消标的级「自定义结果公告」（富文本仅项目级保留）、
     取消公告标题设置；保留 是否公示成交候选人排名 / 是否公示报价竞租方/竞买方数量，
     公示开关随发布落库（resultNoticeOpts 侧表，key＝标的编号）
   - 2026-11-24 D-24 评审材料区块（仅存在评审环节的批次显示）：针对项目录入
     评审小组成员名单 + 评审报告（自行上传或系统生成，二选一），未完成不能发布
   - 暂存（2026-11-26 用户裁决）：底部「暂存」保存当前粒度 / 模式 / 公示开关与富文本内容
     （resultDrafts 侧表，key＝批次），再次进入本页自动恢复；发布成功后清除草稿
   - 模拟运行期配置「结果公告需审核」：勾选后「发布」变「审核」，审核意见必填
   - 结果变更公告（2026-11-12 用户裁决，对齐老系统）：开标结果确认「发布结果变更公告」携带
     ?change=1 进入变更口径——标题《XX成交结果变更公告》、类型标记「结果变更公告」，
     正文按标的公示变更后最新结果（无变更前后对比）；发布不再重建通知书（REQ-155 钩子
     已在变更确认时作废重建暂存），仅公示
   ========================================================= */

import React, { useState } from 'react';
import { Alert, Button, Checkbox, Input, Modal, Switch, Table, Tabs, Tag, Upload, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap, StickyActionBar } from '../../ui';
import { Rich } from '../portal/ui';
import { TargetDetailContent } from '../portal/TargetDetail';
import { openTab } from '../../nav';
import { awards, batch, batches, needEval, resultBodyHtml, resultCardStates, resultDrafts, resultNoticeOpts, resultProjectBodyHtml, reviewMaterials, rules, useStoreVersion } from '../../domain';
import type { Batch, ReviewMaterial } from '../../domain';
import { downloadDemoFile } from '../attachment';
import { findTargetRow } from './project-rows';

/* 步骤条由 rules.flowSteps（竞价方式 × 是否评审）派生 */

/* 工具栏按钮（逐字取自 v2 result-notice.html） */
const TOOLBAR: [string, string][] = [
  ['B', '加粗'],
  ['I', '斜体'],
  ['U', '下划线'],
  ['H1', '标题样式'],
  ['H2', '标题样式'],
  ['• 列表', '无序列表'],
  ['1. 列表', '有序列表'],
  ['表格', '插入表格'],
  ['图片', '插入图片'],
  ['链接', '插入链接'],
];

function nowStamp(): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const d = new Date();
  return (
    d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes())
  );
}

export function ResultNoticePage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  useStoreVersion();

  /* V4：结果公告按标的发布（REQ-V4-13 / D-4），?no=＝标的编号定位单标的 */
  const row = findTargetRow(sp.get('no'));
  const list = batches.list();
  const pIdx = Math.min(Math.max(row ? row.g.pIdx : Number(sp.get('p') || 0), 0), list.length - 1);
  const p: Batch = list[pIdx] || list[0];
  const tIdx = Math.min(Math.max(row ? row.tIdx : Number(sp.get('t') || 0), 0), (p?.targets.length || 1) - 1);
  const view = p ? batch.view(tIdx, pIdx) : batch.view(0, 0);
  const PT = view.terms.party;
  /** 全批次标的视图（标的级预览＝TargetDetailContent 对齐，2026-11-26 用户裁决） */
  const views = p ? p.targets.map((_, i) => batch.view(i, pIdx)) : [];
  const no = row?.no || view.code || p?.groupNo || '';
  const groupNo = row?.groupNo || p?.groupNo || '';

  /* ---------- 项目级派生（2026-11-24 D-24 双粒度） ---------- */
  /** 项目内全部标的结果卡片（项目级公告汇总 / 标的切换选择器共用） */
  const cards = p ? resultCardStates(pIdx) : [];
  /* 2026-12-21 C-106：区分尚未单独发布结果的标的（随项目级发布一并发布）与已单独发布的标的（保留原设置不覆盖） */
  const pendingNoticeCards = cards.filter((c) => !resultNoticeOpts.get(pIdx, c.v.idx));
  const publishedNoticeCards = cards.filter((c) => !!resultNoticeOpts.get(pIdx, c.v.idx));
  /** 项目名称展示值（D-15 批次级项目名称优先） */
  const projName = p ? String(p.projectName || p.targets[0]?.name || groupNo || '') : '';
  /** 受托方联系串「姓名　电话」（全角空格分隔，与 resultBodyHtml 联系方式区同口径） */
  const execContact = p ? String(p.contact || '').trim().split(/\s+/) : [];
  /** 项目是否存在评审环节（任一标的启用评审 → 评审材料区块与发布门控生效，D-24） */
  const groupEvalOn = !!p && p.targets.some((t) => needEval(t));

  /* 暂存草稿（2026-11-26 用户裁决）：底部「暂存」保存当前内容，再次进入本页自动恢复（key＝批次） */
  const draft = resultDrafts.get(pIdx);

  /* 评审材料（D-24）：针对项目录入——名单 + 评审报告（自行上传或系统生成） */
  const [mat, setMat] = useState<ReviewMaterial>(() => reviewMaterials.get(pIdx));
  const [memInput, setMemInput] = useState('');
  const updateMat = (m: ReviewMaterial) => {
    setMat(m);
    reviewMaterials.save(pIdx, m);
  };
  const addMember = () => {
    const name = memInput.trim();
    if (!name) {
      message.warning('请输入评审小组成员姓名');
      return;
    }
    if (mat.members.includes(name)) {
      message.warning('该成员已在名单中');
      return;
    }
    updateMat({ ...mat, members: [...mat.members, name] });
    setMemInput('');
  };
  const removeMember = (n: string) => updateMat({ ...mat, members: mat.members.filter((x) => x !== n) });
  const generateReport = () => {
    const name = projName + '-评审报告.pdf';
    updateMat({ ...mat, report: { source: 'generated', name } });
    message.success('评审报告已系统生成：' + name);
  };

  /* 双粒度切换（D-24）：project＝项目级（汇总所有标的），target＝标的级（逐标的，原口径）；
     结果变更公告按标的发起，不提供粒度切换（isChange 在下方声明，切换器渲染处判断）。
     有暂存草稿时按草稿恢复（2026-11-26 用户裁决） */
  /* 2026-12-21 C-101/C-106：显式 scope 查询参数优先——确认完成进入/取消长期挂网默认目标粒度（scope=target），
     项目列表「发布结果公告」默认项目粒度（scope=project）；无显式 scope 时再按草稿恢复 */
  const scopeParam = sp.get('scope');
  /* 2026-12-24 用户裁决 C-112：开标结果确认页完成确认进入时带 lock=target，
     锁定标的级且隐藏粒度切换 Tab，仅可对当前标发布结果公告 */
  const lockTarget = sp.get('lock') === 'target';
  const [scope, setScope] = useState<'project' | 'target'>(
    lockTarget || scopeParam === 'target'
      ? 'target'
      : scopeParam === 'project'
        ? 'project'
        : draft?.scope === 'target'
          ? 'target'
          : 'project',
  );

  /* 本标的结果状态（domain 统一派生；14.3 预览按标的情况自动生成） */
  const card = resultCardStates(pIdx).find((c) => c.v.idx === view?.idx) || null;

  /* 结果变更公告口径（2026-11-12 用户裁决，对齐老系统）：?change=1 ＝ 标题《XX成交结果变更公告》、
     类型「结果变更公告」，正文按标的公示变更后最新结果（无变更前后对比） */
  const isChange = sp.get('change') === '1';

  /* 自动废标标的「不显示参与人数」勾选（C-51，仅本标的） */
  const [hideCnt, setHideCnt] = useState(!!draft?.hideCnt);
  /* Implements: [REQ-V4-18.2][REQ-V4-18.3] 公示开关，默认均不公示（同老系统默认否）；
     2026-11-26 用户裁决：公告标题设置取消 */
  const [showRank, setShowRank] = useState(!!draft?.showRank);
  const [showCnt, setShowCnt] = useState(!!draft?.showCnt);
  /* 结构化 / 富文本模式（2026-11-26 用户裁决：自定义结果公告仅项目级保留） */
  const [mode, setMode] = useState<'structured' | 'rich'>(
    draft?.mode === 'rich' && draft?.scope === 'project' ? 'rich' : 'structured',
  );
  /* 富文本初始展示内容（null＝按 richHtml 生成种子；暂存草稿为富文本时恢复草稿内容） */
  const [richBody, setRichBody] = useState<string | null>(draft?.mode === 'rich' ? draft.richHtml : null);
  /* 2026-12-25 用户要求（spec NFR-11）：展示用 HTML 与上传用 HTML 分离——
     uploadHtml 为上传/暂存用独立数据源（编辑输入时同步），暂存/发布只读该字段，不再从展示 DOM 抓取 innerHTML */
  const [uploadHtml, setUploadHtml] = useState<string | null>(draft?.mode === 'rich' ? draft.richHtml : null);
  /* 模拟运行期配置「结果公告需审核」 */
  const [needAudit, setNeedAudit] = useState(false);
  const [backOpen, setBackOpen] = useState(false);
  const [auditOpen, setAuditOpen] = useState(false);
  const [auditOpinion, setAuditOpinion] = useState('');
  const docTitle = (view?.noticeName || view?.name || '') + (isChange ? '成交结果变更公告' : '结果公告');
  const defaultTitle = scope === 'project' && !isChange ? projName + '结果公告' : docTitle;
  /* 2026-12-24 用户裁决：项目级结果公告提供公告名称输入框，默认回填默认派生名称、可编辑；
     清空后仍按默认派生，发布时仅自定义值落库（默认名不落库，避免改变门户派生标题） */
  const [noticeTitle, setNoticeTitle] = useState(draft?.noticeTitle || (scope === 'project' && !isChange ? defaultTitle : ''));
  const [publishModal, setPublishModal] = useState(false);

  const effTitle = scope === 'project' && !isChange && noticeTitle.trim() ? noticeTitle.trim() : defaultTitle;

  /* 步骤条：按竞价方式 × 是否启用评审派生；本页处于「发布结果公告」环节 */
  const bidMode = view?.bidMode || 'auction';
  const evalOn = rules.showEval(bidMode) && (rules.evalLocked(bidMode) || !!view?.evalOn);
  const flowSteps = rules.flowSteps(bidMode, evalOn, view?.flowMode || batch.get().flowMode);
  const curStep = Math.max(0, flowSteps.indexOf('发布结果公告'));

  /* 富文本初始内容（14.4；2026-11-24 用户裁决：项目级支持自定义；
     2026-11-26 用户裁决：自定义结果公告仅项目级保留，标的级取消）——
     项目级＝resultProjectBodyHtml 单源（与门户公告详情同源）；
     标的编号 / 项目编号 / 公告发布日期等以固定信息行显示在编辑区上方 */
  const richHtml = React.useMemo(() => {
    const head =
      '<h2 style="text-align:center;font-size:20px;line-height:30px;font-weight:700;margin:0 0 14px">' + effTitle + '</h2>';
    return head + resultProjectBodyHtml(pIdx);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, scope, effTitle]);

  /* 暂存（2026-11-26 用户裁决）：保存当前粒度 / 模式 / 公告设置与内容（resultDrafts，key＝批次），
     再次进入本页自动恢复；发布成功后草稿清除 */
  const doSaveDraft = () => {
    resultDrafts.save(pIdx, {
      scope,
      no,
      mode,
      showRank,
      showCnt,
      hideCnt,
      noticeTitle,
      richHtml: mode === 'rich' ? uploadHtml ?? richBody ?? richHtml : '',
      at: nowStamp(),
    });
    message.success('结果公告已保存草稿：再次进入本页将恢复上次保存内容');
  };

  /** 2026-12-24 用户裁决：项目级发布前以弹框提示将一并发布的标的清单，确认后再发布 */
  const onPublishClick = () => {
    if (scope === 'project' && !isChange && !needAudit && pendingNoticeCards.length > 0) {
      setPublishModal(true);
      return;
    }
    doPublish();
  };

  const doPublish = () => {
    /* Implements: [D-24①] 评审材料发布门控：存在评审环节的批次，名单+评审报告未完成不能发布 */
    if (groupEvalOn && !isChange && !reviewMaterials.ready(mat)) {
      message.warning('请先录入评审小组成员名单，并上传或生成评审报告（二选一），再发布结果公告');
      return;
    }
    if (needAudit) {
      setAuditOpen(true);
      return;
    }
    resultDrafts.clear(pIdx);
    if (isChange) {
      /* 结果变更公告发布（2026-11-12 用户裁决）：正文按标的公示变更后最新结果；
         通知书已在变更确认时按 REQ-155 钩子作废重建，本步仅公示，不再重建 */
      message.success('成交结果变更公告发布成功：已按标的公示变更后的最新成交结果，不生成合同');
      setTimeout(() => openTab('/admin/project-detail?no=' + no), 600);
      return;
    }
    if (scope === 'project') {
      /* Implements: [D-24②][C-106] 项目级结果公告发布：仅对尚未单独发布结果的标的按本页当前公示设置
         一并发布并逐成交标的创建暂存成交通知书（REQ-103 / C-90）；已单独发布的标的保留原公示设置不覆盖 */
      batch.patch({ projectResultPublished: true, resultNoticeName: noticeTitle.trim() && noticeTitle.trim() !== defaultTitle ? noticeTitle.trim() : undefined });
      let n = 0;
      for (const c of pendingNoticeCards) {
        resultNoticeOpts.save(pIdx, c.v.idx, { showRank, showCnt, hideCnt, at: nowStamp() });
        if (c.st.kind === 'win') n += awards.createForBatch(pIdx, c.v.idx);
      }
      const kept = publishedNoticeCards.length;
      message.success(
        pendingNoticeCards.length > 0
          ? '项目级结果公告发布成功：已一并发布项目下 ' + pendingNoticeCards.length + ' 个尚未发布结果的标的' +
              (kept > 0 ? '；已单独发布的 ' + kept + ' 个标的保留原公示设置、不覆盖' : '') +
              (n > 0 ? '；自动创建 ' + n + ' 张成交通知书（暂存，见《成交通知书管理》）' : '') +
              '，不生成合同'
          : '项目级结果公告发布成功：项目下全部 ' + cards.length + ' 个标的均已单独发布结果公告，保留各自原公示设置、不覆盖，不生成合同',
      );
      setTimeout(() => openTab('/admin/project-detail?no=' + no), 600);
      return;
    }
    /* 2026-11-26 用户裁决：标的级发布＝公示结果信息（门户标的详情出现「结果信息」选项卡），
       公示开关随发布落库；不再生成独立「标的结果公告」条目 */
    resultNoticeOpts.save(pIdx, tIdx, { showRank, showCnt, hideCnt, at: nowStamp() });
    /* Implements: [REQ-103][REQ-150][C-90][REQ-V4-13] 结果公告发布（单标的）→ 该标的成交时自动创建暂存成交通知书 */
    const n = awards.createForBatch(pIdx, tIdx);
    message.success(
      '结果公告发布成功：已触发结算流程' +
        (n > 0 ? '、自动创建 ' + n + ' 张成交通知书（暂存，见《成交通知书管理》）' : '') +
        '，不生成合同',
    );
    setTimeout(() => openTab('/admin/project-detail?no=' + no), 600);
  };

  const submitAudit = () => {
    if (!auditOpinion.trim()) {
      message.error('审核意见为必填项，请填写后再提交');
      return;
    }
    resultDrafts.clear(pIdx);
    setAuditOpen(false);
    message.success('已提交审核');
    setTimeout(() => openTab('/admin/project-detail?no=' + no), 600);
  };

  return (
    <PageWrap title={isChange ? '结果变更公告发布' : '结果公告发布'}>
      {/* 步骤条 */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap', marginBottom: 16 }}>
        {flowSteps.map((label, i) => {
          const done = i < curStep;
          const current = i === curStep;
          return (
            <span
              key={label}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                color: done || current ? '#1890ff' : 'rgba(0,0,0,.45)',
                fontWeight: current ? 500 : undefined,
              }}
            >
              <span
                style={{
                  display: 'inline-flex', width: 22, height: 22, borderRadius: '50%', fontSize: 12,
                  alignItems: 'center', justifyContent: 'center',
                  background: done || current ? '#1890ff' : '#f0f0f0', color: done || current ? '#fff' : 'rgba(0,0,0,.45)',
                }}
              >
                {done ? '✓' : i + 1}
              </span>
              {label}
            </span>
          );
        })}
      </div>

      <Alert
        type="warning"
        showIcon
        style={{ marginBottom: 16 }}
        message={
          isChange ? (
            <span>
              本次发布为<b>成交结果变更公告</b>：正文按标的公示变更后的最新成交结果，不展示变更前后对比。发布后公告内容锁定。
            </span>
          ) : (
            <span>
              请仔细阅读结果公告内容，确保各标的<b>结果信息准确无误</b>。发布后公告内容锁定，如需变更走标的列表「变更成交结果」流程。
            </span>
          )
        }
      />

      {/* ---------- 评审材料区块（2026-11-24 D-24①：仅存在评审环节的批次显示） ---------- */}
      {groupEvalOn && !isChange && (
        <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 16 }}>
          <div
            style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '12px 16px', borderBottom: '1px solid #f0f0f0', flexWrap: 'wrap', gap: 8,
            }}
          >
            <b>评审材料</b>
            <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
              针对项目录入：评审小组成员名单必填；评审报告自行上传或系统生成（二选一）；未完成不能发布结果公告
            </span>
          </div>
          <div style={{ padding: 16, display: 'flex', gap: 32, flexWrap: 'wrap' }}>
            {/* 评审小组成员名单（从标的评审页迁移至此录入，D-25） */}
            <div style={{ flex: '1 1 320px' }}>
              <div style={{ fontSize: 13, marginBottom: 8 }}>
                <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>
                评审小组成员名单（{mat.members.length} 人）
              </div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <Input
                  style={{ flex: 1 }}
                  placeholder="请输入成员姓名"
                  value={memInput}
                  onChange={(e) => setMemInput(e.target.value)}
                  onPressEnter={addMember}
                  allowClear
                />
                <Button onClick={addMember}>添加</Button>
              </div>
              {mat.members.length === 0 ? (
                <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', padding: '4px 0' }}>
                  暂无成员，请在上方输入姓名后添加
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {mat.members.map((n) => (
                    <Tag
                      key={n}
                      closable
                      onClose={(e) => {
                        e.preventDefault();
                        removeMember(n);
                      }}
                    >
                      {n}
                    </Tag>
                  ))}
                </div>
              )}
            </div>
            {/* 评审报告：自行上传或系统生成（二选一） */}
            <div style={{ flex: '1 1 320px' }}>
              <div style={{ fontSize: 13, marginBottom: 8 }}>
                <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>
                评审报告（自行上传或系统生成，二选一）
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <Upload
                  accept=".pdf,.doc,.docx,.zip"
                  showUploadList={false}
                  beforeUpload={() => false}
                  onChange={(info) => {
                    const f = info.fileList[info.fileList.length - 1]?.name;
                    if (f) {
                      updateMat({ ...mat, report: { source: 'upload', name: f } });
                      message.success('评审报告已上传：' + f);
                    }
                  }}
                >
                  <Button>上传评审报告</Button>
                </Upload>
                <Button onClick={generateReport}>系统生成评审报告</Button>
              </div>
              {mat.report && (
                <div style={{ marginTop: 10, fontSize: 13 }}>
                  当前评审报告：
                  <Tag color={mat.report.source === 'generated' ? 'success' : 'blue'}>
                    {mat.report.source === 'generated' ? '系统生成' : '自行上传'}
                  </Tag>
                  {mat.report.name}
                  　<a onClick={() => downloadDemoFile(mat.report!.name)}>下载</a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ---------- 双粒度切换（2026-11-24 D-24：项目级 / 标的级；2026-11-24 用户裁决：
          粒度与标的切换统一使用选项卡，不再使用下拉列表；变更公告按标的发起不切换） ---------- */}
      {!isChange && !lockTarget && (
        <Tabs
          style={{ marginBottom: 16 }}
          activeKey={scope === 'project' ? 'project' : no}
          onChange={(key) => {
            setRichBody(null);
            setUploadHtml(null);
            if (key === 'project') {
              setScope('project');
              if (!noticeTitle.trim()) setNoticeTitle(projName + '结果公告');
            } else {
              setScope('target');
              /* 2026-11-26 用户裁决：自定义结果公告仅项目级保留，切到标的级回结构化预览 */
              setMode('structured');
              navigate('/admin/result-notice?no=' + key);
            }
          }}
          items={[
            { key: 'project', label: '项目级结果公告' },
            ...cards.map((c) => ({ key: c.v.code, label: c.v.name })),
          ]}
        />
      )}

      {/* Implements: [REQ-V4-18] 公示设置区（对照老系统 WinNotice/Preview）；
          2026-11-26 用户裁决：标的级取消公告标题设置，保留两个公示开关（仅标的级粒度）；
          2026-12-24 用户裁决：项目级结果公告增加公告名称输入框，编辑后预览标题与富文本同步 */}
      {mode === 'structured' && (
      <div
        style={{
          background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8,
          padding: '14px 18px', marginBottom: 16,
          display: 'flex', alignItems: 'center', gap: 32, flexWrap: 'wrap', fontSize: 14,
        }}
      >
        {scope === 'project' && !isChange && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, flex: 1, minWidth: 340 }}>
            <span style={{ color: 'rgba(0,0,0,.65)', whiteSpace: 'nowrap' }}>公告名称</span>
            <Input style={{ maxWidth: 460 }} value={noticeTitle} placeholder={defaultTitle} onChange={(e) => setNoticeTitle(e.target.value)} />
          </span>
        )}
        {scope === 'target' && view?.showEval && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: 'rgba(0,0,0,.65)' }}>是否公示成交候选人排名</span>
            <Switch checked={showRank} onChange={setShowRank} checkedChildren="是" unCheckedChildren="否" />
          </span>
        )}
        {scope === 'target' && (
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{ color: 'rgba(0,0,0,.65)' }}>是否公示报价{PT}数量</span>
            <Switch checked={showCnt} onChange={setShowCnt} checkedChildren="是" unCheckedChildren="否" />
          </span>
        )}
        {/* 自动废标标的「不显示参与人数」勾选（C-51，仅本标的） */}
        {scope === 'target' && card?.st.kind === 'auto' && (
          <Checkbox checked={hideCnt} onChange={(e) => setHideCnt(e.target.checked)}>
            不显示参与人数（仅参与人数不足自动废标的可勾选）
          </Checkbox>
        )}
      </div>
      )}

      {/* 预览标题栏 */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
        <b style={{ fontSize: 15 }}>
          {mode === 'structured'
            ? isChange
              ? '结果变更公告预览'
              : scope === 'project'
                ? '项目级结果公告预览'
                : '标的详情预览（结果信息默认显示）'
            : '自定义结果公告（仅项目级）'}
        </b>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {mode === 'structured' && !isChange && scope === 'project' && (
            /* 自定义结果公告（2026-11-26 用户裁决：仅项目级保留；变更公告按标的发起不支持） */
            <Button onClick={() => { setRichBody(null); setUploadHtml(null); setMode('rich'); }}>自定义结果公告</Button>
          )}
          {mode === 'rich' && (
            <Button onClick={() => setBackOpen(true)}>返回结构化预览</Button>
          )}
          <Checkbox checked={needAudit} onChange={(e) => setNeedAudit(e.target.checked)}>
            模拟运行期配置「结果公告需审核」
          </Checkbox>
        </div>
      </div>

      {/* ---------- 标的级预览（2026-11-26 用户裁决：与 target-detail / notice-preview / preview-publish
          对齐——复用标的详情共享组件，默认显示「结果信息」选项卡，公示开关实时透传预览） ---------- */}
      {mode === 'structured' && scope === 'target' && !isChange && (
        <div style={{ border: '1px dashed #C9D2E0', borderRadius: 8, padding: 20, marginBottom: 20, background: '#fff' }}>
          <TargetDetailContent
            views={views}
            proj={p}
            cur={tIdx}
            onSelect={(i) => navigate('/admin/result-notice?no=' + views[i].code)}
            preview
            defaultTab="result"
            resultOptsOverride={{ showRank, showCnt, hideCnt, at: nowStamp() }}
          />
        </div>
      )}

      {/* ---------- 结果变更公告预览（2026-11-12 用户裁决：按标的公示变更后最新结果；
          2026-11-26 用户裁决：正文取消标的信息显示，联系方式与租售公告同口径） ---------- */}
      {mode === 'structured' && scope === 'target' && isChange && (
        <div
          style={{
            border: '1px dashed #C9D2E0', borderRadius: 8, background: '#fff',
            padding: '32px 40px', marginBottom: 20,
          }}
        >
          <div style={{ maxWidth: 1000, margin: '0 auto' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 20, lineHeight: '30px', fontWeight: 700 }}>{effTitle}</div>
              <div
                style={{
                  display: 'flex', justifyContent: 'center', gap: 20, flexWrap: 'wrap',
                  marginTop: 14, fontSize: 12, color: 'rgba(0,0,0,.45)',
                }}
              >
                <span>标的编号：{no}</span>
                <span>项目编号：{groupNo}</span>
                <span>公告发布日期：{nowStamp()}</span>
              </div>
            </div>

            {/* 正文＝标的结果信息（与门户「结果信息」选项卡同源，公示开关透传正文） */}
            <div style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid #f0f0f0', fontSize: 14, lineHeight: '26px' }}>
              <Rich html={resultBodyHtml(view, { showRank, showCnt, hideCnt })} />
            </div>
          </div>
        </div>
      )}

      {/* ---------- 项目级结果公告预览（2026-11-24 D-24：汇总项目下所有标的结果一览） ---------- */}
      {mode === 'structured' && scope === 'project' && (
        <div
          style={{
            border: '1px dashed #C9D2E0', borderRadius: 8, background: '#fff',
            padding: '32px 40px', marginBottom: 20,
          }}
        >
          <div style={{ maxWidth: 1000, margin: '0 auto' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{ fontSize: 20, lineHeight: '30px', fontWeight: 700 }}>{effTitle}</div>
              <div
                style={{
                  display: 'flex', justifyContent: 'center', gap: 20, flexWrap: 'wrap',
                  marginTop: 14, fontSize: 12, color: 'rgba(0,0,0,.45)',
                }}
              >
                <span>项目名称：{projName}</span>
                <span>项目编号：{groupNo}</span>
                <span>公告发布日期：{nowStamp()}</span>
              </div>
            </div>

            <div style={{ marginTop: 24, paddingTop: 24, borderTop: '1px solid #f0f0f0', fontSize: 14, lineHeight: '26px' }}>
              <p>按照本采购项目成交原则，现将采购结果公示如下：</p>
              <Table
                size="small"
                bordered
                rowKey="code"
                pagination={false}
                dataSource={cards.map((c) => {
                  const st = c.st;
                  return {
                    key: c.v.code,
                    code: c.v.code,
                    name: c.v.name,
                    bid: c.v.bidText,
                    /* 2026-12-21 C-101：取消长期挂网按废标（报价类）/ 流标（竞价类）出具并标注口径 */
                    result:
                      st.kind === 'win'
                        ? '成交'
                        : st.kind === 'reject'
                          ? st.result.cancelLongTerm
                            ? '废标（取消长期挂网）'
                            : '废标'
                          : st.kind === 'fail'
                            ? st.result.cancelLongTerm
                              ? '流标（取消长期挂网）'
                              : '流标'
                            : st.kind === 'auto'
                              ? '废标（参与人数不足）'
                              : '待确认',
                    buyer: st.kind === 'win' ? st.result.buyer || '—' : '—',
                    amt:
                      st.kind === 'win' && st.result.amt != null
                        ? '¥ ' + st.result.amt.toLocaleString('zh-CN', { minimumFractionDigits: 2 })
                        : '—',
                  };
                })}
                columns={[
                  { title: '标的编号', dataIndex: 'code', width: 170 },
                  { title: '标的名称', dataIndex: 'name' },
                  { title: '竞价方式', dataIndex: 'bid', width: 160 },
                  {
                    title: '采购结果',
                    dataIndex: 'result',
                    width: 170,
                    render: (v: string) => (
                      <Tag color={v === '成交' ? 'success' : /废标|流标/.test(v) ? 'error' : 'default'}>{v}</Tag>
                    ),
                  },
                  { title: '成交方', dataIndex: 'buyer', width: 180 },
                  { title: '成交金额', dataIndex: 'amt', width: 160 },
                ]}
              />
              {/* 2026-12-21 C-101：项目级结果公告正文对「取消长期挂网」作出说明 */}
              {cards.some(
                (c) =>
                  (c.st.kind === 'reject' || c.st.kind === 'fail') && !!c.st.result.cancelLongTerm,
              ) && (
                <p style={{ margin: '10px 0 0', fontSize: 14 }}>
                  说明：标注「取消长期挂网」的标的，系因无人报价（报名），受托方终止自动延期 / 报名倒计时后，按废标（报价类）/ 流标（竞价类）处理。
                </p>
              )}
              {/* 项目受托方 / 联系人 / 联系方式（2026-11-26 用户裁决：标的结果列表下方，一行一条，
                  标题加粗、字重与一览表表头一致） */}
              <div style={{ marginTop: 12 }}>
                <p style={{ margin: '0 0 4px' }}><span style={{ fontWeight: 600 }}>项目受托方：</span>{p?.execOrg || '—'}</p>
                <p style={{ margin: 0 }}><span style={{ fontWeight: 600 }}>联系人：</span>{execContact[0] || '—'}</p>
                <p style={{ margin: 0 }}><span style={{ fontWeight: 600 }}>联系方式：</span>{execContact.slice(1).join(' ') || '—'}</p>
              </div>
              {/* 2026-12-24 用户裁决：尚未单独发布结果公告的标的提示信息改为发布前弹框，不放在项目级公告下方 */}
            </div>
          </div>
        </div>
      )}

      {/* ---------- 自定义结果公告（富文本） ---------- */}
      {mode === 'rich' && (
        <div style={{ marginBottom: 20 }}>
          <div
            style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '8px 12px',
              background: '#FAFBFC', border: '1px solid #f0f0f0', borderRadius: '8px 8px 0 0', fontSize: 13,
            }}
          >
            {TOOLBAR.map(([tb, tip], i) => (
              <React.Fragment key={tb}>
                {i > 0 && i % 3 === 0 && <span style={{ color: '#f0f0f0' }}>|</span>}
                <span
                  style={{ padding: '4px 8px', borderRadius: 4, cursor: 'pointer' }}
                  onClick={() => message.info(tip)}
                >
                  {tb}
                </span>
              </React.Fragment>
            ))}
            <span style={{ marginLeft: 'auto', color: 'rgba(0,0,0,.45)', fontSize: 12 }}>
              切换将保留原预览内容为初始值
            </span>
          </div>
          {/* 固定信息行（2026-11-26 用户裁决：标的编号 / 项目编号 / 公告发布日期等
              不进富文本编辑区、不可修改；仅标的级展示，项目级信息行在正文中） */}
          {scope === 'target' && (
            <div
              style={{
                textAlign: 'center', fontSize: 12, color: 'rgba(0,0,0,.45)',
                padding: '12px 18px 10px', background: '#fff',
                border: '1px solid #f0f0f0', borderTop: 'none', borderBottom: 'none',
              }}
            >
              标的编号：{no}　　项目编号：{groupNo}　　公告发布日期：{nowStamp()}
            </div>
          )}
          <div
            contentEditable
            suppressContentEditableWarning
            dangerouslySetInnerHTML={{ __html: richBody ?? richHtml }}
            onInput={(e) => setUploadHtml(e.currentTarget.innerHTML)}
            style={{
              border: '1px solid #f0f0f0', borderTop: 'none', borderRadius: '0 0 8px 8px',
              minHeight: 320, padding: '16px 18px', background: '#fff', fontSize: 14, lineHeight: '26px',
            }}
          />
        </div>
      )}

      {/* 底部按钮（悬浮居中） */}
      <div style={{ height: 56 }} />
      <StickyActionBar>
        <Button size="large" onClick={doSaveDraft}>保存草稿</Button>
        <Button type="primary" size="large" onClick={onPublishClick}>
          {needAudit ? '审核' : '发布'}
        </Button>
      </StickyActionBar>

      <Alert
        type="info"
        showIcon
        style={{ marginTop: 16 }}
        message="「保存草稿」保存当前公告设置与内容，再次进入本页自动恢复上次保存内容；「发布」后公告内容锁定，如需变更走标的列表「变更成交结果」流程。本页所有跳转为当前窗口。"
      />

      {/* 项目级发布前提示：将一并发布的标的清单（2026-12-24 用户裁决：弹框展示，不置于公告下方） */}
      <Modal
        open={publishModal}
        title="项目级结果公告一并发布提示"
        onCancel={() => setPublishModal(false)}
        onOk={() => { setPublishModal(false); doPublish(); }}
        okText="确认发布"
        cancelText="取消"
      >
        <Alert type="warning" showIcon style={{ marginBottom: 14 }} message="本次项目级结果公告发布将同步一并发布以下尚未单独发布结果公告的标的（采用本页当前公示设置）：" />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14, marginBottom: 12 }}>
          {pendingNoticeCards.map((c) => (
            <span key={c.v.code}>{c.v.code}　{c.v.name}</span>
          ))}
        </div>
        {publishedNoticeCards.length > 0 && (
          <div style={{ fontSize: 13, color: 'rgba(0,0,0,.65)' }}>
            已单独发布的 {publishedNoticeCards.length} 个标的保留其原公示设置，不会被本次发布覆盖。
          </div>
        )}
      </Modal>

      {/* 模式切换二次确认 */}
      <Modal
        open={backOpen}
        title="返回结构化预览"
        onCancel={() => setBackOpen(false)}
        onOk={() => {
          setBackOpen(false);
          setMode('structured');
        }}
        okText="确认切换"
        cancelText="取消"
      >
        <Alert type="warning" showIcon message="切换将丢失自定义编辑内容，是否继续？" />
      </Modal>

      {/* 审核意见（必填） */}
      <Modal
        open={auditOpen}
        title="提交审核"
        onCancel={() => setAuditOpen(false)}
        onOk={submitAudit}
        okText="提交审核"
        cancelText="取消"
      >
        <div style={{ marginBottom: 6, fontSize: 13 }}>
          <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>审核意见
        </div>
        <textarea
          value={auditOpinion}
          onChange={(e) => setAuditOpinion(e.target.value)}
          placeholder="请填写审核意见（必填，为空时禁止提交）"
          style={{
            width: '100%', minHeight: 88, border: '1px solid #d9d9d9', borderRadius: 6,
            padding: '8px 12px', fontSize: 13, resize: 'vertical',
          }}
        />
      </Modal>
    </PageWrap>
  );
}

