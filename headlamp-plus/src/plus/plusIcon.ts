/**
 * The Headlamp Plus mark of docs/logo.svg (the plugin's Artifact Hub logo) as a single-colour
 * Iconify icon for the sidebar: the headlamp in currentColor, the lens and the gap around the "+"
 * badge cut out, so it takes the colour of the other sidebar icons in light and dark themes.
 */
const MARK =
  'M 25.506044,20.31088 V 12.794473 L 23.516407,10.196891 V 5.8307426 L 17.132988,3.5371329 V 0 H 8.3730569 V 3.5371329 L 1.9896373,5.8307426 V 10.196891 L 0,12.794473 V 20.31088 L 1.9896373,22.991364 0,29.181347 12.766839,31.999999 25.506044,29.181347 23.516407,22.991364 Z';
const LENS =
  'm 12.766839,22.991364 c 3.525472,0 6.38342,-2.857948 6.38342,-6.38342 0,-3.525471 -2.857948,-6.383419 -6.38342,-6.383419 -3.5254713,0 -6.3834194,2.857948 -6.3834194,6.383419 0,3.525472 2.8579481,6.38342 6.3834194,6.38342 z';

export const plusIcon = {
  body: [
    '<defs>',
    '<mask id="headlamp-plus-mark-mask">',
    '<rect x="-4" y="-2" width="40" height="40" fill="#fff"/>',
    `<path d="${LENS}" fill="#000"/>`,
    '<circle cx="22.3" cy="26.2" r="6.6" fill="#000"/>',
    '</mask>',
    '<mask id="headlamp-plus-badge-mask">',
    '<rect x="-4" y="-2" width="40" height="40" fill="#fff"/>',
    '<path d="M22.3 23.3v5.8M19.4 26.2h5.8" stroke="#000" stroke-width="1.9" stroke-linecap="round"/>',
    '</mask>',
    '</defs>',
    `<path d="${MARK}" fill="currentColor" mask="url(#headlamp-plus-mark-mask)"/>`,
    '<circle cx="22.3" cy="26.2" r="5.3" fill="currentColor" mask="url(#headlamp-plus-badge-mask)"/>',
  ].join(''),
  // A square box around the drawing (x 0–28.9, y 0–32.8), so it fills the slot like other icons.
  left: -2.1,
  top: 0,
  width: 33,
  height: 33,
};
