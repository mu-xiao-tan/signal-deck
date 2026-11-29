# Notifications

通知插件拥有原生通知中心、个人通知偏好和站内信页面。原生通知中心同时管理通道、通知种类和投递日志，按[设置分层](settings.md)放在 ROOT 的平台设置。个人通知偏好从头像打开，只允许配置本人；`@nocobase/app-plugin-notification-in-app/client` 提供 `/inbox` 和顶栏入口。注册 Web Push 插件时，由它扩展个人通知页。复用插件页面，不复制到应用源码。

Send to people with `notify(kind, { to: userIds, data, target, idempotencyKey })` from the notification service after registering the kind with its channel policies; read the installed Notification Skill's `references/template-directory.md` for kind registration, previews and coverage. Keep `send()` for addresses that are not users, such as an operations group or an external mailbox.

Customize in this order: plugin options (such as `notificationInApp({ headerButton: false })`), then the plugins' extension points (entry renderers and pending sources for the inbox, channel type views and personal sections for the settings pages), and only then `routeComponentOverrides` with the route id of the page to replace: `@nocobase/app-plugin-notification-in-app:inbox`, `@nocobase/app-plugin-notification:notificationSettings` or `@nocobase/app-plugin-notification:notificationPreferences`.

For an existing application, follow the installed upgrade Skill's version-selected workflow and `references/notification-template-upgrade.md`: delete the copied inbox block, the inbox page and the notification template page with its routes, register the plugins, and move any custom inbox renderer or source into the extension points. Retain custom kinds, grants and data.
