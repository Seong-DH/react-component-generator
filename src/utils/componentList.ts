import type { GeneratedComponent } from '../types';

/** localStorage 용량(약 5MB)을 넘기지 않도록 보관하는 컴포넌트 수를 제한한다. */
export const MAX_COMPONENTS = 30;

/** 새 컴포넌트를 맨 앞에 추가하고, 최대 개수를 넘으면 오래된 것부터 버린다. */
export function addComponent(
  list: GeneratedComponent[],
  component: GeneratedComponent,
): GeneratedComponent[] {
  return [component, ...list].slice(0, MAX_COMPONENTS);
}
