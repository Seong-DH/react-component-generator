import { describe, it, expect } from 'vitest';
import { parseNdjsonChunk, stripStreamFences } from './streamEvents';

describe('parseNdjsonChunk', () => {
  it('완결된 줄을 이벤트로 파싱한다', () => {
    const { events, rest } = parseNdjsonChunk('', '{"type":"delta","text":"a"}\n{"type":"done","code":"x"}\n');
    expect(events).toEqual([
      { type: 'delta', text: 'a' },
      { type: 'done', code: 'x' },
    ]);
    expect(rest).toBe('');
  });

  it('줄이 청크 경계에서 잘리면 다음 청크와 합친다', () => {
    const first = parseNdjsonChunk('', '{"type":"delta","te');
    expect(first.events).toEqual([]);
    const second = parseNdjsonChunk(first.rest, 'xt":"a"}\n');
    expect(second.events).toEqual([{ type: 'delta', text: 'a' }]);
  });

  it('깨진 줄은 무시한다', () => {
    const { events } = parseNdjsonChunk('', 'oops\n{"type":"done","code":"x"}\n');
    expect(events).toEqual([{ type: 'done', code: 'x' }]);
  });
});

describe('stripStreamFences', () => {
  it('여는 코드펜스 줄을 제거한다', () => {
    expect(stripStreamFences('```jsx\nconst A = 1;')).toBe('const A = 1;');
  });

  it('언어 표기 없이 도착한 여는 펜스도 제거한다', () => {
    expect(stripStreamFences('```\nconst A = 1;')).toBe('const A = 1;');
  });

  it('아직 도착 중인 펜스 조각(`)은 숨긴다', () => {
    expect(stripStreamFences('``')).toBe('');
  });

  it('닫는 코드펜스를 제거한다', () => {
    expect(stripStreamFences('const A = 1;\n```')).toBe('const A = 1;');
  });

  it('펜스가 없으면 그대로 둔다', () => {
    expect(stripStreamFences('const A = 1;\n')).toBe('const A = 1;\n');
  });
});
