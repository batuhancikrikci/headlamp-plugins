import { ButtonBase } from '@mui/material';
import { SxProps, Theme } from '@mui/material/styles';
import React from 'react';

/**
 * A card to pick or toggle: border and background follow hover and keyboard focus, and a selected
 * card gets a 2px border in the primary colour. It is a ButtonBase with its own border rather than
 * an outlined Card, because themes that restyle outlined Papers would hide these borders.
 */
export function ChoiceCard({
  selected = false,
  disabled = false,
  onClick,
  sx,
  children,
  ...aria
}: React.PropsWithChildren<{
  selected?: boolean;
  disabled?: boolean;
  onClick: () => void;
  sx?: SxProps<Theme>;
  'aria-pressed'?: boolean;
  'aria-label'?: string;
}>) {
  return (
    <ButtonBase
      onClick={onClick}
      disabled={disabled}
      {...aria}
      sx={[
        {
          // A column from the top: a button would centre its content vertically.
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'stretch',
          justifyContent: 'flex-start',
          width: '100%',
          height: '100%',
          boxSizing: 'border-box',
          textAlign: 'left',
          borderRadius: '12px',
          border: '1px solid',
          borderColor: selected ? 'primary.main' : 'divider',
          // The selected card gets a 2px border without moving its content.
          boxShadow: selected ? theme => `inset 0 0 0 1px ${theme.palette.primary.main}` : 'none',
          bgcolor: 'background.paper',
          opacity: disabled ? 0.5 : 1,
          transition: 'border-color 120ms, background-color 120ms',
          '&:hover, &:focus-visible': { borderColor: 'primary.main', bgcolor: 'action.hover' },
        },
        ...(Array.isArray(sx) ? sx : [sx]),
      ]}
    >
      {children}
    </ButtonBase>
  );
}
