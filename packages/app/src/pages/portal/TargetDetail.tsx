/* =========================================================
   标的详情——移植 asset-lease-v2/portal/target-detail.html
   顶部项目信息 + 同项目标的横向切换（‹ › 循环）；中部左画廊/右信息面板
   （倒计时按 rules.cd「竞价方式 × 当前阶段」派生；价格块起拍价/加价幅度仅竞价）；
   下部选项卡：公告信息（正文内联，与公告详情同源；2026-11-26 用户裁决正文取消「标的物介绍」板块）/
   竞买须知（按标的派生：在线竞价＝报名须知内容，一次报价/综合评审＝报价须知内容，
   2026-11-12 用户裁决，均只读）/ 标的介绍（2026-11-26 用户裁决：显示标的物介绍信息卡
   targetIntroHtml，已取消图片展示）/
   结果信息（2026-11-26 用户裁决：发布结果公告后出现，resultBodyHtml 单源＋公示开关落库渲染）/
   竞价记录（仅在线竞价，已结束追加中标/出局列，C-71）/ 操作手册。
   2026-11-23：抽出 TargetDetailContent 共享组件，公告预览页（发布第 3 步 / 「预览」按钮）
   以 preview 态复用同一内容，保证「预览＝门户标的详情」，仅隐藏操作按钮等门户侧交互。
   ========================================================= */

