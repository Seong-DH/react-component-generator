// /api/generate 계열 요청 본문을 검증하는 순수 함수. Bun.serve 부수효과가 없어 단위 테스트가 가능하다.

export type Provider = 'anthropic' | 'google';

/** 클라이언트(src/utils/promptValidation.ts)의 제한과 같은 값. server/는 src/를 import하지 않는다. */
export const MAX_PROMPT_LENGTH = 500;

const PROVIDERS: readonly Provider[] = ['anthropic', 'google'];

export type ParsedGenerateBody =
  | { ok: true; value: { prompt: string; apiKey?: string; provider: Provider } }
  | { ok: false; status: 400; error: string };

const fail = (error: string): ParsedGenerateBody => ({ ok: false, status: 400, error });

export function parseGenerateBody(raw: unknown): ParsedGenerateBody {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return fail('잘못된 요청 본문입니다.');
  }
  const body = raw as Record<string, unknown>;

  // provider는 ENV_KEYS 조회에 쓰이므로 화이트리스트로만 허용한다 ('toString' 같은 프로토타입 키 차단).
  const provider = body.provider === undefined ? 'anthropic' : body.provider;
  if (typeof provider !== 'string' || !PROVIDERS.includes(provider as Provider)) {
    return fail('지원하지 않는 provider입니다.');
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt) return fail('Prompt is required');
  if (Array.from(prompt).length > MAX_PROMPT_LENGTH) {
    return fail(`프롬프트는 ${MAX_PROMPT_LENGTH}자까지 입력할 수 있습니다.`);
  }

  if (body.apiKey !== undefined && typeof body.apiKey !== 'string') {
    return fail('잘못된 요청 본문입니다.');
  }

  return {
    ok: true,
    value: {
      prompt,
      ...(body.apiKey !== undefined && { apiKey: body.apiKey }),
      provider: provider as Provider,
    },
  };
}
