/* =========================================================
   开标结果确认（标的级·两步定标）——移植 asset-lease-v2/admin/open-result.html
   入口：标的列表「确定开标结果」（一次性报价 / 综合评分）或「确定竞价结果」（在线公开竞价，
         2026-11-12 用户裁决按钮按竞价方式分文案）/ 标的详情 / 标的评审页「结束评审」，
         携带 ?no=<标的编号>&t=<标的下标>
   （2026-11-11 用户裁决：取消开标室工作台，入口直达本页；底部操作按钮
     按数据情况显隐——已确认结果后执行方环节出现 打印成交结果 / 提交给委托方确认，
     委托方环节出现 结束确认，发布结果公告）
   - 第①步 确定开标结果：废标 / 流标 / 成交（选成交竞买方 + 原承租人优先权人工确认）
   - 第②步 成交结果说明：逐竞买方录入成交 / 未成交理由（展示给竞买方）
   - 流标口径按竞价方式确定（REQ-25 ④、REQ-67A；2026-11-12 用户裁决定稿：在线公开竞价＝
     报名竞买方数量不满足项目需求，一次性报价 / 综合评分＝报价竞买方数量不满足项目需求），提交写总线 openResults
     （2026-11-12 用户裁决：逐竞买方理由 reasons 与废标 / 流标说明 resultDesc 随结果落库，
       供「成交结果会签单」打印真实数据）
   - REQ-V4-14.1（A-1）：参与人数不足（< 最少家数）报价 / 竞价结束后自动废标，
     标的状态置「待发布结果公告」
     - 委托项目流转（REQ-75）：组织形式 / 委托方信息与流程提示保留本页
     （2026-11-12 用户裁决：取消「演示切换」按钮；初始固定「执行方·待提交」，
       点「提交给委托方确认」后转「委托方·待确认」并落库（openResults.submittedToClient）；
       执行方环节仅可 打印成交结果 / 提交委托方确认，发布结果公告为委托方终局决策）
     - 自主组织（batch.orgType='self'，2026-11-12 新增演示批次 FZ-2026-012）：无委托流转环节，
     结果确认后直接出现「结束确认，发布结果公告」
   - 变更成交结果（2026-11-12 用户裁决·晚）：页面内不设「变更成交结果」按钮——变更动作仅由
     标的列表「变更成交结果」新窗口直达本页（?change=1 进入变更模式，对齐老系统：变更入口在
     成交结果列表）；变更模式重新确认后以「发布结果变更公告」公示（结果公告发布页按
     ?change=1 出「成交结果变更公告」口径，正文按标的公示最新结果，无变更前后对比）
   - 已发布结果公告的已确认结果：底部仅 打印成交结果 + 发布结果变更公告（2026-11-12 用户裁决）；
     未发布状态维持委托流转门控（提交委托方 / 结束确认发布）
   - 变更模式（?change=1）底部仅 打印成交结果 + 发布结果变更公告，且**不设「下一步 / 提交开标结果」**：
     「发布结果变更公告」本身就是提交动作（落库变更后的结果 + 作废重建通知书 + 进入变更公告页），
     恒可点（2026-11-12 用户裁决·二次：「发布结果变更公告就是下一步」；不得因未提交而禁用）
   ========================================================= */

import React, { useState } from 'react';
import { Alert, Button, Checkbox, Input, Modal, Radio, Select, Table, Tag, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap } from '../../ui';
import { openTab } from '../../nav';
import { awards, autoFinalize, openQuotes, openResults, batch, batches, resultCardStates, rules, useStoreVersion } from '../../domain';
import type { OpenQuote, Batch, TargetView } from '../../domain';
import { findRow } from './project-rows';

const { TextArea } = Input;

/* 步骤条由 rules.flowSteps（竞价方式 × 是否评审）派生 */

/* 成交 / 未成交理由选项（逐字取自 v2 open-result.html） */
const WIN_REASONS = [
  '报价最高',
  '报价最高，但存在相同报价竞买方，由采购人选择为成交竞买方',
  '（排除排名靠前的未成交竞买方）报价最高',
  '其他',
];
const LOSE_REASONS = [
  '存在更高报价',
  '报价最高，但存在相同报价竞买方，采购人选择了其他竞买方',
  '其他',
];

function money(n: number): string {
  return '¥ ' + n.toLocaleString('zh-CN', { minimumFractionDigits: 2 });
}

function nowStamp(): string {
  const p = (n: number) => String(n).padStart(2, '0');
  const d = new Date();
  return (
    d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds())
  );
}

