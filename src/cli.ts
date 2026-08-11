#!/usr/bin/env node

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const serverName = process.argv[2];
const serverFile = serverName === 'weather' ? 'weather.js' : serverName === 'antd' ? 'index.js' : null;

if (!serverFile) {
  console.error('用法：antd-weather-mcp <antd|weather>');
  process.exit(1);
}

const serverPath = join(dirname(fileURLToPath(import.meta.url)), serverFile);
const child = spawn(process.execPath, [serverPath], {
  env: process.env,
  stdio: 'inherit',
});

child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code ?? 1);
});
