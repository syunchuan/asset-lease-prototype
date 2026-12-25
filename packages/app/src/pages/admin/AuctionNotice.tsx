/* =========================================================
   竞拍须知（竞租方/竞买方侧）——移植 asset-lease-v2/admin/auction-notice.html
   内容与交互按老系统 xa/SignUp/SignUpNotice 对齐：
   - utils/quote.instruction.ts  AuctionContent（第 2、6 条标红）
   - components/NoticeDes        正文框样式（#d9d9d9 边框、15px 段落）
   - components/BidDeposit       保证金按标的级缴纳方式动态呈现四种形态
   - SignUpNotice.tsx            两个确认复选框 + 下一步二次确认
   本页仅作须知确认，不自持竞价操作界面；确认后进入门户「竞拍大厅」。
   ========================================================= */

import React, { useMemo, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  DatePicker,
  Descriptions,
  Popconfirm,
  Radio,
  Tag,
  Upload,
  message,
} from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap, Section } from '../../ui';
import { openTab } from '../../nav';
import { batch, batches } from '../../domain';
import type { TargetView } from '../../domain';

/** 正文框（老系统 NoticeDes 的 DesWrap） */
const DOC: React.CSSProperties = {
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

/** 老系统 AuctionContent 正文（{{prePayMoney}} / {{payDesc}} 已按项目服务费标准替换） */
const NOTICE_PARAS: { text: string; important?: boolean }[] = [
  { text: '竞租方/竞买方应认真阅读以下内容，承诺遵守相关约定。' },
  { text: '1、竞租方/竞买方应为行采家采购服务平台有效注册用户（竞租方/竞买方身份或个人用户身份，具体按标的要求），并满足标的其他要求。' },
  {
    text: '2、竞租方/竞买方参与报价前须缴纳报价本标的服务费100元（计算标准为：按标的底价的1%收取，单笔最低100元，单笔最高20000元。），项目结果公示后，若竞租方/竞买方未成交，系统将根据该竞租方/竞买方报价时的支付记录自动退回该笔款项。（（咨询电话：023-60361111(工作日)，19132983333(节假日)，023-60362222(工作日)，19132987777(节假日)）。',
    important: true,
  },
  { text: '3、须在项目规定的有效时间段内，按竞卖方要求填写相关信息和上传竞卖方要求附件后作实质性响应后完成报价。' },
  { text: '4、在符合标的要求按报价最高的原则推荐成交方。' },
  { text: '5、竞租方/竞买方须在项目公告要求的报价时间内，登录平台后并填写相关信息和上传竞租方/竞买方要求附件后进入竞价大厅参与公开竞价（实时公示当前最高价），以最后提交的竞拍价为最终报价。' },
  {
    text: '6、竞买成功后，竞租方/竞买方须向平台建设服务方缴纳平台技术服务费（计算标准为：按成交金额的1%收取，单笔最低100元，单笔最高20000元。），若预支付服务费扣取后仍不足以支付平台技术服务费的，竞租方/竞买方须对所欠款项向平台建设服务方进行补缴。',
    important: true,
  },
  { text: '7、对交易过程中有异议，应向竞价方或平台建设服务方反馈。' },
  { text: '8、如系统出现不可预计的故障影响项目报价，将发布延迟报价通知。' },
  { text: '9、竞租方/竞买方应管理好平台登录认证信息，因保管不妥造成损失将自行负责。' },
  { text: '10、竞租方/竞买方应诚信经营，如违反相关条例将按运行规则处理。' },
];

/** 保证金形态（老系统 DepositType） */
type DepositType = 'none' | 'bond' | 'transfer' | 'mixed';

/** 标的级「保证金缴纳方式」（publish-form DEPOSIT_WAYS）→ 老系统 DepositType */
function depositTypeOf(way: string, required?: boolean): DepositType {
  if (required === false) return 'none';
  if (way === '电子保函（推荐）' || way === '电子保函') return 'bond';
  if (way === '转账') return 'transfer';
  if (way === '以上全部方式') return 'mixed';
  return 'none';
}

/** 老系统 BidDeposit 的 depositMessages */
const DEPOSIT_TIP: Record<DepositType, React.ReactNode> = {
  none: '本标的无需缴纳保证金，无需上传凭证或办理保函。',
  bond: (
    <span>
      本标的保证金已全面启用电子保函服务，
      <span style={{ color: '#ee2424' }}>竞租方/竞买方须在线申请保函</span>后方可参与在线报价。
    </span>
  ),
  transfer: '请您在报价截止之前以对公转账的方式向以下账户缴纳保证金。',
  mixed: '本标的保证金已启用电子保函服务，竞租方/竞买方除通过对公转账的方式外，也可在线申请电子保函。',
};

const Lbl = ({ req, children }: { req?: boolean; children: React.ReactNode }) => (
  <div style={{ fontSize: 13, marginBottom: 4 }}>
    {req && <span style={{ color: '#ff4d4f', marginRight: 2 }}>* </span>}
    {children}
  </div>
);

/** 竞拍须知正文框（十条条款，第 2 / 6 条标红；2026-11-12 用户裁决：报名须知页与标的详情「竞买须知」Tab 直接搬用本内容） */
export function AuctionNoticeBody() {
  return (
    <div style={DOC}>
      {NOTICE_PARAS.map((item, i) => (
        <p key={i} style={item.important ? IMPORTANT : P}>
          {item.text}
        </p>
      ))}
    </div>
  );
}

/**
 * 竞拍须知保证金区（按标的级缴纳方式四态动态呈现，BidDeposit 口径）。
 * readonly＝标的详情「竞买须知」Tab 只读形态：保留提示语 / 金额 / 账户信息，
 * 不渲染 汇款时间 / 凭证上传 / 保函申请 / 缴纳方式选择 等交互内容（与报价须知 Tab 同口径）。
 */
export function AuctionNoticeDeposit({ ctx, readonly }: { ctx?: TargetView; readonly?: boolean }) {
  /** 「以上全部方式」需竞租方/竞买方二选一（演示态） */
  const [mixedType, setMixedType] = useState<'bond' | 'transfer'>('bond');
  /** 保函开具演示态 */
  const [bondState, setBondState] = useState<'unissued' | 'applying' | 'issued'>('unissued');

  const v = ctx || batch.view();
  const PT = v.terms.party;
  const depProject = batches.list()[ctx ? ctx.gIdx : batches.idx()];
  /** 保证金缴纳方式存于标的（publish-form 标的级设置，REQ-V4-04 推翻 v3 C-89），取当前标的即可 */
  const depTarget = depProject.targets[ctx ? ctx.idx : depProject.currentIdx] || depProject.targets[0];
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
    <Section title={v.terms.deposit} style={{ maxWidth: 980 }}>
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

      {showBond && (
        <>
          <Descriptions size="small" column={1} colon>
            <Descriptions.Item label={v.terms.deposit + '金额'}>{v.depositText + '.00 元'}</Descriptions.Item>
          </Descriptions>
          {!readonly && <div style={{ marginTop: 16 }}>{bondStatusText()}</div>}
        </>
      )}

      {showTransfer && (
        <>
          <Descriptions size="small" column={2} colon>
            <Descriptions.Item label={v.terms.deposit + '金额'}>{v.depositText + '.00 元'}</Descriptions.Item>
            <Descriptions.Item label="开户行">{depProject.depositBank || '中国工商银行重庆解放碑支行'}</Descriptions.Item>
            <Descriptions.Item label="账户名">{depProject.depositAccountName || '重庆市渝中区机关事务管理局'}</Descriptions.Item>
            <Descriptions.Item label="账号">{depProject.depositAccountNo || '3100 0213 0920 0045 678'}</Descriptions.Item>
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
    </Section>
  );
}

export function AuctionNoticePage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  /** 来源标的上下文（?no= 命中 domain 总线标的） */
  const ctx = useMemo(() => {
    const no = sp.get('no');
    return no ? batches.allTargets().find((v) => v.code === no) : undefined;
  }, [sp]);

  /** 竞价窗口校验：竞拍大厅＝在线竞价环节，仅在竞价开始～截止时间内可进入
      （报名、资格审核阶段不得进入；?no= 未命中时按演示数据处理不门控；
       2026-11-26 用户裁决：倒计时竞价〔长期挂网〕无固定起止时间，按阶段门控——
       资格审核结束后（phase 进入 auction 及之后）才可进入竞拍大厅） */
  const win = useMemo(() => {
    if (!ctx) return null;
    if (ctx.auctionSubMode === 'countdown') return { cd: true, s: 0, e: Infinity, open: ctx.phase === 'bidding' };
    const s = new Date(ctx.startIso.replace(' ', 'T')).getTime();
    const e = new Date(ctx.endIso.replace(' ', 'T')).getTime();
    return { cd: false, s, e, open: true };
  }, [ctx]);
  const nowMs = Date.now();
  const notOpen = !!win && (win.cd ? !win.open : nowMs < win.s);
  const closed = !!win && !win.cd && nowMs >= win.e;

  /** 确认项：两个都必须勾选 */
  const [contractAgree, setContractAgree] = useState(false);
  const [readAgree, setReadAgree] = useState(false);
  const ready = contractAgree && readAgree;

  const cur = ctx || batch.view();
  const PT = cur.terms.party;

  /** 老系统：二次确认后再校验两个复选框 */
  const goNext = () => {
    if (win && win.cd && !win.open) {
      message.error('本标的采用倒计时竞价（长期挂网）模式：资格审核结束后自动开始竞价，届时方可进入竞拍大厅');
      return;
    }
    if (win && !win.cd && nowMs < win.s) {
      message.error('竞价尚未开始（竞价开始时间：' + (ctx ? ctx.start : '') + '），开始后才能进入竞拍大厅');
      return;
    }
    if (win && !win.cd && nowMs >= win.e) {
      message.error('竞价已结束，不可进入竞拍大厅');
      return;
    }
    if (!ready) {
      message.warning('请勾选确认信息');
      return;
    }
    navigate('/portal/auction-hall');
  };

  return (
    <PageWrap title="竞拍须知">
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        <a onClick={() => openTab('/portal/target-detail')}>公告详情</a>
        <span style={{ margin: '0 8px', color: 'rgba(0,0,0,.25)' }}>/</span>
        <span>竞拍须知</span>
      </div>

      {notOpen && (
        <Alert
          type="warning"
          showIcon
          style={{ maxWidth: 980, marginBottom: 16 }}
          message={
            win?.cd
              ? '本标的采用倒计时竞价（长期挂网）模式：资格审核结束后自动开始竞价，届时方可进入竞拍大厅。'
              : '竞价尚未开始，竞价开始时间：' + (ctx ? ctx.start : '') + '。报名审核通过后请在竞价开始时间进入竞拍大厅参与竞价。'
          }
        />
      )}
      {closed && (
        <Alert
          type="warning"
          showIcon
          style={{ maxWidth: 980, marginBottom: 16 }}
          message={'竞价已结束（竞价截止时间：' + (ctx ? ctx.end : '') + '），不可再进入竞拍大厅。'}
        />
      )}

      <Card
        size="small"
        style={{ marginBottom: 16, maxWidth: 980 }}
        title={<span style={{ fontSize: 15, fontWeight: 500 }}>{cur.name + ' · 竞拍须知'}</span>}
        extra={<Tag color="geekblue">在线竞价</Tag>}
      >
        <div style={{ maxWidth: 900 }}>
          <AuctionNoticeBody />
        </div>
      </Card>

      <AuctionNoticeDeposit ctx={ctx} />

      {/* 确认项 */}
      <div
        style={{
          maxWidth: 980, padding: '16px 12px', background: '#fff', border: '1px solid #f0f0f0',
          borderRadius: 8,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <Checkbox
            style={{ alignItems: 'flex-start' }}
            checked={contractAgree}
            onChange={(e) => setContractAgree(e.target.checked)}
          >
            <span style={{ color: '#ff0000', lineHeight: '22px' }}>
              竞买成功后，{PT}应按要求完成与出租方/处置方完成租售合同的签订与履约。如果{PT}不履约导致的未成交，不退平台服务费
            </span>
          </Checkbox>
          <Checkbox
            style={{ alignItems: 'flex-start' }}
            checked={readAgree}
            onChange={(e) => setReadAgree(e.target.checked)}
          >
            我已阅读，并确认以上信息
          </Checkbox>
        </div>
        <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
          <Popconfirm title="确认无误？" okText="确定" cancelText="取消" onConfirm={goNext} disabled={notOpen || closed}>
            <Button
              type="primary"
              style={ready && !notOpen && !closed ? undefined : { opacity: 0.45, cursor: 'not-allowed' }}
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

