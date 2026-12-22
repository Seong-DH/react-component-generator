import { describe, it, expect } from 'vitest';
import {
  parseSseChunk,
  extractAnthropicDelta,
  extractGoogleDelta,
  encodeEvent,
  mapGenerateError,
  streamDeltas,
  buildEventStream,
  toErrorResponse,
  createUpstreamSignal,
} from './stream';

describe('parseSseChunk', () => {
  it('완결된 이벤트의 data 줄만 추출한다', () => {
    const { payloads, rest } = parseSseChunk('', 'event: x\ndata: {"a":1}\n\n');
    expect(payloads).toEqual(['{"a":1}']);
    expect(rest).toBe('');
  });

  it('이벤트가 청크 경계에서 잘리면 나머지를 보관했다가 다음 청크와 합친다', () => {
    const first = parseSseChunk('', 'data: {"a"');
    expect(first.payloads).toEqual([]);
    const second = parseSseChunk(first.rest, ':1}\n\ndata: {"b":2}\n\n');
    expect(second.payloads).toEqual(['{"a":1}', '{"b":2}']);
  });

  it('CRLF 구분자도 처리한다', () => {
    const { payloads } = parseSseChunk('', 'data: {"a":1}\r\n\r\n');
    expect(payloads).toEqual(['{"a":1}']);
  });

  it('data 줄이 없는 이벤트는 무시한다', () => {
    const { payloads } = parseSseChunk('', 'event: ping\n\n');
    expect(payloads).toEqual([]);
  });
});

describe('extractAnthropicDelta', () => {
  it('text_delta 이벤트에서 텍스트를 꺼낸다', () => {
    const data = JSON.stringify({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'const' } });
    expect(extractAnthropicDelta(data)).toBe('const');
  });

  it('텍스트가 아닌 이벤트는 빈 문자열을 반환한다', () => {
    expect(extractAnthropicDelta(JSON.stringify({ type: 'message_start' }))).toBe('');
  });

  it('JSON이 아닌 data는 빈 문자열을 반환한다', () => {
    expect(extractAnthropicDelta('not json')).toBe('');
  });

  it('error 이벤트는 에러를 던진다', () => {
    const data = JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } });
    expect(() => extractAnthropicDelta(data)).toThrow('Overloaded');
  });
});

describe('extractGoogleDelta', () => {
  it('candidates의 parts 텍스트를 이어 붙여 반환한다', () => {
    const data = JSON.stringify({ candidates: [{ content: { parts: [{ text: 'a' }, { text: 'b' }] } }] });
    expect(extractGoogleDelta(data)).toBe('ab');
  });

  it('MAX_TOKENS로 끝나면 잘림 에러를 던진다', () => {
    const data = JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'x' }] }, finishReason: 'MAX_TOKENS' }],
    });
    expect(() => extractGoogleDelta(data)).toThrow('너무 길어 잘렸습니다');
  });

  it('error 청크는 상태 코드를 담은 에러를 던진다', () => {
    const data = JSON.stringify({ error: { code: 503, message: 'overloaded' } });
    expect(() => extractGoogleDelta(data)).toThrow('Gemini API error: 503');
  });

  it('후보가 없으면 빈 문자열을 반환한다', () => {
    expect(extractGoogleDelta(JSON.stringify({}))).toBe('');
  });
});

describe('encodeEvent', () => {
  it('JSON 한 줄과 개행으로 직렬화한다', () => {
    expect(encodeEvent({ type: 'delta', text: 'a\nb' })).toBe('{"type":"delta","text":"a\\nb"}\n');
  });
});

