export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ChatMsg {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

/** localStorage 键——仅持久化非敏感的 baseUrl/model；apiKey 绝不落盘。 */
const STORE_KEY = 'p3-llm-config';
/** 单次请求超时（毫秒）。 */
const REQUEST_TIMEOUT_MS = 30_000;
/** 单次回复最大 token，避免长对话成本失控。 */
const MAX_TOKENS = 512;

/**
 * API Key 仅保存在内存（模块级变量），绝不写入 localStorage / sessionStorage，
 * 以免 XSS 或本机程序从持久化存储中读取。应用重启后需重新输入。
 */
let memoryApiKey = '';

interface PersistedConfig {
  baseUrl: string;
  model: string;
}

/** 读取仅持久化的非敏感字段（供设置面板回填），永不包含 apiKey。 */
export function loadPersistedConfig(): PersistedConfig {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { baseUrl: '', model: '' };
    const parsed = JSON.parse(raw) as Partial<PersistedConfig> & { apiKey?: unknown };
    const result: PersistedConfig = { baseUrl: parsed.baseUrl ?? '', model: parsed.model ?? '' };
    // 迁移：旧版本曾把 apiKey 明文写入 localStorage；一旦发现历史残留立即回写清除。
    if ('apiKey' in parsed) {
      try {
        localStorage.setItem(STORE_KEY, JSON.stringify(result));
      } catch {
        /* 回写失败则忽略，至少本次不再读取该 key */
      }
    }
    return result;
  } catch {
    return { baseUrl: '', model: '' };
  }
}

/** 当前内存中是否已有 apiKey（供 UI 显示状态，不回显明文）。 */
export function hasApiKey(): boolean {
  return memoryApiKey.length > 0;
}

/**
 * 读取可直接用于对话的完整配置：baseUrl/model 来自 localStorage，apiKey 来自内存。
 * 任一缺失返回 null（视为未配置）。
 */
export function loadLlmConfig(): LlmConfig | null {
  const { baseUrl, model } = loadPersistedConfig();
  if (!baseUrl || !model || !memoryApiKey) {
    return null;
  }
  return { baseUrl, model, apiKey: memoryApiKey };
}

/**
 * 保存 LLM 配置。apiKey 只存内存；localStorage 仅存 baseUrl/model。
 * 若 localStorage 写入失败（隐私模式 / 配额），静默降级为仅内存生效。
 */
export function saveLlmConfig(cfg: LlmConfig): void {
  // 空 apiKey 表示"仅更新 baseUrl/model"，保留本会话已输入的 key（不落盘）。
  if (cfg.apiKey) {
    memoryApiKey = cfg.apiKey;
  }
  try {
    const persisted: PersistedConfig = { baseUrl: cfg.baseUrl, model: cfg.model };
    localStorage.setItem(STORE_KEY, JSON.stringify(persisted));
  } catch {
    /* 存储不可用时仅内存生效 */
  }
}

/**
 * 校验 baseUrl 合法且安全：必须为 http(s)；非 localhost 时强制 https，
 * 防止 apiKey 经明文 HTTP 被发往任意主机。
 */
export function assertSafeBaseUrl(baseUrl: string): string {
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    throw new Error('baseUrl 格式无效（需形如 https://api.deepseek.com/v1）');
  }
  const isLocal =
    url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocal)) {
    throw new Error('出于安全考虑，baseUrl 必须使用 https（仅 localhost 允许 http）');
  }
  return trimmed;
}

/**
 * 调用 OpenAI 兼容的 /chat/completions 接口返回回复文本。
 * 兼容 OpenAI / 各类兼容网关（DeepSeek、Moonshot、硅基流动等）。
 * - 30s 超时（AbortController）；限制 max_tokens；HTTP 错误分类提示。
 */
export async function chat(messages: ChatMsg[], cfg: LlmConfig): Promise<string> {
  const baseUrl = assertSafeBaseUrl(cfg.baseUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        messages,
        temperature: 0.7,
        max_tokens: MAX_TOKENS,
      }),
      signal: controller.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      throw new Error(`LLM 请求超时（>${REQUEST_TIMEOUT_MS / 1000}s）`, { cause: error });
    }
    throw new Error('网络错误：无法连接到 LLM 服务', { cause: error });
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) {
      throw new Error('鉴权失败：请检查 apiKey 是否正确');
    }
    if (res.status === 429) {
      throw new Error('请求过于频繁（429），请稍后再试');
    }
    throw new Error(`LLM 请求失败：${res.status} ${res.statusText}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content?.trim() ?? '';
}