// 서버 스트림(NDJSON)을 해석하고, 도착 중인 코드를 표시용으로 다듬는 순수 함수들.

export type StreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'done'; code: string }
  | { type: 'error'; error: string };

/** 청크를 이어 붙여 완결된 줄만 이벤트로 파싱한다. 미완결 꼬리는 rest로 돌려준다. */
export function parseNdjsonChunk(buffer: string, chunk: string): { events: StreamEvent[]; rest: string } {
  const lines = (buffer + chunk).split('\n');
  const rest = lines.pop() ?? '';
  const events: StreamEvent[] = [];

  for (const line of lines) {
    if (!line.trim()) continue;
    try {
      events.push(JSON.parse(line) as StreamEvent);
    } catch {
      // 깨진 줄은 무시한다.
    }
  }
  return { events, rest };
}

/**
 * 스트리밍 중 표시용: 모델이 어겨서 섞어 보낸 코드펜스(```)를 가린다.
 * 최종 코드는 서버가 stripCodeFences로 정리해 done 이벤트로 보내므로 표시에만 쓴다.
 */
export function stripStreamFences(text: string): string {
  const withoutOpening = text.replace(/^```[a-zA-Z]*\n/, '');
  if (/^`{1,3}[a-zA-Z]*$/.test(withoutOpening)) return '';
  return withoutOpening.replace(/\n`{1,3}\s*$/, '');
}
