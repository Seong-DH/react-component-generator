import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';
import { STORAGE_KEYS } from './utils/storage';

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => ({
      ok: true,
      json: async () => ({ envKeys: { anthropic: false, google: false } }),
    })),
  );
});

describe('App API 키 저장', () => {
  it('기본 상태에서는 키를 입력해도 localStorage에 저장하지 않는다', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText('API 키'), 'AIza-secret');

    expect(localStorage.getItem(STORAGE_KEYS.apiKey)).toBeNull();
  });

  it('"이 브라우저에 키 기억하기"를 켜면 키를 저장한다', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText('API 키'), 'AIza-secret');
    await user.click(screen.getByLabelText('이 브라우저에 키 기억하기'));

    expect(localStorage.getItem(STORAGE_KEYS.apiKey)).toBe('"AIza-secret"');
  });

  it('기억하기를 끄면 저장된 키를 지운다', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByLabelText('이 브라우저에 키 기억하기'));
    await user.type(screen.getByLabelText('API 키'), 'AIza-secret');
    await user.click(screen.getByLabelText('이 브라우저에 키 기억하기'));

    expect(localStorage.getItem(STORAGE_KEYS.apiKey)).toBeNull();
  });

  it('이전 버전이 저장한 키는 기억 설정이 꺼져 있으면 불러오지 않고 삭제한다', () => {
    localStorage.setItem(STORAGE_KEYS.apiKey, JSON.stringify('AIza-old'));
    render(<App />);

    expect(screen.getByLabelText('API 키')).toHaveValue('');
    expect(localStorage.getItem(STORAGE_KEYS.apiKey)).toBeNull();
  });

  it('기억하기를 켜 둔 상태로 다시 열면 저장된 키를 복원한다', () => {
    localStorage.setItem(STORAGE_KEYS.rememberKey, 'true');
    localStorage.setItem(STORAGE_KEYS.apiKey, JSON.stringify('AIza-kept'));
    render(<App />);

    expect(screen.getByLabelText('API 키')).toHaveValue('AIza-kept');
  });
});

describe('App 키 기억하기 경고', () => {
  it('켜기 전에는 경고를 보여주지 않는다', () => {
    render(<App />);
    expect(screen.queryByText(/평문으로 저장/)).not.toBeInTheDocument();
  });

  it('켜면 AI 생성 코드가 키를 읽을 수 있다는 점을 알린다', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByLabelText('이 브라우저에 키 기억하기'));

    expect(screen.getByText(/AI 생성 코드가 읽을 수 있습니다/)).toBeInTheDocument();
    expect(screen.getByText(/공용 PC에서는 켜지 마세요/)).toBeInTheDocument();
  });
});
