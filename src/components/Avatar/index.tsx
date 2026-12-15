import React from 'react';
import cx from 'classnames';
import { Avatar as AntdAvatar } from 'antd';
import type { AvatarProps } from 'antd/lib/avatar';
import './index.less';

type Props = {
  avatarSrc?: string;
  className?: string;
  shape?: AvatarProps['shape'];
  size?: AvatarProps['size'];
};

export const Avatar: React.FC<Props> = ({
  avatarSrc,
  className,
  shape = 'circle',
  size = 'default',
}) => (
  <div className={cx('avatar', { 'avatar-hidden': !avatarSrc })}>
    {avatarSrc ? (
      <AntdAvatar
        className={className}
        src={avatarSrc}
        shape={shape}
        size={size}
      />
    ) : (
      <span className="avatar-upload-tip">头像地址为空</span>
    )}
  </div>
);
