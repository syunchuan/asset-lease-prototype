/* =========================================================
   应用外壳：管理端（角色菜单侧栏 + 身份切换） / 门户端
   参照协议采购原型 admin-shell 的模式，角色菜单来自 access.ts menus(role)。
   ========================================================= */

import React, { useEffect } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { Avatar, Button, Dropdown, Input, Layout, Space } from 'antd';
import styled from 'styled-components';
import { adminRoutes, portalRoutes } from './pages';
import { getRole, setRole, useStoreVersion } from './domain';
import { menus, normalizeRole, pageTitle, roles } from './access';

const { Header, Sider, Content } = Layout;

/* 侧栏菜单：自行渲染，不用 antd Menu。
   antd 4 的 Menu 会把分组标题与菜单项压在同一行（.ant-menu-item-group-title 默认
   padding 8px 16px，且 .ant-menu-inline .ant-menu-item 会覆盖自定义间距），
   选中色块顶边贴住「发起 / 项目」标题，看起来像标题被遮挡。自渲染后间距完全可控。 */
const NavGroupTitle = styled.div`
  padding: 18px 20px 6px;
  font-size: 12px;
  font-weight: 500;
  line-height: 18px;
  color: rgba(0, 0, 0, 0.45);
  letter-spacing: 0.5px;
  user-select: none;
`;

const NavItem = styled.a<{ $active?: boolean }>`
  display: block;
  height: 40px;
  line-height: 40px;
  margin: 2px 10px;
  padding: 0 14px;
  border-radius: 6px;
  font-size: 14px;
  cursor: pointer;
  transition: background 0.2s ease, color 0.2s ease;
  color: ${(p) => (p.$active ? '#1890ff' : 'rgba(0, 0, 0, 0.78)')};
  background: ${(p) => (p.$active ? '#e6f7ff' : 'transparent')};
  font-weight: ${(p) => (p.$active ? 500 : 400)};
  &:hover {
    background: ${(p) => (p.$active ? '#e6f7ff' : '#f5f6f8')};
    color: ${(p) => (p.$active ? '#1890ff' : 'rgba(0, 0, 0, 0.78)')};
  }
`;

/* ---------- 管理端外壳 ---------- */

