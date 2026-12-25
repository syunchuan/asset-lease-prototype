/* =========================================================
   门户首页（移植 asset-lease-v2/portal/home.html 的版式与演示内容）
   标的卡片与分类计数均由数据总线派生（V4/REQ-V4-08：取消公告信息板块与滚动条）
   样式对齐 v2 设计系统（main.css 门户端章节）；色值为视觉占位，
   正式取值由行采大平台下发的 CSS 变量替换，禁止硬编码。
   ========================================================= */

import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from 'antd';
import styled from 'styled-components';
import { batches, useStoreVersion } from '../../domain';
import type { TargetView } from '../../domain';
import { openTab } from '../../nav';
import { TargetCard } from './TargetCard';

/* ---------- v2 设计系统占位色值 ---------- */
const LINE = '#E4E8EF';
const HEAD = '#1B2330';
const TEXT2 = '#8B93A3';
const PRIMARY = '#1F6FE5';
const PRIMARY_LIGHTER = '#EAF2FE';

/* 入驻企业滚动轨道：hover 暂停（对齐 v2 hpScroll / hp-item） */
const PartnerTrack = styled.div`
  display: flex;
  gap: 20px;
  width: max-content;
  animation: alHpScroll 36s linear infinite;
  &:hover {
    animation-play-state: paused;
  }
  @keyframes alHpScroll {
    0% { transform: translateX(0); }
    100% { transform: translateX(-50%); }
  }
`;
const PartnerItem = styled.div`
  flex: 0 0 auto;
  width: 190px;
  height: 64px;
  border: 1px solid #e4e8ef;
  border-radius: 4px;
  background: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: #3d4655;
  transition: 0.2s;
  &:hover {
    border-color: #1f6fe5;
    color: #1f6fe5;
  }
`;

/* 标的分类项：hover 浅蓝底（对齐 v2 .home-cat li） */
const CatItem = styled.li`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 9px 16px;
  font-size: 13px;
  color: #3d4655;
  cursor: pointer;
  &:hover {
    background: #eaf2fe;
    color: #1f6fe5;
  }
`;

/* 入口按钮：hover 主题色描边（对齐 v2 .he-btn） */
const EntryBtn = styled.div`
  background: #fff;
  border: 1px solid #e4e8ef;
  border-radius: 8px;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 18px;
  cursor: pointer;
  transition: 0.2s;
  font-size: 15px;
  font-weight: 500;
  color: #1b2330;
  &:hover {
    border-color: #1f6fe5;
    color: #1f6fe5;
    box-shadow: 0 2px 8px rgba(27, 35, 48, 0.06);
  }
`;

/* 板块标题：左侧 4px 主题色竖条（对齐 v2 .hs-hd .t） */
const SecTitle = styled.b`
  position: relative;
  padding-left: 12px;
  font-size: 18px;
  font-weight: 700;
  color: #1b2330;
  &::before {
    content: '';
    position: absolute;
    left: 0;
    top: 5px;
    width: 4px;
    height: 16px;
    background: #1f6fe5;
    border-radius: 2px;
  }
`;

/* 标的分类导航（需求设定的一级资产类别）：计数由总线标的实时统计 */
const CATEGORIES: [string, number][] = [
  '住宅/公寓', '商铺/写字楼', '厂房/仓库', '车辆/运输工具', '机器/设备',
  '电子/办公设备', '家具/家电', '库存/物资', '无形资产', '其他资产',
].map((name) => [name, batches.allTargets().filter((t) => t.category === name).length]);

const PARTNERS = ['重庆渝富控股', '重庆城投集团', '渝小蜂科技', '港澳大家软件', '重庆联交所服务', '市属国企资产运营中心'];


