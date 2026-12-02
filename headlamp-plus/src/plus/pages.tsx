/**
 * Pages of the "Headlamp Plus" sidebar group. Each page is listed here once: the sidebar entries,
 * the routes and the cards of the group's home page come from this list.
 */
import React from 'react';
import { ChangesPage } from './ChangesPage';
import { EfficiencyDashboard } from './EfficiencyDashboard';
import { EventsPage } from './EventsPage';
import { ImagesPage } from './ImagesPage';
import { JobsDashboard } from './JobsDashboard';
import { NetworkDashboard } from './NetworkDashboard';
import { QuotasPage } from './QuotasPage';
import { SecurityDashboard } from './SecurityDashboard';
import { StorageDashboard } from './StorageDashboard';
import { UpgradeDashboard } from './UpgradeDashboard';

export interface PlusPage {
  /** Path segment under /headlamp-plus. */
  path: string;
  label: string;
  icon: string;
  description: string;
  component: React.ComponentType;
}

export const PLUS_ROOT = 'headlamp-plus';
export const PLUS_PREFIX = '/headlamp-plus';

export const PLUS_PAGES: PlusPage[] = [
  {
    path: 'events',
    label: 'Events',
    icon: 'mdi:bell-ring-outline',
    description: 'Events of the whole cluster: filters, frequent reasons, noisy objects, timeline.',
    component: EventsPage,
  },
  {
    path: 'images',
    label: 'Images',
    icon: 'mdi:layers-outline',
    description: 'Container images in use: registries, pods, pull policies, latest and tag drift.',
    component: ImagesPage,
  },
  {
    path: 'quotas',
    label: 'Quotas and limits',
    icon: 'mdi:gauge',
    description: 'ResourceQuota use and LimitRange defaults of every namespace in one place.',
    component: QuotasPage,
  },
  {
    path: 'changes',
    label: 'Recent changes',
    icon: 'mdi:history',
    description: 'Objects changed in the last hour to week, and by which tool or user.',
    component: ChangesPage,
  },
  {
    path: 'storage',
    label: 'Storage',
    icon: 'mdi:harddisk',
    description: 'Claims, volumes, storage classes and the fullest volumes.',
    component: StorageDashboard,
  },
  {
    path: 'network',
    label: 'Network',
    icon: 'mdi:lan',
    description: 'Services, endpoints, ingresses and network policy coverage.',
    component: NetworkDashboard,
  },
  {
    path: 'security',
    label: 'Security',
    icon: 'mdi:shield-check-outline',
    description: 'Pod isolation findings, Pod Security levels and cluster-admin bindings.',
    component: SecurityDashboard,
  },
  {
    path: 'jobs',
    label: 'Jobs',
    icon: 'mdi:calendar-clock',
    description: 'Cron jobs with their runs, missed schedules and failing streaks; running jobs.',
    component: JobsDashboard,
  },
  {
    path: 'upgrade',
    label: 'Upgrade readiness',
    icon: 'mdi:update',
    description: 'Kubelet version skew, budgets that block drains and deprecated APIs.',
    component: UpgradeDashboard,
  },
  {
    path: 'efficiency',
    label: 'Resource efficiency',
    icon: 'mdi:tune-variant',
    description: 'Requested against used CPU and memory per workload, now or over a day.',
    component: EfficiencyDashboard,
  },
];

export const routeNameOf = (page: PlusPage) => `${PLUS_ROOT}-${page.path}`;
