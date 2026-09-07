export const MAX_SHARE_DATA_AVATAR_LENGTH = 4_000;

const AVATAR_SIDES = [256, 192, 160, 128, 96, 80, 64, 48, 32];
const JPEG_QUALITIES = [0.82, 0.7, 0.58];

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('图片无法读取'));
    image.src = url;
  });
}

export async function optimizeAvatar(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const longestSide = Math.max(image.naturalWidth, image.naturalHeight);
    if (!longestSide) throw new Error('图片尺寸无效');

    for (const side of AVATAR_SIDES) {
      const scale = Math.min(1, side / longestSide);
      const width = Math.max(1, Math.round(image.naturalWidth * scale));
      const height = Math.max(1, Math.round(image.naturalHeight * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('浏览器不支持图片处理');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);

      for (const quality of JPEG_QUALITIES) {
        const data = canvas.toDataURL('image/jpeg', quality);
        if (data.length <= MAX_SHARE_DATA_AVATAR_LENGTH) return data;
      }
    }
    throw new Error('图片无法压缩到可分享的大小');
  } finally {
    URL.revokeObjectURL(url);
  }
}
