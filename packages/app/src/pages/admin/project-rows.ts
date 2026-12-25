/* =========================================================
   列表演示行（v2 admin/project-list.html 的示例行，分组级）
   V4（REQ-V4-11 / D-3）：列表行＝标的——PROJECT_ROWS 仅作分组级演示数据
   （分组排序、分组级时间窗 / 状态 / 公告），展示层一律经 targetRows() 展开为标的行：
   每行带标的编号 no（?no= 体系定位键）与项目编号 groupNo。
   publish / sort 用于列表右上角的排序（publish 同时作为「发布」行展示）。
   时间口径（2026-11-11 用户裁决）：全部随当前日期重算，行状态与时间窗恒自洽，
   隔天访问不出现过期窗口（与演示总线每日重置同口径）。
   ========================================================= */

import { batches, openResults } from '../../domain';

/** 相对当前时刻的偏移（天, 时, 分） */
function relD(days: number, hh: number, mm = 0): Date {
  return new Date(Date.now() + days * 86400000 + hh * 3600000 + mm * 60000);
}
function p2(n: number): string {
  return n < 10 ? '0' + n : '' + n;
}
/** 列表展示值：MM-DD HH:mm */
function md(d: Date): string {
  return p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes());
}
/** 排序值：YYYY-MM-DDTHH:mm（字典序即时间序） */
function iso(d: Date): string {
  return d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate()) + 'T' + p2(d.getHours()) + ':' + p2(d.getMinutes());
}
/** 时间窗展示值：a ~ b */
function rng(a: Date, b: Date): string {
  return md(a) + ' ~ ' + md(b);
}

export interface DemoRow {
  no: string;
  name: string;
  flow: string;
  bid: string;
  area: string;
  noticeTag: string;
  noticeName: string;
  extra?: string;
  times: { k: string; v: string; strong?: boolean; color?: string }[];
  status: string;
  statusCls: 'process' | 'wait' | 'success' | 'cancel';
  /** 操作列不再随行存储：受托方操作集由 ProjectList 按「老系统 dealSellCanOperate 状态机」派生 */
  /** 启用在线评审（老系统 onlineEvaluate：控制「评审」按钮与打印·评审结果） */
  onlineEvaluate?: boolean;
  /** 已发布结果公告的「快捷重新发起」旗标（老系统 abandon） */
  abandon?: boolean;
  /** 报名审核窗口内（报名截止后～审核截止前，老系统 signUpAudit 的时间条件） */
  signupAuditWindow?: boolean;
  /** 受邀竞租方/竞买方添加窗口内（一次性：报价结束前；在线竞价：报名截止前） */
  inviteWindow?: boolean;
  /** 报价竞租方/竞买方数（老系统 quoteCount：仅一次报价且已发布需求公告） */
  quoteCount?: number;
  /** 需求公告发布时间（列表展示值，MM-DD HH:mm） */
  publish: string;
  /** 排序依据（ISO 时间串，字典序即时间序；缺省＝该行没有这个时间） */
  sort: {
    publish: string;
    signupEnd?: string;
    bidStart?: string;
    result?: string;
  };
/** 绑定的数据总线批次下标（V4：Project→Batch；pIdx 即 gIdx） */
  pIdx: number;
  /** 该行声明的标的数量（取自 v2 页面的「标的 N 个」）；缺省则取总线全部标的 */
  targetCount?: number;
}

