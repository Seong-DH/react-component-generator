# server/AGENTS.md

## Module Context

Bun 런타임에서 실행되는 AI API 프록시 (진입점 index.ts). 프론트엔드 `src/`와 의존성을 공유하지 않고 HTTP(`/api/*`)로만 통신한다.

## Tech Stack & Constraints

- Bun 전용 API(`Bun.serve`, `process.env`) 사용. Node 전용 서버 코드로 바꾸지 않는다.
- 외부 SDK 없이 `fetch`로 직접 호출한다 (index.ts:69, 101). 새 Provider도 같은 방식을 따른다.
- 타입 검사와 ESLint 브라우저 globals 설정 밖에 있다 (tsconfig include, eslint.config.js:20). 타입을 직접 점검한다.

## Implementation Patterns

- 부수효과 없는 로직은 `generator.ts`, `fallback.ts`처럼 별도 모듈로 분리하고 `*.test.ts`를 옆에 둔다.
- 새 Provider 추가 시 수정 위치: `Provider` 타입(index.ts:57)과 `src/types/index.ts:1`, `ENV_KEYS`(59), 호출 함수, `/api/generate` 분기(183-186), 프론트 `PROVIDER_CONFIG`(src/App.tsx:8).
- 응답은 항상 `CORS_HEADERS`를 포함한다 (index.ts:51). 새 응답 경로에서 누락하지 않는다.

## Testing Strategy

```bash
bunx vitest run server/
```

모델 호출은 테스트하지 않는다. `withModelFallback`처럼 호출 함수를 인자로 받는 형태로 만들어 `vi.fn`으로 검증한다 (fallback.test.ts:6).

## Local Golden Rules

- 에러 메시지에 HTTP 상태 코드를 넣어야 한다. `/api/generate`와 `/api/generate/stream`은 `mapGenerateError`(stream.ts)가 메시지의 `\b503\b`, `\b429\b` 정규식 매칭으로 상태를 결정한다. 호출 함수의 에러 포맷(`... API error: ${status}`)이나 스트림 error 청크의 메시지(`extractGoogleDelta`)를 바꾸면 503/429 안내가 500으로 떨어진다.
- 요청 본문은 `parseGenerateBody`(request.ts)로 검증한다. `provider`는 화이트리스트라서 `ENV_KEYS[provider]`에 프로토타입 키가 들어가지 않는다. 새 Provider를 추가하면 `PROVIDERS`(request.ts)에도 넣는다.
- `withModelFallback`은 중간 실패를 버리고 마지막 에러만 던진다 (fallback.ts:15-19). 첫 모델의 429가 마지막 모델의 다른 에러에 가려질 수 있음을 감안한다.
- `provider` 기본값은 서버에서 `anthropic` (index.ts:161)이고 프론트 기본값은 `google` (src/App.tsx:16). 요청에 `provider`를 항상 명시하는 현재 동작 (useComponentGenerator.ts:26)을 유지한다.
- 클라이언트 키가 서버 `.env` 키보다 우선한다 (index.ts:65). 순서를 뒤집지 않는다.
