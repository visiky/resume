import React, { useState, useRef, useMemo } from 'react';
import {
  Drawer as AntdDrawer,
  Button,
  Collapse,
  Modal,
  Radio,
  Popover,
  Input,
  Select,
  Tag,
} from 'antd';
import {
  DeleteFilled,
  InfoCircleFilled,
  HolderOutlined,
  PlusOutlined,
  FileTextTwoTone,
} from '@ant-design/icons';
import { DndProvider, useDrag, useDrop } from 'react-dnd';
import { HTML5Backend } from 'react-dnd-html5-backend';
import _ from 'lodash-es';
import cx from 'classnames';
import arrayMove from 'array-move';
import { FormattedMessage, useIntl } from 'react-intl';
import { FormCreator } from '../FormCreator';
import { getDefaultTitleNameMap } from '@/data/constant';
import {
  MODULES,
  CONTENT_OF_MODULE,
  CUSTOM_ITEM_FIELDS,
} from '@/helpers/modules';
import {
  customSectionKey,
  getSectionColumn,
  isCustomSectionKey,
  normalizeModuleOrder,
  parseCustomSectionId,
  HEADER_SECTION_KEYS,
} from '../Resume/layout';
import type {
  CustomSection,
  ResumeConfig,
  SectionColumn,
  ThemeConfig,
} from '../types';
import { ConfigTheme } from './ConfigTheme';
import { Templates } from './Templates';
import './index.less';
import useThrottle from '@/hooks/useThrottle';

const { Panel } = Collapse;

type Props = {
  value: ResumeConfig;
  onValueChange: (v: Partial<ResumeConfig>) => void;
  theme: ThemeConfig;
  onThemeChange: (v: Partial<ThemeConfig>) => void;
  template: string;
  onTemplateChange: (v: string) => void;

  style?: object;
};

type ModuleMeta = {
  key: string;
  name: string;
  icon: React.ReactNode;
};

/** 正在编辑的对象：内置分类 key 或自定义分类 custom:<id> */
type Editing = {
  key: string;
  /** 列表型模块点击提交后写入数组，否则即改即生效 */
  isList: boolean;
  /** 自定义分类的 id */
  sectionId?: string;
};

const ITEM_DRAG_TYPE = 'DragableBodyRow';
const MODULE_DRAG_TYPE = 'SortableModule';

const DragableRow = ({ index, moveRow, ...restProps }) => {
  const ref = useRef();
  const [{ isOver, dropClassName }, drop] = useDrop({
    accept: ITEM_DRAG_TYPE,
    collect: monitor => {
      // @ts-ignore
      const { index: dragIndex } = monitor.getItem() || {};
      if (dragIndex === index) {
        return {};
      }
      return {
        isOver: monitor.isOver(),
        dropClassName:
          dragIndex < index ? ' drop-over-downward' : ' drop-over-upward',
      };
    },
    drop: item => {
      // @ts-ignore
      moveRow(item.index, index);
    },
  });
  const [, drag] = useDrag({
    type: ITEM_DRAG_TYPE,
    item: { index },
    collect: monitor => ({
      isDragging: monitor.isDragging(),
    }),
  });
  drop(drag(ref));

  return (
    <div
      ref={ref}
      className={`${isOver ? dropClassName : ''}`}
      style={{ cursor: 'move' }}
      {...restProps}
    />
  );
};

/**
 * 可拖拽排序的分类容器
 * 只允许通过左侧手柄拖拽，避免和标题输入框、折叠面板的点击冲突
 */
const SortableModule: React.FC<{
  index: number;
  move: (from: number, to: number) => void;
}> = ({ index, move, children }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const handleRef = useRef<HTMLSpanElement>(null);

  const [, drop] = useDrop({
    accept: MODULE_DRAG_TYPE,
    hover(item: { index: number }, monitor) {
      const container = containerRef.current;
      if (!container || item.index === index) {
        return;
      }
      const rect = container.getBoundingClientRect();
      const middleY = (rect.bottom - rect.top) / 2;
      const clientOffset = monitor.getClientOffset();
      if (!clientOffset) {
        return;
      }
      const hoverClientY = clientOffset.y - rect.top;
      // 越过中线才交换，避免拖拽过程中来回抖动
      if (item.index < index && hoverClientY < middleY) {
        return;
      }
      if (item.index > index && hoverClientY > middleY) {
        return;
      }
      move(item.index, index);
      item.index = index;
    },
  });

  const [{ isDragging }, drag] = useDrag({
    type: MODULE_DRAG_TYPE,
    item: { index },
    collect: monitor => ({ isDragging: monitor.isDragging() }),
  });

  drop(containerRef);
  drag(handleRef);

  return (
    <div
      ref={containerRef}
      className={cx('module-item', { 'module-item__dragging': isDragging })}
    >
      <span ref={handleRef} className="module-drag-handle" title="拖拽排序">
        <HolderOutlined />
      </span>
      <div className="module-body">{children}</div>
    </div>
  );
};

