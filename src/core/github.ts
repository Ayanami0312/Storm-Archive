import type { CommitInfo, SourceConfig } from './types';

export type GithubErrorKind =
  | 'abort'
  | 'network'
  | 'not-found'
  | 'rate-limit'
  | 'forbidden'
  | 'http'
  | 'invalid-response';

export class GithubError extends Error {
  kind: GithubErrorKind;
  status?: number;
  resetAt?: number;
  url?: string;

  constructor(
    kind: GithubErrorKind,
    message: string,
    options: { status?: number; resetAt?: number; url?: string } = {},
  ) {
    super(message);
    this.name = 'GithubError';
    this.kind = kind;
    this.status = options.status;
    this.resetAt = options.resetAt;
    this.url = options.url;
  }
}

export interface TreeEntry {
  path: string;
  mode: string;
  type: 'blob' | 'tree' | 'commit';
  sha: string;
  size?: number;
}

export interface GitTree {
  sha: string;
  truncated: boolean;
  entries: TreeEntry[];
}

const API_VERSION = '2022-11-28';

function joinUrl(base: string, path: string): string {
  return `${base.replace(/\/+$/, '')}${path}`;
}

function encodePath(path: string): string {
  return path
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

export function repoWebUrl(source: Pick<SourceConfig, 'owner' | 'repo'>, path = ''): string {
  return `https://github.com/${source.owner}/${source.repo}${path ? `/${path}` : ''}`;
}

export function commitWebUrl(
  source: Pick<SourceConfig, 'owner' | 'repo'>,
  sha: string,
): string {
  return repoWebUrl(source, `commit/${sha}`);
}

export function rawTemplates(source: SourceConfig): string[] {
  const templates = [
    source.mirrorTemplate.trim(),
    'https://raw.githubusercontent.com/{owner}/{repo}/{ref}/{path}',
    'https://cdn.jsdelivr.net/gh/{owner}/{repo}@{ref}/{path}',
  ].filter(Boolean);
  return Array.from(new Set(templates));
}

export function buildRawUrls(source: SourceConfig, ref: string, path: string): string[] {
  return rawTemplates(source).map((template) =>
    template
      .replaceAll('{owner}', encodeURIComponent(source.owner))
      .replaceAll('{repo}', encodeURIComponent(source.repo))
      .replaceAll('{ref}', encodeURIComponent(ref))
      .replaceAll('{path}', encodePath(path)),
  );
}

function abortError(): GithubError {
  return new GithubError('abort', '请求已取消');
}

function timeoutSignal(external: AbortSignal | undefined, timeoutMs: number): {
  signal: AbortSignal;
  cleanup: () => void;
} {
  const controller = new AbortController();
  const onExternalAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener('abort', onExternalAbort, { once: true });
  }
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  return {
    signal: controller.signal,
    cleanup: () => {
      window.clearTimeout(timer);
      external?.removeEventListener('abort', onExternalAbort);
    },
  };
}

interface ApiOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

function parseRateReset(headers: Headers): number | undefined {
  const reset = headers.get('x-ratelimit-reset');
  if (!reset) return undefined;
  const seconds = Number(reset);
  return Number.isFinite(seconds) ? seconds * 1000 : undefined;
}

async function githubApi<T>(
  source: SourceConfig,
  path: string,
  options: ApiOptions = {},
): Promise<T> {
  const url = joinUrl(source.apiBase || 'https://api.github.com', path);
  const { signal, cleanup } = timeoutSignal(options.signal, options.timeoutMs ?? 30000);
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': API_VERSION,
  };
  if (source.token.trim()) headers.Authorization = `Bearer ${source.token.trim()}`;

  let response: Response;
  try {
    response = await fetch(url, { headers, signal });
  } catch (error) {
    cleanup();
    if (options.signal?.aborted) throw abortError();
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new GithubError('network', '连接 GitHub API 超时，请检查网络或配置加速节点');
    }
    throw new GithubError('network', `无法连接 GitHub API：${(error as Error)?.message ?? '网络错误'}`);
  }
  cleanup();

  if (!response.ok) {
    const rateRemaining = response.headers.get('x-ratelimit-remaining');
    const resetAt = parseRateReset(response.headers);
    let apiMessage = '';
    try {
      const body = await response.json();
      apiMessage = typeof body?.message === 'string' ? body.message : '';
    } catch {
      /* ignore non-json errors */
    }
    if (response.status === 403 && (rateRemaining === '0' || /rate limit/i.test(apiMessage))) {
      throw new GithubError('rate-limit', 'GitHub API 访问频率受限（未登录每小时 60 次）', {
        status: 403,
        resetAt,
        url,
      });
    }
    if (response.status === 404) {
      throw new GithubError('not-found', '找不到仓库、分支或提交，请检查数据源设置', {
        status: 404,
        url,
      });
    }
    if (response.status === 401 || response.status === 403) {
      throw new GithubError('forbidden', apiMessage || 'GitHub 拒绝访问，请检查访问令牌或仓库权限', {
        status: response.status,
        resetAt,
        url,
      });
    }
    throw new GithubError('http', apiMessage || `GitHub API 返回错误 ${response.status}`, {
      status: response.status,
      resetAt,
      url,
    });
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new GithubError('invalid-response', 'GitHub API 返回了无法解析的数据', { url });
  }
}

