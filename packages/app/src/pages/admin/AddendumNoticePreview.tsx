/* =========================================================
   更正 / 延期 / 取消公告预览（只读）——C-117
   - 编辑页「预览」按钮 openTab 打开本页（新标签只读），编辑态快照经 localStorage 传递
   - 按标的选项卡分别展示每个标的的公告正文（老系统正文口径，去「补遗」「项目」字样，
     替换为当前公告类型 / 标的）；不改既有 PreviewPublish / NoticePreview
   - 原步骤 3「预览并发布」保留供发布
   ========================================================= */

import { useState } from 'react';
import { Alert } from 'antd';
import { useSearchParams } from 'react-router-dom';
import { PageWrap } from '../../ui';

export type AddType = 'fix' | 'late' | 'cancel';

/** 单个标的的公告快照：[字段, 修改前, 修改后] */
export interface PreviewTarget {
  no: string;
  name: string;
  flow: string;
  diffs: [string, string, string][];
  cancelReason: string;
}

export interface AddendumPreviewSnapshot {
  type: AddType;
  groupNo: string;
  publishTime: string;
  orgName: string;
  execContact: string;
  execMobile: string;
  targets: PreviewTarget[];
}

const SNAPSHOT_KEY = 'addendum_notice_preview_snapshot';

export function saveAddendumPreviewSnapshot(s: AddendumPreviewSnapshot): void {
  localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(s));
}

function loadAddendumPreviewSnapshot(): AddendumPreviewSnapshot | null {
  try {
    const raw = localStorage.getItem(SNAPSHOT_KEY);
    return raw ? JSON.parse(raw) as AddendumPreviewSnapshot : null;
  } catch {
    return null;
  }
}

const TYPE_NAME: Record<AddType, string> = { fix: '更正', late: '延期', cancel: '取消' };

/** 标的流转方式 → 公告内容措辞（资产处置＝出售，其余＝出租） */
const noticeContentOf = (flow: string) => (flow === '资产处置' ? '出售公告内容' : '出租公告内容');

/** 老系统正文日期格式：yyyy年MM月dd日 HH:mm:ss */
const fmtNoticeTime = (s: string) => {
  const d = new Date(String(s || '').replace(/-/g, '/'));
  if (isNaN(d.getTime())) return s || '—';
  const p = (n: number) => (n < 10 ? '0' + n : '' + n);
  return d.getFullYear() + '年' + p(d.getMonth() + 1) + '月' + p(d.getDate()) + '日 ' +
    p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
};

/** 单个标的的公告正文（沿用老系统口径，去除「补遗」「项目」字样） */
function NoticeBody({ type, t, snap }: { type: AddType; t: PreviewTarget; snap: AddendumPreviewSnapshot }) {
  const contact = (
    <div style={{ marginTop: 20 }}>
      <div style={{ fontWeight: 500, marginBottom: 12 }}>受托方</div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
        <div><span style={{ color: 'rgba(0,0,0,.65)' }}>单位名称：</span>{snap.orgName || '—'}</div>
        <div><span style={{ color: 'rgba(0,0,0,.65)' }}>联系人：</span>{snap.execContact || '—'}</div>
        <div><span style={{ color: 'rgba(0,0,0,.65)' }}>联系电话：</span>{snap.execMobile || '—'}</div>
      </div>
    </div>
  );
  const diffTable = t.diffs.length ? (
    <table style={{ width: '100%', fontSize: 13, borderCollapse: 'collapse' }}>
      <thead>
        <tr style={{ background: '#fafafa' }}>
          <th style={{ padding: '8px 12px', width: 120, textAlign: 'center', border: '1px solid #d9d9d9' }}>更正项</th>
          <th style={{ padding: '8px 12px', width: 180, textAlign: 'center', border: '1px solid #d9d9d9' }}>更正子项</th>
          <th style={{ padding: '8px 12px', textAlign: 'center', border: '1px solid #d9d9d9' }}>更正前内容</th>
          <th style={{ padding: '8px 12px', textAlign: 'center', border: '1px solid #d9d9d9' }}>更正后内容</th>
        </tr>
      </thead>
      <tbody>
        {t.diffs.map(([field, before, after], i) => (
          <tr key={i}>
            <td style={{ padding: '8px 12px', textAlign: 'center', border: '1px solid #d9d9d9' }}>标的信息</td>
            <td style={{ padding: '8px 12px', textAlign: 'center', border: '1px solid #d9d9d9' }}>{field}</td>
            <td style={{ padding: '8px 12px', textAlign: 'center', border: '1px solid #d9d9d9' }}>{before}</td>
            <td style={{ padding: '8px 12px', textAlign: 'center', border: '1px solid #d9d9d9', color: type === 'cancel' ? '#ff4d4f' : '#1890ff' }}>{after}</td>
          </tr>
        ))}
      </tbody>
    </table>
  ) : <div>无更正项</div>;

  return (
    <div style={{ border: '1px solid #d9d9d9', borderTop: 'none', borderRadius: '0 0 8px 8px', padding: '28px 32px', background: '#fff', fontSize: 14, lineHeight: '26px' }}>
      <div style={{ textAlign: 'center', fontSize: 20, fontWeight: 600, marginBottom: 8 }}>
        {t.name}{TYPE_NAME[type]}公告
      </div>
      <div style={{ textAlign: 'center', fontSize: 12, color: 'rgba(0,0,0,.45)', marginBottom: 28 }}>
        （租售编号：{t.no}）
      </div>

      {type === 'fix' && (
        <>
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>{TYPE_NAME[type]}原因说明</div>
            <div>{TYPE_NAME[type]}原因：无</div>
          </div>
          <div style={{ marginBottom: 20 }}>
            <div>各竞租方/竞买方：</div>
            <div>兹对{fmtNoticeTime(snap.publishTime)}发布的{t.name}{noticeContentOf(t.flow)}作出如下更正、补充和说明：</div>
          </div>
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontWeight: 600, marginBottom: 10 }}>一、更正项</div>
            {diffTable}
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>二、联系方式</div>
            {contact}
          </div>
        </>
      )}

      {type === 'late' && (
        <>
          <div style={{ marginBottom: 20 }}>
            <div>各竞租方/竞买方：</div>
            <div>兹对{fmtNoticeTime(snap.publishTime)}发布的{t.name}因“—”，作出如下延期说明：</div>
          </div>
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontWeight: 600, marginBottom: 10 }}>一、更正项</div>
            {diffTable}
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>二、联系方式</div>
            {contact}
          </div>
        </>
      )}

      {type === 'cancel' && (
        <>
          <div style={{ marginBottom: 20 }}>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>一、取消原因说明</div>
            <div>取消原因：{t.cancelReason || '--'}</div>
          </div>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 4 }}>二、联系方式</div>
            {contact}
          </div>
        </>
      )}
    </div>
  );
}

