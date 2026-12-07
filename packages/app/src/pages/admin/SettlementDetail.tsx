/* =========================================================
   结算记录详情——移植 asset-lease-v2/admin/settlement-detail.html
   入口：结算列表「查看详情」，携带 ?no=<标的编号>&name=<标的名称>&target=<标的>；
   缺省用 v2 演示行（观音桥）。含重试二次确认与操作记录时间线。
   ========================================================= */

import React, { useState } from 'react';
import { Alert, Button, Descriptions, Modal, Table, Tag, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap, Section } from '../../ui';
import { openTab } from '../../nav';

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

const OK = '#52c41a';
const ERR = '#ff4d4f';
const WAIT = '#faad14';
const MUTE = 'rgba(0,0,0,.45)';

const TIMELINE: { t: string; tag: string; color: string; time: string; who: string; desc: string }[] = [
  { t: '退费', tag: '失败', color: ERR, time: '2026-10-08 17:15:33', who: '操作人：系统', desc: '备注：通道返回「原账户已销户」，需人工核对收款账户后重试。' },
  { t: '入账', tag: '成功', color: OK, time: '2026-10-08 16:41:52', who: '操作人：系统', desc: '服务费 ¥ 12,000.00 已入账。' },
  { t: '扣费', tag: '成功', color: OK, time: '2026-10-08 16:40:11', who: '操作人：系统', desc: '按新成交金额重新计算服务费并扣费。' },
  { t: '重试', tag: '成功', color: OK, time: '2026-10-08 16:38:02', who: '操作人：张*敏', desc: '发起入账重试，本次成功。' },
  { t: '预支付', tag: '成功', color: OK, time: '2026-09-28 14:22:07', who: '操作人：重庆江北商业运营有限公司', desc: '报价阶段预支付服务费 ¥ 12,000.00。' },
  { t: '创建', tag: '成功', color: '#1677ff', time: '2026-09-20 09:00:00', who: '操作人：系统', desc: '结果公告发布后自动生成结算记录（REQ-93）。' },
];

const REFUND_ROWS = [
  { type: '结果变更', amount: '¥ 12,000.00', status: '退款失败', color: ERR, note: '通道返回：原账户已销户', time: '2026-10-08 17:15:33', canRetry: true },
  { type: '撤回报价', amount: '¥ 1,500.00', status: '已退款', color: OK, note: '', time: '2026-09-30 10:08:41', canRetry: false },
  { type: '项目取消', amount: '¥ 0.00', status: '无需退费', color: MUTE, note: '', time: '—', canRetry: false },
];

