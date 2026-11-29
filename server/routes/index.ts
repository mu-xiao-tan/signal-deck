import type { Application } from '@nocobase/app-server/application';
import type { AppRouteContribution } from '@nocobase/app-server/router';
import { taskReportingMcpRoutes, taskReportingRoutes } from './task-reports.js';

const routes: readonly AppRouteContribution<Application>[] = [
  taskReportingRoutes,
  taskReportingMcpRoutes,
];

export default routes;
