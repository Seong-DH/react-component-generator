# AGENTS.md

## Operational Commands

패키지 매니저와 런타임은 bun 고정. npm, yarn, pnpm 사용 금지 (bun.lock 기준).

```bash
bun install
bun run dev          # API(3002) + Vite 동시 실행
bun run build        # tsc -b && vite build
bun run lint
bun run test         # vitest run (src, server 모두)
bunx vitest run server/fallback.test.ts   # 단일 파일
```

- 변경 후 `bun run lint`, `bun run test`, `bun run build`를 순서대로 통과시킨다.
- `bun run build`의 `tsc -b`는 `src/`와 `vite.config.ts`만 검사한다 (tsconfig.app.json:27, tsconfig.node.json:25). `server/`는 타입 검사 대상이 아니므로 서버 수정 시 타입 오류를 직접 점검한다.
- dev 포트: API 3002 (server/index.ts:139), Vite 5173. Vite 프록시가 `/api`를 3002로 넘긴다 (vite.config.ts:11). 포트를 바꾸면 두 파일을 함께 수정한다.

## Golden Rules

### Immutable

- API 키 값을 클라이언트로 반환하지 않는다. `/api/config`는 불리언만 반환한다 (server/index.ts:150-153). 키는 서버 `process.env`에서만 읽는다 (server/index.ts:59-62).
- Google 요청 URL에 API 키가 쿼리로 들어간다 (server/index.ts:99). 해당 URL을 로그, 에러 메시지, 응답에 포함하지 않는다.
- `.env`는 커밋하지 않는다 (.gitignore, .worktreeinclude). 키 이름은 `.env.example` 기준.
- 민감 파일은 읽기, 수정, 출력, 우회 접근 모두 금지한다. 대상: `.env`, `.env.*`(`.env.example` 제외), `*credential*`, `*secret*`, `*.pem`, `*.key`, `id_rsa*`, `.npmrc`, `~/.ssh`, `~/.aws`. `.claude/settings.json`의 `permissions.deny`가 도구 수준에서 차단한다 (Read, Edit, 주요 Bash/PowerShell 읽기 명령).
- deny에 막혀도 `cat`, `type`, `Get-Content`, `printenv`, 스크립트, 서브에이전트 등 다른 경로로 우회하지 않는다. 값이 필요하면 사용자에게 요청한다.
- 키 설정 여부는 `/api/config`의 불리언으로만 확인한다. 키 이름이 필요하면 `.env.example`만 읽는다.
- 민감 파일 패턴을 추가하거나 deny 규칙을 완화할 때는 사용자 승인을 받는다.

### Hard Constraint (AI 생성 코드의 실행 제약)

생성 코드는 react-live `noInline` 모드로 실행된다 (src/components/LivePreview.tsx:14). 따라서 다음이 깨지면 미리보기가 빈 화면이 된다.

- `import` 문 금지, React는 전역 (server/index.ts:11).
- 마지막에 `render(<Component />)` 호출 필수 (server/index.ts:12, server/generator.ts:13-14).
- TypeScript 문법 금지, 순수 JavaScript (server/index.ts:20).
- 이 규칙은 SYSTEM_PROMPT(server/index.ts:7-49)에 있다. 프롬프트를 고칠 때 위 세 항목을 삭제하지 않는다.

### Double Defense (한쪽만 제거 금지)

- `render()` 호출: 프롬프트가 요구하고 (server/index.ts:12), `ensureRenderCall`이 누락을 보정한다 (server/generator.ts:16-23).
- 코드펜스: 프롬프트가 금지하고 (server/index.ts:16), `stripCodeFences`가 제거한다 (server/generator.ts:5-10).
- 프롬프트가 지켜진다고 가정해 후처리 함수를 지우지 않는다. 후처리가 있다고 프롬프트 규칙을 완화하지도 않는다.

### Asymmetry (Provider 경로가 다르다)

- Google만 모델 폴백 (server/index.ts:5, 134-136)과 `MAX_TOKENS` 절단 감지 (server/index.ts:123)가 있다.
- Anthropic은 단일 모델 고정(server/index.ts:77), `max_tokens` 4096(78), 절단 감지 없음.
- 스트리밍(`/api/generate/stream`)에서도 같은 비대칭이 유지된다. Google의 모델 폴백은 연결 단계 실패에만 적용된다. 코드가 일부 전송된 뒤의 `MAX_TOKENS` 절단이나 중간 오류는 폴백하지 않고 error 이벤트로 끝난다 (server/stream.ts `extractGoogleDelta`). Anthropic 스트림은 `max_tokens` 절단을 감지하지 않아 잘린 코드가 그대로 `done`으로 나간다.
- 공통 응답 처리를 바꿀 때 두 경로를 모두 확인한다. 한쪽에만 있는 처리를 다른 쪽에 이식할지는 사용자에게 확인한다.

### Test Boundary

- 테스트가 있는 영역: 서버 순수 함수 (server/generator.test.ts, server/fallback.test.ts), PromptInput (src/components/PromptInput.test.tsx).
- 테스트가 없는 영역: `server/index.ts` (Bun.serve 부수효과 때문에 로직을 순수 모듈로 분리해 둔 구조, server/generator.ts:1-2), 훅, 나머지 컴포넌트.
- 서버에 로직을 추가하면 `server/index.ts`에 넣지 말고 순수 함수로 분리해 테스트를 함께 작성한다.
- 테스트 대상 글롭은 vite.config.ts:20. `src/**/*.test.{ts,tsx}`, `server/**/*.test.ts` 밖에 테스트를 두지 않는다.

## Project Context

프롬프트로 React 컴포넌트를 생성하고 실시간 미리보기와 코드를 보여주는 개발자용 도구. UI 문구와 서버 에러 메시지는 한국어.

Stack: React 19, TypeScript, Vite 8, Vitest, Bun (API 프록시), react-live, Anthropic/Google API.

## Standards & References

- 설치와 실행 개요는 README.md 참조 (여기에 반복하지 않는다).
- TypeScript 제약: `verbatimModuleSyntax`, `erasableSyntaxOnly` (tsconfig.app.json). 타입은 `import type`으로 가져오고, enum, namespace, 생성자 매개변수 프로퍼티를 쓰지 않는다.
- 커밋: `<type>: <한국어 요약>` (feat, fix, refactor, chore). `/commit` 스킬 사용 (.claude/skills/commit/SKILL.md). 푸시는 사용자 요청 시에만.
- 코드를 생성하거나 수정하는 작업을 마치면 사용자에게 보고하기 전에 `evaluator` 서브 에이전트(.claude/agents/evaluator.md)를 호출한다. 변경 파일 경로와 작업 의도를 넘기고, 판정이 `수정 필요`/`차단`이면 결함을 고친 뒤 다시 호출한다. 문서, 설정만 바뀐 작업은 제외한다.
- Maintenance Policy: 이 문서의 규칙과 코드가 어긋난 것을 발견하면 작업을 멈추지 말고 마지막에 AGENTS.md 수정을 제안한다.

## Context Map

- **[서버 수정 (Bun, API 프록시)](./server/AGENTS.md)** — 에러 처리, Provider 호출, 모델 폴백, 프롬프트 수정 시.
- **[프론트엔드 수정 (React, 레트로 UI)](./src/AGENTS.md)** — 컴포넌트, 훅, 스타일, 테마 작업 시.
