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
  if (/\b503\b/.test(message)) {
    return { status: 503, error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.' };
  }
  if (/\b429\b/.test(message)) {
    return { status: 429, error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' };
  }
  return { status: 500, error: message };
}

/** 던져진 값을 응답 상태와 안내문으로 바꾼다. 타임아웃·중단은 영어 원문 대신 한국어 안내를 쓴다. */
export function toErrorResponse(err: unknown): { status: number; error: string } {
  // DOMException은 실행 환경(jsdom 등)에 따라 instanceof Error가 아닐 수 있어 name만 읽는다.
  const name = typeof err === 'object' && err !== null && 'name' in err ? String(err.name) : '';
  if (name === 'TimeoutError') {
    return { status: 504, error: '응답 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.' };
  }
  if (name === 'AbortError') {
    return { status: 500, error: '요청이 중단되었습니다.' };
  }
  const message = typeof err === 'object' && err !== null && 'message' in err ? String(err.message) : 'Unknown error';
  return mapGenerateError(message);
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

/**
 * 상류 SSE 본문을 클라이언트용 NDJSON 이벤트 스트림으로 조립한다: delta* → done | error.
 * 소비자가 취소하면 onCancel을 호출하고 이후 이벤트는 보내지 않는다.
 */
export function buildEventStream(options: {
  upstreamBody: ReadableStream<Uint8Array>;
  extract: (data: string) => string;
  finalize: (text: string) => string;
  onCancel: () => void;
}): ReadableStream<Uint8Array> {
  const { upstreamBody, extract, finalize, onCancel } = options;
  const encoder = new TextEncoder();
  let cancelled = false;

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: unknown) => {
        if (!cancelled) controller.enqueue(encoder.encode(encodeEvent(event)));
      };
      try {
        let text = '';
        for await (const delta of streamDeltas(upstreamBody, extract)) {
          text += delta;
          send({ type: 'delta', text: delta });
        }
        if (!text.trim()) throw new Error('모델이 빈 응답을 반환했습니다. 다시 시도해주세요.');
        send({ type: 'done', code: finalize(text) });
      } catch (err) {
        send({ type: 'error', error: toErrorResponse(err).error });
      } finally {
        if (!cancelled) controller.close();
      }
    },
    cancel() {
      cancelled = true;
      onCancel();
    },
  });
}

/** 클라이언트 연결 끊김, 수동 abort, 제한 시간 중 하나라도 일어나면 중단되는 상류 요청용 시그널. */
export function createUpstreamSignal(
  reqSignal: AbortSignal,
  timeoutMs: number,
): { signal: AbortSignal; abort: () => void } {
  const controller = new AbortController();
  const signal = AbortSignal.any([reqSignal, controller.signal, AbortSignal.timeout(timeoutMs)]);
  return { signal, abort: () => controller.abort() };
}
