/* =========================================================
   交易表单共用字段单源（发布页 publish-form / 补遗页 Addendum 共用）
   2026-11-26 用户裁决封装：发布页与补遗页的「报名开始时间 / 报名倒计时 /
   资格审核时长 / 竞价时长 / 延时周期 / 标的图片上传」等字段组件在此单源维护，
   公示口径、样式或文案调整只改本文件，两页自动同步。
   布局复用发布页 FormItem（160px 标签 + 右输入），补遗页直接获得同视觉。
   值回调采用细粒度 patch（TradePatch），由调用方自行映射到各自的状态/总线。
   ========================================================= */

import React from 'react';
import { Alert, InputNumber, Radio } from 'antd';
import { FormItem } from './publish-form';
import { DateTimeField } from './datetime-fields';

/** 共用时间字段的值补丁（均为 Target 的时间相关字段子集） */
export type TradePatch = {
  signupStartMode?: string;
  signupStart?: string;
  regDuration?: number;
  auditDuration?: number;
  quoteHours?: number;
  quoteMinutes?: number;
  delayCycle?: number;
};

/** 报名开始时间（固定期限 / 倒计时〔长期挂网〕模式共用，2026-11-26 用户裁决：两模式设置一致） */
export function SignupStartFields({
  mode,
  start,
  disabled,
  onChange,
  error,
  fieldId,
  before,
}: {
  mode?: string;
  start?: string;
  disabled?: boolean;
  onChange: (patch: TradePatch) => void;
  /** 校验错误（仅发布页「下一步」校验态使用） */
  error?: string;
  fieldId?: string;
  /** 报名截止时间（2026-12-25 用户裁决：自定义报名开始时间须早于报名截止时间，日历面板直接禁选） */
  before?: string;
}) {
  return (
    <>
      <FormItem label="报名开始时间" required wide help="仅「自定义」时需要选择具体开始时间" disabled={disabled}>
        <Radio.Group
          value={mode || 'publish'}
          disabled={disabled}
          onChange={(e) => onChange({ signupStartMode: e.target.value })}
        >
          <Radio value="publish">发布公告后即可报名</Radio>
          <Radio value="halfHour">发布公告后半小时开始报名</Radio>
          <Radio value="custom">自定义</Radio>
        </Radio.Group>
      </FormItem>
      {(mode || 'publish') === 'custom' && (
        <FormItem label="自定义报名开始时间" required disabled={disabled} error={error} fieldId={fieldId}>
          <DateTimeField value={start} sep="T" before={before} disabled={disabled} title="须早于报名截止时间" onChange={(v) => onChange({ signupStart: v })} />
        </FormItem>
      )}
    </>
  );
}

/** 倒计时竞价〔长期挂网〕报名设置：报名倒计时 + 资格审核时长（2026-11-26 用户裁决新增） */
export function RegCountdownFields({
  regDuration,
  auditDuration,
  disabled,
  onChange,
}: {
  regDuration: number;
  auditDuration: number;
  disabled?: boolean;
  onChange: (patch: TradePatch) => void;
}) {
  return (
    <>
      <FormItem
        label="报名倒计时"
        required
        help="有人提交报价后开始报名倒计时，倒计时结束后关闭报名入口；默认 24 小时"
        disabled={disabled}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
          <InputNumber min={1} style={{ flex: 1 }} value={regDuration} disabled={disabled} onChange={(v) => onChange({ regDuration: Number(v) || 24 })} />
          <span>小时</span>
        </div>
      </FormItem>
      <FormItem
        label="资格审核时长"
        required
        help="报名倒计时结束后自动开始资格审核，持续此时长；预审结束后自动开始竞价；默认 24 小时"
        disabled={disabled}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
          <InputNumber min={1} style={{ flex: 1 }} value={auditDuration} disabled={disabled} onChange={(v) => onChange({ auditDuration: Number(v) || 24 })} />
          <span>小时</span>
        </div>
      </FormItem>
      <Alert
        type="info"
        showIcon
        style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }}
        message={<>倒计时模式下<b>不设置</b>报名截止时间与竞价开始时间：有人报价即触发报名倒计时，无人报价时报名持续开放。</>}
      />
    </>
  );
}

