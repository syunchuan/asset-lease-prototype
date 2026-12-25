/* =========================================================
   静态说明页——移植 asset-lease-v2/portal/static-page.html
   按 ?page=（intro/rule/collect/run，缺省 intro）展示单栏正文；
   右侧 TOC 从正文 h2/h3 提取、滚动高亮（无 h2/h3 时隐藏）；
   头部菜单 active：intro → intro，其余 → rule。
   ========================================================= */

import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Crumb, Rich } from './ui';

const PAGES: Record<string, { title: string; body: string }> = {
  intro: {
    title: '平台介绍',
    body:
      '<h2>一、平台定位</h2>' +
      '<p>资产租售平台面向国有单位闲置资产的<b>租赁</b>与<b>处置</b>业务，提供资产管理、标的发布、公告披露、在线竞价、结果公示与结算记录的全流程线上化服务。</p>' +
      '<p>平台由行采家（gec123.com）提供统一入口与账户体系；门户端提供<b>免登录</b>的信息浏览，业务操作在管理端或平台个人中心完成。</p>' +
      '<h2>二、办理范围</h2>' +
      '<h3>2.1 资产租赁</h3>' +
      '<p>住宅/公寓、商铺/写字楼、厂房/仓库等国有资产的对外租赁。成交后以「结算记录」承载费用，<b>不签订合同</b>。</p>' +
      '<h3>2.2 资产处置</h3>' +
      '<p>车辆/运输工具、机器/设备、电子/办公设备、家具/家电、库存/物资、无形资产等资产的公开处置。</p>' +
      '<h2>三、参与方式</h2>' +
      '<p>竞租方/竞买方可在门户端浏览标的与公告；报名与报价在管理端「竞租方/竞买方工作台」完成；在线竞价的标的进入竞拍大厅参与竞价。</p>' +
      '<h2>四、服务与支持</h2>' +
      '<p>工作日电话：023-8888 6666；节假日电话：023-8888 7777。</p>',
  },
  rule: {
    title: '平台规则',
    body:
      '<h2>一、竞价规则</h2>' +
      '<h3>1.1 一次报价（价高者得）</h3>' +
      '<p>在报价时间窗内一次提交有效报价，满足实质性要求且报价最高者成交；报价相同的，如标的启用原承租人优先承租权则原承租人在同等条件下优先承租（优先权由受托方人工确认）。</p>' +
      '<h3>1.2 在线竞价</h3>' +
      '<p>按「价高者得」原则确定成交方；竞价结束前一个延时周期内有人出价的，竞价倒计时自动顺延一个延时周期；竞价记录对外仅展示竞租方 / 竞买方编号、报价金额与出价时间。</p>' +
      '<h3>1.3 一次报价（综合评审）</h3>' +
      '<p>竞租方 / 竞买方提交响应文件并报价，按评审综合得分最高确定成交方；评审项包括保证金、响应文件与资质附件核验。</p>' +
      '<h2>二、保证金规则</h2>' +
      '<p>竞租方/竞买方须按公告要求缴纳保证金；电子保函仅支持查询。未成交者的保证金按结算规则退回。</p>' +
      '<h2>三、报名与资格审核</h2>' +
      '<p>报名与报价在同一页面完成；资格审核由受托方在报名截止后、审核截止前完成，超期未审置为「报名未被审核」。</p>' +
      '<h2>四、澄清与变更</h2>' +
      '<p>评审过程中受托方可发起澄清邀请，每个竞租方/竞买方每个标的最多 1 轮；澄清响应不得修改报价金额与核心承诺。标的变更、延期、取消均以补遗公告形式披露。</p>',
  },
  collect: {
    title: '征集机构公告',
    body:
      '<h2>一、征集范围</h2>' +
      '<p>面向社会公开征集回收机构、评估机构、拍卖机构等第三方服务机构，入驻后承接资产处置相关专业服务。</p>' +
      '<h2>二、入驻条件</h2>' +
      '<h3>2.1 基本条件</h3>' +
      '<p>依法设立并有效存续，具备相应专业资质，近三年无重大违法违规记录。</p>' +
      '<h3>2.2 材料要求</h3>' +
      '<p>营业执照、专业资质证书、法定代表人身份证明、近三年业绩证明等。</p>' +
      '<h2>三、入驻流程</h2>' +
      '<p>在线提交材料 → 平台形式审查 → 现场或线上核验 → 公示 → 开通服务机构账号。</p>' +
      '<h2>四、咨询方式</h2>' +
      '<p>咨询电话：023-8888 6666（工作日 09:00 ~ 17:30）。</p>',
  },
  run: {
    title: '运行规则',
    body:
      '<h2>一、账户与权限</h2>' +
      '<p>平台账户由行采家统一登录体系管理；不同角色（出租方/处置方 / 代理 / 竞租方/竞买方 / 个人用户 / 平台方 / 审核方）可见菜单与数据范围不同。</p>' +
      '<h2>二、数据与留痕</h2>' +
      '<p>标的流转记录、审核操作、报价记录、澄清响应均留痕不可篡改，作为评审与争议处理依据。</p>' +
      '<h2>三、服务与时限</h2>' +
      '<p>资格审核需在报名截止后、审核截止前完成；报价金额加密存储，报价截止前可修改或撤回。</p>',
  },
};

