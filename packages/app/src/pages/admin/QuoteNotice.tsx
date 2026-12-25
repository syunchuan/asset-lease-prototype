/* =========================================================
   网上报价须知（竞租方/竞买方侧）——对照老系统报价须知模板（行采家 TemplateType.QUOTE_NOTICE 截图）：
   一次报价 / 综合评审两种模式各一份正文（标题与第 4 条成交原则随模式变化），
   保证金区按标的级缴纳方式动态呈现四态；合同签订表述已按用户裁决删除。
   2026-11-12 用户裁决（A/A/A/A）：
   - 仅服务一次报价 / 综合评审（在线竞价沿用 报名须知→竞拍须知 链路）；
   - 正文逐字照搬截图，仅「项目」→「标的」；服务费与咨询电话原样保留；
   - 入口＝可参与标的「报价」与标的详情「参与报价」，确认后进网上报名-报价页；
   - 标的详情「竞买须知」Tab 复用 QuoteNoticeContent（readonly，不含表单交互）。
   ========================================================= */

import React, { useMemo, useState } from 'react';
import { Alert, Button, Card, Checkbox, DatePicker, Descriptions, Popconfirm, Radio, Tag, Upload, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap, Section } from '../../ui';
import { openTab } from '../../nav';
import { batch, batches } from '../../domain';
import type { TargetView } from '../../domain';

/** 正文框（老系统 NoticeDes 的 DesWrap，与竞拍须知同款） */
export const DOC: React.CSSProperties = {
  border: '1px solid #d9d9d9',
  borderRadius: 3,
  background: '#fff',
  padding: 10,
  minHeight: 100,
};
/** 正文段落 */
const P: React.CSSProperties = { margin: '10px 0', color: '#333', fontSize: 15, lineHeight: '24px' };
/** 老系统 .important-message：第 2、6 条标红 */
const IMPORTANT: React.CSSProperties = { ...P, color: '#ff0000' };

/** 报价须知正文条款：1~3、5~10 两种模式一致；第 4 条随 最少家数 / 成交原则 / 竞价模式 派生 */
export function quoteClauses(v?: TargetView): { text: string; important?: boolean }[] {
  const PT = v ? v.terms.party : '竞租方/竞买方';
  const LESSOR = v ? v.terms.lessor : '出租方/处置方';
  const min = v ? v.minBidders : 3;
  const win = v ? v.winRule : '报价最高';
  const tie =
    v && v.winRuleVal === 'score'
      ? `如出现两个及以上${PT}综合得分相同且均为最高，由${LESSOR}自行选择成交方。`
      : v && v.priorityRight
        ? `如出现两个及以上${PT}报价相同且均为最高，则按原承租人优先的原则推荐成交方。`
        : `如出现两个及以上${PT}报价相同且均为最高，则由${LESSOR}自主选定成交方。`;
  return [
    { text: `${PT}应为行采家采购服务平台有效注册用户（竞租方/竞买方身份或个人用户身份，具体按标的要求），并满足标的其他要求。` },
    {
      important: true,
      text:
        `${PT}参与报价前须缴纳报价本标的服务费100元（计算标准为：按标的底价的1%收取，单笔最低100元，单笔最高20000元。），` +
        `结果公示后，若${PT}未成交，系统将根据该${PT}报价时的支付记录自动退回该笔款项。` +
        '（咨询电话：023-60361111(工作日)，19132983333(节假日)，023-60362222(工作日)，19132987777(节假日)）。',
    },
    { text: '须在标的规定的有效时间段内，按报价要求作实质性响应后完成报价。' },
    {
      text:
        `在符合标的要求的${PT}数量不少于“` + min + '家”的前提下，按“' + win + '”的原则推荐成交方，' + tie,
    },
    {
      text:
        `${PT}须在标的公告要求的报价时间内，登录平台进行网上报价，报价独立进行，` +
        '并按标的要求真实填写报价信息、上传要求附件及响应文件。',
    },
    {
      important: true,
      text:
        `竞买成功后，${PT}须向平台建设服务方缴纳平台技术服务费（计算标准为：按成交金额的1%收取，单笔最低100元，单笔最高20000元。），` +
        `若预支付服务费扣取后仍不足以支付平台技术服务费的，${PT}须对所欠款项向平台建设服务方进行补缴。`,
    },
    { text: '对交易过程中有异议，应向竞卖方或平台建设服务方反馈。' },
    { text: '如系统出现不可预计的故障影响标的报价，将发布延迟报价通知。' },
    { text: `${PT}应管理好平台登录认证信息，因保管不妥造成损失将自行负责。` },
    { text: `${PT}应诚信经营，如违反相关条例将按运行规则处理。` },
  ];
}

/** 保证金形态（老系统 DepositType，与竞拍须知同口径） */
export type DepositType = 'none' | 'bond' | 'transfer' | 'mixed';

