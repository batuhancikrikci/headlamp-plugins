/**
 * Pages of the "Headlamp Plus" sidebar group. Each page is listed here once: the sidebar entries,
 * the routes and the cards of the group's home page come from this list.
 */
import React from 'react';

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

export const PLUS_PAGES: PlusPage[] = [];

export const routeNameOf = (page: PlusPage) => `${PLUS_ROOT}-${page.path}`;
