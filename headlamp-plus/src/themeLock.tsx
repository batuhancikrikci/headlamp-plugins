import { useTheme } from '@mui/material/styles';
import { useEffect } from 'react';
import { useStore } from 'react-redux';
import {
  HIDDEN_ATTR,
  MODE_ATTR,
  PLUGIN_NAME,
  PLUGIN_THEMES,
  PRIMARY_VAR,
  statusVar,
  THEME_DARK,
  THEME_LIGHT,
} from './config';
import { softChip, STATUSES } from './statusColors';
import { darkTheme, lightTheme } from './themes';

const THEME_STORAGE_KEY = 'headlampThemePreference';
/** Headlamp paints with this cached theme until plugins have registered theirs. */
const THEME_CACHE_KEY = 'cached-current-theme';
/**
 * The pair Headlamp 0.47 switches between: the theme button in the sidebar and "Follow system
 * appearance" take these, and without them Headlamp's own Light and Dark.
 */
const PREFERRED_THEME_KEYS = {
  headlampPreferredLightTheme: THEME_LIGHT,
  headlampPreferredDarkTheme: THEME_DARK,
};
/** More corrections than this within the window means another plugin is fighting over the theme. */
const FUSE_LIMIT = 5;
const FUSE_WINDOW_MS = 2000;

const pluginThemeNames = new Set(PLUGIN_THEMES.map(name => name.toLowerCase()));

/** The plugin theme matching the OS/browser colour scheme. */
export function preferredTheme(): string {
  const prefersDark =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? THEME_DARK : THEME_LIGHT;
}

/**
 * Stores a plugin theme (the OS preference on first run) so the next start paints with it,
 * and makes the plugin themes the pair Headlamp switches between.
 */
export function persistTheme(): void {
  try {
    let name = localStorage.getItem(THEME_STORAGE_KEY) ?? '';
    if (!PLUGIN_THEMES.includes(name)) {
      name = preferredTheme();
      localStorage.setItem(THEME_STORAGE_KEY, name);
    }
    for (const [key, theme] of Object.entries(PREFERRED_THEME_KEYS)) {
      localStorage.setItem(key, theme);
    }
    localStorage.setItem(
      THEME_CACHE_KEY,
      JSON.stringify(name === THEME_DARK ? darkTheme : lightTheme)
    );
  } catch {
    // Storage unavailable: the store guard still switches the theme.
  }
}

/** Theme cards in Settings are `role="button"` boxes labelled by their last child. */
function isPluginThemeCard(card: Element): boolean {
  const label = card.lastElementChild?.textContent?.trim().toLowerCase() ?? '';
  return pluginThemeNames.has(label);
}

/**
 * Hides every card except the plugin's in the Settings theme grid, so built-in themes and themes
 * of other plugins cannot be picked. Only grids that contain a plugin theme card are touched.
 */
export function hideForeignThemeCards(root: ParentNode = document): void {
  const grids = new Set<Element>();
  root.querySelectorAll('[role="button"]').forEach(card => {
    if (card.parentElement && isPluginThemeCard(card)) grids.add(card.parentElement);
  });
  grids.forEach(grid =>
    Array.from(grid.children).forEach(card => {
      if (card.getAttribute('role') === 'button' && !isPluginThemeCard(card)) {
        card.setAttribute(HIDDEN_ATTR, '');
      }
    })
  );
}

/**
 * Leaves only the plugin themes in the "Preferred Light mode" and "Preferred Dark mode" menus of
 * Settings (Headlamp 0.47). Menus that do not offer a plugin theme are not touched.
 */
export function hideForeignThemeOptions(root: ParentNode = document): void {
  root.querySelectorAll('[role="listbox"]').forEach(menu => {
    const options = Array.from(menu.querySelectorAll('[role="option"][data-value]'));
    const isOwn = (option: Element) =>
      PLUGIN_THEMES.includes(option.getAttribute('data-value') ?? '');
    if (!options.some(isOwn)) return;
    options.filter(o => !isOwn(o)).forEach(o => o.setAttribute(HIDDEN_ATTR, ''));
  });
}

interface ThemeState {
  theme?: { name?: string };
}

interface ThemeStore {
  getState(): ThemeState;
  dispatch(action: { type: string; payload: unknown }): unknown;
}

/**
 * Returns a store listener that switches any non-plugin theme back to a plugin theme. A fuse stops
 * it when another plugin keeps switching the theme too, instead of looping forever.
 */
export function createThemeEnforcer(store: ThemeStore): () => void {
  let corrections: number[] = [];
  let blown = false;

  return () => {
    const name = store.getState().theme?.name;
    if (blown || name === undefined || PLUGIN_THEMES.includes(name)) return;

    const now = Date.now();
    corrections = corrections.filter(time => now - time < FUSE_WINDOW_MS);
    if (corrections.length >= FUSE_LIMIT) {
      blown = true;
      console.warn(
        `[${PLUGIN_NAME}] Another plugin keeps changing the theme; theme lock disabled for this session.`
      );
      return;
    }
    corrections.push(now);
    store.dispatch({ type: 'theme/setTheme', payload: preferredTheme() });
  };
}

/**
 * Renders nothing; registered as an app bar action so it runs inside Headlamp's store and MUI
 * theme. Keeps a plugin theme active and exposes the theme's colour scheme to global CSS.
 */
export function ThemeLock() {
  const store = useStore<ThemeState>();
  const palette = useTheme().palette;
  const { mode, primary } = palette;
  const surface = palette.background.paper;
  const statusMains = STATUSES.map(s => palette[s].main).join(' ');

  useEffect(() => {
    const enforce = createThemeEnforcer(store);
    enforce();
    return store.subscribe(enforce);
  }, [store]);

  useEffect(() => {
    const root = document.documentElement;
    root.style.colorScheme = mode;
    root.setAttribute(MODE_ATTR, mode);
    root.style.setProperty(PRIMARY_VAR, primary.main);
    // Soft status chips: text and tint from the theme's own status colours.
    for (const status of STATUSES) {
      const chip = softChip(palette[status].main, surface, mode);
      root.style.setProperty(statusVar(status, 'text'), chip.text);
      root.style.setProperty(statusVar(status, 'bg'), chip.background);
    }
    // palette is read through the values listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, primary.main, surface, statusMains]);

  return null;
}
