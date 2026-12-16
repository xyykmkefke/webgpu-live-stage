import { describe, it, expect } from 'vitest';
import { assertSafeBaseUrl } from '../src/ai/llm';

describe('assertSafeBaseUrl 安全校验', () => {
  it('https 通过并去除末尾斜杠', () => {
    expect(assertSafeBaseUrl('https://api.deepseek.com/v1/')).toBe(
      'https://api.deepseek.com/v1',
    );
  });

  it('http + 本机地址允许', () => {
    expect(assertSafeBaseUrl('http://localhost:11434/v1')).toBe('http://localhost:11434/v1');
    expect(assertSafeBaseUrl('http://127.0.0.1:8080')).toBe('http://127.0.0.1:8080');
  });

  it('http + 非本机地址拒绝', () => {
    expect(() => assertSafeBaseUrl('http://api.deepseek.com/v1')).toThrow(/https/);
  });

  it('非法 URL 拒绝', () => {
    expect(() => assertSafeBaseUrl('not a url')).toThrow(/格式无效/);
  });
});