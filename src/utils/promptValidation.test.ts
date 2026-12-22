import { describe, it, expect } from 'vitest';
import { MAX_PROMPT_LENGTH, validatePrompt } from './promptValidation';

describe('validatePrompt', () => {
  it('최대 길이는 500자다', () => {
    expect(MAX_PROMPT_LENGTH).toBe(500);
  });

  it('정확히 500자면 유효하다', () => {
    const result = validatePrompt('가'.repeat(500));
    expect(result.valid).toBe(true);
    expect(result.length).toBe(500);
    expect(result.error).toBeUndefined();
  });

  it('501자면 유효하지 않고 오류 메시지를 반환한다', () => {
    const result = validatePrompt('가'.repeat(501));
    expect(result.valid).toBe(false);
    expect(result.length).toBe(501);
    expect(result.error).toBe('프롬프트는 500자까지 입력할 수 있습니다. 1자를 줄여주세요.');
  });

  it('초과한 글자 수를 오류 메시지에 반영한다', () => {
    const result = validatePrompt('a'.repeat(530));
    expect(result.error).toBe('프롬프트는 500자까지 입력할 수 있습니다. 30자를 줄여주세요.');
  });

  it('빈 문자열은 유효하고 길이는 0이다', () => {
    expect(validatePrompt('')).toEqual({ valid: true, length: 0 });
  });

  it('앞뒤 공백은 길이에서 제외한다', () => {
    const result = validatePrompt(`  ${'a'.repeat(500)}  `);
    expect(result.valid).toBe(true);
    expect(result.length).toBe(500);
  });

  it('이모지는 한 글자로 센다', () => {
    const result = validatePrompt('😀'.repeat(500));
    expect(result.valid).toBe(true);
    expect(result.length).toBe(500);
  });
});
