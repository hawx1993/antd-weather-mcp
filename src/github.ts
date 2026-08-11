export const OWNER = 'ant-design';
export const REPO = 'ant-design';
export const DEFAULT_REF = 'master';
const API_BASE = `https://api.github.com/repos/${OWNER}/${REPO}`;

type GitHubError = { message?: string };

export async function github<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: {
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(process.env.GITHUB_TOKEN
        ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
        : {}),
    },
  });

  if (!response.ok) {
    const error = (await response.json().catch(() => ({}))) as GitHubError;
    throw new Error(`GitHub API ${response.status}: ${error.message ?? response.statusText}`);
  }

  return (await response.json()) as T;
}

export function encodePath(path: string) {
  return path.split('/').filter(Boolean).map(encodeURIComponent).join('/');
}
