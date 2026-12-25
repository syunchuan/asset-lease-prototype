/* =========================================================
   公告详情——移植 asset-lease-v2/portal/notice-detail.html
   单栏：公告头部（名称/标的编号/项目编号/发布单位/发布时间/浏览量）→
   正文（rules.noticeBody，与公告预览同源；标的级字段按老系统「标签：值」逐行排版，
   不另设信息条）→ 附件区 → 相关公告（可折叠，默认收起）→
   「标的信息」卡片（与门户首页共用 TargetCard 豆腐块，可点进标的详情）。
   左上角标的级倒计时条（对照老系统 remain-time-wrap：距开始还有 / 距结束还剩 / 已到截止三态）。
   ========================================================= */

import React, { useEffect, useState } from 'react';
import { Button } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Crumb, Rich, md } from './ui';
import { TargetCard } from './TargetCard';
import { ResultTargetCards } from './ResultTargetCards';
import { openTab } from '../../nav';
import { downloadDemoFile } from '../attachment';
import { batch, batches, projectListingBodyHtml, resultProjectBodyHtml, rules, useStoreVersion } from '../../domain';
import type { Batch, DelayRound, RelatedNotice, TargetView } from '../../domain';

/** 时间串平移 days 天（YYYY-MM-DD HH:mm），变更公告「变更后」演示值由挂牌时间派生 */
function shiftDays(iso: string, days: number): string {
  const d = new Date(new Date(iso).getTime() + days * 86400000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

/** 时间区间串（a ～ b）整体平移 days 天 */
function shiftRange(range: string, days: number): string {
  return range.split('～').map((s) => shiftDays(s.trim(), days)).join(' ～ ');
}

/** 2026-12-21 C-100：一次报价自动延期公告正文（延期模板，标题复用变更类型 + [延期] 前缀） */
function delayBodyHtml(p: Batch, v: TargetView, d: DelayRound): string {
  const cell = 'padding:8px 12px;border:1px solid #f0f0f0;font-size:13px';
  const rows: [string, string, string][] = [
    ['报价截止时间', d.from, d.to],
    ['报价时间窗', (v.start || v.pub || '—') + ' ～ ' + d.from, (v.start || v.pub || '—') + ' ～ ' + d.to],
  ];
  return (
    '<p>现对标的「' + v.name + '」（标的编号 ' + v.code + '，项目编号 ' + (p.groupNo || '—') + '）发布自动延期公告：报价截止时参与报价的竞租方/竞买方数量不足，按规则自动延期，请各潜在竞租方/竞买方按延期后的时间参与报价。</p>' +
    '<blockquote style="border-left:3px solid #d9d9d9;margin:8px 0;padding:4px 12px;color:rgba(0,0,0,.55)">本标的报价截止时间自动顺延 ' +
    d.days + ' 天（自动延期第 ' + d.round + ' 轮）。</blockquote>' +
    '<table style="border-collapse:collapse;width:100%;margin:8px 0"><tr>' +
    ['变更项', '变更前', '变更后'].map((h) => '<th style="' + cell + ';background:#F5F7FA;text-align:left;font-weight:500">' + h + '</th>').join('') +
    '</tr>' +
    rows.map((r) => '<tr>' + r.map((c) => '<td style="' + cell + '">' + c + '</td>').join('') + '</tr>').join('') +
    '</table>' +
    '<p>本次延期为系统自动延期，原已提交的报价数据继续保留、不执行自动废标；报价截止时参与人数仍不足的，将按规则继续自动延期。</p>' +
    '<p>本延期公告为原公告不可分割的组成部分，与原公告不一致之处以本公告为准。</p>'
  );
}

/** Implements: [REQ-V4-10][D-4] 变更（补遗）公告正文：延期 / 变更按标的（每标的一条独立公告），
 *  对照表为该标的字段对照；变更前取总线挂牌时间、变更后＝延期 5 天演示值（对齐补遗页口径）；
 *  2026-12-21 C-100：自动延期公告走 delayBodyHtml（仅最近一次，轮次数据见 notice.delay） */
function changeBodyHtml(p: Batch, v: TargetView, notice?: RelatedNotice): string {
  if (notice?.delay) return delayBodyHtml(p, v, notice.delay);
  const v0 = v;
  if (!v0) return '';
  const rows: [string, string, string][] = [];
  /* 2026-11-26 用户裁决：倒计时竞价〔长期挂网〕无固定时间窗，变更对照不生成空时间窗行 */
  const isCd = v0.auctionSubMode === 'countdown';
  if (v0.hasSignup && !isCd) rows.push(['报名时间窗', v0.signup, shiftRange(v0.signup, 5)]);
  if (!isCd)
    rows.push([v0.hasSignup ? '竞价时间窗' : '报价时间窗', v0.start + ' ～ ' + v0.end, shiftDays(v0.startIso, 5) + ' ～ ' + shiftDays(v0.endIso, 5)]);
  else
    rows.push(['竞价模式', '倒计时竞价（无人参与则长期挂网）', '倒计时竞价（无人参与则长期挂网，延期后仍按长期挂网口径执行）']);
  const cell = 'padding:8px 12px;border:1px solid #f0f0f0;font-size:13px';
  return (
    '<p>现对标的「' + v.name + '」（标的编号 ' + v.code + '，项目编号 ' + (p.groupNo || '—') + '）公告内容作如下变更，请各潜在竞租方/竞买方按变更后的内容参与报名及竞价。</p>' +
    '<blockquote style="border-left:3px solid #d9d9d9;margin:8px 0;padding:4px 12px;color:rgba(0,0,0,.55)">本标的信息交易时间统一延期 5 天' +
    (isCd
      ? '；竞价截止时点以竞价倒计时所产生的延时时间为最终结束时间。'
      : v0.hasSignup
        ? '；竞价结束时间按竞价时长自动重算。'
        : '。') + '</blockquote>' +
    '<table style="border-collapse:collapse;width:100%;margin:8px 0"><tr>' +
    ['变更项', '变更前', '变更后'].map((h) => '<th style="' + cell + ';background:#F5F7FA;text-align:left;font-weight:500">' + h + '</th>').join('') +
    '</tr>' +
    rows.map((r) => '<tr>' + r.map((c) => '<td style="' + cell + '">' + c + '</td>').join('') + '</tr>').join('') +
    '</table>' +
    '<p>本变更公告为原公告不可分割的组成部分，与原公告不一致之处以本公告为准。</p>'
  );
}


/** 秒级倒计时（与 TargetDetail 页同实现）；target 已过 → 显示 over 文案 */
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

export function NoticeDetailPage() {
  const navigate = useNavigate();
  useStoreVersion();
  const [sp] = useSearchParams();
  const [relOpen, setRelOpen] = useState(false);

  /* 管理端跳转携带的 ?project= 仅为 URL 上下文（v2 口径：门户详情页忽略入参、显示演示数据）；门户内跳转用 ?p=，
     相关公告条目用 ?n=<相关公告下标>（同项目公告，2026-11-10 用户口径） */
  const pIdx = Math.max(0, Math.min(Number(sp.get('p') ?? batches.idx()), batches.count() - 1));
  /* V4：公告为标的级——URL ?i= 定位标的（缺省第一个标的） */
  const tIdx = Math.max(0, Math.min(Number(sp.get('i') ?? 0), (batches.list()[pIdx]?.targets.length || 1) - 1));
  const projectData = batches.list()[pIdx] || batches.list()[0];
  const views: TargetView[] = projectData.targets.map((_, ti) => batch.view(ti, pIdx));
  const totalViews = views.reduce((n, v) => n + (v.views || 0), 0);
  const rel = batches.relatedNotices(pIdx, tIdx);
  /* 当前标的视图（公告正文/相关公告均按标的取） */
  const curView = views[tIdx] || views[0];
  /* 2026-12-21 C-103：相关公告新增项目级租售公告并置于首位——缺省 n 仍指向标的自身租售公告（listing） */
  const defaultN = Math.max(0, rel.findIndex((n) => n.kind === 'listing'));
  const nIdx = Math.max(0, Math.min(Number(sp.get('n') ?? defaultN), rel.length - 1));
  const cur = rel[nIdx] || rel[0];
  const relOthers = rel.filter((n) => n.nIdx !== nIdx);

  /* 左上角标的级倒计时（2026-11-11 用户裁决：对照老系统公告详情 remain-time-wrap；
     措辞逐字对齐老系统：距开始还有 / 距结束还剩 / 已到截止；标的已结束不显示） */
  const cd = views[0] ? views[0].cd : null;
  const cdTarget = cd ? (cd.to === 'signupEndIso' ? views[0].signupEndIso : cd.to === 'startIso' ? views[0].startIso : views[0].endIso) : '';
  const cdState = useCountdown(cdTarget, (cd && cd.over) || '');
  const cdSpan = cd ? cd.label.replace(/^距/, '').replace(/(开始|截止)$/, '') : '';
  const cdLabel = cd
    ? cdState.isOver
      ? cd.over
      : cd.to === 'startIso'
        ? '距离' + cdSpan + '开始还有：'
        : '距离' + cdSpan + '结束还剩：'
    : '';

  return (
    <div style={{ width: 1200, margin: '0 auto', padding: '20px 0' }}>
      <Crumb
        items={[
          <a key="h" onClick={() => navigate('/portal/home')} style={{ cursor: 'pointer' }}>首页</a>,
          '公告详情',
        ]}
      />

      <article style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '32px 40px' }}>
        {/* 不设参与报名/报价按钮：报名、报价只能针对单个标的进行，入口在各标的详情页（2026-11-11 用户裁决） */}
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, marginBottom: 8 }}>
          <Button onClick={() => window.print()}>打印公告</Button>
        </div>

        {/* 左上角倒计时条：对照老系统 remain-time-wrap（加粗提示语 + 倒计时 + 下划线分隔） */}
        {cd && (
          <div style={{ fontSize: 14, lineHeight: '40px', paddingBottom: 5, borderBottom: '1px solid #f0f0f0' }}>
            <b>{cdLabel}</b>
            {!cdState.isOver && <span style={{ marginLeft: 6 }}>{cdState.text}</span>}
          </div>
        )}

        <h1 style={{ textAlign: 'center', fontSize: 22, margin: '14px 0' }}>{cur.title || '—'}</h1>
        <div style={{ textAlign: 'center', fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 12, paddingBottom: 20, borderBottom: '1px solid #f0f0f0' }}>
          项目编号：{projectData.groupNo || '—'}　|　发布单位：{projectData.lessor || '—'}　|　发布时间：{cur.kind === 'listing' ? projectData.publishTime || '—' : cur.date}　|　浏览量：{totalViews.toLocaleString('zh-CN')}
        </div>

        {/* 公告字段不再单独设信息条：正文已按老系统「标签：值」逐行排版显示一次（2026-11-11 用户裁决）；
            2026-11-26 用户裁决：不再有「标的结果公告」——结果信息见标的详情「结果信息」选项卡；
            项目结果公告正文走 resultProjectBodyHtml（2026-11-24 用户裁决：与发布页项目级预览同口径） */}
        <div style={{ marginTop: 24 }}>
          {/* 2026-11-26 用户裁决：公告正文（含标的物介绍板块）取消标的图片展示，统一走 Rich */}
          <Rich
            html={
              cur.kind === 'listing'
                ? rules.noticeBody(curView)
                : cur.kind === 'projectListing'
                ? projectListingBodyHtml(pIdx)
                : cur.kind === 'projectResult'
                ? resultProjectBodyHtml(pIdx)
                : changeBodyHtml(projectData, curView, cur)
            }
            style={{ fontSize: 14, lineHeight: '26px' }}
          />
        </div>

        {/* 附件区：仅挂牌公告 */}
        {cur.kind === 'listing' && (
          <div style={{ marginTop: 28 }}>
            <h3 style={{ fontSize: 15, marginBottom: 12 }}>相关附件</h3>
            {[['渝中区解放碑临街门面竞价文件.pdf', '1.2 MB'], ['标的位置示意图.jpg', '486 KB']].map(([name, size]) => (
              <div key={name} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', border: '1px solid #f0f0f0', borderRadius: 6, marginBottom: 10, fontSize: 13 }}>
                <span style={{ flex: 1 }}>{name}</span>
                <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{size}</span>
                <a onClick={() => downloadDemoFile(name)}>下载</a>
              </div>
            ))}
          </div>
        )}

        {/* 相关公告：同一项目其他公告，默认收起 */}
        {relOthers.length > 0 && (
          <div style={{ marginTop: 24 }}>
            <div
              onClick={() => setRelOpen(!relOpen)}
              style={{ display: 'flex', justifyContent: 'space-between', cursor: 'pointer', padding: '10px 14px', background: '#fafafa', borderRadius: 6 }}
            >
              <h3 style={{ margin: 0, fontSize: 15 }}>相关公告（{relOthers.length} 条）</h3>
              <span style={{ color: 'rgba(0,0,0,.45)' }}>{relOpen ? '▲' : '▼'}</span>
            </div>
            {relOpen && (
              <div style={{ marginTop: 10 }}>
                {relOthers.map((o) => (
                  <div
                    key={o.nIdx}
                    onClick={() => openTab('/portal/notice-detail?p=' + pIdx + '&i=' + tIdx + '&n=' + o.nIdx)}
                    style={{ display: 'flex', justifyContent: 'space-between', padding: '10px 14px', border: '1px solid #f0f0f0', borderRadius: 6, marginBottom: 8, cursor: 'pointer' }}
                  >
                    <a style={{ color: '#1890ff' }}>{o.title}</a>
                    <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{o.date}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 标的信息卡片：与门户首页/全部标的共用 TargetCard 豆腐块（一行四个）；
            结果公告＝结果卡片（分层原则：标的级内容含交易结果全部在此呈现） */}
        <div style={{ marginTop: 32 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>标的信息</h3>
            <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>共 {views.length} 个标的</span>
          </div>
          {cur.kind === 'projectResult' ? (
            <ResultTargetCards pIdx={pIdx} />
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 20 }}>
              {views.map((v) => (
                <TargetCard key={v.code} t={v} onOpen={() => openTab('/portal/target-detail?p=' + pIdx + '&i=' + v.idx)} />
              ))}
            </div>
          )}
          <div style={{ marginTop: 12, fontSize: 12, color: 'rgba(0,0,0,.45)' }}>共 {views.length} 条</div>
        </div>
      </article>
    </div>
  );
}
