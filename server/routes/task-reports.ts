import {
  authenticationToken,
  type AuthEnv,
} from '@nocobase/app-plugin-authentication';
import {
  authorizationToken,
  type AuthorizationEnv,
} from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  describeRoute,
  executeIdempotentMutation,
  listResponse,
  type AppApiRouteContribution,
} from '@nocobase/app-server/router';
import {
  databaseManagerToken,
  isUniqueConstraintViolation,
  type RepositoryPolicy,
} from '@nocobase/db';
import { Hono, type MiddlewareHandler } from 'hono';
import {
  TaskReporting,
  reportingResource,
} from '../providers/task-reporting.js';
import {
  finishReportInput,
  operationHeaders,
  pageQuery,
  reportParams,
  reportView,
  startReportInput,
  startedReportView,
  taskParams,
  taskQuery,
  taskView,
  type StartedReportView,
} from '../task-reporting-contract.js';

type Env = AuthEnv &
  AuthorizationEnv & {
    Variables: {
      taskAccess: {
        ownerId: string;
        tasks: RepositoryPolicy;
        reports: RepositoryPolicy;
      };
    };
  };
const tags = ['Task reporting'];

export const taskReportingRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const routes = new Hono<Env>();
    const auth = app.container.resolve(authenticationToken);
    const authorization = app.container.resolve(authorizationToken);
    const connection = app.container.resolve(databaseManagerToken).connection();
    const authenticate = auth.required({ scopedKeys: true });
    const identify = authorization.middleware();

    function permit(
      action: 'start' | 'finish' | 'view',
    ): MiddlewareHandler<Env> {
      return async (c, next) => {
        const context = c.var.authz;
        const actor = context.identity;
        const decision = await context.authorize({
          resource: reportingResource,
          action,
        });
        const tasks = decision.conditions?.database?.reportedTasks;
        const reports = decision.conditions?.database?.taskReports;
        if (
          !c.var.auth ||
          actor.principal.type !== 'user' ||
          decision.effect === 'deny' ||
          !tasks ||
          !reports ||
          (actor.keyScope &&
            actor.keyScope.objects(reportingResource.id) !== 'all')
        ) {
          throw new ApiError({
            status: 'PERMISSION_DENIED',
            reason: 'TASK_REPORTING_DENIED',
            domain: 'signal-deck',
            message:
              'This identity cannot perform the requested task reporting operation.',
          });
        }
        c.set('taskAccess', { ownerId: c.var.auth.user.id, tasks, reports });
        await next();
      };
    }

    routes.post(
      '/taskReports',
      authenticate,
      identify,
      permit('start'),
      describeRoute({
        tags,
        summary: 'Start a conversation turn',
        operationId: 'startTaskReport',
        responses: {
          ...apiErrorResponses,
          '201': dataResponse(startedReportView),
          '400': apiErrorResponse(
            400,
            'Invalid input, retry key, task reference or task state.',
          ),
          '409': apiErrorResponse(409),
        },
      }),
      apiValidator('header', operationHeaders),
      apiValidator('json', startReportInput),
      async (c) => {
        const input = c.req.valid('json');
        const access = c.var.taskAccess;
        try {
          const { data } = await executeIdempotentMutation<StartedReportView>({
            connection,
            input,
            key: c.req.valid('header')['idempotency-key'],
            principal: `${app.appName}:task-reporting:${access.ownerId}`,
            operation: 'start',
            authorize: () => {
              /* 入口中间件已检查当前权限。 */
            },
            authorizeReplay: async (previous) => {
              const reporting = new TaskReporting(connection, access);
              await reporting.task(previous.taskId);
              await reporting.report(previous.runId);
            },
            execute: (transaction) =>
              new TaskReporting(transaction, access).start(input),
          });
          return c.json({ data }, 201);
        } catch (error) {
          if (!isUniqueConstraintViolation(error)) throw error;
          throw new ApiError({
            status: 'ALREADY_EXISTS',
            reason: 'TASK_REPORT_ID_CONFLICT',
            domain: 'signal-deck',
            message: 'A generated task or turn ID already exists.',
            cause: error,
          });
        }
      },
    );

    routes.post(
      '/taskReports/:runId/finish',
      authenticate,
      identify,
      permit('finish'),
      describeRoute({
        tags,
        summary: 'Report the result of a conversation turn',
        operationId: 'finishTaskReport',
        responses: {
          ...apiErrorResponses,
          '200': dataResponse(reportView),
          '400': apiErrorResponse(
            400,
            'Invalid input, retry key or conflicting task outcome.',
          ),
          '404': apiErrorResponse(404),
          '409': apiErrorResponse(409),
        },
      }),
      apiValidator('header', operationHeaders),
      apiValidator('param', reportParams),
      apiValidator('json', finishReportInput),
      async (c) => {
        const { runId } = c.req.valid('param');
        const input = c.req.valid('json');
        const access = c.var.taskAccess;
        const { data } = await executeIdempotentMutation({
          connection,
          input,
          key: c.req.valid('header')['idempotency-key'],
          principal: `${app.appName}:task-reporting:${access.ownerId}`,
          operation: `finish:${runId}`,
          authorize: () => {
            /* 入口中间件已检查当前权限。 */
          },
          authorizeReplay: async () => {
            await new TaskReporting(connection, access).report(runId);
          },
          execute: (transaction) =>
            new TaskReporting(transaction, access).finish(runId, input),
        });
        return c.json({ data });
      },
    );

    routes.get(
      '/taskReports/:runId',
      authenticate,
      identify,
      permit('view'),
      describeRoute({
        tags,
        summary: 'Get one conversation turn',
        operationId: 'getTaskReport',
        responses: {
          ...apiErrorResponses,
          '200': dataResponse(reportView),
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', reportParams),
      async (c) =>
        c.json({
          data: await new TaskReporting(connection, c.var.taskAccess).report(
            c.req.valid('param').runId,
          ),
        }),
    );

    routes.get(
      '/reportedTasks',
      authenticate,
      identify,
      permit('view'),
      describeRoute({
        tags,
        summary: 'List main tasks or direct children',
        operationId: 'listReportedTasks',
        responses: {
          ...apiErrorResponses,
          '200': listResponse(taskView),
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('query', taskQuery),
      async (c) => {
        const { page, pageSize, parentTaskId } = c.req.valid('query');
        const reporting = new TaskReporting(connection, c.var.taskAccess);
        if (parentTaskId) await reporting.task(parentTaskId);
        return c.json(await reporting.listTasks(page, pageSize, parentTaskId));
      },
    );

    routes.get(
      '/reportedTasks/:taskId',
      authenticate,
      identify,
      permit('view'),
      describeRoute({
        tags,
        summary: 'Get one task and its overall outcome',
        operationId: 'getReportedTask',
        responses: {
          ...apiErrorResponses,
          '200': dataResponse(taskView),
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', taskParams),
      async (c) =>
        c.json({
          data: await new TaskReporting(connection, c.var.taskAccess).task(
            c.req.valid('param').taskId,
          ),
        }),
    );

    routes.get(
      '/reportedTasks/:taskId/reports',
      authenticate,
      identify,
      permit('view'),
      describeRoute({
        tags,
        summary: 'List conversation turns for a task',
        operationId: 'listTaskReports',
        responses: {
          ...apiErrorResponses,
          '200': listResponse(reportView),
          '404': apiErrorResponse(404),
        },
      }),
      apiValidator('param', taskParams),
      apiValidator('query', pageQuery),
      async (c) => {
        const { page, pageSize } = c.req.valid('query');
        return c.json(
          await new TaskReporting(connection, c.var.taskAccess).listReports(
            c.req.valid('param').taskId,
            page,
            pageSize,
          ),
        );
      },
    );
    return new Hono().route('/', routes);
  });
