---
name: create-pr
description: 현재 브랜치의 변경사항을 분석해 GitHub Pull Request를 생성한다. 프로젝트 언어(해외 오픈소스는 영문, 한국 프로젝트는 한국어)를 판별해 references/의 알맞은 템플릿(영문 pr-template.en.md, 한국어 pr-template.ko.md)으로 본문을 작성한다. "PR 만들어줘", "PR 올려줘", "풀리퀘스트 생성", "create a PR", "open a pull request" 같은 요청에는 사용자가 skill 이름을 말하지 않아도 이 스킬을 사용한다. 커밋 자체나 머지에는 쓰지 않는다.
context: fork
allowed-tools: Read Glob Grep Bash
---

# Create PR

현재 브랜치를 푸시하고 GitHub Pull Request를 만든다. 별도 컨텍스트(fork)에서 실행되므로 사용자에게 되묻지 못한다. 판단이 갈리는 지점은 아래 기본값을 따르고, 무엇을 골랐는지 마지막 보고에 적는다.

## 절차

### 1. 사전 점검

```bash
git status --short
git branch --show-current
gh auth status
gh repo view --json nameWithOwner,defaultBranchRef,isFork,parent -q .
```

- `gh` 로그인이 안 되어 있거나 `origin` 원격이 없으면 중단하고 필요한 조치를 보고한다.
- 커밋되지 않은 변경이 있으면 중단하고 `/commit`을 먼저 실행하라고 보고한다. 커밋을 대신 만들지 않는다. 이 스킬의 범위는 PR 생성이다.
- 현재 브랜치에 같은 base로 열린 PR이 있는지 확인한다: `gh pr list --head <브랜치> --state open`. 있으면 새로 만들지 않고 그 URL을 보고한다.

### 2. base 브랜치와 작업 브랜치 결정

- base는 `defaultBranchRef`의 이름이다. 포크 저장소이고 upstream에 기여하는 흐름이면 `parent` 저장소를 base로 삼고 `--repo`로 지정한다.
- 현재 브랜치가 base와 같으면 기본 브랜치에서 PR을 만들 수 없다. 변경 내용에 맞는 새 브랜치(`feat/<요약>`, `fix/<요약>`)를 현재 HEAD에서 만들어 전환한다. 로컬 기본 브랜치를 되돌리거나 강제로 옮기지 않는다.
- base 대비 커밋이 없으면 "PR로 만들 변경이 없습니다."라고 보고하고 끝낸다: `git log origin/<base>..HEAD --oneline`.

### 3. 변경사항 분석

```bash
git fetch origin <base>
git log origin/<base>..HEAD --format='%h %s%n%b'
git diff origin/<base>...HEAD --stat
git diff origin/<base>...HEAD
```

- 커밋 메시지는 의도를, diff는 실제 변경을 보여준다. 둘이 어긋나면 diff를 믿는다.
- diff가 크면 파일별로 나눠 읽는다. 생성 파일과 락 파일(`bun.lock`, `package-lock.json` 등)은 내용을 읽지 않고 변경 사실만 요약한다.
- 왜 바꿨는지(배경)는 커밋 본문, 이슈 번호 참조, 기존 문서에서 찾는다. 근거가 없는 동기를 지어내지 않는다.

### 4. 템플릿 언어 판별

아래 신호로 영문과 한국어 중 하나를 고른다. 신호가 충돌하면 위쪽이 우선한다.

1. 저장소의 `CONTRIBUTING.md`, `.github/PULL_REQUEST_TEMPLATE*`가 특정 언어를 요구하는가. 요구하면 그 언어를 따른다. 저장소 자체 PR 템플릿이 있으면 그 구조를 우선 사용하고 이 스킬의 템플릿은 보조로만 쓴다.
2. `README.md`와 `AGENTS.md`/`CLAUDE.md`의 주 언어.
3. 최근 커밋 메시지 10개와 최근 머지된 PR 제목(`gh pr list --state merged --limit 5`)의 주 언어.
4. 저장소 소유자와 기여자가 한국 개발자 커뮤니티인지(한글 이슈, 한글 문서).

규칙은 단순하다. 한글이 주를 이루는 한국 프로젝트는 한국어, 그 외 해외 오픈소스는 영문이다. 한 PR 안에서 두 언어를 섞지 않는다. 신호가 정말 비슷하면 영문 대신 최근 커밋 메시지의 언어를 따르고, 보고에 판단 근거를 적는다.

언어를 고른 뒤에는 해당 파일 하나만 읽는다. 영문은 `references/pr-template.en.md`, 한국어는 `references/pr-template.ko.md`다.

### 5. 본문 작성

- 선택한 템플릿 파일의 섹션 구조를 그대로 유지하고 내용만 채운다. 해당 없는 섹션은 지우지 말고 "해당 없음"/"N/A"로 둔다. 리뷰어가 항목이 빠진 것인지 의도적으로 비운 것인지 구분할 수 있어야 한다.
- 제목은 70자 이내로, 저장소의 커밋 관례를 따른다(예: `feat: 프롬프트 500자 제한 검증 추가`).
- 변경 요약은 파일 목록이 아니라 리뷰어가 알아야 할 동작 변화 중심으로 쓴다.
- 테스트 항목에는 **실제로 실행한 것만** 체크하고 결과를 적는다. 프로젝트의 명령어는 `AGENTS.md`나 `package.json`에서 찾아 실행한다. 실행하지 못했거나 실패했으면 그대로 적는다. 실행하지 않은 검증을 통과했다고 쓰지 않는다.
- 스크린샷이나 UI 변경은 본문에 자리만 만들고, 이미지는 첨부하지 못했다고 적는다.
- 이슈 번호가 커밋이나 브랜치 이름에서 확인되면 `Closes #N`을 쓴다. 확인되지 않으면 쓰지 않는다.
- 본문 맨 끝에 시스템 지침에 PR 어트리뷰션 줄이 있으면 그대로 덧붙인다.

### 6. 푸시와 PR 생성

본문은 임시 파일에 쓴 뒤 `--body-file`로 전달한다. 인라인 문자열은 따옴표와 줄바꿈에서 깨지기 쉽다.

```bash
git push -u origin <브랜치>
gh pr create --base <base> --head <브랜치> --title "<제목>" --body-file <임시파일>
```

- 푸시는 현재 작업 브랜치에만 한다. `--force`는 쓰지 않는다. 푸시가 거부되면 원인(원격이 앞서 있음 등)을 보고하고 멈춘다.
- 사용자가 초안을 요청했거나 "draft"라고 했다면 `--draft`를 붙인다. 별도 요청이 없으면 일반 PR로 만든다.
- 임시 파일은 사용 후 삭제한다.
- **머지하지 않는다.** 리뷰어 지정, 라벨, 머지는 사용자가 요청한 경우에만 한다.

### 7. 보고

fork에서 실행되므로 마지막 메시지만 사용자에게 전달된다. 아래를 포함한다.

- PR URL, base와 head 브랜치
- 선택한 템플릿 언어와 근거 한 줄
- 새 브랜치를 만들었다면 그 이름
- 실행한 테스트와 결과, 실행하지 못한 항목
- 기본값으로 판단한 지점