describe('mapGenerateError', () => {
  it('503 메시지는 과부하 안내와 503으로 매핑한다', () => {
    expect(mapGenerateError('Gemini API error: 503')).toEqual({
      status: 503,
      error: 'API 서버가 일시적으로 과부하 상태입니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('429 메시지는 요청 과다 안내와 429로 매핑한다', () => {
    expect(mapGenerateError('Claude API error: 429')).toEqual({
      status: 429,
      error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('상태 코드와 무관하게 숫자 일부로만 들어간 503/429는 매칭하지 않는다', () => {
    expect(mapGenerateError('request id 15030').status).toBe(500);
    expect(mapGenerateError('request id 24290').status).toBe(500);
  });

  it('그 외는 원문과 500으로 매핑한다', () => {
    expect(mapGenerateError('boom')).toEqual({ status: 500, error: 'boom' });
  });
});

describe('toErrorResponse', () => {
  it('타임아웃은 한국어 안내와 504로 매핑한다', () => {
    const err = new DOMException('The operation timed out.', 'TimeoutError');
    expect(toErrorResponse(err)).toEqual({
      status: 504,
      error: '응답 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.',
    });
  });

  it('중단(abort)은 한국어 안내로 매핑한다', () => {
    const err = new DOMException('This operation was aborted', 'AbortError');
    expect(toErrorResponse(err)).toEqual({ status: 500, error: '요청이 중단되었습니다.' });
  });

  it('일반 에러는 메시지 기반 매핑을 따른다', () => {
    expect(toErrorResponse(new Error('Claude API error: 503')).status).toBe(503);
  });

  it('Error가 아닌 값은 Unknown error로 처리한다', () => {
    expect(toErrorResponse('x')).toEqual({ status: 500, error: 'Unknown error' });
  });
});

describe('streamDeltas', () => {
  const encoder = new TextEncoder();
  const bodyOf = (chunks: string[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const c of chunks) controller.enqueue(encoder.encode(c));
        controller.close();
      },
    });

  it('SSE 본문을 델타 텍스트 순서대로 내보낸다', async () => {
    const body = bodyOf(['data: {"t":"he"}\n\nda', 'ta: {"t":"llo"}\n\n']);
    const out: string[] = [];
    for await (const d of streamDeltas(body, (data) => JSON.parse(data).t)) out.push(d);
    expect(out).toEqual(['he', 'llo']);
  });

  it('끝에 빈 줄 없이 끝난 마지막 이벤트도 내보낸다', async () => {
    const body = bodyOf(['data: {"t":"a"}\n\ndata: {"t":"b"}']);
    const out: string[] = [];
    for await (const d of streamDeltas(body, (data) => JSON.parse(data).t)) out.push(d);
    expect(out).toEqual(['a', 'b']);
  });

  it('빈 델타는 내보내지 않는다', async () => {
    const body = bodyOf(['data: {"t":""}\n\n']);
    const out: string[] = [];
    for await (const d of streamDeltas(body, (data) => JSON.parse(data).t)) out.push(d);
    expect(out).toEqual([]);
  });
});

describe('buildEventStream', () => {
  const encoder = new TextEncoder();
  const sse = (chunks: string[]) =>
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const c of chunks) controller.enqueue(encoder.encode(c));
        controller.close();
      },
    });
  const extractT = (data: string) => JSON.parse(data).t as string;

  async function readEvents(stream: ReadableStream<Uint8Array>) {
    const text = await new Response(stream).text();
    return text
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  }

  it('delta들을 순서대로 보낸 뒤 가공된 최종 코드를 done으로 보낸다', async () => {
    const stream = buildEventStream({
      upstreamBody: sse(['data: {"t":"he"}\n\n', 'data: {"t":"llo"}\n\n']),
      extract: extractT,
      finalize: (text) => text.toUpperCase(),
      onCancel: () => {},
    });
    expect(await readEvents(stream)).toEqual([
      { type: 'delta', text: 'he' },
      { type: 'delta', text: 'llo' },
      { type: 'done', code: 'HELLO' },
    ]);
  });

  it('중간에 추출 오류가 나면 error 이벤트로 끝내고 done은 보내지 않는다', async () => {
    const stream = buildEventStream({
      upstreamBody: sse(['data: {"t":"a"}\n\n', 'data: {"boom":1}\n\n']),
      extract: (data) => {
        const parsed = JSON.parse(data);
        if (parsed.boom) throw new Error('Gemini API error: 429');
        return parsed.t;
      },
      finalize: (text) => text,
      onCancel: () => {},
    });
    expect(await readEvents(stream)).toEqual([
      { type: 'delta', text: 'a' },
      { type: 'error', error: '요청이 너무 많습니다. 잠시 후 다시 시도해주세요.' },
    ]);
  });

  it('응답이 비어 있으면 done 대신 error 이벤트를 보낸다', async () => {
    const stream = buildEventStream({
      upstreamBody: sse([]),
      extract: extractT,
      finalize: (text) => text,
      onCancel: () => {},
    });
    const events = await readEvents(stream);
    expect(events).toHaveLength(1);
    expect(events[0].type).toBe('error');
  });

  it('소비자가 취소하면 onCancel을 호출한다', async () => {
    let cancelled = 0;
    const hanging = new ReadableStream<Uint8Array>({ start() {} });
    const stream = buildEventStream({
      upstreamBody: hanging,
      extract: extractT,
      finalize: (text) => text,
      onCancel: () => {
        cancelled += 1;
      },
    });

    await stream.cancel();

    expect(cancelled).toBe(1);
  });
});

describe('createUpstreamSignal', () => {
  it('요청 시그널이 중단되면 상류 시그널도 중단된다', () => {
    const req = new AbortController();
    const { signal } = createUpstreamSignal(req.signal, 10_000);
    req.abort();
    expect(signal.aborted).toBe(true);
  });

  it('abort()를 호출하면 상류 시그널이 중단된다', () => {
    const req = new AbortController();
    const upstream = createUpstreamSignal(req.signal, 10_000);
    upstream.abort();
    expect(upstream.signal.aborted).toBe(true);
  });

  it('제한 시간이 지나면 상류 시그널이 중단된다', async () => {
    const req = new AbortController();
    const { signal } = createUpstreamSignal(req.signal, 20);
    expect(signal.aborted).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(signal.aborted).toBe(true);
  });
});

describe('buildEventStream 타임아웃', () => {
  it('상류가 타임아웃으로 끊기면 한국어 error 이벤트를 보낸다', async () => {
    const failing = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.error(new DOMException('The operation timed out.', 'TimeoutError'));
      },
    });
    const stream = buildEventStream({
      upstreamBody: failing,
      extract: (d) => d,
      finalize: (t) => t,
      onCancel: () => {},
    });
    const lines = (await new Response(stream).text()).split('\n').filter(Boolean).map((l) => JSON.parse(l));
    expect(lines).toEqual([{ type: 'error', error: '응답 시간이 초과되었습니다. 잠시 후 다시 시도해주세요.' }]);
  });
});
