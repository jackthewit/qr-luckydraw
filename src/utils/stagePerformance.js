// 한 텀 추첨 인원수(1~20명)에 따라 서스펜스 리듬과 당첨자 간 여운 텀(interStepHoldMs)을 자동 최적화
export const MAX_DRAW_COUNT_PER_TERM = 20;

export function clampDrawCount(value) {
  const n = Math.floor(Number(value) || 1);
  return Math.max(1, Math.min(MAX_DRAW_COUNT_PER_TERM, n));
}

export function getDrawTempoProfile(drawCount) {
  const count = clampDrawCount(drawCount);
  if (count === 1) {
    return {
      tier: 'solo',
      label: '단독 집중 연출',
      shortLabel: '집중 템포',
      scale: 1.0,
      fastSteps: 28,
      slowSteps: 12,
      fakeCount: 2,
      chargeMs: 950,
      interStepHoldMs: 1300,
      finishHoldMs: 1950,
    };
  }
  if (count <= 5) {
    return {
      tier: 'relay',
      label: '리듬 순차 릴레이',
      shortLabel: '릴레이 템포',
      scale: 0.72,
      fastSteps: 18,
      slowSteps: 8,
      fakeCount: 1,
      chargeMs: 680,
      interStepHoldMs: 1180,
      finishHoldMs: 1650,
    };
  }
  if (count <= 12) {
    return {
      tier: 'rally',
      label: '텐션 스피디 랠리',
      shortLabel: '스피디 랠리',
      scale: 0.5,
      fastSteps: 12,
      slowSteps: 5,
      fakeCount: 0,
      chargeMs: 460,
      interStepHoldMs: 880,
      finishHoldMs: 1450,
    };
  }
  return {
    tier: 'hyper',
    label: '대규모 하이퍼 랠리',
    shortLabel: '하이퍼 랠리',
    scale: 0.36,
    fastSteps: 9,
    slowSteps: 4,
    fakeCount: 0,
    chargeMs: 360,
    interStepHoldMs: 680,
    finishHoldMs: 1300,
  };
}

// 리소그래프 4원색 + 프로젝터 고대비 컬러 팔레트
export const RISO_CONFETTI_COLORS = ['#EA4335', '#2563EB', '#0F9D58', '#FACC15', '#161514'];