const PROJECT_ROWS_RAW: DemoRow[] = [
  {
    no: 'XJZC-2026-0031', name: '渝中区国有闲置资产专场（第一批）',
    flow: '资产租赁', bid: '在线竞价', area: '渝中区',
    noticeTag: '租售公告', noticeName: '渝中区解放碑临街门面 3 年租赁权租售公告', extra: '标的 6 个', pIdx: 0, targetCount: 6,
    publish: md(relD(-5, 9)),
    sort: { publish: iso(relD(-5, 9)), signupEnd: iso(relD(7, 17)), bidStart: iso(relD(10, 9)) },
    times: [
      { k: '报名', v: rng(relD(-2, 9), relD(7, 17)), strong: true },
      { k: '竞价', v: rng(relD(10, 9), relD(10, 10)), strong: true },
      { k: '结果发布', v: '—' },
    ],
    status: '已发布需求公告', statusCls: 'process',
  },
  {
    no: 'XJZC-2026-0040', name: '渝中区国有闲置资产处置专场（第二批）',
    flow: '资产处置', bid: '在线竞价', area: '渝中区',
    noticeTag: '租售公告', noticeName: '渝中区国有闲置资产处置专场（第二批）租售公告', extra: '标的 10 个', pIdx: 1, targetCount: 10,
    publish: md(relD(-4, 10)),
    sort: { publish: iso(relD(-4, 10)), signupEnd: iso(relD(8, 17)), bidStart: iso(relD(10, 9)) },
    times: [
      { k: '报名', v: rng(relD(1, 9), relD(8, 17)), strong: true },
      { k: '竞价', v: rng(relD(10, 9), relD(10, 11)), strong: true },
      { k: '结果发布', v: '—' },
    ],
    status: '待竞价', statusCls: 'process',
    inviteWindow: true,
  },
  {
    no: 'XJZC-2026-0034', name: '江北区观音桥商圈商铺租赁（第二批）',
    flow: '资产租赁', bid: '在线竞价', area: '江北区',
    noticeTag: '租售公告', noticeName: '观音桥商圈商铺租赁租售公告', extra: '标的 1 个　|　报名 6 家', pIdx: 2, targetCount: 1,
    publish: md(relD(-15, 10)),
    sort: { publish: iso(relD(-15, 10)), signupEnd: iso(relD(-3, 17)), bidStart: iso(relD(5, 9)) },
    times: [
      { k: '报名', v: rng(relD(-10, 9), relD(-3, 17)), strong: true },
      { k: '审核', v: rng(relD(-2, 9), relD(1, 17)), strong: true },
      { k: '竞价', v: rng(relD(5, 9), relD(5, 10)) },
    ],
    status: '报名待审核', statusCls: 'wait',
    signupAuditWindow: true,
  },
  {
    no: 'XJZC-2026-0028', name: '南岸区闲置办公用房处置专场',
    flow: '资产处置', bid: '一次报价', area: '南岸区',
    noticeTag: '租售公告', noticeName: '闲置办公用房处置租售公告', extra: '标的 3 个　|　报价 5 家', pIdx: 3, targetCount: 3,
    publish: md(relD(-30, 9, 30)),
    sort: { publish: iso(relD(-30, 9, 30)), signupEnd: iso(relD(-3, 10)), bidStart: iso(relD(-20, 9)) },
    times: [
      { k: '报价', v: rng(relD(-20, 9), relD(-3, 10)), strong: true },
      { k: '结果发布', v: '—' },
    ],
    status: '待确认开标结果', statusCls: 'wait',
  },
  {
    /* 2026-11-12 用户裁决新增：在线竞价「待确认竞价结果」演示分组（批次 FZ-2026-013，
       竞价已结束、结果未确认）——列表状态与「待确认竞价结果」待办计数由此行统计 */
    no: 'XJZC-2026-0070', name: '渝北区空港物流园仓储租赁专场',
    flow: '资产租赁', bid: '在线竞价', area: '渝北区',
    noticeTag: '租售公告', noticeName: '空港物流园仓储租赁租售公告', extra: '标的 3 个', pIdx: 14, targetCount: 3,
    publish: md(relD(-22, 9)),
    sort: { publish: iso(relD(-22, 9)), signupEnd: iso(relD(-14, 17)), bidStart: iso(relD(-13, 9)) },
    times: [
      { k: '报名', v: rng(relD(-21, 9), relD(-14, 17)), strong: true },
      { k: '竞价', v: rng(relD(-13, 9), relD(-12, 17)), strong: true },
      { k: '结果发布', v: '待确认', color: '#fa8c16' },
    ],
    status: '待确认竞价结果', statusCls: 'wait',
  },
  {
    no: 'XJZC-2026-0036', name: '渝北区国有商业用房租赁专场',
    flow: '资产租赁', bid: '在线竞价', area: '渝北区',
    noticeTag: '变更公告', noticeName: '[延期] 渝北区国有商业用房租赁延期公告', extra: '标的 4 个', pIdx: 4, targetCount: 4,
    publish: md(relD(-18, 9)),
    sort: { publish: iso(relD(-18, 9)), signupEnd: iso(relD(-8, 17)), bidStart: iso(relD(-1, 9)) },
    times: [
      { k: '报名', v: rng(relD(-15, 9), relD(-8, 17)) },
      { k: '竞价', v: rng(relD(-1, 9), relD(2, 10)), strong: true, color: '#1890ff' },
      { k: '结果发布', v: '—' },
    ],
    status: '竞价中', statusCls: 'process',
  },
  {
    no: 'XJZC-2026-0025', name: '大渡口区闲置厂房租赁权专场',
    flow: '资产租赁', bid: '一次报价（评分最高成交）', area: '大渡口区',
    noticeTag: '租售公告', noticeName: '闲置厂房租赁权租售公告', extra: '标的 2 个　|　1 个标的自动废标', pIdx: 5, targetCount: 2,
    publish: md(relD(-35, 14)),
    sort: { publish: iso(relD(-35, 14)), signupEnd: iso(relD(-15, 10)), bidStart: iso(relD(-25, 9)) },
    times: [
      { k: '报价', v: rng(relD(-25, 9), relD(-15, 10)) },
      { k: '结果发布', v: '待发布', strong: true },
    ],
    status: '待发布结果', statusCls: 'wait',
    onlineEvaluate: true,
  },
  {
    /* 2026-11-12 用户裁决新增：非委托〔自主组织〕演示分组（orgType='self'，批次 FZ-2026-012），
       待发布结果阶段——开标结果确认页无委托流转，结果确认后可直接发布结果公告 */
    no: 'XJZC-2026-0068', name: '巴南区闲置设备资产处置专场',
    flow: '资产处置', bid: '一次报价', area: '巴南区',
    noticeTag: '租售公告', noticeName: '巴南区闲置设备资产处置租售公告', extra: '标的 2 个　|　1 个标的自动废标', pIdx: 13, targetCount: 2,
    publish: md(relD(-28, 10)),
    sort: { publish: iso(relD(-28, 10)), bidStart: iso(relD(-22, 9)) },
    times: [
      { k: '报价', v: rng(relD(-22, 9), relD(-12, 17)) },
      { k: '结果发布', v: '待发布', strong: true },
    ],
    status: '待发布结果', statusCls: 'wait',
  },
  {
    no: 'XJZC-2026-0019', name: '沙坪坝区临街商铺 5 年租赁权',
    flow: '资产租赁', bid: '在线竞价', area: '沙坪坝区',
    noticeTag: '结果公告', noticeName: '沙坪坝区临街商铺租赁结果公告', extra: '标的 5 个', pIdx: 6, targetCount: 5,
    publish: md(relD(-45, 9)),
    sort: { publish: iso(relD(-45, 9)), signupEnd: iso(relD(-30, 17)), bidStart: iso(relD(-28, 9)), result: iso(relD(-25, 15, 20)) },
    times: [
      { k: '报名', v: rng(relD(-40, 9), relD(-30, 17)) },
      { k: '竞价', v: rng(relD(-28, 9), relD(-28, 10)) },
      { k: '结果发布', v: md(relD(-25, 15, 20)), strong: true },
    ],
    status: '已发布结果公告', statusCls: 'success',
    abandon: true,
  },
  {
    no: 'XJZC-2026-0014', name: '九龙坡区闲置仓库租赁专场',
    flow: '资产租赁', bid: '在线竞价', area: '九龙坡区',
    noticeTag: '', noticeName: '', extra: '参与人数不足最小家数，全部标的流拍　|　标的 2 个', pIdx: 7, targetCount: 2,
    publish: md(relD(-60, 9)),
    sort: { publish: iso(relD(-60, 9)), signupEnd: iso(relD(-45, 17)), bidStart: iso(relD(-43, 9)), result: iso(relD(-40, 10, 5)) },
    times: [
      { k: '报名', v: rng(relD(-55, 9), relD(-45, 17)) },
      { k: '竞价', v: rng(relD(-43, 9), relD(-43, 10)) },
      { k: '结果发布', v: md(relD(-40, 10, 5)) },
    ],
    status: '竞拍结束', statusCls: 'cancel',
  },
  {
    no: 'XJZC-2026-0011', name: '北碚区老旧门面租赁专场',
    flow: '资产租赁', bid: '在线竞价', area: '北碚区',
    noticeTag: '取消公告', noticeName: '[取消] 北碚区老旧门面租赁取消公告', pIdx: 8,
    publish: md(relD(-75, 9)),
    sort: { publish: iso(relD(-75, 9)), signupEnd: iso(relD(-60, 17)), bidStart: iso(relD(-70, 9)), result: iso(relD(-58, 11, 32)) },
    times: [
      { k: '报名', v: rng(relD(-70, 9), relD(-60, 17)) },
      { k: '作废时间', v: md(relD(-58, 11, 32)), strong: true },
    ],
    status: '作废', statusCls: 'cancel',
  },
  {
    no: 'XJZC-2026-0058', name: '江北区智能仓储中心租赁（草稿）',
    flow: '资产租赁', bid: '一次报价（评分最高成交）', area: '江北区',
    noticeTag: '', noticeName: '', extra: '标的 2 个　|　暂存草稿', pIdx: 9, targetCount: 2,
    publish: '—',
    sort: { publish: '' },
    times: [],
    status: '暂存', statusCls: 'process',
  },
  {
    no: 'XJZC-2026-0059', name: '九龙坡区地面停车场 3 年租赁权',
    flow: '资产租赁', bid: '一次报价', area: '九龙坡区',
    noticeTag: '', noticeName: '', extra: '标的 1 个　|　待发布公告', pIdx: 10, targetCount: 1,
    publish: '—',
    sort: { publish: '' },
    times: [],
    status: '待发布需求公告', statusCls: 'wait',
  },
  {
    no: 'XJZC-2026-0060', name: '南岸区社区配套用房租赁专场',
    flow: '资产租赁', bid: '一次报价', area: '南岸区',
    noticeTag: '租售公告', noticeName: '南岸区社区配套用房租赁租售公告', extra: '标的 2 个　|　报价 12 家', pIdx: 11, targetCount: 2,
    publish: md(relD(-6, 9)),
    sort: { publish: iso(relD(-6, 9)), signupEnd: iso(relD(9, 17)), bidStart: iso(relD(-4, 9)) },
    times: [
      { k: '报价', v: rng(relD(-4, 9), relD(9, 17)), strong: true },
      { k: '结果发布', v: '—' },
    ],
    status: '已发布需求公告', statusCls: 'process',
    inviteWindow: true, quoteCount: 12,
  },
  {
    no: 'XJZC-2026-0061', name: '大渡口区文体场馆 5 年租赁权',
    flow: '资产租赁', bid: '一次报价（评分最高成交）', area: '大渡口区',
    noticeTag: '租售公告', noticeName: '大渡口区文体场馆租赁权租售公告', extra: '标的 3 个　|　报名 8 家', pIdx: 12, targetCount: 3,
    publish: md(relD(-18, 9)),
    sort: { publish: iso(relD(-18, 9)), signupEnd: iso(relD(-5, 17)), bidStart: iso(relD(-12, 9)) },
    times: [
      { k: '报价', v: rng(relD(-12, 9), relD(-5, 17)), strong: true },
      { k: '结果发布', v: '—' },
    ],
    status: '待评审', statusCls: 'wait',
    onlineEvaluate: true,
  },
  {
    /* 2026-11-12 用户裁决新增：非委托〔自主组织〕「待确认竞价结果」演示分组（批次 FZ-2026-014，
       在线竞价 · 竞价已结束、结果未确认）——开标结果确认页无委托流转环节，
       结果确认后可直接发布结果公告 */
    no: 'XJZC-2026-0073', name: '江北区港城工业园标准厂房租赁专场',
    flow: '资产租赁', bid: '在线竞价', area: '江北区',
    noticeTag: '租售公告', noticeName: '江北区港城工业园标准厂房租赁专场租售公告', extra: '标的 2 个', pIdx: 15, targetCount: 2,
    publish: md(relD(-22, 9)),
    sort: { publish: iso(relD(-22, 9)), signupEnd: iso(relD(-14, 17)), bidStart: iso(relD(-13, 9)) },
    times: [
      { k: '报名', v: rng(relD(-21, 9), relD(-14, 17)) },
      { k: '竞价', v: rng(relD(-13, 9), relD(-12, 17)), strong: true },
      { k: '结果发布', v: '待确认', color: '#fa8c16' },
    ],
    status: '待确认竞价结果', statusCls: 'wait',
  },
  {
    /* 2026-11-12 用户裁决新增：非委托〔自主组织〕「待确认开标结果」演示分组（批次 FZ-2026-015，
       一次报价 · 报价已截止、结果未确认）——开标结果确认页无委托流转环节，
       结果确认后可直接发布结果公告 */
    no: 'XJZC-2026-0075', name: '沙坪坝区闲置仓储设备处置专场',
    flow: '资产处置', bid: '一次报价', area: '沙坪坝区',
    noticeTag: '租售公告', noticeName: '沙坪坝区闲置仓储设备处置专场租售公告', extra: '标的 2 个', pIdx: 16, targetCount: 2,
    publish: md(relD(-18, 10)),
    sort: { publish: iso(relD(-18, 10)), signupEnd: iso(relD(-5, 17)), bidStart: iso(relD(-12, 9)) },
    times: [
      { k: '报价', v: rng(relD(-12, 9), relD(-5, 17)), strong: true },
      { k: '结果发布', v: '待确认', color: '#fa8c16' },
    ],
    status: '待确认开标结果', statusCls: 'wait',
  },
  {
    /* 2026-11-23 新增：「待评审 · 不需要评分」演示分组（批次 FZ-2026-016，标的 0077/0078）——
       一次报价启用评审但不评分，报价已截止、评审未开始（评审结论全部待录入）；
       承载评审页「一键通过（不评分）」「批量下载竞租方/竞买方评审结果」的功能演示 */
    no: 'XJZC-2026-0077', name: '两江新区水土产业园资产租赁专场',
    flow: '资产租赁', bid: '一次报价', area: '渝北区',
    noticeTag: '租售公告', noticeName: '两江新区水土产业园资产租赁专场租售公告', extra: '标的 2 个', pIdx: 17, targetCount: 2,
    publish: md(relD(-16, 9)),
    sort: { publish: iso(relD(-16, 9)), signupEnd: iso(relD(-5, 17)), bidStart: iso(relD(-12, 9)) },
    times: [
      { k: '报价', v: rng(relD(-12, 9), relD(-5, 17)), strong: true },
      { k: '结果发布', v: '—' },
    ],
    status: '待评审', statusCls: 'wait',
    onlineEvaluate: true,
  },
  {
    /* 2026-11-26 新增：非委托〔自主组织〕「待发布结果」演示分组（批次 FZ-2026-017，标的 0079/0080）——
       一次报价、报价数≥最少家数（不被自动定标流标）、开标结果已落库确认，
       承载项目选项卡「待发布结果公告」待办计数与项目级「发布结果公告」操作演示 */
    no: 'XJZC-2026-0079', name: '北碚区闲置办公设备资产处置专场',
    flow: '资产处置', bid: '一次报价', area: '北碚区',
    noticeTag: '租售公告', noticeName: '北碚区闲置办公设备资产处置租售公告', extra: '标的 2 个', pIdx: 18, targetCount: 2,
    publish: md(relD(-24, 10)),
    sort: { publish: iso(relD(-24, 10)), signupEnd: iso(relD(-5, 17)), bidStart: iso(relD(-12, 9)) },
    times: [
      { k: '报价', v: rng(relD(-12, 9), relD(-5, 17)) },
      { k: '结果发布', v: '待发布', strong: true },
    ],
    status: '待发布结果', statusCls: 'wait',
  },
  {
    /* 2026-11-26 新增：已结束·一次报价演示分组（批次 FZ-2026-018，标的 0081/0082）——
       结果公告已发布、结果已确认成交，承载门户「全部标的」已结束筛选的一次报价标的
       与标的详情「结果信息」选项卡演示；
       2026-12-25 用户裁决：补齐已结束废标 / 流标演示——0082 流标、新增 0088 废标（标的 0081/0082/0088 共 3 个） */
    no: 'XJZC-2026-0081', name: '渝中区两路口闲置商铺处置专场',
    flow: '资产处置', bid: '一次报价', area: '渝中区',
    noticeTag: '结果公告', noticeName: '渝中区两路口闲置商铺处置结果公告', extra: '标的 3 个', pIdx: 19, targetCount: 3,
    publish: md(relD(-20, 9)),
    sort: { publish: iso(relD(-20, 9)), signupEnd: iso(relD(-12, 17)), bidStart: iso(relD(-18, 9)), result: iso(relD(-2, 11, 0)) },
    times: [
      { k: '报价', v: rng(relD(-18, 9), relD(-12, 17)) },
      { k: '结果发布', v: md(relD(-2, 11, 0)), strong: true },
    ],
    status: '已发布结果公告', statusCls: 'success',
    abandon: true,
  },
  {
    /* 2026-11-26 新增：在线竞价·倒计时〔长期挂网〕演示分组（批次 FZ-2026-019，标的 0083/0084）——
       报名中、无固定报名截止 / 竞价起止时间，无人报名则长期挂网 */
    no: 'XJZC-2026-0083', name: '江北区闲置门市租赁专场',
    flow: '资产租赁', bid: '在线竞价', area: '江北区',
    noticeTag: '租售公告', noticeName: '江北区闲置门市租赁租售公告', extra: '标的 2 个', pIdx: 20, targetCount: 2,
    publish: md(relD(-1, 9)),
    sort: { publish: iso(relD(-1, 9)) },
    times: [
      { k: '报名', v: '长期挂网（无人参与则不设截止时间）', strong: true },
      /* 2026-11-26 用户裁决：长期挂网公示报名倒计时 / 资格审核时长（与发布页设置同源口径） */
      { k: '报名倒计时', v: '24 小时' },
      { k: '资格审核时长', v: '24 小时' },
    ],
    status: '报名中', statusCls: 'process',
  },
  {
    /* 2026-12-21 C-100/C-101 新增：一次报价·自动延期演示分组（批次 FZ-2026-020，标的 0085/0086）——
       0085 启用自动延期且无人报价：已自动延期 3 轮（数据留存、仅展示最近一次延期公告），可「取消长期挂网」；
       0086 同启用自动延期但已有 2 条报价，不满足「取消长期挂网」门控 */
    no: 'XJZC-2026-0085', name: '渝北区回兴街道闲置商业用房处置专场',
    flow: '资产处置', bid: '一次报价', area: '渝北区',
    noticeTag: '租售公告', noticeName: '渝北区回兴街道闲置商业用房处置专场租售公告', extra: '标的 2 个', pIdx: 21, targetCount: 2,
    publish: md(relD(-18, 9)),
    sort: { publish: iso(relD(-18, 9)), signupEnd: iso(relD(5, 17)), bidStart: iso(relD(-18, 9)) },
    times: [
      { k: '报价', v: rng(relD(-18, 9), relD(5, 17)), strong: true },
      { k: '自动延期', v: '启用（延期 7 天/轮）' },
      { k: '结果发布', v: '待发布' },
    ],
    status: '已发布需求公告', statusCls: 'process',
  },
  {
    /* 2026-12-21 C-101 新增：在线竞价·模式 B 倒计时、报名进行中且无人报名演示分组（批次 FZ-2026-021，标的 0087）——
       可「取消长期挂网」：终止报名倒计时并按流标出具结果 */
    no: 'XJZC-2026-0087', name: '北碚区歇马街道闲置门面租赁专场',
    flow: '资产租赁', bid: '在线竞价', area: '北碚区',
    noticeTag: '租售公告', noticeName: '北碚区歇马街道闲置门面租赁专场租售公告', extra: '标的 1 个', pIdx: 22, targetCount: 1,
    publish: md(relD(-2, 9)),
    sort: { publish: iso(relD(-2, 9)) },
    times: [
      { k: '报名', v: '长期挂网（无人参与则不设截止时间）', strong: true },
      { k: '报名倒计时', v: '24 小时' },
      { k: '资格审核时长', v: '24 小时' },
    ],
    status: '报名中', statusCls: 'process',
  },
];

