/* =========================================================
   从已有标的带入 —— 字段级勾选与竞价方式/模式兼容判定单源
   2026-12-24 用户裁决：公告发布页 FillInformation 与补遗页 Addendum 共用；
   标的列表左对齐、条目细化到字段、弹框内实时提示不可复制的标的与字段、
   不展示「默认全选 / 默认一个都不选」等无关说明。
   ========================================================= */

import React from 'react';
import { Alert, Checkbox, Collapse, Modal } from 'antd';
import { flowTerms } from '../../domain';
import type { AuctionSubMode, BidMode, FlowMode, WinRule } from '../../domain';

export type ModeInfo = { mode: BidMode; auctionSubMode?: AuctionSubMode; winRule?: WinRule };

/** all=任意标的；mode=竞价方式一致；win-rule=竞价方式+成交方式一致；sub-mode=竞价方式+竞价模式一致 */
export type CopyScope = 'all' | 'mode' | 'win-rule' | 'sub-mode';

export type CopyField = {
  key: string;
  label: string;
  scope: CopyScope;
  /** 一个界面字段对应的底层字段 key（默认 [key]） */
  keys?: string[];
  /** 补遗页变更标签别名（与发布页标签不同时） */
  aliases?: string[];
};

export type CopySection = { key: string; label: string; fields: CopyField[] };

export type CopyTargetItem = { key: string; label: string; mode: ModeInfo };

/** 分区 → 字段（与标的面板分区、字段标签对齐；主体 / 保证金术语按流转方式切换，2026-12-25 Q1/Q12） */
export function copySections(flowMode: FlowMode = 'dispose'): CopySection[] {
  const ft = flowTerms(flowMode);
  return [
  {
    key: 'basic',
    label: '标的基本信息',
    fields: [
      { key: 'name', label: '标的名称', scope: 'all' },
      { key: 'short', label: '标的简称', scope: 'all' },
      { key: 'category', label: '标的类别', scope: 'all' },
      { key: 'area', label: '面积', scope: 'all', aliases: ['面积（㎡）'] },
      { key: 'location', label: '所在地', scope: 'all', keys: ['province', 'city', 'district'] },
      { key: 'address', label: '详细地址', scope: 'all' },
      { key: 'desc', label: '标的描述', scope: 'all' },
      { key: 'imgs', label: '标的图片', scope: 'all' },
    ],
  },
  {
    key: 'mode',
    label: '竞价方式',
    fields: [
      { key: 'mode', label: '竞价方式', scope: 'mode' },
      { key: 'winRule', label: '成交方式', scope: 'win-rule' },
      { key: 'auctionSubMode', label: '竞价模式', scope: 'sub-mode' },
    ],
  },
  {
    key: 'price',
    label: '价格与保证金',
    fields: [
      { key: 'pricingMode', label: '月租金计价方式', scope: 'all' },
      { key: 'stockLimit', label: '底价（月租金）', scope: 'all' },
      { key: 'price', label: '底价', scope: 'all', aliases: ['底价'] },
      { key: 'priceIncrement', label: '加价幅度', scope: 'mode' },
    ],
  },
  {
    key: 'time',
    label: '时间设置',
    fields: [
      { key: 'signupStartMode', label: '报名开始时间', scope: 'all' },
      { key: 'signupStart', label: '自定义报名开始时间', scope: 'all' },
      { key: 'signupEnd', label: '报名截止时间', scope: 'sub-mode' },
      { key: 'signupAuditEnd', label: '报名审核截止时间', scope: 'sub-mode' },
      { key: 'auctionStart', label: '竞价开始时间', scope: 'sub-mode' },
      { key: 'auctionEnd', label: '竞价结束时间', scope: 'sub-mode', aliases: ['竞拍截止时间（自动重算）'] },
      { key: 'bidDuration', label: '竞价时长', scope: 'sub-mode', keys: ['quoteHours', 'quoteMinutes'] },
      { key: 'regDuration', label: '报名倒计时', scope: 'sub-mode' },
      { key: 'auditDuration', label: '资格审核时长', scope: 'sub-mode' },
      { key: 'delayCycle', label: '延时周期', scope: 'sub-mode' },
      { key: 'quoteTimeMode', label: '报价时间模式', scope: 'mode' },
      { key: 'quoteStart', label: '报价开始时间', scope: 'mode' },
      { key: 'quoteEnd', label: '报价截止时间', scope: 'mode' },
      { key: 'autoDelay', label: '启用自动延期', scope: 'mode' },
      { key: 'delayTimeValue', label: '延期时间（天）', scope: 'mode' },
    ],
  },
  {
    key: 'rule',
    label: '成交规则',
    fields: [
      { key: 'minBidders', label: '参与且满足要求' + ft.party + '（不少于）', scope: 'mode' },
      { key: 'responseRequired', label: '响应文件', scope: 'win-rule' },
      { key: 'responseNote', label: '响应文件要求', scope: 'win-rule' },
    ],
  },
  {
    key: 'req',
    label: ft.party + '要求',
    fields: [
      { key: 'buyerType', label: ft.party + '用户类型要求', scope: 'all' },
      { key: 'bidRequirements', label: '其他' + ft.party + '要求', scope: 'all', aliases: ['竞买要求', '其他竞买要求'] },
      { key: 'quals', label: '必传资质上传要求', scope: 'all' },
      { key: 'priorityRight', label: '原承租人优先承租权', scope: 'all' },
      { key: 'priorityTenant', label: '原承租人', scope: 'all', aliases: ['原承租人名称与证件号'], keys: ['priorityTenant', 'priorityInLibrary'] },
      { key: 'priorityTenantCert', label: '原承租人证件号', scope: 'all' },
    ],
  },
  { key: 'attach', label: '相关附件', fields: [{ key: 'attaches', label: '相关附件', scope: 'all' }] },
  {
    key: 'deposit',
    label: ft.deposit,
    fields: [
      { key: 'depositRequired', label: '是否缴纳保证金', scope: 'all' },
      { key: 'depositWay', label: ft.deposit + '缴纳方式', scope: 'all', aliases: ['保证金缴纳方式'] },
      { key: 'deposit', label: ft.deposit + '金额', scope: 'all', aliases: ['保证金金额'] },
      { key: 'depositBank', label: '开户行', scope: 'all' },
      { key: 'depositAccountName', label: '账户名', scope: 'all' },
      { key: 'depositAccountNo', label: '账号', scope: 'all' },
    ],
  },
  ];
}

