// PostToolUse 훅: src/ 아래 파일을 쓰거나 수정했는데 같은 이름의 테스트 파일이 없으면 stderr로 경고 1줄을 남긴다.
// 도구는 이미 실행된 뒤이므로 작업은 되돌리거나 막지 않는다.
import { existsSync } from 'node:fs'
import { basename, dirname, extname, join, relative, resolve } from 'node:path'

const input = JSON.parse(await new Response(process.stdin).text())
const cwd = input.cwd ?? process.cwd()
const filePath = input?.tool_input?.file_path
if (!filePath) process.exit(0)

const rel = relative(cwd, resolve(cwd, filePath)).replaceAll('\\', '/')
const ext = extname(rel)
const isSource = rel.startsWith('src/') && ['.ts', '.tsx'].includes(ext)
if (!isSource || /\.(test|d)\.tsx?$/.test(rel)) process.exit(0)

const dir = dirname(resolve(cwd, rel))
const name = basename(rel, ext)
const hasTest = ['.test.ts', '.test.tsx'].some((s) => existsSync(join(dir, name + s)))
if (hasTest) process.exit(0)

console.error(`[remind-test] 테스트 파일 누락: ${rel} → ${dirname(rel)}/${name}.test.ts(x) 가 없습니다.`)
process.exit(2)
