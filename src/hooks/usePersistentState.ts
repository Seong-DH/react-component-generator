import { useCallback, useEffect, useRef, useState } from 'react';
import { readStorage, removeStorage, writeStorage } from '../utils/storage';

interface PersistOptions {
  /** false면 저장하지 않고, 이미 저장된 값은 불러오지 않고 지운다. 기본값은 true. */
  enabled?: boolean;
}

/**
 * useState처럼 쓰되 값을 localStorage에 보관한다.
 * 저장된 값은 parse로 검증하고, 통과하지 못하면 초기값을 쓴다.
 * 값이 실제로 바뀌기 전에는 저장소에 쓰지 않는다. 검증에 실패한 원본을
 * 마운트 직후 초기값으로 덮어써 잃어버리지 않기 위함이다.
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
  parse: (raw: unknown) => T | undefined,
  { enabled = true }: PersistOptions = {},
) {
  const [value, setStateValue] = useState<T>(() =>
    enabled ? (parse(readStorage(key)) ?? initial) : initial,
  );
  const changed = useRef(false);

  const setValue = useCallback((next: T | ((prev: T) => T)) => {
    changed.current = true;
    setStateValue(next);
  }, []);

  useEffect(() => {
    if (!enabled) {
      removeStorage(key);
    } else if (changed.current) {
      writeStorage(key, value);
    }
  }, [key, value, enabled]);

  return [value, setValue] as const;
}