export const COPY_SECTIONS: CopySection[] = copySections('dispose');
export const COPY_FIELDS: CopyField[] = COPY_SECTIONS.flatMap((s) => s.fields);

/** 字段是否允许从 src 复制到 dst */
export function fieldCopyable(scope: CopyScope, src: ModeInfo, dst: ModeInfo): boolean {
  if (scope === 'all') return true;
  if (src.mode !== dst.mode) return false;
  if (scope === 'mode') return true;
  if (scope === 'win-rule') return (src.winRule || 'price') === (dst.winRule || 'price');
  return src.mode === 'auction'
    ? (src.auctionSubMode || 'standard') === (dst.auctionSubMode || 'standard')
    : true;
}

export function modeText(m: ModeInfo): string {
  if (m.mode === 'auction') {
    return '在线竞价·' + ((m.auctionSubMode || 'standard') === 'countdown' ? '倒计时竞价' : '固定期限竞价');
  }
  return '一次报价·' + ((m.winRule || 'price') === 'score' ? '评分最高成交' : '报价最高成交');
}

/** 复制时被兼容规则拦下的标的与字段明细 */
export function incompatibleDetail(
  sourceMode: ModeInfo,
  targets: CopyTargetItem[],
  selectedTargets: string[],
  selectedFields: string[],
  sections: CopySection[],
): { target: string; mode: string; fields: string[] }[] {
  const fields = sections.flatMap((s) => s.fields).filter((f) => selectedFields.includes(f.key));
  if (!fields.length) return [];
  return selectedTargets.flatMap((key) => {
    const t = targets.find((x) => x.key === key);
    if (!t) return [];
    const blocked = fields.filter((f) => !fieldCopyable(f.scope, sourceMode, t.mode)).map((f) => f.label);
    return blocked.length ? [{ target: t.label, mode: modeText(t.mode), fields: blocked }] : [];
  });
}

