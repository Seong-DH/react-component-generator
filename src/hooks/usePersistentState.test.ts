import { describe, it, expect, beforeEach } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { usePersistentState } from './usePersistentState';
import { parseString } from '../utils/persistedParsers';

beforeEach(() => localStorage.clear());

describe('usePersistentState', () => {
  it('저장된 값이 없으면 초기값을 사용한다', () => {
    const { result } = renderHook(() => usePersistentState('k', 'init', parseString));
    expect(result.current[0]).toBe('init');
  });

  it('저장된 값이 있으면 초기값 대신 복원한다', () => {
    localStorage.setItem('k', JSON.stringify('saved'));
    const { result } = renderHook(() => usePersistentState('k', 'init', parseString));
    expect(result.current[0]).toBe('saved');
  });

  it('저장된 값이 검증을 통과하지 못하면 초기값을 사용한다', () => {
    localStorage.setItem('k', JSON.stringify(123));
    const { result } = renderHook(() => usePersistentState('k', 'init', parseString));
    expect(result.current[0]).toBe('init');
  });

  it('값을 바꾸면 localStorage에도 저장한다', () => {
    const { result } = renderHook(() => usePersistentState('k', 'init', parseString));
    act(() => result.current[1]('changed'));
    expect(localStorage.getItem('k')).toBe('"changed"');
  });

  it('함수형 업데이트도 지원한다', () => {
    const { result } = renderHook(() => usePersistentState('k', 'a', parseString));
    act(() => result.current[1]((prev) => prev + 'b'));
    expect(result.current[0]).toBe('ab');
    expect(localStorage.getItem('k')).toBe('"ab"');
  });
});
