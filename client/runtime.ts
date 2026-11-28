import defaultConfigs from './config/index.js';
import { createAppClientConfig } from '@nocobase/app-client';
import { defineAppRuntime } from '@nocobase/app-client/runtime';

import { headerActionOverrides, headerActions } from './header-actions.js';
import locales from './locales/index.js';
import plugins from './plugins.js';
import reactProviders from './react-providers.js';
import { createApplicationRoutes } from './routes.js';
import serviceProviders from './service-provider.js';

const appRuntime = defineAppRuntime({
  packageName: 'signal-deck',
  createAppConfig: createAppClientConfig,
  defaultConfigs,
  serviceProviders,
  locales,
  reactProviders,
  routes: () => createApplicationRoutes(),
  plugins,
  // 保留框架运行依赖；业务开始使用相应能力时再开放这些页面。
  excludedRouteIds: [
    '@nocobase/app-plugin-agents:agents',
    '@nocobase/app-plugin-agents:models',
    '@nocobase/app-plugin-agents:runtimes',
    '@nocobase/app-plugin-agents:skills',
    '@nocobase/app-plugin-agents:usage',
    '@nocobase/app-plugin-agents:agentPreferences',
    '@nocobase/app-plugin-file:fileStorage',
    '@nocobase/app-plugin-mail:mailAccounts',
    '@nocobase/app-plugin-mail:mailSettings',
    '@nocobase/app-plugin-scheduler:schedules',
  ],
  headerActions,
  headerActionOverrides,
});

export default appRuntime;
