import { useEffect, useRef } from 'react';

interface StreamingCardProps {
  code: string;
}

/** 생성 중인 컴포넌트 카드. 코드 탭에 LLM 응답이 도착하는 대로 보여준다. */
export function StreamingCard({ code }: StreamingCardProps) {
  const blockRef = useRef<HTMLPreElement>(null);

  // 새 코드가 도착할 때마다 가장 최근 줄이 보이도록 아래로 따라간다.
  useEffect(() => {
    const block = blockRef.current;
    if (block) block.scrollTop = block.scrollHeight;
  }, [code]);

  return (
    <article className="win component-card streaming-card" aria-busy="true">
      <div className="win-title">
        <h2>생성 중</h2>
      </div>
      <div className="card-tabs" role="tablist">
        <button role="tab" aria-selected={false} className="tab" disabled>
          미리보기
        </button>
        <button role="tab" aria-selected={true} className="tab tab--active">
          코드
        </button>
      </div>
      <div className="card-content" role="tabpanel" aria-live="off">
        <div className="code-panel">
          <div className="panel-header">
            <h3>소스 코드</h3>
            <span className="streaming-status" role="status">
              <span className="led" aria-hidden="true" />
              작성 중
            </span>
          </div>
          <pre className="code-block streaming-code" ref={blockRef}>
            <code>{code || '응답을 기다리는 중...'}</code>
            <span className="caret" aria-hidden="true" />
          </pre>
        </div>
      </div>
    </article>
  );
}
