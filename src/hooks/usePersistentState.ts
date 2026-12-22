import { useEffect, useState } from 'react';
import { readStorage, removeStorage, writeStorage } from '../utils/storage';

interface PersistOptions {
  /** false면 저장하지 않고, 이미 저장된 값은 불러오지 않고 지운다. 기본값은 true. */
  enabled?: boolean;
}

/**
 * useState처럼 쓰되 값을 localStorage에 보관한다.
 * 저장된 값은 parse로 검증하고, 통과하지 못하면 초기값을 쓴다.
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
  parse: (raw: unknown) => T | undefined,
  { enabled = true }: PersistOptions = {},
) {
  const [value, setValue] = useState<T>(() =>
    enabled ? (parse(readStorage(key)) ?? initial) : initial,
  );

  useEffect(() => {
    if (enabled) {
      writeStorage(key, value);
    } else {
      removeStorage(key);
    }
  }, [key, value, enabled]);

  return [value, setValue] as const;
}
