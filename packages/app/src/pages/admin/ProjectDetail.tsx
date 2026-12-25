/* =========================================================
   标的详情（V4 REQ-V4-11：原项目详情页，只展示当前标的相关信息）
   入口：标的列表携带 ?no=<标的编号>（D-3：?no= 体系切换为标的编号；
   兼容 ?p=<批次下标>&i=<标的序号> 直访）
   - 头部（标的名称 / 编号 / 项目编号 / 状态 / 操作组 / 步骤条）按标的与分组状态派生
   - 标的信息（合并原「标的信息」与「标的详情」，去重字段）/
     报名列表·报价列表（2026-11-11 用户裁决：取消独立详情页，整合进本页，
     分页表格 + 「详情」按钮抽屉；在线竞价开标后在报名列表显示最终报价）/
     公告列表（batches.relatedNotices 按标的）/ 流转记录
   ========================================================= */

import React, { useState } from 'react';
import { Button, Drawer, Table, Tag, Timeline, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap, StatusTag } from '../../ui';
import { go, openTab } from '../../nav';
import { batch, batches, canCancelLongTerm, cancelLongTerm, delayNotices, openResults, rules, useStoreVersion } from '../../domain';
import type { Target, TargetView } from '../../domain';
import { findTargetRow } from './project-rows';
import { STATUS_META } from './Registration';
import {
  FieldGrid,
  FileBar,
  MaterialBar,
  money,
  quoteBuyers,
  SignupDetailBody,
  signupDetails,
} from './bid-detail-shared';
import type { QuoteBuyerDetail, SignupDetail } from './bid-detail-shared';

const STATUS_COLOR: Record<string, string> = {
  process: 'processing', wait: 'orange', success: 'success', cancel: 'error',
};

/** 竞价 / 报价尚未开始的行状态（用于标的展示状态降级，与步骤数无关） */
const BID_NOT_STARTED = new Set(['暂存', '退回', '作废', '待发布需求公告', '已发布需求公告', '报名待审核', '待竞价']);

/** 明细区不展示的行状态：暂存与未发布公告无名单可看，作废标的终止 */
const RECORD_HIDDEN = new Set(['暂存', '待发布需求公告', '作废']);

/** 分组状态 → 详情页操作组（2026-11-11 用户裁决：评审 / 确定开标结果直达单标的页） */
const OPS_BY_STATUS: Record<string, string[]> = {
  已发布需求公告: ['补遗', '取消公告', '资格审核', '流转记录'],
  报名待审核: ['资格审核', '补遗', '流转记录'],
  竞价中: ['补遗', '流转记录'],
  /* 在线竞价定标环节（2026-11-12 用户裁决）：无评审环节，定标文案按竞价方式派生（§13.4 第 8 条） */
  待确认竞价结果: ['确定竞价结果', '流转记录'],
  待确认开标结果: ['进入评审', '确定开标结果', '流转记录'],
  待发布结果: ['进入评审', '确定开标结果', '流转记录'],
  已发布结果公告: ['流转记录', '打印执行证明报告'],
  竞拍结束: ['流转记录', '重新发起'],
  作废: ['重新发起'],
};

const OP_MAP: Record<string, string> = {
  补遗: '/admin/addendum',
  更正: '/admin/addendum',
  延期: '/admin/addendum',
  取消: '/admin/addendum',
  取消公告: '/admin/addendum',
  资格审核: '/admin/registration',
  进入评审: '/admin/review-target',
  确定开标结果: '/admin/open-result',
  确定竞价结果: '/admin/open-result',
  重新发起: '/admin/fill-information?copy=1',
};
const OP_ADD_TYPE: Record<string, string> = { 补遗: 'fix', 更正: 'fix', 延期: 'late', 取消: 'cancel', 取消公告: 'cancel' };

/* 需要标的上下文的目标页：跳转时补 ?no=<标的编号>&t=<标的下标> */
const TARGET_SCOPED = new Set([
  '/admin/addendum',
  '/admin/registration',
  '/admin/open-result',
  '/admin/result-notice',
  '/admin/review-target',
]);

function Block({ title, extra, children }: { title: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, marginBottom: 20 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '12px 16px', borderBottom: '1px solid #f0f0f0' }}>
        <b>{title}</b>
        <div>{extra}</div>
      </div>
      <div style={{ padding: 16 }}>{children}</div>
    </div>
  );
}

/* 子区块小标题：对应公告编辑页分区（2026-11-12 用户裁决：详情页按编辑页分区呈现） */
function SubTitle({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '18px 0 12px', fontSize: 14, fontWeight: 600, ...style }}>
      <span style={{ width: 3, height: 14, background: '#1890ff', borderRadius: 2 }} />
      {children}
    </div>
  );
}

