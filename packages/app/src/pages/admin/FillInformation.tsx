/* =========================================================
   填写标的信息（发布租售公告第 2 步＝公告编辑页；V4 重构自 v3 填写信息页）
   - REQ-V4-02：取消项目名称 / 项目编号字段 → 2026-11-19 D-15：基础信息区恢复批次级「项目名称」
   - 2026-11-19 D-16：取消公告名称设置与竞买须知录入（REQ-V4-03 作废）
   - REQ-V4-04：交易设置（竞价方式 / 时间设置 / 成交规则）与相关附件全部在标的信息中设置
   - 2026-11-19 D-17：保证金缴纳方式、金额与开户行账户整体放入标的信息（REQ-V4-15 作废）
   - 2026-11-19 D-19：竞价方式合并（一次性报价可选成交方式：报价最高/评分最高）
   - 2026-11-19 D-20/D-21：复制建议修改标记、底部工具栏「预览」按钮（新标签页）
   - 组织形式选择保留（D-2），?org=self|agent 带入
   ========================================================= */

import React, { useEffect, useMemo, useState } from 'react';
import { Button, Input, message, Radio, Steps, Switch } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AREA_REQUIRED, blankTarget, btnSecondary, FormItem, Grid, ModeCard, TargetPanel } from './publish-form';
import { PageWrap, Section, StickyActionBar } from '../../ui';
import { OrgPicker } from '../org-picker';
import { openTab } from '../../nav';
import { batch, batches, nextGroupNo, rules, useStoreVersion } from '../../domain';
import type { Batch, Target } from '../../domain';
import { findTargetRow } from './project-rows';

