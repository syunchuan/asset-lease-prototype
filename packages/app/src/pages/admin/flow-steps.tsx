/* =========================================================
   流程步骤条（受托方交易流程，2026-11-11 用户裁决：受托方操作的
   每个环节页顶部展示步骤导航）
   - 步骤集合与当前环节由 rules.flowSteps（竞价方式 × 是否启用评审）派生
   - 版式与项目详情 / 开标室 / 开标结果确认 / 结果公告发布页内联步骤条一致
   ========================================================= */

import React from 'react';
import { rules } from '../../domain';
import type { BidMode, FlowMode } from '../../domain';

export function FlowSteps({
  bidMode,
  evalOn,
  flowMode,
  current,
}: {
  bidMode: BidMode;
  evalOn: boolean;
  flowMode?: FlowMode;
  /** 当前环节步骤名（如「资格审核 / 评审 / 开标」），不在步骤集合中时高亮第一步 */
  current: string;
}) {
  const steps = rules.flowSteps(bidMode, evalOn, flowMode || 'dispose');
  const curStep = Math.max(0, steps.indexOf(current));
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap', marginBottom: 16 }}>
      {steps.map((label, i) => {
        const done = i < curStep;
        const isCur = i === curStep;
        return (
          <span
            key={label}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              color: done || isCur ? '#1890ff' : 'rgba(0,0,0,.45)',
              fontWeight: isCur ? 500 : undefined,
            }}
          >
            <span
              style={{
                display: 'inline-flex', width: 22, height: 22, borderRadius: '50%', fontSize: 12,
                alignItems: 'center', justifyContent: 'center',
                background: done || isCur ? '#1890ff' : '#f0f0f0', color: done || isCur ? '#fff' : 'rgba(0,0,0,.45)',
              }}
            >
              {done ? '✓' : i + 1}
            </span>
            {label}
          </span>
        );
      })}
    </div>
  );
}
