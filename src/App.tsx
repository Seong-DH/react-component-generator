import { useState, useEffect } from 'react';
import { PromptInput } from './components/PromptInput';
import { ComponentCard } from './components/ComponentCard';
import { useComponentGenerator } from './hooks/useComponentGenerator';
import { usePersistentState } from './hooks/usePersistentState';
import { addToHistory } from './utils/promptHistory';
import { parseBoolean, parseProvider, parseString, parseStringList } from './utils/persistedParsers';
import { STORAGE_KEYS } from './utils/storage';
import type { Provider } from './types';
import './App.css';

const PROVIDER_CONFIG = {
  anthropic: { label: 'Anthropic', placeholder: 'sk-ant-...' },
  google: { label: 'Google', placeholder: 'AIza...' },
} as const;

function App() {
  // API 키는 기본적으로 저장하지 않는다. 미리보기가 같은 origin에서 AI 생성 코드를
  // 실행하므로, 저장된 키는 생성 코드가 localStorage로 읽어 갈 수 있다.
  const [rememberKey, setRememberKey] = usePersistentState(
    STORAGE_KEYS.rememberKey,
    false,
    parseBoolean,
  );
  const [apiKey, setApiKey] = usePersistentState(STORAGE_KEYS.apiKey, '', parseString, {
    enabled: rememberKey,
  });
  const [showKey, setShowKey] = useState(false);
  const [provider, setProvider] = usePersistentState<Provider>(
    STORAGE_KEYS.provider,
    'google',
    parseProvider,
  );
  const [history, setHistory] = usePersistentState<string[]>(
    STORAGE_KEYS.history,
    [],
    parseStringList,
  );
  const [envKeys, setEnvKeys] = useState<Record<Provider, boolean>>({
    anthropic: false,
    google: false,
  });
  const { components, isLoading, error, generate, removeComponent, clearAll } =
    useComponentGenerator();

  useEffect(() => {
    fetch('/api/config')
      .then((res) => res.json())
      .then((data) => setEnvKeys(data.envKeys))
      .catch(() => {});
  }, []);

  const hasEnvKey = envKeys[provider];

  const handleGenerate = (prompt: string) => {
    if (!apiKey.trim() && !hasEnvKey) {
      alert(`${PROVIDER_CONFIG[provider].label} API 키를 입력하거나 .env에 설정해주세요.`);
      return;
    }
    setHistory((prev) => addToHistory(prev, prompt));
    generate(prompt, apiKey || undefined, provider);
  };

  const handleProviderChange = (newProvider: Provider) => {
    setProvider(newProvider);
    setApiKey('');
  };

  const activeProvider = PROVIDER_CONFIG[provider].label;

  return (
    <div className="app">
      <header className="menubar">
        <h1 className="menubar-title">
          <span className="brand-mark" aria-hidden="true">RC</span>
          React 컴포넌트 생성기
        </h1>
        <dl className="menubar-meta" aria-label="현재 작업 상태">
          <div>
            <dt>제공자</dt>
            <dd>{activeProvider}</dd>
          </div>
          <div>
            <dt>생성됨</dt>
            <dd>{components.length}개</dd>
          </div>
        </dl>
      </header>

      <main className="workspace">
        <section className="win composer-panel" aria-labelledby="prompt-title">
          <PromptInput
            onGenerate={handleGenerate}
            isLoading={isLoading}
            history={history}
            onClearHistory={() => setHistory([])}
          />
        </section>

        <aside className="win settings-panel" aria-labelledby="settings-title">
          <div className="win-title">
            <h2 id="settings-title">실행 설정</h2>
          </div>
          <div className="win-body">
            <div className="field">
              <label htmlFor="provider">제공자</label>
              <select
                id="provider"
                value={provider}
                onChange={(e) => handleProviderChange(e.target.value as Provider)}
              >
                {Object.entries(PROVIDER_CONFIG).map(([key, { label }]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="api-key">API 키</label>
              <div className="api-key-field">
                <input
                  id="api-key"
                  type={showKey ? 'text' : 'password'}
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={
                    hasEnvKey
                      ? '서버 키 사용 중 (직접 입력으로 덮어쓰기 가능)'
                      : PROVIDER_CONFIG[provider].placeholder
                  }
                />
                <button
                  className="btn btn-toggle-key"
                  onClick={() => setShowKey(!showKey)}
                  type="button"
                >
                  {showKey ? '숨기기' : '보기'}
                </button>
              </div>
              <label className="remember-key">
                <input
                  type="checkbox"
                  checked={rememberKey}
                  onChange={(e) => setRememberKey(e.target.checked)}
                />
                이 브라우저에 키 기억하기
              </label>
              {rememberKey && (
                <p className="remember-key-warning">
                  키가 이 브라우저에 평문으로 저장되며, 미리보기에서 실행되는 AI 생성 코드가 읽을 수 있습니다. 공용 PC에서는 켜지 마세요.
                </p>
              )}
              <p className={`key-status ${hasEnvKey ? 'key-status--ready' : ''}`}>
                <span className="led" aria-hidden="true" />
                {hasEnvKey ? '.env 키가 연결되어 있습니다.' : '직접 입력하거나 서버 환경변수를 설정하세요.'}
              </p>
            </div>
          </div>
        </aside>
      </main>

      {error && (
        <div className="error-banner" role="alert">
          <strong>오류</strong>
          <p>{error}</p>
        </div>
      )}

      <section className="results-section" aria-label="생성 결과">
        {components.length > 0 && (
          <div className="results-header">
            <h2>생성된 컴포넌트</h2>
            <button className="btn btn-clear" onClick={clearAll}>
              전체 삭제
            </button>
          </div>
        )}

        {isLoading && (
          <div className="win loading-card" role="status">
            <div className="win-title">
              <h2>생성 중</h2>
            </div>
            <div className="win-body">
              <p>컴포넌트를 생성하고 있습니다. 잠시만 기다려주세요.</p>
              <div className="progress" aria-hidden="true">
                <div className="progress-fill" />
              </div>
            </div>
          </div>
        )}

        {components.length === 0 && !isLoading && (
          <div className="win empty-state">
            <div className="win-title">
              <h2>결과 창</h2>
            </div>
            <div className="win-body empty-body">
              <div className="empty-preview" aria-hidden="true">
                <div className="empty-canvas">
                  <div className="empty-card empty-card--primary" />
                  <div className="empty-card" />
                  <div className="empty-card empty-card--wide" />
                </div>
              </div>
              <div className="empty-copy">
                <h2>
                  아직 만든 컴포넌트가 없습니다<span className="caret" aria-hidden="true" />
                </h2>
                <p>위 입력창에 만들고 싶은 UI를 적거나 예시 프롬프트를 눌러 시작하세요.</p>
              </div>
            </div>
          </div>
        )}

        <div className="results-grid">
          {components.map((component) => (
            <ComponentCard
              key={component.id}
              component={component}
              onRemove={removeComponent}
              onRegenerate={handleGenerate}
              isLoading={isLoading}
            />
          ))}
        </div>
      </section>
    </div>
  );
}

export default App;
