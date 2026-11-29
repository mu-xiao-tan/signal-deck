# AI 任务上报

信号台只记录客户端明确提交的主任务、子任务和对话轮次，不按来源、会话或摘要猜测归属。子任务只允许挂在主任务下。`taskId` 标识一件任务，`runId` 标识其中一次对话；跨会话继续用原 `taskId`，每轮拿新 `runId`。

## 接入智能体

1. 管理员在用户管理中把「任务上报员」分配给指定账号。该角色可进入「任务记录」，只能查看自己的任务和轮次；默认成员没有这项权限。
2. 登录后，进入「任务记录 → 接入智能体」。从「个人设置 → API 密钥」用「AI 任务上报」模板创建限权密钥。密钥只允许开始和结束上报，不可查询任务；每个客户端可独立签发、撤销。
3. 在支持 **Streamable HTTP** 与自定义请求头的 MCP 客户端配置服务地址（开发环境为 `https://signal-deck.woodcoal.cn/mcp/task-reporting`）和 `x-api-key`。不需要项目源码、Node.js 或本地桥接进程。
4. 从页面复制「智能体规则」，保存到客户端的项目指令（如 `AGENTS.md` 或 `CLAUDE.md`）。服务端也在 MCP 初始化时发送同一份规则，但不是所有客户端都把初始化说明交给模型。密钥放客户端的私有配置或密钥管理，不写进规则、对话或版本库。

支持 `mcpServers` JSON 的客户端示例（字段格式以客户端为准）：

```json
{
  "mcpServers": {
    "signal-deck": {
      "type": "http",
      "url": "https://signal-deck.woodcoal.cn/mcp/task-reporting",
      "headers": { "x-api-key": "<在本地填入限权密钥>" }
    }
  }
}
```

连接后应能发现 `start_task_report({ operationKey, report })` 和 `finish_task_report({ operationKey, runId, report })`。两者的 `report` 与下方 HTTP JSON 相同，操作键格式与 `Idempotency-Key` 相同。成功时读取返回的 `data`；失败时先看工具错误，不将工具调用完成当作上报成功。

### 看效果

让 Agent 处理一次简单任务，或显式要求它调用上述两个工具做一次试报。打开 [任务记录](https://signal-deck.woodcoal.cn/tasks)，点击任务名称，检查主子关系、轮次状态、结果、异常原因和各自耗时。长时间未收到结束仍是「未收到结束上报」，不会自动判失败。

规则约束 Agent 正常运行时的行为；MCP 本身不会监听客户端对话，更不能在 Agent 进程被杀后代报。要强制捕获此类中断，应由接入方的宿主钩子记录。

HTTP 直接调用和查询仍可使用，接口文档在登录后的 `/api/swagger/docs`。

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
