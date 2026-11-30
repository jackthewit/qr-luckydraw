// 리얼 아케이드·서바이벌 입체 효과음 + 커스텀 팡파레 오디오 엔진
class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.85;
    this.fanfarePreset = 'grand';
    this.customFanfareUrl = '';
    this.activeAudio = null;
    this.unlocked = false;
  }

  configure(soundConfig = {}) {
    if (soundConfig.muted !== undefined) this.muted = Boolean(soundConfig.muted);
    if (soundConfig.volume !== undefined) {
      this.volume = Math.max(0, Math.min(1, Number(soundConfig.volume) / 100));
    }
    if (soundConfig.fanfarePreset) this.fanfarePreset = soundConfig.fanfarePreset;
    if (soundConfig.customFanfareUrl !== undefined) {
      this.customFanfareUrl = soundConfig.customFanfareUrl || '';
    }
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (this.muted && this.activeAudio) {
      try {
        this.activeAudio.pause();
      } catch {}
    }
  }

  stopCustomAudio() {
    if (this.activeAudio) {
      try {
        this.activeAudio.pause();
        this.activeAudio.currentTime = 0;
      } catch {}
      this.activeAudio = null;
    }
  }

  // 키 입력(F 전체화면 등)이나 첫 클릭 시 오디오 컨텍스트를 즉시 깨워 원격 시작 시에도 소리가 100% 나도록 보장
  unlock() {
    if (typeof window === 'undefined') return;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) this.ctx = new AudioCtx();
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.ctx && !this.unlocked) {
        const buf = this.ctx.createBuffer(1, 1, 22050);
        const src = this.ctx.createBufferSource();
        src.buffer = buf;
        src.connect(this.ctx.destination);
        src.start(0);
        this.unlocked = true;
      }
    } catch {}
  }

  ensureContext() {
    if (this.muted || this.volume <= 0) return null;
    if (typeof window === 'undefined') return null;
    try {
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          this.ctx = new AudioCtx();
        }
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      return null;
    }
    return this.ctx;
  }

  createNoiseBuffer(ctx, durationSec = 0.1) {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  // 현장 LED 원형 쇼 버튼 터치 시 묵직한 타격 + 크리스탈 반짝임
  playOrbPress(tone = 'gold') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;

      // 서브베이스 임팩트
      const sub = ctx.createOscillator();
      const sGain = ctx.createGain();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(tone === 'ruby' ? 140 : 125, now);
      sub.frequency.exponentialRampToValueAtTime(38, now + 0.22);
      sGain.gain.setValueAtTime(0.38 * v, now);
      sGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      sub.connect(sGain);
      sGain.connect(ctx.destination);
      sub.start(now);
      sub.stop(now + 0.25);

      // 크리스탈 차임 스파클
      const freqs = tone === 'ruby' ? [659.25, 987.77, 1318.5] : [523.25, 783.99, 1046.5, 1567.98];
      freqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.032);
        g.gain.setValueAtTime(0.16 * v, now + idx * 0.032);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.032 + 0.28);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + idx * 0.032);
        osc.stop(now + idx * 0.032 + 0.3);
      });
    } catch {}
  }

  // 슬롯머신 레버 유압 클러치 & 스프링 기계음
  playLeverPull() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sawtooth';
      osc1.frequency.setValueAtTime(210, now);
      osc1.frequency.exponentialRampToValueAtTime(58, now + 0.16);
      gain1.gain.setValueAtTime(0.34 * v, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.18);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(240, now + 0.14);
      osc2.frequency.exponentialRampToValueAtTime(760, now + 0.38);
      gain2.gain.setValueAtTime(0.26 * v, now + 0.14);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.14);
      osc2.stop(now + 0.41);
    } catch {}
  }

  // 아케이드 게임 시작 팡파레 차임
  playArcadeStart() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      [440, 554.37, 659.25, 880, 1108.73].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.05);
        gain.gain.setValueAtTime(0.2 * v, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.22);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.24);
      });
    } catch {}
  }

  // 휠 플리퍼 & 슬롯 릴 기어 틱 사운드
  playTick(pitch = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(680 * pitch, now);
      osc.frequency.exponentialRampToValueAtTime(210 * pitch, now + 0.038);
      gain.gain.setValueAtTime(0.22 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.042);

      const noise = ctx.createBufferSource();
      noise.buffer = this.createNoiseBuffer(ctx, 0.018);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1800 * pitch;
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.11 * v, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.018);
      noise.connect(filter);
      filter.connect(nGain);
      nGain.connect(ctx.destination);
      noise.start(now);
    } catch {}
  }

  // 선물상자 서바이벌·스타라이트에서 불빛이 반짝반짝 옮겨 다닐 때 울리는 영롱한 크리스탈 벨 사운드
  playSparkleHop(stepIndex = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      const scale = [783.99, 880, 987.77, 1046.5, 1174.66, 1318.5, 1567.98, 1760];
      const baseFreq = scale[stepIndex % scale.length];

      const osc = ctx.createOscillator();
      const harmonic = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      harmonic.type = 'triangle';
      osc.frequency.setValueAtTime(baseFreq, now);
      harmonic.frequency.setValueAtTime(baseFreq * 2, now);

      gain.gain.setValueAtTime(0.17 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);

      osc.connect(gain);
      harmonic.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      harmonic.start(now);
      osc.stop(now + 0.15);
      harmonic.stop(now + 0.15);
    } catch {}
  }

  // 서바이벌 결승에서 거의 멈춘 듯하다가 옆 상자로 스윽 넘어가는 밀당(페이크 스톱) 효과음
  playSuspenseSlide() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.22);
      gain.gain.setValueAtTime(0.22 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
    } catch {}
  }

  // 선물상자가 터지기 직전 마법 에너지 응축 차징 사운드
  playBoxCharge(durationSec = 0.9) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;

      const osc = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const mainGain = ctx.createGain();

      osc.type = 'triangle';
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.exponentialRampToValueAtTime(1180, now + durationSec);

      lfo.frequency.setValueAtTime(18, now);
      lfoGain.gain.setValueAtTime(35, now);
      lfo.connect(lfoGain);
      lfoGain.connect(osc.frequency);

      mainGain.gain.setValueAtTime(0.02 * v, now);
      mainGain.gain.linearRampToValueAtTime(0.24 * v, now + durationSec * 0.92);
      mainGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec + 0.04);

      osc.connect(mainGain);
      mainGain.connect(ctx.destination);

      osc.start(now);
      lfo.start(now);
      osc.stop(now + durationSec + 0.05);
      lfo.stop(now + durationSec + 0.05);
    } catch {}
  }

  // 선물상자 뚜껑이 하늘로 뻥! 터지며 열리는 팝 + 환희 코드
  playGiftBoxPop(orderIdx = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;

      // 코르크/폭죽 뻥! 타격음
      const pop = ctx.createOscillator();
      const pGain = ctx.createGain();
      pop.type = 'sine';
      pop.frequency.setValueAtTime(320, now);
      pop.frequency.exponentialRampToValueAtTime(68, now + 0.13);
      pGain.gain.setValueAtTime(0.42 * v, now);
      pGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      pop.connect(pGain);
      pGain.connect(ctx.destination);
      pop.start(now);
      pop.stop(now + 0.16);

      // 폭죽 파열 노이즈
      const burst = ctx.createBufferSource();
      burst.buffer = this.createNoiseBuffer(ctx, 0.18);
      const bFilter = ctx.createBiquadFilter();
      bFilter.type = 'bandpass';
      bFilter.frequency.value = 2200;
      const bGain = ctx.createGain();
      bGain.gain.setValueAtTime(0.24 * v, now);
      bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      burst.connect(bFilter);
      bFilter.connect(bGain);
      bGain.connect(ctx.destination);
      burst.start(now);

      this.playSlotStop(orderIdx + 2);
      this.playMagicReveal();
    } catch {}
  }

  // 가챠 크랭크 핸들 회전 래칫 기어 사운드
  playCrankTurn() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    for (let i = 0; i < 8; i++) {
      setTimeout(() => this.playTick(0.72 + i * 0.07), i * 65);
    }
  }

  // 스노우볼 가챠 눈보라 회오리 믹싱 사운드
  playSnowSwirl(durationSec = 1.8) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, durationSec);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 3.2;
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(1650, now + durationSec * 0.55);
      filter.frequency.exponentialRampToValueAtTime(520, now + durationSec);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.02 * v, now);
      g.gain.linearRampToValueAtTime(0.2 * v, now + durationSec * 0.35);
      g.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    } catch {}
  }

  // 가챠 캡슐 볼이 슈트 파이프를 데구르르 타고 내려와 배출구 플랩을 '덜컥! 통!' 치며 빠져나오는 소리!
  playBallChuteDrop() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;

      // 1) 파이프 속을 또르르 굴러 내려가는 소리 (4연타 바운스)
      [0, 0.09, 0.17, 0.24].forEach((tOff, i) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(580 - i * 55, now + tOff);
        osc.frequency.exponentialRampToValueAtTime(240, now + tOff + 0.055);
        g.gain.setValueAtTime(0.18 * v, now + tOff);
        g.gain.exponentialRampToValueAtTime(0.001, now + tOff + 0.06);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + tOff);
        osc.stop(now + tOff + 0.065);
      });

      // 2) 배출구 도어를 밀고 '통!' 튀어나와 트레이에 착지하는 소리
      const clunk = ctx.createOscillator();
      const cGain = ctx.createGain();
      clunk.type = 'sine';
      clunk.frequency.setValueAtTime(260, now + 0.34);
      clunk.frequency.exponentialRampToValueAtTime(520, now + 0.42);
      clunk.frequency.exponentialRampToValueAtTime(140, now + 0.52);
      cGain.gain.setValueAtTime(0.34 * v, now + 0.34);
      cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.54);
      clunk.connect(cGain);
      cGain.connect(ctx.destination);
      clunk.start(now + 0.34);
      clunk.stop(now + 0.55);
    } catch {}
  }

  // 캡슐 위아래 껍질이 '쩍! 퐁!' 갈라지며 열리는 소리
  playCapsulePopOpen() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(380, now);
      osc.frequency.exponentialRampToValueAtTime(1120, now + 0.09);
      g.gain.setValueAtTime(0.32 * v, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.13);

      this.playMagicReveal();
    } catch {}
  }

  // 슬롯머신 마지막 릴 정지 직전 카지노 리치(Reach) 긴장 알람 벨!
  playSlotReachAlert() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      [0, 0.13, 0.26].forEach((off, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(idx % 2 === 0 ? 880 : 1174.66, now + off);
        g.gain.setValueAtTime(0.13 * v, now + off);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.11);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + off);
        osc.stop(now + off + 0.12);
      });
    } catch {}
  }

  // 골든 랜턴 서바이벌: 겨울 칼바람이 불고 등불이 '치익- 훅!' 꺼지는 소리
  playLanternGust(count = 1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;

      const wind = ctx.createBufferSource();
      wind.buffer = this.createNoiseBuffer(ctx, 0.42);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.Q.value = 2.5;
      filter.frequency.setValueAtTime(950, now);
      filter.frequency.exponentialRampToValueAtTime(280, now + 0.4);
      const wGain = ctx.createGain();
      wGain.gain.setValueAtTime(0.24 * v, now);
      wGain.gain.exponentialRampToValueAtTime(0.001, now + 0.42);
      wind.connect(filter);
      filter.connect(wGain);
      wGain.connect(ctx.destination);
      wind.start(now);

      const pops = Math.min(count, 4);
      for (let i = 0; i < pops; i++) {
        const off = i * 0.06;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420 - i * 40, now + off);
        osc.frequency.exponentialRampToValueAtTime(110, now + off + 0.09);
        g.gain.setValueAtTime(0.18 * v, now + off);
        g.gain.exponentialRampToValueAtTime(0.001, now + off + 0.1);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + off);
        osc.stop(now + off + 0.11);
      }
    } catch {}
  }

  // 스타라이트 핀스팟: 타겟 락온 비프음 (삐-삐-삐-삡!!)
  playTargetLockBeep(high = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(high ? 1567.98 : 1046.5, now);
      g.gain.setValueAtTime(0.2 * v, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (high ? 0.24 : 0.08));
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + (high ? 0.26 : 0.09));
    } catch {}
  }

  // 클라이맥스 직전 심장박동 사운드 (두근-두근!)
  playHeartbeat() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      [0, 0.16].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(idx === 0 ? 98 : 82, now + offset);
        osc.frequency.exponentialRampToValueAtTime(36, now + offset + 0.15);
        gain.gain.setValueAtTime((idx === 0 ? 0.4 : 0.3) * v, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.16);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + offset);
        osc.stop(now + offset + 0.17);
      });
    } catch {}
  }

  // 드럼롤 & 서스펜스 라이저
  playDrumroll(durationSec = 1.6) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;

      const hits = Math.max(4, Math.floor(durationSec * 18));
      for (let i = 0; i < hits; i++) {
        const t = now + (i / hits) * durationSec;
        const progress = i / hits;
        const src = ctx.createBufferSource();
        src.buffer = this.createNoiseBuffer(ctx, 0.045);
        const filter = ctx.createBiquadFilter();
        filter.type = 'highpass';
        filter.frequency.value = 900 + progress * 1200;
        const g = ctx.createGain();
        g.gain.setValueAtTime((0.06 + progress * 0.17) * v, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
        src.connect(filter);
        filter.connect(g);
        g.connect(ctx.destination);
        src.start(t);
      }

      const riser = ctx.createOscillator();
      const rGain = ctx.createGain();
      riser.type = 'sawtooth';
      riser.frequency.setValueAtTime(180, now);
      riser.frequency.exponentialRampToValueAtTime(760, now + durationSec);
      rGain.gain.setValueAtTime(0.02 * v, now);
      rGain.gain.linearRampToValueAtTime(0.14 * v, now + durationSec * 0.9);
      rGain.gain.exponentialRampToValueAtTime(0.001, now + durationSec + 0.05);
      riser.connect(rGain);
      rGain.connect(ctx.destination);
      riser.start(now);
      riser.stop(now + durationSec + 0.06);
    } catch {}
  }

  // 슬롯 릴 하나가 묵직하게 쾅! 멈추는 브레이크 타격음
  playSlotStop(stepIndex = 0) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98];
      const freq = notes[stepIndex % notes.length];

      const thud = ctx.createOscillator();
      const tGain = ctx.createGain();
      thud.type = 'sine';
      thud.frequency.setValueAtTime(165, now);
      thud.frequency.exponentialRampToValueAtTime(42, now + 0.15);
      tGain.gain.setValueAtTime(0.38 * v, now);
      tGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      thud.connect(tGain);
      tGain.connect(ctx.destination);
      thud.start(now);
      thud.stop(now + 0.17);

      [freq, freq * 1.25].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime((idx === 0 ? 0.25 : 0.14) * v, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.38);
      });
    } catch {}
  }

  // 캡슐/카드 반짝 오픈 매직 차임
  playMagicReveal() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      [587.33, 783.99, 987.77, 1174.66, 1567.98, 1975.53].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.05);
        gain.gain.setValueAtTime(0.2 * v, now + i * 0.05);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.05 + 0.42);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.05);
        osc.stop(now + i * 0.05 + 0.44);
      });
    } catch {}
  }

  // 카드 스냅 플립음
  playCardFlip() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(920, now + 0.13);
      gain.gain.setValueAtTime(0.24 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.16);
    } catch {}
  }

  // 레이스 신호등 비프음
  playRaceBeep(isGo = false) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(isGo ? 880 : 440, now);
      const dur = isGo ? 0.38 : 0.18;
      gain.gain.setValueAtTime(0.18 * v, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch {}
  }

  // 부스터 제트 스퍼트 효과음
  playBoostWhoosh() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      const src = ctx.createBufferSource();
      src.buffer = this.createNoiseBuffer(ctx, 0.35);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(400, now);
      filter.frequency.exponentialRampToValueAtTime(2400, now + 0.32);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.22 * v, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      src.connect(filter);
      filter.connect(g);
      g.connect(ctx.destination);
      src.start(now);
    } catch {}
  }

  // 잭팟 코인 우수수 쏟아지는 소리
  playCoinShower() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const v = this.volume;
    for (let i = 0; i < 14; i++) {
      setTimeout(() => {
        try {
          const now = ctx.currentTime;
          const osc = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          const base = 1650 + Math.random() * 950;
          osc.frequency.setValueAtTime(base, now);
          osc.frequency.setValueAtTime(base * 1.25, now + 0.04);
          g.gain.setValueAtTime(0.12 * v, now);
          g.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
          osc.connect(g);
          g.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 0.18);
        } catch {}
      }, i * 65);
    }
  }

  // 당첨 확정 메인 팡파레
  playFanfare(overridePreset = null, overrideUrl = null) {
    if (this.muted || this.volume <= 0) return;

    const preset = overridePreset || this.fanfarePreset || 'grand';
    const customUrl = overrideUrl !== null ? overrideUrl : this.customFanfareUrl;

    this.stopCustomAudio();

    if (preset === 'custom' && customUrl) {
      try {
        const audio = new Audio(customUrl);
        audio.volume = this.volume;
        this.activeAudio = audio;
        audio.play().catch(() => {
          this.playSynthFanfare('grand');
        });
        return;
      } catch {
        this.playSynthFanfare('grand');
        return;
      }
    }

    this.playSynthFanfare(preset);
  }

  playSynthFanfare(preset = 'grand') {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const v = this.volume;
    const now = ctx.currentTime;

    this.playCoinShower();

    if (preset === 'holiday') {
      const notes = [
        { f: 659.25, d: 0, l: 0.16 },
        { f: 659.25, d: 0.18, l: 0.16 },
        { f: 659.25, d: 0.36, l: 0.32 },
        { f: 659.25, d: 0.72, l: 0.16 },
        { f: 783.99, d: 0.9, l: 0.18 },
        { f: 523.25, d: 1.1, l: 0.22 },
        { f: 587.33, d: 1.34, l: 0.18 },
        { f: 659.25, d: 1.54, l: 0.85 },
        { f: 1046.5, d: 1.54, l: 0.85 },
      ];
      notes.forEach(({ f, d, l }) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + d);
        g.gain.setValueAtTime(0.25 * v, now + d);
        g.gain.exponentialRampToValueAtTime(0.001, now + d + l);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + d);
        osc.stop(now + d + l + 0.02);
      });
      return;
    }

    if (preset === 'arcade') {
      const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5, 1318.5, 1567.98];
      notes.forEach((f, idx) => {
        const d = idx * 0.095;
        const l = idx === notes.length - 1 ? 0.9 : 0.12;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.setValueAtTime(f, now + d);
        g.gain.setValueAtTime(0.16 * v, now + d);
        g.gain.exponentialRampToValueAtTime(0.001, now + d + l);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(now + d);
        osc.stop(now + d + l + 0.02);
      });
      return;
    }

    const chords = [
      { freqs: [523.25, 659.25], delay: 0, dur: 0.14 },
      { freqs: [523.25, 659.25], delay: 0.15, dur: 0.14 },
      { freqs: [523.25, 659.25], delay: 0.3, dur: 0.14 },
      { freqs: [659.25, 783.99, 1046.5], delay: 0.46, dur: 0.42 },
      { freqs: [587.33, 739.99, 987.77], delay: 0.92, dur: 0.36 },
      { freqs: [523.25, 659.25, 783.99, 1046.5, 1318.5], delay: 1.32, dur: 1.25 },
    ];

    chords.forEach(({ freqs, delay, dur }) => {
      freqs.forEach((f) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        const filter = ctx.createBiquadFilter();
        filter.type = 'lowpass';
        filter.frequency.value = 2600;

        osc.frequency.setValueAtTime(f, now + delay);
        g.gain.setValueAtTime(0.001, now + delay);
        g.gain.linearRampToValueAtTime(0.14 * v, now + delay + 0.025);
        g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);

        osc.connect(filter);
        filter.connect(g);
        g.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.03);
      });
    });
  }

  playJoinChime() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    try {
      const now = ctx.currentTime;
      const v = this.volume;
      [783.99, 1046.5, 1318.5].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.075);
        gain.gain.setValueAtTime(0.14 * v, now + idx * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.075 + 0.24);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.075);
        osc.stop(now + idx * 0.075 + 0.26);
      });
    } catch {}
  }
}

export const sound = new SoundEngine();
