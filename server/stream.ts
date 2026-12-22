// 스트리밍 응답 처리용 순수 함수들. Bun.serve 부수효과가 없어 단위 테스트가 가능하다.

/** SSE 청크를 이어 붙여 완결된 이벤트의 data 페이로드만 꺼낸다. 미완결 꼬리는 rest로 돌려준다. */
export function parseSseChunk(buffer: string, chunk: string): { payloads: string[]; rest: string } {
  const parts = (buffer + chunk).replace(/\r\n/g, '\n').split('\n\n');
  const rest = parts.pop() ?? '';
  const payloads: string[] = [];

  for (const event of parts) {
    const data = event
      .split('\n')
      .filter((line) => line.startsWith('data:'))
      .map((line) => line.slice(5).trimStart())
      .join('\n');
    if (data) payloads.push(data);
  }
  return { payloads, rest };
}

function safeParse(data: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

/** Anthropic 스트림 이벤트에서 텍스트 델타를 꺼낸다. error 이벤트는 던진다. */
export function extractAnthropicDelta(data: string): string {
  const event = safeParse(data) as {
    type?: string;
    delta?: { type?: string; text?: string };
    error?: { message?: string };
  } | null;

  if (event?.type === 'error') {
    throw new Error(event.error?.message ?? 'Claude stream error');
  }
  if (event?.type === 'content_block_delta' && event.delta?.type === 'text_delta') {
    return event.delta.text ?? '';
  }
  return '';
}

/** Google 스트림 청크에서 텍스트를 꺼낸다. MAX_TOKENS 절단은 에러로 던진다. */
export function extractGoogleDelta(data: string): string {
  const chunk = safeParse(data) as {
    error?: { code?: number; message?: string };
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>;
  } | null;

  if (chunk?.error) {
    // 상태 코드를 메시지에 담아야 mapGenerateError가 503/429를 구분한다.
    throw new Error(`Gemini API error: ${chunk.error.code ?? 500}`);
  }

  const candidate = chunk?.candidates?.[0];
  if (candidate?.finishReason === 'MAX_TOKENS') {
    throw new Error('생성된 코드가 너무 길어 잘렸습니다. 더 간단한 컴포넌트를 요청해주세요.');
  }
  return candidate?.content?.parts?.map((part) => part.text ?? '').join('') ?? '';
}

/** 클라이언트로 보내는 NDJSON 한 줄. */
export function encodeEvent(event: unknown): string {
  return `${JSON.stringify(event)}\n`;
}

/** 호출 함수의 에러 메시지(HTTP 상태 코드 포함)를 응답 상태와 안내문으로 바꾼다. */
export function mapGenerateError(message: string): { status: number; error: string } {
  if (message.includes('503')) {
    return { status: 503, error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.' };
  }
  if (message.includes('429')) {
    return { status: 429, error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' };
  }
  return { status: 500, error: message };
}

/** Provider SSE 본문을 읽어 텍스트 델타를 순서대로 내보낸다. */
export async function* streamDeltas(
  body: ReadableStream<Uint8Array>,
  extract: (data: string) => string,
): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      const { payloads, rest } = parseSseChunk(buffer, decoder.decode(value, { stream: true }));
      buffer = rest;
      for (const payload of payloads) {
        const text = extract(payload);
        if (text) yield text;
      }
    }

    // 마지막 이벤트가 빈 줄 없이 끝났을 수 있으므로 남은 버퍼를 한 번 더 처리한다.
    const { payloads } = parseSseChunk(buffer + decoder.decode(), '\n\n');
    for (const payload of payloads) {
      const text = extract(payload);
      if (text) yield text;
    }
  } finally {
    reader.releaseLock();
  }
}
