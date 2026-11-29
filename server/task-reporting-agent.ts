export const taskReportingMcpPath = '/mcp/task-reporting';

// MCP 初始化说明与网页复制的持久规则共用一份内容。
export const taskReportingAgentRules = `# 信号台 · AI 任务上报

- 每轮对话开始，在执行任务或回复前调用 \`start_task_report\`。明确新建主任务（\`main\`）、新建子任务（\`child\`，带 \`parentTaskId\`），或继续已有任务（\`continue\`，带 \`taskId\`）。跨会话继续同一任务时复用 \`taskId\`，不要按标题猜归属；不确定时先澄清。
- 提交来源、会话 ID 和一行简述。来源用客户端名；若宿主不提供会话 ID，为当前会话生成并复用一个本地标识。保存返回的 \`taskId\` 和本轮 \`runId\`。
- 回复前用同一 \`runId\` 调用 \`finish_task_report\`，带上本轮结果。正常结束用 \`ended\`；本轮异常用 \`exception\` 并填写非空 \`reason\`。只是讨论、等待确认或未交付时，省略 \`taskOutcome\`；明确结单时才填 \`succeeded\` 或 \`failed\`。
- 开始和结束各使用一个新的 \`operationKey\`（13 位 Unix 毫秒、点、UUID v4），先保存请求再发送；未确认送达时，用原键和原参数重试。明确的校验拒绝按字段修正后再提交。失败时如实反馈，不伪造回执，不上传密钥、完整对话或敏感信息。`;
