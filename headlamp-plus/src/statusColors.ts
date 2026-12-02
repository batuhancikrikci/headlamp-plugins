/**
 * Colours of the soft status chips, derived from the active theme's own status colours: a light
 * tint of the colour behind it, and the colour itself as text, darkened (light theme) or lightened
 * (dark theme) only as far as needed to read at 4.5:1 on that tint.
 */
import { alpha, darken, getContrastRatio, lighten } from '@mui/material/styles';

export const STATUSES = ['success', 'error', 'warning', 'info'] as const;
export type Status = (typeof STATUSES)[number];

/** Opacity of the tint behind the text. */
export const TINT = { light: 0.12, dark: 0.16 } as const;
export const MIN_CONTRAST = 4.5;

function channels(color: string): number[] {
  const hex = color.replace('#', '');
  if (/^[0-9a-f]{6}$/i.test(hex)) return [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16));
  if (/^[0-9a-f]{3}$/i.test(hex)) return [...hex].map(c => parseInt(c + c, 16));
  const nums = color.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  return nums.slice(0, 3);
}

/** Any hex or rgb() colour as "rgb(r, g, b)"; MUI's helpers do not read "rgb(r g b)". */
export function normalize(color: string): string {
  return `rgb(${channels(color).join(', ')})`;
}

/** The colour at the given opacity over an opaque surface, as an opaque rgb() colour. */
export function overSurface(color: string, opacity: number, surface: string): string {
  const fg = channels(color);
  const bg = channels(surface);
  const mixed = fg.map((c, i) => Math.round(opacity * c + (1 - opacity) * bg[i]));
  return `rgb(${mixed.join(', ')})`;
}

/** Text and background of a soft chip in the given status colour. */
export function softChip(
  main: string,
  surface: string,
  mode: 'light' | 'dark'
): { text: string; background: string } {
  const tint = TINT[mode];
  const base = normalize(main);
  const behind = overSurface(base, tint, surface);
  let text = base;
  for (let step = 0; step < 20 && getContrastRatio(text, behind) < MIN_CONTRAST; step++) {
    text = mode === 'dark' ? lighten(text, 0.1) : darken(text, 0.1);
  }
  return { text, background: alpha(base, tint) };
}
