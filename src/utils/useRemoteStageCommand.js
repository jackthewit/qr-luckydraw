import { useEffect, useRef } from 'react';

// 오래된 클로저(Stale Closure)나 React 배칭 누락 없이 원격 명령을 100% 실행하는 공용 훅
export function useRemoteStageCommand({ onStart, onStop }) {
  const handlersRef = useRef({ onStart, onStop });
  handlersRef.current = { onStart, onStop };

  useEffect(() => {
    const handleRemoteEvent = (evt) => {
      const cmd = evt.detail;
      if (!cmd?.action) return;
      const h = handlersRef.current;

      if (cmd.action === 'start') {
        h.onStart?.();
      } else if (cmd.action === 'stop') {
        h.onStop?.();
      }
    };

    window.addEventListener('luckydraw-game-action', handleRemoteEvent);
    return () => window.removeEventListener('luckydraw-game-action', handleRemoteEvent);
  }, []);
}
