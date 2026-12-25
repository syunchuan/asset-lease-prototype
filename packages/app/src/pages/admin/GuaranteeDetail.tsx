/* =========================================================
   保证金信息——移植 asset-lease-v2/admin/guarantee-detail.html
   入口：标的详情「保证金缴纳情况」，携带 ?no=<标的编号>&name=<标的名称>；
   缺省用 v2 演示值（解放碑片区门面招租标的）。含重试退费弹窗。
   ========================================================= */

import React, { useState } from 'react';
import { Alert, Button, Descriptions, Modal, Table, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap } from '../../ui';
import { openTab } from '../../nav';
import { AttachmentPreview } from '../attachment';

const OK = '#52c41a';
const ERR = '#ff4d4f';
const WAIT = '#faad14';
const MUTE = 'rgba(0,0,0,.45)';

const Dot = ({ color }: { color: string }) => (
  <span
    style={{
      display: 'inline-block', width: 6, height: 6, borderRadius: 3, background: color, marginRight: 6,
    }}
  />
);

const St = ({ color, children }: { color: string; children: React.ReactNode }) => (
  <span style={{ fontSize: 13, color }}>
    <Dot color={color} />
    {children}
  </span>
);

const PAY_ROWS = [
  { way: '转账（附凭证）', amount: '¥ 20,000.00', time: '2026-10-09 09:31:20', status: '已到账', color: OK, op: '查看凭证' },
  { way: '电子保函（第三方）', amount: '¥ 20,000.00', time: '2026-10-09 09:20:11', status: '开具中', color: WAIT, op: '查询状态' },
];

const INITIAL_BACK_ROWS = [
  { amount: '¥ 20,000.00', start: '2026-10-14 10:05:00', arrive: '—', status: '退款失败', color: ERR, retry: true },
  { amount: '¥ 5,000.00', start: '2026-09-12 14:22:31', arrive: '2026-09-13 09:41:02', status: '已退回', color: OK, retry: false },
];

const LOGS = [
  { t: '退款失败', color: ERR, time: '2026-10-14 10:05:12', desc: '失败原因：收款账户信息不一致（户名与账号不匹配），请核对后重试。' },
  { t: '发起退费', color: OK, time: '2026-10-14 10:05:00', desc: '资格审核未通过，系统按规则自动发起保证金退回。' },
  { t: '保证金到账确认', color: OK, time: '2026-10-09 09:35:44', desc: '转账凭证核验通过，保证金 ¥ 20,000.00 已到账。' },
  { t: '提交缴纳凭证', color: MUTE, time: '2026-10-09 09:31:20', desc: '竞租方/竞买方在「网上报名-报价」页上传转账凭证。' },
];