/** 倒计时竞价〔长期挂网〕竞价时间：竞价时长 + 延时周期（2026-11-26 用户裁决新增） */
export function CountdownBidFields({
  quoteHours,
  quoteMinutes,
  delayCycle,
  disabled,
  onChange,
  error,
  fieldId,
}: {
  quoteHours: number;
  quoteMinutes: number;
  delayCycle: number;
  disabled?: boolean;
  onChange: (patch: TradePatch) => void;
  /** 校验错误（仅发布页「下一步」校验态使用，对应竞价时长 ≥1 小时） */
  error?: string;
  fieldId?: string;
}) {
  return (
    <>
      <FormItem
        label="竞价时长"
        required
        help="资格审核结束后自动开始竞价，持续此时长；不能短于 1 小时"
        disabled={disabled}
        error={error}
        fieldId={fieldId}
      >
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', maxWidth: 320 }}>
          <InputNumber min={0} style={{ flex: 1, minWidth: 0 }} value={quoteHours} disabled={disabled} onChange={(v) => onChange({ quoteHours: Number(v) || 0 })} />
          <span style={{ whiteSpace: 'nowrap' }}>小时</span>
          <InputNumber min={0} style={{ flex: 1, minWidth: 0 }} value={quoteMinutes} disabled={disabled} onChange={(v) => onChange({ quoteMinutes: Number(v) || 0 })} />
          <span style={{ whiteSpace: 'nowrap' }}>分钟</span>
        </div>
      </FormItem>
      <FormItem
        label="延时周期"
        required
        help="竞价结束前一个延时周期内有人出价，竞价倒计时自动顺延一个延时周期；默认 5 分钟"
        disabled={disabled}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, maxWidth: 260 }}>
          <InputNumber min={1} style={{ flex: 1 }} value={delayCycle} disabled={disabled} onChange={(v) => onChange({ delayCycle: Number(v) || 5 })} />
          <span>分钟</span>
        </div>
      </FormItem>
      <Alert
        type="info"
        showIcon
        style={{ marginLeft: 160, maxWidth: 720, marginBottom: 12 }}
        message={<>倒计时模式下<b>不设置</b>竞价开始与截止时间：资格审核结束后自动开始竞价；<b>竞价截止时点以竞价倒计时所产生的延时时间为最终结束时间</b>；无人报名时本标的长期挂网。</>}
      />
    </>
  );
}

/** 标的图片上传（发布页 / 补遗页共用单源，2026-11-26 用户裁决：两页样式统一为缩略图网格 + 上传宫格） */
export function TargetImagesFields({
  count,
  disabled,
  onChange,
  marker,
  help,
}: {
  count: number;
  disabled?: boolean;
  onChange: (count: number) => void;
  /** 输入框右侧附加标记（发布页「建议修改」标记透传） */
  marker?: React.ReactNode;
  help?: React.ReactNode;
}) {
  return (
    <FormItem label="标的图片" wide marker={marker} help={help} disabled={disabled}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {Array.from({ length: count }).map((_, i) => (
          <div
            key={i}
            style={{
              width: 88,
              height: 88,
              border: '1px solid #d9d9d9',
              borderRadius: 6,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 12,
              color: 'rgba(0,0,0,.45)',
              position: 'relative',
              background: '#fafafa',
            }}
          >
            <span>图 {i + 1}</span>
            {!disabled && (
              <span
                style={{ position: 'absolute', top: 2, right: 6, color: '#ff4d4f', cursor: 'pointer' }}
                onClick={() => onChange(Math.max(0, count - 1))}
              >
                ✕
              </span>
            )}
          </div>
        ))}
        <div
          onClick={() => !disabled && onChange(count + 1)}
          style={{
            width: 88,
            height: 88,
            border: '1px dashed #bfbfbf',
            borderRadius: 6,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#1890ff',
            cursor: disabled ? 'not-allowed' : 'pointer',
          }}
        >
          <span style={{ fontSize: 20 }}>＋</span>
          <span>上传</span>
        </div>
      </div>
    </FormItem>
  );
}