/** 标的级「保证金缴纳方式」（publish-form DEPOSIT_WAYS）→ 老系统 DepositType */
function depositTypeOf(way: string, required?: boolean): DepositType {
  if (required === false) return 'none';
  if (way === '电子保函（推荐）' || way === '电子保函') return 'bond';
  if (way === '转账') return 'transfer';
  if (way === '以上全部方式') return 'mixed';
  return 'none';
}

/** 保证金提示（转账 / 电子保函按截图文案；以上全部方式 / 无沿用本项目竞拍须知口径） */
const DEPOSIT_TIP: Record<DepositType, React.ReactNode> = {
  transfer: '请您在报价截止之前以对公转账的方式向以下账户缴纳保证金。',
  bond: (
    <span>
      本标的保证金已全面启用电子保函服务，
      <span style={{ color: '#ee2424' }}>竞租方/竞买方须在线申请保函后方可参与在线报价。</span>
    </span>
  ),
  mixed: `本标的保证金已启用电子保函服务，竞租方/竞买方除通过对公转账的方式外，也可在线申请电子保函。`,
  none: '本标的无需缴纳保证金，无需上传凭证或办理保函。',
};

const Lbl = ({ req, children }: { req?: boolean; children: React.ReactNode }) => (
  <div style={{ fontSize: 13, marginBottom: 4 }}>
    {req && <span style={{ color: '#ff4d4f', marginRight: 2 }}>* </span>}
    {children}
  </div>
);

/**
 * 报价须知内容（正文 + 保证金区）。
 * readonly＝标的详情「竞买须知」Tab 只读形态：保留提示语 / 金额 / 账户信息，
 * 不渲染 汇款时间 / 凭证上传 / 保函申请 / 缴纳方式选择 等交互内容。
 */
export function QuoteNoticeContent({ ctx, readonly }: { ctx?: TargetView; readonly?: boolean }) {
  /** 「以上全部方式」需竞租方/竞买方二选一（演示态） */
  const [mixedType, setMixedType] = useState<'bond' | 'transfer'>('bond');
  /** 保函开具演示态 */
  const [bondState, setBondState] = useState<'unissued' | 'applying' | 'issued'>('unissued');

  const v = ctx || batch.view();
  const PT = v.terms.party;
  const proj = batches.list()[ctx ? ctx.gIdx : batches.idx()];
  /** 保证金缴纳方式存于标的（publish-form 标的级设置，REQ-V4-04），取当前标的即可（idx＝批次内标的下标，TargetView 自带） */
  const depTarget = proj.targets[ctx ? ctx.idx : proj.currentIdx] || proj.targets[0];
  const depositType = depositTypeOf(depTarget.depositWay || '以上全部方式', depTarget.depositRequired !== false);
  const showBond = depositType === 'bond' || (depositType === 'mixed' && (readonly || mixedType === 'bond'));
  const showTransfer = depositType === 'transfer' || (depositType === 'mixed' && (readonly || mixedType === 'transfer'));

  const bondStatusText = () => {
    if (bondState === 'issued') {
      return (
        <span>
          您已 <span style={{ color: '#00a854' }}>成功完成保函开具</span>。
        </span>
      );
    }
    if (bondState === 'applying') {
      return (
        <span>
          您已 <span style={{ color: '#ffbf00' }}>提交保函开具申请，请耐心等待</span>。
          <a style={{ marginLeft: 8 }} onClick={() => setBondState('issued')}>
            刷新保函状态
          </a>
        </span>
      );
    }
    return (
      <span>
        您当前尚未成功申请保函，请 <a onClick={() => setBondState('applying')}>前往申请</a>
      </span>
    );
  };

  return (
    <>
      <div style={DOC}>
        {quoteClauses(ctx).map((item, i) => (
          <p key={i} style={item.important ? IMPORTANT : P}>
            {item.text}
          </p>
        ))}
      </div>

      <Section title={v.terms.deposit} style={{ maxWidth: 980, marginTop: 16 }}>
        <Alert type="warning" showIcon style={{ marginBottom: 16 }} message={DEPOSIT_TIP[depositType]} />

        {depositType === 'mixed' && !readonly && (
          <div style={{ marginBottom: 16 }}>
            <Lbl req>{v.terms.deposit}缴纳方式</Lbl>
            <Radio.Group value={mixedType} onChange={(e) => setMixedType(e.target.value)}>
              <Radio value="bond">电子保函</Radio>
              <Radio value="transfer">保证金转账</Radio>
            </Radio.Group>
          </div>
        )}

        {showTransfer && (
          <>
            <Descriptions size="small" column={2} colon>
              <Descriptions.Item label={v.terms.deposit + '金额'}>{v.depositText + '.00 元'}</Descriptions.Item>
              <Descriptions.Item label="开户行">{proj.depositBank || '中国建设银行重庆渝中支行'}</Descriptions.Item>
              <Descriptions.Item label="账户名">{proj.depositAccountName || '重庆渝小蜂科技有限公司'}</Descriptions.Item>
              <Descriptions.Item label="账号">{proj.depositAccountNo || '5000 1234 5678 9000 0000'}</Descriptions.Item>
            </Descriptions>
            {!readonly && (
              <>
                <div style={{ marginTop: 16 }}>
                  <Lbl req>{v.terms.deposit}汇款时间</Lbl>
                  <DatePicker showTime format="YYYY-MM-DD HH:mm" style={{ width: 260 }} />
                </div>
                <div style={{ marginTop: 12 }}>
                  <Lbl req>{v.terms.deposit}汇款凭证上传</Lbl>
                  <Upload beforeUpload={() => false} showUploadList={false}>
                    <Button type="dashed">＋ 上传汇款凭证</Button>
                  </Upload>
                </div>
              </>
            )}
          </>
        )}

        {showBond && (
          <>
            <Descriptions size="small" column={1} colon>
              <Descriptions.Item label={v.terms.deposit + '金额'}>{v.depositText + '.00 元'}</Descriptions.Item>
            </Descriptions>
            {!readonly && <div style={{ marginTop: 16 }}>{bondStatusText()}</div>}
          </>
        )}
      </Section>
    </>
  );
}

