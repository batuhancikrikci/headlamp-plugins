import { createTheme, ThemeProvider } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import { ConditionsTable } from './Shared';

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
              type: 'ManagedClusterConditionAvailable',
              status: 'Unknown',
              reason: 'ManagedClusterLeaseUpdateStopped',
            },
          ]}
        />
      </ThemeProvider>
    );
    const label = screen.getByText('ManagedClusterConditionAvailable: Unknown');
    const style = getComputedStyle(label);
    expect(style.whiteSpace).toBe('normal');
    expect(style.overflowWrap).toBe('anywhere');
    expect(style.maxWidth).toBe('100%');
  });
});
