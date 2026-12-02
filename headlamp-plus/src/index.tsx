import './common/icons';
import {
  DefaultDetailsViewSection,
  DetailsViewDefaultHeaderActions,
  registerAppBarAction,
  registerAppTheme,
  registerDetailsViewHeaderActionsProcessor,
  registerDetailsViewSectionsProcessor,
  registerResourceTableColumnsProcessor,
  registerRoute,
  registerSidebarEntry,
  registerUIPanel,
} from '@kinvolk/headlamp-plugin/lib';
import { ErrorBoundary, withBoundary } from './common/ErrorBoundary';
import { PLUGIN_NAME } from './config';
import { enforceLanguage } from './language';
import { completeOidcReturn, installOidcRedirect } from './oidcRedirect';
import { ClusterOverview } from './overview/ClusterOverview';
import { NamespaceOverview } from './overview/NamespaceOverview';
import { WorkloadsOverview } from './overview/WorkloadsOverview';
import { CopyMenu } from './plus/CopyMenu';
import { HealthChip } from './plus/HealthChip';
import { NodeDetailJson } from './plus/node';
import { NodeOverview } from './plus/NodeOverview';
import { PLUS_PAGES, PLUS_PREFIX, PLUS_ROOT, routeNameOf } from './plus/pages';
import { PlusHome } from './plus/PlusHome';
import { plusIcon } from './plus/plusIcon';
import { podTableColumns } from './plus/PodColumns';
import { READINESS_KINDS, ReadinessSection } from './plus/ReadinessSection';
import { RevisionsSection } from './plus/RevisionsSection';
import { SafeDeleteButton } from './plus/SafeDeleteButton';
import { WarningsPanel } from './plus/WarningsPanel';
import { injectGlobalStyles } from './styles';
import { hideForeignThemeCards, persistTheme, ThemeLock } from './themeLock';
import { darkTheme, lightTheme } from './themes';

registerAppTheme(lightTheme);
registerAppTheme(darkTheme);
registerAppBarAction(ThemeLock);
registerAppBarAction(HealthChip);
registerUIPanel({ id: 'headlamp-plus-warnings', side: 'bottom', component: WarningsPanel });
// Same path, name and sidebar item as Headlamp's stock pages: plugin routes are matched first,
// so these dashboards take their place.
registerRoute({
  path: '/',
  exact: true,
  name: 'Cluster',
  sidebar: 'cluster',
  component: withBoundary(ClusterOverview),
});
// The "Headlamp Plus" sidebar group: a home page and one entry per page of PLUS_PAGES.
registerSidebarEntry({
  parent: null,
  name: PLUS_ROOT,
  label: 'Headlamp Plus',
  url: PLUS_PREFIX,
  icon: plusIcon,
});
registerRoute({
  path: PLUS_PREFIX,
  exact: true,
  name: PLUS_ROOT,
  sidebar: PLUS_ROOT,
  component: withBoundary(PlusHome),
});
for (const page of PLUS_PAGES) {
  const name = routeNameOf(page);
  registerSidebarEntry({
    parent: PLUS_ROOT,
    name,
    label: page.label,
    url: `${PLUS_PREFIX}/${page.path}`,
  });
  registerRoute({
    path: `${PLUS_PREFIX}/${page.path}`,
    exact: true,
    name,
    sidebar: name,
    component: withBoundary(page.component),
  });
}
registerRoute({
  path: '/workloads',
  exact: true,
  name: 'Workloads',
  sidebar: 'workloads',
  component: withBoundary(WorkloadsOverview),
});

// The namespace dashboard and the readiness section go right below the object's own details
// (name, labels, status), above Headlamp's other sections.
const NAMESPACE_SECTION_ID = 'headlamp-plus.namespace-overview';
/** Id of a details view section; sections can also be plain React nodes. */
function sectionId(section: unknown): string | undefined {
  return (section as { id?: string } | null)?.id;
}

const READINESS_SECTION_ID = 'headlamp-plus.readiness';
const REVISIONS_SECTION_ID = 'headlamp-plus.revisions';
const NODE_SECTION_ID = 'headlamp-plus.node-overview';

