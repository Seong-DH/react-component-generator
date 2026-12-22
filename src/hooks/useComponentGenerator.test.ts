import { describe, it, expect, beforeEach, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { useComponentGenerator } from './useComponentGenerator';
import { STORAGE_KEYS } from '../utils/storage';
import { MAX_COMPONENTS } from '../utils/componentList';

const encoder = new TextEncoder();

function ndjsonResponse(events: unknown[], { ok = true } = {}) {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const e of events) controller.enqueue(encoder.encode(`${JSON.stringify(e)}\n`));
      controller.close();
    },
  });
  return { ok, body, json: async () => events[0] } as unknown as Response;
}

const doneOnly = (code: string) => ndjsonResponse([{ type: 'done', code }]);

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
      vi.fn(async () => doneOnly('const C = () => null;')),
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
      vi.fn(async () => doneOnly('const N = () => null;')),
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

describe('useComponentGenerator 스트리밍', () => {
  it('스트림 엔드포인트로 요청한다', async () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(async () => doneOnly('const A = () => null;'));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useComponentGenerator());

    await act(() => result.current.generate('카드', undefined, 'google'));

    expect(fetchMock.mock.calls[0][0]).toBe('/api/generate/stream');
  });

  it('delta를 받는 동안 streamingCode에 누적해 보여준다', async () => {
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    const body = new ReadableStream<Uint8Array>({
      async start(controller) {
        controller.enqueue(encoder.encode('{"type":"delta","text":"const "}\n'));
        controller.enqueue(encoder.encode('{"type":"delta","text":"A = 1;"}\n'));
        await gate;
        controller.enqueue(encoder.encode('{"type":"done","code":"const A = 1;"}\n'));
        controller.close();
      },
    });
    vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, body }) as unknown as Response));
    const { result } = renderHook(() => useComponentGenerator());

    let pending: Promise<void> = Promise.resolve();
    act(() => {
      pending = result.current.generate('카드', undefined, 'google');
    });

    await waitFor(() => expect(result.current.streamingCode).toBe('const A = 1;'));
    expect(result.current.isLoading).toBe(true);

    release();
    await act(() => pending);
  });

  it('done 이벤트의 코드로 컴포넌트를 저장하고 streamingCode를 비운다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        ndjsonResponse([
          { type: 'delta', text: '```jsx\nconst A = 1;' },
          { type: 'done', code: 'const A = 1;\n\nrender(<A />);' },
        ]),
      ),
    );
    const { result } = renderHook(() => useComponentGenerator());

    await act(() => result.current.generate('카드', undefined, 'google'));

    expect(result.current.components[0].code).toBe('const A = 1;\n\nrender(<A />);');
    expect(result.current.streamingCode).toBe('');
    expect(result.current.isLoading).toBe(false);
  });

  it('스트림 error 이벤트는 error로 노출하고 컴포넌트를 저장하지 않는다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        ndjsonResponse([
          { type: 'delta', text: 'const A' },
          { type: 'error', error: '생성된 코드가 너무 길어 잘렸습니다.' },
        ]),
      ),
    );
    const { result } = renderHook(() => useComponentGenerator());

    await act(() => result.current.generate('카드', undefined, 'google'));

    expect(result.current.error).toBe('생성된 코드가 너무 길어 잘렸습니다.');
    expect(result.current.components).toHaveLength(0);
    expect(result.current.streamingCode).toBe('');
  });

  it('HTTP 오류 응답의 JSON error 메시지를 노출한다', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => ({ ok: false, json: async () => ({ error: '요청이 너무 많습니다.' }) }) as unknown as Response),
    );
    const { result } = renderHook(() => useComponentGenerator());

    await act(() => result.current.generate('카드', undefined, 'google'));

    expect(result.current.error).toBe('요청이 너무 많습니다.');
    expect(result.current.isLoading).toBe(false);
  });

  it('done 없이 스트림이 끝나면 오류로 처리한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => ndjsonResponse([{ type: 'delta', text: 'const A' }])));
    const { result } = renderHook(() => useComponentGenerator());

    await act(() => result.current.generate('카드', undefined, 'google'));

    expect(result.current.error).toBeTruthy();
    expect(result.current.components).toHaveLength(0);
  });

  it('코드가 비어 있는 done은 오류로 처리한다', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => doneOnly('  ')));
    const { result } = renderHook(() => useComponentGenerator());

    await act(() => result.current.generate('카드', undefined, 'google'));

    expect(result.current.error).toBeTruthy();
    expect(result.current.components).toHaveLength(0);
  });

  it('생성 중에 다시 호출하면 두 번째 요청은 무시한다', async () => {
    const fetchMock = vi.fn<(url: string) => Promise<Response>>(() => new Promise(() => {}));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useComponentGenerator());

    act(() => {
      void result.current.generate('첫째', undefined, 'google');
      void result.current.generate('둘째', undefined, 'google');
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('언마운트하면 진행 중인 요청을 취소한다', async () => {
    let signal: AbortSignal | undefined;
    vi.stubGlobal(
      'fetch',
      vi.fn((_url: string, init?: RequestInit) => {
        signal = init?.signal ?? undefined;
        return new Promise(() => {});
      }),
    );
    const { result, unmount } = renderHook(() => useComponentGenerator());

    act(() => {
      void result.current.generate('카드', undefined, 'google');
    });
    unmount();

    expect(signal?.aborted).toBe(true);
  });
});
