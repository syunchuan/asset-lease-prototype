/* =========================================================
   通用结果页——移植 asset-lease-v2/portal/result.html
   success（提交成功）/ wait（审核中，带倒计时示意）/ error（提交失败）/ 404
   四态；按 ?type= 切换。
   ========================================================= */

import React from 'react';
import { Button, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Crumb } from './ui';

const META: Record<string, { icon: string; color: string; title: string; desc: string; primary: [string, string]; secondary?: [string, string] }> = {
  success: { icon: '✓', color: '#52c41a', title: '提交成功', desc: '您提交的信息已成功受理，请留意后续通知。', primary: ['返回首页', '/portal/home'], secondary: ['查看我的参与', '/admin/participated-targets'] },
  wait: { icon: '⏳', color: '#faad14', title: '审核中', desc: '资格审核预计 2 个工作日内完成，审核结果将以站内消息与短信通知。', primary: ['刷新状态', ''], secondary: ['返回首页', '/portal/home'] },
  error: { icon: '✕', color: '#ff4d4f', title: '提交失败', desc: '保证金转账凭证核验未通过：凭证图片模糊，无法识别户名与账号。请重新上传后再次提交。', primary: ['重新提交', '/admin/signup-quote'], secondary: ['返回首页', '/portal/home'] },
  notfound: { icon: '🌐', color: 'rgba(0,0,0,.45)', title: '页面不存在或已下线', desc: '您访问的页面可能已被移除、更名或暂时不可用。', primary: ['返回首页', '/portal/home'], secondary: ['前往全部标的', '/portal/targets'] },
};

export function ResultPage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const type = META[sp.get('type') || ''] ? (sp.get('type') as string) : 'notfound';
  const m = META[type];

  return (
    <div style={{ width: 1200, margin: '0 auto', padding: '20px 0' }}>
      <Crumb items={['操作结果']} />
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '72px 0', textAlign: 'center' }}>
        <div style={{ width: 72, height: 72, lineHeight: '72px', margin: '0 auto', borderRadius: '50%', fontSize: 32, color: '#fff', background: m.color }}>
          {m.icon}
        </div>
        <h1 style={{ fontSize: 20, margin: '20px 0 8px' }}>{m.title}</h1>
        <p style={{ fontSize: 14, color: 'rgba(0,0,0,.45)', maxWidth: 520, margin: '0 auto' }}>{m.desc}</p>
        <div style={{ marginTop: 28, display: 'flex', gap: 12, justifyContent: 'center' }}>
          <Button
            type="primary"
            onClick={() => {
              if (m.primary[1]) navigate(m.primary[1]);
              else message.success('已刷新，审核仍在进行中（结果以站内消息与短信通知为准）');
            }}
          >
            {m.primary[0]}
          </Button>
          {m.secondary && (
            <Button onClick={() => navigate(m.secondary![1])}>
              {m.secondary[0]}
            </Button>
          )}
        </div>
        {type === 'wait' && (
          <div style={{ marginTop: 20, fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
            预计完成时间：<b style={{ color: '#faad14' }}>2026-10-11 18:00 前</b>
          </div>
        )}
        {type === 'notfound' && (
          <div style={{ marginTop: 20, fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
            错误代码 404　|　如有疑问请联系客服 023-8888 6666
          </div>
        )}
      </div>
    </div>
  );
}
