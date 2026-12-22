import { describe, it, expect } from 'vitest';
import { MAX_COMPONENTS } from './componentList';
import { parseBoolean, parseComponents, parseProvider, parseString, parseStringList } from './persistedParsers';

describe('parseString', () => {
  it('문자열이면 그대로 반환한다', () => {
    expect(parseString('abc')).toBe('abc');
  });
  it('문자열이 아니면 undefined를 반환한다', () => {
    expect(parseString(42)).toBeUndefined();
  });
});

describe('parseBoolean', () => {
  it('불리언이면 그대로 반환한다', () => {
    expect(parseBoolean(true)).toBe(true);
    expect(parseBoolean(false)).toBe(false);
  });
  it('불리언이 아니면 undefined를 반환한다', () => {
    expect(parseBoolean('true')).toBeUndefined();
  });
});

describe('parseProvider', () => {
  it('허용된 Provider 값만 반환한다', () => {
    expect(parseProvider('anthropic')).toBe('anthropic');
    expect(parseProvider('google')).toBe('google');
  });
  it('알 수 없는 값은 undefined를 반환한다', () => {
    expect(parseProvider('openai')).toBeUndefined();
    expect(parseProvider(null)).toBeUndefined();
  });
});

describe('parseStringList', () => {
  it('문자열 배열이면 그대로 반환한다', () => {
    expect(parseStringList(['a', 'b'])).toEqual(['a', 'b']);
  });
  it('문자열이 아닌 항목이 섞여 있으면 그 항목을 걸러낸다', () => {
    expect(parseStringList(['a', 1, null, 'b'])).toEqual(['a', 'b']);
  });
  it('배열이 아니면 undefined를 반환한다', () => {
    expect(parseStringList('a')).toBeUndefined();
  });
});

describe('parseComponents', () => {
  const valid = {
    id: '1',
    prompt: '카드',
    code: 'const A = () => null;',
    createdAt: '2026-12-22T01:02:03.000Z',
  };

  it('createdAt 문자열을 Date로 복원한다', () => {
    const [item] = parseComponents([valid]) ?? [];
    expect(item.createdAt).toBeInstanceOf(Date);
    expect(item.createdAt.toISOString()).toBe(valid.createdAt);
    expect(item.prompt).toBe('카드');
  });

  it('필드가 빠졌거나 날짜가 잘못된 항목은 걸러낸다', () => {
    const result = parseComponents([
      valid,
      { ...valid, id: undefined },
      { ...valid, createdAt: 'not-a-date' },
      null,
    ]);
    expect(result).toHaveLength(1);
    expect(result?.[0].id).toBe('1');
  });

  it('저장된 목록이 최대 개수를 넘으면 최근 항목만 남긴다', () => {
    const many = Array.from({ length: MAX_COMPONENTS + 5 }, (_, i) => ({ ...valid, id: String(i) }));
    const result = parseComponents(many);
    expect(result).toHaveLength(MAX_COMPONENTS);
    expect(result?.[0].id).toBe('0');
  });

  it('배열이 아니면 undefined를 반환한다', () => {
    expect(parseComponents({})).toBeUndefined();
  });
});
