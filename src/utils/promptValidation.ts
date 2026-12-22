export const MAX_PROMPT_LENGTH = 500;

export interface PromptValidation {
  valid: boolean;
  length: number;
  error?: string;
}

/** 앞뒤 공백을 제외한 글자 수(코드포인트 기준)로 프롬프트 길이를 검증한다. */
export function validatePrompt(prompt: string): PromptValidation {
  const length = Array.from(prompt.trim()).length;

  if (length > MAX_PROMPT_LENGTH) {
    return {
      valid: false,
      length,
      error: `프롬프트는 ${MAX_PROMPT_LENGTH}자까지 입력할 수 있습니다. ${length - MAX_PROMPT_LENGTH}자를 줄여주세요.`,
    };
  }

  return { valid: true, length };
}
