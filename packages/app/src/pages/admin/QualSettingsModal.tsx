import { useState } from 'react';
import { Button, Empty, Input, Modal, Pagination, Popconfirm, Tag, message } from 'antd';
import { batches, type Target } from '../../domain';

/* =========================================================
   必传资质上传要求设置弹窗（公告发布页 / 补遗编辑页共用）
   参考「设置协议出租方/处置方」动态原型（UnitSettingsModal）结构：
   - 三种设置方式：新增资质要求 / 从分组中添加 / 沿用历史项目（左侧导航）
   - 资质分组存 localStorage，支持新增 / 修改 / 删除 / 克隆
   - 分组 / 历史项目＝替换本次已选（用户裁决），弹窗内可增删微调，
     点「确认设置」统一写回标的
   - 沿用历史项目＝先选项目（发布批次）再选标的（用户裁决，资质为标的级）
   ========================================================= */

type Method = 'manual' | 'group' | 'history';

/** 资质分组（localStorage 持久化，演示口径） */
interface QualGroup {
  id: string;
  name: string;
  tags: string[];
  quals: string[];
  updated: string;
}

const STORAGE_KEY = 'als-qual-groups-v1';
/** 历史项目 / 标的列表分页大小 */
const PAGE_SIZE = 6;
const DEFAULT_GROUPS: QualGroup[] = [
  {
    id: 'default-qual-group-a',
    name: '通用资产租赁资质要求',
    tags: ['常用'],
    quals: ['营业执照副本（三证合一）', '法定代表人身份证明', '无不良信用记录承诺函'],
    updated: '演示分组',
  },
  {
    id: 'default-qual-group-b',
    name: '厂房仓库处置资质要求',
    tags: ['厂房处置'],
    quals: ['营业执照副本（三证合一）', '安全生产许可证', '消防验收合格证明'],
    updated: '演示分组',
  },
];

function loadGroups(): QualGroup[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_GROUPS;
    const parsed = JSON.parse(raw);
    if (
      !Array.isArray(parsed) ||
      parsed.some((g) => typeof g?.id !== 'string' || typeof g?.name !== 'string' || !Array.isArray(g?.quals) || g.quals.some((x: unknown) => typeof x !== 'string'))
    ) {
      return DEFAULT_GROUPS;
    }
    return parsed;
  } catch {
    return DEFAULT_GROUPS;
  }
}

const uniq = (list: string[]) => Array.from(new Set(list));

function MethodIcon({ kind }: { kind: 'manual' | 'group' | 'history' }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
      {kind === 'manual' ? (
        <>
          <path d="M6 3h9l4 4v14H6z" />
          <path d="M12 9v7M8.5 12.5h7" />
        </>
      ) : kind === 'group' ? (
        <path d="M3 7V5h7l2 2h9v13H3z" />
      ) : (
        <>
          <circle cx="12" cy="13" r="7" />
          <path d="M12 9.5V13l2.5 2M5 4h6M12 2v4" />
        </>
      )}
    </svg>
  );
}

/** 单选圆点（分组卡 / 标的卡选中态指示；点圆点与点卡片主体等效） */
function ChoiceDot({ checked, label, onSelect }: { checked: boolean; label: string; onSelect: () => void }) {
  return (
    <span
      role="radio"
      aria-checked={checked}
      aria-label={label}
      tabIndex={0}
      onClick={onSelect}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onSelect();
      }}
      style={{
        width: 16,
        height: 16,
        borderRadius: '50%',
        flexShrink: 0,
        border: '1px solid ' + (checked ? '#1890ff' : '#d9d9d9'),
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: 2,
        cursor: 'pointer',
      }}
    >
      {checked && <span style={{ width: 8, height: 8, borderRadius: '50%', background: '#1890ff' }} />}
    </span>
  );
}

/** 列表行（弹窗内「本次资质上传要求」/ 分组成员清单共用） */
function RowList({ list, onEdit, onRemove }: { list: string[]; onEdit?: (i: number) => void; onRemove: (i: number) => void }) {
  if (!list.length) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无资质上传要求" />;
  return (
    <div>
      {list.map((q, i) => (
        <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: '1px dashed #f0f0f0' }}>
          <span style={{ flex: 1, fontSize: 13 }}>{q}</span>
          {onEdit && (
            <Button type="text" size="small" aria-label={'编辑' + q} onClick={() => onEdit(i)}>
              编辑
            </Button>
          )}
          <Button type="text" size="small" danger aria-label={'移除' + q} onClick={() => onRemove(i)}>
            移除
          </Button>
        </div>
      ))}
    </div>
  );
}

