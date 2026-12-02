/** Recent Warning events of a cluster for the warnings panel. */

export interface WarningEvent {
  type?: string;
  reason?: string;
  message?: string;
  count?: number;
  lastTimestamp?: string;
  eventTime?: string;
  firstTimestamp?: string;
  metadata?: { uid?: string; creationTimestamp?: string };
  involvedObject?: { kind?: string; name?: string; namespace?: string };
  series?: { count?: number; lastObservedTime?: string };
}

/** When the event last happened. */
export function eventTimeOf(e: WarningEvent): number {
  return (
    Date.parse(
      e.series?.lastObservedTime ||
        e.lastTimestamp ||
        e.eventTime ||
        e.firstTimestamp ||
        e.metadata?.creationTimestamp ||
        ''
    ) || 0
  );
}

/** Warning events of the last `windowMs`, newest first. */
export function recentWarnings(
  events: WarningEvent[],
  now: number = Date.now(),
  windowMs = 15 * 60 * 1000
): WarningEvent[] {
  return events
    .filter(e => e.type === 'Warning' && now - eventTimeOf(e) <= windowMs)
    .sort((a, b) => eventTimeOf(b) - eventTimeOf(a));
}

export function occurrences(e: WarningEvent): number {
  return e.series?.count ?? e.count ?? 1;
}