export function PortalHomePage() {
  const navigate = useNavigate();
  useStoreVersion();
  const all = batches.allTargets().slice().sort((a, b) => (a.pub < b.pub ? 1 : a.pub > b.pub ? -1 : 0));
  const lease = all.filter((t) => t.flowMode === 'lease').slice(0, 8);
  const dispose = all.filter((t) => t.flowMode === 'dispose').slice(0, 8);

  const openTarget = (t: TargetView) => {
    openTab('/portal/target-detail?p=' + t.gIdx + '&i=' + t.idx);
  };

  const sec = (title: string, more: string, cards: TargetView[]) => (
    <section style={{ marginBottom: 32 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
        <SecTitle>{title}</SecTitle>
        <a onClick={() => navigate(more)} style={{ color: PRIMARY, cursor: 'pointer' }}>更多</a>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 20 }}>
        {cards.map((t) => (
          <TargetCard key={t.code} t={t} onOpen={() => openTarget(t)} />
        ))}
      </div>
      <div style={{ fontSize: 12, lineHeight: '18px', color: TEXT2, marginTop: 10 }}>按发布时间倒序，展示最新 8 条。</div>
    </section>
  );

  return (
    <div style={{ width: 1200, margin: '0 auto', padding: '20px 0' }}>
      {/* 上区：分类导航 / 轮播 / 入口按钮（对齐 v2 .home-top：240 / 1fr / 280） */}
      <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
        <aside style={{ flex: '0 0 240px', background: '#fff', border: '1px solid ' + LINE, borderRadius: 8, padding: '16px 0' }}>
          <div style={{ padding: '0 16px 12px', fontSize: 15, fontWeight: 500, color: HEAD, borderBottom: '1px solid ' + LINE }}>标的分类</div>
          <ul style={{ listStyle: 'none', margin: 0, padding: '8px 0 0' }}>
            {CATEGORIES.map(([name, cnt]) => (
              <CatItem
                key={name}
                onClick={() => navigate('/portal/targets?category=' + encodeURIComponent(name))}
              >
                <span>{name} <span style={{ fontSize: 12, color: TEXT2 }}>({cnt})</span></span>
                <span style={{ color: '#C9D2E0', fontSize: 12 }}>›</span>
              </CatItem>
            ))}
          </ul>
        </aside>

        <section
          style={{ flex: 1, borderRadius: 8, overflow: 'hidden', position: 'relative', minHeight: 320, background: 'linear-gradient(120deg, #1F6FE5, #4C8DEE)', display: 'flex' }}
          aria-label="轮播广告"
        >
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 40, color: '#fff' }}>
            <div style={{ fontSize: 26, fontWeight: 700, lineHeight: '36px' }}>渝中区国有闲置资产<br />专场租售</div>
            <div style={{ marginTop: 12, fontSize: 14, opacity: 0.9 }}>商铺 · 写字楼 · 厂房 · 设备 · 车辆　|　在线竞价，全程留痕</div>
            <div style={{ marginTop: 24 }}>
              <Button
                style={{ background: '#fff', color: PRIMARY, height: 40, padding: '0 24px', fontSize: 15, border: 'none' }}
                onClick={() => navigate('/portal/targets')}
              >
                浏览全部标的
              </Button>
            </div>
          </div>
          <div style={{ position: 'absolute', bottom: 16, left: 0, right: 0, display: 'flex', gap: 6, justifyContent: 'center' }}>
            <i style={{ width: 20, height: 4, background: '#fff', borderRadius: 2 }} />
            <i style={{ width: 20, height: 4, background: 'rgba(255,255,255,.4)', borderRadius: 2 }} />
            <i style={{ width: 20, height: 4, background: 'rgba(255,255,255,.4)', borderRadius: 2 }} />
          </div>
        </section>

        <aside style={{ flex: '0 0 280px', display: 'grid', gridTemplateRows: 'repeat(5, 1fr)', gap: 12 }}>
          {[
            { t: '发起租售', d: '企业用户', url: '/admin/fill-information', ico: '🏠' },
            { t: '竞租方/竞买方入驻', d: '法人企业', url: '', ico: '🏢' },
            { t: '自然人注册', d: '个人用户', url: '', ico: '👤' },
            { t: '三方机构入驻', d: '代理 / 服务机构', url: '', ico: '🤝' },
            { t: '登录', d: '平台统一登录', url: '', ico: '🔑' },
          ].map((e) => (
            <EntryBtn
              key={e.t}
              onClick={() => (e.url ? navigate(e.url) : window.alert('「' + e.t + '」页面暂未开放'))}
            >
              <span
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 4,
                  background: PRIMARY_LIGHTER,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 20,
                  flex: 'none',
                }}
              >
                {e.ico}
              </span>
              <span>
                {e.t}
                <div style={{ fontSize: 12, fontWeight: 400, color: TEXT2, marginTop: 2 }}>{e.d}</div>
              </span>
            </EntryBtn>
          ))}
        </aside>
      </div>

      {/* 资产租赁 / 资产处置 */}
      {sec('资产租赁', '/portal/targets?transferMode=lease', lease)}
      {sec('资产处置', '/portal/targets?transferMode=dispose', dispose)}

      {/* 入驻企业（滚动展示，对齐 v2：无外层包裹边框，企业块独立描边 + hover 主题色） */}
      <section>
        <div style={{ marginBottom: 16 }}>
          <SecTitle>入驻企业</SecTitle>
        </div>
        <div style={{ overflow: 'hidden' }}>
          <PartnerTrack>
            {PARTNERS.concat(PARTNERS).map((p, i) => (
              <PartnerItem key={i}>{p}</PartnerItem>
            ))}
          </PartnerTrack>
        </div>
      </section>

      {/* 在线客服悬浮球 */}
      <div
        onClick={() => window.alert('在线客服（云端组件 gmsoft/ServiceMiniSidebar）')}
        style={{
          position: 'fixed', right: 24, bottom: 120, width: 56, height: 56, borderRadius: '50%',
          background: PRIMARY, color: '#fff', display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center', fontSize: 11, cursor: 'pointer', gap: 2,
          boxShadow: '0 8px 24px rgba(27,35,48,.12)',
        }}
      >
        🎧<span>客服</span>
      </div>
    </div>
  );
}

