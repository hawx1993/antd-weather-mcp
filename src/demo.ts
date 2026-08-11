import { DEFAULT_REF, encodePath, github } from './github.js';

type Repository = {
  full_name: string;
  description: string | null;
  default_branch: string;
  stargazers_count: number;
  open_issues_count: number;
  html_url: string;
  updated_at: string;
};

type Entry = {
  name: string;
  path: string;
  type: 'file' | 'dir';
};

type File = {
  type: string;
  encoding?: string;
  content?: string;
  html_url: string;
};

const repo = await github<Repository>('');
const entries = await github<Entry[]>(`/contents?ref=${encodeURIComponent(DEFAULT_REF)}`);
const packageFile = await github<File>(
  `/contents/${encodePath('package.json')}?ref=${encodeURIComponent(DEFAULT_REF)}`,
);

if (packageFile.encoding !== 'base64' || !packageFile.content) {
  throw new Error('无法读取 ant-design/package.json');
}

const packageJson = JSON.parse(Buffer.from(packageFile.content.replace(/\n/g, ''), 'base64').toString('utf8')) as {
  name: string;
  version: string;
};

console.log(`\n实时 MCP Demo · ${repo.full_name}`);
console.log('='.repeat(56));
console.log(`描述：${repo.description ?? '无'}`);
console.log(`默认分支：${repo.default_branch}`);
console.log(`Star：${repo.stargazers_count.toLocaleString()}`);
console.log(`最近更新：${repo.updated_at}`);
console.log(`\n根目录（${entries.length} 项）：`);
for (const entry of entries.slice(0, 12)) {
  console.log(`  ${entry.type === 'dir' ? '📁' : '📄'} ${entry.path}`);
}
console.log(`\npackage.json：${packageJson.name}@${packageJson.version}`);
console.log(`文件地址：${packageFile.html_url}`);
console.log('\n以上内容均来自本次 GitHub API 请求。\n');