export function GuaranteeDetailPage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const name = sp.get('name') || '解放碑片区门面招租标的';
  const no = sp.get('no') || 'ZS-2026-0031';
  const [retryOpen, setRetryOpen] = useState(false);
  /** 凭证在线预览（文件名） */
  const [evidence, setEvidence] = useState<string | null>(null);
  /** 退费记录（重试后状态真实更新） */
  const [backRows, setBackRows] = useState(INITIAL_BACK_ROWS);

  return (
    <PageWrap
      title="保证金信息"
      extra={<Button onClick={() => openTab('/admin/project-detail?no=' + encodeURIComponent(no))}>查看标的详情</Button>}
    >
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>
        <a onClick={() => navigate('/admin/project-list')}>标的列表</a>
        <span style={{ margin: '0 8px', color: 'rgba(0,0,0,.25)' }}>/</span>
        <a onClick={() => navigate('/admin/project-detail?no=' + encodeURIComponent(no))}>标的详情</a>
        <span style={{ margin: '0 8px', color: 'rgba(0,0,0,.25)' }}>/</span>
        <span>保证金信息</span>
      </div>
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        标的：{name}（{no}）
      </div>

      {/* 保证金设置（标的级，REQ-V4-04） */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16, marginBottom: 16 }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12 }}>竞租保证金 / 竞买保证金设置（标的级）</div>
        <Descriptions size="small" column={3} colon>
          <Descriptions.Item label="保证金方式">以上全部方式</Descriptions.Item>
          <Descriptions.Item label="竞租保证金 / 竞买保证金金额">
            <span style={{ fontFamily: 'DIN Alternate, Arial, sans-serif', fontWeight: 600 }}>¥ 20,000.00</span>
          </Descriptions.Item>
          <Descriptions.Item label="缴纳时限">报名截止后 2 个工作日内</Descriptions.Item>
          <Descriptions.Item label="是否允许电子保函">是</Descriptions.Item>
          <Descriptions.Item label="收款方">重庆渝小蜂科技有限公司（出租方/处置方）</Descriptions.Item>
          <Descriptions.Item label="开户行 / 账号">建行重庆渝中支行 / 5000 **** 0000</Descriptions.Item>
        </Descriptions>
      </div>

      {/* 我的缴纳记录 */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16, marginBottom: 16 }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12 }}>我的缴纳记录</div>
        <Table
          rowKey="way"
          size="small"
          pagination={false}
          dataSource={PAY_ROWS}
          columns={[
            { title: '缴纳方式', dataIndex: 'way' },
            {
              title: '缴纳金额', width: 150,
              render: (_, r) => (
                <span style={{ fontFamily: 'DIN Alternate, Arial, sans-serif', fontWeight: 600 }}>{r.amount}</span>
              ),
            },
            { title: '缴纳时间', dataIndex: 'time', width: 170 },
            { title: '状态', width: 130, render: (_, r) => <St color={r.color}>{r.status}</St> },
            {
              title: '操作', width: 200,
              render: (_, r) => (
                <a
                  onClick={() =>
                    r.op === '查看凭证'
                      ? setEvidence('保证金转账凭证.jpg')
                      : message.success('保函状态已更新：开具成功（最近查询 ' + new Date().toLocaleTimeString('zh-CN', { hour12: false }) + '）')
                  }
                >
                  {r.op}
                </a>
              ),
            },
          ]}
        />
      </div>

      {/* 退回记录 */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16, marginBottom: 16 }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 4 }}>
          退回记录
          <span style={{ fontSize: 12, color: MUTE, marginLeft: 8, fontWeight: 400 }}>
            结算记录中同步展示，退费失败可在此或结算列表中重试
          </span>
        </div>
        <Table
          rowKey="start"
          size="small"
          pagination={false}
          style={{ marginTop: 8 }}
          dataSource={backRows}
          columns={[
            {
              title: '退回金额',
              render: (_, r) => (
                <span style={{ fontFamily: 'DIN Alternate, Arial, sans-serif', fontWeight: 600 }}>{r.amount}</span>
              ),
            },
            { title: '发起时间', dataIndex: 'start', width: 170 },
            { title: '到账时间', dataIndex: 'arrive', width: 170 },
            { title: '退费状态', width: 150, render: (_, r) => <St color={r.color}>{r.status}</St> },
            {
              title: '操作', width: 150,
              render: (_, r) =>
                r.retry ? (
                  <a onClick={() => setRetryOpen(true)}>重试退费</a>
                ) : (
                  <span style={{ fontSize: 12, color: MUTE }}>—</span>
                ),
            },
          ]}
        />
      </div>

      {/* 操作记录 */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16 }}>
        <div style={{ fontSize: 14, fontWeight: 500, marginBottom: 12 }}>操作记录</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {LOGS.map((it, i) => (
            <div key={i} style={{ borderLeft: '2px solid ' + (it.color === ERR ? '#ffccc7' : '#f0f0f0'), paddingLeft: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 14, fontWeight: 500, color: it.color === ERR ? ERR : undefined }}>{it.t}</span>
                <span style={{ fontSize: 12, color: MUTE }}>{it.time}</span>
              </div>
              <div style={{ fontSize: 13, color: 'rgba(0,0,0,.65)', marginTop: 4 }}>{it.desc}</div>
            </div>
          ))}
        </div>
      </div>

      {/* 重试退费弹窗 */}
      <Modal
        open={retryOpen}
        title="重试退费"
        onCancel={() => setRetryOpen(false)}
        onOk={() => {
          setBackRows((list) =>
            list.map((r) => (r.status === '退款失败' ? { ...r, status: '退款处理中', color: WAIT, retry: false } : r)),
          );
          setRetryOpen(false);
          message.success('已重新发起退费，状态更新为「退款处理中」');
        }}
        okText="确定重试"
        cancelText="取消"
      >
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          message="重试将按当前登记的收款账户再次发起退费，请先确认账户信息已更正。"
        />
        <div style={{ fontSize: 13, lineHeight: '26px' }}>
          <div>
            退款金额：
            <span style={{ fontFamily: 'DIN Alternate, Arial, sans-serif', fontWeight: 600 }}>¥ 20,000.00</span>
          </div>
          <div>收款账户：重庆宏远实业有限公司 / 建行 **** 8871</div>
        </div>
      </Modal>

      {/* 凭证在线预览 */}
      <AttachmentPreview name={evidence} onClose={() => setEvidence(null)} />
    </PageWrap>
  );
}
