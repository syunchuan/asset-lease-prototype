/* =========================================================
   网上报名-报价（供应商侧）——移植 asset-lease-v2/admin/signup-quote.html
   报名与报价在同一页面完成（不分步）；竞价模式 / 保证金方式切换演示，
   电子保函「开具中」阻断提交（REQ-109）。
   ========================================================= */

import React, { useMemo, useState } from 'react';
import { Alert, Button, Checkbox, Descriptions, Input, Select, Tag, Upload, message } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { PageWrap, Section } from '../../ui';
import { openTab } from '../../nav';
import { AttachmentPreview } from '../attachment';
import { batches } from '../../domain';
import { SIGNUP_REQUIRE_ITEMS } from './Registration';

/** 'YYYY-MM-DD HH:mm' / ISO → 'MM-DD HH:mm' 短格式 */
const short = (s: string) => (s || '').replace('T', ' ').slice(5, 16);

/** 字节数 → '1.2 MB' / '680 KB' */
const fmtSize = (n: number) =>
  n >= 1024 * 1024 ? (n / 1024 / 1024).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

type Mode = 'once' | 'score' | 'auction';
type Deposit = 'transfer' | 'bond' | 'mixed' | 'none';

const MODE_NAME: Record<Mode, string> = { once: '一次性报价', score: '一次性报价（评分最高成交）', auction: '在线公开竞价' };
const MODE_TIP: Record<Mode, string> = {
  once: '一次性报价：需填写报价金额并上传响应文件',
  score: '一次性报价（评分最高成交）：需填写报价金额、上传响应文件与评分材料',
  auction: '在线公开竞价：本次仅提交报名，竞价在竞拍平台完成',
};
const DEPOSIT_OPTIONS: { value: Deposit; label: string }[] = [
  { value: 'transfer', label: '保证金方式：转账' },
  { value: 'bond', label: '保证金方式：电子保函' },
  { value: 'mixed', label: '保证金方式：保函或转账' },
  { value: 'none', label: '保证金方式：无保证金' },
];

const Lbl = ({ req, children }: { req?: boolean; children: React.ReactNode }) => (
  <div style={{ fontSize: 13, marginBottom: 4 }}>
    {req && <span style={{ color: '#ff4d4f', marginRight: 2 }}>* </span>}
    {children}
  </div>
);

const Money = ({ children }: { children: React.ReactNode }) => (
  <span style={{ fontFamily: 'DIN Alternate, Arial, sans-serif', fontWeight: 600 }}>{children}</span>
);

