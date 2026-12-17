/**
 * Flow control of the llm-d scheduler as Prometheus sees it: how full the pool is and what
 * happened to the requests of every priority. The llm_d_epp_flow_control_* metrics have the same
 * names and labels in every release since llm-d router 0.9.
 */
import type { PromVectorSample } from '../api/prometheus';
import { PRIORITY_CLASSES } from './priorityClasses';

/** Port name and path of the scheduler metrics are the same for every service KServe deploys. */
export const SATURATION_METRIC = 'llm_d_epp_flow_control_pool_saturation';

/** Seconds of the last bucket of the waiting time histogram; a quantile cannot exceed it. */
export const LONGEST_WAIT_BUCKET = 60;

export type FlowQuery = 'saturation' | 'waiting' | 'outcomes' | 'wait';

const quote = (value: string) => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

/** PromQL for one pool; the counts and waiting times cover the last hour. */
export function flowQueries(namespace: string, pool: string): Record<FlowQuery, string> {
  const of = `namespace="${quote(namespace)}",inference_pool="${quote(pool)}"`;
  const duration = 'llm_d_epp_flow_control_request_queue_duration_seconds';
  return {
    // llm-d router 1.1 splits the gauge by stage; "effective" is the one that holds requests back.
    saturation: `max(${SATURATION_METRIC}{${of},stage=~"effective|"})`,
    waiting: `sum by (priority) (llm_d_epp_flow_control_queue_size{${of}})`,
    outcomes: `sum by (priority, outcome) (increase(${duration}_count{${of}}[1h]))`,
    wait: `histogram_quantile(0.95, sum by (priority, le) (rate(${duration}_bucket{${of},outcome="Dispatched"}[1h])))`,
  };
}

/** The requests of one priority. */
export interface ClassTraffic {
  priority: number;
  /** Title of the class, for the priorities of the classes Inference Hub creates. */
  title?: string;
  waiting: number;
  requests: number;
  /** Seconds 95% of the requests sent to a server waited at most. */
  waitP95?: number;
  /** Refused because the queue of the priority was full. */
  queueFull: number;
  /** Refused after waiting for the time limit. */
  timedOut: number;
  /** The client gave up while the request was waiting. */
  cancelled: number;
  /** Refused for another reason, such as no ready server. */
  failed: number;
}

const OUTCOMES: Record<string, 'queueFull' | 'timedOut' | 'cancelled'> = {
  RejectedCapacity: 'queueFull',
  EvictedTTL: 'timedOut',
  EvictedContextCancelled: 'cancelled',
};

/**
 * One row per priority, highest first: those with traffic and those of `priorities`, the
 * InferenceObjectives of the pool. Priority 0 is always there, as requests without a class get it.
 */
export function classTraffic(
  data: Partial<Record<FlowQuery, PromVectorSample[]>>,
  priorities: number[]
): ClassTraffic[] {
  const rows = new Map<number, ClassTraffic>();
  const row = (priority: number) => {
    let entry = rows.get(priority);
    if (!entry) {
      entry = {
        priority,
        title: PRIORITY_CLASSES.find(c => c.priority === priority)?.title,
        waiting: 0,
        requests: 0,
        queueFull: 0,
        timedOut: 0,
        cancelled: 0,
        failed: 0,
      };
      rows.set(priority, entry);
    }
    return entry;
  };
  const each = (
    samples: PromVectorSample[] | undefined,
    use: (r: ClassTraffic, v: number, outcome: string) => void
  ) => {
    for (const s of samples || []) {
      const priority = Number(s.metric.priority);
      const value = Number(s.value[1]);
      if (s.metric.priority !== undefined && Number.isInteger(priority) && isFinite(value)) {
        use(row(priority), value, s.metric.outcome || '');
      }
    }
  };
  [0, ...priorities].forEach(row);
  // The gauge can be below zero for a moment when the scheduler forgets an idle team.
  each(data.waiting, (r, v) => (r.waiting += Math.max(0, v)));
  each(data.outcomes, (r, v, outcome) => {
    const count = Math.round(v);
    r.requests += count;
    if (outcome !== 'Dispatched') r[OUTCOMES[outcome] || 'failed'] += count;
  });
  each(data.wait, (r, v) => (r.waitP95 = v));
  return Array.from(rows.values()).sort((a, b) => b.priority - a.priority);
}

/**
 * Every request of the last hour ran at priority 0 although the pool has other classes: the
 * header does not arrive, or its value is not the name of an objective.
 */
export function classesUnused(rows: ClassTraffic[], priorities: number[]): boolean {
  const total = rows.reduce((sum, r) => sum + r.requests, 0);
  const standard = rows.find(r => r.priority === 0)?.requests ?? 0;
  return priorities.some(p => p !== 0) && total > 0 && standard === total;
}
