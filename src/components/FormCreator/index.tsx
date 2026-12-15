import React, { useEffect, useState } from 'react';
import { Form, Input, InputNumber, Button, Checkbox, Select } from 'antd';
import { FormItemProps } from 'antd/lib/form';
import _ from 'lodash-es';
import { FormattedMessage } from 'react-intl';
import { ColorPicker } from './ColorPicker';

export type FieldConfig = {
  /** 组件类型 */
  type: string;
  attributeId: string;
  displayName: string;
  formItemProps?: FormItemProps;
  /** 其它和组件本身有关的配置 */
  cfg?: Record<string, any>;
};

type Props = {
  /** 表单配置 */
  config: FieldConfig[];
  /** 表单已配置内容 */
  value: Record<string, any>;
  onChange: (v: Record<string, any>) => void;
  /** 列表型内容 */
  isList: boolean;
};

/**
 * 字段类型到组件的映射。
 * 必须保持引用稳定：如果每次渲染都新建包装组件，React 会卸载重建节点，
 * 输入过程中会丢失焦点。
 */
const FIELD_COMPONENTS: Record<string, React.ComponentType<any>> = {
  checkbox: Checkbox,
  select: Select,
  input: Input,
  number: InputNumber,
  textArea: Input.TextArea,
  'color-picker': ColorPicker,
};

/** 时间字段在表单里是字符串，保存前统一转成数组 */
const TIME_FIELDS = ['edu_time', 'work_time'];

function normalizeTimeFields(values: Record<string, any>) {
  const nextValues = { ...values };
  TIME_FIELDS.forEach(key => {
    const value = nextValues[key];
    if (typeof value === 'string') {
      nextValues[key] = value
        .split(',')
        .map(item => item.trim())
        .filter(Boolean);
    }
  });
  return nextValues;
}

export const FormCreator: React.FC<Props> = props => {
  const { value, config, isList, onChange } = props;
  const [fields, setFields] = useState<{ name: string[]; value: any }[]>([]);

  useEffect(() => {
    setFields(
      Object.keys(value || {}).map(key => ({ name: [key], value: value[key] }))
    );
  }, [value]);

  const formProps = {
    [isList ? 'onFinish' : 'onValuesChange']: (values: Record<string, any>) =>
      onChange(normalizeTimeFields(values)),
  };

  return (
    <div>
      <Form
        labelCol={{ span: 6 }}
        initialValues={value}
        fields={fields}
        {...formProps}
      >
        {_.map(config, c => {
          const Field = FIELD_COMPONENTS[c.type] || Input;
          return (
            <Form.Item
              key={c.attributeId}
              label={c.displayName}
              wrapperCol={c.displayName ? { span: 18 } : { span: 24 }}
              name={c.attributeId}
              {...(c.formItemProps || {})}
            >
              {/* 值由 Form.Item 统一注入，避免与 value 形成双受控 */}
              <Field {...(c.cfg || {})} />
            </Form.Item>
          );
        })}
        {isList && (
          <Form.Item wrapperCol={{ offset: 6 }}>
            <Button type="primary" htmlType="submit">
              <FormattedMessage id="提交" />
            </Button>
          </Form.Item>
        )}
      </Form>
    </div>
  );
};