/**
 * @description 简历配置区
 */
export const Drawer: React.FC<Props> = props => {
  const intl = useIntl();

  const [visible, setVisible] = useState(false);
  const [activeTab, setActiveTab] = useState('template');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [currentContent, setCurrentContent] = useState<Record<
    string,
    any
  > | null>(null);
  const [currentDataIndex, setCurrentDataIndex] = useState<number | null>(null);

  const customSections = props.value?.customSections || [];
  const moduleOrder = normalizeModuleOrder(props.value);

  /** 列表按「左栏在前、主栏在后」排列，也就是简历的阅读顺序 */
  const basicKeys = moduleOrder.filter(
    key => getSectionColumn(props.value, key) === 'basic'
  );

  const builtinModules: ModuleMeta[] = useMemo(
    () => MODULES({ intl, titleNameMap: props.value?.titleNameMap }),
    [intl, props.value?.titleNameMap]
  );
  const moduleMap = useMemo(() => _.keyBy(builtinModules, 'key'), [
    builtinModules,
  ]);

  const contentOfModule = useMemo(() => {
    return CONTENT_OF_MODULE({ intl });
  }, [intl]);

  const DEFAULT_TITLE_MAP = useMemo(
    () => getDefaultTitleNameMap({ intl }),
    [intl]
  );

  const getSection = (id: string) =>
    customSections.find(section => section.id === id);

  const updateCustomSections = (next: CustomSection[]) => {
    props.onValueChange({ customSections: next });
  };

  const openEditor = (
    key: string,
    isList: boolean,
    sectionId?: string,
    content: Record<string, any> | null = null,
    dataIndex: number | null = null
  ) => {
    setEditing({ key, isList, sectionId });
    setCurrentContent(content);
    setCurrentDataIndex(dataIndex);
  };

  const closeEditor = () => {
    setEditing(null);
    setCurrentContent(null);
    setCurrentDataIndex(null);
  };

  /** 非列表型分类（头像、个人信息、自我介绍）即改即生效 */
  const updateContent = useThrottle(
    (v: Record<string, any>) => {
      if (!editing) {
        return;
      }
      const newConfig = _.merge({}, currentContent, v);
      setCurrentContent(newConfig);
      props.onValueChange({ [editing.key]: newConfig });
    },
    [currentContent, editing],
    800
  );

  /** 列表型分类提交一条数据（新增或修改） */
  const submitListItem = (v: Record<string, any>) => {
    if (!editing) {
      return;
    }
    const { key, sectionId } = editing;
    const items = sectionId
      ? _.cloneDeep(getSection(sectionId)?.items || [])
      : _.cloneDeep(_.get(props.value, key, []) as Record<string, any>[]);

    if (currentDataIndex === null) {
      items.push(v);
    } else {
      items[currentDataIndex] = _.merge({}, items[currentDataIndex], v);
    }

    if (sectionId) {
      updateCustomSections(
        customSections.map(section =>
          section.id === sectionId ? { ...section, items } : section
        )
      );
    } else {
      props.onValueChange({ [key]: items });
    }
    closeEditor();
  };

  const swapItems = (
    key: string,
    oldIdx: number,
    newIdx: number,
    sectionId?: string
  ) => {
    if (sectionId) {
      const items = arrayMove(
        _.cloneDeep(getSection(sectionId)?.items || []),
        oldIdx,
        newIdx
      );
      updateCustomSections(
        customSections.map(section =>
          section.id === sectionId ? { ...section, items } : section
        )
      );
      return;
    }
    // arrayMove(array, from, to)：把拖动项从 oldIdx 移动到 newIdx
    props.onValueChange({
      [key]: arrayMove(_.clone(_.get(props.value, key, [])), oldIdx, newIdx),
    });
  };

  const deleteListItem = (key: string, idx: number, sectionId?: string) => {
    Modal.confirm({
      content: intl.formatMessage({ id: '确认删除' }),
      okText: intl.formatMessage({ id: '确定' }),
      cancelText: intl.formatMessage({ id: '取消' }),
      onOk: () => {
        if (sectionId) {
          const items = _.cloneDeep(getSection(sectionId)?.items || []).filter(
            (_, index) => index !== idx
          );
          updateCustomSections(
            customSections.map(section =>
              section.id === sectionId ? { ...section, items } : section
            )
          );
          return;
        }
        const newValues = _.get(props.value, key, []) as Record<string, any>[];
        props.onValueChange({
          [key]: newValues.slice(0, idx).concat(newValues.slice(idx + 1)),
        });
      },
    });
  };

  /**
   * 分类级拖拽排序：列表就是阅读顺序，跨过分界线会跟着落点切换左/右栏，
   * 排序结果按「左栏在前、主栏在后」归一化
   */
  /**
   * 分类级拖拽排序：列表顺序就是简历的渲染顺序（左栏在前、主栏在后）。
   * 拖过分界线即切换栏位，之后按落点位置排进目标栏。
   */
  /** 模板 2 为单栏顺序排版，拖拽只改变顺序 */
  const singleColumn = props.template === 'template2';

  const moveModule = (from: number, to: number) => {
    if (from === to) {
      return;
    }
    if (singleColumn) {
      props.onValueChange({ moduleOrder: arrayMove(moduleOrder, from, to) });
      return;
    }
    const basic = moduleOrder.filter(
      key => getSectionColumn(props.value, key) === 'basic'
    );
    const main = moduleOrder.filter(
      key => getSectionColumn(props.value, key) === 'main'
    );
    const movedKey = moduleOrder[from];
    if (!movedKey) {
      return;
    }
    const targetColumn: SectionColumn = to < basic.length ? 'basic' : 'main';

    const insertAt = (block: string[], key: string, index: number) => {
      const rest = block.filter(item => item !== key);
      const pos = Math.min(Math.max(index, 0), rest.length);
      rest.splice(pos, 0, key);
      return rest;
    };

    let nextBasic: string[];
    let nextMain: string[];
    if (targetColumn === 'basic') {
      const localTo = Math.min(to, Math.max(basic.length - 1, 0));
      nextBasic =
        from < basic.length
          ? arrayMove(basic, from, localTo)
          : insertAt(basic, movedKey, localTo);
      nextMain = main.filter(item => item !== movedKey);
    } else {
      const localTo = to - basic.length;
      nextMain =
        from >= basic.length
          ? arrayMove(main, from - basic.length, localTo)
          : insertAt(main, movedKey, localTo);
      nextBasic = basic.filter(item => item !== movedKey);
    }

    const patch: Partial<ResumeConfig> = {};
    const currentColumn = getSectionColumn(props.value, movedKey);
    if (currentColumn !== targetColumn) {
      if (isCustomSectionKey(movedKey)) {
        const movedId = parseCustomSectionId(movedKey);
        patch.customSections = customSections.map(section =>
          section.id === movedId
            ? { ...section, column: targetColumn }
            : section
        );
      } else {
        patch.moduleColumns = {
          ...(props.value.moduleColumns || {}),
          [movedKey]: targetColumn,
        };
      }
    }

    props.onValueChange({
      ...patch,
      moduleOrder: [...nextBasic, ...nextMain],
    });
  };

  const addCustomSection = () => {
    const id = `s${Date.now()}`;
    const section: CustomSection = {
      id,
      title: intl.formatMessage({ id: '自定义分类' }),
      column: 'main',
      items: [],
    };
    const nextOrder = singleColumn
      ? [...moduleOrder, customSectionKey(id)]
      : [
          ...moduleOrder.filter(
            key => getSectionColumn(props.value, key) === 'basic'
          ),
          ...moduleOrder.filter(
            key => getSectionColumn(props.value, key) === 'main'
          ),
          customSectionKey(id),
        ];
    props.onValueChange({
      customSections: [...customSections, section],
      moduleOrder: nextOrder,
    });
  };

  const updateCustomSection = (id: string, patch: Partial<CustomSection>) => {
    const next = customSections.map(section =>
      section.id === id ? { ...section, ...patch } : section
    );
    if (!patch.column) {
      props.onValueChange({ customSections: next });
      return;
    }
    // 切换展示位置后，把该分类移到目标栏位末尾，顺序才是可预期的
    const key = customSectionKey(id);
    const others = moduleOrder.filter(item => item !== key);
    const basic = others.filter(
      item => getSectionColumn(props.value, item) === 'basic'
    );
    const main = others.filter(
      item => getSectionColumn(props.value, item) === 'main'
    );
    props.onValueChange({
      customSections: next,
      moduleOrder:
        patch.column === 'basic'
          ? [...basic, key, ...main]
          : [...basic, ...main, key],
    });
  };

  const removeCustomSection = (id: string) => {
    Modal.confirm({
      content: intl.formatMessage({
        id: '确认删除该自定义分类？分类下的条目会一并删除',
      }),
      okText: intl.formatMessage({ id: '确定' }),
      cancelText: intl.formatMessage({ id: '取消' }),
      onOk: () => {
        props.onValueChange({
          customSections: customSections.filter(section => section.id !== id),
          moduleOrder: moduleOrder.filter(
            key => key !== customSectionKey(id)
          ),
        });
      },
    });
  };

  /** 列表型分类的条目列表 */
  const renderItemList = (
    key: string,
    values: Record<string, any>[],
    sectionId?: string
  ) => (
    <div className="list-value-item">
      {_.map(values, (value, idx) => (
        <DragableRow
          key={`${idx}`}
          index={idx}
          moveRow={(oldIdx, newIdx) => swapItems(key, oldIdx, newIdx, sectionId)}
        >
          <div onClick={() => openEditor(key, true, sectionId, value, idx)}>
            {`${idx + 1}. ${_.values(_.omit(value, ['dataIndex'])).join(' - ')}`}
          </div>
          <DeleteFilled onClick={() => deleteListItem(key, idx, sectionId)} />
        </DragableRow>
      ))}
      <div
        className="btn-append"
        onClick={() => openEditor(key, true, sectionId, null, null)}
      >
        <FormattedMessage id="继续添加" />
      </div>
    </div>
  );

  /** 非列表型分类：点击标题进入编辑 */
  const renderModuleDetail = (meta: ModuleMeta) => (
    <Collapse
      defaultActiveKey={[]}
      ghost
      expandIcon={() => (
        <span style={{ display: 'inline-block', width: '12px' }} />
      )}
    >
      <Panel
        header={
          <span
            onClick={() =>
              openEditor(meta.key, false, undefined, _.get(props.value, meta.key))
            }
          >
            <span className="item-icon">{meta.icon}</span>
            <span className="item-name">{meta.name}</span>
          </span>
        }
        className="no-content-panel"
        key={`${meta.key}-panel`}
      />
    </Collapse>
  );

  /** 列表型分类：标题可改、条目可增删排序 */
  const renderListModuleDetail = (
    meta: ModuleMeta,
    values: Record<string, any>[]
  ) => (
    <Collapse defaultActiveKey={[]} ghost>
      <Panel
        key={`${meta.key}-panel`}
        header={
          <>
            <span className="item-icon">{meta.icon}</span>
            <span className="item-name">
              {DEFAULT_TITLE_MAP[meta.key] ? (
                <Input
                  placeholder={DEFAULT_TITLE_MAP[meta.key]}
                  bordered={false}
                  defaultValue={meta.name}
                  onChange={e => {
                    props.onValueChange({
                      titleNameMap: {
                        ...(props.value.titleNameMap || {}),
                        [meta.key]: e.target.value,
                      },
                    });
                  }}
                  style={{ padding: 0 }}
                />
              ) : (
                meta.name
              )}
            </span>
            {!values.length && (
              <span className="item-empty">
                <FormattedMessage id="暂无内容" />
              </span>
            )}
          </>
        }
      >
        {renderItemList(meta.key, values)}
      </Panel>
    </Collapse>
  );

  /** 自定义分类：名称、展示栏位与条目都在这里维护 */
  const renderCustomSectionDetail = (section: CustomSection) => (
    <Collapse defaultActiveKey={[]} ghost>
      <Panel
        key={`${section.id}-panel`}
        header={
          <>
            <span className="item-icon">
              <FileTextTwoTone />
            </span>
            <span className="item-name">
              <Input
                value={section.title}
                bordered={false}
                placeholder={intl.formatMessage({ id: '分类名称' })}
                onChange={e =>
                  updateCustomSection(section.id, { title: e.target.value })
                }
                style={{ padding: 0 }}
              />
            </span>
            <Tag className="module-tag">
              <FormattedMessage id="自定义" />
            </Tag>
            <DeleteFilled
              className="module-delete"
              onClick={() => removeCustomSection(section.id)}
            />
          </>
        }
      >
        <div className="custom-section-setting">
          <span className="setting-label">
            <FormattedMessage id="展示位置" />
          </span>
          <Select
            size="small"
            value={getSectionColumn(props.value, customSectionKey(section.id))}
            onChange={value =>
              updateCustomSection(section.id, { column: value })
            }
            style={{ width: 108 }}
          >
            <Select.Option value="basic">
              <FormattedMessage id="左侧栏" />
            </Select.Option>
            <Select.Option value="main">
              <FormattedMessage id="右侧主栏" />
            </Select.Option>
          </Select>
        </div>
        {renderItemList(
          customSectionKey(section.id),
          section.items || [],
          section.id
        )}
      </Panel>
    </Collapse>
  );

  const editorSection =
    editing && editing.sectionId ? getSection(editing.sectionId) : undefined;
  const editorTitle = editing
    ? editing.sectionId
      ? `${editorSection?.title || ''} · ${intl.formatMessage({ id: '条目' })}`
      : moduleMap[editing.key]?.name
    : '';
  const editorConfig = !editing
    ? []
    : editing.sectionId
    ? CUSTOM_ITEM_FIELDS({ intl })
    : contentOfModule[editing.key] || [];

  const moduleContent = (
    <DndProvider backend={HTML5Backend}>
      <div className="module-list">
        {/* 头像与个人信息是简历头部，位置固定 */}
        {HEADER_SECTION_KEYS.map(key => {
          const meta = moduleMap[key];
          if (!meta) {
            return null;
          }
          return (
            <div className="module-item module-item__fixed" key={key}>
              <span
                className="module-drag-handle module-drag-handle__fixed"
                title={intl.formatMessage({ id: '位置固定' })}
              >
                <HolderOutlined />
              </span>
              <div className="module-body">{renderModuleDetail(meta)}</div>
            </div>
          );
        })}
        <div className="module-list-hint">
          <FormattedMessage
            id={
              singleColumn
                ? '拖动调整顺序，列表顺序就是简历从上到下的顺序'
                : '拖动调整顺序，跨过分界线会切换左右栏'
            }
          />
        </div>
        {moduleOrder.map((key, index) => {
          let content: React.ReactNode = null;
          if (isCustomSectionKey(key)) {
            const section = getSection(parseCustomSectionId(key));
            content = section ? renderCustomSectionDetail(section) : null;
          } else {
            const meta = moduleMap[key];
            if (meta) {
              content = _.endsWith(key, 'List')
                ? renderListModuleDetail(meta, _.get(props.value, key, []))
                : renderModuleDetail(meta);
            }
          }
          return (
            <React.Fragment key={key}>
              {!singleColumn && index === basicKeys.length && (
                <div className="module-boundary">
                  <span>
                    <FormattedMessage id="左栏 / 右栏分界" />
                  </span>
                </div>
              )}
              <SortableModule index={index} move={moveModule}>
                {content}
              </SortableModule>
            </React.Fragment>
          );
        })}
        <Button
          block
          type="dashed"
          icon={<PlusOutlined />}
          onClick={addCustomSection}
          className="btn-add-section"
        >
          <FormattedMessage id="添加自定义分类" />
        </Button>
      </div>
      <AntdDrawer
        title={editorTitle}
        width={450}
        onClose={closeEditor}
        visible={!!editing}
      >
        <FormCreator
          config={editorConfig}
          value={currentContent}
          isList={!!editing?.isList}
          onChange={v => {
            if (editing?.isList) {
              submitListItem(v);
            } else {
              updateContent(v);
            }
          }}
        />
      </AntdDrawer>
    </DndProvider>
  );

  return (
    <>
      <Button
        type="primary"
        onClick={() => setVisible(true)}
        style={props.style}
      >
        <FormattedMessage id="进行配置" />
        <Popover
          content={
            <FormattedMessage id="移动端模式下，只支持预览，不支持配置" />
          }
        >
          <InfoCircleFilled style={{ marginLeft: '4px' }} />
        </Popover>
      </Button>
      <AntdDrawer
        title={
          <Radio.Group
            value={activeTab}
            onChange={e => setActiveTab(e.target.value)}
          >
            <Radio.Button value="template">
              <FormattedMessage id="选择模板" />
            </Radio.Button>
            <Radio.Button value="module">
              <FormattedMessage id="配置简历" />
            </Radio.Button>
          </Radio.Group>
        }
        width={480}
        closable={false}
        onClose={() => setVisible(false)}
        visible={visible}
      >
        {activeTab === 'module' ? (
          moduleContent
        ) : (
          // activeTab === 'template'
          <>
            <ConfigTheme
              {...props.theme}
              onChange={v => props.onThemeChange(v)}
            />
            <Templates
              template={props.template}
              onChange={v => props.onTemplateChange(v)}
            />
          </>
        )}
      </AntdDrawer>
    </>
  );
};
