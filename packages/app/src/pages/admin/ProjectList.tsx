/* =========================================================
   标的列表（V4 REQ-V4-11 / D-3：列表行＝标的；原项目列表）
   - 2026-11-24 D-22：分两个选项卡——「我的租售项目」（分组级行，默认，
     行名＝批次级项目名称、不显示项目编号）+「我的租售标的」（标的行，原列表）
   - D-23 项目级操作：编辑（仅暂存）/ 取消（已发布需求公告～待发布结果，
     弹窗逐标的检查状态后整组置「作废」）/ 重新发布（排除成交标的）/
     发布结果公告（委托门控）/ 打印（弹窗勾选文件类别打包下载）
   - 标的行：标的编号定位（?no=）、项目编号列；同一批次发布的标的相邻成组
   - 待办筛选区 / 筛选表单 / 真实分页（每页 10 条）
   - 平台方＝查看 + 修改公告可见性；供应商＝只读；全局角色切换见右上角
   ========================================================= */

import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Checkbox, DatePicker, Dropdown, Input, Modal, Popconfirm, Radio, Select, Table, Tabs, Tag, Tooltip, message } from 'antd';
import { PageWrap } from '../../ui';
import { openTab } from '../../nav';
import { autoDelayCheck, autoFinalize, batches, canCancelLongTerm, cancelLongTerm, failNotices, getRole, groupStates, openResults, reviewMaterials, resultCardStates, useStoreVersion } from '../../domain';
import moment from 'moment';
import { normalizeRole } from '../../access';
import { PROJECT_ROWS, resultKindLabel, STATUS_COLOR, targetRows, type DemoRow, type TargetRow } from './project-rows';

const OP_TARGETS: Record<string, string> = {
  '补遗（更正、取消）': '/admin/addendum',
  查看: '/admin/project-detail',
  资格预审: '/admin/registration',
  评审: '/admin/review-target',
  确定开标结果: '/admin/open-result',
  /* 定标环节按钮按竞价方式分文案（2026-11-12 用户裁决）：在线公开竞价＝确定竞价结果，
     一次性报价 / 综合评分＝确定开标结果；两文案同跳「确定开标结果」页 */
  确定竞价结果: '/admin/open-result',
  发布结果公告: '/admin/result-notice',
  完善标的信息: '/admin/fill-information',
  快捷重新发起: '/admin/fill-information',
  /* 变更成交结果不走本表：nav() 内特例——新窗口直达「确定开标结果」页（2026-11-12 用户裁决） */
};

/* 打印下拉四项 → 打印页（老系统 PrintButton：评审结果 / 开标结果审核表 / 成交结果；
   执行证明报告＝用户自整合能力，2026-11-12 裁决并入打印下拉） */
const PRINT_ROUTES: Record<string, string> = {
  评审结果: '/admin/print-evaluate',
  开标结果审核表: '/admin/print-open-audit',
  成交结果: '/admin/print-deal-result',
  执行证明报告: '/admin/exec-proof-report',
};

/* 需要标的上下文（?no=标的编号）的页面 */
const PROJECT_SCOPED = new Set([
  '/admin/project-detail',
  '/admin/addendum',
  '/admin/registration',
  '/admin/open-result',
  '/admin/result-notice',
  '/admin/dashboard',
  '/admin/review-target',
  '/admin/preview-publish',
  '/admin/fill-information',
]);

const STATUS_OPTIONS = ['全部状态', '待发布需求公告', '已发布需求公告', '报名待审核', '待竞价', '竞价中', '待评审', '待确认竞价结果', '待确认开标结果', '待发布结果', '已发布结果公告', '竞拍结束', '作废', '暂存', '退回'];

/* 待办 → 分组状态映射（「待审核发布需求公告」即待发布需求公告）；计数按标的行真实统计（2026-11-10 用户裁决，与结算/供应商列表口径一致）
   「待确认竞价结果」为在线公开竞价专用定标环节状态（2026-11-12 用户裁决新增，与「待确认开标结果」并列） */
/* 标的选项卡待办（2026-11-26 用户裁决：退回 / 暂存 / 待审核发布需求公告 / 待发布结果公告
   统一在「我的租售项目」列表处理，标的级不再出现；标的级保留报名审核 / 评审 / 定标环节） */
const TODO_DEFS: { label: string; status: string }[] = [
  { label: '报名待审核', status: '报名待审核' },
  { label: '待评审', status: '待评审' },
  { label: '待确认竞价结果', status: '待确认竞价结果' },
  { label: '待确认开标结果', status: '待确认开标结果' },
];

/* 项目选项卡待办（2026-11-26 用户裁决：退回 / 暂存 / 待审核发布需求公告 / 待发布结果公告
   统一在项目列表处理，计数按项目级分组行统计；「待发布结果公告」为项目级口径待办名，
   映射状态「待发布结果」） */
const PROJECT_TODOS: { label: string; status: string }[] = [
  { label: '退回', status: '退回' },
  { label: '暂存', status: '暂存' },
  { label: '待审核发布需求公告', status: '待发布需求公告' },
  { label: '待发布结果公告', status: '待发布结果' },
];

/* 排序依据：字段文案直接说明按哪个时间排，避免「最新创建 / 最新发布」这类看不清依据的写法 */
type SortKey = 'publish' | 'signupEnd' | 'bidStart' | 'result';
const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'publish', label: '发布时间' },
  { value: 'signupEnd', label: '报名/报价截止时间' },
  { value: 'bidStart', label: '竞价/报价开始时间' },
  { value: 'result', label: '结果发布时间' },
];
const SORT_DIR_OPTIONS = [
  { value: 'desc', label: '最新在前' },
  { value: 'asc', label: '最早在前' },
];

/* 组织机构演示数据：老系统用组织机构选择器（OrgPicker，可输入可搜索），原型用可搜索下拉承接 */
const EXEC_ORGS = [
  '重庆市渝中区公共资源交易中心',
  '重庆市江北区公共资源交易中心',
  '重庆联合产权交易所集团股份有限公司',
];
const LESSOR_ORGS = [
  '重庆市渝中区机关事务管理局',
  '重庆市江北区国有资产监督管理委员会',
  '重庆市南岸区机关事务管理局',
  '重庆市渝北区国有资产监督管理委员会',
];

/** 查询条件单元（标签 + 控件） */
function FItem({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 4 }}>{label}</div>
      {children}
    </div>
  );
}

/* 时间范围过滤（antd 4 RangePicker → moment 区间，含起止当天；行无该时间即不命中） */
type Range = [moment.Moment, moment.Moment] | null;
function inRange(iso: string | undefined, r: [moment.Moment, moment.Moment]): boolean {
  if (!iso) return false;
  const m = moment(iso);
  return m.isSameOrAfter(r[0].startOf('day')) && m.isSameOrBefore(r[1].endOf('day'));
}

/* 角色映射：执行方（采购人）/ 代理机构 → stock；平台方 → platform；供应商 → 只读视角 */
function roleKey(role: string): string {
  if (role === '平台方') return 'platform';
  if (role === '供应商') return 'approval';
  return 'stock';
}

/* 打印下拉项（老系统 PrintButton 按状态下发：评审结果〔启用在线评审〕/ 成交结果 / 开标结果审核表；
   已发布结果公告追加「执行证明报告」——2026-11-12 用户裁决并入打印下拉，不再单列操作项） */