function AdminShell() {
  const location = useLocation();
  const navigate = useNavigate();
  useStoreVersion(); // 角色等全局态变化时重渲染
  const role = normalizeRole(getRole());

  /* 切换菜单后回到页面顶部：原实现保留上一页的滚动位置，导致新页标题被顶出视口 */
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname, location.search]);

  return (
    <Layout style={{ minHeight: '100vh' }}>
      <Header
        style={{
          background: '#001529',
          display: 'flex',
          alignItems: 'center',
          padding: '0 24px',
          gap: 24,
          /* 顶栏吸顶，内容滚动时不会盖住顶栏与页面标题 */
          position: 'sticky',
          top: 0,
          zIndex: 30,
        }}
      >
        <div style={{ color: '#fff', fontSize: 16, fontWeight: 600, whiteSpace: 'nowrap' }}>
          <span
            style={{
              display: 'inline-flex',
              width: 26,
              height: 26,
              borderRadius: 6,
              background: '#1890ff',
              alignItems: 'center',
              justifyContent: 'center',
              marginRight: 8,
              fontSize: 14,
            }}
          >
            租
          </span>
          资产租售管理端
        </div>
        <div style={{ color: 'rgba(255,255,255,.65)', flex: 1 }}>
          我的工作台 /{' '}
          {location.pathname === '/admin/project-list' && role === '平台方'
            ? '租售标的查询'
            : location.pathname === '/admin/addendum' || location.pathname === '/admin/addendum-notice-preview'
              ? (new URLSearchParams(location.search).get('type') === 'cancel'
                ? '取消'
                : new URLSearchParams(location.search).get('type') === 'late'
                  ? '延期'
                  : '更正') + (location.pathname === '/admin/addendum-notice-preview' ? '公告预览（只读）' : '')
              : pageTitle(location.pathname)}
        </div>
        <Space size={16}>
          <a
            onClick={() => window.open('#/portal/home', '_blank')}
            style={{ color: 'rgba(255,255,255,.85)', cursor: 'pointer' }}
          >
            门户首页
          </a>
          <Dropdown
            menu={{
              items: [
                { key: 'role-title', label: '切换身份类型', disabled: true },
                ...roles.map((r) => ({ key: 'role:' + r, label: r })),
              ],
              selectedKeys: ['role:' + role],
              onClick: ({ key }) => {
                if (key.startsWith('role:')) setRole(key.slice(5));
              },
            }}
          >
            <Space style={{ color: '#fff', cursor: 'pointer' }}>
              <Avatar size="small" style={{ background: '#1890ff' }}>
                张
              </Avatar>
              <span>张*敏（{role}）</span>
            </Space>
          </Dropdown>
        </Space>
      </Header>
      <Layout>
        <Sider
          width={240}
          theme="light"
          style={{
            borderRight: '1px solid #f0f0f0',
            background: '#fff',
            /* 侧栏固定满高并独立滚动：内容再长也不会把菜单带走或压住页面标题 */
            position: 'fixed',
            left: 0,
            top: 64,
            bottom: 0,
            height: 'auto',
            overflowY: 'auto',
            zIndex: 20,
          }}
        >
          <nav style={{ padding: '4px 0 16px' }}>
            {menus(role).map((g) => (
              <div key={g.key}>
                <NavGroupTitle>{g.label}</NavGroupTitle>
                {g.children.map((n) =>
                  n.children && n.children.length ? (
                    <div key={n.key}>
                      {n.children.map((leaf) => (
                        <NavItem
                          key={leaf.key}
                          $active={location.pathname === leaf.key}
                          onClick={() => navigate(leaf.key)}
                        >
                          {leaf.label}
                        </NavItem>
                      ))}
                    </div>
                  ) : (
                    <NavItem
                      key={n.key}
                      $active={location.pathname === n.key}
                      onClick={() => navigate(n.key)}
                    >
                      {n.label}
                    </NavItem>
                  ),
                )}
              </div>
            ))}
          </nav>
        </Sider>
        <Content style={{ background: '#f5f6f8', minWidth: 0, marginLeft: 240 }}>
          <Routes>
            {adminRoutes.map((r) => (
              <Route key={r.path} path={r.path} element={r.element} />
            ))}
          </Routes>
        </Content>
      </Layout>
    </Layout>
  );
}

/* ---------- 门户外壳 ---------- */

const PORTAL_NAV = [
  { key: 'home', label: '首页', path: '/portal/home' },
  { key: 'targets', label: '全部标的', path: '/portal/targets' },
  { key: 'manual', label: '操作手册', path: '/portal/manual' },
  { key: 'news', label: '平台动态', path: '/portal/column?code=news' },
  { key: 'intro', label: '平台介绍', path: '/portal/static-page?page=intro' },
  { key: 'rule', label: '平台规则', path: '/portal/static-page?page=rule' },
];

