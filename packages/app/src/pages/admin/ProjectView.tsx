/* =========================================================
   项目查看（项目视角详情页；2026-11-24 用户裁决 D-23⑥：
   项目选项卡「查看」不再复用标的详情页——本页以项目角度展示：
   项目基本信息 / 时间信息 / 公告信息 / 标的清单；逐标的可跳标的详情页）
   入口：?no=<标的编号>（?no= 体系定位到所属分组演示行）
   ========================================================= */

import { Table, Tag } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { PageWrap } from '../../ui';
import { openTab } from '../../nav';
import { batches, groupStates, resultCardStates, useStoreVersion } from '../../domain';
import { findRow, resultKindLabel, STATUS_COLOR, targetRows, type DemoRow } from './project-rows';

export function ProjectViewPage() {
  useStoreVersion();
  const [sp] = useSearchParams();

  const row: DemoRow | undefined = findRow(sp.get('no'));
  const pIdx = row?.pIdx ?? 0;
  const bus = batches.list()[pIdx];
  /* 项目状态（D-23②：groupStates 覆盖，与项目列表口径一致） */
  const ov = groupStates.get(pIdx);
  const status = ov?.status || row?.status || '—';
  const statusCls = ov?.statusCls || row?.statusCls || 'wait';
  /* 项目名称（D-15 批次级项目名称优先） */
  const name = String(bus?.projectName || row?.name || '—');
  /* 公告（取消公告叠加与项目列表口径一致） */
  const noticeTag = ov?.cancelReason ? '取消公告' : row?.noticeTag || '';
  const noticeName = ov?.cancelReason
    ? '[取消] ' + name + '取消公告'
    : row?.noticeName || '';
  /* 项目下标的行 */
  const ts = targetRows().filter((t) => t.g.pIdx === pIdx);
  /* 组内标的编号锚点（?no= 体系取首个标的；无标的行时回退分组行编号） */
  const anchor = ts[0]?.no || row?.no || '';

  return (
    <PageWrap title={name}>
      {/* 1 项目基本信息 */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16, marginBottom: 20 }}>
        <div style={{ fontSize: 18, fontWeight: 600 }}>{name}</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, color: 'rgba(0,0,0,.45)' }}>项目编号 {bus?.groupNo || '—'}</span>
          <Tag>{row?.flow}</Tag>
          <Tag>{row?.bid}</Tag>
          <Tag>{row?.area}</Tag>
          <Tag color={STATUS_COLOR[statusCls]}>{status}</Tag>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0,1fr))', gap: '10px 40px', marginTop: 14, fontSize: 13, maxWidth: 880 }}>
          <span><span style={{ color: 'rgba(0,0,0,.45)' }}>流转方式：</span>{bus?.orgType === 'self' ? '自主组织' : '委托代理'}</span>
          <span><span style={{ color: 'rgba(0,0,0,.45)' }}>标的数量：</span>{ts.length} 个</span>
          <span style={{ gridColumn: '1 / -1' }}>
            <span style={{ color: 'rgba(0,0,0,.45)' }}>公告信息：</span>
            {noticeName ? (
              <>
                {noticeTag ? noticeTag + '：' : ''}
                <a onClick={() => openTab('/portal/notice-detail?p=' + pIdx + '&i=0')}>{noticeName}</a>
              </>
            ) : (
              '—'
            )}
          </span>
        </div>
      </div>

      {/* 2 标的清单（项目角度逐标的展示；结果状态与发布页同源派生） */}
      <div style={{ background: '#fff', border: '1px solid #f0f0f0', borderRadius: 8, padding: 16 }}>
        <div style={{ fontWeight: 600, marginBottom: 12 }}>标的清单（{ts.length} 个）</div>
        <Table
          size="small"
          pagination={false}
          rowKey="no"
          dataSource={ts}
          columns={[
            { title: '标的编号', dataIndex: 'no', width: 170 },
            {
              title: '标的名称',
              render: (_, t) => (
                <a onClick={() => openTab('/admin/project-detail?no=' + t.no)}>{t.name}</a>
              ),
            },
            { title: '标的序号', width: 100, render: (_, t) => `${t.tIdx + 1}/${t.tCount}` },
            { title: '竞价方式', width: 190, render: (_, t) => t.g.bid },
            {
              title: '结果状态',
              width: 200,
              render: (_, t) => {
                const c = resultCardStates(pIdx).find((x) => x.v.idx === t.tIdx);
                const label = c ? resultKindLabel(c.st) : '—';
                return (
                  <Tag color={label === '成交' ? 'success' : /废标|流标/.test(label) ? 'error' : 'default'}>
                    {label}
                  </Tag>
                );
              },
            },
            {
              title: '操作',
              width: 130,
              render: (_, t) => (
                <a onClick={() => openTab('/admin/project-detail?no=' + t.no)}>查看标的详情</a>
              ),
            },
          ]}
        />
      </div>
    </PageWrap>
  );
}
