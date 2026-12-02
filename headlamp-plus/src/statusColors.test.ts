import { getContrastRatio } from '@mui/material/styles';
import { MIN_CONTRAST, overSurface, softChip, TINT } from './statusColors';

// Status colours of Headlamp's stock light and dark themes (0.45.0) and MUI's info defaults.
const LIGHT = { success: '#2e7d32', error: '#c62828', warning: 'rgb(196, 69, 0)', info: '#0288d1' };
const DARK = { success: '#e8f5e9', error: '#c62828', warning: 'rgb(255 181 104)', info: '#29b6f6' };

describe('softChip', () => {
  it('keeps a colour that already reads on its tint', () => {
    expect(softChip('#c62828', '#ffffff', 'light').text).toBe('rgb(198, 40, 40)');
  });

  it('reads rgb() colours written with spaces, as Headlamp writes some', () => {
    expect(softChip('rgb(255 181 104)', '#313131', 'dark').background).toBe(
      'rgba(255, 181, 104, 0.16)'
    );
  });

  it('reads short hex colours', () => {
    expect(overSurface('#fff', 1, '#000')).toBe('rgb(255, 255, 255)');
  });

  it('reads at 4.5:1 or more for every stock status colour, in both themes', () => {
    for (const [mode, colors, surface] of [
      ['light', LIGHT, '#ffffff'],
      ['dark', DARK, '#313131'],
    ] as const) {
      for (const main of Object.values(colors)) {
        const { text } = softChip(main, surface, mode);
        const behind = overSurface(main, TINT[mode], surface);
        expect(getContrastRatio(text, behind)).toBeGreaterThanOrEqual(MIN_CONTRAST);
      }
    }
  });

  it('only darkens in light and lightens in dark', () => {
    expect(softChip('#0288d1', '#ffffff', 'light').text).not.toBe('rgb(2, 136, 209)');
    expect(softChip('#c62828', '#313131', 'dark').text).not.toBe('rgb(198, 40, 40)');
  });
});
