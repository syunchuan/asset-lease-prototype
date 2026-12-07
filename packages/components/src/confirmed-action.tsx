/* 二次确认按钮：点击先弹 confirm，确认后才执行（补遗取消、变更成交结果等场景） */

import React from 'react';
import { Button, Popconfirm } from 'antd';
import type { ButtonProps } from 'antd';

export interface ConfirmedActionProps extends Omit<ButtonProps, 'onClick'> {
  /** 确认弹窗文案 */
  message: React.ReactNode;
  /** 确认后的回调 */
  onConfirmed: () => void;
  /** 确认按钮文字（默认「确认」） */
  okText?: string;
}

export function ConfirmedAction({ message, onConfirmed, okText = '确认', children, ...rest }: ConfirmedActionProps) {
  return (
    <Popconfirm title={message} okText={okText} cancelText="取消" onConfirm={onConfirmed}>
      <Button {...rest}>{children}</Button>
    </Popconfirm>
  );
}