interface CommitApiResponse {
  sha: string;
  html_url?: string;
  commit?: {
    message?: string;
    author?: { name?: string; date?: string };
    committer?: { name?: string; date?: string };
  };
  author?: { login?: string } | null;
}

export async function fetchLatestCommit(
  source: SourceConfig,
  options: ApiOptions = {},
): Promise<CommitInfo> {
  const data = await githubApi<CommitApiResponse>(
    source,
    `/repos/${encodeURIComponent(source.owner)}/${encodeURIComponent(source.repo)}/commits/${encodeURIComponent(source.branch)}`,
    options,
  );
  if (!data || typeof data.sha !== 'string') {
    throw new GithubError('invalid-response', 'GitHub 返回的提交信息不完整');
  }
  const message = (data.commit?.message ?? '').split('\n')[0].trim();
  return {
    sha: data.sha,
    message: message || '（无提交说明）',
    author: data.commit?.author?.name ?? data.commit?.committer?.name ?? data.author?.login ?? '未知作者',
    date: data.commit?.author?.date ?? data.commit?.committer?.date ?? new Date().toISOString(),
    url: data.html_url ?? commitWebUrl(source, data.sha),
  };
}

interface TreeApiResponse {
  sha?: string;
  truncated?: boolean;
  tree?: Array<{
    path?: string;
    mode?: string;
    type?: string;
    sha?: string;
    size?: number;
  }>;
  message?: string;
}

export async function fetchTree(
  source: SourceConfig,
  sha: string,
  options: ApiOptions = {},
): Promise<GitTree> {
  const data = await githubApi<TreeApiResponse>(
    source,
    `/repos/${encodeURIComponent(source.owner)}/${encodeURIComponent(source.repo)}/git/trees/${encodeURIComponent(sha)}?recursive=1`,
    options,
  );
  if (!data || !Array.isArray(data.tree)) {
    throw new GithubError('invalid-response', 'GitHub 返回的仓库目录不完整');
  }
  const entries: TreeEntry[] = data.tree
    .filter((entry): entry is Required<Pick<NonNullable<typeof entry>, 'path' | 'sha' | 'type'>> & (typeof entry) =>
      Boolean(entry && typeof entry.path === 'string' && typeof entry.sha === 'string' && typeof entry.type === 'string'),
    )
    .map((entry) => ({
      path: entry.path,
      mode: entry.mode ?? '100644',
      type: entry.type as TreeEntry['type'],
      sha: entry.sha,
      size: entry.size,
    }));
  return {
    sha: data.sha ?? sha,
    truncated: data.truncated === true,
    entries,
  };
}

const RAW_TIMEOUT_MS = 45000;

export async function fetchUpstreamFile(
  source: SourceConfig,
  path: string,
  ref: string,
  options: { signal?: AbortSignal } = {},
): Promise<string> {
  const urls = buildRawUrls(source, ref, path);
  let lastError: unknown;
  for (const url of urls) {
    if (options.signal?.aborted) throw abortError();
    const { signal, cleanup } = timeoutSignal(options.signal, RAW_TIMEOUT_MS);
    try {
      const response = await fetch(url, { signal });
      cleanup();
      if (response.ok) {
        return await response.text();
      }
      lastError = new GithubError('http', `下载失败（${response.status}）：${path}`, {
        status: response.status,
        url,
      });
    } catch (error) {
      cleanup();
      if (options.signal?.aborted) throw abortError();
      lastError =
        error instanceof GithubError
          ? error
          : new GithubError('network', `下载源不可用：${(error as Error)?.message ?? url}`, { url });
    }
  }
  if (lastError instanceof GithubError) throw lastError;
  throw new GithubError('network', `无法下载 ${path}`);
}

export function isGithubError(error: unknown): error is GithubError {
  return error instanceof GithubError;
}

export function describeGithubError(error: unknown): string {
  if (error instanceof GithubError) {
    if (error.kind === 'abort') return '操作已取消';
    if (error.kind === 'rate-limit') {
      if (error.resetAt) {
        const time = new Date(error.resetAt).toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
        });
        return `${error.message}，预计 ${time} 恢复。可在「设置 → 数据源」填入 GitHub Token 提高额度。`;
      }
      return `${error.message}。可在「设置 → 数据源」填入 GitHub Token 提高额度。`;
    }
    return error.message;
  }
  if (error instanceof Error) return error.message;
  return '发生未知错误';
}

export function progressLabel(phase: string): string {
  switch (phase) {
    case 'commit':
      return '读取时间线';
    case 'tree':
      return '校对卷宗目录';
    case 'readme':
      return '读取总目录';
    case 'download':
      return '下载原始档案';
    case 'convert':
      return '重新排版';
    case 'save':
      return '封存档案';
    default:
      return '处理中';
  }
}
