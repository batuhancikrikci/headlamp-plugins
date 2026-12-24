/** The result of a list request. */
interface ReadList {
  items: unknown[] | null;
  error: unknown;
}

/** Kinds without a CRD in this cluster (404) are not missing data. */
const isFailed = ({ error }: ReadList) => !!error && (error as { status?: number }).status !== 404;

/** How much of what the overview checks could be read. */
export type Visibility = 'full' | 'partial' | 'none';

export function visibilityOf(lists: ReadList[]): Visibility {
  if (!lists.some(isFailed)) return 'full';
  return lists.some(l => l.items && (!l.error || l.items.length > 0)) ? 'partial' : 'none';
}

/** Status without issues: "Healthy" needs every list. */
export const CLEAR_STATUS: Record<Visibility, string> = {
  full: 'Healthy',
  partial: 'No issues found',
  none: 'Unknown',
};
