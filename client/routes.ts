import databaseExplorerRoutes from './pages/settings/database-explorer/routes.js';
import { ClipboardList, Home } from 'lucide-react';
import personalSettingsRoutes from './pages/me/routes.js';
import workflowSettingsRoutes from './pages/settings/workflows/routes.js';
import settingsShellRoutes from './pages/settings/shell-routes.js';
import { platformSettingsCategory } from './pages/settings/platform-routes.js';
import invitationSettingsRoutes from './pages/settings/user-invitations/routes.js';
import plugins from './plugins.js';
import {
  defineAppRoutes,
  type AppClientPlugins,
  type AppClientRouteContribution,
} from '@nocobase/app-client/plugins';

const appRoutes: AppClientRouteContribution = defineAppRoutes([
  {
    // Every signed-in user reaches the landing page. `authz: 'skip'` takes it out of page authorization entirely, so
    // no permission change can leave a user signed in with nowhere to land.
    authz: 'skip',
    auth: 'required',
    componentLoader: () => import('./pages/home/index.js'),
    name: 'home',
    navigation: { title: 'navigation.home', icon: Home },
    path: '/',
  },
  {
    name: 'reported-tasks',
    path: '/tasks',
    auth: 'required',
    authz: {
      resource: { type: 'page', id: 'signalDeck.taskReporting' },
      action: 'access',
    },
    navigation: { title: 'taskReporting.pageTitle', icon: ClipboardList },
    componentLoader: () => import('./pages/tasks/index.js'),
    children: [
      {
        name: 'reported-task-detail',
        path: ':taskId',
        breadcrumb: { title: 'taskReporting.detail' },
        presentation: { kind: 'child-page' },
        componentLoader: () => import('./pages/tasks/detail.js'),
      },
    ],
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/login.js'),
    name: 'login',
    path: '/login',
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/register.js'),
    name: 'register',
    path: '/register',
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/forgot-password.js'),
    name: 'forgot-password',
    path: '/forgot-password',
  },
  {
    auth: 'guest',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/reset-password.js'),
    name: 'reset-password',
    path: '/reset-password',
  },
  {
    // Where a command line's sign-in sends the person to approve it (`pages/auth/device.tsx`). Optional rather than
    // required so it renders outside the shell, like the sign-in pages; the page sends a guest to sign in and back.
    auth: 'optional',
    authz: 'skip',
    componentLoader: () => import('./pages/auth/device.js'),
    name: 'device',
    path: '/device',
  },
]);

// 应用和插件共用同一个设置壳；插件路由随各自的注册启停。
export function createApplicationRoutes(
  registered: AppClientPlugins = plugins,
): readonly AppClientRouteContribution[] {
  return [
    appRoutes,
    settingsShellRoutes,
    platformSettingsCategory,
    invitationSettingsRoutes,
    personalSettingsRoutes,
    workflowSettingsRoutes,
    ...(registered.plugins.some(
      ({ packageName }) =>
        packageName === '@nocobase/app-plugin-database-explorer',
    )
      ? [databaseExplorerRoutes]
      : []),
  ];
}

const routes: readonly AppClientRouteContribution[] = createApplicationRoutes();

export default routes;