function printItems(r: DemoRow): string[] {
  if (r.status === '待确认开标结果' || r.status === '待确认竞价结果') return r.onlineEvaluate ? ['评审结果'] : [];
  if (r.status === '待发布结果') return [...(r.onlineEvaluate ? ['评审结果'] : []), '成交结果'];
  if (r.status === '已发布结果公告') {
    return [...(r.onlineEvaluate ? ['评审结果'] : []), '成交结果', '开标结果审核表', '执行证明报告'];
  }
  return [];
}

/* 执行方（采购人 / 代理机构）操作集——移植老系统 BizUtils.dealSellCanOperate 状态机
   （2026-11-10 用户裁决 A：完全对齐老系统；按钮顺序沿用老系统渲染顺序）。
   时间窗口类旗标（inviteWindow / signupAuditWindow / quoteCount / onlineEvaluate / abandon）由演示行声明 */
function stockOps(r: DemoRow): string[] {
  /* 2026-11-12 用户裁决：取消「竞买方报价详情」操作——报价详情统一在标的详情页（「查看」）查看 */
  const print = printItems(r).length ? ['打印'] : [];
  switch (r.status) {
    case '暂存':
    case '退回':
      return ['删除', '完善标的信息'];
    case '待发布需求公告':
      /* 发布项目公告上收项目级（2026-11-26 用户裁决）：发布动作统一在「我的租售项目」发起 */
      return ['删除', '查看'];
    case '已发布需求公告': {
      const ops: string[] = [];
      if (r.inviteWindow) ops.push('添加受邀竞买方');
      ops.push('补遗（更正、取消）', '查看');
      if (r.quoteCount != null) ops.push('报价竞买方数');
      if (r.signupAuditWindow) ops.push('资格预审');
      return ops;
    }
    case '报名待审核':
      return ['资格预审', '查看'];
    case '待竞价':
    case '竞价中':
      return ['查看'];
    case '待评审':
      return [...(r.onlineEvaluate ? ['评审'] : []), '查看'];
    /* 定标环节按钮按竞价方式分文案（2026-11-12 用户裁决）：在线公开竞价＝确定竞价结果 */
    case '待确认竞价结果':
    case '待确认开标结果':
      return [...print, '查看', r.bid === '在线公开竞价' ? '确定竞价结果' : '确定开标结果'];
    case '待发布结果':
      return [...print, '发布结果公告', '查看'];
    case '已发布结果公告':
      /* 「执行证明报告」已并入「打印」下拉（2026-11-12 用户裁决），不再单列操作项 */
      return ['变更成交结果', ...(r.abandon === false ? [] : ['快捷重新发起']), ...print, '查看'];
    case '竞拍结束':
    case '作废':
      return ['查看', '快捷重新发起'];
    default:
      return ['查看'];
  }
}

/* ---------- 项目级操作集（2026-11-24 D-23，我的租售项目选项卡） ---------- */

/** 可取消的状态区间（D-23②：已发布需求公告 ～ 待发布结果） */
const CANCELABLE = new Set([
  '已发布需求公告', '报名待审核', '待竞价', '竞价中', '待评审',
  '待确认竞价结果', '待确认开标结果', '待发布结果',
]);

/** 分组级打印文件类别（D-23⑤）：沿用标的状态机打印项，评审环节批次追加「评审报告」（已录入材料时） */
function projectPrintItems(g: DemoRow): string[] {
  const mat = reviewMaterials.get(g.pIdx);
  const base = printItems(g);
  return g.onlineEvaluate && mat.report ? ['评审报告', ...base] : base;
}

/** 项目级操作集（2026-11-24 用户裁决：仅编辑（暂存）/ 取消 / 重新发布（排除成交标的）/
    发布结果公告 / 打印打包 / 详情查看——补遗、资格预审、评审、确定开标结果等一律在标的级完成；
    canPublish＝组内所有标的完成开标/竞价结果确认或已发布结果，控制「发布结果公告」显隐；
    2026-12-21 C-106：确认完成 / 取消长期挂网后即可在项目列表发起项目级结果公告（可跳过标的结果公告） */
function projectOps(g: DemoRow, canPublish: boolean): string[] {
  const print = projectPrintItems(g).length ? ['打印'] : [];
  switch (g.status) {
    case '暂存':
      return ['编辑', '查看'];
    case '待发布需求公告':
      /* 发布项目公告上收项目级（2026-11-26 用户裁决）：审核通过后由项目列表发起发布 */
      return ['发布项目公告', '查看'];
    case '退回':
      return ['查看'];
    case '待确认竞价结果':
    case '待确认开标结果':
      return [...print, ...(canPublish ? ['发布结果公告'] : []), '取消', '查看'];
    case '待发布结果':
      /* 「发布结果公告」按确认门控显隐（2026-11-24 用户裁决）：所有标的完成确认后才出现 */
      return [...print, ...(canPublish ? ['发布结果公告'] : []), '取消', '查看'];
    case '已发布结果公告':
      return ['重新发布', ...print, '查看'];
    case '竞拍结束':
    case '作废':
      return ['重新发布', '查看'];
    default:
      /* 2026-12-21 C-106：全部标的完成确认或已发布结果后，项目行出现「发布结果公告」（含取消长期挂网后完成确认） */
      return [
        ...(canPublish ? ['发布结果公告'] : []),
        ...(CANCELABLE.has(g.status) ? ['取消'] : []),
        '查看',
      ];
  }
}

