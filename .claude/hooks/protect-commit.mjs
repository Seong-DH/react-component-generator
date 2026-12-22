// PreToolUse 훅: git commit 직전에 전체 테스트를 실행하고, 하나라도 실패하면 커밋을 차단한다 (exit 2).
import { spawnSync } from 'node:child_process'

const input = JSON.parse(await new Response(process.stdin).text())
const command = input?.tool_input?.command ?? ''

// git commit 호출만 대상 (git -C x commit, git commit --amend 포함)
if (!/\bgit\b(\s+(-\S+|-\S+\s+\S+))*\s+commit\b/.test(command)) process.exit(0)

const result = spawnSync('bun', ['run', 'test'], {
  cwd: input.cwd ?? process.cwd(),
  encoding: 'utf8',
  shell: process.platform === 'win32',
})

if (result.status === 0) process.exit(0)

const tail = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim().split('\n').slice(-40).join('\n')
console.error(`[protect-commit] 테스트가 실패해 커밋을 차단했습니다. 실패를 고친 뒤 다시 커밋하세요.\n\n${tail}`)
process.exit(2)