export function OpenResultPage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  useStoreVersion();

  const row = findRow(sp.get('no'));
  const list = batches.list();
  const pIdx = Math.min(Math.max(row ? row.pIdx : Number(sp.get('p') || 0), 0), list.length - 1);
  const p: Batch = list[pIdx] || list[0];

  const allViews: TargetView[] = p.targets.map((_, i) => batch.view(i, pIdx));
  const views = row?.targetCount ? allViews.slice(0, row.targetCount) : allViews;
  const tIdx = Math.min(Math.max(Number(sp.get('t') || 0), 0), views.length - 1);
  const view = views[tIdx];
  /* 对外跳转一律带当前标的编号（2026-11-12 修复）：findRow 返回的是分组演示行，
     其 no 为该分组首标的编号，用它跳 结果公告 / 打印成交结果 / 标的详情 会在
     多标的批次下令目标页解析回第 1 个标的（变更成交结果后公告显示成别的标的结果） */
  const no = view.code || row?.no || p.groupNo;
  const t = p.targets[view.idx];
  const quotes: OpenQuote[] = openQuotes(pIdx, view.idx);

  /* 组织形式（REQ-75）：self＝自主组织（无委托流转环节，结果确认后直接发布 / 不发布）；
     缺省＝agent 委托代理（须提交委托方确认，2026-11-12 用户裁决新增自主演示批次） */
  const isSelf = p.orgType === 'self';

  /* 定标环节文案按竞价方式分口径（2026-11-12 用户裁决）：在线公开竞价＝竞价结果，
     一次性报价 / 综合评分＝开标结果（页面标题、环节指示、提交按钮、提示语统一跟随） */
  const isAuction = view.bidMode === 'auction';
  const confirmText = isAuction ? '竞价结果' : '开标结果';

  /* 流标口径：在线公开竞价取报名竞买方数量（系统常量最少 1 家），
     一次性报价 / 综合评分取报价 / 入围竞买方数量（REQ-25 ④、REQ-67A） */
  const countLabel = rules.countText(view.bidMode);
  const count = quotes.length;
  const min = view.bidMode === 'auction' ? 1 : t.minBidders;
  const failDisabled = count >= min;
  const countTitle =
    countLabel + ' ' + count + (failDisabled
      ? ' ≥ 要求最少 ' + min + '，不可选流标'
      : ' < 要求最少 ' + min + '，可选流标');
  const passed = quotes.filter((q) => q.pass === true).length;

  /* 步骤条：按竞价方式 × 是否启用评审派生；本页处于「确认开标结果 / 确认竞价结果」环节 */
  const bidMode = row?.bid ? rules.modeOfText(row.bid) : view.bidMode;
  const evalOn = rules.showEval(bidMode) && (rules.evalLocked(bidMode, view.winRuleVal) || view.evalOn);
  const flowSteps = rules.flowSteps(bidMode, evalOn);
  const curStep = Math.max(0, flowSteps.indexOf(bidMode === 'auction' ? '确认竞价结果' : '确认开标结果'));

  /* 开标结果选择（已确认过则回显原结果） */
  const stored = openResults.get(pIdx, view.idx);
  const [res, setRes] = useState<'reject' | 'fail' | 'win'>(
    /* 参与人数不足仅可选流标，默认选中流标——优先于回显：懒演示值（openResults.get
       对批次内首个有报价标的预置「成交」，未落库）与已存结果均不覆盖（2026-11-12 用户反馈）；
       人数充足：已确认回显原结果，未确认默认成交 */
    !failDisabled
      ? 'fail'
      : stored
        ? stored.status === '成交' ? 'win' : stored.status === '废标' ? 'reject' : 'fail'
        : 'win',
  );
  const [step, setStep] = useState<1 | 2>(1);
  const [fbType, setFbType] = useState<'perf' | 'other'>('perf');
  /** 废标说明文本（fbType＝other 时的必填说明，随结果落库） */
  const [descText, setDescText] = useState('');
  const [winIdx, setWinIdx] = useState(0);
  const [prioChk, setPrioChk] = useState(true);
  const [smsChk, setSmsChk] = useState(false);
  /* 第②步成交 / 未成交理由（key＝报价 id） */
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [submitOpen, setSubmitOpen] = useState(false);
  /* 变更成交结果（2026-11-12 用户裁决·晚）：页面内不设变更按钮；列表「变更成交结果」
     新窗口直达本页（?change=1）进入变更模式——可变更成交竞买方 / 变更为废标 / 流标；
     已废标 / 流标结果不可变更（列表无入口）；评审结果不随变更修改（评审页对已落库结果锁定） */
  const [editing, setEditing] = useState(sp.get('change') === '1' && !!stored);
  /* 结果公告是否已发布（分组级状态；已发布后底部＝打印成交结果 + 发布结果变更公告） */
  const published = row?.status === '已发布结果公告';
  /* 变更模式进入提示（对齐原页内变更按钮的 toast 口径） */
  React.useEffect(() => {
    if (editing)
      message.info('已进入变更成交结果模式：改选成交竞买方（或改为废标 / 流标）后，点「发布结果变更公告」即提交变更并进入变更公告页（评审结果不可变更）');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  /** 报价详情弹框（竞买方行「查看」） */
  const [quoteDetail, setQuoteDetail] = useState<OpenQuote | null>(null);
  /** 未履约说明附件是否已删除（真实移除） */
  const [attachmentRemoved, setAttachmentRemoved] = useState(false);

  /* 自动定标（2026-11-24 用户裁决）：进入本页时系统自动定标组内「非长期挂网且参与人数不足」的标的；
     全组自动定标时自动发布流标公告（domain.autoFinalize，幂等）。
     已发布结果公告 / 变更模式不触发（定标环节已结束） */
  React.useEffect(() => {
    if (published || sp.get('change') === '1') return;
    const r = autoFinalize(pIdx);
    if (r.publishedFail) message.success('本项目所有标的均因参与人数不足由系统自动完成定标，流标公告已自动发布');
    else if (r.done) message.info('参与人数不足的标的已由系统自动完成定标（流标）');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const winner = quotes[winIdx];
  /* 第 1 名为原承租人时须人工确认优先权匹配（isPriorityWinner） */
  const prioShow = t.priorityRight && !!t.priorityTenant && winIdx === 0 && quotes[0]?.buyer === t.priorityTenant;
  /* 未成交方排名在成交方之前，或评审未通过：理由留空须人工填写 */
  const needManual = (q: OpenQuote) => q.pass === false || quotes.findIndex((x) => x.id === q.id) < winIdx;
  const reasonOf = (q: OpenQuote, i: number) =>
    reasons[q.id] ?? (i === winIdx ? WIN_REASONS[0] : needManual(q) ? '' : LOSE_REASONS[0]);

  const toStep = (n: 1 | 2) => setStep(n);

  const mainAction = () => {
    if (step === 1 && res === 'win') {
      if (!winner) {
        message.error('请选择成交竞买方');
        return;
      }
      if (prioShow && !prioChk) {
        message.error('请人工确认原承租人优先权匹配');
        return;
      }
      toStep(2);
      return;
    }
    setSubmitOpen(true);
  };

  /** 落库当前表单结果（成交 / 废标 / 流标） */
  const saveResult = () => {
    if (res === 'win' && winner) {
      /* 逐竞买方理由随结果落库（成交结果会签单打印真实数据，2026-11-12 用户裁决） */
      const rs: Record<string, string> = {};
      quotes.forEach((q, i) => { rs[q.id] = reasonOf(q, i); });
      openResults.save(pIdx, view.idx, {
        status: '成交', buyer: winner.buyer, amt: winner.amt, at: nowStamp(), reasons: rs,
      });
    } else {
      openResults.save(pIdx, view.idx, {
        status: res === 'reject' ? '废标' : '流标',
        at: nowStamp(),
        /* 废标 / 流标说明落库：未履约＝固定口径（附件演示件），其他＝必填文本，流标＝固定流标口径 */
        resultDesc:
          res === 'reject'
            ? fbType === 'perf' ? '竞买方未履约，详见未履约说明附件' : descText || '其他'
            : rules.failReason(view.bidMode),
      });
    }
  };

  const doSubmit = () => {
    saveResult();
    setSubmitOpen(false);
    setEditing(false);
    message.success(
      isSelf
        ? confirmText + '已确认，可打印成交结果或发布结果公告'
        : confirmText + '已确认，可打印成交结果或提交给委托方确认',
    );
    /* 停留本页：底部按钮按已确认状态切换（打印成交结果 / 提交给委托方确认） */
  };

  /* 变更模式（2026-11-12 用户裁决·二次）：「发布结果变更公告」即本页唯一动作——
     一步落库变更后的结果 + 作废重建成交通知书 + 进入变更公告页，恒可点；
     不再另设「下一步 / 提交开标结果」（用户：「发布结果变更公告就是下一步」） */
  const publishChange = () => {
    if (res === 'win') {
      if (!winner) {
        message.error('请选择成交竞买方');
        return;
      }
      if (prioShow && !prioChk) {
        message.error('请人工确认原承租人优先权匹配');
        return;
      }
    }
    saveResult();
    /* Implements: [REQ-155][C-90] 变更成交结果 → 原成交通知书作废并按新成交结果重建暂存 */
    const rb = awards.rebuildForBatch(pIdx);
    message.success(
      '成交结果已变更，正在打开变更公告页，请核对后发布' +
        (rb.voided || rb.created
          ? '；原成交通知书已作废 ' + rb.voided + ' 张，并按新成交结果重建暂存 ' + rb.created + ' 张（见《中标通知书管理》）'
          : ''),
    );
    navigate('/admin/result-notice?no=' + no + '&t=' + view.idx + '&change=1');
  };

  /* ---------- 委托项目流转（REQ-75）：演示切换已取消（2026-11-12），初始＝执行方·待提交；
     提交给委托方确认落库（submittedToClient），刷新 / 上一步返回后仍保持「委托方·待确认」；
     委托项目执行方环节仅可 打印成交结果 / 提交给委托方确认，发布结果公告属委托方终局决策（2026-11-12 用户裁决） ---------- */
  const [flow, setFlow] = useState<'agent' | 'client'>(!isSelf && stored?.submittedToClient ? 'client' : 'agent');
  const FLOW_TIP: Record<string, string> = {
    agent: '委托项目（执行方视角）：确认' + confirmText + '后「提交给委托方确认」，提交后执行方不可再修改，进入「待委托方确认」。',
    client: '委托项目（委托方视角）：执行方已提交，委托方「完成确认」结束该标的的结果确认。',
  };
  /* 已发布结果公告：委托流转已走完，当前环节与提示改按「结果已发布 / 变更走列表入口」口径（2026-11-12 用户裁决） */
  const PUBLISHED_TIP = '结果公告已发布：如需变更成交结果，请从标的列表「变更成交结果」进入本页变更模式；改选成交竞买方后直接点「发布结果变更公告」提交变更并公示最新结果。';
  const submitToClient = () => {
    const cur = openResults.get(pIdx, view.idx);
    if (cur) openResults.save(pIdx, view.idx, { ...cur, submittedToClient: true });
    message.success('已提交给委托方确认，提交后执行方不可再修改，进入「待委托方确认」');
    setFlow('client');
  };

  /* 完成确认（2026-11-24 用户裁决）：只提交确认结果、不发结果公告——
     组内还有待确认标的时弹框引导逐个确认（当前页打开下一标的确认页）；
     所有标的确认完成时弹框引导发布项目级结果公告（当前页打开） */
  const [finalNext, setFinalNext] = useState<{ name: string; code: string; t: number } | null>(null);
  const [finalOpen, setFinalOpen] = useState(false);
  const openFinal = () => {
    const next = resultCardStates(pIdx)
      .slice(0, views.length)
      .find((c) => c.st.kind === 'unset' && c.v.idx !== view.idx);
    setFinalNext(next ? { name: next.v.name, code: next.v.code, t: next.v.idx } : null);
    setFinalOpen(true);
  };
  const confirmFinal = () => {
    setFinalOpen(false);
    if (finalNext) {
      message.success('当前标的确认结果已提交');
      navigate('/admin/open-result?no=' + finalNext.code + '&t=' + finalNext.t);
    } else {
      navigate('/admin/result-notice?no=' + no);
    }
  };

  return (
    <PageWrap
      title={isAuction ? '竞价结果确认' : '开标结果确认'}
      extra={<Button onClick={() => navigate('/admin/project-detail?no=' + no)}>查看标的详情</Button>}
    >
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
                color: done || current ? '#1677ff' : 'rgba(0,0,0,.45)',
                fontWeight: current ? 500 : undefined,
              }}
            >
              <span
                style={{
                  display: 'inline-flex', width: 22, height: 22, borderRadius: '50%', fontSize: 12,
                  alignItems: 'center', justifyContent: 'center',
                  background: done || current ? '#1677ff' : '#f0f0f0', color: done || current ? '#fff' : 'rgba(0,0,0,.45)',
                }}
              >
                {done ? '✓' : i + 1}
              </span>
              {label}
            </span>
          );
        })}
      </div>

      {/* 标的基本信息 */}
      <div style={{ background: '#f5f6f8', borderRadius: 8, padding: '16px 20px', marginBottom: 16 }}>
        <div style={{ fontWeight: 500, marginBottom: 10 }}>标的基本信息</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0,1fr))', gap: '8px 32px', fontSize: 13 }}>
          <span><span style={{ color: 'rgba(0,0,0,.45)' }}>标的名称：</span>{view.name}</span>
          <span><span style={{ color: 'rgba(0,0,0,.45)' }}>标的编号：</span>{view.code}</span>
          <span><span style={{ color: 'rgba(0,0,0,.45)' }}>项目编号：</span>{p.groupNo || '—'}</span>
          <span><span style={{ color: 'rgba(0,0,0,.45)' }}>竞价方式：</span>{view.bidText}</span>
          {view.showEval && (
            <span><span style={{ color: 'rgba(0,0,0,.45)' }}>是否存在评审环节：</span>{view.evalText}</span>
          )}
          <span><span style={{ color: 'rgba(0,0,0,.45)' }}>{countLabel}：</span>{count} 家</span>
          {view.evalOn && (
            <span><span style={{ color: 'rgba(0,0,0,.45)' }}>入围竞买方数量：</span>{passed} 家</span>
          )}
          <span>
            <span style={{ color: 'rgba(0,0,0,.45)' }}>要求最少竞买方数量：</span>
            {view.bidMode === 'auction' ? '1 家（系统常量）' : t.minBidders + ' 家'}
          </span>
          <span><span style={{ color: 'rgba(0,0,0,.45)' }}>是否开启原承租人优先权：</span>{t.priorityRight ? '是' : '否'}</span>
          {t.priorityRight && (
            <span><span style={{ color: 'rgba(0,0,0,.45)' }}>原承租人：</span>{t.priorityTenant}</span>
          )}
          <span>
            <span style={{ color: 'rgba(0,0,0,.45)' }}>系统推荐{isAuction ? '竞价' : '开标'}结果：</span>
            {quotes.length ? <Tag color="success">成交</Tag> : <Tag color="error">流标</Tag>}
          </span>
          <span><span style={{ color: 'rgba(0,0,0,.45)' }}>系统推荐成交竞买方：</span>{quotes[0]?.buyer || '--'}</span>
        </div>
      </div>

      {/* 组织形式与委托流转（REQ-75）：2026-11-12 用户裁决取消「演示切换」按钮，
          保留组织形式 / 委托方信息与流程提示；流程初始固定「执行方·待提交」，
          点「提交给委托方确认」后转「委托方·待确认」，底部按钮仍按状态显隐 */}
      <div
        style={{
          background: '#FAFBFC', border: '1px solid #f0f0f0', borderRadius: 8,
          padding: '12px 20px', marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 13 }}>
            <span style={{ color: 'rgba(0,0,0,.45)' }}>组织形式：</span>
            {isSelf ? '自主组织' : '委托代理机构'}
          </span>
          {!isSelf && (
            <>
              <span style={{ fontSize: 13 }}>
                <span style={{ color: 'rgba(0,0,0,.45)' }}>委托方：</span>两江新区国有资产经营管理有限公司
              </span>
              <span style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginLeft: 8 }}>
                当前环节：{published ? '已发布结果公告' : flow === 'agent' ? '执行方·待提交' : '委托方·待确认'}
              </span>
            </>
          )}
        </div>
        {!isSelf && (
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 8 }}>
            {published ? PUBLISHED_TIP : FLOW_TIP[flow]}
          </div>
        )}
      </div>

      {/* 两步流程指示 */}
      <div
        style={{
          display: 'flex', alignItems: 'center', gap: 10, background: '#fff',
          border: '1px solid #f0f0f0', borderRadius: 8, padding: '14px 20px', marginBottom: 16,
        }}
      >
        <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: step === 1 ? '#1677ff' : 'rgba(0,0,0,.45)', fontWeight: step === 1 ? 500 : undefined }}>
          <span
            style={{
              width: 20, height: 20, borderRadius: '50%', fontSize: 11, display: 'inline-flex',
              alignItems: 'center', justifyContent: 'center',
              background: step === 1 ? '#1677ff' : '#f0f0f0', color: step === 1 ? '#fff' : 'rgba(0,0,0,.45)',
            }}
          >
            1
          </span>
          确定{isAuction ? '竞价' : '开标'}结果
        </span>
        {/* 变更模式为单步动作（发布结果变更公告即提交），不再显示第②步「成交结果说明」 */}
        {!published && (
          <>
            <span style={{ color: '#C9D2E0' }}>→</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: step === 2 ? '#1677ff' : 'rgba(0,0,0,.45)', fontWeight: step === 2 ? 500 : undefined }}>
              <span
                style={{
                  width: 20, height: 20, borderRadius: '50%', fontSize: 11, display: 'inline-flex',
                  alignItems: 'center', justifyContent: 'center',
                  background: step === 2 ? '#1677ff' : '#f0f0f0', color: step === 2 ? '#fff' : 'rgba(0,0,0,.45)',
                }}
              >
                2
              </span>
              成交结果说明
            </span>
          </>
        )}
        <span style={{ marginLeft: 'auto', fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
          {published
            ? '变更模式：改选后点「发布结果变更公告」提交变更并进入变更公告页'
            : '当前：第 ' + (step === 1 ? '①' : '②') + ' 步 · ' + (step === 1 ? '确定' + confirmText : '成交结果说明')}
        </span>
      </div>

      {/* 第①步：确定开标结果 */}
      {step === 1 && (
        <>
          {/* 自动定标（2026-11-24 用户裁决）：非长期挂网且参与人数不足，系统已自动完成定标 */}
          {stored?.autoDone && (
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 16 }}
              message="该标的参与人数不足且非长期挂网，已由系统自动完成定标（流标），无需人工确认。"
            />
          )}
          {/* REQ-V4-14.1（A-1）：参与人数不足 → 系统自动废标，标的状态置「待发布结果公告」 */}
          {!failDisabled && !stored?.autoDone && (
            <Alert
              type="error"
              showIcon
              style={{ marginBottom: 16 }}
              message={
                <span>
                  参与人数不足（{countLabel} {count} 家 &lt; 要求最少 {min} 家）：系统已<b>自动废标</b>，标的状态置为「待发布结果公告」；
                  后续可在结果公告发布页勾选不显示参与人数（C-51）。
                </span>
              }
            />
          )}
          <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 16 }}>
            <div
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '12px 16px', borderBottom: '1px solid #f0f0f0',
              }}
            >
              <b>{isAuction ? '竞价结果选择' : '开标结果选择'}</b>
              <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
                流标仅在{countLabel}少于项目要求最少数量时可选
              </span>
            </div>
            <div style={{ padding: 16 }}>
              <Radio.Group
                value={res}
                onChange={(e) => setRes(e.target.value as 'reject' | 'fail' | 'win')}
              >
                {/* 参与人数不足：仅可选流标（废标 / 成交禁用）；人数充足：流标禁用 */}
                <Radio value="reject" disabled={!failDisabled}>废标</Radio>
                <span title={countTitle} style={{ opacity: failDisabled ? 0.55 : undefined }}>
                  <Radio value="fail" disabled={failDisabled}>流标</Radio>
                </span>
                <Radio value="win" disabled={!failDisabled}>成交</Radio>
              </Radio.Group>

              {/* 流标说明 */}
              {res === 'fail' && (
                <div style={{ marginTop: 18 }}>
                  <div style={{ fontSize: 13, marginBottom: 6 }}>
                    <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>流标说明
                  </div>
                  {/* 流标类型选项（2026-11-12 用户裁决）：在线公开竞价＝报名竞买方数量不满足项目需求；
                      一次性报价 / 综合评分＝报价竞买方数量不满足项目需求（仅一项，固定口径） */}
                  <Select style={{ width: 520 }} value={rules.failReason(view.bidMode)}
                    options={[rules.failReason(view.bidMode)].map((s) => ({ value: s, label: s }))} />
                </div>
              )}

              {/* 废标说明 */}
              {res === 'reject' && (
                <div style={{ marginTop: 18 }}>
                  <div style={{ fontSize: 13, marginBottom: 6 }}>
                    <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>废标类型
                  </div>
                  <Select
                    style={{ width: 520 }}
                    value={fbType}
                    onChange={(v) => setFbType(v as 'perf' | 'other')}
                    options={[
                      { value: 'perf', label: '竞买方未履约' },
                      { value: 'other', label: '其他' },
                    ]}
                  />
                  {fbType === 'perf' && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ fontSize: 13, marginBottom: 6 }}>
                        <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>未履约说明上传
                      </div>
                      {attachmentRemoved ? (
                        <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>（已移除附件，请重新上传）</div>
                      ) : (
                        <div
                          style={{
                            display: 'flex', gap: 8, alignItems: 'center', fontSize: 13,
                            background: '#f5f6f8', borderRadius: 6, padding: '8px 14px', width: 520,
                          }}
                        >
                          📄 未履约说明-盖章件.pdf
                          <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12 }}>560 KB</span>
                          <a style={{ fontSize: 13 }} onClick={() => { setAttachmentRemoved(true); message.success('附件已删除'); }}>
                            删除
                          </a>
                        </div>
                      )}
                      <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 6, width: 520 }}>
                        上传文件，最大不能超过 50M，格式仅限 wps / doc / docx / xls / xlsx / ppt / pptx / txt / rar / zip / png / jpg / jpeg / pdf。
                      </div>
                    </div>
                  )}
                  {fbType === 'other' && (
                    <div style={{ marginTop: 14 }}>
                      <div style={{ fontSize: 13, marginBottom: 6 }}>
                        <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>废标说明
                      </div>
                      <TextArea
                        rows={4}
                        value={descText}
                        onChange={(e) => setDescText(e.target.value)}
                        placeholder="请输入废标说明（最多2000字）"
                        style={{ width: 520 }}
                      />
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* 选择成交竞买方 */}
          {res === 'win' && (
            <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 16 }}>
              <div
                style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '12px 16px', borderBottom: '1px solid #f0f0f0',
                }}
              >
                <b>选择成交竞买方</b>
                <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>默认选中系统推荐；可改选，改选后须核对理由</span>
              </div>
              <div style={{ padding: 16 }}>
                <Alert
                  type="info"
                  showIcon
                  style={{ marginBottom: 16 }}
                  message="推荐竞买方排名，排序优先级为：竞买方报价金额更高；当出现相同最高报价时，原承租人优先。"
                />
                <Table
                  rowKey="id"
                  size="middle"
                  pagination={false}
                  dataSource={quotes}
                  columns={[
                    {
                      title: '选择',
                      key: 'pick',
                      width: 60,
                      render: (_: unknown, __: OpenQuote, i: number) => (
                        <Radio checked={winIdx === i} onChange={() => setWinIdx(i)} />
                      ),
                    },
                    { title: '推荐排名', key: 'rank', width: 80, render: (_: unknown, __: OpenQuote, i: number) => <b>{i + 1}</b> },
                    {
                      title: '报价竞买方',
                      key: 'buyer',
                      render: (_: unknown, q: OpenQuote) => (
                        <span>
                          {q.buyer} <Tag>{q.kind}</Tag>
                          {t.priorityRight && q.buyer === t.priorityTenant && (
                            <span
                              style={{
                                display: 'inline-flex', alignItems: 'center', marginLeft: 5,
                                padding: '1px 8px', borderRadius: 4, background: '#F1EDFF', color: '#5A3FD6', fontSize: 12,
                              }}
                            >
                              原承租人
                            </span>
                          )}
                          {q.pass === false && <Tag color="error" style={{ marginLeft: 5 }}>评审未通过</Tag>}
                        </span>
                      ),
                    },
                    { title: '竞买方报价' + (view.flowMode === 'lease' ? '（元 / 月）' : '（元）'), key: 'amt', width: 140, render: (_: unknown, q: OpenQuote) => money(q.amt) },
                    { title: '报价时间', dataIndex: 'time', width: 160 },
                    { title: '联系人', dataIndex: 'contact', width: 110 },
                    { title: '联系电话', dataIndex: 'phone', width: 130 },
                    {
                      title: '操作',
                      key: 'op',
                      width: 80,
                      render: (_: unknown, r: OpenQuote) => (
                        <a style={{ color: '#1677ff' }} onClick={() => setQuoteDetail(r)}>
                          查看
                        </a>
                      ),
                    },
                  ]}
                />
                {prioShow && (
                  <div style={{ marginTop: 16 }}>
                    <Checkbox checked={prioChk} onChange={(e) => setPrioChk(e.target.checked)}>
                      成交方与原承租人「{t.priorityTenant}」匹配，已人工确认（isPriorityWinner）
                    </Checkbox>
                    <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>
                      因名称匹配不可靠（尤其手动录入无人员 / 单位 ID），优先权标记<b>须人工确认</b>后方可提交定标。
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* 第②步：成交结果说明 */}
      {step === 2 && (
        <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 16 }}>
          <div style={{ padding: '12px 16px', borderBottom: '1px solid #f0f0f0' }}>
            <b>成交结果说明编辑</b>
          </div>
          <div style={{ padding: 16 }}>
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message="请您对竞买方成交及未成交理由进行编辑，理由将展示给竞买方。"
            />
            <Table
              rowKey="id"
              size="middle"
              pagination={false}
              dataSource={quotes}
              columns={[
                { title: '推荐排名', key: 'rank', width: 80, render: (_: unknown, __: OpenQuote, i: number) => <b>{i + 1}</b> },
                {
                  title: '报价竞买方',
                  key: 'buyer',
                  render: (_: unknown, q: OpenQuote) => (
                    <span>
                      {q.buyer}
                      {q.pass === false && <Tag color="error" style={{ marginLeft: 5 }}>评审未通过</Tag>}
                    </span>
                  ),
                },
                { title: '竞买方报价' + (view.flowMode === 'lease' ? '（元 / 月）' : '（元）'), key: 'amt', width: 140, render: (_: unknown, q: OpenQuote) => money(q.amt) },
                {
                  title: '是否成交',
                  key: 'win',
                  width: 100,
                  render: (_: unknown, __: OpenQuote, i: number) =>
                    i === winIdx ? <Tag color="success">成交</Tag> : <Tag color="error">未成交</Tag>,
                },
                {
                  title: '成交 / 未成交理由',
                  key: 'reason',
                  render: (_: unknown, q: OpenQuote, i: number) => (
                    <>
                      <Select
                        style={{ width: 380 }}
                        value={reasonOf(q, i)}
                        options={(i === winIdx ? WIN_REASONS : LOSE_REASONS).map((s) => ({ value: s, label: s }))}
                        onChange={(v) => setReasons({ ...reasons, [q.id]: v })}
                      />
                      {needManual(q) && (
                        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>
                          排名在成交竞买方之前的未成交竞买方，理由<b>留空须人工填写</b>。
                        </div>
                      )}
                    </>
                  ),
                },
              ]}
            />
            <div style={{ marginTop: 16 }}>
              <Checkbox checked={smsChk} onChange={(e) => setSmsChk(e.target.checked)}>
                短信通知成交竞买方把相关资质原件送来审验
              </Checkbox>
            </div>
          </div>
        </div>
      )}

      {/* 底部操作：按数据情况显隐（2026-11-11 用户裁决） */}
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12 }}>
        {view.evalOn && (
          <Button size="large" onClick={() => navigate('/admin/review-target?no=' + no + '&t=' + view.idx)}>
            返回评审室
          </Button>
        )}
        {stored && !editing ? (
          <>
            <Button size="large" onClick={() => openTab('/admin/print-deal-result?no=' + no)}>打印成交结果</Button>
            {/* 已发布结果公告（2026-11-12 用户裁决）：底部仅 打印成交结果 + 发布结果变更公告
                （变更动作由列表入口进入变更模式；变更公告按最新结果公示，对齐老系统） */}
            {published ? (
              <Button type="primary" size="large" onClick={() => navigate('/admin/result-notice?no=' + no + '&t=' + view.idx + '&change=1')}>
                发布结果变更公告
              </Button>
            ) : (
              <>
                {/* 委托流转门控（REQ-75，2026-11-12 用户裁决）：委托项目执行方环节仅可提交委托方确认；
                    发布结果公告属委托方终局决策，委托方环节才出现。
                    自主组织（isSelf）无委托环节，结果确认后直接出现发布 */}
                {!isSelf && flow === 'agent' ? (
                  <Button type="primary" size="large" onClick={submitToClient}>提交给委托方确认</Button>
                ) : (
                  <Button type="primary" size="large" onClick={openFinal}>完成确认</Button>
                )}
              </>
            )}
          </>
        ) : (
          <>
            {/* 变更成交结果模式（2026-11-12 用户裁决·二次）：底部＝打印成交结果 + 发布结果变更公告；
                「发布结果变更公告」就是本页的提交动作（落库变更 + 作废重建通知书 + 进变更公告页），
                恒可点，不另设「下一步 / 提交开标结果」 */}
            {published ? (
              <>
                <Button size="large" onClick={() => openTab('/admin/print-deal-result?no=' + no)}>打印成交结果</Button>
                <Button type="primary" size="large" onClick={publishChange}>发布结果变更公告</Button>
              </>
            ) : (
              <>
                {step === 2 && <Button size="large" onClick={() => toStep(1)}>重新选择成交竞买方</Button>}
                <Button type="primary" size="large" onClick={mainAction}>
                  {step === 2 || res !== 'win' ? '提交' + confirmText : '下一步'}
                </Button>
              </>
            )}
          </>
        )}
      </div>

      {/* 提交二次确认 */}
      <Modal
        open={submitOpen}
        title="确认"
        onCancel={() => setSubmitOpen(false)}
        onOk={doSubmit}
        okText="确定"
        cancelText="取消"
      >
        <div style={{ lineHeight: '22px' }}>
          {isAuction
            ? '确认提交竞价结果？（在未发布结果公告前，您均可通过"修改竞价结果"修改竞价结果）'
            : '确认提交开标结果？（在未发布结果公告前，您均可通过"修改开标结果"修改开标结果）'}
        </div>
      </Modal>

      {/* 完成确认引导弹框（2026-11-24 用户裁决）：只提交确认结果不发公告——
          组内还有待确认标的 → 引导逐个确认；全部确认完成 → 引导发布项目级结果公告 */}
      <Modal
        open={finalOpen}
        title={finalNext ? '继续确认下一标的' : '结果确认完成'}
        onCancel={() => setFinalOpen(false)}
        onOk={confirmFinal}
        okText={finalNext ? '去确认' : '发布结果公告'}
        cancelText={finalNext ? '稍后处理' : '稍后发布'}
      >
        <div style={{ lineHeight: '22px' }}>
          {finalNext ? (
            <>当前标的确认结果已提交。项目下还有待确认标的：是否进行「<b>{finalNext.name}</b>」标的的{confirmText}确认？</>
          ) : (
            <>当前项目的所有标的都已进行结果确认，是否发布结果公告？</>
          )}
        </div>
      </Modal>

      {/* 报价详情 */}
      <Modal
        open={!!quoteDetail}
        title="报价详情"
        onCancel={() => setQuoteDetail(null)}
        footer={<Button onClick={() => setQuoteDetail(null)}>关闭</Button>}
      >
        {quoteDetail && (
          <div style={{ fontSize: 13, lineHeight: '28px' }}>
            <div>竞买号：{quoteDetail.id}</div>
            <div>
              竞买方：{quoteDetail.buyer} <Tag>{quoteDetail.kind}</Tag>
            </div>
            <div>联系人：{quoteDetail.contact}　联系电话：{quoteDetail.phone}</div>
            <div>报价金额：<b>{money(quoteDetail.amt)}</b></div>
            <div>报价时间：{quoteDetail.time}</div>
            <div>
              评审结论：{quoteDetail.pass === null ? '—' : quoteDetail.pass ? '通过' : '未通过'}
            </div>
          </div>
        )}
      </Modal>
    </PageWrap>
  );
}