export function ProjectListPage() {
  const storeVer = useStoreVersion();
  const role = roleKey(normalizeRole(getRole()));

  /* 自动定标（2026-11-24 用户裁决）：页面加载时对已到定标环节的批次执行一次（幂等）——
     仅「待确认竞价/开标结果、待发布结果」阶段（作废组排除）；非长期挂网且参与人数不足的
     标的自动完成定标，全组自动定标时自动发布流标公告 */
  const finalizeOnce = React.useRef(false);
  React.useEffect(() => {
    if (finalizeOnce.current) return;
    finalizeOnce.current = true;
    const FINALIZE_OK = new Set(['待确认竞价结果', '待确认开标结果', '待发布结果']);
    PROJECT_ROWS.forEach((g) => {
      const ov = groupStates.get(g.pIdx);
      if (ov?.statusCls === 'cancel') return;
      /* 2026-12-21 C-100：一次性报价启用自动延期且到报价截止人数不足的标的，自动发布 [延期] 公告并顺延报价截止（幂等） */
      autoDelayCheck(g.pIdx);
      if (FINALIZE_OK.has(g.status) || (ov && FINALIZE_OK.has(ov.status))) autoFinalize(g.pIdx);
    });
  }, []);

  /* 排序：真正参与表格数据排序（此前排序下拉只是展示，选了列表不会变） */
  const [sortBy, setSortBy] = useState<SortKey>('publish');
  const [sortDir, setSortDir] = useState<'desc' | 'asc'>('desc');
  /* 删除（老系统 deleteItem）：真实从列表移除演示行 */
  const [deleted, setDeleted] = useState<Record<string, true>>({});
  /* 项目状态筛选（与待办胶囊同一状态源：点待办写入，手动改下拉等效；再次点同一待办＝取消） */
  const [statusSel, setStatusSel] = useState('全部状态');
  /* 关键字筛选：输入实时记录，点「查询」才生效（applied 模式，与结算/供应商列表口径一致）；点待办写入状态时清空关键字 */
  const [kw, setKw] = useState('');
  const [kwApplied, setKwApplied] = useState('');
  /* 其余查询条件（2026-11-12 用户裁决：下拉 / 时间范围选择即刷新列表，不等「查询」按钮） */
  const [flowSel, setFlowSel] = useState('全部');
  const [bidSel, setBidSel] = useState('全部');
  const [areaSel, setAreaSel] = useState('全部区域');
  const [execSel, setExecSel] = useState<string | undefined>(undefined);
  const [lessorSel, setLessorSel] = useState<string | undefined>(undefined);
  /* 发布时间范围＝需求公告发布时间；结束时间范围＝报名/报价截止时间（sort.signupEnd，2026-11-12 用户裁决） */
  const [pubRange, setPubRange] = useState<Range>(null);
  const [endRange, setEndRange] = useState<Range>(null);

  /* 全量标的行（V4：一行一个标的，REQ-V4-11）；分组行仅作排序与分组级操作的承载 */
  const allTargetRows = useMemo(() => targetRows(), [storeVer]);
  /* 批次公共信息（租售方 lessor / 租售执行方 execOrg，供下拉过滤按真实字段命中） */
  const bus = useMemo(() => batches.list(), [storeVer]);

  const targetRowsSorted = useMemo(() => {
    const dir = sortDir === 'desc' ? -1 : 1;
    const k = kwApplied.trim().toLowerCase();
    const visible = allTargetRows
      .filter((t) => !deleted[t.no])
      .filter((t) => statusSel === '全部状态' || t.g.status === statusSel)
      .filter((t) => !k || [t.no, t.name, t.groupNo, t.g.name, t.g.noticeName].some((s) => s.toLowerCase().includes(k)))
      .filter((t) => flowSel === '全部' || t.g.flow === flowSel)
      .filter((t) => bidSel === '全部' || t.g.bid === bidSel)
      .filter((t) => areaSel === '全部区域' || t.g.area === areaSel)
      .filter((t) => !execSel || (bus[t.g.pIdx]?.execOrg || '') === execSel)
      .filter((t) => !lessorSel || (bus[t.g.pIdx]?.lessor || '') === lessorSel)
      .filter((t) => !pubRange || inRange(t.g.sort.publish, pubRange))
      .filter((t) => !endRange || inRange(t.g.sort.signupEnd, endRange));
    /* 以分组为排序单位（同一批次发布的标的相邻成组，组不被时间字段打散；
       无该时间的分组恒排在末尾），组内标的保持固定顺序 */
    const gs = Array.from(new Set(visible.map((t) => t.g))).sort((a, b) => {
      const av = a.sort[sortBy];
      const bv = b.sort[sortBy];
      if (!av && !bv) return 0;
      if (!av) return 1;
      if (!bv) return -1;
      if (av === bv) return 0;
      return av < bv ? -dir : dir;
    });
    return gs.flatMap((g) => visible.filter((t) => t.g === g));
  }, [allTargetRows, bus, sortBy, sortDir, deleted, statusSel, kwApplied, flowSel, bidSel, areaSel, execSel, lessorSel, pubRange, endRange]);

  /* 真实分页（每页 10 条）：筛选/排序变化回第 1 页，删除后越界页收敛到末页 */
  const PAGE_SIZE = 10;
  const [page, setPage] = useState(1);
  useEffect(() => {
    setPage(1);
  }, [statusSel, kwApplied, flowSel, bidSel, areaSel, execSel, lessorSel, pubRange, endRange, sortBy, sortDir]);
  const pageCount = Math.max(1, Math.ceil(targetRowsSorted.length / PAGE_SIZE));
  const curPage = Math.min(page, pageCount);

  /* 查询 / 重置（老系统 queryBtn / resetBtn）：关键字点查询生效；其余条件选择即刷新；重置清空全部条件 + 排序 */
  const resetFilters = () => {
    setKw('');
    setKwApplied('');
    setStatusSel('全部状态');
    setFlowSel('全部');
    setBidSel('全部');
    setAreaSel('全部区域');
    setExecSel(undefined);
    setLessorSel(undefined);
    setPubRange(null);
    setEndRange(null);
    setSortBy('publish');
    setSortDir('desc');
  };

  /* 待办计数：按未删除的标的行真实统计 */
  const todoCount = useMemo(() => {
    const cnt: Record<string, number> = {};
    for (const t of allTargetRows) {
      if (deleted[t.no]) continue;
      cnt[t.g.status] = (cnt[t.g.status] || 0) + 1;
    }
    return cnt;
  }, [allTargetRows, deleted]);

  /* 公告可见性：平台方在列表内直接改状态，不跳转任何页面 */
  const [visibility, setVisibility] = useState<Record<string, 'visible' | 'hidden'>>({});
  const [visRow, setVisRow] = useState<TargetRow | null>(null);
  const [visChoice, setVisChoice] = useState<'visible' | 'hidden'>('visible');
  const openVisibility = (r: TargetRow) => {
    setVisRow(r);
    setVisChoice(visibility[r.no] || 'visible');
  };
  const saveVisibility = () => {
    if (!visRow) return;
    setVisibility({ ...visibility, [visRow.no]: visChoice });
    message.success('公告可见性已更新为「' + (visChoice === 'visible' ? '公告可见' : '公告隐藏') + '」');
    setVisRow(null);
  };

  /* 删除（老系统 deleteItem + Popconfirm）：真实移除标的行 */
  const removeRow = (no: string) => {
    setDeleted((d) => ({ ...d, [no]: true }));
    message.success('删除标的成功');
  };

  /* 添加受邀竞买方（老系统 ADD_INVITE 页无对应 v3 移植，按「真弹框」口径用弹窗承接，可真实增删） */
  const [inviteRow, setInviteRow] = useState<TargetRow | null>(null);
  const [invitees, setInvitees] = useState<Record<string, string[]>>({});
  const [inviteName, setInviteName] = useState('');
  const openInvite = (r: TargetRow) => {
    setInviteRow(r);
    setInviteName('');
  };
  const addInvitee = () => {
    const name = inviteName.trim();
    if (!name || !inviteRow) return;
    const cur = invitees[inviteRow.no] || [];
    if (cur.includes(name)) {
      message.warning('该竞买方已在受邀名单中');
      return;
    }
    setInvitees({ ...invitees, [inviteRow.no]: [...cur, name] });
    setInviteName('');
  };
  const removeInvitee = (name: string) => {
    if (!inviteRow) return;
    setInvitees({ ...invitees, [inviteRow.no]: (invitees[inviteRow.no] || []).filter((n) => n !== name) });
  };

  /* ---------- 我的租售项目选项卡（2026-11-24 D-22 / D-23） ---------- */
  const [tab, setTab] = useState<'project' | 'target'>('project');
  const [pKw, setPKw] = useState('');
  const [pKwApplied, setPKwApplied] = useState('');
  const [pStatus, setPStatus] = useState('全部状态');
  const [pRange, setPRange] = useState<Range>(null);

  /* 分组基础行：PROJECT_ROWS 叠加取消覆盖状态（D-23② 取消后整组置「作废」并持久化）；
     自动发布流标公告（2026-11-24 用户裁决）：全组参与人数不足自动定标后，
     公告栏切换为流标公告、状态置「已发布结果公告」（真实落库，人工取消覆盖优先）。
     未过滤——项目级待办计数与列表行同源 */
  const projectBaseRows = useMemo(() => {
    return PROJECT_ROWS.map((g) => {
      const ov = groupStates.get(g.pIdx);
      let row: DemoRow = ov ? { ...g, status: ov.status, statusCls: ov.statusCls } : g;
      if (ov?.cancelReason) {
        /* 取消公告（2026-11-24 对齐标的级取消口径）：取消后项目行公告切换为项目级取消公告 */
        row = {
          ...row,
          noticeTag: '取消公告',
          noticeName: '[取消] ' + String(bus[g.pIdx]?.projectName || g.name || '') + '取消公告',
        };
      } else if (failNotices.has(g.pIdx)) {
        row = {
          ...row,
          status: '已发布结果公告',
          statusCls: 'success',
          noticeTag: '流标公告',
          noticeName: '[流标] ' + String(bus[g.pIdx]?.projectName || g.name || '') + '流标公告',
        };
      }
      return row;
    });
  }, [bus, storeVer]);

  /* 项目级待办计数（按分组基础行统计） */
  const projectTodoCount = useMemo(() => {
    const cnt: Record<string, number> = {};
    for (const g of projectBaseRows) cnt[g.status] = (cnt[g.status] || 0) + 1;
    return cnt;
  }, [projectBaseRows]);

  const projectRows = useMemo(() => {
    const k = pKwApplied.trim().toLowerCase();
    return projectBaseRows
      .filter((g) => pStatus === '全部状态' || g.status === pStatus)
      .filter((g) => {
        if (!k) return true;
        const pn = String(bus[g.pIdx]?.projectName || g.name || '').toLowerCase();
        return pn.includes(k) || (g.noticeName || '').toLowerCase().includes(k);
      })
      .filter((g) => !pRange || inRange(g.sort.publish, pRange));
  }, [projectBaseRows, pKwApplied, pStatus, pRange, bus]);

  const resetProjectFilters = () => {
    setPKw('');
    setPKwApplied('');
    setPStatus('全部状态');
    setPRange(null);
  };

  /* 项目下标的行（编辑跳转 / 取消·重新发布弹窗逐标的检查 / 首标的定位用） */
  const groupTargets = useMemo(() => {
    const m: Record<number, TargetRow[]> = {};
    for (const t of allTargetRows) {
      if (!m[t.g.pIdx]) m[t.g.pIdx] = [];
      m[t.g.pIdx].push(t);
    }
    return m;
  }, [allTargetRows]);

  /** 项目名称展示值（D-15 批次级项目名称优先） */
  const projName = (g: DemoRow) => String(bus[g.pIdx]?.projectName || g.name || '');

  /* 项目级「发布结果公告」门控（2026-11-24 用户裁决）：组内所有标的都完成开标确认或竞价结果确认
     （结果卡非「结果待确认」——人工确认或系统自动废标均算已有结果）后方可发布；
     委托批次另须已提交委托方确认（REQ-75 发布属委托方终局决策）。
     未全部确认时操作列不显示「发布结果公告」，不再引导跳转开标结果确认页 */
  const groupCanPublish = (g: DemoRow) =>
    (groupTargets[g.pIdx] || []).every((t) => {
      const c = resultCardStates(g.pIdx).find((x) => x.v.idx === t.tIdx);
      if (!c || c.st.kind === 'unset') return false;
      const r = openResults.get(g.pIdx, t.tIdx);
      return bus[g.pIdx]?.orgType === 'self' || !!r?.submittedToClient;
    });

  /* 取消项目（D-23②；2026-11-24 用户裁决对齐标的级取消口径）：弹窗逐标的检查状态 +
     录入取消原因（必填），确认后整组置「作废」，发布项目级取消公告与各标的取消公告（可重新发布） */
  const [cancelRow, setCancelRow] = useState<DemoRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const openCancel = (g: DemoRow) => {
    setCancelRow(g);
    setCancelReason('');
  };
  const confirmCancel = () => {
    if (!cancelRow) return;
    if (!cancelReason.trim()) {
      message.warning('请填写取消原因（必填）');
      return;
    }
    groupStates.save(cancelRow.pIdx, { status: '作废', statusCls: 'cancel', cancelReason: cancelReason.trim() });
    message.success('项目已取消：项目级取消公告与各标的取消公告已生成，预支付费用退还中，可随时重新发布');
    setCancelRow(null);
  };

  /* 重新发布（D-23③）：部分标的已成交时排除成交标的，剩余标的进入发布流程 */
  const [repubRow, setRepubRow] = useState<DemoRow | null>(null);
  const confirmRepublish = () => {
    if (!repubRow) return;
    const cards = resultCardStates(repubRow.pIdx);
    const ts = groupTargets[repubRow.pIdx] || [];
    const rest = ts.filter((t) => cards.find((c) => c.v.idx === t.tIdx)?.st.kind !== 'win');
    if (!rest.length) {
      message.warning('项目下全部标的均已成交，无可重新发布的标的');
      return;
    }
    setRepubRow(null);
    message.success(
      '已重新发起：排除 ' + (ts.length - rest.length) + ' 个成交标的，剩余 ' + rest.length + ' 个标的进入发布流程',
    );
    openTab('/admin/fill-information?no=' + rest[0].no);
  };

  /* 打印（D-23⑤）：弹窗勾选该项目可下载文件类别，一并打包下载（原型模拟打包；后端实现期为生成 PDF） */
  const [pPrintRow, setPPrintRow] = useState<DemoRow | null>(null);
  const [pPrintSel, setPPrintSel] = useState<string[]>([]);
  const openProjectPrint = (g: DemoRow) => {
    setPPrintRow(g);
    setPPrintSel([]);
  };
  const doProjectPrint = () => {
    if (!pPrintRow) return;
    if (!pPrintSel.length) {
      message.warning('请选择需要下载的文件类别');
      return;
    }
    const closeLoading = message.loading('正在打包 ' + pPrintSel.length + ' 类文件…', 0);
    setTimeout(() => {
      closeLoading();
      message.success('已下载「' + projName(pPrintRow) + '-文件包.zip」（' + pPrintSel.join('、') + '）');
      setPPrintRow(null);
    }, 900);
  };

  /* 项目级操作跳转（2026-11-24 用户裁决：仅已确认操作集，其余操作在标的级页面完成）：
     一律定位到该组首个标的 */
  const navProject = (label: string, g: DemoRow) => {
    const first = (groupTargets[g.pIdx] || [])[0];
    const q = first ? '?no=' + first.no : '';
    switch (label) {
      case '编辑':
        openTab('/admin/fill-information' + q);
        return;
      case '取消':
        openCancel(g);
        return;
      case '重新发布':
        setRepubRow(g);
        return;
      case '打印':
        openProjectPrint(g);
        return;
      case '查看':
        /* 项目视角详情页（2026-11-24 用户裁决 D-23⑥）：不再复用标的详情页 */
        openTab('/admin/project-view' + q);
        return;
      case '发布项目公告':
        /* 发布项目公告上收项目级（2026-11-26 用户裁决）：进入公告预览发布页（定位首标的） */
        openTab('/admin/preview-publish' + q);
        return;
      case '发布结果公告':
        /* 确认门控已在操作列显隐层保证（2026-11-24 用户裁决）：直接进入项目级结果公告发布页；
           2026-12-21 C-106：显式 scope=project，不受标的级暂存草稿影响 */
        openTab('/admin/result-notice' + q + '&scope=project');
        return;
      default:
        return;
    }
  };

  return (
    <PageWrap title={role === 'platform' ? '租售标的查询' : '我的租售标的'}>
      <Tabs
        activeKey={tab}
        onChange={(k) => setTab(k as 'project' | 'target')}
        items={[
          {
            key: 'project',
            label: '我的租售项目',
            children: (
              <div>
                {/* 项目级待办（2026-11-26 用户裁决：仅退回 / 暂存 / 待发布结果公告三项，仅执行方视角展示；
                    点击写入项目状态筛选并过滤列表，再次点击取消；与标的级待办胶囊同交互口径） */}
                {role === 'stock' && (
                  <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
                    {PROJECT_TODOS.map((t) => {
                      const active = pStatus === t.status;
                      return (
                        <span
                          key={t.label}
                          onClick={() => {
                            setPKw('');
                            setPKwApplied('');
                            setPStatus(active ? '全部状态' : t.status);
                          }}
                          style={{
                            padding: '6px 16px', border: '1px solid ' + (active ? '#1677ff' : '#91caff'),
                            borderRadius: 4, cursor: 'pointer', fontSize: 13,
                            background: active ? '#1677ff' : '#e6f4ff', color: active ? '#fff' : '#1677ff',
                          }}
                        >
                          {t.label}（{projectTodoCount[t.status] || 0}）
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* 项目筛选表单（D-22：项目名称 / 发布时间 / 状态；关键字点查询生效，其余选择即刷新） */}
                <div
                  style={{
                    display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 12,
                    background: '#fff', padding: 16, borderRadius: 8, marginBottom: 16, border: '1px solid #f0f0f0',
                  }}
                >
                  <FItem label="项目名称">
                    <Input
                      placeholder="请输入项目名称 / 公告名称"
                      value={pKw}
                      onChange={(e) => setPKw(e.target.value)}
                      onPressEnter={() => setPKwApplied(pKw)}
                      allowClear
                    />
                  </FItem>
                  <FItem label="项目状态">
                    <Select
                      style={{ width: '100%' }}
                      value={pStatus}
                      onChange={(v) => setPStatus(v)}
                      options={STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
                    />
                  </FItem>
                  <FItem label="发布时间范围">
                    <DatePicker.RangePicker
                      style={{ width: '100%' }}
                      value={pRange}
                      onChange={(d) => setPRange((d as Range) || null)}
                    />
                  </FItem>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
                    <Button type="primary" onClick={() => setPKwApplied(pKw)}>查询</Button>
                    <Button onClick={resetProjectFilters}>重置</Button>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', margin: '8px 0 12px' }}>
                  <span style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
                    共找到 <b style={{ color: '#1677ff' }}>{projectRows.length}</b> 个项目
                  </span>
                </div>

                {/* 项目列表（分组级行；行名＝批次级项目名称，不显示项目编号，D-22） */}
                <Table
                  rowKey={(g) => String(g.pIdx)}
                  size="middle"
                  pagination={{
                    pageSize: 10,
                    showTotal: (t) => `共 ${t} 条 / 每页 10 条`,
                    showSizeChanger: false,
                  }}
                  dataSource={projectRows}
                  columns={[
                    {
                      title: '项目信息',
                      render: (_, g) => (
                        <div>
                          <div style={{ fontWeight: 500 }}>{projName(g)}</div>
                          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>
                            {g.flow}　|　{g.bid}　|　{g.area}　|　标的 {(groupTargets[g.pIdx] || []).length} 个
                            {bus[g.pIdx]?.orgType !== 'self' && (
                              <Tag color="blue" style={{ marginLeft: 4 }}>委托</Tag>
                            )}
                          </div>
                          {g.noticeName && (
                            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 2 }}>
                              {g.noticeTag ? g.noticeTag + '：' : ''}
                              <a onClick={() => openTab('/portal/notice-detail?p=' + g.pIdx + '&i=0')}>{g.noticeName}</a>
                            </div>
                          )}
                        </div>
                      ),
                    },
                    {
                      title: '时间信息',
                      width: 270,
                      render: (_, g) => (
                        <div style={{ fontSize: 12, lineHeight: '18px', color: 'rgba(0,0,0,.45)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                          {[{ k: '发布', v: g.publish }, ...g.times].map((t) => (
                            <span key={t.k}>
                              <span style={{ display: 'inline-block', width: 56 }}>{t.k}</span>
                              <span style={{ color: t.color || undefined, fontWeight: t.strong ? 500 : 400 }}>{t.v}</span>
                            </span>
                          ))}
                        </div>
                      ),
                    },
                    {
                      title: '状态',
                      width: 150,
                      render: (_, g) => <Tag color={STATUS_COLOR[g.statusCls]}>{g.status}</Tag>,
                    },
                    {
                      title: '操作',
                      width: 220,
                      render: (_, g) => {
                        /* 平台方 / 供应商＝项目级仅查看；执行方＝D-23 项目级操作集 */
                        const labels =
                          role === 'platform' || role === 'approval'
                            ? ['查看']
                            : projectOps(g, groupCanPublish(g));
                        return (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                            {labels.map((label, i) => (
                              <a
                                key={i}
                                style={{ color: label === '取消' ? '#ff4d4f' : '#1677ff' }}
                                onClick={() => navProject(label, g)}
                              >
                                {label}
                              </a>
                            ))}
                          </div>
                        );
                      },
                    },
                  ]}
                />
              </div>
            ),
          },
          {
            key: 'target',
            label: '我的租售标的',
            children: (
              <>
      {/* 1 待办筛选区：老系统仅「租售执行方 / 代理机构」展示，平台方与供应商视角不设待办；点击写入项目状态筛选并过滤列表，再次点击取消 */}
      {role === 'stock' && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
          {TODO_DEFS.map((t) => {
            const active = statusSel === t.status;
            return (
              <span
                key={t.label}
                onClick={() => {
                  setKw('');
                  setKwApplied('');
                  setStatusSel(active ? '全部状态' : t.status);
                }}
                style={{
                  padding: '6px 16px', border: '1px solid ' + (active ? '#1677ff' : '#91caff'),
                  borderRadius: 4, cursor: 'pointer', fontSize: 13,
                  background: active ? '#1677ff' : '#e6f4ff', color: active ? '#fff' : '#1677ff',
                }}
              >
                {t.label}（{todoCount[t.status] || 0}）
              </span>
            );
          })}
        </div>
      )}

      {/* 2 筛选表单：条件口径对齐老系统 project-manage（编号/名称、区域、状态、竞价模式、流转方式、租售执行方、租售方、需求公告发布时间、报名/报价截止时间）；
          下拉与时间范围选择即刷新列表（2026-11-12 用户裁决），关键字仍走「查询」按钮 */}
      <div
        style={{
          display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0,1fr))', gap: 12,
          background: '#fff', padding: 16, borderRadius: 8, marginBottom: 16, border: '1px solid #f0f0f0',
        }}
      >
        <FItem label="关键字">
          <Input
            placeholder="标的编号 / 标的名称 / 项目编号 / 公告名称"
            value={kw}
            onChange={(e) => setKw(e.target.value)}
            onPressEnter={() => setKwApplied(kw)}
            allowClear
          />
        </FItem>
        <FItem label="标的状态">
          <Select
            style={{ width: '100%' }}
            value={statusSel}
            onChange={(v) => setStatusSel(v)}
            options={STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
          />
        </FItem>
        <FItem label="流转方式">
          <Select
            style={{ width: '100%' }}
            value={flowSel}
            onChange={(v) => setFlowSel(v)}
            options={['全部', '资产租赁', '资产处置'].map((s) => ({ value: s, label: s }))}
          />
        </FItem>
        <FItem label="竞价模式">
          <Select
            style={{ width: '100%' }}
            value={bidSel}
            onChange={(v) => setBidSel(v)}
            options={['全部', '一次性报价', '在线公开竞价'].map((s) => ({ value: s, label: s }))}
          />
        </FItem>
        {role !== 'approval' && (
          <FItem label="标的区域（选择末级区域）">
            <Select
              style={{ width: '100%' }}
              value={areaSel}
              onChange={(v) => setAreaSel(v)}
              options={['全部区域', '渝中区', '江北区', '南岸区', '沙坪坝区', '九龙坡区', '大渡口区', '渝北区', '北碚区'].map((s) => ({ value: s, label: s }))}
            />
          </FItem>
        )}
        <FItem label="租售执行方">
          <Select
            style={{ width: '100%' }}
            showSearch
            allowClear
            placeholder="请输入或选择"
            optionFilterProp="label"
            value={execSel}
            onChange={(v) => setExecSel(v)}
            options={EXEC_ORGS.map((s) => ({ value: s, label: s }))}
          />
        </FItem>
        <FItem label="租售方">
          <Select
            style={{ width: '100%' }}
            showSearch
            allowClear
            placeholder="请输入或选择"
            optionFilterProp="label"
            value={lessorSel}
            onChange={(v) => setLessorSel(v)}
            options={LESSOR_ORGS.map((s) => ({ value: s, label: s }))}
          />
        </FItem>
        <FItem label="发布时间范围">
          <DatePicker.RangePicker
            style={{ width: '100%' }}
            value={pubRange}
            onChange={(d) => setPubRange((d as Range) || null)}
          />
        </FItem>
        <FItem label="报名/报价截止时间">
          <DatePicker.RangePicker
            style={{ width: '100%' }}
            value={endRange}
            onChange={(d) => setEndRange((d as Range) || null)}
          />
        </FItem>
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
          <Button type="primary" onClick={() => setKwApplied(kw)}>查询</Button>
          <Button onClick={resetFilters}>重置</Button>
        </div>
      </div>

      {/* 2.1 结果计数 + 2.2 排序（排序依据 + 时间方向，选择后列表实时重排） */}
      <div style={{ display: 'flex', alignItems: 'center', margin: '8px 0 12px', gap: 12 }}>
        <span style={{ fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
          共找到 <b style={{ color: '#1677ff' }}>{targetRowsSorted.length}</b> 个标的
        </span>
        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'rgba(0,0,0,.45)' }}>
          <span>排序依据</span>
          <Select
            style={{ width: 190 }}
            value={sortBy}
            onChange={(v) => setSortBy(v)}
            options={SORT_OPTIONS}
          />
          <Radio.Group
            value={sortDir}
            onChange={(e) => setSortDir(e.target.value)}
            size="small"
            style={{ marginLeft: 4 }}
          >
            {SORT_DIR_OPTIONS.map((o) => (
              <Radio.Button key={o.value} value={o.value}>
                {o.label}
              </Radio.Button>
            ))}
          </Radio.Group>
        </div>
      </div>

      {/* 3 表格 */}
      <Table
        rowKey={(t) => t.no + '-' + t.tIdx}
        size="middle"
        pagination={{
          current: curPage,
          pageSize: PAGE_SIZE,
          total: targetRowsSorted.length,
          onChange: setPage,
          showTotal: (t) => `共 ${t} 条 / 每页 ${PAGE_SIZE} 条`,
        }}
        dataSource={targetRowsSorted}
        columns={[
          {
            title: '标的信息',
            render: (_, t) => {
              /* 标的级取消 / 流标公告（2026-11-24）：所属项目取消或全组自动流标公告发布后，
                 该组每个标的的公告栏切换为对应标的级公告（与项目行项目级公告并存） */
              const cancelled = groupStates.get(t.g.pIdx)?.cancelReason;
              const failPub = !cancelled && failNotices.has(t.g.pIdx);
              const noticeTag = cancelled ? '取消公告' : failPub ? '流标公告' : t.g.noticeTag;
              const noticeName = cancelled
                ? '[取消] ' + t.name + '标的取消公告'
                : failPub
                  ? '[流标] ' + t.name + '标的流标公告'
                  : t.g.noticeName;
              return (
                <div>
                  <div>
                    <a onClick={() => openTab('/admin/project-detail?no=' + t.no)} style={{ fontWeight: 500 }}>
                      {t.name}
                    </a>
                    <Tag style={{ marginLeft: 8 }}>批次内 {t.tIdx + 1}/{t.tCount}</Tag>
                    {/* 委托标记（2026-11-12 用户裁决）：委托代理批次（orgType≠self）标注「委托」；
                        自主组织（orgType='self'）不加标记 */}
                    {bus[t.g.pIdx]?.orgType !== 'self' && (
                      <Tag color="blue" style={{ marginLeft: 4 }}>委托</Tag>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 4 }}>
                    标的编号 {t.no}　|　项目编号 {t.groupNo || '—'}　|　{t.g.flow}　|　{t.g.bid}　|　{t.g.area}
                  </div>
                  <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 2 }}>
                    {noticeTag && (
                      <>
                        {noticeTag}：
                        <a onClick={() => openTab('/portal/notice-detail?p=' + t.g.pIdx + '&i=' + t.tIdx)}>{noticeName}</a>
                        {visibility[t.no] === 'hidden' && (
                          <Tag style={{ marginLeft: 6 }}>公告已隐藏</Tag>
                        )}
                        　|　
                      </>
                    )}
                    {t.extra}
                  </div>
                </div>
              );
            },
          },
          {
            title: '时间信息',
            width: 270,
            render: (_, tr) => (
              <div style={{ fontSize: 12, lineHeight: '18px', color: 'rgba(0,0,0,.45)', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {[{ k: '发布', v: tr.g.publish }, ...tr.g.times].map((t) => (
                  <span key={t.k}>
                    <span style={{ display: 'inline-block', width: 56 }}>{t.k}</span>
                    <span style={{ color: t.color || undefined, fontWeight: t.strong ? 500 : 400 }}>{t.v}</span>
                  </span>
                ))}
              </div>
            ),
          },
          {
            title: '状态',
            width: 150,
            render: (_, tr) => <Tag color={STATUS_COLOR[tr.g.statusCls]}>{tr.g.status}</Tag>,
          },
          {
            title: '操作',
            width: 220,
            render: (_, t) => {
              const r = t.g;
              /* 平台方＝查看 + 修改公告可见性；供应商＝只读；执行方（采购人）/ 代理机构＝老系统状态机 */
              const baseLabels = role === 'platform' ? ['查看', '修改公告可见性'] : role === 'approval' ? ['查看'] : stockOps(r);
              /* 2026-12-21 C-101：仅满足「一次性报价启用自动延期且无人报价」或「倒计时竞价报名进行中且无人报名」的标的显示取消长期挂网入口 */
              const labels =
                role === 'platform' || role === 'approval'
                  ? baseLabels
                  : canCancelLongTerm(t.g.pIdx, t.tIdx).ok
                    ? [...baseLabels, '取消长期挂网']
                    : baseLabels;
              const nav = (label: string) => {
                /* 2026-12-21 C-101：取消长期挂网——终止自动延期 / 报名倒计时，结果按废标（报价类）/ 流标（竞价类）出具，
                   并进入该标的结果公告发布页（目标粒度） */
                if (label === '取消长期挂网') {
                  const res = cancelLongTerm(t.g.pIdx, t.tIdx);
                  if (!res) {
                    message.warning('当前标的不满足取消长期挂网条件');
                    return;
                  }
                  message.success(
                    res.status === '流标'
                      ? '已取消长期挂网：报名倒计时已终止，按流标处理，正在进入结果公告发布页'
                      : '已取消长期挂网：自动延期已终止，按废标处理，正在进入结果公告发布页',
                  );
                  /* 列表操作沿用既有口径：新标签页进入该标的结果公告发布页（目标粒度） */
                  openTab('/admin/result-notice?no=' + t.no + '&scope=target');
                  return;
                }
                /* 变更成交结果（2026-11-12 用户裁决）：新窗口打开，直达「确定开标结果」页并进入变更模式
                   （?change=1；页面内不再设变更按钮，变更提交后以「发布结果变更公告」公示，对齐老系统
                   成交结果列表发起变更 → 重新确认开标结果 → 发布成交结果变更公告 的链路）；
                   已废标不可变更（页内门控）；评审结果不随变更修改（评审页对已落库结果锁定） */
                if (label === '变更成交结果') {
                  openTab('/admin/open-result?no=' + t.no + '&t=' + t.tIdx + '&change=1');
                  return;
                }
                const url = OP_TARGETS[label];
                if (!url) return;
                /* 委托流转门控（REQ-75，2026-11-12 用户裁决）：委托项目开标结果未提交委托方确认时，
                   执行方不能直接发布结果公告——引导回「确定开标结果」页提交；
                   自主组织（orgType='self'）无委托环节，直接发布 */
                if (
                  url === '/admin/result-notice' &&
                  batches.list()[t.g.pIdx]?.orgType !== 'self' &&
                  !openResults.get(t.g.pIdx, t.tIdx)?.submittedToClient
                ) {
                  message.warning('委托项目开标结果需提交委托方确认后，方可发布结果公告');
                  openTab('/admin/open-result?no=' + t.no + '&t=' + t.tIdx);
                  return;
                }
                /* 发布结果公告（2026-11-12 用户裁决）：仅列表入口改为新标签页打开，
                   列表保留可继续浏览；开标结果确认页内的「结束确认，发布结果公告」仍当前页跳转 */
                if (url === '/admin/result-notice') {
                  /* 2026-12-21 C-106：标的级入口定位当前标的（目标粒度），项目级入口走项目列表 */
                  openTab(url + '?no=' + t.no + '&t=' + t.tIdx + '&scope=target');
                  return;
                }
                /* 标的内页面一律带上被点击行的标的编号，保证进入后看到同一标的；
                   评审 / 确定开标结果为单标的页（工作台已取消），再补 t=<标的下标>；
                   操作列跳转类操作一律新页面打开（2026-11-12 用户裁决） */
                const q = PROJECT_SCOPED.has(url) ? '?no=' + t.no : '';
                const tArg = url === '/admin/review-target' || url === '/admin/open-result' ? '&t=' + t.tIdx : '';
                openTab(url + q + tArg);
              };
              return (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {labels.map((label, i) => {
                    /* 公告可见性：仅状态修改，弹窗内切换，不跳转页面 */
                    if (label === '修改公告可见性') {
                      return (
                        <a key={i} style={{ color: '#1677ff' }} onClick={() => openVisibility(t)}>
                          {label}
                        </a>
                      );
                    }
                    /* 删除：二次确认后真实移除演示行 */
                    if (label === '删除') {
                      return (
                        <Popconfirm
                          key={i}
                          title="确认删除该标的吗？"
                          okButtonProps={{ danger: true }}
                          onConfirm={() => removeRow(t.no)}
                        >
                          <a style={{ color: '#ff4d4f' }}>删除</a>
                        </Popconfirm>
                      );
                    }
                    /* 报价竞买方数：悬浮提示展示报价家数（老系统 QuoteCountTooltip 口径的演示简化） */
                    if (label === '报价竞买方数') {
                      return (
                        <Tooltip key={i} title={'已报价竞买方 ' + (r.quoteCount ?? 0) + ' 家'}>
                          <a style={{ color: '#1677ff' }}>报价竞买方数</a>
                        </Tooltip>
                      );
                    }
                    /* 添加受邀竞买方：弹窗内维护受邀名单（真实增删） */
                    if (label === '添加受邀竞买方') {
                      return (
                        <a key={i} style={{ color: '#1677ff' }} onClick={() => openInvite(t)}>
                          {label}
                        </a>
                      );
                    }
                    /* 打印：下拉单据（评审结果 / 开标结果审核表 / 成交结果 / 执行证明报告），新窗口打开打印页 */
                    if (label === '打印') {
                      return (
                        <Dropdown
                          key={i}
                          menu={{
                            items: printItems(r).map((t) => ({ key: t, label: t })),
                            onClick: ({ key }) => window.open('#' + PRINT_ROUTES[key] + '?no=' + r.no, '_blank', 'noopener'),
                          }}
                        >
                          <a style={{ color: '#1677ff' }}>打印</a>
                        </Dropdown>
                      );
                    }
                    return (
                      <a
                        key={i}
                        style={{ color: /废标|取消/.test(label) ? '#ff4d4f' : '#1677ff' }}
                        onClick={() => nav(label)}
                      >
                        {label}
                      </a>
                    );
                  })}
                </div>
              );
            },
          },
        ]}
      />

              </>
            ),
          },
        ]}
      />

      {/* 取消项目弹窗（D-23②）：逐标的检查状态后整组置「作废」 */}
      <Modal
        title="取消项目"
        open={!!cancelRow}
        onCancel={() => setCancelRow(null)}
        onOk={confirmCancel}
        okText="确认取消"
        okButtonProps={{ danger: true }}
        cancelText="返回"
        width={720}
        destroyOnClose
      >
        <div style={{ fontSize: 13, marginBottom: 12 }}>
          <b>{cancelRow ? projName(cancelRow) : ''}</b>
          <span style={{ color: 'rgba(0,0,0,.45)', marginLeft: 8 }}>
            共 {(cancelRow ? groupTargets[cancelRow.pIdx] : []).length || 0} 个标的
          </span>
        </div>
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="取消前逐标的检查状态：确认后项目整体置为「作废」、各标的同步终止流转，发布项目级取消公告与各标的取消公告，退还预支付费用并写入流转记录；可随时重新发布。"
        />
        <Table
          size="small"
          pagination={false}
          rowKey="no"
          dataSource={cancelRow ? groupTargets[cancelRow.pIdx] || [] : []}
          columns={[
            { title: '标的编号', dataIndex: 'no', width: 170 },
            { title: '标的名称', dataIndex: 'name' },
            {
              title: '结果状态',
              width: 220,
              render: (_, t: TargetRow) => {
                const c = resultCardStates(t.g.pIdx).find((x) => x.v.idx === t.tIdx);
                const label = c ? resultKindLabel(c.st) : '—';
                return (
                  <Tag color={label === '成交' ? 'success' : /废标|流标/.test(label) ? 'error' : 'default'}>
                    {label}
                  </Tag>
                );
              },
            },
          ]}
        />
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 13, marginBottom: 8 }}>
            <span style={{ color: '#ff4d4f', marginRight: 2 }}>*</span>
            取消原因
          </div>
          <Input.TextArea
            rows={3}
            value={cancelReason}
            placeholder="请填写取消原因（必填，将写入取消公告）"
            onChange={(e) => setCancelReason(e.target.value)}
          />
        </div>
      </Modal>

      {/* 重新发布弹窗（D-23③）：成交标的排除，未成交标的进入发布流程 */}
      <Modal
        title="重新发布"
        open={!!repubRow}
        onCancel={() => setRepubRow(null)}
        onOk={confirmRepublish}
        okText="确认重新发布"
        cancelText="返回"
        width={720}
        destroyOnClose
      >
        <div style={{ fontSize: 13, marginBottom: 12 }}>
          <b>{repubRow ? projName(repubRow) : ''}</b>
          <span style={{ color: 'rgba(0,0,0,.45)', marginLeft: 8 }}>
            共 {(repubRow ? groupTargets[repubRow.pIdx] : []).length || 0} 个标的
          </span>
        </div>
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          message="部分标的已成交时，成交标的将被排除（不纳入重新发布），仅未成交标的进入发布流程。"
        />
        <Table
          size="small"
          pagination={false}
          rowKey="no"
          dataSource={repubRow ? groupTargets[repubRow.pIdx] || [] : []}
          columns={[
            { title: '标的编号', dataIndex: 'no', width: 170 },
            { title: '标的名称', dataIndex: 'name' },
            {
              title: '结果状态',
              width: 220,
              render: (_, t: TargetRow) => {
                const c = resultCardStates(t.g.pIdx).find((x) => x.v.idx === t.tIdx);
                const label = c ? resultKindLabel(c.st) : '—';
                return (
                  <Tag color={label === '成交' ? 'success' : /废标|流标/.test(label) ? 'error' : 'default'}>
                    {label}
                  </Tag>
                );
              },
            },
            {
              title: '是否纳入',
              width: 130,
              render: (_, t: TargetRow) => {
                const dealt =
                  resultCardStates(t.g.pIdx).find((x) => x.v.idx === t.tIdx)?.st.kind === 'win';
                return dealt ? (
                  <Tag color="error">已成交，排除</Tag>
                ) : (
                  <Tag color="success">纳入</Tag>
                );
              },
            },
          ]}
        />
      </Modal>

      {/* 打印弹窗（D-23⑤）：勾选该项目可下载文件类别，一并打包下载 */}
      <Modal
        title="打印（打包下载）"
        open={!!pPrintRow}
        onCancel={() => setPPrintRow(null)}
        onOk={doProjectPrint}
        okText="打包下载"
        cancelText="取消"
        destroyOnClose
      >
        <div style={{ fontSize: 13, marginBottom: 12 }}>
          <b>{pPrintRow ? projName(pPrintRow) : ''}</b>
        </div>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 8 }}>
          项目相关的可下载文件类别如下，勾选需要下载的文件后一并打包下载（原型模拟打包；后端实现期为生成 PDF 文件）。
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {pPrintRow &&
            projectPrintItems(pPrintRow).map((c) => (
              /* 外层 div：阻断 antd 相邻 checkbox 默认 8px 左缩进，保证左侧对齐 */
              <div key={c}>
                <Checkbox
                  checked={pPrintSel.includes(c)}
                  onChange={(e) => {
                    if (e.target.checked) setPPrintSel([...pPrintSel, c]);
                    else setPPrintSel(pPrintSel.filter((x) => x !== c));
                  }}
                >
                  {c}
                </Checkbox>
              </div>
            ))}
          {pPrintRow && projectPrintItems(pPrintRow).length === 0 && (
            <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', padding: '8px 0' }}>
              当前项目状态下无可下载的文件。
            </div>
          )}
        </div>
      </Modal>

      {/* 修改公告可见性弹窗（仅状态修改，不跳转） */}
      <Modal
        title="修改公告可见性"
        open={!!visRow}
        onCancel={() => setVisRow(null)}
        onOk={saveVisibility}
        okText="保存"
        cancelText="取消"
        destroyOnClose
      >
        <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 16 }}>
          {visRow?.name}（标的编号 {visRow?.no}）
        </div>
        <div style={{ fontSize: 13, marginBottom: 8 }}>
          {visRow?.g.noticeTag ? visRow.g.noticeTag : '公告'}：{visRow?.g.noticeName || '—'}
        </div>
        <Radio.Group value={visChoice} onChange={(e) => setVisChoice(e.target.value)}>
          <Radio value="visible">公告可见</Radio>
          <Radio value="hidden">公告隐藏</Radio>
        </Radio.Group>
        <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', marginTop: 12 }}>
          仅调整门户端公告的展示状态，不生成公告、不改变标的流转状态。
        </div>
      </Modal>

      {/* 添加受邀竞买方弹窗（老系统为独立页面 ADD_INVITE，v3 未移植；按「真弹框」口径承接，名单真实增删） */}
      <Modal
        title="添加受邀竞买方"
        open={!!inviteRow}
        onCancel={() => setInviteRow(null)}
        footer={null}
        destroyOnClose
      >
        <div style={{ fontSize: 13, color: 'rgba(0,0,0,.45)', marginBottom: 16 }}>
          {inviteRow?.name}（标的编号 {inviteRow?.no}）
        </div>
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <Input
            style={{ flex: 1 }}
            placeholder="请输入竞买方名称"
            value={inviteName}
            onChange={(e) => setInviteName(e.target.value)}
            onPressEnter={addInvitee}
          />
          <Button type="primary" onClick={addInvitee}>
            添加
          </Button>
        </div>
        {(invitees[inviteRow?.no || ''] || []).length === 0 ? (
          <div style={{ fontSize: 12, color: 'rgba(0,0,0,.45)', padding: '16px 0', textAlign: 'center' }}>
            暂无受邀竞买方，请在上方输入名称后添加
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(invitees[inviteRow?.no || ''] || []).map((name) => (
              <div
                key={name}
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '6px 12px', background: '#fafafa', borderRadius: 4 }}
              >
                <span style={{ fontSize: 13 }}>{name}</span>
                <a style={{ color: '#ff4d4f' }} onClick={() => removeInvitee(name)}>
                  移除
                </a>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </PageWrap>
  );
}
