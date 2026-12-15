export interface LlmConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface ChatMsg {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

const STORE_KEY = 'p3-llm-config';

/** 读取本地保存的 LLM 配置。 */
export function loadLlmConfig(): LlmConfig | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    return raw ? (JSON.parse(raw) as LlmConfig) : null;
  } catch {
    return null;
  }
}

/** 保存 LLM 配置到 localStorage。 */
export function saveLlmConfig(cfg: LlmConfig): void {
  localStorage.setItem(STORE_KEY, JSON.stringify(cfg));
}

/**
 * 调用 OpenAI 兼容的 /chat/completions 接口返回回复文本。
 * 兼容 OpenAI / 各类兼容网关（DeepSeek、Moonshot、硅基流动等）。
 */
export async function chat(messages: ChatMsg[], cfg: LlmConfig): Promise<string> {
  const res = await fetch(`${cfg.baseUrl.replace(/\/+$/, '')}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.apiKey}`,
    },
    body: JSON.stringify({ model: cfg.model, messages, temperature: 0.7 }),
  });
  if (!res.ok) {
    throw new Error(`LLM 请求失败：${res.status} ${res.statusText}`);
  }
  const data = await res.json();
  return (data?.choices?.[0]?.message?.content as string | undefined)?.trim() ?? '';
}