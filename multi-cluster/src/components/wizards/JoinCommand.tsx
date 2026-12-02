/**
 * The ready-to-run join command of the import wizard. Shown when the Join step opens: a new
 * one-hour token of the bootstrap ServiceAccount (TokenRequest, as "clusteradm get token" does)
 * and the hub's API server address. The token only lives in this component; nothing stores it.
 */
import { ApiProxy, K8s } from '@kinvolk/headlamp-plugin/lib';
import { getCluster } from '@kinvolk/headlamp-plugin/lib/Utils';
import { Alert, Box, CircularProgress, Link, Typography } from '@mui/material';
import React from 'react';
import { CodeBlock } from '../../common/CodeBlock';
import { useText } from '../../common/i18n';
import {
  CLUSTER_INFO_PATH,
  isInClusterServer,
  serverFromClusterInfo,
  TOKEN_REQUEST_BODY,
  TOKEN_REQUEST_PATH,
  tokenError,
} from '../../utils/join';
import { joinCommand } from '../../utils/wizards';

type TokenState =
  | { status: 'loading' }
  | { status: 'ready'; token: string; expires?: string }
  | { status: 'error'; message: string };

function params(cluster: string) {
  return cluster ? { cluster } : {};
}

/** The hub's API server: Headlamp's connection, or cluster-info when that is in-cluster only. */
function useHubServer(cluster: string): { server?: string; source?: 'headlamp' | 'cluster-info' } {
  const conf = K8s.useClustersConf() as Record<string, { server?: string }> | null;
  const own = conf?.[cluster]?.server;
  const [fromInfo, setFromInfo] = React.useState<string | undefined>();
  const inCluster = isInClusterServer(own);
  React.useEffect(() => {
    if (!inCluster) return;
    let cancelled = false;
    ApiProxy.request(CLUSTER_INFO_PATH, params(cluster))
      .then((cm: { data?: Record<string, string> }) => {
        if (!cancelled) setFromInfo(serverFromClusterInfo(cm));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [cluster, inCluster]);
  if (!inCluster) return { server: own, source: 'headlamp' };
  return fromInfo ? { server: fromInfo, source: 'cluster-info' } : {};
}

function useJoinToken(cluster: string): [TokenState, () => void] {
  const [state, setState] = React.useState<TokenState>({ status: 'loading' });
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let cancelled = false;
    setState({ status: 'loading' });
    ApiProxy.request(TOKEN_REQUEST_PATH, {
      ...params(cluster),
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(TOKEN_REQUEST_BODY),
    })
      .then((res: { status?: { token?: string; expirationTimestamp?: string } }) => {
        if (cancelled) return;
        setState(
          res?.status?.token
            ? { status: 'ready', token: res.status.token, expires: res.status.expirationTimestamp }
            : { status: 'error', message: tokenError() }
        );
      })
      .catch((err: { status?: number }) => {
        if (!cancelled) setState({ status: 'error', message: tokenError(err?.status) });
      });
    return () => {
      cancelled = true;
    };
  }, [cluster, attempt]);
  return [state, () => setAttempt(a => a + 1)];
}

export function JoinCommand({ name }: { name: string }) {
  const { t } = useText();
  const cluster = getCluster() || '';
  const hub = useHubServer(cluster);
  const [token, renew] = useJoinToken(cluster);
  const [now, setNow] = React.useState(Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);
  const expired = token.status === 'ready' && !!token.expires && Date.parse(token.expires) <= now;

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {token.status === 'loading' ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <CircularProgress size={16} />
          <Typography variant="body2">{t('Creating a join token…')}</Typography>
        </Box>
      ) : (
        <CodeBlock
          value={joinCommand(
            name,
            hub.server,
            token.status === 'ready' && !expired ? token.token : undefined
          )}
        />
      )}
      {token.status === 'ready' && (
        <Typography variant="caption" color={expired ? 'warning.main' : 'text.secondary'}>
          {expired
            ? t('The token has expired.')
            : t('The token of {{sa}} is valid until {{time}}; it is not stored.', {
                sa: 'open-cluster-management/agent-registration-bootstrap',
                time: token.expires ? new Date(token.expires).toLocaleString() : '-',
              })}{' '}
          <Link component="button" variant="caption" onClick={renew}>
            {t('New token')}
          </Link>
        </Typography>
      )}
      {token.status === 'error' && (
        <Alert
          severity="warning"
          action={
            <Link component="button" variant="body2" onClick={renew}>
              {t('Retry')}
            </Link>
          }
        >
          {t(token.message)}{' '}
          {t('Run "clusteradm get token" on the hub and put the token in the command.')}
        </Alert>
      )}
      <Typography variant="caption" color="text.secondary">
        {hub.source === 'headlamp'
          ? t('Hub API server: the address Headlamp connects to.')
          : hub.source === 'cluster-info'
          ? t('Hub API server: from the kube-public/cluster-info ConfigMap of the hub.')
          : t(
              'The hub API server address could not be found (Headlamp runs inside the hub and cluster-info has none); put it in the command.'
            )}
      </Typography>
    </Box>
  );
}
