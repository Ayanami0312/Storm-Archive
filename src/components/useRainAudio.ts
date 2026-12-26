import { useEffect, useRef } from 'react';

function createRainBuffer(context: AudioContext): AudioBuffer {
  const seconds = 5;
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(2, length, context.sampleRate);
  for (let channel = 0; channel < 2; channel++) {
    const data = buffer.getChannelData(channel);
    // Paul Kellet's economy pink-noise filter keeps the rain soft and even.
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
      b6 = white * 0.115926;
      data[i] = pink;
    }
    // Gentle edge fade so looping does not click.
    const fade = Math.min(2048, Math.floor(length / 8));
    for (let i = 0; i < fade; i++) {
      const gain = i / fade;
      data[i] *= gain;
      data[length - 1 - i] *= gain;
    }
  }
  return buffer;
}

/**
 * Synthesised rain ambience, created entirely in the browser. No audio files
 * are downloaded and nothing leaves the device.
 */
export function useRainAudio(enabled: boolean, volume: number): void {
  const contextRef = useRef<AudioContext | null>(null);
  const gainRef = useRef<GainNode | null>(null);
  const volumeRef = useRef(volume);
  volumeRef.current = volume;

  useEffect(() => {
    if (!enabled) return;
    let context: AudioContext | null = null;
    let source: AudioBufferSourceNode | null = null;
    try {
      const AudioContextCtor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return;
      context = new AudioContextCtor();
      const buffer = createRainBuffer(context);
      source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;

      const highpass = context.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 360;
      highpass.Q.value = 0.35;

      const lowpass = context.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 5200;
      lowpass.Q.value = 0.25;

      const gain = context.createGain();
      const target = Math.max(0, Math.min(1, volumeRef.current / 100)) * 0.19;
      gain.gain.setValueAtTime(0.0001, context.currentTime);
      gain.gain.linearRampToValueAtTime(target, context.currentTime + 0.8);

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(gain);
      gain.connect(context.destination);
      source.start();

      contextRef.current = context;
      gainRef.current = gain;

      const resume = () => {
        if (context && context.state === 'suspended') void context.resume().catch(() => undefined);
      };
      resume();
      window.addEventListener('pointerdown', resume);

      return () => {
        window.removeEventListener('pointerdown', resume);
        try {
          source?.stop();
          source?.disconnect();
        } catch {
          /* ignore */
        }
        gainRef.current = null;
        contextRef.current = null;
        if (context) void context.close().catch(() => undefined);
      };
    } catch {
      return () => undefined;
    }
    // volume changes are handled by the effect below; the audio graph only depends on `enabled`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  useEffect(() => {
    const context = contextRef.current;
    const gain = gainRef.current;
    if (!context || !gain) return;
    const target = Math.max(0, Math.min(1, volume / 100)) * 0.19;
    try {
      gain.gain.setTargetAtTime(target, context.currentTime, 0.18);
    } catch {
      /* ignore */
    }
  }, [volume]);
}