export function FillInformationPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  useStoreVersion();

  /* 2026-11-25：?no= 定位目标批次（项目列表「编辑 / 快捷重新发起」入口），编辑与下一步预览同批次；
     须在 useState 初始化前执行，保证页面数据取自目标批次 */
  const noParam = searchParams.get('no');
  if (noParam) {
    const tr = findTargetRow(noParam);
    if (tr && tr.g.pIdx !== batches.idx()) batches.select(tr.g.pIdx);
  }

  const [isLease, setIsLease] = useState(batch.get().flowMode === 'lease');
  /** 批次级项目名称（D-15：公告标题 / 分组展示名） */
  const [projectName, setProjectName] = useState(batch.get().projectName || '');
  /** 项目编号（2026-11-24 用户裁决：非必填，留空发布时自动生成 FZ-YYYY-xxx） */
  const [groupNoInput, setGroupNoInput] = useState(batch.get().groupNo || '');
  /** 是否与租售方一致（2026-11-19 用户裁决：默认「是」，进入页面即落库） */
  const [sameAsLessor, setSameAsLessor] = useState(true);
  /** 租售方（组织机构选择器；选择后落库，预览页同源展示） */
  const [lessorName, setLessorName] = useState(batch.get().lessor && batch.get().sameAsLessor === false ? batch.get().lessor : '重庆市渝中区国有资产管理中心');
  const [lessorOpen, setLessorOpen] = useState(false);
  /** 执行方 / 租售方联系人（受控并落库，contact / lessorContact 合成串供公告正文与门户展示） */
  const [execName, setExecName] = useState(batch.get().execContactName || '张明');
  const [execPhone, setExecPhone] = useState(batch.get().execContactPhone || '138 8300 1021');
  const [lessorContactName, setLessorContactName] = useState(batch.get().lessorContactName || '李强');
  const [lessorContactPhone, setLessorContactPhone] = useState(batch.get().lessorContactPhone || '139 8300 2022');
  const [curIdx, setCurIdx] = useState(batch.get().currentIdx || 0);
  const [targets, setTargets] = useState<Target[]>(() => batch.targets().map((t) => ({ ...t })));

  /* 步骤条：按竞价方式 × 是否启用评审派生（取当前标的） */
  const formMode = targets[0]?.mode || 'auction';
  const formEvalOn = rules.showEval(formMode) && targets.some((t) => rules.evalLocked(t.mode, t.winRule) || t.evaluation === 'yes');
  const flowSteps = rules.flowSteps(formMode, formEvalOn);
  const isAgent = searchParams.get('org') === 'agent';

  const toast = (msg: string) => message.info(msg);
  const targetsMemo = useMemo(() => targets, [targets]);

  /** 标的级变更：更新本地 + 写回总线 */
  const patchTarget = (i: number, patch: Partial<Target>) => {
    setTargets((prev) => {
      const next = prev.map((t, idx) => (idx === i ? { ...t, ...patch } : t));
      batch.patchTarget(i, patch as Record<string, never> as Partial<Target>);
      return next;
    });
  };

  const selectTarget = (i: number) => {
    setCurIdx(i);
    batch.setCurrent(i);
  };

  const addTarget = () => {
    setTargets((prev) => {
      const next = [...prev];
      next.splice(curIdx + 1, 0, blankTarget());
      batch.targets().splice(curIdx + 1, 0, blankTarget());
      return next;
    });
    setCurIdx(curIdx + 1);
    message.success('已新增空白标的 ' + (curIdx + 2) + '：请逐项录入（图片与附件须重新上传）');
  };

  const copyTarget = (i: number) => {
    setTargets((prev) => {
      const copy = { ...JSON.parse(JSON.stringify(prev[i])) };
      copy.short = (copy.short || '') + '（副本）';
      copy.name = (copy.name || '') + '（副本）';
      copy.filled = false;
      /* D-20 复制建议修改标记：名称 / 面积 / 地址 / 描述 / 图片 / 附件 / 保证金金额 / 优先权人名称 / 证件号为复制后须重点核对处，标红提示逐项调整 */
      copy.copyFlags = ['name', 'area', 'address', 'imgs', 'desc', 'attaches', 'deposit', 'priorityTenant', 'priorityTenantCert'];
      const next = [...prev];
      next.splice(i + 1, 0, copy);
      const busCopy = { ...JSON.parse(JSON.stringify(batch.targets()[i])) };
      busCopy.short = copy.short;
      busCopy.name = copy.name;
      busCopy.filled = false;
      busCopy.copyFlags = copy.copyFlags;
      batch.targets().splice(i + 1, 0, busCopy);
      return next;
    });
    setCurIdx(i + 1);
    message.success('已复制此标的：红色「建议修改」标记处须逐项调整（图片不复制须重新上传；附件与保证金金额带入源标的内容，须核对更新）');
  };

  const removeTarget = (i: number) => {
    if (targets.length <= 1) {
      message.warning('至少保留一个标的');
      return;
    }
    setTargets((prev) => {
      const next = prev.filter((_, idx) => idx !== i);
      batch.targets().splice(i, 1);
      return next;
    });
    if (curIdx > targets.length - 2) setCurIdx(Math.max(0, targets.length - 2));
    message.success('已删除标的');
  };

  /** 批次级公共信息变更（REQ-V4-05） */
  const patchBatch = (patch: Partial<Batch>) => batch.patch(patch);

  /* 组织形式落库（REQ-75 委托流转 / 自主组织，2026-11-12）：?org=self|agent 随批次保存，
     开标结果确认页按它派生委托流转门控；租售执行方名称随组织形式落库（2026-11-25：预览同源展示）；
     代理机构给默认选中值，避免「下一步」校验误报 */
  useEffect(() => {
    patchBatch({
      orgType: isAgent ? 'agent' : 'self',
      sameAsLessor: true,
      execOrg: isAgent ? '重庆渝中招标代理有限公司' : '重庆市渝中区机关事务管理局',
      ...(isAgent && !batch.get().agentOrg ? { agentOrg: '重庆渝中招标代理有限公司' } : {}),
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const t = targetsMemo[curIdx];

  /* 下一步校验（2026-11-25 用户裁决，参考老系统 rc-form validateFieldsAndScroll）：
     点击「下一步」后进入校验态（checked），错误以红色文字显示在对应输入框下方（FormItem.error），
     并自动切换到首个有错标的选项卡 + scrollIntoView 定位到首个错误字段；随输入即时消除红字。
     errs key＝字段定位键（批次级直接字段名；标的级 t{i}.{field}），插入顺序＝页面 DOM 顺序（首个 key 即首个错误项） */
  const phoneOk = (s: string) => /^1\d{10}$/.test(String(s || '').replace(/\s+/g, ''));
  const validateAll = (): { errs: Record<string, string>; firstBadTarget: number; firstKey: string } => {
    const errs: Record<string, string> = {};
    const put = (k: string, msg: string) => {
      errs[k] = msg;
    };
    if (!projectName.trim()) put('projectName', '请输入项目名称');
    if (!execName.trim()) put('execName', '请输入执行方联系人');
    if (!phoneOk(execPhone)) put('execPhone', '手机号格式不正确（11 位手机号）');
    if (!sameAsLessor) {
      if (!lessorContactName.trim()) put('lessorContactName', '请输入租售方联系人');
      if (!phoneOk(lessorContactPhone)) put('lessorContactPhone', '手机号格式不正确（11 位手机号）');
    }
    if (isAgent && !batch.get().agentOrg) put('agentOrg', '请选择代理机构');

    let firstBadTarget = -1;
    targetsMemo.forEach((x, i) => {
      const b = 't' + i + '.';
      const miss = (k: string, msg: string) => {
        if (firstBadTarget < 0) firstBadTarget = i;
        put(b + k, msg);
      };
      if (!x.name?.trim()) miss('name', '请输入标的名称');
      if (AREA_REQUIRED.indexOf(x.category) !== -1 && (!x.area || Number(x.area) <= 0)) miss('area', '请输入面积');
      if (!x.address?.trim()) miss('address', '请输入详细地址');
      if (!x.desc?.trim()) miss('desc', '请输入标的描述');
      if (isLease) {
        if (!Number(x.stockLimit)) miss('stockLimit', '请输入最低限价（月租金）');
      } else if (!Number(x.price)) {
        miss('price', x.mode === 'auction' ? '请输入竞价起始价' : '请输入起始价格 / 限价');
      }
      if (x.mode === 'auction') {
        /* 固定期限竞价才有固定报名 / 竞价时间字段；倒计时模式（countdown）无报名截止 / 竞价起止输入项，不校验；
           2026-11-26 用户裁决：报名开始时间两模式设置一致（自定义时校验必填），倒计时模式公示竞价时长，
           校验口径与固定期限一致（不能短于 1 小时） */
        if ((x.signupStartMode || 'publish') === 'custom' && !x.signupStart) miss('signupStart', '请选择自定义报名开始时间');
        if ((x.auctionSubMode || 'standard') === 'standard') {
          if (!x.signupEnd) miss('signupEnd', '请选择报名截止时间');
          else if (x.signupStart && x.signupEnd <= x.signupStart) miss('signupOrder', '报名截止时间须晚于报名开始时间');
          if (!x.auctionStart) miss('auctionStart', '请选择竞价开始时间');
          else if (x.signupEnd && x.auctionStart <= x.signupEnd) miss('auctionOrder', '竞价开始时间须晚于报名截止时间');
        }
        /* 竞价时长与输入框同兜底口径（未录入＝默认 1 小时 0 分钟）：演示批次老标的无 quoteHours 时按显示值校验 */
        if ((Number(x.quoteHours ?? 1) || 0) * 60 + (Number(x.quoteMinutes ?? 0) || 0) < 60) miss('bidDuration', '竞价时长不能短于 1 小时');
      } else {
        if ((x.quoteTimeMode || 'pub_notice') === 'specified_time' && !x.quoteStart) miss('quoteStart', '请选择报价开始时间');
        if (!x.quoteEnd) miss('quoteEnd', '请选择报价截止时间');
        else if (x.quoteStart && x.quoteEnd <= x.quoteStart) miss('quoteOrder', '报价截止时间须晚于报价开始时间');
        if (x.responseRequired && !x.responseNote?.trim()) miss('responseNote', '请填写响应文件上传说明');
      }
      if (x.depositWay !== '无' && !Number(x.deposit)) miss('deposit', '请输入保证金金额');
    });
    return { errs, firstBadTarget, firstKey: Object.keys(errs)[0] || '' };
  };

  const [checked, setChecked] = useState(false);
  const validation = checked ? validateAll() : { errs: {} as Record<string, string>, firstBadTarget: -1, firstKey: '' };
  const errs = validation.errs;
  /* 当前标的的校验错误（去 t{i}. 前缀），供 TargetPanel 红字提示与锚点定位 */
  const curPrefix = 't' + curIdx + '.';
  const curErrs: Record<string, string> = {};
  Object.keys(errs).forEach((k) => {
    if (k.indexOf(curPrefix) === 0) curErrs[k.slice(curPrefix.length)] = errs[k];
  });
  /* 滚动定位：下一步触发（scrollKey 置值）→ 选项卡切换重渲染出现锚点元素后 scrollIntoView */
  const [scrollKey, setScrollKey] = useState('');
  useEffect(() => {
    if (!scrollKey) return;
    const scroll = () => {
      const el = document.getElementById('f-' + scrollKey);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setScrollKey('');
    };
    const timer = setTimeout(scroll, 60); /* 等待选项卡切换后的重渲染提交 */
    return () => clearTimeout(timer);
  }, [scrollKey]);


  /* 左侧锚点导航：标的信息下按当前标的的竞价方式派生二级分区导航（与 TargetPanel 分区一一对应） */
  const ctAuction = t?.mode === 'auction';
  const navItems: { href: string; label: string; sub?: boolean }[] = [
    { href: '#public', label: '基础信息' },
    { href: '#target', label: '标的信息' },
    { href: '#sec-mode', label: '竞价方式', sub: true },
    { href: '#sec-basic', label: '标的基本信息', sub: true },
    { href: '#sec-price', label: ctAuction ? '竞价设置' : '价格设置', sub: true },
    { href: '#sec-attach', label: '相关附件', sub: true },
  ];
  if (ctAuction) {
    navItems.push({ href: '#sec-signup', label: '报名设置', sub: true });
    /* 竞价时间（2026-11-26 用户裁决：倒计时模式亦含竞价时长 / 延时周期设置，两模式均展示） */
    navItems.push({ href: '#sec-bidtime', label: '竞价时间', sub: true });
  } else {
    navItems.push({ href: '#sec-quotetime', label: '报价时间', sub: true });
    navItems.push({ href: '#sec-rule', label: '成交规则', sub: true });
  }
  navItems.push({ href: '#sec-req', label: '竞买要求', sub: true });
  navItems.push({ href: '#sec-deposit', label: '保证金设置', sub: true });

  return (
    <PageWrap title="填写标的信息">
      {/* 流程步骤条：步骤多、文案长，置于正文整宽（放头部 extra 会被压缩遮挡） */}
      <Steps size="small" current={0} items={flowSteps.map((s) => ({ title: s }))} style={{ marginBottom: 20 }} />
      <div style={{ display: 'flex', gap: 24 }}>
        {/* 左侧锚点导航 */}
        <nav style={{ flex: '0 0 130px', position: 'sticky', top: 16, alignSelf: 'flex-start' }}>
          {navItems.map((item) => (
            <a
              key={item.href}
              href={item.href}
              onClick={(e) => {
                e.preventDefault();
                /* 垂直居中基础上再上浮 200px：标题出现在视口中上部，避开顶部应用栏与标的选项卡悬浮栏 */
                const el = document.querySelector(item.href);
                if (el) {
                  const rect = el.getBoundingClientRect();
                  const top = rect.top + window.scrollY - window.innerHeight / 2 + rect.height / 2 + 200;
                  window.scrollTo({ top, behavior: 'smooth' });
                }
              }}
              style={{
                display: 'block',
                padding: item.sub ? '5px 0 5px 14px' : '8px 0',
                fontSize: item.sub ? 12 : 13,
                color: item.sub ? 'rgba(0,0,0,.55)' : 'rgba(0,0,0,.65)',
              }}
            >
              {item.label}
            </a>
          ))}
        </nav>

        <div style={{ flex: 1, minWidth: 0 }}>
          {/* 基础信息（D-15：批次级项目名称 + 执行方/租售方联系人、租售方、代理机构；D-17：收付款账户与保证金缴纳方式已下沉「标的信息」逐标的设置；REQ-V4-06：发布时复制进本批次每个标的） */}
          <Section title="基础信息">
            <div id="public" style={{ scrollMarginTop: 72 }} />
            <FormItem label="流转方式" required wide>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: 12, maxWidth: 720 }}>
                <ModeCard
                  title="资产处置"
                  desc=""
                  active={!isLease}
                  onClick={() => {
                    setIsLease(false);
                    patchBatch({ flowMode: 'dispose' });
                  }}
                />
                <ModeCard
                  title="资产租赁"
                  desc=""
                  active={isLease}
                  onClick={() => {
                    setIsLease(true);
                    patchBatch({ flowMode: 'lease' });
                  }}
                />
              </div>
            </FormItem>
            <FormItem
              label="项目名称"
              required
              error={errs['projectName']}
              fieldId={errs['projectName'] ? 'projectName' : undefined}
            >
              <Input
                value={projectName}
                placeholder="请输入项目名称"
                onChange={(e) => {
                  setProjectName(e.target.value);
                  patchBatch({ projectName: e.target.value });
                }}
              />
            </FormItem>
            {/* 项目编号（2026-11-24 用户裁决）：非必填，留空发布时自动生成 */}
            <FormItem label="项目编号">
              <Input
                value={groupNoInput}
                placeholder="留空自动生成"
                onChange={(e) => {
                  setGroupNoInput(e.target.value);
                  patchBatch({ groupNo: e.target.value.trim() });
                }}
              />
            </FormItem>
            <div style={{ maxWidth: 860 }}>
              <Grid cols={2}>
                <FormItem label="租售执行方" required>
                  <Input readOnly style={{ background: '#fafafa' }} value={isAgent ? '重庆渝中招标代理有限公司' : '重庆市渝中区机关事务管理局'} />
                </FormItem>
                <FormItem label="是否与租售方一致">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Switch checked={sameAsLessor} onChange={(v) => { setSameAsLessor(v); patchBatch({ sameAsLessor: v }); }} />
                    <span>{sameAsLessor ? '是' : '否'}</span>
                  </div>
                </FormItem>
              </Grid>
            </div>
            {/* 2026-11-25：联系人受控落库——contact / lessorContact 合成串随批次保存，公告预览/门户同源动态展示 */}
            <FormItem label="执行方联系人" required error={errs['execName']} fieldId={errs['execName'] ? 'execName' : undefined}>
              <Input
                value={execName}
                onChange={(e) => {
                  setExecName(e.target.value);
                  patchBatch({ execContactName: e.target.value, contact: [e.target.value, execPhone].filter(Boolean).join('　') });
                }}
              />
            </FormItem>
            <FormItem label="执行方联系手机号" required error={errs['execPhone']} fieldId={errs['execPhone'] ? 'execPhone' : undefined}>
              <Input
                value={execPhone}
                onChange={(e) => {
                  setExecPhone(e.target.value);
                  patchBatch({ execContactPhone: e.target.value, contact: [execName, e.target.value].filter(Boolean).join('　') });
                }}
              />
            </FormItem>
            {!sameAsLessor && (
              <>
                <FormItem label="租售方" required>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Input readOnly style={{ flex: 1, background: '#fafafa' }} value={lessorName} placeholder="请选择租售方（组织）" />
                    <Button className={btnSecondary} onClick={() => setLessorOpen(true)}>选择</Button>
                  </div>
                </FormItem>
                <FormItem label="租售方联系人" required error={errs['lessorContactName']} fieldId={errs['lessorContactName'] ? 'lessorContactName' : undefined}>
                  <Input
                    value={lessorContactName}
                    onChange={(e) => {
                      setLessorContactName(e.target.value);
                      patchBatch({ lessorContactName: e.target.value, lessorContact: [e.target.value, lessorContactPhone].filter(Boolean).join('　') });
                    }}
                  />
                </FormItem>
                <FormItem label="租售方联系手机号" required error={errs['lessorContactPhone']} fieldId={errs['lessorContactPhone'] ? 'lessorContactPhone' : undefined}>
                  <Input
                    value={lessorContactPhone}
                    onChange={(e) => {
                      setLessorContactPhone(e.target.value);
                      patchBatch({ lessorContactPhone: e.target.value, lessorContact: [lessorContactName, e.target.value].filter(Boolean).join('　') });
                    }}
                  />
                </FormItem>
              </>
            )}
            {isAgent && (
              <FormItem label="代理机构" required error={errs['agentOrg']} fieldId={errs['agentOrg'] ? 'agentOrg' : undefined}>
                <Select2 onPick={(v) => patchBatch({ agentOrg: v })} />
              </FormItem>
            )}
          </Section>

          {/* 标的信息（REQ-V4-04：交易设置 / 时间设置 / 成交规则 / 相关附件在标的信息中逐标的设置；D-17：保证金设置（缴纳方式 / 金额 / 开户行账户）同样逐标的设置） */}
          <Section title="标的信息">
            <div id="target" style={{ scrollMarginTop: 72 }} />
            {/* 标的选项卡：上下两行（选项卡 + 常驻操作按钮），整体 sticky 悬浮在长标的面板之上（对齐 v2 .tt-bar） */}
            <div style={{ border: '1px solid #d9d9d9', borderRadius: '8px 8px 0 0' }}>
              <div style={{ position: 'sticky', top: 64, zIndex: 10, background: '#fff' }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', padding: '12px 12px 0', background: '#E9EEF6', borderRadius: '7px 7px 0 0' }}>
                <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 6, overflowX: 'auto' }}>
                  {targetsMemo.map((x, i) => {
                    /* 2026-11-25 用户裁决：校验态下标红存在问题的标的（红点＋红字），录入正确后随校验自动取消 */
                    const bad = checked && Object.keys(errs).some((k) => k.indexOf('t' + i + '.') === 0);
                    return (
                      <div
                        key={i}
                        onClick={() => selectTarget(i)}
                        style={{
                          padding: '9px 14px',
                          background: i === curIdx ? '#fff' : '#f0f2f5',
                          border: '1px solid ' + (bad ? '#ff4d4f' : '#d9d9d9'),
                          borderBottom: i === curIdx ? '1px solid #fff' : '1px solid ' + (bad ? '#ff4d4f' : '#d9d9d9'),
                          borderRadius: '6px 6px 0 0',
                          fontSize: 13,
                          cursor: 'pointer',
                          whiteSpace: 'nowrap',
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          color: bad ? '#ff4d4f' : undefined,
                        }}
                      >
                        <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: bad ? '#ff4d4f' : x.filled ? '#52c41a' : '#d9d9d9' }} />
                        <span>标的 {i + 1} · {x.short || '未命名'}{bad ? '（待完善）' : ''}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 12px', background: '#fff' }}>
                <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>
                  当前：标的 {curIdx + 1} · {targetsMemo[curIdx]?.short || '未命名标的'}
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Button type="primary" onClick={addTarget}>＋ 添加标的</Button>
                  <Button type="primary" onClick={() => copyTarget(curIdx)}>⧉ 复制此标的</Button>
                  <Button className="btn-danger-tint" onClick={() => removeTarget(curIdx)}>✕ 删除当前标的</Button>
                </div>
              </div>
              </div>
              {/* 标的面板：与选项卡同属一张卡片，按当前标的的竞价方式动态渲染 */}
              <div style={{ borderTop: '1px solid #d9d9d9', padding: '20px 24px 24px', background: '#fff', borderRadius: '0 0 8px 8px' }}>
                {t && <TargetPanel t={t} onChange={(patch) => patchTarget(curIdx, patch)} isLease={isLease} onToast={toast} errs={curErrs} errBase={curPrefix} />}
              </div>
            </div>
          </Section>

          <div style={{ height: 56 }} />
        </div>
      </div>
      <StickyActionBar>
        {/* D-21：预览＝新标签页打开「公告预览（只读）」独立页，不触发下一步流转；发布流程第 3 步仍走 preview-publish */}
        <Button size="large" onClick={() => openTab('/admin/notice-preview')}>预览</Button>
        <Button size="large" onClick={() => message.success('已暂存为草稿')}>暂存</Button>
        <Button
          type="primary"
          size="large"
          onClick={() => {
            /* 下一步校验（2026-11-25 用户裁决，老系统 rc-form 口径）：进入校验态→错误红字显示在输入框下方，
               自动切换首个有错标的选项卡并滚动定位到首个错误字段 */
            setChecked(true);
            const v = validateAll();
            if (v.firstKey) {
              if (v.firstBadTarget >= 0 && v.firstBadTarget !== curIdx) selectTarget(v.firstBadTarget);
              setScrollKey(v.firstKey);
              message.error('存在 ' + Object.keys(v.errs).length + ' 处未通过校验，已定位到首个问题项，请按红色提示逐项完善');
              return;
            }
            /* 项目编号非必填（2026-11-24 用户裁决）：留空进入发布流程时自动生成 */
            patchBatch({ flowMode: isLease ? 'lease' : 'dispose', groupNo: batch.get().groupNo || nextGroupNo() });
            batches.idx();
            navigate('/admin/preview-publish');
          }}
        >
          下一步
        </Button>
      </StickyActionBar>

      {/* 租售方选择器 */}
      <OrgPicker
        open={lessorOpen}
        title="选择租售方"
        current={lessorName}
        onClose={() => setLessorOpen(false)}
        onPick={(n) => { setLessorName(n); setLessorOpen(false); patchBatch({ lessor: n }); message.success('已选择租售方：' + n); }}
      />
    </PageWrap>
  );
}

/* 代理机构选择器（委托代理时出现，C-73） */
function Select2({ onPick }: { onPick: (v: string) => void }) {
  const [v, setV] = useState('重庆渝中招标代理有限公司');
  const [open, setOpen] = useState(false);
  return (
    <>
    <Radio.Group
      value={v}
      onChange={(e) => {
        setV(e.target.value);
        onPick(e.target.value);
      }}
    >
      <Radio value="重庆渝中招标代理有限公司">重庆渝中招标代理有限公司</Radio>
      <Radio value="重庆市公共资源交易中心">重庆市公共资源交易中心</Radio>
      <Button size="small" className={btnSecondary} style={{ marginLeft: 8 }} onClick={() => setOpen(true)}>
        选择
      </Button>
    </Radio.Group>
      <OrgPicker
        open={open}
        title="选择代理机构"
        current={v}
        onClose={() => setOpen(false)}
        onPick={(n) => { setOpen(false); onPick(n); message.success('已选择代理机构：' + n); }}
      />
    </>
  );
}
