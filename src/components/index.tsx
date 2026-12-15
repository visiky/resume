import React, { useCallback, useState, useEffect, useRef } from 'react';
import { Button, Affix, Upload, Spin, message, Alert, Modal } from 'antd';
import type { RcFile } from 'antd/lib/upload';
import _ from 'lodash-es';
import qs from 'query-string';
import jsonUrl from 'json-url';
import { FormattedMessage, useIntl } from 'react-intl';
import { getLanguage } from '@/i18n';
import { useModeSwitcher } from '@/hooks/useModeSwitcher';
import { getDefaultTitleNameMap } from '@/data/constant';
import { getSearchObj } from '@/helpers/location';
import { customAssign } from '@/helpers/customAssign';
import { mergeLocaleConfig } from '@/helpers/merge-locale';
import { copyToClipboard } from '@/helpers/clipboard';
import { getDevice } from '@/helpers/detect-device';
import { exportDataToLocal } from '@/helpers/export-to-local';
import { getConfig, saveToLocalStorage } from '@/helpers/store-to-local';
import { fetchResume } from '@/helpers/fetch-resume';
import { Drawer } from './Drawer';
import { Resume } from './Resume';
import type { ResumeConfig, ThemeConfig } from './types';

import './index.less';

const codec = jsonUrl('lzma');

