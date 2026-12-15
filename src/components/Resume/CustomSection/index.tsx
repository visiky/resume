import React from 'react';
import type { CustomSection as CustomSectionType, ResumeConfig } from '../../types';
import { customSectionKey } from '../layout';
import './index.less';

type Props = {
  section: CustomSectionType;
  color?: string;
};

/** 自定义分类：分类名称 + 条目（标题 / 描述） */
export const CustomSection: React.FC<Props> = ({ section, color }) => {
  const items = (section.items || []).filter(
    item => item.item_title || item.item_desc
  );
  if (!section.title && !items.length) {
    return null;
  }

  return (
    <section className="section section-custom">
      {section.title && (
        <div className="section-title" style={{ color }}>
          {section.title}
        </div>
      )}
      {items.map((item, idx) => (
        <div className="custom-item" key={`${idx}`}>
          {item.item_title && (
            <div className="custom-item-title">
              <b className="info-name">{item.item_title}</b>
            </div>
          )}
          {item.item_desc && <div className="custom-item-desc">{item.item_desc}</div>}
        </div>
      ))}
    </section>
  );
};

/** 一次性生成某个栏位下所有自定义分类的节点，供模板按顺序取用 */
export function buildCustomSectionNodes(
  config: ResumeConfig | undefined,
  column: 'basic' | 'main',
  color?: string
): Record<string, React.ReactNode> {
  const nodes: Record<string, React.ReactNode> = {};
  (config?.customSections || []).forEach(section => {
    if ((section.column === 'basic' ? 'basic' : 'main') !== column) {
      return;
    }
    nodes[customSectionKey(section.id)] = (
      <CustomSection section={section} color={color} />
    );
  });
  return nodes;
}
