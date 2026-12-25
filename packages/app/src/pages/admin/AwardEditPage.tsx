/* =========================================================
   编辑通知书（独立页，步骤条 step 0）
   Implements: [REQ-151][C-91] 对齐老前端 awardEdit：
   通知书生成方式（系统生成 / 自行上传）→ 标题 → 履行起始期限（天数）
   → 是否包含部门落款（Switch）＋落款部门 → 落款日期；
   无「落款单位」输入（落款固定＝受托方）；
   底部「暂存 / 下一步（带必填校验保存并进签章页）/ 取消」。
   ========================================================= */

import React, { useState } from 'react';
import { Alert, Button, Input, InputNumber, Radio, Select, Switch, Tag, Upload, message } from 'antd';
import { PageWrap } from '../../ui';
import { awards, useStoreVersion } from '../../domain';
import type { AwardRow } from '../../domain';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AwardSteps, dealText, nowStamp } from './award/award-shared';
import { DateField } from './datetime-fields';

const DEMO_DEPTS = ['办公室', '业务一部', '业务二部', '财务部'];

export function AwardEditPage() {
  useStoreVersion();
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const pIdx = Number(sp.get('p'));
  const tIdx = Number(sp.get('t'));

  const row = awards.getRow(pIdx, tIdx);
  if (!row) {
    return (
      <PageWrap title="编辑通知书">
        <Alert type="warning" showIcon message="通知书不存在或未生成（结果公告发布后按成交标的自动创建）" style={{ marginBottom: 16 }} />
        <Button onClick={() => nav('/admin/award-manage')}>返回列表</Button>
      </PageWrap>
    );
  }
  return <AwardEditForm row={row} nav={nav} />;
}