/** Sections this plugin adds to a details page, placed right below the object's metadata. */
function plusSections(resource: { kind?: string; metadata: { name: string }; jsonData: unknown }) {
  const added: Array<{ id: string; section: React.ReactNode; last?: boolean }> = [];
  if (resource.kind === 'Namespace') {
    added.push({
      id: NAMESPACE_SECTION_ID,
      section: (
        <ErrorBoundary>
          <NamespaceOverview namespace={resource.metadata.name} />
        </ErrorBoundary>
      ),
    });
  }
  if (resource.kind === 'Node') {
    added.push({
      id: NODE_SECTION_ID,
      section: (
        <ErrorBoundary>
          <NodeOverview node={resource.jsonData as NodeDetailJson} />
        </ErrorBoundary>
      ),
    });
  }
  if (READINESS_KINDS.includes(resource.kind ?? '')) {
    added.push({
      id: READINESS_SECTION_ID,
      section: (
        <ErrorBoundary>
          <ReadinessSection
            json={resource.jsonData as Parameters<typeof ReadinessSection>[0]['json']}
          />
        </ErrorBoundary>
      ),
    });
  }
  if (resource.kind === 'Deployment') {
    added.push({
      id: REVISIONS_SECTION_ID,
      last: true,
      section: (
        <ErrorBoundary>
          <RevisionsSection
            json={resource.jsonData as Parameters<typeof RevisionsSection>[0]['json']}
          />
        </ErrorBoundary>
      ),
    });
  }
  return added;
}

registerDetailsViewSectionsProcessor(function addPlusSections(resource, sections) {
  if (!resource) return sections;
  const present = new Set(sections.map(sectionId));
  const added = plusSections(resource).filter(s => !present.has(s.id));
  if (added.length === 0) return sections;
  const top = added.filter(s => !s.last).map(({ id, section }) => ({ id, section }));
  const last = added.filter(s => s.last).map(({ id, section }) => ({ id, section }));
  const after = sections.findIndex(s => sectionId(s) === DefaultDetailsViewSection.METADATA);
  const at = after >= 0 ? after + 1 : Math.min(1, sections.length);
  return [...sections.slice(0, at), ...top, ...sections.slice(at), ...last];
});

// A last restart column in Headlamp's Pods table. Other lists have no table id in
// Headlamp 0.45, so plugins cannot add columns to them.
registerResourceTableColumnsProcessor(function addPodColumns({ id, columns }) {
  if (id !== 'headlamp-pods') return columns;
  const own = podTableColumns() as unknown as typeof columns;
  const ids = new Set(own.map(c => (c as { id?: string }).id));
  return [...columns.filter(c => !ids.has((c as { id?: string }).id ?? '')), ...own];
});

// A Copy menu (kubectl commands, clean YAML), and Delete asks for the object's name in protected
// namespaces. Headlamp swaps any action with the DELETE id for its own button, so ours takes
// another id in the same place.
registerDetailsViewHeaderActionsProcessor({
  id: 'headlamp-plus-header-actions',
  processor: (resource, actions) => {
    if (!resource) return actions;
    const next = actions
      .filter(action => action.id !== 'headlamp-plus-copy')
      .map(action =>
        action.id === DetailsViewDefaultHeaderActions.DELETE
          ? { id: 'headlamp-plus-safe-delete', action: SafeDeleteButton }
          : action
      );
    // Copy goes first, before Headlamp's edit and delete actions.
    return [{ id: 'headlamp-plus-copy', action: CopyMenu }, ...next];
  },
});

/** DOM checks run at most once per animation frame to stay cheap on large tables. */
function startDomObserver(): void {
  let scheduled = false;

  const flush = () => {
    scheduled = false;
    if (enforceLanguage()) return;
    if (window.location.href.includes('/settings')) hideForeignThemeCards();
  };

  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(flush);
  }).observe(document.body, { childList: true, subtree: true });

  flush();
}

function init(): void {
  // Guard against double initialisation when Headlamp re-evaluates plugins (dev reloads).
  const flags = window as unknown as Record<string, boolean | undefined>;
  const flag = `__${PLUGIN_NAME}-initialized`;
  if (flags[flag]) return;
  flags[flag] = true;

  if (completeOidcReturn()) return;
  installOidcRedirect();
  if (enforceLanguage()) return;
  persistTheme();
  injectGlobalStyles();
  startDomObserver();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
