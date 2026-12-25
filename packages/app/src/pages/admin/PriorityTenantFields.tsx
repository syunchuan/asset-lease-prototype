/* =========================================================
   原承租人录入（公告发布页 / 补遗编辑页共用，2026-11-23 C-97；2026-12-25 Q8 用户裁决改造）
   - 统一为「选择组织机构」+ 手动录入两条入口，页面不再让用户选是否在库：
     选中组织＝在库（自动带出名称 / 证件号）；未选组织、手动填写＝库外录入；
   - 库外：原承租人名称 + 证件号——
     仅企业用户＝18 位统一社会信用代码（后端接入天眼查核实名称一致性，原型模拟核实）；
     企业用户或个人用户＝单文本框按输入内容自动识别、分别校验（身份证号做有效性检查）
   - 提供注册分享链接（一键拷贝注册地址，供原承租人注册后报名）
   - 行版式与 FormItem / FI 一致：左标签固定 160px + 右输入 420px（REQ-18D ①、AC-51）
   ========================================================= */
import React, { useState } from 'react';
import { Button, Input, message } from 'antd';
import { OrgPicker } from '../org-picker';

export type BuyerType = 'enterprise' | 'both';

export interface PriorityTenantValue {
  /** 原承租人是否在库（由系统按是否选定组织机构自动判定，页面不再让用户选择） */
  inLibrary: boolean;
  /** 原承租人名称（企业名称 / 个人姓名；在库时来自组织机构选择） */
  name: string;
  /** 证件号：统一社会信用代码 / 身份证号（在库时自动带出；库外时录入） */
  cert: string;
}

/** 18 位统一社会信用代码（GB 32100-2015 字符集） */
const CREDIT_RE = /^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/;
/** 18 位身份证号（末位可为校验位 X） */
const ID_RE = /^\d{17}[\dXx]$/;

/** 证件号识别与校验：返回 null＝通过，否则为错误文案（AC-51 第 4 条） */
export function certError(cert: string, buyerType: BuyerType): string | null {
  const v = (cert || '').trim();
  if (!v) return '请输入证件号';
  if (ID_RE.test(v) && buyerType === 'enterprise') {
    return '仅企业参与：请输入 18 位统一社会信用代码，不支持身份证号';
  }
  if (CREDIT_RE.test(v)) return null;
  if (buyerType === 'enterprise') return '统一社会信用代码格式不正确（应为 18 位）';
  if (ID_RE.test(v)) return null;
  return '无法识别证件号类型：请输入 18 位统一社会信用代码或 18 位身份证号';
}

/** 注册分享链接（库外原承租人注册入口，原型演示地址） */
function shareLink(): string {
  return window.location.origin + '/portal/register?invite=priority';
}

/** 在库组织机构自动带出的证件号（原型演示：按组织名称生成合法 18 位统一社会信用代码） */
function orgCert(name: string): string {
  const sum = name.split('').reduce((a, c) => a + c.charCodeAt(0), 0);
  return '91500103MA5U' + String(100000 + (sum % 900000)).slice(-6);
}

/** 与 FormItem / FI 同款行版式：左标签 160px + 右输入 420px */
function Row({ label, required, help, children }: {
  label: React.ReactNode; required?: boolean; help?: React.ReactNode; children?: React.ReactNode;
}) {
  return (
    <div style={{ display: 'flex', marginBottom: 12 }}>
      <label style={{ flex: '0 0 160px', paddingTop: 5, lineHeight: '22px', color: 'rgba(0,0,0,.65)' }}>
        {required && <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>}
        {label}
      </label>
      <div style={{ flex: 1, minWidth: 0, maxWidth: 420, display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: 32 }}>
        {children}
        {help && <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>{help}</div>}
      </div>
    </div>
  );
}