/** 2026-12-25 Q10 / Q2：公告类型按流转派生（招租公告 / 处置公告）、标题后缀同步，竞价方式按成交方式派生完整名称 */
export const PROJECT_ROWS: DemoRow[] = (() => {
  const list = PROJECT_ROWS_RAW.map((r) => {
    const lease = r.flow === '资产租赁';
    const suffix = lease ? '招租公告' : '处置公告';
    const bt = batches.list()[r.pIdx];
    const win = bt?.targets?.[0]?.winRule;
    const bid = r.bid === '一次报价' ? (win === 'score' ? '一次报价（综合评审）' : '一次报价（价高者得）') : r.bid;
    return {
      ...r,
      bid,
      noticeTag: r.noticeTag === '租售公告' ? suffix : r.noticeTag,
      noticeName: r.noticeName.replace(/租售公告/g, suffix),
    };
  });
  return list;
})();

/* ---------- 标的行展开层（V4 批次 3：列表行＝标的，REQ-V4-11 / D-3） ---------- */

/** 标的行：分组演示行 × 总线标的 展开结果（一行一个标的） */
export interface TargetRow {
  /** 标的编号（对外唯一，D-5；?no= 体系定位键） */
  no: string;
  /** 项目编号（同批次发布共享；暂存 / 待发布批次为空） */
  groupNo: string;
  /** 标的名称 */
  name: string;
  /** 批次内序号（0 基）与该批次的标的总数 */
  tIdx: number;
  tCount: number;
  /** 承载的分组演示行（分组级字段：流转方式 / 竞价方式 / 时间窗 / 状态 / 公告） */
  g: DemoRow;
  /** 标的级有效状态（2026-12-24 C-112：完成开标结果确认后＝「待发布结果」，否则沿用分组状态） */
  status: string;
  statusCls: DemoRow['statusCls'];
  /** 清理掉分组统计（「标的 N 个」等）后的 extra 文案 */
  extra: string;
}

