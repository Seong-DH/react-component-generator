export const STORAGE_KEYS = {
  apiKey: 'rcg:apiKey',
  provider: 'rcg:provider',
  history: 'rcg:history',
  components: 'rcg:components',
  rememberKey: 'rcg:rememberKey',
} as const;

/** localStorage의 JSON 값을 읽는다. 없거나 깨졌거나 접근이 막혀 있으면 undefined. */
export function readStorage(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

/** 값을 JSON으로 저장한다. 용량 초과나 접근 차단은 조용히 무시한다. */
export function writeStorage(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // 저장 실패가 앱 동작을 막으면 안 된다.
  }
}

/** 저장된 값을 지운다. 접근이 막혀 있으면 조용히 무시한다. */
export function removeStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // 삭제 실패가 앱 동작을 막으면 안 된다.
  }
}