export function QuoteNoticePage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const [readAgree, setReadAgree] = useState(false);
  /** 来源标的上下文（?no= 命中 domain 总线标的） */
  const ctx = useMemo(() => {
    const no = sp.get('no');
    return no ? batches.allTargets().find((x) => x.code === no) : undefined;
  }, [sp]);

  /** 报价窗校验：一次报价 / 综合评审＝报价窗；未开始 / 已截止均不可进入报名-报价页 */
  const win = useMemo(() => {
    if (!ctx) return null;
    const s = new Date(String(ctx.startIso).replace(' ', 'T')).getTime();
    const e = new Date(String(ctx.endIso).replace(' ', 'T')).getTime();
    return { s, e };
  }, [ctx]);
  const nowMs = Date.now();
  const notOpen = !!win && nowMs < win.s;
  const closed = !!win && nowMs >= win.e;
  const winStartText = ctx ? String(ctx.startIso).replace('T', ' ') : '';

  /** 老系统：二次确认后再校验复选框 */
  const goNext = () => {
    if (notOpen) {
      message.error('报价尚未开始（报价开始时间：' + winStartText + '），暂不可提交报价');
      return;
    }
    if (closed) {
      message.error('报价已截止，不可再提交报价');
      return;
    }
    if (!readAgree) {
      message.warning('请勾选已阅读，并确认以上信息');
      return;
    }
    navigate('/admin/signup-quote' + (sp.get('no') ? '?no=' + sp.get('no') : ''));
  };

  const v = ctx || batch.view();
  const PT = v.terms.party;

  return (
    <PageWrap title="报价须知">
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        <a onClick={() => openTab('/portal/target-detail')}>公告详情</a>
        <span style={{ margin: '0 8px', color: 'rgba(0,0,0,.25)' }}>/</span>
        <span>报价须知</span>
      </div>

      {notOpen && (
        <Alert
          type="warning"
          showIcon
          style={{ maxWidth: 980, marginBottom: 16 }}
          message={'报价尚未开始，报价开始时间：' + winStartText + '。请在报价时间开始后再进入网上报价。'}
        />
      )}
      {closed && (
        <Alert
          type="warning"
          showIcon
          style={{ maxWidth: 980, marginBottom: 16 }}
          message={'报价已截止（报价截止时间：' + (ctx ? ctx.end : '') + '），不可再提交报价。'}
        />
      )}

      <Card
        size="small"
        style={{ marginBottom: 16, maxWidth: 980 }}
        title={<span style={{ fontSize: 15, fontWeight: 500 }}>{v.name + ' · 报价须知'}</span>}
        extra={<Tag color="orange">须知 / 协议</Tag>}
      >
        <div style={{ maxWidth: 900 }}>
          <h3 style={{ fontSize: 16, fontWeight: 600, color: 'rgba(0,0,0,.85)', margin: '4px 0 12px' }}>
            {v.bidText}须知
          </h3>
          <QuoteNoticeContent ctx={ctx} />
        </div>
      </Card>

      {/* 确认项（合同签订表述已按用户裁决删除，仅保留已阅确认） */}
      <div
        style={{
          maxWidth: 980, padding: '16px 12px', background: '#fff', border: '1px solid #f0f0f0',
          borderRadius: 8,
        }}
      >
        <Checkbox checked={readAgree} onChange={(e) => setReadAgree(e.target.checked)}>
          我已阅读，并确认以上信息
        </Checkbox>
        <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
          <Popconfirm title="确认无误？" okText="确定" cancelText="取消" onConfirm={goNext} disabled={notOpen || closed}>
            <Button
              type="primary"
              style={readAgree && !notOpen && !closed ? undefined : { opacity: 0.45, cursor: 'not-allowed' }}
            >
              下一步
            </Button>
          </Popconfirm>
          <Button onClick={() => navigate(-1)}>取消</Button>
        </div>
      </div>
    </PageWrap>
  );
}
