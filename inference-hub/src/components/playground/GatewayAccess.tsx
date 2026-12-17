import { Icon } from '@iconify/react';
import {
  Alert,
  Box,
  Button,
  Chip,
  IconButton,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import React from 'react';
import { getCachedDiscovery } from '../../api/discovery';
import { ChatTarget } from '../../api/openai';
import { HeaderRow, useHeaderRows } from '../../api/requestHeaders';
import { t } from '../../common/i18n';
import { useCurrentCluster } from '../../hooks/useCluster';
import { useResourceList } from '../../hooks/useLive';
import { useSchedulerEnv } from '../../hooks/useSchedulerEnv';
import {
  authHints,
  gatewayController,
  headerProblem,
  implementationName,
  readsEnvoyPolicies,
} from '../../resources/gatewayTargets';
import { ObjectiveJson, objectiveTargetsPool } from '../../resources/inference';
import { kservePoolName, objectiveHeader } from '../../resources/priorityClasses';
import { KubeJson } from '../../resources/types';

const OBJECTIVE_HEADERS = ['x-llm-d-inference-objective', 'x-gateway-inference-objective'];

/**
 * Priority classes (InferenceObjectives) of the pool KServe creates for the endpoint: picking one
 * sends the header the llm-d scheduler reads. Shown only when the pool has objectives.
 */
function PriorityClassPicker({
  endpointId,
  rows,
  setRows,
  disabled,
}: {
  endpointId: string;
  rows: HeaderRow[];
  setRows: (rows: HeaderRow[]) => void;
  disabled?: boolean;
}) {
  const [slug, namespace, name] = endpointId.split('/');
  const llm = slug === 'llm' && !!namespace && !!name;
  const cluster = useCurrentCluster();
  const scheduler = useSchedulerEnv(llm ? getCachedDiscovery(cluster) : undefined);
  const objectives = useResourceList<ObjectiveJson>(
    'inferenceobjectives',
    llm ? { namespace } : null,
    60000
  );
  if (!llm) return null;
  const pool = kservePoolName(name);
  const ofPool = objectives.items
    .filter(o => objectiveTargetsPool(o, { name: pool, namespace }))
    .sort((a, b) => (b.spec?.priority ?? 0) - (a.spec?.priority ?? 0));
  if (!ofPool.length) return null;
  const header = objectiveHeader(scheduler.eppVersion);
  const isObjectiveRow = (r: HeaderRow) => OBJECTIVE_HEADERS.includes(r.name.trim().toLowerCase());
  const current = rows.find(isObjectiveRow)?.value;
  const pick = (objective: string) => {
    const others = rows.filter(r => !isObjectiveRow(r));
    setRows(objective === current ? others : [...others, { name: header, value: objective }]);
  };
  return (
    <Box>
      <Typography variant="caption" color="text.secondary" component="div" sx={{ mb: 0.5 }}>
        {t('Priority class of the requests (header {{header}}):', { header })}
      </Typography>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, maxHeight: 160, overflowY: 'auto' }}>
        {ofPool.map(o => (
          <Chip
            key={o.metadata.name}
            size="small"
            disabled={disabled}
            color={current === o.metadata.name ? 'primary' : 'default'}
            variant={current === o.metadata.name ? 'filled' : 'outlined'}
            label={`${o.metadata.name} (${o.spec?.priority ?? 0})`}
            onClick={() => pick(o.metadata.name)}
          />
        ))}
      </Box>
      {current && (
        <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>
          {t(
            'A gateway that writes the class from the identity of the client replaces the one picked here.'
          )}
        </Typography>
      )}
    </Box>
  );
}

function HeaderRowField({
  row,
  onChange,
  onRemove,
  disabled,
}: {
  row: HeaderRow;
  onChange: (row: HeaderRow) => void;
  onRemove: () => void;
  disabled?: boolean;
}) {
  const [shown, setShown] = React.useState(false);
  const problem = row.name ? headerProblem(row.name) : undefined;
  return (
    <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
      <TextField
        size="small"
        label={t('Header')}
        value={row.name}
        onChange={e => onChange({ ...row, name: e.target.value })}
        error={!!problem}
        helperText={problem ? t(problem) : undefined}
        disabled={disabled}
        sx={{ width: 220 }}
      />
      <TextField
        size="small"
        label={t('Value')}
        type={shown ? 'text' : 'password'}
        autoComplete="off"
        value={row.value}
        onChange={e => onChange({ ...row, value: e.target.value })}
        disabled={disabled}
        sx={{ flexGrow: 1, minWidth: 200 }}
        InputProps={{
          endAdornment: (
            <IconButton
              size="small"
              aria-label={shown ? t('Hide value') : t('Show value')}
              onClick={() => setShown(s => !s)}
            >
              <Icon icon={shown ? 'mdi:eye-off-outline' : 'mdi:eye-outline'} width={18} />
            </IconButton>
          ),
        }}
      />
      <Tooltip title={t('Remove')}>
        <span>
          <IconButton aria-label={t('Remove header')} onClick={onRemove} disabled={disabled}>
            <Icon icon="mdi:close" width={18} />
          </IconButton>
        </span>
      </Tooltip>
    </Box>
  );
}

