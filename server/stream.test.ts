import { describe, it, expect } from 'vitest';
import {
  parseSseChunk,
  extractAnthropicDelta,
  extractGoogleDelta,
  encodeEvent,
  mapGenerateError,
  streamDeltas,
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

  it('그 외는 원문과 500으로 매핑한다', () => {
    expect(mapGenerateError('boom')).toEqual({ status: 500, error: 'boom' });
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
