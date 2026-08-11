import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { DEFAULT_REF, encodePath, github } from './github.js';

function text(value: string) {
  return { content: [{ type: 'text' as const, text: value }] };
}

const server = new McpServer({
  name: 'antd-github-reader',
  version: '1.0.0',
});

server.registerTool(
  'get_repository',
  {
    description: '实时读取 ant-design/ant-design 仓库的基本信息。',
    inputSchema: {},
  },
  async () => {
    const repo = await github<{
      full_name: string;
      description: string | null;
      default_branch: string;
      stargazers_count: number;
      open_issues_count: number;
      html_url: string;
      updated_at: string;
    }>('');

    return text(JSON.stringify(repo, null, 2));
  },
);

server.registerTool(
  'list_directory',
  {
    description: '实时读取 ant-design/ant-design 仓库某个目录的文件列表。',
    inputSchema: {
      path: z.string().default('').describe('目录路径，例如 components/button；根目录传空字符串'),
      ref: z.string().default(DEFAULT_REF).describe('分支、tag 或 commit SHA'),
    },
  },
  async ({ path, ref }) => {
    const encodedPath = encodePath(path);
    const query = `?ref=${encodeURIComponent(ref)}`;
    const entries = await github<Array<{
      name: string;
      path: string;
      type: 'file' | 'dir';
      size?: number;
      html_url: string;
    }>>(`/contents/${encodedPath}${query}`);

    return text(JSON.stringify(entries.map(({ name, path: itemPath, type, size, html_url }) => ({
      name,
      path: itemPath,
      type,
      ...(size === undefined ? {} : { size }),
      url: html_url,
    })), null, 2));
  },
);

server.registerTool(
  'read_file',
  {
    description: '实时读取 ant-design/ant-design 仓库中的文本文件内容。',
    inputSchema: {
      path: z.string().min(1).describe('文件路径，例如 components/button/button.tsx'),
      ref: z.string().default(DEFAULT_REF).describe('分支、tag 或 commit SHA'),
    },
  },
  async ({ path, ref }) => {
    const encodedPath = encodePath(path);
    const file = await github<{
      type: string;
      size: number;
      encoding?: string;
      content?: string;
      html_url: string;
    }>(`/contents/${encodedPath}?ref=${encodeURIComponent(ref)}`);

    if (file.type !== 'file' || file.content === undefined) {
      throw new Error(`${path} 不是可读取的普通文件`);
    }

    if (file.encoding !== 'base64') {
      throw new Error(`暂不支持 GitHub 返回的编码格式: ${file.encoding ?? 'unknown'}`);
    }

    const content = Buffer.from(file.content.replace(/\n/g, ''), 'base64').toString('utf8');
    return text(`${path}\n\n${content}\n\nGitHub: ${file.html_url}`);
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
