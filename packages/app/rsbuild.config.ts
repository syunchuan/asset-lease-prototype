import { defineConfig } from '@rsbuild/core';
import { pluginReact } from '@rsbuild/plugin-react';
import { pluginStyledComponents } from '@rsbuild/plugin-styled-components';
import { fileURLToPath } from 'node:url';

// Workspace 包不再经由 node_modules 链接（junction 被系统拦截），直接 alias 到源码目录
const commonSrc = fileURLToPath(new URL('../common/src', import.meta.url));
const componentsSrc = fileURLToPath(new URL('../components/src', import.meta.url));

export default defineConfig({
  plugins: [pluginReact(), pluginStyledComponents()],
  output: {
    /* GitHub Pages 子路径部署：构建时设 PAGES_BASE=/仓库名/，产物资源指向该子路径；
       不设置则保持默认绝对路径，本地 dev 与常规构建不受影响 */
    assetPrefix: process.env.PAGES_BASE || undefined,
  },
  resolve: {
    alias: {
      '@prototype/common': commonSrc,
      '@prototype/components': componentsSrc,
    },
  },
  server: {
    port: 3400,
    /* 2026-11-13 用户要求：绑定全部网卡，支持通过本机 IP 局网访问 */
    host: '0.0.0.0',
  },
  html: {
    title: '《资产租售》动态原型 V4',
  },
});
