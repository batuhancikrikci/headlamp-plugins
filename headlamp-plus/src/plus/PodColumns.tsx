/** Extra column of Headlamp's Pods table: the reason and exit code of the last container restart. */
import { Tooltip, Typography } from '@mui/material';
import React from 'react';
import { lastRestart, PodSpecLike } from './podColumns';

interface Row {
  jsonData: PodSpecLike;
}

function RestartCell({ pod }: { pod: Row }) {
  const last = lastRestart(pod.jsonData);
  if (!last) return <>-</>;
  const bad = last.reason === 'OOMKilled' || (last.exitCode ?? 0) !== 0;
  return (
    <Tooltip
      title={`Container ${last.container}${
        last.finishedAt ? `, ${new Date(last.finishedAt).toLocaleString()}` : ''
      }`}
    >
      <Typography variant="body2" color={bad ? 'error.main' : 'text.primary'} noWrap>
        {last.reason}
        {last.exitCode !== undefined ? ` (${last.exitCode})` : ''}
      </Typography>
    </Tooltip>
  );
}

/** Columns added to the table with the id "headlamp-pods". */
export function podTableColumns() {
  return [
    {
      id: 'headlamp-plus-last-restart',
      label: 'Last restart',
      gridTemplate: 'min-content',
      getValue: (pod: Row) => lastRestart(pod.jsonData)?.reason ?? '',
      render: (pod: Row) => <RestartCell pod={pod} />,
    },
  ];
}
