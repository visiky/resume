const HEX_COLOR = /^#([\da-f]{3}|[\da-f]{6})$/i;

function parseHex(value: string): [number, number, number] | undefined {
  const match = value.match(HEX_COLOR);
  if (!match) return undefined;
  const hex = match[1].length === 3
    ? match[1].split('').map(channel => channel + channel).join('')
    : match[1];
  return [Number.parseInt(hex.slice(0, 2), 16), Number.parseInt(hex.slice(2, 4), 16), Number.parseInt(hex.slice(4, 6), 16)];
}

function luminance([red, green, blue]: [number, number, number]) {
  const channel = (value: number) => {
    const normalized = value / 255;
    return normalized <= 0.03928 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
}

function contrastWithWhite(rgb: [number, number, number]) {
  return 1.05 / (luminance(rgb) + 0.05);
}

function toHex(rgb: [number, number, number]) {
  return `#${rgb.map(channel => Math.max(0, Math.min(255, Math.round(channel))).toString(16).padStart(2, '0')).join('')}`;
}

/**
 * Returns an accent that remains readable both as colored text on white and
 * as a background with white text. The saved theme value is left untouched.
 */
export function readableAccent(value: string, minimumContrast = 4.5) {
  const original = parseHex(value);
  if (!original || contrastWithWhite(original) >= minimumContrast) return value;
  let low = 0;
  let high = 1;
  for (let iteration = 0; iteration < 20; iteration++) {
    const amount = (low + high) / 2;
    const candidate: [number, number, number] = original.map(channel => channel * (1 - amount)) as [number, number, number];
    if (contrastWithWhite(candidate) >= minimumContrast) high = amount;
    else low = amount;
  }
  return toHex(original.map(channel => channel * (1 - high)) as [number, number, number]);
}
