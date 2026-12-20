import { json, ToolDefinition, ToolError } from './contracts';

type Channels = [number, number, number, number];
const invalid = () => new ToolError(['Usa #6366F1, rgb(99, 102, 241), hsl(239, 84%, 67%) o hsv(239, 59%, 95%).',
  'Use #6366F1, rgb(99, 102, 241), hsl(239, 84%, 67%) or hsv(239, 59%, 95%).']);

function channel(text: string, max: number, allowPercent = true) {
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)%?$/.test(text)) throw invalid();
  const percent = text.endsWith('%');
  const value = Number(percent ? text.slice(0, -1) : text);
  if ((percent && !allowPercent) || value < 0 || value > (percent ? 100 : max)) throw invalid();
  return percent ? (value / 100) * max : value;
}

function parseColor(raw: string): Channels {
  const value = raw.trim().toLowerCase();
  const hex = /^#?([a-f0-9]{3}|[a-f0-9]{4}|[a-f0-9]{6}|[a-f0-9]{8})$/.exec(value)?.[1];
  if (hex) {
    const expanded = hex.length <= 4 ? Array.from(hex, char => char.repeat(2)).join('') : hex;
    const [red, green, blue, alpha = 255] = expanded.match(/../g)!.map(pair => parseInt(pair, 16));
    return [red, green, blue, alpha / 255];
  }
  const match = /^(rgba?|hsla?|hsva?)\(([^()]+)\)$/.exec(value);
  if (!match) throw invalid();
  const [, format, args] = match;
  const list = args.trim().split(/\s*[,/]\s*|\s+/);
  if (list.length < 3 || list.length > 4 || (format.endsWith('a') && list.length !== 4)) throw invalid();
  const [first, second, third, opacity = '1'] = list;
  const alpha = channel(opacity, 1);
  if (format.startsWith('rgb')) return [channel(first, 255), channel(second, 255), channel(third, 255), alpha];
  const angle = first.replace(/deg$/, '');
  if (!/^[+-]?(?:\d+(?:\.\d+)?|\.\d+)$/.test(angle) || !second.endsWith('%') || !third.endsWith('%')) throw invalid();
  const hue = ((Number(angle) % 360 + 360) % 360) / 60;
  if (!Number.isFinite(hue)) throw invalid();
  const saturation = channel(second, 1);
  const light = channel(third, 1);
  const hsl = format.startsWith('hsl');
  const chroma = (hsl ? 1 - Math.abs(2 * light - 1) : light) * saturation;
  const x = chroma * (1 - Math.abs(hue % 2 - 1));
  const offset = light - (hsl ? chroma / 2 : chroma);
  const [r, g, b] = [[chroma, x, 0], [x, chroma, 0], [0, chroma, x], [0, x, chroma], [x, 0, chroma], [chroma, 0, x]][Math.floor(hue)];
  return [(r + offset) * 255, (g + offset) * 255, (b + offset) * 255, alpha];
}

export function convertColor(input: string) {
  const [red, green, blue, alpha] = parseColor(input);
  const [r, g, b] = [red, green, blue].map(value => value / 255);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const chroma = max - min;
  const light = (max + min) / 2;
  const hue = chroma ? (max === r ? (g - b) / chroma : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4) : 0;
  const h = Math.round((hue * 60 + 360) % 360 * 100) / 100 % 360;
  const percent = (value: number) => Math.round(value * 10000) / 100 + '%';
  const channels = [red, green, blue].map(value => Math.round(Math.min(255, Math.max(value, 0))));
  const opacity = Math.round(alpha * 10000) / 10000;
  const hex = '#' + [...channels, ...(alpha < 1 ? [Math.round(alpha * 255)] : [])]
    .map(value => value.toString(16).padStart(2, '0')).join('').toUpperCase();
  return {
    hex, rgb: `rgb(${channels.join(', ')})`, rgba: `rgba(${channels.join(', ')}, ${opacity})`,
    hsl: `hsl(${h}, ${percent(chroma ? chroma / (1 - Math.abs(2 * light - 1)) : 0)}, ${percent(light)})`,
    hsv: `hsv(${h}, ${percent(max ? chroma / max : 0)}, ${percent(max)})`,
  };
}

export const designTools: Record<string, ToolDefinition> = {
  color: {
    example: '#6366F1', filename: 'color.json', action: ['Convertir color', 'Convert color'],
    note: ['Admite HEX de 3, 4, 6 u 8 dígitos, RGB(A), HSL(A) y HSV(A). El canal alfa se muestra en HEX y RGBA.',
      'Supports 3-, 4-, 6- and 8-digit HEX, RGB(A), HSL(A) and HSV(A). Alpha is shown in HEX and RGBA.'],
    run: ({ input }) => {
      const color = convertColor(input);
      return { text: json(color), color: color.hex };
    },
  },
};
