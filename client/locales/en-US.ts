import fileUi from '../extensions/nocobase-file-component-ui/locales/en-US.js';
import type { LocaleResource } from '@nocobase/i18n';

import systemEnUS from './system/en-US.js';

const enUS = {
  // The template's own copy: the shell, the sign-in pages, shared components and the homepage. Keep it in
  // `./system/` so a template upgrade can replace it without touching the application's copy below.
  ...systemEnUS,
  ...fileUi,
  // The application's copy goes here, one group per feature. A shared group such as `navigation` is extended by
  // spreading the system one first, `navigation: { ...systemEnUS.navigation, orders: 'Orders' }`, since a group
  // written here replaces the system group of the same name rather than merging with it.
  app: { ...systemEnUS.app, title: 'Signal Deck' },
  settings: {
    ...systemEnUS.settings,
    title: 'Application settings',
    platform: 'Platform settings',
  },
  'navigation.brandHome': 'Signal Deck home',
  'auth.brandTitle': 'See what needs your attention',
  'auth.brandDescription':
    'A lightweight status board for websites, applications, servers, and scheduled jobs.',
  signalDeckHome: {
    description: 'A lightweight status board and personal alerting platform.',
  },
  taskReporting: {
    tasks: 'Task reporting',
    reports: 'Conversation turns',
    view: 'View',
    start: 'Start',
    finish: 'Report result',
    viewDescription: 'Read your own tasks and conversation turns.',
    startDescription: 'Register a new task or start another conversation turn.',
    finishDescription: 'Report a turn result and optionally close its task.',
    reporter: 'AI task reporter',
    reporterDescription:
      'Start turns and submit results without listing tasks.',
    role: 'Task reporter',
    pageTitle: 'Task activity',
    description: 'Review AI tasks, conversation results and elapsed time.',
    detail: 'Task details',
    children: 'Subtasks',
    title: 'Task',
    status: 'Status',
    startedAt: 'Started',
    finishedAt: 'Finished',
    duration: 'Elapsed',
    open: 'Not closed',
    succeeded: 'Succeeded',
    failed: 'Failed',
    unreported: 'End not reported',
    ended: 'Ended',
    exception: 'Exception',
    summary: 'Summary',
    source: 'Source',
    session: 'Session ID',
    result: 'Result',
    reason: 'Exception reason',
    runId: 'Turn ID',
    taskId: 'Task ID',
    closedAs: 'Task outcome reported',
    notFound: 'This task is unavailable or does not exist.',
    empty:
      'No tasks have been reported. Connect an agent to send the first turn.',
    emptyChildren: 'No subtasks have been reported.',
    emptyTurns: 'No conversation turns have been reported.',
    connect: 'Connect an agent',
    connectDescription:
      'Create a limited key using the AI task reporter template in Personal settings, then add the server URL and x-api-key header to your agent’s Streamable HTTP configuration.',
    endpoint: 'MCP server URL',
    keys: 'Open API keys',
    agentRules: 'Agent rules',
    rulesDescription:
      'Paste these rules into your agent’s project instructions so it reports every turn without reminders.',
    copy: 'Copy',
    copied: 'Copied.',
    copyFailed: 'Could not copy. Select and copy the text manually.',
    loadGuideFailed: 'Could not load the connection instructions.',
  },
  profile: {
    title: 'Profile',
    description: 'Manage the name and avatar shown in this application.',
    name: 'Display name',
    nameRequired: 'Enter a display name.',
    avatar: 'Avatar',
    avatarHint: 'Choose a JPEG, PNG or WebP image up to 10 MB.',
    changeAvatar: 'Upload avatar',
    removeAvatar: 'Remove avatar',
    cropTitle: 'Crop avatar',
    cropHint:
      'Drag or use the arrow keys to position the image. Adjust the zoom below.',
    cropArea: 'Image position',
    zoom: 'Zoom',
    saveAvatar: 'Save avatar',
    avatarSaved: 'Avatar updated.',
    invalidImage: 'Choose a readable JPEG, PNG or WebP image up to 10 MB.',
    avatarFailed: 'Could not save your avatar. Try again.',
    saved: 'Profile saved.',
    failed: 'Could not save your profile. Try again.',
  },
  accountInvitations: {
    title: 'User invitations',
    description:
      'Invite a person to this application. Assign roles from Users after they join.',
    email: 'Email address',
    submit: 'Invite user',
    existingUser:
      'This email already belongs to a user. No invitation was sent.',
    emailSent: 'Invitation email sent. You can also share the link privately.',
    linkOnly: 'Email was not sent. Share this invitation link privately.',
    unavailable:
      'No shareable link was returned. Check the invitation or try again.',
    link: 'Invitation link',
    copy: 'Copy link',
    copied: 'Invitation link copied.',
    copyFailed: 'Could not copy the link. Select and copy it manually.',
    failed: 'Could not create an invitation. Check the address and try again.',
  },
};

/**
 * The shape every locale of this application follows, derived from the English wording above.
 *
 * Anything a plugin does not translate falls back to this namespace, so a term defined here is reused everywhere
 * without each plugin repeating it.
 */
export type AppResource = LocaleResource<typeof enUS>;

export default enUS;
