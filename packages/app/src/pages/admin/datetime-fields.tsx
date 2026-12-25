/* =========================================================
   时间 / 日期选择控件（antd 4 DatePicker + moment）
   2026-12-25 用户裁决：
   - 全部时间/日期选择改用 antd 控件，选择精度到分钟「YYYY-MM-DD HH:mm」（日期控件「YYYY-MM-DD」）；
   - 既有「须晚于 / 须早于 / 可选范围 9:00~18:00」提示做成日历面板上的真实禁选限制
     （disabledDate / disabledTime），原有校验与提示文案保持不变。
   - DateTimeField 的值字符串兼容「YYYY-MM-DD HH:mm」（补遗页内部格式）与
     「YYYY-MM-DDTHH:mm」（发布页 / datetime-local 口径）；输出分隔符由 sep 指定，不改各页内部数据格式与比较逻辑。
   - DateField 的值字符串为「YYYY-MM-DD」。
   ========================================================= */

import React from 'react';
import { DatePicker } from 'antd';
import moment, { type Moment } from 'moment';

const DT_INPUT_FORMATS = ['YYYY-MM-DD HH:mm', 'YYYY-MM-DDTHH:mm', 'YYYY-MM-DD HH:mm:ss', 'YYYY-MM-DDTHH:mm:ss'];

/** 解析时间字符串（空格或 T 分隔，兼容带秒历史值）；空/非法返回 null */
function parseDateTime(s?: string): Moment | null {
  if (!s) return null;
  const m = moment(String(s), DT_INPUT_FORMATS);
  return m.isValid() ? m : null;
}

const toMinute = (m: Moment) => m.hours() * 60 + m.minutes();

/** 「HH:mm」→ 当日分钟数；非法返回 null */
function hhmmToMinute(s: string): number | null {
  const p = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
  if (!p) return null;
  const h = Number(p[1]);
  const min = Number(p[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export interface DateTimeFieldProps {
  value?: string;
  onChange?: (v: string) => void;
  /** 输出分隔符：' '（默认＝补遗页内部 'YYYY-MM-DD HH:mm'）或 'T'（发布页 datetime-local 口径） */
  sep?: ' ' | 'T';
  disabled?: boolean;
  /** 须严格晚于该时刻（早于或等于禁选） */
  after?: string;
  /** 须严格早于该时刻（晚于或等于禁选） */
  before?: string;
  /** 可选时段（含端点，如 ['9:00', '18:00']） */
  hourRange?: [string, string];
  placeholder?: string;
  title?: string;
  style?: React.CSSProperties;
  allowClear?: boolean;
}

export function DateTimeField({
  value,
  onChange,
  sep = ' ',
  disabled,
  after,
  before,
  hourRange,
  placeholder,
  title,
  style,
  allowClear,
}: DateTimeFieldProps) {
  const afterM = parseDateTime(after);
  const beforeM = parseDateTime(before);
  const range = (() => {
    if (!hourRange) return null;
    const a = hhmmToMinute(hourRange[0]);
    const b = hhmmToMinute(hourRange[1]);
    return a != null && b != null && a <= b ? ([a, b] as const) : null;
  })();

  /** 某天是否存在满足 after / before / hourRange 的可选分钟 */
  const dayHasValid = (day: Moment) => {
    const d = day.clone().startOf('day');
    if (afterM && d.isBefore(afterM.clone().startOf('day'))) return false;
    if (beforeM && d.isAfter(beforeM.clone().startOf('day'))) return false;
    const lo = Math.max(
      afterM && d.isSame(afterM, 'day') ? toMinute(afterM) + 1 : 0,
      range ? range[0] : 0,
    );
    const hi = Math.min(
      beforeM && d.isSame(beforeM, 'day') ? toMinute(beforeM) - 1 : 24 * 60 - 1,
      range ? range[1] : 24 * 60 - 1,
    );
    return lo <= hi;
  };

  const disabledDate = (cur: Moment) => !dayHasValid(cur);

  const disabledTime = (cur: Moment | null) => {
    const d = cur || moment();
    const lo = Math.max(
      afterM && d.isSame(afterM, 'day') ? toMinute(afterM) + 1 : 0,
      range ? range[0] : 0,
    );
    const hi = Math.min(
      beforeM && d.isSame(beforeM, 'day') ? toMinute(beforeM) - 1 : 24 * 60 - 1,
      range ? range[1] : 24 * 60 - 1,
    );
    const valid = (t: number) => t >= lo && t <= hi;
    return {
      disabledHours: () => {
        const out: number[] = [];
        for (let h = 0; h < 24; h++) {
          let any = false;
          for (let m = 0; m < 60; m++) {
            if (valid(h * 60 + m)) { any = true; break; }
          }
          if (!any) out.push(h);
        }
        return out;
      },
      disabledMinutes: (hour: number) => {
        const out: number[] = [];
        for (let m = 0; m < 60; m++) if (!valid(hour * 60 + m)) out.push(m);
        return out;
      },
    };
  };

  const picker = (
    <DatePicker
      style={{ width: 260, ...style }}
      value={parseDateTime(value)}
      disabled={disabled}
      showTime={{ format: 'HH:mm' }}
      format="YYYY-MM-DD HH:mm"
      placeholder={placeholder || '请选择时间'}
      allowClear={allowClear !== false}
      disabledDate={disabledDate}
      disabledTime={disabledTime}
      onChange={(d) => onChange?.(d ? d.format(sep === 'T' ? 'YYYY-MM-DDTHH:mm' : 'YYYY-MM-DD HH:mm') : '')}
    />
  );
  /* DatePicker 不支持 title 属性：外包 span 保留原有悬停提示（须晚于 / 须早于 / 可选范围等） */
  return title ? <span title={title} style={{ display: 'inline-block' }}>{picker}</span> : picker;
}

export interface DateFieldProps {
  value?: string;
  onChange?: (v: string) => void;
  disabled?: boolean;
  /** 不早于该日期（含当日） */
  notBefore?: string;
  /** 不晚于该日期（含当日） */
  notAfter?: string;
  placeholder?: string;
  title?: string;
  style?: React.CSSProperties;
  allowClear?: boolean;
}

export function DateField({
  value,
  onChange,
  disabled,
  notBefore,
  notAfter,
  placeholder,
  title,
  style,
  allowClear,
}: DateFieldProps) {
  const m = value ? moment(value, 'YYYY-MM-DD', true) : null;
  const parsed = m && m.isValid() ? m : null;
  const minM = notBefore ? moment(notBefore, 'YYYY-MM-DD', true) : null;
  const maxM = notAfter ? moment(notAfter, 'YYYY-MM-DD', true) : null;
  const disabledDate = (cur: Moment) => {
    const d = cur.clone().startOf('day');
    if (minM && minM.isValid() && d.isBefore(minM, 'day')) return true;
    if (maxM && maxM.isValid() && d.isAfter(maxM, 'day')) return true;
    return false;
  };
  const picker = (
    <DatePicker
      style={{ width: 260, ...style }}
      value={parsed}
      disabled={disabled}
      format="YYYY-MM-DD"
      placeholder={placeholder || '请选择日期'}
      allowClear={allowClear !== false}
      disabledDate={disabledDate}
      onChange={(d) => onChange?.(d ? d.format('YYYY-MM-DD') : '')}
    />
  );
  return title ? <span title={title} style={{ display: 'inline-block' }}>{picker}</span> : picker;
}