import React, { useEffect, useMemo, useState } from 'react';
import { Button, Drawer, Input, Table, Tag, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import styled from 'styled-components';
import { money, Crumb, Rich, md, noticeTypeStyle, Pill, StateTag } from './ui';
import { openTab } from '../../nav';
import { downloadDemoFile } from '../attachment';
import { AuctionNoticeBody, AuctionNoticeDeposit } from '../admin/AuctionNotice';
import { QuoteNoticeContent } from '../admin/QuoteNotice';
import { batch, batches, projectListingBodyHtml, resultBodyHtml, resultNoticeOpts, rules, setRole, targetIntroHtml, useStoreVersion } from '../../domain';
import type { Batch, BidRecord, ResultNoticeOpt, TargetView } from '../../domain';

/* v2 视觉常量：金额橙（--color-currency） */
const CURRENCY = '#E8730C';

/* 相关公告条目：对齐 v2 .notice-item（hover 阴影 + 标题变主色） */
const RelItem = styled.div`
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 18px 24px;
  background: #fff;
  border: 1px solid #f0f0f0;
  border-radius: 8px;
  margin-bottom: 10px;
  cursor: pointer;
  transition: 0.2s;
  &:hover {
    box-shadow: 0 2px 8px rgba(27, 35, 48, 0.06);
    border-color: #cbd9ee;
  }
  &:hover .rel-title {
    color: #1890ff;
  }
`;
const RelTitle = styled.span`
  flex: 1;
  min-width: 0;
  font-size: 15px;
  font-weight: 500;
  color: #1b2330;
`;


function useCountdown(targetIso: string, over: string): { text: string; isOver: boolean } {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const diff = new Date(targetIso).getTime() - now;
  if (diff <= 0) return { text: over, isOver: true };
  const d = Math.floor(diff / 86400000);
  const h = Math.floor((diff % 86400000) / 3600000);
  const m = Math.floor((diff % 3600000) / 60000);
  const s = Math.floor((diff % 60000) / 1000);
  return { text: (d > 0 ? d + ' 天 ' : '') + h + ' 时 ' + m + ' 分 ' + s + ' 秒', isOver: false };
}

/** 公告预览页标的选项卡（2026-12-24 用户裁决：与公告编辑页 FillInformation 标的选项卡一致，
 *  并置顶「项目级公告」入口）——sticky 横向标签条 + 圆点 + 选中白底，cur=-1 表示项目级公告；
 *  C-104 将「其他标的」竖列侧边栏移入门户页后，复用 TargetDetailContent 的公告预览页 /
 *  公告只读预览页需自带标的切换选项卡（REQ-V4-07） */
export function TargetTabs({
  views,
  cur,
  onSelect,
  listingTitle,
}: {
  views: TargetView[];
  cur: number;
  onSelect: (i: number) => void;
  listingTitle?: string;
}) {
  const items: { i: number; label: string; dot: string; title: string }[] = [
    { i: -1, label: '项目级公告', dot: '#1890ff', title: listingTitle || ('项目级' + ((views[0]?.flowMode === 'lease') ? '招租公告' : '处置公告')) },
    ...views.map((vv, i) => ({ i, label: '标的 ' + (i + 1) + ' · ' + (vv.short || '未命名'), dot: '#52c41a', title: vv.name })),
  ];
  return (
    <div style={{ border: '1px solid #d9d9d9', borderRadius: '8px 8px 0 0' }}>
      <div style={{ position: 'sticky', top: 64, zIndex: 10, background: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', padding: '12px 12px 0', background: '#E9EEF6', borderRadius: '7px 7px 0 0' }}>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 6, overflowX: 'auto' }}>
            {items.map((x) => (
              <div
                key={x.i}
                title={x.title}
                onClick={() => onSelect(x.i)}
                style={{
                  padding: '9px 14px',
                  background: x.i === cur ? '#fff' : '#f0f2f5',
                  border: '1px solid #d9d9d9',
                  borderBottom: x.i === cur ? '1px solid #fff' : '1px solid #d9d9d9',
                  borderRadius: '6px 6px 0 0',
                  fontSize: 13,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  color: x.i === cur ? '#1890ff' : undefined,
                }}
              >
                <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: x.dot }} />
                <span>{x.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', padding: '10px 12px', background: '#fff', fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
          当前：{cur === -1 ? (listingTitle || ('项目级' + ((views[0]?.flowMode === 'lease') ? '招租公告' : '处置公告'))) : '标的 ' + (cur + 1) + ' · ' + (views[cur]?.short || '未命名标的')}
        </div>
      </div>
    </div>
  );
}

/** 项目级（批次级）汇总租售公告预览（2026-12-24 用户裁决：公告预览页新增项目级公告预览；
 *  与门户 NoticeDetail 的 projectListing 同源，正文取 projectListingBodyHtml） */
export function ProjectListingPreview({
  proj,
  listingTitle,
}: {
  proj: Batch;
  listingTitle?: string;
}) {
  const gIdx = batches.idx();
  const title = listingTitle || proj.listingNoticeName || '「' + (proj.projectName || proj.targets[0]?.name || '') + '」' + (proj.flowMode === 'lease' ? '招租公告' : '处置公告');
  return (
    <div style={{ border: '1px solid #d9d9d9', borderTop: 'none', borderRadius: '0 0 8px 8px', padding: '20px 24px 24px', background: '#fff' }}>
      <div style={{ border: '1px solid #f0f0f0', borderRadius: 8, padding: '20px 24px' }}>
        <div style={{ fontSize: 17, fontWeight: 600, margin: '0 0 10px', textAlign: 'center' }}>{title}</div>
        <div style={{ textAlign: 'center', fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
          项目编号：{proj.groupNo || '—'}　|　发布单位：{proj.lessor || '—'}　|　发布时间：{String(proj.publishTime || '').slice(0, 10) || '以实际发布时间为准'}
        </div>
        <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px dashed #f0f0f0' }}>
          <Rich html={projectListingBodyHtml(gIdx)} style={{ fontSize: 14, lineHeight: '24px' }} />
        </div>
      </div>
    </div>
  );
}

/**
 * 标的详情内容（门户与公告预览共用）。
 * preview＝公告预览态：与门户标的详情内容一致，仅无操作按钮（报名 / 参与竞价 / 进入竞拍大厅 / 参与报价）、
 * 无「查看完整公告」跳转、无相关公告（未发布前无已发布公告数据）、无客服浮标。
 * 2026-11-26 用户裁决：选项卡区域增加「结果信息」——发布结果公告后出现（resultNoticeOpts 落库），
 * 结果公告发布页预览（defaultTab='result'）强制显示并默认选中，公示开关经 resultOptsOverride 实时透传。
 */
export function TargetDetailContent({
  views,
  proj,
  cur,
  onSelect,
  preview,
  atts,
  defaultTab,
  resultOptsOverride,
}: {
  views: TargetView[];
  proj: Batch;
  cur: number;
  onSelect: (i: number) => void;
  preview?: boolean;
  /** 公告信息 Tab 附件列表：缺省＝门户演示数据；预览态传当前标的实际录入附件 */
  atts?: [string, string][];
  /** 初始选中选项卡（结果公告发布页预览传 'result'＝默认显示结果信息选项卡） */
  defaultTab?: 'notice' | 'result';
  /** 公示开关实时值（结果公告发布页预览透传；缺省读 resultNoticeOpts 落库值） */
  resultOptsOverride?: ResultNoticeOpt;
}) {
  const [tab, setTab] = useState<'notice' | 'rules' | 'intro' | 'result' | 'records' | 'manual'>(defaultTab || 'notice');
  const navigate = useNavigate();
  const [thumb, setThumb] = useState(1);
  /** 图片放大预览 */
  const [zoom, setZoom] = useState(false);
  /** 在线客服面板 */
  const [csOpen, setCsOpen] = useState(false);

  /* 预览态（2026-11-23 用户裁决：公告预览不应出现「报名截止」等已发布后才可能的状态）：
     公告未发布，展示状态一律按「即将开始」覆盖，不按时间窗推导 */
  const t0: TargetView = views[cur] || views[0];
  const t: TargetView = preview ? Object.assign({}, t0, { status: 'wait' as const, statusText: '即将开始' }) : t0;
  if (!t) return null;

  const isAuction = t.bidMode === 'auction';
  /* 倒计时竞价（长期挂网）：无固定截止，不显示倒计时条、报名入口持续开放（2026-11-26 公示口径） */
  const longTerm = isAuction && t.auctionSubMode === 'countdown';
  const cd = longTerm ? null : t.cd;
  const cdTarget = cd ? (cd.to === 'signupEndIso' ? t.signupEndIso : cd.to === 'startIso' ? t.startIso : t.endIso) : '';
  const cdState = useCountdown(cdTarget, (cd && cd.over) || '');
  const ended = t.phase === 'ended';

  /* 竞租方/竞买方侧时间窗门控：报名未开始不可报名；竞拍大厅仅在竞价窗口内可进入
     （在线竞价＝报名→资格审核→在线竞价；一次报价/综合评审＝报价窗内参与报价） */
  const tsm = (s: string) => {
    const n = new Date(String(s || '').replace(' ', 'T')).getTime();
    return isNaN(n) ? Infinity : n;
  };
  const nowMs = Date.now();
  /* 长期挂网：报名开始时间可选「公告发布后即可 / 半小时」（无固定开始时点，报名即开放）或「自定义」（按具体时间门控） */
  const signupOpen = longTerm
    ? (t.signupStartIso ? nowMs >= tsm(t.signupStartIso) : true)
    : isAuction && nowMs >= tsm(t.signupStartIso) && nowMs < tsm(t.signupEndIso);
  const biddingOpen = isAuction && nowMs >= tsm(t.start) && nowMs < tsm(t.end);
  const quoteOpenWin = !isAuction && nowMs >= tsm(t.start) && nowMs < tsm(t.end);

  /* 竞价记录：按出价时间倒序；已结束最高报价＝中标、其余＝出局（C-71） */
  let winNo = '';
  if (ended) {
    let max = -1;
    t.records.forEach((r) => {
      if (r.amt > max) {
        max = r.amt;
        winNo = r.no;
      }
    });
  }
  const recRows = t.records.slice().sort((a, b) => (a.time < b.time ? 1 : -1));

  /* 竞买须知 Tab（2026-11-12 用户裁决）：按标的派生二选一——
     在线竞价＝报名须知内容；一次报价/综合评审＝报价须知内容（均只读，与独立须知页同源） */

  /* 公告信息 Tab：正文与「公告详情」页同源；相关公告＝同一项目的公告（2026-11-10 用户口径） */
  const relNotices = preview ? [] : batches.relatedNotices(t.gIdx, t.idx);
  const attList: [string, string][] =
    atts || (t.flowMode === 'lease' ? [['国有资产租赁合同（模板）.pdf', '286 KB'], ['资产权属证明扫描件.pdf', '1.4 MB']] : [['资产处置合同（模板）.pdf', '312 KB'], ['资产权属证明扫描件.pdf', '1.4 MB']]);

  /* 2026-11-26 用户裁决：流转方式 / 竞价模式 / 评审环节已用标签展示，参数区不再冗余重复；
     2026-11-26 用户裁决：参数区取消报名 / 资格审核 / 竞价 / 延时周期 / 长期挂网等说明；
     长期挂网模式报名倒计时 / 资格审核时长 / 竞价时长 / 延时周期单列一行，仅展示数值 */
  const params: [string, React.ReactNode][] = [['标的编号', t.code]];
  if (t.hasSignup) params.push(['报名时间', longTerm ? (t.signupStartText || '--') : t.signup]);
  if (longTerm) {
    params.push(['报名倒计时', t.regDuration + ' 小时']);
    params.push(['资格审核时长', t.auditDuration + ' 小时']);
    params.push(['竞价时长', t.quoteHours + ' 小时 ' + t.quoteMinutes + ' 分钟']);
    params.push(['延时周期', t.delayCycle + ' 分钟']);
  } else {
    params.push([t.timeText, t.start + ' ～ ' + t.end]);
  }
  /* 2026-11-26 用户裁决：面积已在起始价右侧展示，参数区取消「面积」行 */
  params.push(['所在地', t.addr]);
  if (t.flowMode === 'lease') params.push(['免租期', t.freeRent], ['租赁计价方式', t.priceModeDesc]);
  params.push(['原承租人优先承租权', t.priority]);

  return (
    <div>
      {/* 中部：左画廊 / 右信息面板（2026-12-25 用户裁决：取消顶部信息卡，项目信息移入左栏图片展示区） */}
      <section style={{ display: 'grid', gridTemplateColumns: '1fr 420px', gap: 20, marginBottom: 20 }}>
        <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 24 }}>
          <h2 style={{ fontSize: 15, margin: '0 0 14px' }}>{t.name}</h2>
          <div style={{ marginBottom: 14, display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
            <div>项目名称：{proj.projectName || '—'}</div>
            <div>项目号：{proj.groupNo || '—'}</div>
            <div>发布单位：{proj.lessor}</div>
            <div>联系方式：{proj.contact || '—'}</div>
          </div>
          <div
            onClick={() => setZoom(true)}
            style={{ height: 320, borderRadius: 6, background: 'linear-gradient(135deg,#DCE7F7,#EEF3FA)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 8, color: '#A8B6CC', fontSize: 13, cursor: 'zoom-in' }}
          >
            <span>标的图片占位{thumb > 1 ? '（第 ' + thumb + ' 张）' : ''}</span>
            <span style={{ fontSize: 12 }}>多图 · 点击放大预览</span>
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            {[1, 2, 3, 4, 5].map((n) => (
              <i
                key={n}
                onClick={() => setThumb(n)}
                style={{
                  flex: '0 0 88px', height: 64, borderRadius: 6, cursor: 'pointer',
                  border: '1px solid ' + (thumb === n ? '#1890ff' : '#d9d9d9'),
                  background: 'linear-gradient(135deg,#EAF0F8,#F6F9FD)',
                }}
              />
            ))}
          </div>
        </div>

        <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 24 }}>
          {/* 2026-11-26 用户裁决：标签配色对齐门户首页豆腐块——状态四态角标 / 流转方式蓝 / 竞价模式绿 / 评审环节紫 */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
            <StateTag s={t.status} text={t.statusText} />
            <Pill style={{ background: '#EAF2FE', color: '#3A7BD5' }}>{t.flowText}</Pill>
            <Pill style={{ background: '#E6F6F5', color: '#1B7A72' }}>{t.bidText}</Pill>
            {t.showEval && <Pill style={{ background: '#F3EFFE', color: '#6C4FC4' }}>{t.evalText}</Pill>}
          </div>

          {/* 倒计时：标签/区间按「竞价方式 × 当前阶段」派生；预览态公告未发布，不按时间窗推导倒计时；
              2026-11-26 用户裁决：长期挂网模式的说明放在报名倒计时（挂网文案）下方 */}
          <div style={{ background: '#F5F7FA', borderRadius: 6, padding: '12px 16px', margin: '16px 0' }}>
            {preview ? (
              <div style={{ fontSize: 13 }}>本公告尚未发布：发布后将按录入时间自动开启报名 / 报价。</div>
            ) : cd ? (
              <>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
                  <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{cd.label}</span>
                  <b style={{ fontSize: 20, color: cdState.isOver ? '#E04A48' : '#1890ff', fontVariantNumeric: 'tabular-nums' }}>{cdState.text}</b>
                  {!cdState.isOver && <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{cd.suffix}</span>}
                </div>
                <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 6 }}>
                  {cd.range}：{t[cd.from as 'start']} ～ {t.end}
                </div>
              </>
            ) : (
              <div style={{ fontSize: 13 }}>{t.endText}</div>
            )}
          </div>

          {/* 价格块：起拍价/加价幅度仅在线竞价；单位按计价方式派生（C-88 单价制） */}
          <div style={{ background: '#FEF9F2', border: '1px solid #F6E3BC', borderRadius: 6, padding: '14px 16px', margin: '16px 0' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 16, flexWrap: 'wrap' }}>
              <div>
                <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{t.flowMode === 'lease' ? '底价（月租金）' : '底价'}</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: CURRENCY }}>
                  {money(t.price)}
                  <span style={{ fontSize: 12, fontWeight: 400, color: 'rgba(0,0,0,.45)' }}>
                    {' '}{t.flowMode === 'lease' ? t.priceModeText : '元（总价）'}
                  </span>
                </div>
                {t.flowMode === 'lease' && (
                  <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 2 }}>
                    底价（月租金） {t.monthRentText} · 年租金底价 {t.yearRentText}
                  </div>
                )}
              </div>
              {/* 2026-11-26 用户裁决：有面积属性的标的，面积与起拍价同结构展示（标签一行 / 数值一行，数值与价格同色） */}
              {!!t.area && (
                <div>
                  <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>面积</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: CURRENCY }}>
                    {t.area}
                    <span style={{ fontSize: 12, fontWeight: 400, color: 'rgba(0,0,0,.45)' }}> ㎡</span>
                  </div>
                </div>
              )}
              <div>
                <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>保证金</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: CURRENCY }}>{money(t.deposit)}</div>
              </div>
              {isAuction && (
                <div>
                  <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>加价幅度</div>
                  <div style={{ fontSize: 18, fontWeight: 700, color: CURRENCY }}>
                    {money(t.step)}
                    <span style={{ fontSize: 12, fontWeight: 400, color: 'rgba(0,0,0,.45)' }}> 元{t.flowMode === 'lease' ? '/月' : ''}</span>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* 参数区：报名/预审仅在线竞价；免租期/租赁计价仅资产租赁 */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {params.map(([k, v]) => (
              <div key={k} style={{ fontSize: 13, display: 'flex', alignItems: 'flex-start' }}>
                <span style={{ color: 'rgba(0,0,0,.45)', flex: 'none', width: 128 }}>{k}</span>
                <span style={{ flex: 1, minWidth: 0 }}>{v}</span>
              </div>
            ))}
          </div>

          {/* 操作按钮（竞租方/竞买方侧）：仅门户标的详情显示，公告预览态隐藏 */}
          {!preview && (
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              {ended ? (
                <>
                  <Button type="primary" disabled>{isAuction ? '报名已结束' : '报价已结束'}</Button>
                  {isAuction && <Button disabled>进入竞拍大厅</Button>}
                </>
              ) : isAuction ? (
                <>
                  {!signupOpen && !biddingOpen && (
                    <Button type="primary" disabled>
                      {nowMs < tsm(t.signupStartIso) ? '报名未开始' : '报名已截止'}
                    </Button>
                  )}
                  {signupOpen && (
                    <Button
                      type="primary"
                      onClick={() => {
                        setRole(`竞租方/${t.terms.party}`);
                        navigate('/admin/signup-notice?no=' + t.code);
                      }}
                    >
                      报名
                    </Button>
                  )}
                  {biddingOpen && (
                    <Button
                      type="primary"
                      onClick={() => {
                        setRole(`竞租方/${t.terms.party}`);
                        navigate('/admin/auction-notice?no=' + t.code);
                      }}
                    >
                      参与竞价
                    </Button>
                  )}
                  <Button
                    disabled={!biddingOpen}
                    onClick={() => {
                      if (!biddingOpen) return;
                      setRole(`竞租方/${t.terms.party}`);
                      navigate('/portal/auction-hall');
                    }}
                  >
                    进入竞拍大厅
                  </Button>
                </>
              ) : quoteOpenWin ? (
                <Button
                  type="primary"
                  onClick={() => {
                    setRole(`竞租方/${t.terms.party}`);
                    navigate('/admin/quote-notice?no=' + t.code);
                  }}
                >
                  参与报价
                </Button>
              ) : (
                <Button type="primary" disabled>报价未开始</Button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* 下部：选项卡 */}
      <section style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '0 24px 24px' }}>
        <div style={{ display: 'flex', gap: 4, borderBottom: '1px solid #f0f0f0', marginBottom: 20 }}>
          {([['notice', '公告信息'], ['rules', '竞买须知'], ['intro', '标的介绍'], ['result', '结果信息'], ['records', '竞价记录'], ['manual', '操作手册']] as const)
            .filter(
              ([key]) =>
                (key !== 'records' || isAuction) &&
                !(preview && key === 'records') &&
                /* 2026-11-26 用户裁决：「结果信息」选项卡＝发布结果公告后出现；
                   结果公告发布页预览（resultOptsOverride / defaultTab='result'）强制显示 */
                (key !== 'result' || !!resultOptsOverride || !!resultNoticeOpts.get(t.gIdx, t.idx)),
            )
            .map(([key, label]) => (
              <span
                key={key}
                onClick={() => setTab(key)}
                style={{ padding: '10px 16px', cursor: 'pointer', fontSize: 14, borderBottom: '2px solid ' + (tab === key ? '#1890ff' : 'transparent'), color: tab === key ? '#1890ff' : 'rgba(0,0,0,.65)', fontWeight: tab === key ? 500 : 400 }}
              >
                {label}
              </span>
            ))}
        </div>

        {tab === 'notice' && (
          <div>
            <div style={{ border: '1px solid #f0f0f0', borderRadius: 8, padding: '20px 24px' }}>
              {/* 2026-11-24 用户裁决：取消公告标题上方的「结果公告」类型标记、删除右侧「查看完整公告」链接
                  2026-11-25 用户裁决：公告标题居中，标题下方居中显示 项目编号 / 标的编号 / 发布时间 */}
              <div style={{ fontSize: 17, fontWeight: 600, margin: '0 0 10px', textAlign: 'center' }}>{proj.noticeName || t.noticeName || '—'}</div>
              <div style={{ textAlign: 'center', fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
                项目编号：{proj.groupNo || '—'}　|　标的编号：{t.code}　|　发布时间：{proj.publishTime || '—'}
              </div>
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px dashed #f0f0f0' }}>
                {/* 2026-11-26 用户裁决：公告正文取消标的图片展示，富文本渲染走 Rich */}
                <Rich html={rules.noticeBody(t)} style={{ fontSize: 14, lineHeight: '24px' }} />
              </div>
              <div style={{ marginTop: 16 }}>
                {attList.length === 0 ? (
                  <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>（暂无附件）</div>
                ) : (
                  attList.map(([name, size]) => (
                    <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', border: '1px solid #f0f0f0', borderRadius: 6, marginBottom: 10, fontSize: 13, background: '#FBFCFE' }}>
                      <span style={{ flex: 1 }}>{name}</span>
                      <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{size}</span>
                      <a onClick={() => downloadDemoFile(name)}>下载</a>
                    </div>
                  ))
                )}
              </div>
            </div>
            {relNotices.length > 0 && (
              <>
                <h3 style={{ margin: '20px 0 12px', fontSize: 15 }}>相关公告</h3>
                {relNotices.map((n) => (
                  <RelItem key={n.nIdx} onClick={() => openTab('/portal/notice-detail?p=' + t.gIdx + '&i=' + t.idx + '&n=' + n.nIdx)}>
                    <span style={{ ...noticeTypeStyle(n.type), flex: '0 0 auto', fontSize: 12, padding: '1px 8px', borderRadius: 3 }}>{n.type}</span>
                    <RelTitle className="rel-title">{n.title}</RelTitle>
                    <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{n.date}</span>
                  </RelItem>
                ))}
              </>
            )}
          </div>
        )}

        {tab === 'rules' &&
          (isAuction ? (
            <>
              <AuctionNoticeBody />
              <AuctionNoticeDeposit ctx={t} readonly />
            </>
          ) : (
            <QuoteNoticeContent ctx={t} readonly />
          ))}
        {/* 2026-11-26 用户裁决：标的介绍 Tab 显示标的物介绍信息卡（targetIntroHtml 单源，
            与结果公告正文标的信息卡同源，已取消图片展示；同日裁决公告正文取消该板块） */}
        {tab === 'intro' && <Rich html={targetIntroHtml(t)} style={{ fontSize: 14, lineHeight: '26px' }} />}

        {/* 2026-11-26 用户裁决：「结果信息」Tab＝发布结果公告后展示标的结果
            （正文 resultBodyHtml 单源，公示开关按落库值渲染；发布页预览经 resultOptsOverride 实时透传） */}
        {tab === 'result' && (
          <Rich
            html={resultBodyHtml(t, resultOptsOverride || resultNoticeOpts.get(t.gIdx, t.idx) || undefined)}
            style={{ fontSize: 14, lineHeight: '26px' }}
          />
        )}

        {tab === 'records' && (
          <div>
            <Table
              rowKey={(r) => r.no + r.time}
              size="small"
              pagination={false}
              dataSource={recRows}
              locale={{ emptyText: ended ? '本标的竞价已结束，无出价记录' : '竞价尚未开始，暂无出价记录' }}
              columns={[
                { title: '序号', width: 80, render: (_: unknown, __: unknown, i: number) => i + 1 },
                { title: '竞买号', dataIndex: 'no' },
                { title: '报价金额（' + (t.flowMode === 'lease' ? '月租金' : '总价') + '）', width: 200, render: (_: unknown, r: BidRecord) => <b style={{ color: CURRENCY }}>{money(r.amt) + t.recordUnit}</b> },
                { title: '出价时间', dataIndex: 'time', width: 210 },
                ...(ended
                  ? [{ title: '状态', width: 110, render: (_: unknown, r: BidRecord) => <Tag color={r.no === winNo ? 'success' : 'default'}>{r.no === winNo ? '中标' : '出局'}</Tag> }]
                  : []),
              ]}
            />
            <div style={{ marginTop: 12, fontSize: 12, color: 'rgba(0,0,0,.45)' }}>共 {t.records.length} 条</div>
          </div>
        )}

        {tab === 'manual' && (
          <Rich
            html={
              `<h3>${t.terms.party}操作指引</h3><ol><li>注册并完成实名认证；</li><li>在标的详情页点击「报名 / 参与报价」，系统将跳转至管理端相关页面；</li><li>缴纳保证金并通过资格审核后即可参与竞价。</li></ol>` +
              '<div style="background:#e6f7ff;border:1px solid #b7d6ff;border-radius:6px;padding:10px 14px;margin-top:10px">完整图文手册请前往 <a style="color:#1890ff;cursor:pointer" onclick="void 0" data-nav="/portal/manual">操作手册</a> 页面查看。</div>'
            }
            style={{ fontSize: 14, lineHeight: '26px' }}
          />
        )}
      </section>

      {/* 在线客服浮标（门户侧） */}
      {!preview && (
        <div
          onClick={() => setCsOpen(true)}
          style={{ position: 'fixed', right: 20, bottom: 90, background: '#1890ff', color: '#fff', borderRadius: '20px 0 0 20px', padding: '10px 14px', fontSize: 13, cursor: 'pointer', zIndex: 50 }}
        >
          客服
        </div>
      )}

      {/* 图片放大预览 */}
      {zoom && (
        <div
          onClick={() => setZoom(false)}
          style={{
            position: 'fixed', inset: 0, background: 'rgba(0,0,0,.65)', zIndex: 1000,
            display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'zoom-out',
          }}
        >
          <div
            style={{
              width: '70vw', height: '70vh', background: 'linear-gradient(135deg,#DCE7F7,#EEF3FA)',
              borderRadius: 8, display: 'flex', flexDirection: 'column', alignItems: 'center',
              justifyContent: 'center', gap: 10, color: '#8CA0BC', fontSize: 15,
            }}
          >
            <span style={{ fontSize: 18 }}>{t.name}</span>
            <span style={{ fontSize: 13 }}>标的图片占位 · 第 {thumb} / 5 张</span>
            <span style={{ fontSize: 12, color: 'rgba(0,0,0,.35)' }}>点击任意区域关闭</span>
          </div>
        </div>
      )}

      {/* 在线客服面板（门户侧） */}
      {!preview && (
        <Drawer
          open={csOpen}
          title="在线客服"
          width={360}
          onClose={() => setCsOpen(false)}
          footer={
            <div style={{ textAlign: 'right' }}>
              <Button onClick={() => setCsOpen(false)}>关闭</Button>
            </div>
          }
        >
          <div style={{ fontSize: 13, lineHeight: '24px', marginBottom: 16 }}>
            <div style={{ color: 'rgba(0,0,0,.45)', marginBottom: 8 }}>客服 小租 · 工作日 9:00-18:00</div>
            <div style={{ background: '#f5f6f8', borderRadius: 6, padding: '10px 14px', marginBottom: 8 }}>
              您好，请问有什么可以帮您？报名、保证金与竞价操作问题均可咨询。
            </div>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>客服热线：023-8888 6666</div>
          </div>
          <Input.TextArea rows={3} placeholder="请输入您的问题" />
          <div style={{ marginTop: 8, textAlign: 'right' }}>
            <Button
              type="primary"
              onClick={() => {
                setCsOpen(false);
                message.success('已发送，客服将在工作时间内回复');
              }}
            >
              发送
            </Button>
          </div>
        </Drawer>
      )}
    </div>
  );
}

export function TargetDetailPage() {
  const navigate = useNavigate();
  useStoreVersion();
  const [sp, setSp] = useSearchParams();

  /* 管理端跳转携带的 ?project=&target= 仅为 URL 上下文（v2 口径：门户详情页忽略入参、显示演示数据）；门户内跳转用 ?p=&i= */
  const pIdx = Math.max(0, Math.min(Number(sp.get('p') ?? batches.idx()), batches.count() - 1));
  const views = useMemo(
    () => (batches.list()[pIdx] || batches.list()[0]).targets.map((_, ti) => batch.view(ti, pIdx)),
    [pIdx, sp],
  );
  const cur = Math.max(0, Math.min(Number(sp.get('i') ?? 0), views.length - 1));
  const proj = batches.list()[pIdx] || batches.list()[0];

  const select = (i: number) => {
    const next = new URLSearchParams(sp);
    next.set('p', String(pIdx));
    next.set('i', String(i));
    setSp(next);
    message.info('已切换标的：' + views[i].name);
  };

  return (
    <div style={{ width: 1200, margin: '0 auto', padding: '20px 0' }}>
      <Crumb
        items={[
          <a key="h" onClick={() => navigate('/portal/home')} style={{ cursor: 'pointer' }}>首页</a>,
          <a key="t" onClick={() => navigate('/portal/targets')} style={{ cursor: 'pointer' }}>全部标的</a>,
          (views[cur] || views[0]).name,
        ]}
      />
      <div style={{ display: 'flex', gap: 20, alignItems: 'flex-start' }}>
        {/* 左侧：当前项目的其他标的（C-104：竖列侧边栏，替换原顶部右侧横向 chip 轮播） */}
        <aside style={{ flex: '0 0 180px', position: 'sticky', top: 84, background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16 }}>
          <h3 style={{ fontSize: 15, margin: '0 0 4px' }}>其他标的</h3>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 10 }}>共 {views.length} 个标的</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {views.map((v, i) => (
              <div
                key={i}
                title={'切换到：' + v.name}
                onClick={() => select(i)}
                style={{
                  padding: '8px 10px',
                  fontSize: 13,
                  lineHeight: '18px',
                  cursor: 'pointer',
                  borderRadius: 4,
                  border: '1px solid ' + (i === cur ? '#1890ff' : '#f0f0f0'),
                  background: i === cur ? '#E6F7FF' : '#fff',
                  color: i === cur ? '#1890ff' : 'rgba(0,0,0,.65)',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {v.short || v.name}
              </div>
            ))}
          </div>
        </aside>
        <div style={{ flex: 1, minWidth: 0 }}>
          <TargetDetailContent views={views} proj={proj} cur={cur} onSelect={select} />
        </div>
      </div>
    </div>
  );
}