/** 按标的选项卡展示各标的公告正文（只读预览页与步骤 3 共用，保证两处内容完全一致） */
export function AddendumNoticeTabs({ snap }: { snap: AddendumPreviewSnapshot }) {
  const targets = snap.targets || [];
  const [cur, setCur] = useState(0);
  const t = targets[cur] || targets[0];
  if (!targets.length) return null;

  return (
    <>
      {/* 标的选项卡（与公告发布预览页一致风格；无「项目级公告」页签） */}
      <div style={{ border: '1px solid #d9d9d9', borderRadius: '8px 8px 0 0' }}>
        <div style={{ display: 'flex', alignItems: 'flex-end', padding: '12px 12px 0', background: '#E9EEF6', borderRadius: '8px 8px 0 0' }}>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', gap: 6, overflowX: 'auto' }}>
            {targets.map((x, i) => (
              <div
                key={x.no}
                title={x.name}
                onClick={() => setCur(i)}
                style={{
                  padding: '9px 14px',
                  background: i === cur ? '#fff' : '#f0f2f5',
                  border: '1px solid #d9d9d9',
                  borderBottom: i === cur ? '1px solid #fff' : '1px solid #d9d9d9',
                  borderRadius: '6px 6px 0 0',
                  fontSize: 13,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  color: i === cur ? '#1890ff' : undefined,
                }}
              >
                <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', background: '#52c41a' }} />
                <span>标的 {i + 1} · {x.name}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      {t && <NoticeBody type={snap.type} t={t} snap={snap} />}
    </>
  );
}

export function AddendumNoticePreviewPage() {
  const [sp] = useSearchParams();
  const urlType = sp.get('type') as AddType | null;
  const snap = loadAddendumPreviewSnapshot();
  const type: AddType = snap?.type || (urlType && TYPE_NAME[urlType] ? urlType : 'fix');
  const targets = snap?.targets || [];

  return (
    <PageWrap title={TYPE_NAME[type] + '公告预览（只读）'}>
      <Alert style={{ marginBottom: 16 }} type="info" showIcon message={<>本页为{TYPE_NAME[type]}公告<b>只读预览</b>，按标的选项卡分别展示各标的将生成的公告正文；发布请回到编辑页继续操作。</>} />

      {!snap && <Alert style={{ marginBottom: 16 }} type="warning" showIcon message="未读取到编辑态预览快照，请先从更正 / 延期 / 取消编辑页点击「预览」进入。" />}
      {!targets.length ? (
        <Alert type="warning" showIcon message="当前未选中将生成公告的标的，请回到编辑页选择标的或填写变更内容后再预览。" />
      ) : (
        <AddendumNoticeTabs snap={snap!} />
      )}
    </PageWrap>
  );
}
