/* =========================================================
   优先权人录入（公告发布页 / 补遗编辑页共用，2026-11-23 C-97）
   - 在库：组织机构选择（原型以 toast 模拟选择器）
   - 不在库：优先权人名称 + 证件号——
     仅企业用户＝18 位统一社会信用代码（后端接入天眼查核实名称一致性，原型模拟核实）；
     企业用户或个人用户＝单文本框按输入内容自动识别、分别校验（身份证号做有效性检查）
   - 不在库时提供注册分享链接（一键拷贝注册地址，供优先权人注册后报名）
   - 行版式与 FormItem / FI 一致：左标签固定 160px + 右输入 420px（REQ-18D ①、AC-51）
   ========================================================= */
import React, { useState } from 'react';
import { Button, Input, Radio, message } from 'antd';

export type BuyerType = 'enterprise' | 'both';

export interface PriorityTenantValue {
  /** 优先权人是否在库 */
  inLibrary: boolean;
  /** 优先权人名称（企业名称 / 个人姓名；在库时来自组织机构选择） */
  name: string;
  /** 证件号：统一社会信用代码 / 身份证号（不在库时录入） */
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
    return '仅企业竞买：请输入 18 位统一社会信用代码，不支持身份证号';
  }
  if (CREDIT_RE.test(v)) return null;
  if (buyerType === 'enterprise') return '统一社会信用代码格式不正确（应为 18 位）';
  if (ID_RE.test(v)) return null;
  return '无法识别证件号类型：请输入 18 位统一社会信用代码或 18 位身份证号';
}

/** 注册分享链接（不在库优先权人注册入口，原型演示地址） */
function shareLink(): string {
  return window.location.origin + '/portal/register?invite=priority';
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
  /** 随标的「竞买方用户类型要求」分化提示与校验（AC-51 第 4 条） */
  buyerType: BuyerType;
  disabled?: boolean;
  /** 输入框右侧「建议修改」标记（2026-11-25 用户裁决：复制标的时优先权人名称/证件号一并标记） */
  markers?: { name?: React.ReactNode; cert?: React.ReactNode };
}) {
  const set = (p: Partial<PriorityTenantValue>) => onChange({ ...value, ...p });
  /** 核实结果内联反馈：''＝未核实；ok=true 校验通过 */
  const [certMsg, setCertMsg] = useState('');
  const [certOk, setCertOk] = useState(false);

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
    message.success('注册地址已拷贝，可粘贴分享给优先权人');
  };

  const certHelp =
    buyerType === 'enterprise'
      ? '仅企业竞买：输入 18 位统一社会信用代码，提交后由后端接入天眼查核实名称一致性'
      : '企业请输入 18 位统一社会信用代码；个人请输入 18 位身份证号（按输入内容自动识别并分别校验）';

  return (
    <div style={{ opacity: disabled ? 0.55 : undefined }}>
      <Row label="优先权人是否在库" help="在库＝组织机构中已有的单位；不在库＝库外录入名称与证件号，并提供注册分享链接">
        <Radio.Group
          value={value.inLibrary ? 'in' : 'out'}
          disabled={disabled}
          onChange={(e) => set({ inLibrary: e.target.value === 'in' })}
        >
          <Radio value="in">在库</Radio>
          <Radio value="out">不在库</Radio>
        </Radio.Group>
      </Row>
      {value.inLibrary ? (
        <Row label="优先权人 / 优先权机构" required>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <Input value={value.name} disabled={disabled} placeholder="请选择优先权人（组织）" readOnly style={{ flex: 1, background: '#fafafa' }} />
            <Button disabled={disabled} onClick={() => message.info('打开组织机构选择器：按单位名称搜索并选定优先权人')}>
              选择
            </Button>
            {markers?.name}
          </div>
        </Row>
      ) : (
        <>
          <Row label="优先权人名称" required help="不在库优先权人名称用于公告公示与定标环节人工匹配（须人工确认）">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <Input
                value={value.name}
                disabled={disabled}
                placeholder="请输入优先权人名称（企业名称 / 个人姓名）"
                onChange={(e) => set({ name: e.target.value })}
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
                onChange={(e) => set({ cert: e.target.value })}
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
          <Row label="注册分享链接" help="点击拷贝注册地址（按当前访问域名自动拼接）分享给优先权人，注册后即可报名参与竞买">
            <Button disabled={disabled} onClick={copyLink}>
              拷贝注册链接
            </Button>
          </Row>
        </>
      )}
    </div>
  );
}
