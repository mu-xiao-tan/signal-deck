import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  finishReportInput,
  operationHeaders,
  reportParams,
  startReportInput,
} from '../server/task-reporting-contract.js';

const base = new URL(
  process.env.SIGNAL_DECK_URL ?? 'https://signal-deck.woodcoal.cn/',
);
const key = process.env.SIGNAL_DECK_API_KEY;
if (!key)
  throw new Error('Set SIGNAL_DECK_API_KEY to a scoped Signal Deck API key.');
if (
  base.username ||
  base.password ||
  base.search ||
  base.hash ||
  (base.protocol !== 'https:' &&
    !(
      base.protocol === 'http:' &&
      ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname)
    ))
) {
  throw new Error('Use an HTTPS application URL or a local loopback HTTP URL.');
}
if (!base.pathname.endsWith('/')) base.pathname += '/';

const server = new McpServer({
  name: 'signal-deck-task-reporting',
  version: '1.0.0',
});
const operationKey = operationHeaders.shape['idempotency-key'].describe(
  'Timestamp in Unix milliseconds, a dot, then a UUID v4. Preserve and reuse this key and the same report on retry.',
);

async function send(path: string, keyOfOperation: string, report: unknown) {
  try {
    const response = await fetch(new URL(path, base), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key!,
        'idempotency-key': keyOfOperation,
      },
      body: JSON.stringify(report),
      redirect: 'error',
      signal: AbortSignal.timeout(15_000),
    });
    const body: unknown = await response.json();
    return {
      content: [{ type: 'text' as const, text: JSON.stringify(body) }],
      isError: !response.ok,
    };
  } catch {
    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify({
            error: {
              reason: 'REPORT_DELIVERY_UNKNOWN',
              message:
                'No valid API response was received. Retry with the same operationKey and report.',
            },
          }),
        },
      ],
      isError: true,
    };
  }
}

server.registerTool(
  'start_task_report',
  {
    description:
      'Call before each conversation turn. Explicitly start a main task, start a child under parentTaskId, or continue an existing taskId. Save the returned runId until the turn has been reported.',
    inputSchema: z.strictObject({ operationKey, report: startReportInput }),
  },
  ({ operationKey, report }) => send('api/taskReports', operationKey, report),
);

server.registerTool(
  'finish_task_report',
  {
    description:
      'Call after each conversation turn with its returned runId. Report the result; exceptions require a reason. Set taskOutcome only to explicitly close the task, not merely to end this turn.',
    inputSchema: z.strictObject({
      operationKey,
      runId: reportParams.shape.runId,
      report: finishReportInput,
    }),
  },
  ({ operationKey, runId, report }) =>
    send(`api/taskReports/${runId}/finish`, operationKey, report),
);

await server.connect(new StdioServerTransport());