/** 分组 extra 中按组统计的「标的 N 个」段在标的行上不再展示 */
function cleanExtra(extra: string | undefined): string {
  if (!extra) return '';
  return extra
    .replace(/(　\|　)?标的\s*\d+\s*个/g, '')
    .replace('全部标的流拍', '流拍');
}

/** 全量标的行（每次调用实时展开，与演示总线同源） */
export function targetRows(): TargetRow[] {
  const bus = batches.list();
  const out: TargetRow[] = [];
  for (const g of PROJECT_ROWS) {
    const bt = bus[g.pIdx]?.targets || [];
    const n = bt.length ? Math.min(g.targetCount ?? bt.length, bt.length) : Math.max(g.targetCount ?? 1, 1);
    for (let i = 0; i < n; i++) {
      /* 标的级有效状态（2026-12-24 C-112）：该标开标结果已落库确认（含自动定标 / 取消长期挂网）
         且尚未发布结果公告时＝「待发布结果」，否则沿用分组行状态；作为标的列表待办与
         项目级「发布结果公告」门控的共同事实源 */
      const confirmed = openResults.saved(g.pIdx, i);
      const published = bt[i]?.noticeType === '结果公告';
      const status = published ? '已发布结果公告' : confirmed ? '待发布结果' : g.status;
      const statusCls: DemoRow['statusCls'] = published ? 'success' : confirmed ? 'wait' : g.statusCls;
      out.push({
        no: bt[i]?.code || g.no + '-' + p2(i + 1),
        groupNo: bus[g.pIdx]?.groupNo || '',
        name: bt[i]?.name || '标的 ' + (i + 1),
        tIdx: i,
        tCount: n,
        g,
        status,
        statusCls,
        extra: cleanExtra(g.extra),
      });
    }
  }
  return out;
}

