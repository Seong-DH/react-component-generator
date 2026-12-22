import { describe, it, expect } from 'vitest';
import { MAX_COMPONENTS, addComponent } from './componentList';
import type { GeneratedComponent } from '../types';

const make = (id: string): GeneratedComponent => ({
  id,
  prompt: id,
  code: '',
  createdAt: new Date('2026-12-22T00:00:00Z'),
});

describe('addComponent', () => {
  it('새 컴포넌트를 맨 앞에 추가한다', () => {
    expect(addComponent([make('a')], make('b')).map((c) => c.id)).toEqual(['b', 'a']);
  });

  it('최대 개수를 넘으면 가장 오래된 것부터 버린다', () => {
    const full = Array.from({ length: MAX_COMPONENTS }, (_, i) => make(`c${i}`));
    const result = addComponent(full, make('new'));
    expect(result).toHaveLength(MAX_COMPONENTS);
    expect(result[0].id).toBe('new');
    expect(result.map((c) => c.id)).not.toContain(`c${MAX_COMPONENTS - 1}`);
  });
});