export function SignupQuotePage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  /** 来源标的上下文（?no= 命中 domain 总线标的） */
  const ctx = useMemo(() => {
    const no = sp.get('no');
    return no ? batches.allTargets().find((v) => v.code === no) : undefined;
  }, [sp]);

  /** 时间窗校验：在线公开竞价＝报名窗，一次性报价/综合评分＝报价窗；窗外禁提交 */
  const win = useMemo(() => {
    if (!ctx) return null;
    const s = new Date(String(ctx.hasSignup ? ctx.signupStartIso : ctx.startIso).replace(' ', 'T')).getTime();
    const e = new Date(String(ctx.hasSignup ? ctx.signupEndIso : ctx.endIso).replace(' ', 'T')).getTime();
    return { s, e };
  }, [ctx]);
  const notOpen = !!win && Date.now() < win.s;
  const closed = !!win && Date.now() >= win.e;
  const winLabel = ctx?.hasSignup ? '报名' : '报价';
  const winStartText = ctx ? String(ctx.hasSignup ? ctx.signupStartIso : ctx.startIso).replace('T', ' ') : '';
  const [mode, setMode] = useState<Mode>(() =>
    ctx?.bidText === '在线公开竞价' ? 'auction' : ctx?.winRuleVal === 'score' ? 'score' : 'once',
  );
  const [dep, setDep] = useState<Deposit>('transfer');
  /** 保函最近一次查询时间（「刷新状态」真实更新） */
  const [bondAt, setBondAt] = useState('');
  /** 附件在线预览（文件名） */
  const [previewName, setPreviewName] = useState<string | null>(null);
  /** 资质附件：按材料项上传（材料名称 → 文件），文件名由竞买方自命名，含义以材料项为准（C-93） */
  const [reqFiles, setReqFiles] = useState<Record<string, { name: string; size: string }>>({
    '营业执照（副本）': { name: '营业执照（副本）.pdf', size: '1.2 MB' },
    法定代表人身份证明: { name: '法定代表人身份证明.pdf', size: '680 KB' },
    近三年审计报告: { name: '近三年审计报告.pdf', size: '5.6 MB' },
  });
  const pickReqFile = (label: string, file: File) =>
    setReqFiles((m) => ({ ...m, [label]: { name: file.name, size: fmtSize(file.size) } }));
  /** 响应文件（无分册清单、可多份，与资质附件分开归档） */
  const [respFiles, setRespFiles] = useState<{ name: string; size: string }[]>([
    { name: '响应文件-盖章件.pdf', size: '3.2 MB' },
  ]);
  const addRespFile = (file: File) => setRespFiles((m) => [...m, { name: file.name, size: fmtSize(file.size) }]);
  const removeRespFile = (name: string) => setRespFiles((m) => m.filter((f) => f.name !== name));
  /** 响应文件是否必传：取标的级配置（综合评分强制必传）；无上下文时按竞价模式兜底 */
  const respReq = ctx ? ctx.responseRequired : mode !== 'auction';

  const showTransfer = dep === 'transfer' || dep === 'mixed';
  const showBond = dep === 'bond' || dep === 'mixed';
  const showNone = dep === 'none';

  const submit = () => {
    if (notOpen) {
      message.error(winLabel + '尚未开始（' + winLabel + '开始时间：' + winStartText + '），暂不可提交');
      return;
    }
    if (closed) {
      message.error(winLabel + '已截止，不可提交');
      return;
    }
    if (dep === 'bond') {
      message.error('电子保函仍在开具中，暂不可提交报名');
      return;
    }
    const lost = SIGNUP_REQUIRE_ITEMS.机构.filter((it) => it.required && !reqFiles[it.label]).map((it) => it.label);
    if (lost.length) {
      message.error('必传资质附件缺失（' + lost.join('、') + '），不可提交报名');
      return;
    }
    if (respReq && respFiles.length === 0) {
      message.error('本项目要求上传响应文件，未上传不可提交报名');
      return;
    }
    message.success('报名提交成功（如余额不足将触发服务费预支付）');
  };

  return (
    <PageWrap
      title="网上报名 · 报价"
      extra={
        <Select
          style={{ width: 210 }}
          value={mode}
          onChange={(v) => setMode(v as Mode)}
          options={(Object.keys(MODE_NAME) as Mode[]).map((m) => ({ value: m, label: '竞价模式：' + MODE_NAME[m] }))}
        />
      }
    >
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>
        <a onClick={() => openTab('/portal/target-detail')}>公告详情</a>
        <span style={{ margin: '0 8px', color: 'rgba(0,0,0,.25)' }}>/</span>
        <a
          onClick={() =>
            navigate(
              '/admin/' + (ctx && ctx.bidMode !== 'auction' ? 'quote-notice' : 'signup-notice') +
                (sp.get('no') ? '?no=' + sp.get('no') : ''),
            )
          }
        >
          {ctx && ctx.bidMode !== 'auction' ? '报价须知' : '报名须知'}
        </a>
        <span style={{ margin: '0 8px', color: 'rgba(0,0,0,.25)' }}>/</span>
        <span>网上报名</span>
      </div>
      <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 12 }}>
        标的：{ctx ? ctx.name + '（' + ctx.code + '）' : '渝中区解放碑临街门面 3 年租赁权（ZS-2026-0031）'}
      </div>

      {/* 概要条 */}
      <div
        style={{
          display: 'flex', flexWrap: 'wrap', gap: '10px 28px', background: '#fff',
          border: '1px solid #f0f0f0', borderRadius: 8, padding: '12px 16px', marginBottom: 16,
        }}
      >
        {[
          ['标的名称', ctx ? ctx.name : '解放碑片区临街门面招租'],
          ['竞价模式', ctx ? ctx.bidText : MODE_NAME[mode]],
          [
            '报名截止',
            ctx
              ? ctx.auctionSubMode === 'countdown'
                ? '长期挂网（无人参与则不设截止时间）· 报名倒计时 ' + ctx.regDuration + ' 小时'
                : ctx.signup
                  ? short(ctx.signup) + ' ~ ' + short(ctx.signupEndIso)
                  : '2026-10-12 17:00:00'
              : '2026-10-12 17:00:00',
          ],
          [
            '报价截止',
            ctx
              ? ctx.auctionSubMode === 'countdown'
                ? '竞价时长 ' + ctx.quoteHours + ' 小时 ' + ctx.quoteMinutes + ' 分钟 · 延时周期 ' + ctx.delayCycle + ' 分钟'
                : (ctx.bidText === '在线公开竞价' ? '竞价 ' : '报价 ') + short(ctx.start) + ' ~ ' + short(ctx.end)
              : mode === 'auction'
                ? '竞价 2026-10-16 09:00 ~ 11:00'
                : '2026-10-15 17:00:00',
          ],
          ['起拍价', ctx ? ctx.priceText : '—'],
          ['限价', ctx ? (typeof ctx.floorPrice === 'number' ? '有（金额不予展示）' : '无') : '—'],
        ].map(([l, v]) => (
          <span key={l} style={{ fontSize: 13 }}>
            <span style={{ color: 'rgba(0,0,0,.45)', marginRight: 8 }}>{l}</span>
            {l === '起拍价' ? <Money>{v}</Money> : v}
          </span>
        ))}
      </div>

      {/* 报名信息 */}
      <Section title="报名信息" extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>联系信息用于报名审核与后续通知</span>}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', columnGap: 24 }}>
          <div style={{ marginBottom: 12 }}>
            <Lbl req>联系人</Lbl>
            <Input placeholder="请输入联系人姓名" />
          </div>
          <div style={{ marginBottom: 12 }}>
            <Lbl req>联系电话</Lbl>
            <Input placeholder="请输入手机号" />
          </div>
          <div style={{ marginBottom: 12 }}>
            <Lbl>邮箱</Lbl>
            <Input placeholder="选填，用于接收通知" />
          </div>
          <div style={{ marginBottom: 12 }}>
            <Lbl>报名主体</Lbl>
            <Input value="重庆宏远实业有限公司（机构）" readOnly style={{ background: '#fafafa' }} />
          </div>
        </div>

        <div style={{ marginBottom: 12 }}>
          <Lbl req>资质附件</Lbl>
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', margin: '0 0 8px' }}>
            按项目资质要求清单逐项上传（材料项名称由项目配置下发，与文件名无关）；带 <b>必传</b>{' '}
            标记的材料项缺失将被拒绝提交（REQ-45）；附件支持在线预览，不支持在线编辑。
          </div>
          {SIGNUP_REQUIRE_ITEMS.机构.map((it) => {
            const file = reqFiles[it.label];
            return (
              <div
                key={it.label}
                style={{
                  display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
                  border: '1px solid #f0f0f0', borderRadius: 6, marginBottom: 8, fontSize: 13,
                }}
              >
                <span style={{ width: 160, flexShrink: 0 }}>{it.label}</span>
                <Tag color={it.required ? 'error' : 'default'}>{it.required ? '必传' : '选传'}</Tag>
                {file ? (
                  <>
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      📄 {file.name}
                    </span>
                    <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12, flexShrink: 0 }}>{file.size}</span>
                    <a style={{ fontSize: 13, flexShrink: 0 }} onClick={() => setPreviewName(file.name)}>
                      在线预览
                    </a>
                    <Upload
                      beforeUpload={(f) => {
                        pickReqFile(it.label, f);
                        return false;
                      }}
                      showUploadList={false}
                    >
                      <a style={{ fontSize: 13, flexShrink: 0 }}>重新上传</a>
                    </Upload>
                  </>
                ) : (
                  <Upload
                    beforeUpload={(f) => {
                      pickReqFile(it.label, f);
                      return false;
                    }}
                    showUploadList={false}
                  >
                    <Button type="dashed" size="small">
                      ＋ 上传
                    </Button>
                  </Upload>
                )}
              </div>
            );
          })}
        </div>

        <div style={{ marginBottom: 0 }}>
          <Lbl req>竞买要求确认</Lbl>
          <Checkbox defaultChecked>
            <span style={{ fontSize: 13 }}>我方已阅读并接受公告、报名须知及竞拍须知全部内容，承诺所提交材料真实有效。</span>
          </Checkbox>
        </div>
      </Section>

      {/* 报价信息 */}
      <Section title="报价信息" extra={<span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>{MODE_TIP[mode]}</span>}>
        {mode === 'auction' ? (
          <Alert
            type="info"
            showIcon
            message={
              <span>
                在线公开竞价模式下，本次仅提交<b>报名</b>；报名审核通过后于竞价开始时间进入竞拍平台报价。
                <br />
                竞价开始：2026-10-16 09:00:00　|　竞价结束：2026-10-16 11:00:00（不设自动延期）
              </span>
            }
          />
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', columnGap: 24 }}>
              <div style={{ marginBottom: 12 }}>
                <Lbl req>报价金额（{ctx ? ctx.priceModeText : '元/月'}）</Lbl>
                <Input
                  size="large"
                  placeholder={
                    '不得低于起始' + (ctx ? (ctx.bidMode === 'auction' ? '月租金 ' + ctx.monthRentText : '价格 ' + ctx.priceText) : '价格')
                  }
                />
                <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>
                  报价金额加密存储（REQ-54）；提交后在报价截止前可修改或撤回。
                </div>
              </div>
              <div style={{ marginBottom: 12 }}>
                <Lbl req={respReq}>响应文件{respReq ? '' : '（选传）'}</Lbl>
                <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 6 }}>
                  {respReq
                    ? '与资质附件分开上传（可多份），本项目要求必须上传；格式不限，单文件 ≤50MB。'
                    : '与资质附件分开上传（可多份），本项目未要求必须上传；格式不限，单文件 ≤50MB。'}
                </div>
                {respFiles.map((f) => (
                  <div
                    key={f.name}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 10, padding: '6px 12px',
                      border: '1px solid #f0f0f0', borderRadius: 6, marginBottom: 6, fontSize: 13,
                    }}
                  >
                    <span style={{ minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      📄 {f.name}
                    </span>
                    <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12, flexShrink: 0 }}>{f.size}</span>
                    <a style={{ fontSize: 13, flexShrink: 0 }} onClick={() => setPreviewName(f.name)}>
                      在线预览
                    </a>
                    <a style={{ fontSize: 13, flexShrink: 0, color: '#B4342F' }} onClick={() => removeRespFile(f.name)}>
                      移除
                    </a>
                  </div>
                ))}
                <Upload
                  beforeUpload={(f) => {
                    addRespFile(f);
                    return false;
                  }}
                  showUploadList={false}
                >
                  <Button type="dashed">＋ 上传响应文件</Button>
                </Upload>
                {respReq && respFiles.length === 0 && (
                  <div style={{ fontSize: 12, color: '#ff4d4f', marginTop: 4 }}>响应文件为必传项，未上传不可提交报名</div>
                )}
              </div>
            </div>
            {mode === 'score' && (
              <div style={{ marginBottom: 0 }}>
                <Lbl req>评分材料</Lbl>
                <Upload beforeUpload={() => false} showUploadList={false}>
                  <Button type="dashed">＋ 上传评分材料</Button>
                </Upload>
                <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>
                  评分最高成交须提交评分标准对应的支撑材料，评审依据材料与响应文件确定综合得分。
                </div>
              </div>
            )}
          </>
        )}
      </Section>

      {/* 保证金信息 */}
      <Section
        title="保证金信息"
        extra={
          <Select style={{ width: 220 }} value={dep} onChange={(v) => setDep(v as Deposit)} options={DEPOSIT_OPTIONS} />
        }
        style={{ marginBottom: 0 }}
      >
        {showTransfer && (
          <div style={{ marginBottom: showBond ? 20 : 0 }}>
            <div style={{ marginBottom: 12 }}>
              <Lbl req>转账凭证</Lbl>
              <Upload beforeUpload={() => false} showUploadList={false}>
                <Button type="dashed">＋ 上传转账凭证</Button>
              </Upload>
            </div>
            <Descriptions size="small" column={2} colon>
              <Descriptions.Item label="开户行">中国建设银行重庆渝中支行</Descriptions.Item>
              <Descriptions.Item label="账户名">重庆渝小蜂科技有限公司</Descriptions.Item>
              <Descriptions.Item label="银行账号">5000 1234 5678 9000 0000</Descriptions.Item>
              <Descriptions.Item label="保证金金额">
                <Money>{ctx ? ctx.depositText + '.00' : '—'}</Money>
              </Descriptions.Item>
              <Descriptions.Item label="缴纳时限">报名截止后 2 个工作日内</Descriptions.Item>
            </Descriptions>
          </div>
        )}

        {showBond && (
          <div style={{ marginBottom: 0 }}>
            <Alert
              type="warning"
              showIcon
              style={{ marginBottom: 16 }}
              message={
                <span>
                  电子保函<b>开具中</b>不允许提交报名；已成功开具后<b>不支持切换为转账</b>（REQ-109）。
                </span>
              }
            />
            <Descriptions size="small" column={2} colon>
              <Descriptions.Item label="保函状态">
                <span style={{ color: '#faad14' }}>
                  <span
                    style={{
                      display: 'inline-block', width: 6, height: 6, borderRadius: 3,
                      background: '#faad14', marginRight: 6,
                    }}
                  />
                  开具中
                </span>
              </Descriptions.Item>
              <Descriptions.Item label="保函金额">
                <Money>{ctx ? ctx.depositText + '.00' : '—'}</Money>
              </Descriptions.Item>
              <Descriptions.Item label="申请时间">2026-10-09 09:20:11</Descriptions.Item>
              {bondAt && <Descriptions.Item label="最近查询">{bondAt}</Descriptions.Item>}
              <Descriptions.Item label="操作">
                <a onClick={() => { setBondAt(new Date().toLocaleString('zh-CN', { hour12: false })); message.success('保函状态已更新：开具成功'); }}>
                  刷新状态
                </a>
              </Descriptions.Item>
            </Descriptions>
          </div>
        )}

        {showNone && (
          <div style={{ textAlign: 'center', color: 'rgba(0,0,0,.45)', padding: '24px 0', fontSize: 13 }}>
            本项目未设置保证金，无需上传凭证或办理保函。
          </div>
        )}
      </Section>

      {/* 底部操作 */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, marginTop: 24 }}>
        <div style={{ display: 'flex', gap: 12 }}>
          <Button size="large" onClick={() => navigate(-1)}>返回</Button>
          <Button type="primary" size="large" disabled={notOpen || closed} onClick={submit}>
            提交报名
          </Button>
        </div>
        {(notOpen || closed) && (
          <div style={{ fontSize: 12, color: '#ff4d4f' }}>
            {notOpen
              ? winLabel + '尚未开始（' + winLabel + '开始时间：' + winStartText + '），暂不可提交'
              : winLabel + '已截止，不可提交'}
          </div>
        )}
      </div>

      {/* 附件在线预览 */}
      <AttachmentPreview name={previewName} onClose={() => setPreviewName(null)} />
    </PageWrap>
  );
}