export function StaticPagePage() {
  const navigate = useNavigate();
  const [sp] = useSearchParams();
  const [act, setAct] = useState('');
  const [toc, setToc] = useState<{ id: string; text: string; h3?: boolean }[]>([]);
  const bodyRef = useRef<HTMLDivElement>(null);

  const key = PAGES[sp.get('page') || ''] ? (sp.get('page') as string) : 'intro';
  const p = PAGES[key] || PAGES.intro;

  /* 右侧 TOC：从正文 h2/h3 提取，滚动高亮；无 h2/h3 时隐藏 */
  useEffect(() => {
    setAct('');
    const body = bodyRef.current;
    if (!body) return;
    const heads = Array.from(body.querySelectorAll('h2, h3'));
    if (!heads.length) {
      setToc([]);
      return;
    }
    const items = heads.map((h, i) => {
      h.id = 'sec-' + i;
      return { id: 'sec-' + i, text: h.textContent || '', h3: h.tagName === 'H3' };
    });
    setToc(items);
    const spy = new IntersectionObserver(
      (es) => {
        es.forEach((e) => {
          if (e.isIntersecting) setAct(e.target.id);
        });
      },
      { rootMargin: '-80px 0px -70% 0px' },
    );
    heads.forEach((h) => spy.observe(h));
    return () => spy.disconnect();
  }, [key]);

  return (
    <div style={{ width: 1200, margin: '0 auto', padding: '20px 0' }}>
      <Crumb items={[<a key="h" onClick={() => navigate('/portal/home')} style={{ cursor: 'pointer' }}>首页</a>, p.title]} />
      <article style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: '40px 48px', display: 'flex', gap: 36 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <h1 style={{ fontSize: 22, margin: '0 0 20px' }}>{p.title}</h1>
          <div ref={bodyRef}>
            <Rich html={p.body} style={{ fontSize: 14, lineHeight: '26px' }} />
          </div>
        </div>
        {toc.length > 0 && (
          <nav style={{ flex: '0 0 190px', borderLeft: '1px solid #f0f0f0', paddingLeft: 20, fontSize: 13, lineHeight: '28px', position: 'sticky', top: 84, alignSelf: 'flex-start' }}>
            {toc.map((i) => (
              <div key={i.id} style={{ paddingLeft: i.h3 ? 12 : 0 }}>
                <a href={'#' + i.id} style={{ color: act === i.id ? '#1890ff' : 'rgba(0,0,0,.45)', fontWeight: act === i.id ? 600 : 400 }}>
                  {i.text}
                </a>
              </div>
            ))}
          </nav>
        )}
      </article>
    </div>
  );
}
