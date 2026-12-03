import { Icon } from '@iconify/react';
import { Box, ButtonBase, Typography } from '@mui/material';
import { alpha, Theme } from '@mui/material/styles';
import React from 'react';

export interface SummaryTile {
  id: string;
  label: string;
  value: React.ReactNode;
  icon: string;
  /** Theme colour of the icon, such as 'success.main'; text colours give a neutral badge. */
  color?: string;
  caption?: React.ReactNode;
  onClick?: () => void;
  active?: boolean;
}

type Tone = 'primary' | 'success' | 'warning' | 'error' | 'info';

/** Soft badge colours for the tile's icon, like the stat cards of the other plugins. */
function badgeSx(color: string | undefined) {
  const tone = color?.split('.')[0] as Tone | undefined;
  return (theme: Theme) =>
    tone && tone in theme.palette && tone !== ('text' as string)
      ? { bgcolor: alpha(theme.palette[tone].main, 0.14), color: theme.palette[tone].main }
      : { bgcolor: theme.palette.action.hover, color: theme.palette.text.secondary };
}

function TileContent({ tile }: { tile: SummaryTile }) {
  return (
    <>
      <Box sx={{ minWidth: 0, flexGrow: 1 }}>
        <Typography variant="body2" color="text.secondary" noWrap>
          {tile.label}
        </Typography>
        <Typography variant="h4" component="div" sx={{ fontWeight: 700, lineHeight: 1.25 }}>
          {tile.value}
        </Typography>
        {tile.caption && (
          <Typography variant="caption" color="text.secondary" component="div" noWrap>
            {tile.caption}
          </Typography>
        )}
      </Box>
      <Box
        sx={[
          {
            width: 44,
            height: 44,
            borderRadius: 2,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0,
          },
          badgeSx(tile.color),
        ]}
      >
        <Icon icon={tile.icon} width={24} height={24} aria-hidden />
      </Box>
    </>
  );
}

/** Row of KPI tiles that fills the full width; tiles with onClick open a page or act as filters. */
export function SummaryTiles({ tiles }: { tiles: SummaryTile[] }) {
  return (
    <Box
      sx={{
        display: 'grid',
        // auto-fit stretches the tiles across the whole row instead of leaving empty tracks.
        gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
        gap: 2,
        mb: 2,
      }}
    >
      {tiles.map(tile => {
        // A Box, not a Paper: themes that restyle outlined Papers would hide the hover border.
        const sx = {
          p: 2,
          borderRadius: '12px',
          display: 'flex',
          alignItems: 'center',
          gap: 1.5,
          width: '100%',
          boxSizing: 'border-box' as const,
          textAlign: 'left' as const,
          border: '1px solid',
          borderColor: tile.active ? 'primary.main' : 'divider',
          // The selected filter gets a 2px border without moving the content.
          boxShadow: tile.active
            ? (theme: Theme) => `inset 0 0 0 1px ${theme.palette.primary.main}`
            : 'none',
          bgcolor: 'background.paper',
        };
        if (!tile.onClick) {
          return (
            <Box key={tile.id} sx={sx}>
              <TileContent tile={tile} />
            </Box>
          );
        }
        return (
          <ButtonBase
            key={tile.id}
            onClick={tile.onClick}
            aria-pressed={!!tile.active}
            sx={{
              ...sx,
              transition: 'border-color 120ms',
              '&:hover, &:focus-visible': { borderColor: 'primary.main' },
            }}
          >
            <TileContent tile={tile} />
          </ButtonBase>
        );
      })}
    </Box>
  );
}
