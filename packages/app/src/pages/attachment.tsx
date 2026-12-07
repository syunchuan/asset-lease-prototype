/* =========================================================
   附件演示工具：预览弹框 + 占位文件下载
   原型无真实文件服务，下载生成同名占位文本，交互链路真实。
   ========================================================= */

import React from 'react';
import { Button, Modal } from 'antd';

/** 生成同名占位文件并触发浏览器下载 */
export function downloadDemoFile(name: string): void {
  const blob = new Blob(
    ['【演示文件】' + name + '\n\n本文件由资产租售动态原型生成，仅用于演示下载交互。'],
    { type: 'text/plain;charset=utf-8' },
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** 附件在线预览弹框（name 为空时关闭） */
export function AttachmentPreview({
  name,
  onClose,
}: {
  name: string | null;
  onClose: () => void;
}) {
  return (
    <Modal
      open={!!name}
      title={'在线预览 · ' + (name || '')}
      width={720}
      onCancel={onClose}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <Button onClick={onClose}>关闭</Button>
          <Button type="primary" onClick={() => name && downloadDemoFile(name)}>
            下载
          </Button>
        </div>
      }
    >
      <div
        style={{
          height: 360, background: '#fafafa', border: '1px dashed #d9d9d9', borderRadius: 6,
          display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
          gap: 8, color: 'rgba(0,0,0,.45)', fontSize: 13,
        }}
      >
        <div style={{ fontSize: 40 }}>📄</div>
        <div>{name}</div>
        <div style={{ fontSize: 12 }}>文件内容由后端文件服务渲染（原型以占位示意）</div>
      </div>
    </Modal>
  );
}
