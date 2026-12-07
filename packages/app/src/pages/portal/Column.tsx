/* =========================================================
   栏目页——移植 asset-lease-v2/portal/column.html
   栏目名称由配置下发；同一套模板服务「平台动态 / 操作指引 / 平台规则」，
   按 ?code=（news/guide/rule，缺省 news）切换；列表视图（标题 + 发布时间，
   倒序，不分页 / 不排序 / 不筛选）↔ 详情视图（返回列表）；正文
   DETAILS[title] 有则显示，否则显示占位示例。
   ========================================================= */

import React, { useState } from 'react';
import { Button } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Crumb, Rich } from './ui';

interface Item {
  t: string;
  d: string;
}

const COLUMNS: Record<string, { name: string; items: Item[] }> = {
  news: {
    name: '平台动态',
    items: [
      { t: '关于 2026 年下半年资产租售业务上线安排的通知', d: '2026-10-08' },
      { t: '平台新增「在线公开竞价」模式操作说明', d: '2026-10-05' },
      { t: '资产管理域功能上线：资产列表、详情与统计看板', d: '2026-09-29' },
      { t: '关于结果公告与结算记录衔接规则的说明', d: '2026-09-22' },
      { t: '平台平稳运行公告（2026 年第三季度）', d: '2026-09-15' },
    ],
  },
  guide: {
    name: '操作指引',
    items: [
      { t: '竞买方操作指引：从浏览标得到提交报价', d: '2026-10-06' },
      { t: '出租方操作指引：发布公告到录入结果', d: '2026-10-06' },
      { t: '资格预审操作指引（含退回与重新报名）', d: '2026-09-30' },
      { t: '澄清邀请与响应操作指引', d: '2026-09-26' },
    ],
  },
  rule: {
    name: '平台规则',
    items: [
      { t: '资产租售平台竞价规则（2026 修订）', d: '2026-10-01' },
      { t: '保证金与电子保函适用规则', d: '2026-09-28' },
      { t: '服务机构入驻与退出管理办法', d: '2026-09-20' },
    ],
  },
};

const DETAILS: Record<string, { d: string; b: string }> = {
  '关于 2026 年下半年资产租售业务上线安排的通知': {
    d: '2026-10-08',
    b: '<p>为稳步推进资产租售业务线上化，现将 2026 年下半年上线安排通知如下：</p><h2>一、上线范围</h2><p>资产管理、项目发布、公告披露、在线竞价、结果公示、结算记录全流程上线。</p><h2>二、时间安排</h2><p>2026 年 10 月起分批开放；各专区具体开放时间以专区公告为准。</p><h2>三、其他</h2><p>原有业务与历史数据的衔接以平台通知为准。</p>',
  },
  '平台新增「在线公开竞价」模式操作说明': {
    d: '2026-10-05',
    b: '<p>平台新增「在线公开竞价」模式，适用于处置类资产的公开竞拍。</p><h2>一、参与路径</h2><p>门户端选择标的 → 报名 → 报名审核通过 → 竞拍大厅参与竞价。</p><h2>二、竞价规则</h2><p>竞价不设自动延期；竞价记录仅展示竞买号、报价金额与出价时间。</p>',
  },
  '资产管理域功能上线：资产列表、详情与统计看板': {
    d: '2026-09-29',
    b: '<p>资产管理域为本次新上线功能，提供资产的新增、编辑、导入导出、状态维护与统计看板。</p><h2>一、要点</h2><p>资产状态分为闲置、已出售、报废；「已出租」状态不存在，租售关系由「租售到期时间 + 在租」表达。</p>',
  },
};

const PLACEHOLDER = '<p>正文内容由栏目配置下发，此处为占位示例。</p>';

export function ColumnPage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const [detail, setDetail] = useState<string | null>(null);

  const code = sp.get('code') || 'news';
  const col = COLUMNS[code] || COLUMNS.news;
  const d = detail ? DETAILS[detail] || { d: '2026-10-01', b: PLACEHOLDER } : null;

  return (
    <div style={{ width: 1200, margin: '0 auto', padding: '20px 0' }}>
      {d ? (
        <Crumb
          items={[
            <a key="h" onClick={() => navigate('/portal/home')} style={{ cursor: 'pointer' }}>首页</a>,
            <a key="c" onClick={() => setDetail(null)} style={{ cursor: 'pointer' }}>{col.name}</a>,
            detail && detail.length > 16 ? detail.slice(0, 16) + '…' : detail,
          ]}
        />
      ) : (
        <Crumb items={[<a key="h" onClick={() => navigate('/portal/home')} style={{ cursor: 'pointer' }}>首页</a>, col.name]} />
      )}

      {/* 列表视图：简单列表（标题 + 发布时间），按发布时间倒序，不分页 / 不排序 / 不筛选 */}
      {!d && (
        <section>
          <article style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '32px 40px' }}>
            <h1 style={{ fontSize: 20, margin: 0 }}>{col.name}</h1>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 6 }}>
              栏目名称由配置下发；同一套模板服务「平台动态 / 操作指引 / 平台规则」等栏目
            </div>
            <div style={{ borderTop: '1px solid #f0f0f0', margin: '20px 0 8px' }} />
            <div>
              {col.items.map((i) => (
                <div
                  key={i.t}
                  onClick={() => setDetail(i.t)}
                  style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '14px 4px', borderBottom: '1px solid #f5f5f5', cursor: 'pointer' }}
                >
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 15 }}>{i.t}</div>
                  </div>
                  <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', flex: '0 0 auto' }}>{i.d}</span>
                </div>
              ))}
            </div>
          </article>
        </section>
      )}

      {/* 详情视图 */}
      {d && (
        <section>
          <article style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '40px 48px' }}>
            <h1 style={{ fontSize: 20, margin: 0 }}>{detail}</h1>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 8 }}>发布时间：{d.d}</div>
            <div style={{ borderTop: '1px solid #f0f0f0', margin: '20px 0 24px' }} />
            <Rich html={d.b} style={{ fontSize: 14, lineHeight: '26px' }} />
            <div style={{ marginTop: 28 }}>
              <Button onClick={() => setDetail(null)}>返回列表</Button>
            </div>
          </article>
        </section>
      )}
    </div>
  );
}