/**
 * For a target reached through a gateway: which gateway and route, which implementation runs the
 * gateway, what its authentication policies expect when they can be read (Envoy Gateway
 * SecurityPolicies), and the request headers to send (e.g. an API key). Headers are kept for the
 * session only.
 */
export function GatewayAccess({ target, disabled }: { target?: ChatTarget; disabled?: boolean }) {
  const via = target?.gateway;
  const gateways = useResourceList<KubeJson>(
    'gateways',
    via ? { namespace: via.namespace } : null,
    60000
  );
  const classes = useResourceList<KubeJson>('gatewayclasses', via ? {} : null, 60000);
  const controller = via
    ? gatewayController(
        gateways.items.find(g => g.metadata.name === via.name),
        classes.items
      )
    : undefined;
  const envoy = readsEnvoyPolicies(controller);
  // Envoy Gateway's SecurityPolicies are read unless another implementation runs the gateway.
  const policies = useResourceList<KubeJson>(
    'securitypolicies',
    via && envoy !== false ? {} : null,
    60000
  );
  const [rows, setRows] = useHeaderRows(target?.id || '');
  if (!target || !via) return null;
  const hints = envoy === false ? [] : authHints(policies.items, via);
  const implementation = implementationName(controller);
  const add = (name = '') => setRows([...rows, { name, value: '' }]);
  const missing = Array.from(new Set(hints.flatMap(h => h.headers))).filter(
    name => !rows.some(r => r.name.trim().toLowerCase() === name.toLowerCase())
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
      {implementation && (
        <Typography variant="caption" color="text.secondary">
          {t('Gateway implementation: {{name}}', { name: implementation })}
        </Typography>
      )}
      <Typography variant="body2" color="text.secondary">
        {via.source === 'agentRouter'
          ? t(
              'Through Gateway {{gw}} and Agent Router route {{route}}: the requests run the routing and policies of the gateway.',
              { gw: `${via.namespace}/${via.name}`, route: via.routeName }
            )
          : t(
              'Through Gateway {{gw}} at {{path}}: the requests run the routing, the llm-d scheduler and the policies of the gateway.',
              { gw: `${via.namespace}/${via.name}`, path: via.pathPrefix }
            )}
      </Typography>
      {via.hostnames.length > 0 && (
        <Alert severity="warning">
          {t(
            'The route only accepts the hostnames {{hosts}}. Requests through the Kubernetes API proxy carry the address of the gateway service instead, so the gateway may answer 404.',
            { hosts: via.hostnames.join(', ') }
          )}
        </Alert>
      )}
      {hints.length > 0 && (
        <Alert
          severity={hints.some(h => h.unusable) ? 'warning' : 'info'}
          icon={<Icon icon="mdi:shield-key-outline" />}
          action={
            missing.length > 0 ? (
              <Button
                color="inherit"
                size="small"
                disabled={disabled}
                onClick={() => setRows([...rows, ...missing.map(name => ({ name, value: '' }))])}
              >
                {t('Add headers')}
              </Button>
            ) : undefined
          }
        >
          {hints.map(h => (
            <Typography variant="body2" key={`${h.policy}/${h.text}`}>
              {t('{{source}} {{policy}}: {{text}}.', {
                source: h.source,
                policy: h.policy,
                text: t(h.text),
              })}{' '}
              {h.unusable &&
                t('This cannot be sent through the Kubernetes API proxy; use the direct path.')}
            </Typography>
          ))}
        </Alert>
      )}
      {envoy === false && (
        <Typography variant="body2" color="text.secondary">
          {t(
            'The authentication policies of {{name}} are not read here. If the gateway asks for credentials (for example an API key), add the request headers it expects below.',
            { name: implementation }
          )}
        </Typography>
      )}
      {via.source === 'kserve' && (
        <PriorityClassPicker
          endpointId={via.endpointId}
          rows={rows}
          setRows={setRows}
          disabled={disabled}
        />
      )}
      {rows.map((row, index) => (
        <HeaderRowField
          key={index}
          row={row}
          disabled={disabled}
          onChange={next => setRows(rows.map((r, i) => (i === index ? next : r)))}
          onRemove={() => setRows(rows.filter((_, i) => i !== index))}
        />
      ))}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <Button
          size="small"
          startIcon={<Icon icon="mdi:plus" />}
          onClick={() => add()}
          disabled={disabled}
        >
          {t('Add header')}
        </Button>
        <Typography variant="caption" color="text.secondary">
          {t('Headers are kept for this session only and never stored.')}
        </Typography>
      </Box>
    </Box>
  );
}
