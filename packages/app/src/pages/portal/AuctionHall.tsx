/* =========================================================
   竞拍大厅——移植 asset-lease-v2/portal/auction-hall.html
   老系统确认：竞拍大厅＝门户内的 iframe 外框，内部承载独立「竞拍服务」
   前端（/reverse-auction-front/*），本页不做交互重设计，仅保留
   加载中 / 加载成功（iframe）/ 加载失败三态；失败不自动重试。
   ========================================================= */

import React, { useEffect, useRef, useState } from 'react';
import { Button, message } from 'antd';
import { useNavigate } from 'react-router-dom';
import { Crumb } from './ui';
import { HALL_MOCK } from './hall-mock';

type State = 'loading' | 'ok' | 'fail';

export function AuctionHallPage() {
  const navigate = useNavigate();
  const [state, setState] = useState<State>('loading');
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = (delay: number) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    setState('loading');
    timerRef.current = setTimeout(() => setState('ok'), delay);
  };
  useEffect(() => {
    load(1200);
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return (
    <div style={{ width: 1200, margin: '0 auto', padding: '20px 0' }}>
      <style>{'@keyframes hallSpin{to{transform:rotate(360deg)}}'}</style>
      <Crumb items={[<a key="h" onClick={() => navigate('/portal/home')} style={{ cursor: 'pointer' }}>首页</a>, '竞拍大厅']} />
      <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        竞拍大厅由外部竞拍平台承载；加载失败<b>不自动重试</b>，需手动点击重试。
      </div>

      {/* 概要条 */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '16px 24px', marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 16 }}>
        <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap', fontSize: 13 }}>
          <span>
            <span style={{ color: 'rgba(0,0,0,.45)', marginRight: 8 }}>当前标的</span>
            渝中区机关事务管理局办公家具一批处置（XJZC-2026-0048）
          </span>
          <span>
            <span style={{ color: 'rgba(0,0,0,.45)', marginRight: 8 }}>竞价时段</span>
            2026-10-16 09:00 ~ 11:00
          </span>
          <span>
            <span style={{ color: 'rgba(0,0,0,.45)', marginRight: 8 }}>状态</span>
            <span style={{ background: '#e6f4ff', color: '#1677ff', fontSize: 12, padding: '1px 8px', borderRadius: 3 }}>竞价中</span>
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button onClick={() => { load(1400); message.info('重新加载竞拍大厅'); }}>重新加载</Button>
          <Button onClick={() => setState('fail')}>模拟加载失败</Button>
        </div>
      </div>

      {/* 外框三态 */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, overflow: 'hidden' }}>
        {state === 'loading' && (
          <div style={{ padding: '120px 0', textAlign: 'center', color: 'rgba(0,0,0,.45)' }}>
            <div style={{ width: 28, height: 28, margin: '0 auto 16px', border: '3px solid #e6f4ff', borderTopColor: '#1677ff', borderRadius: '50%', animation: 'hallSpin 1s linear infinite' }} />
            正在加载竞拍大厅…
          </div>
        )}
        {state === 'ok' && <iframe title="竞拍大厅" srcDoc={HALL_MOCK} style={{ display: 'block', width: '100%', height: 720, border: 0 }} />}
        {state === 'fail' && (
          <div style={{ padding: '100px 0', textAlign: 'center' }}>
            <div style={{ fontSize: 44 }}>⚠️</div>
            <div style={{ fontSize: 16, fontWeight: 600, margin: '12px 0 8px' }}>竞拍大厅加载失败，请稍后重试</div>
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 18 }}>
              可能原因：竞拍平台服务不可用或网络异常。门户端不会自动重试，以避免重复提交竞价。
            </div>
            <Button type="primary" onClick={() => load(1200)}>重试</Button>
          </div>
        )}
      </div>
    </div>
  );
}
