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

describe('usePersistentState enabled 옵션', () => {
  it('enabled가 false면 값을 바꿔도 저장하지 않는다', () => {
    const { result } = renderHook(() =>
      usePersistentState('k', 'init', parseString, { enabled: false }),
    );
    act(() => result.current[1]('secret'));
    expect(localStorage.getItem('k')).toBeNull();
  });

  it('enabled가 false면 이미 저장된 값을 불러오지 않고 지운다', () => {
    localStorage.setItem('k', JSON.stringify('old'));
    const { result } = renderHook(() =>
      usePersistentState('k', 'init', parseString, { enabled: false }),
    );
    expect(result.current[0]).toBe('init');
    expect(localStorage.getItem('k')).toBeNull();
  });

  it('enabled를 true에서 false로 바꾸면 저장된 값을 지운다', () => {
    const { result, rerender } = renderHook(
      ({ enabled }) => usePersistentState('k', 'init', parseString, { enabled }),
      { initialProps: { enabled: true } },
    );
    act(() => result.current[1]('value'));
    expect(localStorage.getItem('k')).toBe('"value"');

    rerender({ enabled: false });

    expect(localStorage.getItem('k')).toBeNull();
    expect(result.current[0]).toBe('value');
  });

  it('enabled를 false에서 true로 바꾸면 현재 값을 저장한다', () => {
    const { result, rerender } = renderHook(
      ({ enabled }) => usePersistentState('k', 'init', parseString, { enabled }),
      { initialProps: { enabled: false } },
    );
    act(() => result.current[1]('value'));

    rerender({ enabled: true });

    expect(localStorage.getItem('k')).toBe('"value"');
  });
});

describe('usePersistentState 데이터 보호', () => {
  it('저장된 값이 검증에 실패해도 값을 바꾸기 전에는 원본을 덮어쓰지 않는다', () => {
    localStorage.setItem('k', JSON.stringify(123));
    const { result } = renderHook(() => usePersistentState('k', 'init', parseString));

    expect(result.current[0]).toBe('init');
    expect(localStorage.getItem('k')).toBe('123');
  });

  it('검증에 실패한 뒤 값을 바꾸면 새 값으로 저장한다', () => {
    localStorage.setItem('k', JSON.stringify(123));
    const { result } = renderHook(() => usePersistentState('k', 'init', parseString));

    act(() => result.current[1]('changed'));

    expect(localStorage.getItem('k')).toBe('"changed"');
  });

  it('값을 바꾸지 않았다면 마운트만으로 저장소에 쓰지 않는다', () => {
    renderHook(() => usePersistentState('k', 'init', parseString));
    expect(localStorage.getItem('k')).toBeNull();
  });
});