function AwardEditForm({ row, nav }: { row: AwardRow; nav: ReturnType<typeof useNavigate> }) {
  const n = row.notice;
  const editable = n.state === 'save';

  const [mode, setMode] = useState<'system' | 'upload'>(n.generationMode || 'system');
  const [uploadName, setUploadName] = useState<string | undefined>(n.uploadName);
  const [title, setTitle] = useState(n.title);
  const [execDays, setExecDays] = useState(n.execDays);
  const [hasDeptSign, setHasDeptSign] = useState(!!n.hasDeptSign);
  const [deptName, setDeptName] = useState<string | undefined>(n.deptName);
  const [signDate, setSignDate] = useState(n.signDate);

  const v = row.v;
  const patched = {
    generationMode: mode,
    uploadName: mode === 'upload' ? uploadName : undefined,
    title,
    execDays,
    hasDeptSign,
    deptName: hasDeptSign ? deptName : undefined,
    signDate,
    originalAt: nowStamp(),
  };

  const validate = (): boolean => {
    if (!title.trim()) {
      message.error('请填写通知书标题');
      return false;
    }
    if (!execDays || execDays < 1) {
      message.error('请填写履行起始期限（天数）');
      return false;
    }
    if (hasDeptSign && !deptName) {
      message.error('包含部门落款时请选择落款部门名称');
      return false;
    }
    if (!signDate) {
      message.error('请选择落款日期');
      return false;
    }
    if (mode === 'upload' && !uploadName) {
      message.error('自行上传时请上传通知书电子档（PDF）');
      return false;
    }
    return true;
  };

  const save = (): boolean => {
    if (!editable) return false;
    if (!validate()) return false;
    awards.patch(row.gIdx, row.tIdx, patched);
    message.success('保存成功' + (mode === 'system' ? '，已重新生成通知书原始文件' : ''));
    return true;
  };

  const next = () => {
    if (save()) nav('/admin/award-sign?p=' + row.gIdx + '&t=' + row.tIdx);
  };

  return (
    <PageWrap title="编辑通知书" extra={<Tag>{v.name}</Tag>}>
      <AwardSteps current={0} />
      {!editable && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          message="当前通知书状态非「暂存」，仅可查看；重签回退至暂存后方可编辑"
        />
      )}
      <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
        <div style={{ flex: 1, background: '#fff', padding: 24 }}>
          <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', rowGap: 16, columnGap: 12, alignItems: 'center' }}>
            <span style={{ color: 'rgba(0,0,0,.65)' }}><i style={{ color: '#ff4d4f' }}>*</i> 通知书生成方式：</span>
            <Radio.Group
              optionType="button"
              value={mode}
              disabled={!editable}
              onChange={(e) => setMode(e.target.value)}
              options={[
                { label: '系统生成', value: 'system' },
                { label: '自行上传', value: 'upload' },
              ]}
            />
            {mode === 'upload' && (
              <>
                <span style={{ color: 'rgba(0,0,0,.65)', alignSelf: 'start', paddingTop: 4 }}><i style={{ color: '#ff4d4f' }}>*</i> 通知书电子档：</span>
                <Upload.Dragger
                  style={{ width: 420 }}
                  accept=".pdf"
                  maxCount={1}
                  disabled={!editable}
                  beforeUpload={(f) => {
                    setUploadName((f as File).name);
                    return false;
                  }}
                  onRemove={() => setUploadName(undefined)}
                >
                  <p style={{ fontSize: 28, color: 'rgba(0,0,0,.25)' }}>⇪</p>
                  <p>点击或拖拽上传通知书电子档（PDF，≤ 50M，1 个）</p>
                </Upload.Dragger>
              </>
            )}
            <span style={{ color: 'rgba(0,0,0,.65)' }}><i style={{ color: '#ff4d4f' }}>*</i> 通知书标题：</span>
            <Input style={{ width: 360 }} value={title} disabled={!editable} onChange={(e) => setTitle(e.target.value)} />
            <span style={{ color: 'rgba(0,0,0,.65)', alignSelf: 'start', paddingTop: 2 }}>标的信息：</span>
            {/* 只读信息块（两列排布，避免单行拥挤） */}
            <div
              style={{
                background: '#fafafa',
                border: '1px solid #f0f0f0',
                borderRadius: 4,
                padding: '12px 16px',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                rowGap: 8,
                columnGap: 24,
                color: 'rgba(0,0,0,.85)',
                lineHeight: '22px',
              }}
            >
              <div>
                <span style={{ color: 'rgba(0,0,0,.45)' }}>标的编号：</span>
                {v.code}
              </div>
              <div>
                <span style={{ color: 'rgba(0,0,0,.45)' }}>项目编号：</span>
                {v.groupNo}
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <span style={{ color: 'rgba(0,0,0,.45)' }}>标的名称：</span>
                {v.name}
              </div>
              <div>
                <span style={{ color: 'rgba(0,0,0,.45)' }}>成交方：</span>
                {row.winner || '—'}
              </div>
              <div>
                <span style={{ color: 'rgba(0,0,0,.45)' }}>成交价：</span>
                {dealText(row)}
              </div>
            </div>
            <span style={{ color: 'rgba(0,0,0,.65)' }}><i style={{ color: '#ff4d4f' }}>*</i> 履行起始期限：</span>
            <span style={{ color: 'rgba(0,0,0,.65)' }}>
              履行起始时间：成交通知书发出之日起{' '}
              <InputNumber min={1} value={execDays} disabled={!editable} onChange={(val) => setExecDays(val || 1)} style={{ width: 100 }} />{' '}
              日内
            </span>
            <span style={{ color: 'rgba(0,0,0,.65)' }}>是否包含部门落款：</span>
            <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <Switch checked={hasDeptSign} disabled={!editable} checkedChildren="是" unCheckedChildren="否" onChange={setHasDeptSign} />
              {hasDeptSign && (
                <Select
                  placeholder="落款部门名称"
                  style={{ width: 220 }}
                  value={deptName}
                  disabled={!editable}
                  onChange={(val) => setDeptName(val)}
                  options={DEMO_DEPTS.map((d) => ({ value: d, label: d }))}
                />
              )}
            </span>
            <span style={{ color: 'rgba(0,0,0,.65)' }}><i style={{ color: '#ff4d4f' }}>*</i> 落款日期：</span>
            <DateField style={{ width: 200 }} value={signDate} disabled={!editable} onChange={setSignDate} />
          </div>

          <div style={{ marginTop: 24, borderTop: '1px solid #f0f0f0', paddingTop: 16, display: 'flex', gap: 8 }}>
            <span style={{ flex: 1 }} />
            <Button disabled={!editable} onClick={() => save()}>暂存</Button>
            <Button type="primary" disabled={!editable} onClick={next}>下一步</Button>
            <Button onClick={() => nav('/admin/award-manage')}>取消</Button>
          </div>
        </div>
      </div>
    </PageWrap>
  );
}

