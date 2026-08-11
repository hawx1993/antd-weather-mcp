import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const question = process.argv.slice(2).join(' ') ||
  '请通过 MCP 读取 ant-design 仓库 components/button 目录，并说明 Button 组件的入口文件是什么。';
const model = process.env.DEEPSEEK_MODEL ?? 'deepseek-v4-flash';
const currentDir = dirname(fileURLToPath(import.meta.url));
const serverPath = join(currentDir, 'index.js');

if (!process.env.DEEPSEEK_API_KEY) {
  throw new Error('请先在 .env.local 设置 DEEPSEEK_API_KEY');
}

const mcpClient = new Client({ name: 'antd-agent-demo', version: '1.0.0' });
const mcpTransport = new StdioClientTransport({
  command: process.execPath,
  args: [serverPath],
  env: process.env as Record<string, string>,
});

await mcpClient.connect(mcpTransport);
const { tools: mcpTools } = await mcpClient.listTools();

console.log('Agent 已通过 MCP Client 连接 MCP Server');
console.log(`发现工具：${mcpTools.map((tool) => tool.name).join(', ')}`);
console.log(`用户问题：${question}\n`);

const tools = mcpTools.map((tool) => ({
  type: 'function' as const,
  name: tool.name,
  description: tool.description ?? `调用 MCP 工具 ${tool.name}`,
  parameters: tool.inputSchema,
  strict: false,
}));

type ToolCall = {
  id: string;
  type: 'function';
  function: { name: string; arguments: string };
};

type ChatMessage = {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | null;
  tool_calls?: ToolCall[];
  tool_call_id?: string;
};

type ChatResponse = {
  choices: Array<{ message: ChatMessage & { tool_calls?: ToolCall[] } }>;
};

async function askModel(messages: ChatMessage[]): Promise<ChatResponse> {
  const response = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages,
      tools: tools.map(({ type, name, description, parameters }) => ({
        type,
        function: { name, description, parameters },
      })),
    }),
  });

  if (!response.ok) {
    throw new Error(`OpenAI API ${response.status}: ${await response.text()}`);
  }
  return (await response.json()) as ChatResponse;
}

const messages: ChatMessage[] = [
  {
    role: 'system',
    content: [
      '你是一个会使用 MCP 工具的代码仓库 Agent。',
      '必须优先使用 MCP 工具获取 ant-design 仓库信息，不要凭记忆猜测。',
      '回答中简要说明你调用了哪些工具。',
    ].join('\n'),
  },
  { role: 'user', content: question },
];

let response = await askModel(messages);

for (let round = 0; round < 8; round += 1) {
  const message = response.choices[0]?.message;
  const calls = message?.tool_calls ?? [];
  if (calls.length === 0) break;

  messages.push(message);
  for (const call of calls) {
    const args = JSON.parse(call.function.arguments || '{}') as Record<string, unknown>;
    console.log(`Agent → MCP Server: ${call.function.name}(${JSON.stringify(args)})`);
    const result = await mcpClient.callTool({ name: call.function.name, arguments: args });
    const output = JSON.stringify(result);
    console.log(`MCP Server → Agent: ${output.slice(0, 500)}${output.length > 500 ? '…' : ''}\n`);
    messages.push({ role: 'tool', tool_call_id: call.id, content: output });
  }

  response = await askModel(messages);
}

console.log('最终回答：\n');
console.log(response.choices[0]?.message.content ?? '模型没有返回文本回答。');
await mcpClient.close();
