/* =========================================================
   公告预览（只读）——D-21：「填写标的信息」页「预览」按钮的新标签页目标
   - 仅预览：无步骤条、无发布 / 提交审核按钮与弹窗，不承载任何操作
   - 发布流程第 3 步（PreviewPublish）仍保留完整操作能力，本页与其内容同源
   - 2026-11-23 用户裁决：内容复用门户「标的详情」共享组件（TargetDetailContent 预览态），
     与门户标的详情内容一致，仅无操作按钮
   ========================================================= */

import { useState } from 'react';
import { Alert, message } from 'antd';
import { PageWrap } from '../../ui';
import { batch, useStoreVersion } from '../../domain';
import { ProjectListingPreview, TargetDetailContent, TargetTabs } from '../portal/TargetDetail';

export function NoticePreviewPage() {
  useStoreVersion();
  /* 2026-12-24 用户裁决：选项卡置顶「项目级公告」（cur=-1），标的选项卡与编辑页一致 */
  const [curIdx, setCurIdx] = useState(-1);
  const views = batch.targets().map((_, i) => batch.view(i));
  const v = views[curIdx] || views[0];
  const select = (i: number) => {
    setCurIdx(i);
    message.info(i < 0 ? '已切换：项目级公告' : '已切换标的：' + views[i].name);
  };

  return (
    <PageWrap title="公告预览（只读）">
      <Alert style={{ marginBottom: 16 }} type="info" showIcon message={<>本页为公告<b>只读预览</b>，与门户标的详情内容同源；发布 / 提交审核等操作请回到「填写标的信息」流程进行。</>} />

      {/* 标的选项卡（与编辑页一致，置顶「项目级公告」；REQ-V4-07） */}
      <TargetTabs views={views} cur={curIdx} onSelect={select} />

      {/* 项目级公告预览＝项目级汇总租售公告（与门户 projectListing 同源）；其余＝门户标的详情预览态 */}
      {curIdx < 0 ? (
        <ProjectListingPreview proj={batch.get()} />
      ) : (
        v && <TargetDetailContent views={views} proj={batch.get()} cur={curIdx} onSelect={select} preview atts={v.attaches} />
      )}
    </PageWrap>
  );
}
