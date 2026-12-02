import { injectGlobalStyles } from './styles';

describe('global styles', () => {
  it('style the scrollbar with the standard properties only', () => {
    injectGlobalStyles();
    const css = document.head.querySelector('style')?.textContent ?? '';
    // ::-webkit-scrollbar rules make Chromium restyle much of the page on every insert or
    // measurement, which made menu changes stutter.
    expect(css).not.toContain('::-webkit-scrollbar');
    expect(css).toContain('scrollbar-width: thin');
  });
});
