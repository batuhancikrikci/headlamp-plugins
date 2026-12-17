import { Box, Typography } from '@mui/material';
import React from 'react';
import { t } from '../../common/i18n';
import { ObjectiveJson } from '../../resources/inference';
import { PRIORITY_CLASSES } from '../../resources/priorityClasses';

/** InferenceObjectives of a pool by priority, highest first; with clients there can be many. */
export function ObjectiveGroups({ objectives }: { objectives: ObjectiveJson[] }) {
  const groups = new Map<number, string[]>();
  for (const o of objectives) {
    const priority = o.spec?.priority ?? 0;
    groups.set(priority, [...(groups.get(priority) || []), o.metadata.name]);
  }
  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
      {Array.from(groups.entries())
        .sort(([a], [b]) => b - a)
        .map(([priority, names]) => {
          const title = PRIORITY_CLASSES.find(c => c.priority === priority)?.title;
          return (
            <Box key={priority} sx={{ display: 'flex', flexWrap: 'wrap', columnGap: 1 }}>
              <Typography variant="body2" color="text.secondary">
                {title
                  ? t('{{title}}, priority {{p}}:', { title: t(title), p: priority })
                  : t('Priority {{p}}:', { p: priority })}
              </Typography>
              {names.sort().map(name => (
                <Box
                  key={name}
                  component="code"
                  sx={{ fontFamily: 'monospace', fontSize: 13, overflowWrap: 'anywhere' }}
                >
                  {name}
                </Box>
              ))}
            </Box>
          );
        })}
    </Box>
  );
}
