export function getRemainingDraws(event, participant) {
  if (!event || !participant || participant.isAbsent) return 0;
  const winCount = Number(participant.winCount ?? (participant.isWinner ? 1 : 0));
  const baseLimit = Number(event.maxWinsPerPerson ?? 1);
  if (baseLimit === 0) return Infinity;
  const effectiveLimit = Math.max(0, baseLimit + Number(participant.extraDrawQuota || 0));
  return Math.max(0, effectiveLimit - winCount);
}

export function isParticipantEligible(event, participant, options = {}) {
  if (!event || !participant || participant.isAbsent) return false;
  if (options.includePreviousWinners) return true;
  return getRemainingDraws(event, participant) > 0;
}

export function pickRandomWinners(candidates, count) {
  const pool = [...candidates];
  const take = Math.min(count, pool.length);
  // 암호학적 난수 기반 Fisher-Yates 셔플
  for (let i = pool.length - 1; i > 0; i--) {
    const randBuf = new Uint32Array(1);
    window.crypto.getRandomValues(randBuf);
    const j = randBuf[0] % (i + 1);
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, take);
}
