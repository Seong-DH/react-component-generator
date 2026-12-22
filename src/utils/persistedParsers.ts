import type { GeneratedComponent, Provider } from '../types';

const PROVIDERS: readonly Provider[] = ['anthropic', 'google'];

export function parseString(raw: unknown): string | undefined {
  return typeof raw === 'string' ? raw : undefined;
}

export function parseProvider(raw: unknown): Provider | undefined {
  return PROVIDERS.find((provider) => provider === raw);
}

export function parseStringList(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.filter((item): item is string => typeof item === 'string');
}

function parseComponent(raw: unknown): GeneratedComponent | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const { id, prompt, code, createdAt } = raw as Record<string, unknown>;
  if (typeof id !== 'string' || typeof prompt !== 'string' || typeof code !== 'string') {
    return undefined;
  }
  if (typeof createdAt !== 'string') return undefined;

  const date = new Date(createdAt);
  if (Number.isNaN(date.getTime())) return undefined;

  return { id, prompt, code, createdAt: date };
}

/** 저장된 컴포넌트 목록을 복원한다. createdAt은 Date로 되돌리고 깨진 항목은 버린다. */
export function parseComponents(raw: unknown): GeneratedComponent[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  return raw.flatMap((item) => parseComponent(item) ?? []);
}
