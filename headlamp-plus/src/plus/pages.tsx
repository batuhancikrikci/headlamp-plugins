/**
 * Pages of the "Headlamp Plus" sidebar group. Each page is listed here once: the sidebar entries,
 * the routes and the cards of the group's home page come from this list.
 */
import React from 'react';
import { ChangesPage } from './ChangesPage';
import { EventsPage } from './EventsPage';
import { ImagesPage } from './ImagesPage';
import { QuotasPage } from './QuotasPage';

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
];

export const routeNameOf = (page: PlusPage) => `${PLUS_ROOT}-${page.path}`;
