import { NameValueTable, SectionBox } from '@kinvolk/headlamp-plugin/lib/CommonComponents';
import { Alert, Box, Typography } from '@mui/material';
import React from 'react';
import { getCachedDiscovery } from '../../api/discovery';
import { t } from '../../common/i18n';
import { ObjectiveGroups } from '../../components/common/ObjectiveGroups';
import { useCurrentCluster } from '../../hooks/useCluster';
import { useResourceList } from '../../hooks/useLive';
import { useSchedulerEnv } from '../../hooks/useSchedulerEnv';
import { LLMInferenceServiceJson } from '../../resources/endpoint';
import { EXPERIMENTAL_FLAG, schedulerOverview, STRATEGY_LABELS } from '../../resources/eppConfig';
import { InferencePoolJson, ObjectiveJson, objectiveTargetsPool } from '../../resources/inference';
import { kservePoolName, objectiveHeader } from '../../resources/priorityClasses';
import { FlowControlTraffic } from './FlowControlTraffic';

/**
 * The llm-d scheduler of an LLMInferenceService: how it routes, the llm-d router release, flow
 * control and the priority classes (InferenceObjectives) of its pool.
 */
export function SchedulerSection({ llm }: { llm: LLMInferenceServiceJson }) {
  const cluster = useCurrentCluster();
  const env = useSchedulerEnv(getCachedDiscovery(cluster), llm);
  const spec = llm.spec?.router?.scheduler as Record<string, any> | undefined;
  const status = llm.status?.router?.scheduler;
  const namespace = llm.metadata.namespace || '';
  const objectives = useResourceList<ObjectiveJson>(
    'inferenceobjectives',
    spec && namespace ? { namespace } : null,
    60000
  );
  const pools = useResourceList<InferencePoolJson>(
    'inferencepools',
    spec && namespace ? { namespace } : null,
    60000
  );
  if (!spec) return null;
  const overview = schedulerOverview(spec, status, env.eppVersion);
  const poolName =
    status?.inferencePool?.name || overview.poolRef || kservePoolName(llm.metadata.name);
  const ofPool = objectives.items.filter(o =>
    objectiveTargetsPool(o, { name: poolName, namespace })
  );
  const ready = llm.status?.workloads?.scheduler?.readyReplicas;
  const failOpen = pools.items.some(
    p =>
      p.metadata.name === poolName &&
      p.metadata.namespace === namespace &&
      p.spec?.endpointPickerRef?.failureMode === 'FailOpen'
  );

  return (
    <SectionBox title={t('llm-d scheduler')}>
      {overview.blockedPlugins.length > 0 && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {t(
            'The scheduler config uses plugins that are experimental in llm-d router {{v}} ({{plugins}}), and the service does not set {{flag}}: the scheduler does not start without it. Open Edit and save to add it.',
            {
              v: env.eppVersion,
              plugins: overview.blockedPlugins.join(', '),
              flag: EXPERIMENTAL_FLAG,
            }
          )}
        </Alert>
      )}
      <NameValueTable
        rows={[
          {
            name: t('Routing'),
            value: overview.poolRef
              ? t('Existing InferencePool {{pool}}; KServe deploys no scheduler', {
                  pool: overview.poolRef,
                })
              : overview.configMap
              ? `${t(STRATEGY_LABELS.configMap)} (${overview.configMap.name}/${
                  overview.configMap.key
                })`
              : t(STRATEGY_LABELS[overview.strategy]),
          },
          {
            name: t('llm-d router'),
            value: env.eppVersion
              ? env.fromService
                ? t('{{v}}, set on this service', { v: env.eppVersion })
                : t('{{v}}, from {{ns}}/{{name}}', {
                    v: env.eppVersion,
                    ns: env.source?.namespace,
                    name: env.source?.name,
                  })
              : env.loading
              ? '…'
              : t('Unknown'),
            hide: !!overview.poolRef,
          },
          {
            name: t('Scheduler replicas'),
            value: (
              <Box>
                {t('{{ready}} ready of {{want}}', {
                  ready: ready ?? 0,
                  want: overview.replicas ?? t('the KServe default'),
                })}
                {(overview.replicas ?? 1) > 1 && (
                  <Typography variant="caption" color="text.secondary" component="div">
                    {t(
                      'One scheduler is active; the others stand by and are not ready until they take over.'
                    )}
                  </Typography>
                )}
              </Box>
            ),
            hide: !!overview.poolRef,
          },
          {
            name: t('Flow control'),
            value: (
              <Box>
                {overview.flowControlFrom === 'status'
                  ? t('{{state}} (reported by KServe)', { state: t(overview.flowControl) })
                  : t('{{state}} (from the spec)', { state: t(overview.flowControl) })}
                {failOpen && overview.flowControl === 'Enabled' && (
                  <Typography variant="caption" color="text.secondary" component="div">
                    {t(
                      'While the gateway cannot reach the scheduler it sends requests to any server, without queue or priorities (failureMode FailOpen of the InferencePool).'
                    )}
                  </Typography>
                )}
              </Box>
            ),
          },
          {
            name: t('Priority classes'),
            value: ofPool.length ? (
              <Box>
                <ObjectiveGroups objectives={ofPool} />
                <Typography variant="caption" color="text.secondary">
                  {t('Requests pick one with the header {{header}}.', {
                    header: objectiveHeader(env.eppVersion),
                  })}
                </Typography>
              </Box>
            ) : objectives.notInstalled ? (
              t('The cluster does not serve the InferenceObjective API.')
            ) : (
              t('None for the pool {{pool}}; Edit can create them.', { pool: poolName })
            ),
          },
          {
            name: t('Scheduler service'),
            value: status?.service?.name || '—',
            hide: !!overview.poolRef || !status?.service?.name,
          },
        ]}
      />
      {overview.flowControl !== 'Disabled' && (
        <FlowControlTraffic
          namespace={namespace}
          pool={poolName}
          priorities={ofPool.map(o => o.spec?.priority ?? 0)}
          onlyWithData={overview.flowControl === 'Unknown'}
        />
      )}
    </SectionBox>
  );
}
