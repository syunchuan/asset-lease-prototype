/* =========================================================
   操作手册——移植 asset-lease-v2/portal/manual.html
   全局唯一一份静态富文本；独立页与标的详情「操作手册」Tab 复用同一数据源。
   ========================================================= */

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Crumb, Rich } from './ui';

export const MANUAL_HTML =
  '<h2 id="s1">一、账号与入驻</h2><p>出租方/处置方（出租方/处置方 / 代理机构）使用单位账号登录管理端；竞租方/竞买方可通过「竞租方/竞买方入驻」「自然人注册」完成平台注册。所有业务操作均在管理端或平台个人中心完成，门户端仅提供信息浏览。</p>' +
  '<h2 id="s2">二、出租方/处置方（挂牌方）</h2><ol><li>维护单位资产台账（资产管理：新增 / 编辑 / 导入导出 / 状态标记）；</li><li>从资产中选择标的或自行录入标的，填写标的信息并发布标的公告；</li><li>按需发布补遗公告（补遗不可调整流转方式与竞价模式）。</li></ol>' +
  '<h2 id="s3">三、竞租方/竞买方</h2><ol><li>在标的详情页点击「报名 / 参与报价」，系统跳转至管理端相关页面；</li><li>阅读竞买须知并缴纳保证金，等待资格审核；</li><li>在报价 / 竞价时间段内出价；在线竞价支持延时竞价。</li></ol>' +
  '<h2 id="s4">四、公告与延期规则</h2><p>一次报价标的可启用自动延期：报价截止时参与人数不足的，系统自动发布 [延期] 公告并将报价截止时间顺延所设天数，原报价数据保留、不自动废标；未启用自动延期时参与人数不足将自动废标，确需延期的由挂牌方在报价截止前发布延期公告。延期公告复用「变更」类型，标题带 [延期] 标识，无次数与时长上限；每轮延期公告数据留存，仅展示最近一次。在线竞价不提供自动延期，倒计时模式无人报名时受托方可「取消长期挂网」，按流标处理。</p>' +
  '<h2 id="s5">五、结算与文书</h2><p>标的成交并发布结果公告后，系统按「项目 + 标的」生成结算记录，支持支付、扣费、退费与多退少补；成交通知书与执行证明报告在结果公告环节制作并下载。</p>' +
  '<div style="background:#e6f7ff;border:1px solid #b7d6ff;border-radius:6px;padding:10px 14px;margin-top:12px">如需帮助，请联系客服热线 023-8888 6666（工作日）。</div>';

const TOC: [string, string][] = [
  ['s1', '一、账号与入驻'],
  ['s2', '二、出租方/处置方（挂牌方）'],
  ['s3', '三、竞租方/竞买方'],
  ['s4', '四、公告与延期规则'],
  ['s5', '五、结算与文书'],
];

export function ManualPage() {
  const navigate = useNavigate();
  return (
    <div style={{ width: 1200, margin: '0 auto', padding: '20px 0' }}>
      <Crumb items={[<a key="h" onClick={() => navigate('/portal/home')} style={{ cursor: 'pointer' }}>首页</a>, '操作手册']} />
      <article style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '40px 48px' }}>
        <h1 style={{ fontSize: 22, margin: '0 0 8px' }}>资产租售平台操作手册</h1>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 28 }}>
          版本 v1.0　|　最近更新：2026-10-09
        </div>
        <div style={{ display: 'flex', gap: 32, alignItems: 'flex-start' }}>
          <nav style={{ flex: '0 0 200px', borderRight: '1px solid #f0f0f0', paddingRight: 24 }}>
            <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12 }}>目录</div>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, fontSize: 13, color: 'rgba(0,0,0,.45)', lineHeight: '30px' }}>
              {TOC.map(([id, label]) => (
                <li key={id}>
                  <a href={'#' + id}>{label}</a>
                </li>
              ))}
            </ul>
          </nav>
          {/* 锚点：给 h2 注入 id */}
          <div style={{ flex: 1, minWidth: 0 }}>
            <Rich html={MANUAL_HTML} style={{ fontSize: 14, lineHeight: '26px' }} />
          </div>
        </div>
      </article>
    </div>
  );
}