/** 按标的编号取标的行 */
export function findTargetRow(no: string | null): TargetRow | undefined {
  if (!no) return undefined;
  return targetRows().find((t) => t.no === no);
}

/**
 * 按编号取分组演示行（V4：?no= 体系切换为标的编号——下游流程页按标的编号定位，
 * 返回其分组行保证「点哪一行，详情/流程就显示哪一行」；兼容旧项目编号直查）
 */
export function findRow(no: string | null): DemoRow | undefined {
  if (!no) return undefined;
  const tr = findTargetRow(no);
  if (tr) return tr.g;
  return PROJECT_ROWS.find((r) => r.no === no);
}

/** 项目状态 Tag 颜色（statusCls → antd color；项目列表 / 项目查看页共用） */
export const STATUS_COLOR: Record<string, string> = {
  process: 'processing',
  wait: 'orange',
  success: 'success',
  cancel: 'error',
};

/** 标的结果状态展示标签（取消 / 重新发布弹窗、项目查看页标的结果列共用） */
export function resultKindLabel(st: { kind: string; result?: { status?: string } }): string {
  if (st.kind === 'win') return '成交';
  if (st.kind === 'reject') return st.result?.status || '废标';
  if (st.kind === 'fail') return st.result?.status || '流标';
  if (st.kind === 'auto') return '自动废标（参与人数不足）';
  return '结果待确认';
}
