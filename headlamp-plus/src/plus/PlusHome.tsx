/** Home page of the "Headlamp Plus" sidebar group: a card per page of the group. */
import { Icon } from '@iconify/react';
import { Router } from '@kinvolk/headlamp-plugin/lib';
import { Box, ButtonBase, Paper, Typography } from '@mui/material';
import React from 'react';
import { useHistory } from 'react-router-dom';
import { cardGrid, IconBadge, pageSx } from '../overview/blocks';
import { PLUS_PAGES, routeNameOf } from './pages';
import { plusIcon } from './plusIcon';

export function PlusHome() {
  const history = useHistory();
  return (
    <Box sx={pageSx}>
      <Paper
        variant="outlined"
        sx={{ p: 2.5, borderRadius: 2, display: 'flex', gap: 2, alignItems: 'center' }}
      >
        <IconBadge icon={plusIcon} tone="primary" size={56} />
        <Box>
          <Typography variant="h5" component="h1" sx={{ fontWeight: 700 }}>
            Headlamp Plus
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Pages added by the Headlamp Plus plugin
          </Typography>
        </Box>
      </Paper>
      {PLUS_PAGES.length === 0 ? (
        <Typography variant="body2" color="text.secondary">
          No page yet.
        </Typography>
      ) : (
        <Box sx={cardGrid(260)}>
          {PLUS_PAGES.map(page => (
            <ButtonBase
              key={page.path}
              onClick={() => history.push(Router.createRouteURL(routeNameOf(page)))}
              sx={{
                p: 2,
                borderRadius: 2,
                border: 1,
                borderColor: 'divider',
                bgcolor: 'background.paper',
                display: 'flex',
                alignItems: 'flex-start',
                gap: 1.5,
                textAlign: 'left',
                '&:hover, &:focus-visible': { borderColor: 'primary.main' },
              }}
            >
              <IconBadge icon={page.icon} tone="primary" />
              <Box sx={{ minWidth: 0 }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 600 }}>
                  {page.label}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  {page.description}
                </Typography>
              </Box>
              <Box sx={{ flexGrow: 1 }} />
              <Icon icon="mdi:chevron-right" width={20} />
            </ButtonBase>
          ))}
        </Box>
      )}
    </Box>
  );
}