export const Page: React.FC = () => {
  const lang = getLanguage();
  const intl = useIntl();
  const user = getSearchObj().user || 'visiky';

  const [, mode, changeMode] = useModeSwitcher({});

  const originalConfig = useRef<ResumeConfig>();
  const query = getSearchObj();
  const [config, setConfig] = useState<ResumeConfig>();
  const [loading, updateLoading] = useState<boolean>(true);
  const [theme, setTheme] = useState<ThemeConfig>({
    color: '#2f5785',
    tagColor: '#8bc34a',
  });

  useEffect(() => {
    const {
      pathname,
      hash: currentHash,
      search: currentSearch,
    } = window.location;
    const hash = currentHash === '#/' ? '' : currentHash;
    const searchObj = qs.parse(currentSearch);
    if (!searchObj.template) {
      const search = qs.stringify({
        template: config?.template || 'template1',
        ...qs.parse(currentSearch),
      });
      window.location.href = `${pathname}?${search}${hash}`;
    }
  }, [config]);

  const updateTemplate = (value: string) => {
    const {
      pathname,
      hash: currentHash,
      search: currentSearch,
    } = window.location;
    const hash = currentHash === '#/' ? '' : currentHash;
    const search = qs.stringify({
      ...qs.parse(currentSearch),
      template: value,
    });

    window.location.href = `${pathname}?${search}${hash}`;
  };

  const changeConfig = (v: Partial<ResumeConfig>) => {
    setConfig(
      _.assign({}, { titleNameMap: getDefaultTitleNameMap({ intl }) }, v)
    );
  };

  useEffect(() => {
    const currentUser = (query.user || '') as string;
    const branch = (query.branch || 'master') as string;
    const currentMode = query.mode;

    function store(data: ResumeConfig) {
      originalConfig.current = data;
      // 统一在这里按当前语言展开 locales，避免多处重复合并
      changeConfig(mergeLocaleConfig(data, lang));
      updateLoading(false);
    }

    if (!currentMode) {
      const link = `https://github.com/${currentUser}/${currentUser}/tree/${branch}`;
      fetchResume(branch, currentUser)
        .then(data => store(data))
        .catch(() => {
          // 失败时结束 loading，避免页面一直停留在加载态
          updateLoading(false);
          Modal.info({
            title: <FormattedMessage id="获取简历信息失败" />,
            content: (
              <div>
                请检查用户名 {currentUser} 是否正确或者简历信息是否在
                <a href={link} target="_blank">{`${link}/resume.json`}</a>下
              </div>
            ),
            okText: <FormattedMessage id="进入在线编辑" />,
            onOk: () => {
              changeMode('edit');
            },
          });
        });
    } else {
      if (query.data) {
        codec
          .decompress(query.data)
          .then(data => {
            store(JSON.parse(data));
          })
          .catch(() => {
            updateLoading(false);
            message.error(intl.formatMessage({ id: '分享链接已失效，请重新生成' }));
          });
      } else {
        getConfig(lang, branch, currentUser)
          .then(data => {
            store(data);
          })
          .catch(() => {
            updateLoading(false);
          });
      }
    }
  }, [lang, query.user, query.branch, query.data]);

  const onConfigChange = useCallback(
    (v: Partial<ResumeConfig>) => {
      const newC = _.assign({}, config, v);
      changeConfig(newC);
      saveToLocalStorage(query.user as string, newC);
    },
    [config, query.user]
  );

  const onThemeChange = useCallback(
    (v: Partial<ThemeConfig>) => {
      setTheme(_.assign({}, theme, v));
    },
    [theme]
  );

  useEffect(() => {
    if (getDevice() === 'mobile') {
      message.info(
        intl.formatMessage({ id: '移动端只提供查看功能，在线制作请前往 PC 端' })
      );
    }
  }, []);

  const [box, setBox] = useState({ width: 0, height: 0, left: 0 });

  useEffect(() => {
    const targetNode = document.querySelector(
      '.resume-content'
    ) as HTMLElement | null;
    if (!targetNode) return;

    const updateBox = () => {
      const rect = targetNode.getBoundingClientRect();
      setBox(prev =>
        prev.width === rect.width &&
        prev.height === rect.height &&
        prev.left === rect.left
          ? prev
          : rect
      );
    };
    updateBox();

    // 尺寸变化用 ResizeObserver 监听，替代原先的 1s 轮询
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(updateBox)
        : null;
    resizeObserver?.observe(targetNode);

    // 子节点增删（切模板、展开模块）时尺寸同样会变
    const mutationObserver = new MutationObserver(updateBox);
    mutationObserver.observe(targetNode, {
      childList: true,
      subtree: true,
      attributes: true,
    });

    return () => {
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
    };
    // config 变化后简历节点才真正渲染，需要重新绑定监听
  }, [config, query.template]);

  const importConfig = (file: RcFile) => {
    if (window.FileReader) {
      const reader = new FileReader();
      reader.onload = () => {
        try {
          if (reader.result) {
            const newConfig = JSON.parse(
              reader.result as string
            ) as ResumeConfig & { theme?: Partial<ThemeConfig> };
            if (newConfig.theme) {
              onThemeChange(newConfig.theme);
            }
            onConfigChange(_.omit(newConfig, 'theme'));
          }
          message.success(intl.formatMessage({ id: '上传配置已应用' }));
        } catch (err) {
          message.error(intl.formatMessage({ id: '上传文件有误，请重新上传' }));
        }
      };
      reader.readAsText(file);
    } else {
      message.error(
        intl.formatMessage({
          id: '您当前浏览器不支持 FileReader，建议使用谷歌浏览器',
        })
      );
    }
    return false;
  };

  function getConfigJson() {
    let fullConfig = config;
    if (lang !== 'zh-CN') {
      fullConfig = customAssign({}, originalConfig?.current, {
        locales: { [lang]: config },
      });
    }
    return JSON.stringify({ ...fullConfig, theme });
  }

  const copyConfig = () => {
    copyToClipboard(getConfigJson());
  };

  const exportConfig = () => {
    exportDataToLocal(getConfigJson(), `${user}'s resume info`);
  };

  const handleSharing = () => {
    const fullConfig = getConfigJson();
    codec
      .compress(fullConfig)
      .then(data => {
        const url = new URL(window.location.href);
        url.searchParams.set('data', data);
        copyToClipboard(url.toString());
      })
      .catch(() => {
        message.error(intl.formatMessage({ id: '生成分享链接失败' }));
      });
  };

  return (
    <React.Fragment>
      <Spin spinning={loading}>
        {mode === 'edit' && (
          <Alert
            showIcon={false}
            message={
              <span>
                {intl.formatMessage({
                  id: `编辑之后，请及时存储个人信息到个人仓库中。`,
                })}
                <span>
                  <span style={{ marginRight: '4px' }}>
                    👉 {!query.user && intl.formatMessage({ id: '参考：' })}
                  </span>
                  <span
                    style={{
                      color: `var(--primary-color, #1890ff)`,
                      cursor: 'pointer',
                    }}
                    onClick={() => {
                      const user = query.user || 'visiky';
                      window.open(`https://github.com/${user}/${user}`);
                    }}
                  >
                    {`${query.user || 'visiky'}'s resumeInfo`}
                  </span>
                  <span>
                    {`（https://github.com/${query.user || 'visiky'}/${
                      query.user || 'visiky'
                    }/blob/${query.branch || 'master'}/resume.json）`}
                  </span>
                </span>
              </span>
            }
            banner
            closable
          />
        )}
        <div className="page">
          {config && (
            <Resume
              value={config}
              theme={theme}
              template={query.template || 'template1'}
            />
          )}
          {mode === 'edit' && (
            <React.Fragment>
              <Affix offsetTop={0}>
                <Button.Group className="btn-group">
                  <Drawer
                    value={config}
                    onValueChange={onConfigChange}
                    theme={theme}
                    onThemeChange={onThemeChange}
                    // @ts-ignore
                    template={query.template || 'template1'}
                    onTemplateChange={updateTemplate}
                  />
                  <Button type="primary" onClick={copyConfig}>
                    <FormattedMessage id="复制配置" />
                  </Button>
                  <Button type="primary" onClick={exportConfig}>
                    <FormattedMessage id="保存简历" />
                  </Button>
                  <Upload
                    accept=".json"
                    showUploadList={false}
                    beforeUpload={importConfig}
                  >
                    <Button className="btn-upload">
                      <FormattedMessage id="导入配置" />
                    </Button>
                  </Upload>
                  <Button type="primary" onClick={() => window.print()}>
                    <FormattedMessage id="下载 PDF" />
                  </Button>
                  <Button type="primary" onClick={handleSharing}>
                    <FormattedMessage id="分享" />
                  </Button>
                </Button.Group>
              </Affix>
              <div
                className="box-size-info"
                style={{
                  top: `${box.height + 4}px`,
                  left: `${box.width + box.left}px`,
                }}
              >
                ({box.width}, {box.height})
              </div>
            </React.Fragment>
          )}
        </div>
      </Spin>
    </React.Fragment>
  );
};

export default Page;