export function PriorityTenantFields({ value, onChange, buyerType, disabled, markers }: {
  value: PriorityTenantValue;
  onChange: (v: PriorityTenantValue) => void;
  /** 随标的「竞租方 / 竞租方/竞买方用户类型要求」分化提示与校验（AC-51 第 4 条） */
  buyerType: BuyerType;
  disabled?: boolean;
  /** 输入框右侧「建议修改」标记（2026-11-25 用户裁决：复制标的时原承租人名称/证件号一并标记） */
  markers?: { name?: React.ReactNode; cert?: React.ReactNode };
}) {
  const set = (p: Partial<PriorityTenantValue>) => onChange({ ...value, ...p });
  /** 核实结果内联反馈：''＝未核实；ok=true 校验通过 */
  const [certMsg, setCertMsg] = useState('');
  const [certOk, setCertOk] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);

  const verify = () => {
    const err = certError(value.cert, buyerType);
    if (err) {
      setCertMsg(err);
      setCertOk(false);
      message.error(err);
      return;
    }
    const ok = ID_RE.test(value.cert.trim())
      ? '身份证号校验通过（个人用户）'
      : '天眼查核实通过：企业「' + (value.name || '（未填名称）') + '」与统一社会信用代码一致';
    setCertMsg(ok);
    setCertOk(true);
    message.success(ok);
  };

  const copyLink = async () => {
    const url = shareLink();
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = url;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    message.success('注册地址已拷贝，可粘贴分享给原承租人');
  };

  const certHelp =
    buyerType === 'enterprise'
      ? '仅企业参与：输入 18 位统一社会信用代码，提交后核实名称一致性'
      : '企业请输入 18 位统一社会信用代码；个人请输入 18 位身份证号（按输入内容自动识别并分别校验）';

  return (
    <div style={{ opacity: disabled ? 0.55 : undefined }}>
      <Row label="选择组织机构" help="从组织机构中选定原承租人（在库），自动带出名称与证件号；也可在下方直接手动录入库外原承租人">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Button disabled={disabled} onClick={() => setPickerOpen(true)}>
            选择组织机构
          </Button>
          {value.inLibrary && value.name && (
            <span style={{ fontSize: 12, color: '#52c41a' }}>已选定：{value.name}</span>
          )}
        </div>
      </Row>
      <Row label="原承租人名称" required help="用于公告公示与定标环节人工匹配（须人工确认）；手动修改名称后按库外原承租人提交">
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Input
            value={value.name}
            disabled={disabled}
            placeholder="请输入原承租人名称（企业名称 / 个人姓名）"
            onChange={(e) => set({ name: e.target.value, inLibrary: false })}
          />
          {markers?.name}
        </div>
      </Row>
      <Row label="证件号" required help={certHelp}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}>
          <Input
            value={value.cert}
            disabled={disabled}
            placeholder={buyerType === 'enterprise' ? '18 位统一社会信用代码' : '18 位统一社会信用代码 / 18 位身份证号'}
            onChange={(e) => set({ cert: e.target.value, inLibrary: false })}
          />
          <Button style={{ flex: 'none' }} disabled={disabled || !(value.cert || '').trim()} onClick={verify}>
            核实
          </Button>
          {markers?.cert}
        </div>
        {certMsg && (
          <div style={{ fontSize: 12, marginTop: 4, color: certOk ? '#52c41a' : '#ff4d4f' }}>
            {certMsg}
          </div>
        )}
      </Row>
      <Row label="注册分享链接" help="点击拷贝注册地址（按当前访问域名自动拼接）分享给库外原承租人，注册后即可报名参与">
        <Button disabled={disabled} onClick={copyLink}>
          拷贝注册链接
        </Button>
      </Row>
      <OrgPicker
        open={pickerOpen}
        title="选择原承租人（组织机构）"
        current={value.inLibrary ? value.name : ''}
        onClose={() => setPickerOpen(false)}
        onPick={(name: string) => {
          set({ inLibrary: true, name, cert: orgCert(name) });
          setCertMsg('');
          setCertOk(false);
          setPickerOpen(false);
          message.success('已选择组织机构：' + name);
        }}
      />
    </div>
  );
}