export function SettlementDetailPage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const name = sp.get('name') || '江北区观音桥商圈商铺租赁（第二批）';
  const target = sp.get('target') || '观音桥商圈北城天街商铺租赁权';
  const no = sp.get('no') || 'XJZC-2026-0034';
  const [retryOpen, setRetryOpen] = useState(false);
  /** 操作记录展开状态（默认收起前 3 条） */
  const [showAllLogs, setShowAllLogs] = useState(false);
  /** 退费明细（重试后状态真实更新） */
  const [refundRows, setRefundRows] = useState(REFUND_ROWS);

  return (
    <PageWrap
      title="结算详情"
      extra={
        <div style={{ display: 'flex', gap: 8 }}>
          <Button onClick={() => navigate('/admin/settlement-list')}>返回列表</Button>
          <Button danger onClick={() => setRetryOpen(true)}>
            重试
          </Button>
        </div>
      }
    >
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>
        <a onClick={() => navigate('/admin/settlement-list')}>结算记录</a>
        <span style={{ margin: '0 8px', color: 'rgba(0,0,0,.25)' }}>/</span>
        <span>结算详情</span>
      </div>

      {/* DetailHeader */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16, marginBottom: 16 }}>
        <div style={{ fontSize: 17, fontWeight: 600 }}>{name}</div>
        <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>
          标的：{target}　|　结算记录号 JS2026100800034
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 28px', marginTop: 12, paddingTop: 12, borderTop: '1px solid #f0f0f0' }}>
          <span style={{ fontSize: 13 }}>
            <span style={{ color: MUTE, marginRight: 8 }}>支付状态</span>
            <St color={OK}>已支付已入账</St>
          </span>
          <span style={{ fontSize: 13 }}>
            <span style={{ color: MUTE, marginRight: 8 }}>扣费状态</span>
            <St color={OK}>已扣费</St>
          </span>
          <span style={{ fontSize: 13 }}>
            <span style={{ color: MUTE, marginRight: 8 }}>退费状态</span>
            <St color={ERR}>退款失败</St>
          </span>
        </div>
      </div>

      {/* 标的信息（V4：以标的为单位） */}
      <Section title="标的信息">
        <Descriptions size="small" column={3} colon>
          <Descriptions.Item label="项目编号">FZ-2026-003</Descriptions.Item>
          <Descriptions.Item label="标的名称">
            <a onClick={() => openTab('/admin/project-detail?no=' + encodeURIComponent(no))}>{name}</a>
          </Descriptions.Item>
          <Descriptions.Item label="标的编号">{no}</Descriptions.Item>
          <Descriptions.Item label="流转方式">资产租赁</Descriptions.Item>
          <Descriptions.Item label="竞价模式">在线公开竞价</Descriptions.Item>
          <Descriptions.Item label="发布单位">重庆江北商业运营有限公司</Descriptions.Item>
          <Descriptions.Item label="公告名称">
            <a onClick={() => openTab('/portal/notice-detail')}>
              观音桥商圈商铺租赁租售公告（新窗口）
            </a>
          </Descriptions.Item>
        </Descriptions>
      </Section>

      {/* 标的信息 + 成交方信息 */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
        <Section title="标的信息" style={{ marginBottom: 0 }}>
          <div style={{ fontSize: 13, lineHeight: '26px' }}>
            <div>标的名称：{target}</div>
            <div>标的编号：BD2026092000341</div>
            <div>限价：¥ 260,000.00 / 年</div>
            <div style={{ fontSize: 22, fontWeight: 700, color: '#B4342F' }}>成交金额：¥ 240,000.00</div>
          </div>
        </Section>
        <Section title="成交方信息" style={{ marginBottom: 0 }}>
          <div style={{ fontSize: 13, lineHeight: '26px' }}>
            <div>成交方名称：重庆江北商业运营有限公司</div>
            <div>
              身份：<Tag>机构</Tag>
            </div>
            <div style={{ color: MUTE }}>说明：个人成交方显示姓名、不显示所属公司（REQ-79A）</div>
          </div>
        </Section>
      </div>

      {/* 服务费 */}
      <Section title="服务费">
        <Descriptions size="small" column={3} colon>
          <Descriptions.Item label="服务费金额">
            <span style={{ fontSize: 18, fontWeight: 700, color: '#B4342F' }}>¥ 12,000.00</span>
          </Descriptions.Item>
          <Descriptions.Item label="支付状态">
            <St color={OK}>已支付已入账</St>
          </Descriptions.Item>
          <Descriptions.Item label="扣费状态">
            <St color={OK}>已扣费</St>
          </Descriptions.Item>
          <Descriptions.Item label="退费状态">
            <St color={ERR}>退款失败</St>
          </Descriptions.Item>
          <Descriptions.Item label="预支付时间">2026-09-28 14:22:07</Descriptions.Item>
          <Descriptions.Item label="入账时间">2026-10-08 16:41:52</Descriptions.Item>
        </Descriptions>
      </Section>

      {/* 保证金 */}
      <Section
        title="保证金"
        extra={<a onClick={() => openTab('/admin/guarantee-detail?no=' + encodeURIComponent(no))}>前往保证金信息页</a>}
      >
        <Descriptions size="small" column={3} colon>
          <Descriptions.Item label="保证金金额">¥ 48,000.00</Descriptions.Item>
          <Descriptions.Item label="保证金方式">电子保函</Descriptions.Item>
          <Descriptions.Item label="核验状态">
            <St color={OK}>已核验通过</St>
          </Descriptions.Item>
        </Descriptions>
        <div style={{ fontSize: 12, color: MUTE, marginTop: 12 }}>
          保证金归属由项目配置决定；结果变更不影响保证金缴纳状态。
        </div>
      </Section>

      {/* 退费记录 */}
      <Section title="退费记录">
        <Table
          rowKey="type"
          size="small"
          pagination={false}
          dataSource={refundRows}
          columns={[
            { title: '退费类型', dataIndex: 'type', width: 180 },
            {
              title: '退费金额', width: 140,
              render: (_, r) => (
                <span style={{ fontFamily: 'DIN Alternate, Arial, sans-serif', fontWeight: 600 }}>{r.amount}</span>
              ),
            },
            {
              title: '状态', width: 220,
              render: (_, r) => (
                <div>
                  <St color={r.color}>{r.status}</St>
                  {r.note && <div style={{ fontSize: 12, color: MUTE, marginTop: 4 }}>{r.note}</div>}
                </div>
              ),
            },
            { title: '时间', dataIndex: 'time', width: 170 },
            {
              title: '操作', width: 100,
              render: (_, r) =>
                r.canRetry ? (
                  <a style={{ color: ERR, fontWeight: 500 }} onClick={() => setRetryOpen(true)}>
                    重试
                  </a>
                ) : (
                  <span style={{ color: '#B6BCC7', cursor: 'not-allowed' }}>重试</span>
                ),
            },
          ]}
        />
      </Section>

      {/* 操作记录 */}
      <Section title="操作记录" extra={<span style={{ fontSize: 12, color: MUTE }}>按时间倒序；超过 20 条显示「展开更多」</span>}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {(showAllLogs ? TIMELINE : TIMELINE.slice(0, 3)).map((it, i) => (
            <div key={i} style={{ borderLeft: '2px solid ' + (it.color === ERR ? '#ffccc7' : '#f0f0f0'), paddingLeft: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 14, fontWeight: 500 }}>{it.t}</span>
                <Tag color={it.color === ERR ? 'error' : it.color === '#1677ff' ? 'processing' : 'success'}>{it.tag}</Tag>
                <span style={{ fontSize: 12, color: MUTE }}>{it.time}</span>
                <span style={{ fontSize: 12, color: MUTE }}>{it.who}</span>
              </div>
              <div style={{ fontSize: 13, color: 'rgba(0,0,0,.65)', marginTop: 4 }}>{it.desc}</div>
            </div>
          ))}
        </div>
        {!showAllLogs && (
          <div style={{ textAlign: 'center', marginTop: 16 }}>
            <Button type="dashed" onClick={() => setShowAllLogs(true)}>
              展开更多
            </Button>
          </div>
        )}
      </Section>

      <Alert
        type="info"
        showIcon
        style={{ marginTop: 4 }}
        message="异常态：详情接口失败时展示错误提示 + 重试 + 返回列表按钮，不静默降级；重试接口失败 Toast 提示具体原因并保留当前页面。"
      />

      {/* 重试二次确认 */}
      <Modal
        open={retryOpen}
        title="确认重试"
        onCancel={() => setRetryOpen(false)}
        onOk={() => {
          setRefundRows((list) =>
            list.map((r) => (r.canRetry ? { ...r, status: '退款处理中', color: '#faad14', canRetry: false } : r)),
          );
          setRetryOpen(false);
          message.success('重试请求已提交，状态更新为「退款处理中」');
        }}
        okText="确认重试"
        cancelText="取消"
      >
        <div>
          确认对「<b>{name}</b> - <b>{target}</b>」执行重试？
        </div>
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 12 }}
          message="重试将重新发起外部资金通道调用，结果以实际返回为准。"
        />
      </Modal>
    </PageWrap>
  );
}
