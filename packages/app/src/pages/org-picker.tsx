/* =========================================================
   组织机构选择器（出租方/处置方 / 代理机构共用）
   按单位名称搜索并选定，选定即回填调用方字段。
   ========================================================= */

import React, { useState } from 'react';
import { Button, Input, Modal } from 'antd';

const ORGS = [
  '重庆市渝中区国有资产管理中心',
  '重庆市渝中区机关事务管理局',
  '重庆渝中商业发展集团有限公司',
  '重庆市渝中区城市建设投资有限公司',
  '重庆联合产权交易所集团股份有限公司',
];

export function OrgPicker({
  open,
  title,
  current,
  onClose,
  onPick,
}: {
  open: boolean;
  title: string;
  /** 当前已选单位（高亮） */
  current: string;
  onClose: () => void;
  onPick: (name: string) => void;
}) {
  const [kw, setKw] = useState('');
  return (
    <Modal
      title={title}
      open={open}
      onCancel={onClose}
      footer={<Button onClick={onClose}>关闭</Button>}
    >
      <Input
        placeholder="按单位名称搜索"
        value={kw}
        onChange={(e) => setKw(e.target.value)}
        style={{ marginBottom: 12 }}
      />
      <div style={{ fontSize: 13 }}>
        {ORGS.filter((n) => !kw || n.includes(kw)).map((n) => (
          <div
            key={n}
            onClick={() => onPick(n)}
            style={{
              padding: '10px 12px', borderRadius: 6, cursor: 'pointer',
              background: n === current ? '#e6f7ff' : undefined,
              border: '1px solid #f0f0f0', marginBottom: 8,
            }}
          >
            {n}
          </div>
        ))}
      </div>
    </Modal>
  );
}
