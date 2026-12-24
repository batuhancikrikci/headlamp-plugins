import {
  darkTheme as stockDark,
  lightTheme as stockLight,
} from '@kinvolk/headlamp-plugin/lib/components/App/defaultAppThemes';
import { THEME_DARK, THEME_LIGHT } from './config';
import { darkTheme, lightTheme } from './themes';

describe('themes', () => {
  it('match Headlamp stock themes apart from the name and the 8px corners', () => {
    expect(lightTheme).toEqual({ ...stockLight, name: THEME_LIGHT, base: 'light', radius: 8 });
    // Added to the stock dark theme in Headlamp 0.46.
    expect(darkTheme).toEqual({
      secondaryContrastText: '#faf9f8',
      ...stockDark,
      name: THEME_DARK,
      radius: 8,
    });
  });
});
