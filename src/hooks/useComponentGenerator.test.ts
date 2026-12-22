import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useComponentGenerator } from './useComponentGenerator';
import { STORAGE_KEYS } from '../utils/storage';
import { MAX_COMPONENTS } from '../utils/componentList';

const stored = [
  { id: 'a', prompt: '카드', code: 'const A = () => null;', createdAt: '2026-12-22T01:02:03.000Z' },
  { id: 'b', prompt: '버튼', code: 'const B = () => null;', createdAt: '2026-12-22T02:00:00.000Z' },
];

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('useComponentGenerator 저장', () => {
  it('저장된 컴포넌트 목록을 Date를 복원해 불러온다', () => {
    localStorage.setItem(STORAGE_KEYS.components, JSON.stringify(stored));
    const { result } = renderHook(() => useComponentGenerator());
    expect(result.current.components).toHaveLength(2);
    expect(result.current.components[0].createdAt).toBeInstanceOf(Date);
  });

  it('컴포넌트를 생성하면 목록이 localStorage에 저장된다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ code: 'const C = () => null;' }) })),
    );
    const { result } = renderHook(() => useComponentGenerator());

    await act(() => result.current.generate('새 컴포넌트', undefined, 'google'));

    await waitFor(() => expect(result.current.components).toHaveLength(1));
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.components) ?? '[]');
    expect(saved).toHaveLength(1);
    expect(saved[0].prompt).toBe('새 컴포넌트');
  });

  it('최대 개수에 도달한 상태에서 생성하면 가장 오래된 컴포넌트를 버린다', async () => {
    const full = Array.from({ length: MAX_COMPONENTS }, (_, i) => ({
      ...stored[0],
      id: `old${i}`,
    }));
    localStorage.setItem(STORAGE_KEYS.components, JSON.stringify(full));
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: true, json: async () => ({ code: 'const N = () => null;' }) })),
    );
    const { result } = renderHook(() => useComponentGenerator());

    await act(() => result.current.generate('신규', undefined, 'google'));

    await waitFor(() => expect(result.current.components[0].prompt).toBe('신규'));
    expect(result.current.components).toHaveLength(MAX_COMPONENTS);
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.components) ?? '[]');
    expect(saved).toHaveLength(MAX_COMPONENTS);
    expect(saved.map((c: { id: string }) => c.id)).not.toContain(`old${MAX_COMPONENTS - 1}`);
  });

  it('컴포넌트를 삭제하면 저장소에서도 사라진다', () => {
    localStorage.setItem(STORAGE_KEYS.components, JSON.stringify(stored));
    const { result } = renderHook(() => useComponentGenerator());

    act(() => result.current.removeComponent('a'));

    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.components) ?? '[]');
    expect(saved.map((c: { id: string }) => c.id)).toEqual(['b']);
  });

  it('전체 삭제하면 저장소도 비워진다', () => {
    localStorage.setItem(STORAGE_KEYS.components, JSON.stringify(stored));
    const { result } = renderHook(() => useComponentGenerator());

    act(() => result.current.clearAll());

    expect(JSON.parse(localStorage.getItem(STORAGE_KEYS.components) ?? 'null')).toEqual([]);
  });
});
