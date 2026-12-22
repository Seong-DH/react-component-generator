import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { StreamingCard } from './StreamingCard';

describe('StreamingCard', () => {
  it('코드 탭이 선택되어 있고 미리보기 탭은 비활성이다', () => {
    render(<StreamingCard code="" />);
    expect(screen.getByRole('tab', { name: '코드' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: '미리보기' })).toBeDisabled();
  });

  it('첫 응답 전에는 대기 문구를 보여준다', () => {
    render(<StreamingCard code="" />);
    expect(screen.getByText('응답을 기다리는 중...')).toBeInTheDocument();
  });

  it('도착한 코드를 그대로 보여준다', () => {
    render(<StreamingCard code={'const A = () => {'} />);
    expect(screen.getByText('const A = () => {')).toBeInTheDocument();
    expect(screen.queryByText('응답을 기다리는 중...')).not.toBeInTheDocument();
  });
});
