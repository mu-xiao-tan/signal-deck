import { z } from 'zod';

const id = z.uuidv4();
const text = (limit: number) => z.string().trim().min(1).max(limit);
const outcome = z.enum(['succeeded', 'failed']);
const time = z.iso.datetime();
const common = {
  source: text(100),
  sessionId: text(200),
  summary: text(1000),
};

export const startReportInput = z.discriminatedUnion('kind', [
  z.strictObject({ ...common, kind: z.literal('main'), title: text(200) }),
  z.strictObject({
    ...common,
    kind: z.literal('child'),
    parentTaskId: id,
    title: text(200),
  }),
  z.strictObject({ ...common, kind: z.literal('continue'), taskId: id }),
]);
export type StartReportInput = z.infer<typeof startReportInput>;

const resolution = { result: text(2000), taskOutcome: outcome.optional() };
export const finishReportInput = z.discriminatedUnion('status', [
  z.strictObject({ ...resolution, status: z.literal('ended') }),
  z.strictObject({
    ...resolution,
    status: z.literal('exception'),
    reason: text(1000),
  }),
]);
export type FinishReportInput = z.infer<typeof finishReportInput>;

export const operationHeaders = z.object({
  'idempotency-key': z
    .string()
    .regex(
      /^\d{13}\.[a-f\d]{8}-[a-f\d]{4}-4[a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i,
    ),
});
export const reportParams = z.object({ runId: id });
export const taskParams = z.object({ taskId: id });
export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export const taskQuery = pageQuery.extend({ parentTaskId: id.optional() });

export const startedReportView = z.object({
  runId: id,
  taskId: id,
  parentTaskId: id.nullable(),
  startedAt: time,
});
const finishedReportFields = {
  runId: id,
  taskId: id,
  finishedAt: time.nullable(),
  durationMs: z.number().int().nonnegative().nullable(),
  status: z.enum(['unreported', 'ended', 'exception']),
  result: z.string().nullable(),
  reason: z.string().nullable(),
  taskOutcome: outcome.nullable(),
};
export const reportView = z.object({
  ...finishedReportFields,
  startedAt: time,
  source: z.string(),
  sessionId: z.string(),
  summary: z.string(),
});
export const taskView = z.object({
  taskId: id,
  parentTaskId: id.nullable(),
  title: z.string(),
  startedAt: time,
  finishedAt: time.nullable(),
  durationMs: z.number().int().nonnegative().nullable(),
  outcome: outcome.nullable(),
});
export type StartedReportView = z.infer<typeof startedReportView>;
export type ReportView = z.infer<typeof reportView>;
export type TaskView = z.infer<typeof taskView>;