function PortalShell() {
  const location = useLocation();
  const navigate = useNavigate();
  const activeKey =
    PORTAL_NAV.find(
      (n) => location.pathname + location.search === n.path ||
        (n.path.indexOf('?') < 0 && location.pathname === n.path),
    )?.key || '';

  return (
    <div style={{ minHeight: '100vh', background: '#fff', display: 'flex', flexDirection: 'column' }}>
      <div style={{ background: '#F2F4F8', borderBottom: '1px solid #E4E8EF', fontSize: 12, color: '#8B93A3' }}>
        <div style={{ width: 1200, margin: '0 auto', display: 'flex', justifyContent: 'space-between', padding: '6px 0' }}>
          <a onClick={() => navigate('/portal/home')} style={{ color: '#8B93A3' }}>← 返回行采家首页</a>
          <Space size={16} split={<span style={{ color: '#ddd' }}>|</span>}>
            <a onClick={() => window.alert('平台统一登录（由后端下发）')} style={{ color: '#8B93A3' }}>登录 / 注册</a>
            <a onClick={() => navigate('/admin/project-list')} style={{ color: '#8B93A3' }}>我的中心</a>
            <a onClick={() => window.alert('帮助中心')} style={{ color: '#8B93A3' }}>帮助中心</a>
          </Space>
        </div>
      </div>
      <div style={{ width: 1200, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 32, padding: '22px 0', background: '#fff' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: 4,
              background: '#1F6FE5',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16,
              fontWeight: 700,
            }}
          >
            租
          </div>
          <div>
            <div style={{ fontSize: 20, fontWeight: 700, lineHeight: '24px', color: '#1B2330' }}>资产租售</div>
            <div style={{ fontSize: 12, color: '#8B93A3', lineHeight: '16px' }}>行采家 · gec123.com</div>
          </div>
        </div>
        <div style={{ flex: 1, maxWidth: 480 }}>
          <Input.Search
            placeholder="搜索标的名称 / 标的编号"
            enterButton="搜索"
            onSearch={() => navigate('/portal/targets')}
          />
        </div>
        <Button type="primary" ghost onClick={() => navigate('/admin/fill-information')}>
          发布公告
        </Button>
      </div>
      {/* 导航条：主题色底白字（对齐 v2 .p-nav） */}
      <div style={{ background: '#1F6FE5' }}>
        <div style={{ width: 1200, margin: '0 auto', display: 'flex', gap: 8 }}>
          {PORTAL_NAV.map((n) => (
            <a
              key={n.key}
              onClick={() => navigate(n.path)}
              style={{
                display: 'block',
                padding: '0 24px',
                height: 48,
                lineHeight: '48px',
                fontSize: 15,
                cursor: 'pointer',
                color: 'rgba(255,255,255,.86)',
                background: n.key === activeKey ? 'rgba(255,255,255,.16)' : 'transparent',
                fontWeight: n.key === activeKey ? 500 : 400,
              }}
              onMouseEnter={(e) => { if (n.key !== activeKey) e.currentTarget.style.background = 'rgba(255,255,255,.12)'; }}
              onMouseLeave={(e) => { if (n.key !== activeKey) e.currentTarget.style.background = 'transparent'; }}
            >
              {n.label}
            </a>
          ))}
        </div>
      </div>
      <div style={{ flex: 1, background: '#F5F7FA' }}>
        <Routes>
          {portalRoutes.map((r) => (
            <Route key={r.path} path={r.path} element={r.element} />
          ))}
        </Routes>
      </div>
      {/* 页脚：主信息层 + 备案层（对齐 v2 .p-footer / .p-footer-bottom） */}
      <div style={{ background: '#262B36', color: '#9AA3B2', fontSize: 13, lineHeight: '22px' }}>
        <div style={{ width: 1200, margin: '0 auto', padding: '28px 0 24px' }}>
          <div>服务支持 电话：023-88918311（工作日）　023-88918312（节假日）</div>
          <div>建设运营：重庆渝小蜂科技有限公司　|　运营服务：行采家科技（重庆）有限公司</div>
        </div>
      </div>
      <div style={{ background: '#1E222B' }}>
        <div style={{ width: 1200, margin: '0 auto', padding: '12px 0', fontSize: 12, lineHeight: '20px', color: '#7B8494' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px 24px' }}>
            <span>渝公网安备 50010302000466号</span>
            <span>备案号：渝ICP备2026003347号-2</span>
            <span>增值电信业务经营许可证：渝B2-20160069</span>
            <span>copyright © 2018 - 2028 行采家 gec123.com 版权所有</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- 根路由 ---------- */

export function App() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/admin/project-list" replace />} />
      {/* 必须用 /* 才能让 /admin/xxx、/portal/xxx 匹配到外壳路由，否则深层路径落入 * 回退导致静默空白 */}
      <Route path="/admin/*" element={<AdminShell />}>
        <Route index element={<Navigate to="/admin/project-list" replace />} />
      </Route>
      <Route path="/portal/*" element={<PortalShell />}>
        <Route index element={<Navigate to="/portal/home" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/admin/project-list" replace />} />
    </Routes>
  );
}
