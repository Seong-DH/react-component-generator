# src/AGENTS.md

## Module Context

Vite로 번들되는 React 19 프론트엔드. `/api/generate`, `/api/config`만 서버와 통신한다 (hooks/useComponentGenerator.ts:23, App.tsx:25).

## Tech Stack & Constraints

- 스타일은 일반 CSS 두 파일(index.css 전역 토큰, App.css 컴포넌트)만 사용한다. CSS-in-JS, Tailwind 없음.
- 폰트는 npm 패키지 `galmuri`의 woff2를 직접 선언해 쓴다 (index.css:1-11). 외부 CDN 링크나 `galmuri.css` 전체 import는 쓰지 않는다 (미사용 폰트가 번들에 포함된다).
- 상태는 `useState`와 훅(`useComponentGenerator`)만 사용한다. 전역 상태 라이브러리 없음.

## Implementation Patterns

- 레트로 UI의 공통 단위는 창 클래스 `.win` / `.win-title` / `.win-body` (App.css). 새 패널은 이 구조를 재사용한다.
- 색과 폰트는 `:root` 변수(index.css:19-34)를 쓴다. 새 색이 필요하면 변수를 먼저 추가한다.
- 버튼은 `.btn` 기본 클래스에 변형 클래스를 덧붙인다 (예: `btn btn-generate`).
- 대부분의 UI 문구는 한국어. 동작이 같으면 문구를 통일한다 (예: "재생성", "삭제").

## Testing Strategy

```bash
bunx vitest run src/
```

jsdom 환경, `afterEach`에서 `cleanup` 자동 실행 (test/setup.ts:6). 버튼은 접근 가능한 이름(`getByRole('button', { name })`)으로 조회하므로 버튼 문구를 바꾸면 테스트가 깨진다 (PromptInput.test.tsx: '컴포넌트 생성', '생성 중...').

## Local Golden Rules

- `LivePreview`는 `noInline`을 유지한다 (components/LivePreview.tsx:14). 제거하면 서버가 주입한 `render()` 호출 방식과 충돌한다.
- 미리보기 영역(`.preview-render`)은 생성 코드를 실행하는 곳이다. 앱 테마 CSS가 생성 컴포넌트에 새지 않도록 전역 요소 선택자(`button`, `h1` 등)에 스타일을 추가하지 않는다. index.css:48-53의 `font: inherit` 같은 최소 리셋만 유지한다.
- 모션은 `prefers-reduced-motion` 대응이 있다 (App.css 하단). 새 애니메이션도 같은 블록에서 끈다.
- `alert()`로 키 누락을 알린다 (App.tsx:35). 이 흐름을 바꾸면 서버 400 응답(server/index.ts:169-174)과 중복 안내가 되지 않게 한다.
- localStorage 키는 `STORAGE_KEYS`(utils/storage.ts)에만 정의하고 `rcg:` 접두사를 쓴다. 저장 상태는 `usePersistentState`로 다루며, 읽은 값은 반드시 `utils/persistedParsers.ts`의 파서로 검증한다 (스키마가 바뀌거나 값이 깨져도 앱이 죽지 않게 하기 위함).
- API 키는 사용자가 "이 브라우저에 키 기억하기"를 켰을 때만 `rcg:apiKey`에 평문으로 저장한다 (App.tsx의 `enabled: rememberKey`). 기본값을 켜지 않는다. 미리보기가 같은 origin에서 AI 생성 코드를 실행하므로 저장된 키는 생성 코드가 읽어 갈 수 있다. 이 값을 로그, 에러 메시지, 서버 외 다른 곳으로 보내지 않는다.
- 저장하는 컴포넌트 수는 `MAX_COMPONENTS`(utils/componentList.ts)로 제한한다. 목록에 항목을 더할 때는 `addComponent`를 쓴다.
- `usePersistentState`는 값이 실제로 바뀌기 전에는 localStorage에 쓰지 않는다 (hooks/usePersistentState.ts). 검증에 실패한 저장 원본을 마운트 직후 초기값으로 덮어써 잃지 않기 위함이다. 마운트 시 쓰기에 의존하는 코드를 만들지 않는다.
