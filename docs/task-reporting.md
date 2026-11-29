# AI 任务上报

信号台只记录客户端明确提交的主任务、子任务和对话轮次，不按来源、会话或摘要猜测归属。子任务只允许挂在主任务下。`taskId` 标识一件任务，`runId` 标识其中一次对话；跨会话继续用原 `taskId`，每轮拿新 `runId`。

## 鉴权

1. 管理员在用户管理中把「任务上报员」分配给需要上报的账号，不给默认成员角色授予全局权限。
2. 该账号进入「个人设置 → API 密钥」，使用「AI 任务上报」模板创建有到期时间的密钥。模板只允许提交开始和结束，不能查询任务；登录账号可查询自己的记录。每个客户端可以单独签发和撤销密钥。
3. 客户端用 `x-api-key` 发送密钥；不要把它写进项目配置、对话内容或源代码。接口文档见登录后的 `/api/swagger/docs`（路径相对于应用入口）。

## HTTP API

开始、结束都发送 JSON。每次逻辑写入使用一个 `Idempotency-Key`：`<13 位 Unix 毫秒>.<UUID v4>`，例如通过 Node.js 的 `` `${Date.now()}.${crypto.randomUUID()}` `` 生成。**先保存键和请求，再发出请求**；断线或回执丢失，原样重发。开始与结束各用不同键。

### 开始一轮 `POST /api/taskReports`

三种模式选一；都必填非空的 `source`、`sessionId` 和 `summary`：

```json
{
  "kind": "main",
  "title": "修复登录超时",
  "source": "OMP",
  "sessionId": "session-A",
  "summary": "定位超时原因"
}
```

- `main`：新建主任务，必填 `title`。
- `child`：新建子任务，必填 `title` 和 `parentTaskId`。
- `continue`：继续任务，只填已有 `taskId`，不传标题或父 ID。

成功返回 `201 { data: { taskId, runId, parentTaskId, startedAt } }`。客户端保存 `runId`，不要用 `taskId` 或会话 ID 代替。

### 结束一轮 `POST /api/taskReports/{runId}/finish`

```json
{ "status": "ended", "result": "修复并验证通过", "taskOutcome": "succeeded" }
```

```json
{ "status": "exception", "result": "未完成排查", "reason": "执行器被中断" }
```

- `status` 为 `ended` 或 `exception`；两者都需要结果摘要 `result`。异常必须同时提供非空 `reason`。
- `taskOutcome` 可省略；只有确认任务交付或失败时才传 `succeeded` 或 `failed`。轮次正常结束不等于任务完成，轮次异常也不等于任务失败。
- 任务结单后拒绝开启该任务的新轮次；已开始的轮次仍可补报。结单不改变子任务的结果，也不替它们填结束时间。
- 服务端按接收时间计算 `durationMs`。轮次和任务分别计时，任务耗时包含两轮之间的等待，不是子任务耗时之和。未收到结束的轮次是 `unreported`，耗时为 `null`。

### 查询（需要「查看」权限）

- `GET /api/reportedTasks`：主任务；`?parentTaskId=...` 查其子任务。
- `GET /api/reportedTasks/{taskId}`：任务整体状态和耗时。
- `GET /api/reportedTasks/{taskId}/reports`：该任务的轮次，支持 `page`、`pageSize`。
- `GET /api/taskReports/{runId}`：单轮结果、异常原因和耗时。

### 不合规提交与重报

`400 INVALID_INPUT` 的 `error.fieldViolations` 指明错在哪个字段。非法父任务、已结单、无权限或 ID 不存在也会明确拒绝，不补猜或写入部分结果。被明确拒绝且未落库的请求可以修正后提交；超时、断线或未知结果则先原样重发，不要换新键。24 小时后不会重放该回执，应由有查看权限的账号核对记录后再决定，不要盲目新建。已结束轮次允许重复提交完全相同的结果，但拒绝以不同结果覆盖。

## MCP（stdio）

在有本项目源码和依赖的客户端机器，把工作目录设为项目根目录。将 `SIGNAL_DECK_API_KEY` 注入 MCP 子进程环境；`SIGNAL_DECK_URL` 可设置为应用完整入口（含基础路径），默认 `https://signal-deck.woodcoal.cn/`。

```bash
node --import tsx cli/task-reporting-mcp.ts
```

注册两个工具：`start_task_report({ operationKey, report })` 和 `finish_task_report({ operationKey, runId, report })`。`report` 与 HTTP JSON 相同。客户端在每轮前后调用并保存回执；MCP 不会自动监听未配置的 AI 客户端，也不会从聊天文字补报。
