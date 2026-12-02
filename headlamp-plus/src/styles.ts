import { HIDDEN_ATTR, MODE_ATTR, PLUGIN_NAME, PRIMARY_VAR, statusVar } from './config';
import { STATUSES } from './statusColors';

const STYLE_ID = `${PLUGIN_NAME}-styles`;
const DARK = `html[${MODE_ATTR}="dark"]`;
/** Neutral hairlines, the same in every theme of a mode; strong for outlined buttons. */
const HAIRLINE = { light: 'rgba(0, 0, 0, 0.08)', dark: 'rgba(255, 255, 255, 0.08)' };
const STRONG = { light: 'rgba(0, 0, 0, 0.23)', dark: 'rgba(255, 255, 255, 0.24)' };

/** Filled status chips as a tint of the theme's status colour with that colour as text. */
function softChips(): string {
  return STATUSES.map(status => {
    const name = status[0].toUpperCase() + status.slice(1);
    return `  .MuiChip-filled${name} {
    background-color: var(${statusVar(status, 'bg')}) !important;
    color: var(${statusVar(status, 'text')}) !important;
  }
  .MuiChip-filled${name} .MuiChip-icon, .MuiChip-filled${name} .MuiChip-deleteIcon {
    color: inherit !important;
  }`;
  }).join('\n');
}

// Style-only refinements on top of Headlamp's own look; PRIMARY_VAR is set by ThemeLock.
const css = `
  body {
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  /* Thin, neutral scrollbar that reads on light and dark. The standard properties are used:
     WebKit scrollbar pseudo-elements make Chromium restyle much of the page whenever elements are
     added or measured, which made menu changes stutter on large pages. */
  * { scrollbar-width: thin; }
  :root { scrollbar-color: rgba(128, 128, 128, 0.45) transparent; }

  ::selection {
    background: color-mix(in srgb, var(${PRIMARY_VAR}, Highlight) 25%, transparent);
    color: inherit;
  }

  /* Keyboard focus for clickable boxes without MUI's own focus ring (e.g. theme cards). */
  [role="button"]:not(.MuiButtonBase-root):focus-visible {
    outline: 2px solid var(${PRIMARY_VAR}, Highlight);
    outline-offset: 2px;
  }

  /* Keep "Custom Resources" (and its submenu) last in the sidebar, below plugin entries, which
     Headlamp appends after it. Each item is a link <li> followed by a submenu <li>; only the
     top-level list is reordered, with CSS order so React's DOM stays untouched. */
  .MuiDrawer-paper ul.MuiList-root:not(li ul):has(> li > a[href*="/crds"]) {
    display: flex;
    flex-direction: column;
  }
  .MuiDrawer-paper ul.MuiList-root:not(li ul) > li:has(> a[href*="/crds"]),
  .MuiDrawer-paper ul.MuiList-root:not(li ul) > li:has(> a[href*="/crds"]) + li:not(:has(> a)) {
    order: 1;
  }

  /* --- Modern look (the theme's colours are kept) --- */

  /* Hairline borders on cards, tables and the app bar. Menus and popovers keep the theme's
     stronger divider, so they stand out from the cards. */
  .MuiPaper-outlined:not(.MuiPopover-paper) { border-color: ${HAIRLINE.light} !important; }
  ${DARK} .MuiPaper-outlined:not(.MuiPopover-paper) { border-color: ${HAIRLINE.dark} !important; }
  .MuiAppBar-root { border-bottom: 1px solid ${
    HAIRLINE.light
  } !important; box-shadow: none !important; }
  ${DARK} .MuiAppBar-root { border-bottom-color: ${HAIRLINE.dark} !important; }

  /* Softer corners: 8px from the theme for buttons and fields, 12px for cards and dialogs.
     Accordions are left out: MUI rounds only the first and last of a stack. */
  main .MuiPaper-outlined.MuiPaper-rounded:not(.MuiAccordion-root),
  .MuiCard-root,
  .MuiDialog-paper {
    border-radius: 12px !important;
  }

  /* Equal-width digits keep numbers aligned in tables and counters. */
  body { font-variant-numeric: tabular-nums; }

  /* The selected top-level sidebar item is an inset pill in the theme's own colours. Submenu
     items keep Headlamp's bar; icon-only items keep their full width. */
  .MuiDrawer-paper ul.MuiList-root:not(li ul) > li > .MuiListItemButton-root:not([aria-label]) {
    margin-inline: 8px !important;
  }
  .MuiDrawer-paper ul.MuiList-root:not(li ul) > li > .Mui-selected {
    box-shadow: none !important;
  }

  /* A visible focus ring in the theme's primary colour for keyboard navigation (not shown on
     mouse clicks). */
  .MuiButtonBase-root.Mui-focusVisible,
  a:focus-visible,
  [role="tab"]:focus-visible {
    outline: 2px solid var(${PRIMARY_VAR}, Highlight) !important;
    outline-offset: 2px;
  }

  /* Tables keep Headlamp's header; rows get a light hover with a short transition. */
  .MuiTableBody-root > .MuiTableRow-root:hover > td { background-color: rgba(0, 0, 0, 0.03) !important; }
  ${DARK} .MuiTableBody-root > .MuiTableRow-root:hover > td {
    background-color: rgba(255, 255, 255, 0.04) !important;
  }
  @media (prefers-reduced-motion: no-preference) {
    .MuiTableRow-root > td { transition: background-color 120ms ease; }
  }

  /* Outlined buttons get a neutral border, so the filled button is the one main action; the
     border takes the text colour on hover. */
  .MuiButton-outlinedPrimary:not(.Mui-disabled) { border-color: ${STRONG.light} !important; }
  ${DARK} .MuiButton-outlinedPrimary:not(.Mui-disabled) { border-color: ${STRONG.dark} !important; }
  .MuiButton-outlinedPrimary:not(.Mui-disabled):hover { border-color: currentColor !important; }

  /* Soft status chips (at least 4.5:1, see statusColors.ts). */
${softChips()}

  /* --- UI restrictions --- */
  [${HIDDEN_ATTR}] { display: none !important; }

  /* Language selector (Settings > General and anywhere else LocaleSelect is used). */
  dt:has(+ dd [aria-label="Select locale"]),
  dd:has([aria-label="Select locale"]),
  .MuiFormControl-root:has([aria-label="Select locale"]) {
    display: none !important;
  }
`;

export function injectGlobalStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = css;
  document.head.appendChild(style);
}
