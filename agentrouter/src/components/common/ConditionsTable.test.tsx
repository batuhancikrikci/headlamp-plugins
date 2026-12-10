import { createTheme, ThemeProvider } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';

// Resource classes extend Headlamp's KubeObject, which only resolves inside Headlamp; the table
// does not use them.
vi.mock('../../resources/external', () => ({}));

import { ConditionsTable } from './SharedComponents';

// Headlamp's NameValueTable and StatusLabel are rendered as they are; the theme only adds the
// table colours Headlamp's themes define.
const theme = createTheme({ palette: { tables: { head: { borderColor: '#ccc' } } } as object });

describe('ConditionsTable', () => {
  it('wraps a long condition inside the name column instead of running over the reason', () => {
    render(
      <ThemeProvider theme={theme}>
        <ConditionsTable
          conditions={[
            {
              type: 'BackendSecurityPolicyConditionAccepted',
              status: 'Unknown',
              reason: 'ReconciliationStopped',
              message: 'The controller stopped reporting.',
              lastTransitionTime: '2026-12-01T00:00:00Z',
            },
          ]}
        />
      </ThemeProvider>
    );
    const label = screen.getByText('BackendSecurityPolicyConditionAccepted: Unknown');
    const style = getComputedStyle(label);
    expect(style.whiteSpace).toBe('normal');
    expect(style.overflowWrap).toBe('anywhere');
    expect(style.maxWidth).toBe('100%');
  });
});
