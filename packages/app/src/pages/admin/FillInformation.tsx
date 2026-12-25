/* =========================================================
   填写标的信息（发布租售公告第 2 步＝公告编辑页；V4 重构自 v3 填写信息页）
   - REQ-V4-02：取消项目名称 / 项目编号字段 → 2026-11-19 D-15：基础信息区恢复批次级「项目名称」
   - 2026-11-19 D-16：取消公告名称设置与竞买须知录入（REQ-V4-03 作废）
   - REQ-V4-04：交易设置（竞价方式 / 时间设置 / 成交规则）与相关附件全部在标的信息中设置
   - 2026-11-19 D-17：保证金缴纳方式、金额与开户行账户整体放入标的信息（REQ-V4-15 作废）
   - 2026-11-19 D-19：竞价方式合并（一次报价可选成交方式：报价最高/评分最高）
   - 2026-11-19 D-20/D-21：复制建议修改标记、底部工具栏「预览」按钮（新标签页）
   - 组织形式选择保留（D-2），?org=self|agent 带入
   ========================================================= */

import React, { useEffect, useMemo, useState } from 'react';
import { Button, Input, message, Modal, Radio, Steps, Switch, Upload } from 'antd';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AREA_REQUIRED, blankTarget, btnSecondary, CATEGORIES, FormItem, Grid, ModeCard, TargetPanel } from './publish-form';
import { PageWrap, Section, StickyActionBar } from '../../ui';
import { OrgPicker } from '../org-picker';
import { openTab } from '../../nav';
import { batch, batches, flowTerms, nextGroupNo, rules, useStoreVersion } from '../../domain';
import type { Batch, Target } from '../../domain';
import { findTargetRow } from './project-rows';
import { COPY_FIELDS, copySections, CopyToTargetModal, fieldCopyable, incompatibleDetail, type ModeInfo } from './copy-to-target';