/** 从已有标的带入弹框（两处页面共用，保证字段清单、兼容判定与提示口径一致） */
export function CopyToTargetModal({
  open,
  sourceMode,
  targets,
  sections,
  selectedTargets,
  selectedFields,
  onTargetsChange,
  onFieldsChange,
  onCancel,
  onOk,
}: {
  open: boolean;
  sourceMode: ModeInfo;
  targets: CopyTargetItem[];
  sections: CopySection[];
  selectedTargets: string[];
  selectedFields: string[];
  onTargetsChange: (keys: string[]) => void;
  onFieldsChange: (keys: string[]) => void;
  onCancel: () => void;
  onOk: () => void;
}) {
  const issues = incompatibleDetail(sourceMode, targets, selectedTargets, selectedFields, sections);
  const allKeys = targets.map((t) => t.key);
  return (
    <Modal
      open={open}
      title="从已有标的带入"
      width={680}
      onCancel={onCancel}
      onOk={onOk}
      okText="确认复制"
      cancelText="取消"
      bodyStyle={{ paddingTop: 12, paddingBottom: 12 }}
    >
      <div style={{ maxHeight: '52vh', overflowY: 'auto', textAlign: 'left' }}>
        <div style={{ fontWeight: 600, marginBottom: 8 }}>选择目标标的</div>
        <div style={{ marginBottom: 6 }}>
          <Checkbox
            indeterminate={selectedTargets.length > 0 && selectedTargets.length < allKeys.length}
            checked={allKeys.length > 0 && selectedTargets.length === allKeys.length}
            onChange={(e) => onTargetsChange(e.target.checked ? allKeys : [])}
          >
            全选
          </Checkbox>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px 16px', marginBottom: 14 }}>
          {targets.map((t) => (
            <Checkbox
              key={t.key}
              checked={selectedTargets.includes(t.key)}
              onChange={(e) => onTargetsChange(e.target.checked ? Array.from(new Set([...selectedTargets, t.key])) : selectedTargets.filter((x) => x !== t.key))}
            >
              {t.label}
            </Checkbox>
          ))}
        </div>
        <div style={{ fontWeight: 600, marginBottom: 8 }}>选择要复制的条目</div>
        <Collapse defaultActiveKey={[]} style={{ background: '#fff' }}>
          {sections.map((s) => {
            const keys = s.fields.map((f) => f.key);
            const picked = keys.filter((k) => selectedFields.includes(k));
            return (
              <Collapse.Panel
                key={s.key}
                header={
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <b>{s.label}</b>
                    <span style={{ fontSize: 12, fontWeight: 400, color: picked.length ? '#1677ff' : 'rgba(0,0,0,.45)' }}>
                      已选 {picked.length}/{keys.length}
                    </span>
                  </span>
                }
                extra={
                  <span onClick={(e) => e.stopPropagation()}>
                    <Checkbox
                      checked={keys.length > 0 && picked.length === keys.length}
                      indeterminate={picked.length > 0 && picked.length < keys.length}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => onFieldsChange(e.target.checked ? Array.from(new Set([...selectedFields, ...keys])) : selectedFields.filter((k) => !keys.includes(k)))}
                    >
                      全选
                    </Checkbox>
                  </span>
                }
              >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '6px 12px', paddingLeft: 8 }}>
                  {s.fields.map((f) => (
                    <Checkbox
                      key={f.key}
                      checked={selectedFields.includes(f.key)}
                      onChange={(e) => onFieldsChange(e.target.checked ? Array.from(new Set([...selectedFields, f.key])) : selectedFields.filter((k) => k !== f.key))}
                    >
                      {f.label}
                    </Checkbox>
                  ))}
                </div>
              </Collapse.Panel>
            );
          })}
        </Collapse>
      </div>
      {issues.length > 0 && (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 10 }}
          message="因竞价方式或竞价模式不一致，以下内容无法复制到对应标的，将自动跳过"
          description={
            <div style={{ fontSize: 12, lineHeight: '20px' }}>
              {issues.map((x) => (
                <div key={x.target}>· {x.target}（{x.mode}）：{x.fields.join('、')}</div>
              ))}
            </div>
          }
        />
      )}
    </Modal>
  );
}
