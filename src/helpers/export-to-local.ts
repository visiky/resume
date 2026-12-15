/**
 * 导出数据为本地 JSON 文件
 * 显式补全 .json 后缀，并在下载后释放 object URL，避免内存泄漏
 */
export const exportDataToLocal = (
  data: string | object,
  fileName: string
): void => {
  const content = typeof data === 'string' ? data : JSON.stringify(data);
  const name = fileName.endsWith('.json') ? fileName : `${fileName}.json`;

  const url = URL.createObjectURL(
    new Blob([content], { type: 'application/json' })
  );
  const link = document.createElement('a');
  link.download = name;
  link.href = url;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