/** C-105：批量导入标的演示数据（原型不解析真实文件；模拟部分成功、部分失败） */
const DEMO_IMPORT_ROWS: { name: string; category: string; area: string; province: string; city: string; district: string; address: string; desc: string }[] = [
  { name: '南岸区南坪步行街商铺', category: '商铺/写字楼', area: '156.80', province: '重庆市', city: '南岸区', district: '南坪街道', address: '南坪西路 58 号', desc: '临街商铺，人流密集。' },
  { name: '沙坪坝区大学城标准仓库', category: '厂房/仓库', area: '', province: '重庆市', city: '沙坪坝区', district: '虎溪街道', address: '大学城东路 21 号', desc: '' },
  { name: '', category: '厂房/仓库', area: '800.00', province: '重庆市', city: '沙坪坝区', district: '虎溪街道', address: '大学城西路 9 号', desc: '' },
  { name: '九龙坡区杨家坪办公用房', category: '电子/办公设备', area: '', province: '重庆市', city: '九龙坡区', district: '杨家坪街道', address: '杨家坪正街 3 号', desc: '办公用房带简装。' },
];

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
  /** 是否与出租方/处置方一致（2026-11-19 用户裁决：默认「是」，进入页面即落库） */
  const [sameAsLessor, setSameAsLessor] = useState(true);
  /** 出租方/处置方（组织机构选择器；选择后落库，预览页同源展示） */
  const [lessorName, setLessorName] = useState(batch.get().lessor && batch.get().sameAsLessor === false ? batch.get().lessor : '重庆市渝中区国有资产管理中心');
  const [lessorOpen, setLessorOpen] = useState(false);
  /** 受托方 / 出租方/处置方联系人（受控并落库，contact / lessorContact 合成串供公告正文与门户展示） */
  const [execName, setExecName] = useState(batch.get().execContactName || '张明');
  const [execPhone, setExecPhone] = useState(batch.get().execContactPhone || '138 8300 1021');
  const [lessorContactName, setLessorContactName] = useState(batch.get().lessorContactName || '李强');
  const [lessorContactPhone, setLessorContactPhone] = useState(batch.get().lessorContactPhone || '139 8300 2022');
  const [curIdx, setCurIdx] = useState(batch.get().currentIdx || 0);
  const [targets, setTargets] = useState<Target[]>(() => batch.targets().map((t) => ({ ...t })));

  /* 步骤条：按竞价方式 × 成交方式派生（2026-12-25 Q3：评审环节由成交方式派生，评分最高＝有评审） */
  const flowMode: 'lease' | 'dispose' = isLease ? 'lease' : 'dispose';
  const ft = flowTerms(flowMode);
  const formMode = targets[0]?.mode || 'auction';
  const formEvalOn = targets.some((t) => rules.evalLocked(t.mode, t.winRule));
  const flowSteps = rules.flowSteps(formMode, formEvalOn, flowMode);
  const isAgent = searchParams.get('org') === 'agent';
  const copySecs = useMemo(() => copySections(flowMode), [flowMode]);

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
      /* 2026-12-25 Q6：保证金金额复制标的不带入（只带入缴纳方式与账户信息），须重新录入 */
      copy.deposit = 0;
      /* D-20 复制建议修改标记：名称 / 面积 / 地址 / 描述 / 图片 / 附件 / 原承租人名称 / 证件号为复制后须重点核对处，标红提示逐项调整 */
      copy.copyFlags = ['name', 'area', 'address', 'imgs', 'desc', 'attaches', 'priorityTenant', 'priorityTenantCert'];
      const next = [...prev];
      next.splice(i + 1, 0, copy);
      const busCopy = { ...JSON.parse(JSON.stringify(batch.targets()[i])) };
      busCopy.short = copy.short;
      busCopy.name = copy.name;
      busCopy.filled = false;
      busCopy.deposit = 0;
      busCopy.copyFlags = copy.copyFlags;
      batch.targets().splice(i + 1, 0, busCopy);
      return next;
    });
    setCurIdx(i + 1);
    message.success('已复制当前标的：红色「建议修改」标记处须逐项调整（图片不复制须重新上传；附件带入源标的内容，须核对更新；' + ft.deposit + '金额不带入，须重新录入）');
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

  /* ---------- C-105：批量导入标的基本信息（2026-12-24 样式对齐截图：步骤2仅解析、同步才落库） ---------- */
  const [importOpen, setImportOpen] = useState(false);
  const [importFile, setImportFile] = useState('');
  const [importResult, setImportResult] = useState<{
    ok: typeof DEMO_IMPORT_ROWS;
    issues: { line: number; name: string; reason: string }[];
  } | null>(null);
  /* ---------- C-105：从已有标的带入（2026-12-24 字段级勾选） ---------- */
  const [copyToOpen, setCopyToOpen] = useState(false);
  const [copyTargetIdxs, setCopyTargetIdxs] = useState<number[]>([]);
  const [copyFields, setCopyFields] = useState<string[]>([]);

  const downloadTargetTemplate = () => {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const head = ['标的名称', '标的类别', '面积(㎡)', '省', '市', '区', '详细地址', '标的描述'];
    const xls =
      '<?xml version="1.0"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">' +
      '<Worksheet ss:Name="标的基本信息"><Table>' +
      '<Column ss:Width="180"/><Column ss:Width="120"/><Column ss:Width="90"/><Column ss:Width="70"/><Column ss:Width="80"/><Column ss:Width="80"/><Column ss:Width="220"/><Column ss:Width="240"/>' +
      '<Row>' + head.map((h) => '<Cell><Data ss:Type="String">' + esc(h) + '</Data></Cell>').join('') + '</Row>' +
      '<Row>' +
      '<Cell><Data ss:Type="String">（示例）渝中区解放碑临街门面</Data></Cell>' +
      '<Cell><Data ss:Type="String">商铺/写字楼</Data></Cell>' +
      '<Cell><Data ss:Type="Number">120.50</Data></Cell>' +
      '<Cell><Data ss:Type="String">重庆市</Data></Cell>' +
      '<Cell><Data ss:Type="String">渝中区</Data></Cell>' +
      '<Cell><Data ss:Type="String">解放碑街道</Data></Cell>' +
      '<Cell><Data ss:Type="String">民权路 28 号</Data></Cell>' +
      '<Cell><Data ss:Type="String">临街门面，租金面议。</Data></Cell>' +
      '</Row>' +
      '</Table>' +
      '<DataValidation xmlns="urn:schemas-microsoft-com:office:excel"><Range>B2:B1000</Range><Type>List</Type><Value>' + esc(CATEGORIES.join(',')) + '</Value></DataValidation>' +
      '</Worksheet></Workbook>';
    const blob = new Blob([xls], { type: 'application/vnd.ms-excel' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = '标的基本信息导入模板.xls';
    a.click();
    URL.revokeObjectURL(a.href);
  };

  /* 步骤2：仅解析文件内容，不落库；结果区只显示结果描述与问题行 */
  const parseImport = (fileName: string) => {
    if (!fileName) return;
    const ok: typeof DEMO_IMPORT_ROWS = [];
    const issues: { line: number; name: string; reason: string }[] = [];
    DEMO_IMPORT_ROWS.forEach((r, i) => {
      const line = i + 2;
      if (!String(r.name).trim()) {
        issues.push({ line, name: r.name, reason: '标的名称必填' });
        return;
      }
      if (AREA_REQUIRED.includes(r.category) && !String(r.area).trim()) {
        issues.push({ line, name: r.name, reason: '该类别标的面积必填' });
        return;
      }
      ok.push(r);
    });
    setImportResult({ ok, issues });
  };

  /* 同步导入结果：解析通过后点击才真正落库 */
  const doImport = () => {
    if (!importResult) return;
    const { ok, issues } = importResult;
    let added = 0;
    let updated = 0;
    setTargets((prev) => {
      const next = [...prev];
      ok.forEach((r) => {
        const patch = {
          name: r.name,
          short: r.name,
          category: r.category,
          area: r.area,
          province: r.province,
          city: r.city,
          district: r.district,
          address: r.address,
          desc: r.desc,
        };
        const hit = next.findIndex((t) => t.name === r.name);
        if (hit >= 0) {
          next[hit] = { ...next[hit], ...patch };
          updated += 1;
        } else {
          next.push({ ...blankTarget(), ...patch, filled: true });
          added += 1;
        }
      });
      batch.patch({ targets: next });
      return next;
    });
    setImportOpen(false);
    setImportFile('');
    setImportResult(null);
    if (issues.length === 0) {
      message.success('导入成功：新增 ' + added + ' 个标的' + (updated ? '，覆盖已导入 ' + updated + ' 个标的' : ''));
    } else {
      message.warning(
        '导入完成（部分成功）：成功 ' + ok.length + ' 行（新增 ' + added + '、覆盖 ' + updated + '）；失败 ' + issues.length + ' 行',
      );
    }
  };

  const openCopyTo = () => {
    const others = targets.map((_, i) => i).filter((i) => i !== curIdx);
    if (others.length === 0) {
      message.warning('当前批次只有 1 个标的，没有可复制的其他已有标的');
      return;
    }
    setCopyTargetIdxs(others);
    setCopyFields([]);
    setCopyToOpen(true);
  };

  const srcTarget = targets[curIdx];
  const sourceMode: ModeInfo = {
    mode: srcTarget?.mode || 'one-time',
    auctionSubMode: srcTarget?.auctionSubMode,
    winRule: srcTarget?.winRule,
  };
  const modeOf = (t: Target): ModeInfo => ({ mode: t.mode, auctionSubMode: t.auctionSubMode, winRule: t.winRule });
  const copyTargets = copyTargetIdxs.map((i) => ({
    key: String(i),
    label: '标的 ' + (i + 1) + ' · ' + (targets[i].short || targets[i].name || '未命名标的'),
    mode: modeOf(targets[i]),
  }));
  const doCopyTo = () => {
    if (copyTargetIdxs.length === 0) {
      message.warning('请选择目标标的');
      return;
    }
    if (copyFields.length === 0) {
      message.warning('请选择要复制的条目');
      return;
    }
    if (!srcTarget) return;
    const fields = COPY_FIELDS.filter((f) => copyFields.includes(f.key));
    const issues = incompatibleDetail(sourceMode, copyTargets, copyTargets.map((t) => t.key), copyFields, copySecs);
    const writable = copyTargetIdxs.filter((i) => {
      const dstMode = modeOf(targets[i]);
      return fields.some((f) => fieldCopyable(f.scope, sourceMode, dstMode));
    });
    if (!writable.length) {
      message.warning('所选条目因竞价方式或竞价模式不一致均无法复制，请调整选择');
      return;
    }
    const patchFor = (dst: Target) => {
      const dstMode = modeOf(dst);
      const patch: Record<string, unknown> = {};
      fields.filter((f) => fieldCopyable(f.scope, sourceMode, dstMode)).forEach((f) => {
        (f.keys || [f.key]).forEach((k) => {
          patch[k] = (srcTarget as unknown as Record<string, unknown>)[k];
        });
      });
      return patch;
    };
    const skipped = issues.reduce((n, x) => n + x.fields.length, 0);
    Modal.confirm({
      title: '确认从已有标的带入',
      content: '将把所选字段覆盖写入 ' + writable.length + ' 个已有标的' +
        (skipped ? '；另有 ' + issues.length + ' 个标的因竞价方式/模式不一致，' + skipped + ' 处内容将自动跳过' : '') +
        '，原有对应内容将被覆盖，是否继续？',
      okText: '确认覆盖',
      cancelText: '取消',
      onOk: () => {
        setTargets((prev) => {
          const next = prev.map((t, i) => (writable.includes(i) ? { ...t, ...patchFor(t) } as Target : t));
          batch.patch({ targets: next });
          return next;
        });
        setCopyToOpen(false);
        message.success('已将所选条目覆盖写入 ' + writable.length + ' 个已有标的' + (skipped ? '，自动跳过 ' + skipped + ' 处不兼容内容' : ''));
      },
    });
  };

  /** 批次级公共信息变更（REQ-V4-05） */
  const patchBatch = (patch: Partial<Batch>) => batch.patch(patch);

  /* 组织形式落库（REQ-75 委托流转 / 自主组织，2026-11-12）：?org=self|agent 随批次保存，
     开标结果确认页按它派生委托流转门控；受托方名称随组织形式落库（2026-11-25：预览同源展示）；
     代理机构给默认选中值，避免「下一步」校验误报 */
  useEffect(() => {
    patchBatch({
      orgType: isAgent ? 'agent' : 'self',
      sameAsLessor: true,
      execOrg: isAgent ? '重庆渝中租售代理有限公司' : '重庆市渝中区机关事务管理局',
      ...(isAgent && !batch.get().agentOrg ? { agentOrg: '重庆渝中租售代理有限公司' } : {}),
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
    if (!execName.trim()) put('execName', '请输入受托方联系人');
    if (!phoneOk(execPhone)) put('execPhone', '手机号格式不正确（11 位手机号）');
    if (!sameAsLessor) {
      if (!lessorContactName.trim()) put('lessorContactName', '请输入' + ft.lessor + '联系人');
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
        if (!Number(x.stockLimit)) miss('stockLimit', '请输入底价（月租金）');
      } else if (!Number(x.price)) {
        miss('price', x.mode === 'auction' ? '请输入底价' : '请输入底价');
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
        /* 2026-12-21 C-100：启用自动延期时，延期时间须为正整数天数（非正整数拒绝保存） */
        if (x.autoDelay && !/^[1-9]\d*$/.test(String(x.delayTimeValue ?? '').trim())) {
          miss('delayTimeValue', '延期时间须为正整数天数');
        }
        if (x.responseRequired && !x.responseNote?.trim()) miss('responseNote', '请填写响应文件要求');
      }
      if (x.depositRequired !== false && !Number(x.deposit)) miss('deposit', '请输入' + ft.deposit + '金额');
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
  ];
  if (ctAuction) {
    navItems.push({ href: '#sec-signup', label: '报名设置', sub: true });
    /* 竞价时间（2026-11-26 用户裁决：倒计时模式亦含竞价时长 / 延时周期设置，两模式均展示） */
    navItems.push({ href: '#sec-bidtime', label: '竞价时间', sub: true });
  } else {
    navItems.push({ href: '#sec-quotetime', label: '报价时间', sub: true });
    navItems.push({ href: '#sec-rule', label: '成交规则', sub: true });
  }
  navItems.push({ href: '#sec-req', label: ft.party + '要求', sub: true });
  navItems.push({ href: '#sec-deposit', label: ft.deposit, sub: true });
  navItems.push({ href: '#sec-attach', label: '相关附件', sub: true });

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
          {/* 基础信息（D-15：批次级项目名称 + 受托方/出租方/处置方联系人、出租方/处置方、代理机构；D-17：收付款账户与保证金缴纳方式已下沉「标的信息」逐标的设置；REQ-V4-06：发布时复制进本批次每个标的） */}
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
                <FormItem label="受托方" required>
                  <Input readOnly style={{ background: '#fafafa' }} value={isAgent ? '重庆渝中租售代理有限公司' : '重庆市渝中区机关事务管理局'} />
                </FormItem>
                <FormItem label={'是否与' + ft.lessor + '一致'}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Switch checked={sameAsLessor} onChange={(v) => { setSameAsLessor(v); patchBatch({ sameAsLessor: v }); }} />
                    <span>{sameAsLessor ? '是' : '否'}</span>
                  </div>
                </FormItem>
              </Grid>
            </div>
            {/* 2026-11-25：联系人受控落库——contact / lessorContact 合成串随批次保存，公告预览/门户同源动态展示 */}
            <FormItem label="受托方联系人" required error={errs['execName']} fieldId={errs['execName'] ? 'execName' : undefined}>
              <Input
                value={execName}
                onChange={(e) => {
                  setExecName(e.target.value);
                  patchBatch({ execContactName: e.target.value, contact: [e.target.value, execPhone].filter(Boolean).join('　') });
                }}
              />
            </FormItem>
            <FormItem label="受托方联系手机号" required error={errs['execPhone']} fieldId={errs['execPhone'] ? 'execPhone' : undefined}>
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
                <FormItem label={ft.lessor} required>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <Input readOnly style={{ flex: 1, background: '#fafafa' }} value={lessorName} placeholder={'请选择' + ft.lessor + '（组织）'} />
                    <Button className={btnSecondary} onClick={() => setLessorOpen(true)}>选择</Button>
                  </div>
                </FormItem>
                <FormItem label={ft.lessor + '联系人'} required error={errs['lessorContactName']} fieldId={errs['lessorContactName'] ? 'lessorContactName' : undefined}>
                  <Input
                    value={lessorContactName}
                    onChange={(e) => {
                      setLessorContactName(e.target.value);
                      patchBatch({ lessorContactName: e.target.value, lessorContact: [e.target.value, lessorContactPhone].filter(Boolean).join('　') });
                    }}
                  />
                </FormItem>
                <FormItem label={ft.lessor + '联系手机号'} required error={errs['lessorContactPhone']} fieldId={errs['lessorContactPhone'] ? 'lessorContactPhone' : undefined}>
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
                  <Button type="primary" onClick={() => copyTarget(curIdx)}>⧉ 复制当前标的</Button>
                  <Button onClick={() => setImportOpen(true)}>导入</Button>
                  <Button onClick={openCopyTo}>从已有标的带入</Button>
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
        <Button
          size="large"
          onClick={() => {
            /* 2026-12-21 C-100：启用自动延期但延期天数非正整数时拒绝保存 */
            const badDelay = targetsMemo.some(
              (x) => x.mode !== 'auction' && x.autoDelay && !/^[1-9]\d*$/.test(String(x.delayTimeValue ?? '').trim()),
            );
            if (badDelay) {
              message.error('延期时间须为正整数天数（正整数、无上限），请修正后再保存');
              return;
            }
            message.success('已保存草稿');
          }}
        >保存草稿</Button>
        <Button size="large" onClick={() => openTab('/admin/notice-preview')}>预览公告</Button>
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
          发布公告
        </Button>
      </StickyActionBar>

      {/* C-105：导入标的物（2026-12-24 样式对齐截图：步骤2仅解析、同步导入结果才落库） */}
      <Modal
        open={importOpen}
        title="导入标的物 — 本批次"
        width={520}
        onCancel={() => {
          setImportOpen(false);
          setImportFile('');
          setImportResult(null);
        }}
        footer={
          <div style={{ display: 'flex', gap: 8 }}>
            <Button disabled={!importResult || importResult.ok.length === 0} onClick={doImport}>同步导入结果</Button>
            <Button onClick={() => {
              setImportOpen(false);
              setImportFile('');
              setImportResult(null);
            }}>关闭</Button>
          </div>
        }
      >
        <div style={{ display: 'flex', gap: 12, marginBottom: 14 }}>
          <Button onClick={downloadTargetTemplate}>步骤1：下载导入模板</Button>
          <Upload
            accept=".xls,.xlsx"
            maxCount={1}
            showUploadList={false}
            beforeUpload={(file) => {
              setImportFile(file.name);
              parseImport(file.name);
              return false;
            }}
          >
            <Button type="primary">步骤2：导入标的物</Button>
          </Upload>
        </div>
        <div style={{ fontSize: 13, color: 'rgba(0,0,0,.65)', lineHeight: '22px', marginBottom: 8 }}>
          导入的标的将追加到本批次，不影响已有标的
        </div>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', lineHeight: '20px', marginBottom: 14 }}>
          请先核对导入结果，点击「同步导入结果」后才会更新到本批次；关闭弹窗不会同步。
        </div>
        <div style={{ borderTop: '1px solid #f0f0f0', paddingTop: 14, minHeight: 120 }}>
          {!importResult ? (
            <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>导入结果将在此展示</div>
          ) : (
            <div style={{ fontSize: 13, lineHeight: '22px' }}>
              <div style={{ marginBottom: 8 }}>
                解析完成：共 {importResult.ok.length + importResult.issues.length} 行，其中成功 {importResult.ok.length} 行、存在问题 {importResult.issues.length} 行。
              </div>
              {importResult.issues.length > 0 && (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                  <thead>
                    <tr style={{ background: '#fafafa', textAlign: 'left' }}>
                      <th style={{ padding: '6px 8px', border: '1px solid #f0f0f0' }}>行号</th>
                      <th style={{ padding: '6px 8px', border: '1px solid #f0f0f0' }}>标的名称</th>
                      <th style={{ padding: '6px 8px', border: '1px solid #f0f0f0' }}>问题描述</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importResult.issues.map((x) => (
                      <tr key={x.line}>
                        <td style={{ padding: '6px 8px', border: '1px solid #f0f0f0' }}>第 {x.line} 行</td>
                        <td style={{ padding: '6px 8px', border: '1px solid #f0f0f0' }}>{x.name || '—'}</td>
                        <td style={{ padding: '6px 8px', border: '1px solid #f0f0f0', color: '#ff4d4f' }}>{x.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* 2026-12-24：从已有标的带入（字段级勾选 + 竞价方式/模式兼容提示） */}
      <CopyToTargetModal
        open={copyToOpen}
        sourceMode={sourceMode}
        targets={copyTargets}
        sections={copySecs}
        selectedTargets={copyTargets.map((t) => t.key)}
        selectedFields={copyFields}
        onTargetsChange={(keys) => setCopyTargetIdxs(keys.map(Number))}
        onFieldsChange={setCopyFields}
        onCancel={() => setCopyToOpen(false)}
        onOk={doCopyTo}
      />

      {/* 出租方/处置方选择器 */}
      <OrgPicker
        open={lessorOpen}
        title={'选择' + ft.lessor}
        current={lessorName}
        onClose={() => setLessorOpen(false)}
        onPick={(n) => { setLessorName(n); setLessorOpen(false); patchBatch({ lessor: n }); message.success('已选择' + ft.lessor + '：' + n); }}
      />
    </PageWrap>
  );
}

/* 代理机构选择器（委托代理时出现，C-73） */
function Select2({ onPick }: { onPick: (v: string) => void }) {
  const [v, setV] = useState('重庆渝中租售代理有限公司');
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
      <Radio value="重庆渝中租售代理有限公司">重庆渝中租售代理有限公司</Radio>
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