/* 字段网格：条目＝[标签, 值, 占列数?]，null 条目过滤掉；
   默认一行 4 个、长值在格内换行（2026-11-12 用户裁决）；第三项仅供个别字段需要跨列时使用 */
type KV = [string, React.ReactNode, number?];
function KVGrid({ items, cols = 3, style }: { items: (KV | null)[]; cols?: number; style?: React.CSSProperties }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gap: '12px 24px', fontSize: 13, ...style }}>
      {items.filter(Boolean).map((it) => {
        const [k, val, span] = it as KV;
        return (
          <div key={k} style={span ? { gridColumn: 'span ' + Math.min(span, cols) } : undefined}>
            <div style={{ color: 'rgba(0,0,0,.45)' }}>{k}</div>
            <div style={{ lineHeight: '20px', wordBreak: 'break-word' }}>{val}</div>
          </div>
        );
      })}
    </div>
  );
}

export function ProjectDetailPage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  useStoreVersion();

  /* 被点击的标的行（?no=标的编号）；直访回退 ?p=批次下标 + ?i=标的序号 */
  const tr = findTargetRow(sp.get('no'));
  const list = batches.list();
  const gIdx = tr
    ? tr.g.pIdx
    : Math.min(Math.max(Number(sp.get('p') || 0), 0), list.length - 1);
  const p = list[gIdx] || list[0];
  const tIdx = tr ? tr.tIdx : 0;
  const row = tr?.g;

  /* 标的视图（V4：详情页只承载当前标的，REQ-V4-11） */
  const v: TargetView = batch.view(tIdx, gIdx);
  const PT = v.terms.party;

  /* 展示状态：分组状态优先（演示行口径），缺省按标的展示状态派生 */
  const stText = row?.status || v.statusText;
  const stColor = row ? STATUS_COLOR[row.statusCls] : v.status === 'ended' ? 'success' : v.status === 'process' ? 'processing' : 'orange';

  /* 步骤条：按标的竞价方式 × 是否启用评审派生 */
  const bidMode = row?.bid ? rules.modeOfText(row.bid) : v.bidMode;
  const evalOn = rules.showEval(bidMode) && (rules.evalLocked(bidMode) || v.evalOn);
  const steps = rules.flowSteps(bidMode, evalOn, v.flowMode);
  const stepDone = row ? rules.flowStepDone(bidMode, evalOn, row.status, v.flowMode) : v.status === 'ended' ? steps.length : 2;
  const opsBase = (row ? OPS_BY_STATUS[row.status] || ['流转记录'] : ['补遗', '取消公告', '资格审核', '流转记录'])
    .filter((label) => label !== '进入评审室' || evalOn);
  /* 2026-12-21 C-101：仅满足「一次报价启用自动延期且无人报价」或「倒计时竞价报名进行中且无人报名」时显示取消长期挂网 */
  const ops = canCancelLongTerm(gIdx, tIdx).ok ? [...opsBase, '取消长期挂网'] : opsBase;

  /* 开标门控：开标后才可查看报价明细（用户口径 2026-11-11，关联 REQ-128） */
  const isAuction = bidMode === 'auction';
  const bidOpened = row ? !BID_NOT_STARTED.has(row.status) && row.status !== '竞价中' : v.status === 'ended';

  /* 报名 / 报价明细（2026-11-11 用户裁决：取消报价详情 / 报名详情独立页，整合进本页）
     报名列表＝在线竞价且已发布公告；报价列表＝其余竞价方式且开标后；
     在线竞价开标后在报名列表直接显示最终报价 */
  const showSignup = isAuction && (!row || !RECORD_HIDDEN.has(row.status));
  const showQuoteList = !isAuction && bidOpened;
  const signups = showSignup ? signupDetails(v) : [];
  const buyers = bidOpened ? quoteBuyers(gIdx, v) : [];
  /* 演示数据按序对齐（报名池与报价池非同源；接真实后端后按竞租方/竞买方 ID 关联） */
  const buyerAt = (i: number) => buyers[i];

  /* 详情抽屉（2026-11-11 用户裁决：报名 / 报价明细由展开行改为「详情」按钮 + 右侧抽屉，
     抽屉完整保留原展开行明细，仅做排版分区） */
  const [detail, setDetail] = useState<{ kind: 'signup' | 'quote'; idx: number } | null>(null);

  /* 抽屉正文：报名明细（2026-11-12 用户裁决：与资格审核页共用 SignupDetailBody；
     出价记录为本页专属，经 extra 注入） */
  const signupBody = (s: SignupDetail, i: number) => (
    <SignupDetailBody
      s={s}
      extra={
        bidOpened && buyerAt(i) && buyerAt(i).bids.length > 0 ? (
          <div style={{ marginTop: 16 }}>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>出价记录</div>
            <Table
              rowKey="no"
              size="small"
              pagination={false}
              dataSource={buyerAt(i).bids.slice().sort((x, y) => (x.time < y.time ? 1 : -1))}
              columns={[
                { title: '竞买号', dataIndex: 'no', width: 160 },
                {
                  title: '报价金额' + (v.flowMode === 'lease' ? '（月租金）' : ''),
                  dataIndex: 'amt',
                  width: 200,
                  render: (a: number) => money(a) + v.recordUnit,
                },
                { title: '出价时间', dataIndex: 'time' },
              ]}
            />
          </div>
        ) : undefined
      }
    />
  );

  /* 抽屉正文：报价明细（联系人 / 资格文件 / 响应文件 / 出价记录） */
  const buyerBody = (b: QuoteBuyerDetail) => (
    <>
      {/* 2026-11-12 用户裁决：报价详情字段区纵向排列，一行一条 */}
      <FieldGrid
        cols={1}
        items={[
          { label: '竞买号', value: b.bids[0]?.no || '—' },
          { label: '联系人', value: b.contact || '—' },
          { label: '联系电话', value: b.phone || '—' },
          { label: '紧急联系电话', value: b.linkTels },
          { label: '报价时间', value: b.at },
          { label: '出价次数', value: b.bids.length + ' 次' },
          { label: '评审结论', value: b.pass === null ? '—' : b.pass ? '通过' : '未通过' },
        ]}
      />
      {/* 2026-11-12 用户裁决：资格文件附件与响应文件纵向分块，不并排 */}
      <div style={{ marginTop: 16 }}>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>{PT}资格文件附件（材料名称 · 文件名）</div>
        <MaterialBar kind={b.kind} files={b.requalFiles} empty={`受托方无${PT}必传资格要求`} />
      </div>
      <div style={{ marginTop: 16 }}>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>响应文件</div>
        <FileBar files={b.responseFiles} empty={v.responseRequired ? '暂无附件' : '受托方无响应文件要求'} />
      </div>
      {b.bids.length > 1 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>出价记录</div>
          <Table
            rowKey="no"
            size="small"
            pagination={false}
            dataSource={b.bids.slice().sort((x, y) => (x.time < y.time ? 1 : -1))}
            columns={[
              { title: '竞买号', dataIndex: 'no', width: 160 },
              {
                title: '报价金额' + (v.flowMode === 'lease' ? '（月租金）' : ''),
                dataIndex: 'amt',
                width: 200,
                render: (a: number) => money(a) + v.recordUnit,
              },
              { title: '出价时间', dataIndex: 'time' },
            ]}
          />
        </div>
      )}
    </>
  );

  const onOp = (label: string) => {
    if (label === '流转记录') {
      document.querySelector('[data-sect="flow"]')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    /* 2026-12-21 C-101：取消长期挂网——终止自动延期 / 报名倒计时，结果按废标（报价类）/ 流标（竞价类）出具，
       并进入该标的结果公告发布页（目标粒度） */
    if (label === '取消长期挂网') {
      const res = cancelLongTerm(gIdx, tIdx);
      if (!res) {
        message.warning('当前标的不满足取消长期挂网条件');
        return;
      }
      message.success(
        res.status === '流标'
          ? '已取消长期挂网：报名倒计时已终止，按流标处理，正在进入结果公告发布页'
          : '已取消长期挂网：自动延期已终止，按废标处理，正在进入结果公告发布页',
      );
      /* 结果公告发布页属于流程页：按既有跳转口径在当前页内进入 */
      go(navigate, '/admin/result-notice?no=' + v.code + '&scope=target&lock=target');
      return;
    }
    const url = OP_MAP[label];
    if (!url) return;
    const q: string[] = [];
    if (TARGET_SCOPED.has(url)) q.push('no=' + v.code, 't=' + tIdx);
    if (url === '/admin/addendum') {
      const tp = OP_ADD_TYPE[label];
      if (tp) q.push('type=' + tp);
      q.push('from=target');
    }
    go(navigate, q.length ? url + '?' + q.join('&') : url);
  };

  /* 该标的的公告（挂牌 / 变更 / 结果，按标的维度，D-4） */
  const relNotices = batches.relatedNotices(gIdx, tIdx);

  /* 标的原始数据（子区块需读 TargetPanel / TradePanel 全量设置；2026-11-12 用户裁决：公告编辑页设置的内容全部展示） */
  const raw: Target = p.targets[tIdx];
  /* 2026-12-21 C-100：自动延期公告轮次数据（每轮留存，公告列表仅展示最近一次） */
  const delayLog = delayNotices.list(gIdx, tIdx);
  const isLease = v.flowMode === 'lease';
  const leaseTotal = isLease && v.monthRent ? v.monthRent * v.leaseMonths : 0;
  const escMode = raw.escalationMode || 'none';
  const escUnit = escMode === 'year' ? '年' : '月';
  const escText =
    escMode === 'none'
      ? '不递增'
      : '按' + escUnit + '递增 · 第 ' + (raw.escalationStart || '—') + ' ' + escUnit + '起，每 ' + (raw.escalationCycle || '—') + ' ' + escUnit + ' 递增 ' + (raw.escalationRate || '—') + '%';
  const freeRentS = Number(raw.freeRentStart) || 0;
  const freeRentE = Number(raw.freeRentEnd) || 0;
  const limitUnit = v.pricingMode === 'perAreaMonth' ? ' 元/月' : ' 元/平方米/月';
  const limitRaw = Number(raw.stockLimit) || 0;

  return (
    <PageWrap title={v.name}>
      {/* 1 头部：标的名称 / 编号 / 项目编号 / 状态 / 操作组 / 步骤条 */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16, marginBottom: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            {/* 2026-12-24：标的详情顶部展示批次级项目名称 · 项目号（D-29/C-104 口径同步管理端） */}
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>
              {[p?.projectName, v.groupNo].filter(Boolean).join(' · ')}
            </div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>{v.name}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>标的编号 {v.code}</span>
              <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>分组编号 {v.groupNo || '—'}</span>
              <Tag>{v.flowText}</Tag>
              <Tag>{v.bidText}</Tag>
              {v.city && <Tag>{v.city}</Tag>}
              <Tag color={stColor}>{stText}</Tag>
              {v.longTermCancelled && <Tag>取消长期挂网</Tag>}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {ops.map((label, i) =>
              label === '打印执行证明报告' ? (
                <Button key={i} onClick={() => window.open('#/admin/exec-proof-report?no=' + v.code, '_blank')}>
                  {label}
                </Button>
              ) : (
                <Button key={i} danger={label === '取消长期挂网'} onClick={() => onOp(label)}>
                  {label}
                </Button>
              ),
            )}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 24, marginTop: 16, fontSize: 13, flexWrap: 'wrap' }}>
          {steps.map((label, i) => {
            const done = i < stepDone;
            return (
              <span key={label} style={{ display: 'flex', alignItems: 'center', gap: 6, color: done ? '#1890ff' : 'rgba(0,0,0,.45)' }}>
                <span
                  style={{
                    display: 'inline-flex', width: 22, height: 22, borderRadius: '50%', fontSize: 12,
                    alignItems: 'center', justifyContent: 'center',
                    background: done ? '#1890ff' : '#f0f0f0', color: done ? '#fff' : 'rgba(0,0,0,.45)',
                  }}
                >
                  {done ? '✓' : i + 1}
                </span>
                {label}
              </span>
            );
          })}
        </div>
      </div>

      {/* 2 标的详情（原「标的信息」块；2026-11-12 用户裁决：拆分为 基础信息（批次级）/ 标的信息（标的级），
          其余分区与发布页一一对应——竞价方式 / 时间设置 / 成交规则 / 租赁设置 / 价格与保证金 / 竞买要求 /
          相关附件，页头已展示的编号 / 区域不重复） */}
      <Block title="标的详情">
        {/* 2.1 基础信息（批次级，对应编辑页「基础信息」区；联系人三项与收付款账户用编辑页默认演示值兜底） */}
        <SubTitle style={{ marginTop: 0 }}>基础信息</SubTitle>
        <KVGrid
          cols={4}
          items={[
            ['流转方式', v.flowText],
            ['受托方', v.execOrg],
            ['是否与' + v.terms.lessor + '一致', p.sameAsLessor === false ? '否' : '是'],
            ...(p.sameAsLessor === false ? ([[v.terms.lessor, v.lessor]] as KV[]) : []),
            ['受托方联系人', v.contact || '张明'],
            ['受托方联系座机', p.execContactTel || '023-6385 2210'],
            ['受托方联系手机号', p.execContactPhone || '138 8300 1021'],
            ...(p.agentOrg ? ([['代理机构', p.agentOrg]] as KV[]) : []),
          ]}
        />
        {/* 保证金缴纳方式与收付款账户固定同一行；缴纳方式＝无时不展示账户三项 */}
        <KVGrid
          style={{ marginTop: 12 }}
          cols={4}
          items={[
            [v.terms.deposit + '缴纳方式', v.depositWay],
            ...(v.depositRequired
              ? ([
                  ['开户行', p.depositBank || '中国工商银行重庆解放碑支行'],
                  ['账户名', p.depositAccountName || '重庆市渝中区机关事务管理局'],
                  ['账号', p.depositAccountNo || '3100 0213 0920 0045 678'],
                ] as KV[])
              : []),
          ]}
        />

        {/* 2.2 标的信息（标的级，对应编辑页「标的基本信息」分区；标的编号 / 项目编号页头已展示） */}
        <SubTitle>标的信息</SubTitle>
        <KVGrid
          cols={4}
          items={[
            ['标的名称', v.name],
            ['公告名称', v.noticeName],
            ['标的类别', v.category],
            ['面积', v.area ? v.area + ' ㎡' : '—'],
            ['所在地', [raw.province, raw.city, raw.district].filter(Boolean).join(' ') || '—'],
            ['详细地址', raw.address || '—'],
          ]}
        />
        <div style={{ marginTop: 14, fontSize: 13 }}>
          <div style={{ color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>标的描述：</div>
          <div style={{ lineHeight: '22px' }} dangerouslySetInnerHTML={{ __html: v.descHtml }} />
        </div>

        {/* 2.3 竞价方式（与发布页同分区；竞价模式随竞价方式） */}
        <SubTitle>竞价方式</SubTitle>
        <KVGrid
          cols={4}
          items={[
            ['竞价方式', v.bidText],
            /* 2026-11-26 用户裁决：模式标注用完整文案不用 A/B 简称；固定期限竞价同样按延时周期顺延确定截止时点 */
            ...(isAuction ? ([['竞价模式', raw.auctionSubMode === 'countdown' ? '倒计时竞价（无人参与则长期挂网）' : '固定期限竞价']] as KV[]) : []),
          ]}
        />

        {/* 2.4 时间设置（与发布页同分区：时间字段 + 竞价时长 / 延时周期 / 成交原则 / 成交方式） */}
        <SubTitle>时间设置</SubTitle>
        <KVGrid
          cols={4}
          items={[
            ...(!isAuction
              ? ([
                  ['报价时间模式', v.quoteTimeMode === 'specified_time' ? '指定时间范围内报价' : '公告发布后即可报价'],
                  /* 2026-12-21 C-100：自动延期标的级配置（仅一次报价 / 综合评审） */
                  ['是否启用自动延期', raw.autoDelay ? '是' : '否'],
                  ['延期时间（天）', raw.autoDelay ? String(raw.delayTimeValue ?? '—') : '—'],
                  ...(raw.longTermCancelledAt
                    ? ([['取消长期挂网', raw.longTermCancelledAt + '（自动延期已终止，按废标处理）']] as KV[])
                    : []),
                  ...(delayLog.length
                    ? ([
                        [
                          '自动延期记录',
                          '已自动延期 ' + delayLog.length + ' 轮（每轮公告数据留存，相关公告与门户仅展示最近一次：第 ' +
                            delayLog[delayLog.length - 1].round + ' 轮 +' + delayLog[delayLog.length - 1].days +
                            ' 天，至 ' + delayLog[delayLog.length - 1].to + '）',
                        ],
                      ] as KV[])
                    : []),
                ] as KV[])
              : []),
            ...(row?.times || []).map((t) => [
              t.k + '时间',
              <span key={t.k} style={{ color: t.color, fontWeight: t.strong ? 500 : 400 }}>{t.v}</span>,
            ] as KV),
            ...(isAuction
              ? ([
                  /* 2026-11-26 用户裁决：长期挂网公示报名倒计时 / 资格审核时长；延时周期取标的实设值 */
                  ...(raw.auctionSubMode === 'countdown'
                    ? ([
                        ['报名倒计时', (raw.regDuration ?? 24) + ' 小时'],
                        ['资格审核时长', (raw.auditDuration ?? 24) + ' 小时'],
                      ] as KV[])
                    : []),
                  ...(raw.longTermCancelledAt
                    ? ([['取消长期挂网', raw.longTermCancelledAt + '（报名倒计时已终止，按流标处理）']] as KV[])
                    : []),
                  ['竞价时长', (raw.quoteHours ?? 1) + ' 小时 ' + (raw.quoteMinutes ?? 0) + ' 分钟'],
                  ['延时周期', (raw.delayCycle ?? 5) + ' 分钟（竞价结束前一个延时周期内出价则顺延一个延时周期）'],
                  ['成交原则', `至少一人报名一人出价，且满足成交条件；报价最高成为${PT}`],
                  ['成交方式', v.winRule],
                ] as KV[])
              : []),
          ]}
        />

        {/* 2.5 成交规则（仅一次报价 / 综合评审；在线竞价的成交原则·成交方式在时间设置内，与发布页一致） */}
        {!isAuction && (
          <>
            <SubTitle>成交规则</SubTitle>
            <KVGrid
              cols={4}
              items={[
                [`参与且满足要求${PT}（不少于）`, v.minBidders + ' 家'],
                ['响应文件', v.responseRequired ? '是' : '否'],
                ['成交方式', v.winRule],
              ]}
            />
            {v.responseRequired && (
              <div style={{ marginTop: 12, fontSize: 13 }}>
                <div style={{ color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>响应文件要求：</div>
                <div>{v.responseNote || '—'}</div>
              </div>
            )}
          </>
        )}

        {/* 2.6 租赁设置（仅流转方式＝资产租赁，对应编辑页「租赁设置」分区） */}
        {isLease && (
          <>
            <SubTitle>租赁设置</SubTitle>
            <KVGrid
              cols={4}
              items={[
                ['租赁时长', v.leaseMonths + ' 个月'],
                ['免租期', !freeRentS && !freeRentE ? '无' : '前 ' + freeRentS + ' 个月 / 后 ' + freeRentE + ' 个月'],
                ['租金递增', escText],
              ]}
            />
          </>
        )}

        {/* 2.7 价格与保证金（对应编辑页「价格与保证金」分区，按流转方式 × 竞价方式派生字段） */}
        <SubTitle>价格与保证金</SubTitle>
        <KVGrid
          cols={4}
          items={[
            ...(isLease
              ? ([
                  ['月租金计价方式', v.priceModeDesc],
                  ['底价（月租金）', limitRaw ? limitRaw.toLocaleString('zh-CN') + limitUnit : v.priceText],
                  ['底价（总价）', leaseTotal ? money(leaseTotal) + ' 元' : '—'],
                ] as (KV | null)[])
              : isAuction
                ? ([
                    ['底价', v.priceText],
                    ['加价幅度', v.step + ' 元/次'],
                    ['推荐加价幅度', v.price ? Math.round(v.price * 0.001) + ' ~ ' + Math.round(v.price * 0.03) + ' 元' : '—'],
                  ] as (KV | null)[])
                : ([
                    ['底价', v.priceText],
                  ] as (KV | null)[])),
            ...(v.depositRequired ? ([[v.depositName + '金额', v.depositText + ' 元']] as KV[]) : []),
          ]}
        />

        {/* 2.8 竞买要求（对应编辑页「竞买要求」分区，字段顺序一致） */}
        <SubTitle>{PT}要求</SubTitle>
        <KVGrid cols={4} items={[[`${PT}用户类型要求`, v.buyerTypeText]]} />
        <div style={{ marginTop: 12, fontSize: 13 }}>
          <div style={{ color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>其他{PT}要求：</div>
          <div>{v.bidRequirements || '无'}</div>
        </div>
        <div style={{ marginTop: 12, fontSize: 13 }}>
          <div style={{ color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>必传资质上传要求（{PT}报名时须逐项上传）：</div>
          {v.quals.length ? (
            <ol style={{ margin: 0, paddingLeft: 20, lineHeight: '24px' }}>
              {v.quals.map((q, i) => (
                <li key={i}>{q}</li>
              ))}
            </ol>
          ) : (
            <div>无</div>
          )}
        </div>
        <KVGrid style={{ marginTop: 12 }} cols={4} items={[['原承租人优先承租权', v.priority]]} />

        {/* 2.9 相关附件（REQ-V4-04 下沉标的，逐标的独立上传） */}
        <SubTitle>相关附件</SubTitle>
        {(raw.attaches || []).length ? (
          <div style={{ fontSize: 13, lineHeight: '28px' }}>
            {(raw.attaches || []).map(([nm, sz], i) => (
              <div key={i}>
                {nm}　<span style={{ color: 'rgba(0,0,0,.45)' }}>{sz}</span>
              </div>
            ))}
          </div>
        ) : (
          <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>暂无附件</div>
        )}

        <div style={{ marginTop: 14 }}>
          <Button onClick={() => openTab('/portal/target-detail?p=' + v.gIdx + '&i=' + v.idx)}>门户端标的详情</Button>
        </div>
      </Block>

      {/* 3 报名列表（在线竞价；2026-11-11 用户裁决：整合原报名详情页，分页表格 + 「详情」抽屉；
          开标后在列表直接显示最终报价，出价记录放详情抽屉） */}
      {showSignup && (
        <Block
          title={'报名列表（' + signups.length + ' 家）'}
          extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>线上报名 / 资格审核名单{bidOpened ? `；最终报价为该${PT}最高报价` : '；最终报价开标后可见'}</span>}
        >
          <Table
            rowKey="id"
            size="small"
            pagination={{ pageSize: 5, showSizeChanger: false, showTotal: (n) => '共 ' + n + ' 家' }}
            dataSource={signups}
            columns={[
              { title: '序号', key: 'seq', width: 50, render: (_: unknown, __: unknown, i: number) => i + 1 },
              {
                title: `${PT}名称`,
                dataIndex: 'name',
                render: (name: string, s) => (
                  <span>
                    {name} <Tag>{s.kind}</Tag>
                  </span>
                ),
              },
              {
                title: '审核状态',
                dataIndex: 'status',
                width: 110,
                render: (st: keyof typeof STATUS_META) => <Tag color={STATUS_META[st].color}>{STATUS_META[st].text}</Tag>,
              },
              { title: '报名时间', dataIndex: 'time', width: 170 },
              {
                title: '保证金凭证',
                dataIndex: 'depositFiles',
                width: 110,
                render: (files: string[]) => (files.length ? files.length + ' 份' : '—'),
              },
              {
                title: '最终报价' + (v.flowMode === 'lease' ? '（月租金）' : ''),
                key: 'maxAmt',
                width: 170,
                render: (_: unknown, __: unknown, i: number) => {
                  const b = buyerAt(i);
                  if (!bidOpened) return <span style={{ color: 'rgba(0,0,0,.45)' }}>—（开标后可见）</span>;
                  return b ? (
                    <b style={{ color: '#E8730C' }}>{money(b.maxAmt)}{v.recordUnit}</b>
                  ) : (
                    <span style={{ color: 'rgba(0,0,0,.45)' }}>—</span>
                  );
                },
              },
              {
                title: '操作',
                key: 'op',
                width: 70,
                render: (_: unknown, __: unknown, i: number) => (
                  <a onClick={() => setDetail({ kind: 'signup', idx: i })}>详情</a>
                ),
              },
            ]}
          />
        </Block>
      )}

      {/* 4 报价列表（一次报价 / 综合评审；整合原报价详情页，分页表格 + 「详情」抽屉） */}
      {showQuoteList && (
        <Block
          title={'报价列表（' + buyers.length + ' 家）'}
          extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>按最高报价降序</span>}
        >
          <Table
            rowKey="buyer"
            size="small"
            pagination={{ pageSize: 5, showSizeChanger: false, showTotal: (n) => '共 ' + n + ' 家' }}
            dataSource={buyers}
            columns={[
              { title: '序号', key: 'seq', width: 50, render: (_: unknown, __: unknown, i: number) => i + 1 },
              {
                title: `报价${PT}`,
                dataIndex: 'buyer',
                render: (buyer: string, b) => (
                  <span>
                    {buyer} <Tag>{b.kind}</Tag>
                    {b.pass === false && <Tag color="error">评审未通过</Tag>}
                  </span>
                ),
              },
              {
                title: '报价' + (v.flowMode === 'lease' ? '（月租金）' : ''),
                dataIndex: 'maxAmt',
                width: 170,
                render: (a: number) => <b style={{ color: '#E8730C' }}>{money(a)}{v.recordUnit}</b>,
              },
              { title: '报价时间', dataIndex: 'at', width: 170 },
              {
                title: '出价次数',
                key: 'cnt',
                width: 90,
                render: (_: unknown, b) => b.bids.length + ' 次',
              },
              {
                title: '竞买号',
                key: 'qno',
                width: 160,
                render: (_: unknown, b) => b.bids[0]?.no || '—',
              },
              {
                title: '操作',
                key: 'op',
                width: 70,
                render: (_: unknown, __: unknown, i: number) => (
                  <a onClick={() => setDetail({ kind: 'quote', idx: i })}>详情</a>
                ),
              },
            ]}
          />
        </Block>
      )}

      {/* 5 开标与结果（开标后展示；单标的） */}
      {bidOpened && (
        <Block title="开标与结果">
          <Table
            rowKey="no"
            size="small"
            pagination={false}
            dataSource={[{
              no: v.code,
              result: row?.status === '竞拍结束' ? '流拍' : v.statusText,
              max: v.records.length ? '¥ ' + Math.max(...v.records.map((r) => r.amt)).toLocaleString('zh-CN', { minimumFractionDigits: 2 }) + v.recordUnit : '—',
              cnt: v.records.length ? v.records.length + ' 次' : '—',
            }]}
            columns={[
              { title: '标的', key: 't', render: () => v.code + ' ' + v.name },
              {
                title: '结果',
                key: 'r',
                width: 150,
                render: () => (
                  <Tag color={row?.status === '竞拍结束' ? 'error' : v.status === 'ended' ? 'success' : 'default'}>
                    {row?.status === '竞拍结束' ? '流拍' : v.statusText}
                  </Tag>
                ),
              },
              { title: '最高报价' + (v.flowMode === 'lease' ? '（月租金）' : ''), key: 'max', width: 170 },
              { title: '出价次数', key: 'cnt', width: 100 },
            ]}
          />
        </Block>
      )}

      {/* 6 公告列表（按标的维度，D-4：挂牌 / 变更 / 结果公告均挂标的） */}
      <Block title="公告列表">
        {relNotices.length ? (
          relNotices.map((n) => (
            <div key={n.nIdx} style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '12px 0', borderBottom: '1px dashed #f0f0f0' }}>
              <Tag color={n.kind === 'projectResult' ? 'success' : n.kind === 'change' ? 'orange' : 'processing'}>{n.type}</Tag>
              <a onClick={() => openTab('/portal/notice-detail?p=' + gIdx + '&i=' + tIdx + '&n=' + n.nIdx)}>{n.title}</a>
              <span style={{ marginLeft: 'auto', fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{n.date}</span>
            </div>
          ))
        ) : (
          <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>暂无公告。</div>
        )}
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 12 }}>
          公告链接在<b>新窗口</b>打开门户端公告详情；一次报价启用自动延期后，报价截止人数不足自动发布延期公告（标题带 <code>[延期]</code> 前缀）；每轮延期公告数据留存，相关公告与门户仅展示最近一次；在线竞价不提供自动延期，倒计时模式无人报名可执行「取消长期挂网」。
        </div>
      </Block>

      {/* 7 流转记录 */}
      <div data-sect="flow">
        <Block title="流转记录" extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>标的状态变更时间线</span>}>
          <Timeline>
            <Timeline.Item>
              <div>
                <b>{stText}</b>　<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{row?.times?.[0]?.v || p.publishTime}</span>
                <div style={{ fontSize: 12, color: 'rgba(0,0,0,.55)' }}>
                  操作人：{v.contact || '—'}　|　标的编号 {v.code}　|　{v.noticeName}
                </div>
              </div>
            </Timeline.Item>
            {/* 只列已到达的节点：未到达的（值为「—」/「待发布」）不进时间线，模拟后端按状态过滤 */}
            {(row?.times || []).filter((t) => t.v && t.v !== '—' && t.v !== '待发布').map((t) => (
              <Timeline.Item key={t.k}>
                <div>
                  <b>{t.k}</b>　<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{t.v}</span>
                </div>
              </Timeline.Item>
            ))}
            <Timeline.Item key={v.code}>
              <div>
                <b>{v.code} {v.name}</b>　<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{v.bidText}</span>
                <div style={{ fontSize: 12, color: 'rgba(0,0,0,.55)' }}>
                  {v.hasSignup ? '报名 ' + v.signup + '；' : ''}{v.rangeText} {v.start} ～ {v.end}　|　当前状态：{v.statusText}
                </div>
              </div>
            </Timeline.Item>
            {/* REQ-V4-14.1（A-1/A-2）：开标结果确认写入流转记录；人数不足自动废标置「待发布结果公告」 */}
            {(() => {
              const or = openResults.get(gIdx, tIdx);
              if (!or || !or.at) return null;
              return (
                <Timeline.Item key="open-result">
                  <div>
                    <b>开标结果确认：{or.status}</b>
                    <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>　{or.at}</span>
                    <div style={{ fontSize: 12, color: 'rgba(0,0,0,.55)' }}>
                      {or.status === '成交'
                        ? '成交方：' + (or.buyer || '—') + (or.amt != null ? '　成交金额 ¥ ' + or.amt.toLocaleString('zh-CN', { minimumFractionDigits: 2 }) : '')
                        : '标的状态置为「待发布结果公告」，可发布结果公告'}
                    </div>
                  </div>
                </Timeline.Item>
              );
            })()}
          </Timeline>
        </Block>
      </div>

      {/* 8 详情抽屉（2026-11-11 用户裁决：报名 / 报价明细由展开行改为「详情」按钮 + 抽屉查看，
          完整保留联系人 / 凭证 / 资质附件 / 响应文件 / 审核记录 / 出价记录） */}
      <Drawer
        open={!!detail}
        onClose={() => setDetail(null)}
        width={680}
        title={
          detail
            ? detail.kind === 'signup'
              ? '报名详情：' + (signups[detail.idx]?.name || '')
              : '报价详情：' + (buyers[detail.idx]?.buyer || '')
            : ''
        }
      >
        {detail?.kind === 'signup' && signups[detail.idx] && signupBody(signups[detail.idx], detail.idx)}
        {detail?.kind === 'quote' && buyers[detail.idx] && buyerBody(buyers[detail.idx])}
      </Drawer>
    </PageWrap>
  );
}
