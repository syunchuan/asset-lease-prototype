// antd 4 组件内部使用 defaultProps / findDOMNode，React 18.3+ dev 模式会对每处发出弃用警告（官方已知问题，
// 公司镜像源无 v4-patch-for-react-19 补丁包，生产构建不受影响），此处精准过滤这两条噪音
const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  if (typeof args[0] === 'string' && args[0].includes('Support for defaultProps will be removed')) return;
  if (typeof args[0] === 'string' && args[0].includes('findDOMNode is deprecated')) return;
  origConsoleError(...args);
};

import React from 'react';
import ReactDOM from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { ConfigProvider } from 'antd';
// antd 4 需要显式引入全量样式，否则组件无样式渲染
import 'antd/dist/antd.css';
import './antd-theme.css';
import zhCN from 'antd/lib/locale/zh_CN';
import { App } from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <ConfigProvider locale={zhCN}>
    <HashRouter>
      <App />
    </HashRouter>
  </ConfigProvider>,
);
