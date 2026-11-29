import {
  authenticationToken,
  type AuthEnv,
} from '@nocobase/app-plugin-authentication';
import {
  authorizationToken,
  type AuthorizationEnv,
} from '@nocobase/app-plugin-authorization/server';
import type { Application } from '@nocobase/app-server/application';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { z } from 'zod';
import {
  ApiError,
  apiErrorResponse,
  apiErrorResponses,
  apiValidator,
  dataResponse,
  defineApiRoutes,
  defineRootRoutes,
  describeRoute,
  executeIdempotentMutation,
  listResponse,
  type AppApiRouteContribution,
  type AppRootRouteContribution,
  toApiError,
} from '@nocobase/app-server/router';
import {
  databaseManagerToken,
  type DatabaseConnection,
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
import type {
  FinishReportInput,
  ReportView,
  StartReportInput,
} from '../task-reporting-contract.js';
import {
  taskReportingAgentRules,
  taskReportingMcpPath,
} from '../task-reporting-agent.js';

type Access = {
  ownerId: string;
  tasks: RepositoryPolicy;
  reports: RepositoryPolicy;
};
type RequestEnv = AuthEnv & AuthorizationEnv;
type Env = RequestEnv & { Variables: { taskAccess: Access } };
const tags = ['Task reporting'];

async function authorizeReporting(
  authz: AuthorizationEnv['Variables']['authz'],
  ownerId: string | undefined,
  action: 'start' | 'finish' | 'view',
): Promise<Access> {
  const { principal, keyScope } = authz.identity;
  const decision = await authz.authorize({
    resource: reportingResource,
    action,
  });
  const tasks = decision.conditions?.database?.reportedTasks;
  const reports = decision.conditions?.database?.taskReports;
  if (
    !ownerId ||
    principal.type !== 'user' ||
    decision.effect === 'deny' ||
    !tasks ||
    !reports ||
    (keyScope && keyScope.objects(reportingResource.id) !== 'all')
  ) {
    throw new ApiError({
      status: 'PERMISSION_DENIED',
      reason: 'TASK_REPORTING_DENIED',
      domain: 'signal-deck',
      message:
        'This identity cannot perform the requested task reporting operation.',
    });
  }
  return { ownerId, tasks, reports };
}

function reportingWrites(connection: DatabaseConnection, appName: string) {
  return {
    async start(
      access: Access,
      key: string,
      input: StartReportInput,
    ): Promise<StartedReportView> {
      try {
        const { data } = await executeIdempotentMutation<StartedReportView>({
          connection,
          key,
          input,
          principal: `${appName}:task-reporting:${access.ownerId}`,
          operation: 'start',
          authorize: () => {
            /* 调用方已检查同一请求的权限。 */
          },
          authorizeReplay: async (previous) => {
            const reporting = new TaskReporting(connection, access);
            await reporting.task(previous.taskId);
            await reporting.report(previous.runId);
          },
          execute: (transaction) =>
            new TaskReporting(transaction, access).start(input),
        });
        return data;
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
    async finish(
      access: Access,
      key: string,
      runId: string,
      input: FinishReportInput,
    ): Promise<ReportView> {
      const { data } = await executeIdempotentMutation<ReportView>({
        connection,
        key,
        input,
        principal: `${appName}:task-reporting:${access.ownerId}`,
        operation: `finish:${runId}`,
        authorize: () => {
          /* 调用方已检查同一请求的权限。 */
        },
        authorizeReplay: async () => {
          await new TaskReporting(connection, access).report(runId);
        },
        execute: (transaction) =>
          new TaskReporting(transaction, access).finish(runId, input),
      });
      return data;
    },
  };
}

export const taskReportingRoutes: AppApiRouteContribution<Application> =
  defineApiRoutes((app) => {
    const routes = new Hono<Env>();
    const auth = app.container.resolve(authenticationToken);
    const authorization = app.container.resolve(authorizationToken);
    const connection = app.container.resolve(databaseManagerToken).connection();
    const writes = reportingWrites(connection, app.appName);
    const authenticate = auth.required({ scopedKeys: true });
    const identify = authorization.middleware();

    function permit(
      action: 'start' | 'finish' | 'view',
    ): MiddlewareHandler<Env> {
      return async (c, next) => {
        c.set(
          'taskAccess',
          await authorizeReporting(c.var.authz, c.var.auth?.user.id, action),
        );
        await next();
      };
    }

    routes.get(
      '/taskReporting/connection',
      authenticate,
      identify,
      permit('view'),
      describeRoute({
        tags,
        summary: 'Get the remote MCP connection instructions',
        operationId: 'getTaskReportingConnection',
        responses: {
          ...apiErrorResponses,
          '200': dataResponse(
            z.object({ path: z.string(), rules: z.string() }),
          ),
        },
      }),
      (c) =>
        c.json({
          data: { path: taskReportingMcpPath, rules: taskReportingAgentRules },
        }),
    );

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
      async (c) =>
        c.json(
          {
            data: await writes.start(
              c.var.taskAccess,
              c.req.valid('header')['idempotency-key'],
              c.req.valid('json'),
            ),
          },
          201,
        ),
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
      async (c) =>
        c.json({
          data: await writes.finish(
            c.var.taskAccess,
            c.req.valid('header')['idempotency-key'],
            c.req.valid('param').runId,
            c.req.valid('json'),
          ),
        }),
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

const replyToTool = async <T extends object>(write: () => Promise<T>) => {
  try {
    const body = { data: await write() };
    return {
      structuredContent: body,
      content: [{ type: 'text' as const, text: JSON.stringify(body) }],
    };
  } catch (error) {
    const refusal = toApiError(error);
    if (!refusal || refusal.code >= 500)
      throw new Error(
        'The report could not be confirmed. Retry the same arguments and operation key.',
        { cause: error },
      );
    const body = { error: refusal.toPayload() };
    return {
      isError: true,
      content: [{ type: 'text' as const, text: JSON.stringify(body) }],
    };
  }
};

export const taskReportingMcpRoutes: AppRootRouteContribution<Application> =
  defineRootRoutes((app) => {
    const routes = new Hono<RequestEnv>();
    const auth = app.container.resolve(authenticationToken);
    const authz = app.container.resolve(authorizationToken);
    const writes = reportingWrites(
      app.container.resolve(databaseManagerToken).connection(),
      app.appName,
    );
    const configuredOrigin = app.config.get<string>('app.publicOrigin');
    const publicOrigin = configuredOrigin
      ? new URL(configuredOrigin).origin
      : undefined;
    const operationKey = operationHeaders.shape['idempotency-key'].describe(
      'Unix milliseconds, a dot, then a UUID v4. Reuse the key with the same arguments on retry.',
    );

    routes.all(
      taskReportingMcpPath,
      async (c, next) => {
        const origin = c.req.header('origin');
        c.header('Cache-Control', 'no-store');
        if (origin !== undefined && origin !== publicOrigin)
          return c.json(
            {
              jsonrpc: '2.0',
              id: null,
              error: { code: -32000, message: 'Origin not allowed.' },
            },
            403,
          );
        // 只接受显式密钥，不允许浏览器 Cookie 或 Bearer 登录会话替代它。
        if (
          !c.req.header('x-api-key') ||
          c.req.header('cookie') ||
          c.req.header('authorization')
        )
          return c.json(
            {
              jsonrpc: '2.0',
              id: null,
              error: {
                code: -32000,
                message: 'Send a scoped key in x-api-key.',
              },
            },
            401,
          );
        await next();
      },
      auth.required({ scopedKeys: true }),
      authz.middleware(),
      async (c) => {
        const { keyScope } = c.var.authz.identity;
        if (
          !keyScope?.permissions ||
          keyScope.personless ||
          (!keyScope.allows(reportingResource, 'start') &&
            !keyScope.allows(reportingResource, 'finish'))
        )
          return c.json(
            {
              jsonrpc: '2.0',
              id: null,
              error: {
                code: -32000,
                message: 'A scoped task reporting key is required.',
              },
            },
            403,
          );

        const mcp = new McpServer(
          { name: 'signal-deck-task-reporting', version: '1.0.0' },
          { instructions: taskReportingAgentRules },
        );
        const context = c.var.authz;
        const ownerId = c.var.auth?.user.id;
        if (keyScope.allows(reportingResource, 'start')) {
          mcp.registerTool(
            'start_task_report',
            {
              description:
                'Start a turn for a new main task, a child task, or an existing task. Save the returned taskId and runId.',
              inputSchema: z.strictObject({
                operationKey,
                report: startReportInput,
              }),
            },
            ({ operationKey, report }) =>
              replyToTool(async () =>
                writes.start(
                  await authorizeReporting(context, ownerId, 'start'),
                  operationKey,
                  report,
                ),
              ),
          );
        }
        if (keyScope.allows(reportingResource, 'finish')) {
          mcp.registerTool(
            'finish_task_report',
            {
              description:
                'Finish the turn identified by runId. An exception requires a reason. Set taskOutcome only to close the task itself.',
              inputSchema: z.strictObject({
                operationKey,
                runId: reportParams.shape.runId,
                report: finishReportInput,
              }),
            },
            ({ operationKey, runId, report }) =>
              replyToTool(async () =>
                writes.finish(
                  await authorizeReporting(context, ownerId, 'finish'),
                  operationKey,
                  runId,
                  report,
                ),
              ),
          );
        }
        const transport = new WebStandardStreamableHTTPServerTransport({
          enableJsonResponse: true,
          maxRequestBodySize: 32 * 1024,
        });
        try {
          await mcp.connect(transport);
          return await transport.handleRequest(c.req.raw);
        } finally {
          await mcp.close();
        }
      },
    );
    return new Hono().route('/', routes);
  });
