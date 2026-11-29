import ConversationSharingProvider from './conversation-sharing.js';
import SubmissionProvider from './submission.js';
import TaskReportingProvider from './task-reporting.js';
import type { ApplicationServiceProviderConstructor } from '@nocobase/app-server/application';

const serviceProviders: readonly ApplicationServiceProviderConstructor[] = [
  SubmissionProvider,
  ConversationSharingProvider,
  TaskReportingProvider,
];

export default serviceProviders;