export function QualSettingsModal({
  value,
  onConfirm,
  onClose,
}: {
  value: string[];
  onConfirm: (quals: string[]) => void;
  onClose: () => void;
}) {
  const [groups, setGroups] = useState<QualGroup[]>(loadGroups);
  const [method, setMethod] = useState<Method>('manual');
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<string[]>(() => uniq(value));
  const [input, setInput] = useState('');
  const [editing, setEditing] = useState<number>();
  const [applied, setApplied] = useState<string>();
  const [appliedLabel, setAppliedLabel] = useState('');
  const [groupEdit, setGroupEdit] = useState<{ id?: string; name: string; tags: string[]; quals: string[] }>();
  const [groupInput, setGroupInput] = useState('');
  const [groupError, setGroupError] = useState('');
  const [projIdx, setProjIdx] = useState<number | null>(null);
  const [projPage, setProjPage] = useState(1);
  const [tgtQuery, setTgtQuery] = useState('');
  const [tgtPage, setTgtPage] = useState(1);
  const [dirty, setDirty] = useState(false);

  /** 已发布公告的批次＝历史项目（groupNo 发布时生成；暂存 / 待发布批次为空） */
  const pubs = batches.list().filter((b) => b.groupNo);
  const pub = projIdx == null ? null : pubs[projIdx] || null;

  const addOne = () => {
    const text = input.trim();
    if (!text) {
      message.error('请填写资质要求内容');
      return;
    }
    if (editing != null) {
      if (draft.some((q, i) => q === text && i !== editing)) {
        message.info('该资质要求已在清单中');
        return;
      }
      setDraft(draft.map((q, i) => (i === editing ? text : q)));
      setEditing(undefined);
    } else {
      if (draft.includes(text)) {
        message.info('该资质要求已在清单中');
        return;
      }
      setDraft([...draft, text]);
    }
    setApplied(undefined);
    setAppliedLabel('');
    setInput('');
  };
  /** 分组 / 历史项目写入＝替换本次已选（label＝底部清单的来源提示） */
  const replace = (quals: string[], source: string, label: string) => {
    setDraft(uniq(quals));
    setApplied(source);
    setAppliedLabel(label);
    setEditing(undefined);
    setInput('');
  };

  const openGroup = (g?: QualGroup, clone = false) => {
    setGroupError('');
    setGroupInput('');
    setGroupEdit(
      g
        ? { id: clone ? undefined : g.id, name: clone ? g.name.slice(0, 18) + '副本' : g.name, tags: [...g.tags], quals: [...g.quals] }
        : { name: '', tags: [], quals: [...draft] }
    );
  };
  const saveGroup = () => {
    if (!groupEdit) return;
    const name = groupEdit.name.trim();
    if (!name) {
      setGroupError('请填写分组名称');
      return;
    }
    if (groups.some((g) => g.name === name && g.id !== groupEdit.id)) {
      setGroupError('分组名称与已有分组重复');
      return;
    }
    if (!groupEdit.quals.length) {
      setGroupError('请至少添加一条资质要求');
      return;
    }
    const g: QualGroup = {
      id: groupEdit.id ?? 'g' + Date.now() + Math.random().toString(36).slice(2, 6),
      name,
      tags: uniq(groupEdit.tags).slice(0, 5),
      quals: uniq(groupEdit.quals),
      updated: '刚刚',
    };
    setGroups(groupEdit.id ? groups.map((x) => (x.id === g.id ? g : x)) : [...groups, g]);
    setDirty(true);
    replace(g.quals, 'group:' + g.id, '分组「' + g.name + '」');
    setGroupEdit(undefined);
    message.success(groupEdit.id ? '分组已更新' : '分组已保存并使用');
  };
  const removeGroup = (id: string, name: string) => {
    setGroups(groups.filter((g) => g.id !== id));
    setDirty(true);
    if (applied === 'group:' + id) {
      setApplied(undefined);
      setAppliedLabel('');
    }
    message.success('已删除分组「' + name + '」');
  };

  const commit = () => {
    if (!draft.length) {
      message.error('请至少设置一条资质上传要求');
      return;
    }
    try {
      if (dirty) localStorage.setItem(STORAGE_KEY, JSON.stringify(groups));
    } catch {
      message.error('分组保存失败，请检查本机存储空间后重试');
      return;
    }
    onConfirm(draft);
  };

  const heading: Record<Method, string> = {
    manual: '新增资质要求',
    group: '选择资质分组',
    history: '沿用历史项目',
  };
  const methods: { id: Method; label: string; detail: string }[] = [
    { id: 'manual', label: '新增资质要求', detail: '逐条录入本标的所需资质要求' },
    { id: 'group', label: '从分组中添加', detail: '选择已保存的常用分组' },
    { id: 'history', label: '沿用历史项目', detail: '复制历史项目标的的资质要求' },
  ];

  return (
    <Modal
      title="设置必传资质上传要求"
      open
      width={920}
      centered
      maskClosable={false}
      onCancel={onClose}
      footer={
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ color: 'rgba(0,0,0,.45)' }}>
            当前已选 <b style={{ color: 'rgba(0,0,0,.85)' }}>{draft.length}</b> 条资质要求
            {dirty ? ' · 分组变更将在确认后保存' : ''}
          </span>
          <span>
            <Button type="primary" disabled={!!groupEdit} onClick={commit}>
              确认设置
            </Button>
            <Button style={{ marginLeft: 8 }} onClick={onClose}>
              取消
            </Button>
          </span>
        </div>
      }
    >
      <div style={{ display: 'flex', gap: 16, minHeight: 380 }}>
        {/* 左侧：设置方式导航 */}
        <nav style={{ width: 224, flexShrink: 0, borderRight: '1px solid #f0f0f0', paddingRight: 16 }} aria-label="资质要求设置方式">
          <p style={{ margin: '4px 0 8px', color: 'rgba(0,0,0,.45)', fontSize: 12 }}>设置方式</p>
          {methods.map((m) => (
            <button
              key={m.id}
              className={method === m.id ? 'qual-method-item is-active' : 'qual-method-item'}
              onClick={() => {
                setMethod(m.id);
                setQuery('');
                setGroupEdit(undefined);
                setProjIdx(null);
                setProjPage(1);
                setTgtQuery('');
                setTgtPage(1);
              }}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                width: '100%',
                textAlign: 'left',
                border: '1px solid ' + (method === m.id ? '#1890ff' : '#f0f0f0'),
                background: method === m.id ? '#f0f7ff' : '#fff',
                borderRadius: 8,
                padding: '10px 12px',
                marginBottom: 8,
                cursor: 'pointer',
                color: 'inherit',
              }}
            >
              <span style={{ color: method === m.id ? '#1890ff' : 'rgba(0,0,0,.45)', display: 'flex' }}>
                <MethodIcon kind={m.id} />
              </span>
              <span style={{ flex: 1 }}>
                <strong style={{ display: 'block', fontSize: 14 }}>{m.label}</strong>
                <small style={{ color: 'rgba(0,0,0,.45)', fontSize: 12 }}>{m.detail}</small>
              </span>
              <span aria-hidden="true" style={{ color: 'rgba(0,0,0,.25)' }}>
                ›
              </span>
            </button>
          ))}
        </nav>

        {/* 右侧：选择区 */}
        <div style={{ flex: 1, minWidth: 0 }}>
          {groupEdit ? (
            /* —— 分组编辑器（新建 / 修改 / 克隆共用） —— */
            <>
              <Button type="link" style={{ paddingLeft: 0 }} onClick={() => setGroupEdit(undefined)}>
                返回分组列表
              </Button>
              <h3 style={{ margin: '4px 0 12px' }}>{groupEdit.id ? '修改资质分组' : '新建资质分组'}</h3>
              {groupError && (
                <div style={{ color: '#ff4d4f', marginBottom: 8 }} role="alert">
                  {groupError}
                </div>
              )}
              <div style={{ marginBottom: 12 }}>
                <label htmlFor="qual-group-name" style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                  分组名称 <span style={{ color: '#ff4d4f' }}>*</span>
                </label>
                <Input
                  id="qual-group-name"
                  maxLength={20}
                  showCount
                  value={groupEdit.name}
                  placeholder="请输入分组名称"
                  onChange={(e) => setGroupEdit({ ...groupEdit, name: e.target.value })}
                />
              </div>
              <div style={{ marginBottom: 12 }}>
                <label htmlFor="qual-group-tags" style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                  分组标签（最多 5 个）
                </label>
                <Input
                  id="qual-group-tags"
                  placeholder="多个标签以逗号分隔"
                  value={groupEdit.tags.join('，')}
                  onChange={(e) => setGroupEdit({ ...groupEdit, tags: e.target.value.split(/[，,]/).slice(0, 5) })}
                />
              </div>
              <div style={{ marginBottom: 12 }}>
                <label htmlFor="qual-group-item" style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                  添加资质要求
                </label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <Input
                    id="qual-group-item"
                    maxLength={200}
                    value={groupInput}
                    placeholder="请输入资质要求（单条 ≤200 字符）"
                    onPressEnter={addOne}
                    onChange={(e) => setGroupInput(e.target.value)}
                  />
                  <Button
                    onClick={() => {
                      const text = groupInput.trim();
                      if (!text) {
                        message.error('请填写资质要求内容');
                        return;
                      }
                      if (groupEdit.quals.includes(text)) {
                        message.info('该资质要求已在分组中');
                        return;
                      }
                      setGroupEdit({ ...groupEdit, quals: [...groupEdit.quals, text] });
                      setGroupInput('');
                    }}
                  >
                    添加
                  </Button>
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <h4 style={{ margin: 0 }}>本分组包含的资质要求</h4>
                <Tag color="blue">{groupEdit.quals.length} 条</Tag>
              </div>
              <RowList list={groupEdit.quals} onRemove={(i) => setGroupEdit({ ...groupEdit, quals: groupEdit.quals.filter((_, j) => j !== i) })} />
              <div style={{ marginTop: 12 }}>
                <Button type="primary" onClick={saveGroup}>
                  保存并使用该分组
                </Button>
                <Button style={{ marginLeft: 8 }} onClick={() => setGroupEdit(undefined)}>
                  取消编辑
                </Button>
              </div>
            </>
          ) : (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                <div>
                  <h3 style={{ margin: '4px 0' }}>{method === 'history' && pub ? '选择要沿用的标的' : heading[method]}</h3>
                  {method !== 'manual' && (
                    <p style={{ margin: 0, color: 'rgba(0,0,0,.45)', fontSize: 12 }}>选择后将替换本次已选资质要求，确认设置后生效。</p>
                  )}
                </div>
                {method === 'group' && (
                  <Button type="link" onClick={() => openGroup()}>
                    新建分组
                  </Button>
                )}
                {method === 'history' && pub && (
                  <Button type="link" onClick={() => setProjIdx(null)}>
                    返回项目列表
                  </Button>
                )}
              </div>

              {method === 'manual' && (
                <>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                    <Input
                      maxLength={200}
                      value={input}
                      placeholder={editing != null ? '正在编辑第 ' + (editing + 1) + ' 条，保存后生效' : '请输入资质要求（单条 ≤200 字符）'}
                      onPressEnter={addOne}
                      onChange={(e) => setInput(e.target.value)}
                    />
                    <Button type="primary" onClick={addOne}>
                      {editing != null ? '保存修改' : '添加'}
                    </Button>
                    {editing != null && (
                      <Button
                        onClick={() => {
                          setEditing(undefined);
                          setInput('');
                        }}
                      >
                        取消
                      </Button>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4, flexWrap: 'wrap' }}>
                    <h4 style={{ margin: 0 }}>本次资质上传要求</h4>
                    <Tag color="blue">{draft.length} 条</Tag>
                    {appliedLabel && <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12 }}>来源：{appliedLabel}</span>}
                  </div>
                  <RowList
                    list={draft}
                    onEdit={(i) => {
                      setEditing(i);
                      setInput(draft[i]);
                    }}
                    onRemove={(i) => {
                      setDraft(draft.filter((_, j) => j !== i));
                      if (editing === i) {
                        setEditing(undefined);
                        setInput('');
                      }
                    }}
                  />
                </>
              )}

              {method === 'group' && (
                <>
                  <Input.Search
                    allowClear
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="按分组名称或标签筛选"
                    style={{ marginBottom: 8 }}
                  />
                  <div>
                    {groups
                      .filter((g) => [g.name, ...g.tags].some((t) => t.includes(query.trim())))
                      .map((g) => (
                        <div
                          key={g.id}
                          style={{
                            border: '1px solid ' + (applied === 'group:' + g.id ? '#1890ff' : '#f0f0f0'),
                            background: applied === 'group:' + g.id ? '#f0f7ff' : '#fff',
                            borderRadius: 8,
                            padding: '10px 12px',
                            marginBottom: 8,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <ChoiceDot
                              checked={applied === 'group:' + g.id}
                              label={'选择分组' + g.name}
                              onSelect={() => replace(g.quals, 'group:' + g.id, '分组「' + g.name + '」')}
                            />
                            <button
                              onClick={() => replace(g.quals, 'group:' + g.id, '分组「' + g.name + '」')}
                              style={{ flex: 1, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit' }}
                              aria-label={'使用分组' + g.name}
                            >
                              <strong style={{ display: 'block' }}>{g.name}</strong>
                              <small style={{ color: 'rgba(0,0,0,.45)' }}>最近更新：{g.updated}</small>
                            </button>
                            <Tag color="blue">{g.quals.length} 条</Tag>
                          </div>
                          <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', flexWrap: 'wrap', rowGap: 4 }}>
                            {g.tags.map((t) => (
                              <Tag key={t}>{t}</Tag>
                            ))}
                            <span style={{ flex: 1 }} />
                            <Button type="text" size="small" onClick={() => openGroup(g)}>
                              编辑
                            </Button>
                            <Button type="text" size="small" onClick={() => openGroup(g, true)}>
                              克隆
                            </Button>
                            <Popconfirm title={'确认删除分组「' + g.name + '」？'} okText="确认" cancelText="取消" onConfirm={() => removeGroup(g.id, g.name)}>
                              <Button type="text" size="small" danger>
                                删除
                              </Button>
                            </Popconfirm>
                          </div>
                        </div>
                      ))}
                    {!groups.filter((g) => [g.name, ...g.tags].some((t) => t.includes(query.trim()))).length && (
                      <Empty description="暂无匹配的分组" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                    )}
                  </div>
                  {/* 本次已选清单（与参考原型一致，分组 / 历史模式下可继续增删微调） */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '12px 0 4px', flexWrap: 'wrap' }}>
                    <h4 style={{ margin: 0 }}>本次资质上传要求</h4>
                    <Tag color="blue">{draft.length} 条</Tag>
                    {appliedLabel && <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12 }}>来源：{appliedLabel}</span>}
                  </div>
                  <RowList
                    list={draft}
                    onRemove={(i) => setDraft(draft.filter((_, j) => j !== i))}
                  />
                </>
              )}

              {method === 'history' &&
                (pub ? (
                  <>
                    <p style={{ margin: '0 0 8px', color: 'rgba(0,0,0,.45)', fontSize: 12 }}>
                      项目：<b style={{ color: 'rgba(0,0,0,.85)' }}>{pub.projectName || pub.groupNo}</b>（项目编号 {pub.groupNo}）
                    </p>
                    <Input.Search
                      allowClear
                      value={tgtQuery}
                      onChange={(e) => {
                        setTgtQuery(e.target.value);
                        setTgtPage(1);
                      }}
                      placeholder="搜索标的名称或标的编号"
                      style={{ marginBottom: 8 }}
                    />
                    <div>
                      {pub.targets
                        .filter((t: Target) => [t.name || '', t.code || ''].some((x) => x.includes(tgtQuery.trim())))
                        .slice((tgtPage - 1) * PAGE_SIZE, tgtPage * PAGE_SIZE)
                        .map((t: Target) => {
                          const tid = t.code || 't' + pub.targets.indexOf(t);
                          return (
                            <div
                              key={tid}
                              style={{
                                border: '1px solid ' + (applied === 'target:' + tid ? '#1890ff' : '#f0f0f0'),
                                background: applied === 'target:' + tid ? '#f0f7ff' : '#fff',
                                borderRadius: 8,
                                padding: '10px 12px',
                                marginBottom: 8,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                              }}
                            >
                              <ChoiceDot
                                checked={applied === 'target:' + tid}
                                label={'选择标的' + (t.name || t.code)}
                                onSelect={() =>
                                  replace(
                                    t.quals || [],
                                    'target:' + tid,
                                    '项目「' + (pub.projectName || pub.groupNo) + '」· 标的「' + (t.name || t.code) + '」'
                                  )
                                }
                              />
                              <button
                                onClick={() =>
                                  replace(
                                    t.quals || [],
                                    'target:' + tid,
                                    '项目「' + (pub.projectName || pub.groupNo) + '」· 标的「' + (t.name || t.code) + '」'
                                  )
                                }
                                style={{ flex: 1, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit' }}
                                aria-label={'沿用标的' + (t.name || t.code)}
                              >
                                <strong style={{ display: 'block' }}>{t.name || t.code}</strong>
                                <small style={{ color: 'rgba(0,0,0,.45)' }}>
                                  标的编号：{t.code || '—'}
                                  {(t.quals || []).length ? ' · ' + (t.quals || []).slice(0, 2).join('；') + ((t.quals || []).length > 2 ? '…' : '') : ''}
                                </small>
                              </button>
                              <Tag color="blue">{(t.quals || []).length} 条</Tag>
                            </div>
                          );
                        })}
                      {!pub.targets.filter((t: Target) => [t.name || '', t.code || ''].some((x) => x.includes(tgtQuery.trim()))).length && (
                        <Empty description="暂无匹配的标的" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                      )}
                      <Pagination
                        size="small"
                        pageSize={PAGE_SIZE}
                        current={tgtPage}
                        total={pub.targets.filter((t: Target) => [t.name || '', t.code || ''].some((x) => x.includes(tgtQuery.trim()))).length}
                        hideOnSinglePage
                        onChange={(p) => setTgtPage(p)}
                        style={{ textAlign: 'right', marginTop: 4 }}
                      />
                    </div>
                    {/* 本次已选清单即预览（点选标的后同步替换并高亮来源） */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '12px 0 4px', flexWrap: 'wrap' }}>
                      <h4 style={{ margin: 0 }}>本次资质上传要求</h4>
                      <Tag color="blue">{draft.length} 条</Tag>
                      {appliedLabel && <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12 }}>来源：{appliedLabel}</span>}
                    </div>
                    <RowList
                      list={draft}
                      onRemove={(i) => setDraft(draft.filter((_, j) => j !== i))}
                    />
                  </>
                ) : (
                  <>
                    <Input.Search
                      allowClear
                      value={query}
                      onChange={(e) => {
                        setQuery(e.target.value);
                        setProjPage(1);
                      }}
                      placeholder="搜索项目名称或项目编号"
                      style={{ marginBottom: 8 }}
                    />
                    <div>
                      {pubs
                        .filter((b) => [b.projectName || '', b.groupNo].some((t) => t.includes(query.trim())))
                        .slice((projPage - 1) * PAGE_SIZE, projPage * PAGE_SIZE)
                        .map((b) => {
                          const idx = pubs.indexOf(b);
                          return (
                            <div
                              key={b.groupNo}
                              style={{
                                border: '1px solid ' + (projIdx === idx ? '#1890ff' : '#f0f0f0'),
                                background: projIdx === idx ? '#f0f7ff' : '#fff',
                                borderRadius: 8,
                                padding: '10px 12px',
                                marginBottom: 8,
                                display: 'flex',
                                alignItems: 'center',
                                gap: 8,
                              }}
                            >
                              <button
                                onClick={() => {
                                  setProjIdx(idx);
                                  setTgtQuery('');
                                  setTgtPage(1);
                                }}
                                style={{ flex: 1, textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: 'inherit' }}
                                aria-label={'选择项目' + (b.projectName || b.groupNo)}
                              >
                                <strong style={{ display: 'block' }}>{b.projectName || b.groupNo}</strong>
                                {b.projectName ? <small style={{ color: 'rgba(0,0,0,.45)' }}>项目编号：{b.groupNo}</small> : null}
                              </button>
                              <Tag color="blue">{b.targets.length} 个标的</Tag>
                            </div>
                          );
                        })}
                      {!pubs.filter((b) => [b.projectName || '', b.groupNo].some((t) => t.includes(query.trim()))).length && (
                        <Empty description="暂无可沿用的历史项目" image={Empty.PRESENTED_IMAGE_SIMPLE} />
                      )}
                      <Pagination
                        size="small"
                        pageSize={PAGE_SIZE}
                        current={projPage}
                        total={pubs.filter((b) => [b.projectName || '', b.groupNo].some((t) => t.includes(query.trim()))).length}
                        hideOnSinglePage
                        onChange={(p) => setProjPage(p)}
                        style={{ textAlign: 'right', marginTop: 4 }}
                      />
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '12px 0 4px', flexWrap: 'wrap' }}>
                      <h4 style={{ margin: 0 }}>本次资质上传要求</h4>
                      <Tag color="blue">{draft.length} 条</Tag>
                      {appliedLabel && <span style={{ color: 'rgba(0,0,0,.45)', fontSize: 12 }}>来源：{appliedLabel}</span>}
                    </div>
                    <RowList
                      list={draft}
                      onRemove={(i) => setDraft(draft.filter((_, j) => j !== i))}
                    />
                  </>
                ))}
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}
