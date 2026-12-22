import { describe, it, expect, beforeEach, vi } from 'vitest';
import { readStorage, removeStorage, writeStorage } from './storage';

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('readStorage', () => {
  it('저장된 값이 없으면 undefined를 반환한다', () => {
    expect(readStorage('missing')).toBeUndefined();
  });

  it('JSON으로 저장된 값을 파싱해 반환한다', () => {
    localStorage.setItem('k', JSON.stringify({ a: [1, 2] }));
    expect(readStorage('k')).toEqual({ a: [1, 2] });
  });

  it('깨진 JSON이면 undefined를 반환한다', () => {
    localStorage.setItem('k', '{not json');
    expect(readStorage('k')).toBeUndefined();
  });

  it('localStorage 접근이 막혀 있어도 던지지 않는다', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readStorage('k')).toBeUndefined();
  });
});

describe('writeStorage', () => {
  it('값을 JSON으로 저장한다', () => {
    writeStorage('k', ['x']);
    expect(localStorage.getItem('k')).toBe('["x"]');
  });

  it('용량 초과 등으로 저장이 실패해도 던지지 않는다', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => writeStorage('k', 'v')).not.toThrow();
  });
});

describe('removeStorage', () => {
  it('저장된 값을 지운다', () => {
    localStorage.setItem('k', '"v"');
    removeStorage('k');
    expect(localStorage.getItem('k')).toBeNull();
  });

  it('localStorage 접근이 막혀 있어도 던지지 않는다', () => {
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => removeStorage('k')).not.toThrow();
  });
});
