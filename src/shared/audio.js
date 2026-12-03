/**
 * @file Sintetizador retro con Web Audio API (sin archivos externos).
 * Inicializa el AudioContext tras la primera interacción del usuario.
 */

const MUTE_KEY = 'arcade_muted';

let audioCtx = null;
let muted = readMuteState();

function readMuteState() {
  try {
    return globalThis?.localStorage?.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Inicializa o reanuda el AudioContext de Web Audio API.
 * Debe llamarse desde un evento de interacción del usuario.
 */
export function initAudio() {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;

  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

/**
 * Indica si el audio está silenciado.
 * @returns {boolean}
 */
export function isMuted() {
  return muted;
}

/**
 * Activa o desactiva el silencio global y persiste preferencia.
 * @param {boolean} nextMuted
 * @returns {boolean}
 */
export function setMuted(nextMuted) {
  muted = Boolean(nextMuted);
  try {
    globalThis?.localStorage?.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Ignorar error en modos restringidos
  }
  return muted;
}

/**
 * Alterna el estado de silencio.
 * @returns {boolean} Nuevo estado de silencio.
 */
export function toggleMute() {
  return setMuted(!muted);
}

function getReadyContext() {
  if (muted) return null;
  const ctx = audioCtx || initAudio();
  if (!ctx || ctx.state === 'suspended') return null;
  return ctx;
}

/**
 * Reproduce un tono sintetizado programáticamente.
 * @param {number} [frequency=440]
 * @param {number} [duration=0.1]
 * @param {OscillatorType} [type='square']
 * @param {number} [volume=0.09]
 * @param {number} [delay=0]
 */
export function playBeep(
  frequency = 440,
  duration = 0.1,
  type = 'square',
  volume = 0.09,
  delay = 0
) {
  const ctx = getReadyContext();
  if (!ctx) return;

  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(Math.max(0.001, volume), start);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.01);
}

/**
 * Reproduce un barrido de frecuencia (ideal para láseres o saltos).
 */
export function playSweep(startFreq, endFreq, duration = 0.14, type = 'sawtooth', volume = 0.08) {
  const ctx = getReadyContext();
  if (!ctx) return;

  const start = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(startFreq, start);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), start + duration);
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0008, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.01);
}

/**
 * Genera ruido blanco filtrado para explosiones o colisiones arcade.
 */
export function playNoise(duration = 0.22, volume = 0.12) {
  const ctx = getReadyContext();
  if (!ctx) return;

  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
  }

  const source = ctx.createBufferSource();
  source.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(950, ctx.currentTime);

  const gain = ctx.createGain();
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);

  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
}

function playSequence(notes, type = 'square', volume = 0.08) {
  let offset = 0;
  for (const [freq, dur] of notes) {
    playBeep(freq, dur, type, volume, offset);
    offset += dur * 0.9;
  }
}

/** Biblioteca de efectos de sonido arcade listos para usar en cualquier escena. */
export const sfx = {
  click: () => playBeep(620, 0.04, 'triangle', 0.05),
  turn: () => playBeep(340, 0.035, 'square', 0.04),
  eat: () => playSequence([[587, 0.06], [880, 0.08]], 'square', 0.08),
  coin: () => playSequence([[880, 0.07], [1318, 0.1]], 'square', 0.08),
  hit: () => {
    playSweep(210, 75, 0.18, 'sawtooth', 0.11);
    playNoise(0.14, 0.09);
  },
  explosion: () => {
    playNoise(0.28, 0.14);
    playSweep(160, 42, 0.25, 'sawtooth', 0.09);
  },
  laser: () => playSweep(920, 240, 0.1, 'square', 0.06),
  nearMiss: () => playSequence([[740, 0.05], [1108, 0.09]], 'triangle', 0.09),
  powerup: () => playSequence([[523, 0.08], [659, 0.08], [784, 0.14]], 'triangle', 0.09),
  lineClear: (lines = 1) => {
    const base = lines >= 4 ? 587 : 440;
    playSequence(
      [
        [base, 0.07],
        [base * 1.25, 0.07],
        [base * 1.5, lines >= 4 ? 0.18 : 0.11]
      ],
      'square',
      0.08
    );
  },
  gameover: () => playSequence([[392, 0.14], [330, 0.14], [262, 0.28]], 'sawtooth', 0.09),
  newRecord: () =>
    playSequence(
      [
        [523, 0.09],
        [659, 0.09],
        [784, 0.09],
        [1046, 0.22]
      ],
      'square',
      0.09
    )
};
