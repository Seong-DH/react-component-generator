import { useEffect, useState } from 'react';
import { readStorage, writeStorage } from '../utils/storage';

/**
 * useState처럼 쓰되 값을 localStorage에 보관한다.
 * 저장된 값은 parse로 검증하고, 통과하지 못하면 초기값을 쓴다.
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
  parse: (raw: unknown) => T | undefined,
) {
  const [value, setValue] = useState<T>(() => parse(readStorage(key)) ?? initial);

  useEffect(() => {
    writeStorage(key, value);
  }, [key, value]);

  return [value, setValue] as const;
}
