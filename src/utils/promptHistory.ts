export const MAX_HISTORY = 10;

/** 제출한 프롬프트를 맨 앞에 기록한다. 중복은 합치고 최대 개수를 넘으면 오래된 것부터 버린다. */
export function addToHistory(history: string[], prompt: string): string[] {
  const trimmed = prompt.trim();
  if (!trimmed) return history;
  return [trimmed, ...history.filter((item) => item !== trimmed)].slice(0, MAX_HISTORY);
}
