import { describe, it, expect } from 'vitest';
import { parseGenerateBody, MAX_PROMPT_LENGTH } from './request';

describe('parseGenerateBody', () => {
  it('유효한 본문은 값을 정리해 돌려준다', () => {
    expect(parseGenerateBody({ prompt: '  버튼  ', apiKey: 'k', provider: 'google' })).toEqual({
      ok: true,
      value: { prompt: '버튼', apiKey: 'k', provider: 'google' },
    });
  });

  it('provider를 생략하면 anthropic으로 처리한다', () => {
    const result = parseGenerateBody({ prompt: '버튼' });
    expect(result).toMatchObject({ ok: true, value: { provider: 'anthropic' } });
  });

  it.each(['toString', '__proto__', 'openai', 1, null])('허용되지 않은 provider(%s)는 400이다', (provider) => {
    expect(parseGenerateBody({ prompt: '버튼', provider })).toMatchObject({ ok: false, status: 400 });
  });

  it.each([undefined, '', '   ', 123, {}, null])('유효하지 않은 prompt(%s)는 400이다', (prompt) => {
    expect(parseGenerateBody({ prompt })).toEqual({ ok: false, status: 400, error: 'Prompt is required' });
  });

  it('최대 길이를 넘는 prompt는 400이다', () => {
    const result = parseGenerateBody({ prompt: 'a'.repeat(MAX_PROMPT_LENGTH + 1) });
    expect(result).toMatchObject({ ok: false, status: 400 });
  });

  it('최대 길이 정확히는 허용한다', () => {
    expect(parseGenerateBody({ prompt: 'a'.repeat(MAX_PROMPT_LENGTH) })).toMatchObject({ ok: true });
  });

  it('길이는 코드포인트 기준으로 센다', () => {
    expect(parseGenerateBody({ prompt: '😀'.repeat(MAX_PROMPT_LENGTH) })).toMatchObject({ ok: true });
  });

  it('문자열이 아닌 apiKey는 400이다', () => {
    expect(parseGenerateBody({ prompt: '버튼', apiKey: 123 })).toMatchObject({ ok: false, status: 400 });
  });

  it.each([undefined, null, 'text', 42, []])('객체가 아닌 본문(%s)은 고정 문구의 400이다', (raw) => {
    expect(parseGenerateBody(raw)).toEqual({ ok: false, status: 400, error: '잘못된 요청 본문입니다.' });
  });
});
