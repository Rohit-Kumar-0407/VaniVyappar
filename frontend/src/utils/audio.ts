/**
 * MediaRecorder capture for the mic button. MediaRecorder usually emits WebM;
 * where Web Audio is available we decode, resample to 16 kHz mono and encode
 * PCM WAV, which is the format the backend documents for /api/voice.
 */

const TARGET_SAMPLE_RATE = 16000;

export interface RecordingResult {
  blob: Blob;
  filename: string;
}

export interface RecorderSession {
  stop: () => Promise<RecordingResult>;
}

type AudioContextConstructor = typeof AudioContext;

function audioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  if (typeof window.AudioContext === 'function') return window.AudioContext;
  const withWebkit = window as Window & { webkitAudioContext?: AudioContextConstructor };
  return withWebkit.webkitAudioContext;
}

function supportedMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = ['audio/wav', 'audio/webm;codecs=opus', 'audio/webm'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function writeAscii(view: DataView, offset: number, text: string): void {
  for (let index = 0; index < text.length; index += 1) {
    view.setUint8(offset + index, text.charCodeAt(index));
  }
}

function resample(input: Float32Array, fromRate: number, toRate: number, frames: number): Float32Array {
  const output = new Float32Array(frames);
  if (input.length === 0) return output;
  const ratio = fromRate / toRate;
  for (let index = 0; index < frames; index += 1) {
    const position = index * ratio;
    const left = Math.min(Math.floor(position), input.length - 1);
    const right = Math.min(left + 1, input.length - 1);
    const mix = position - left;
    output[index] = input[left] * (1 - mix) + input[right] * mix;
  }
  return output;
}

function encodeWav(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const dataBytes = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buffer);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let index = 0; index < samples.length; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]));
    view.setInt16(44 + index * 2, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
  }
  return buffer;
}

export async function toWavBlob(blob: Blob): Promise<Blob> {
  if (blob.type.includes('wav')) return blob;
  const Ctor = audioContextConstructor();
  if (!Ctor) return blob;
  const context = new Ctor();
  try {
    const decoded: AudioBuffer = await context.decodeAudioData(await blob.arrayBuffer());
    const frames = Math.floor((decoded.length * TARGET_SAMPLE_RATE) / decoded.sampleRate);
    const mono = new Float32Array(frames);
    for (let channel = 0; channel < decoded.numberOfChannels; channel += 1) {
      const resampled = resample(
        decoded.getChannelData(channel),
        decoded.sampleRate,
        TARGET_SAMPLE_RATE,
        frames,
      );
      for (let index = 0; index < frames; index += 1) {
        mono[index] += resampled[index] / decoded.numberOfChannels;
      }
    }
    return new Blob([encodeWav(mono, TARGET_SAMPLE_RATE)], { type: 'audio/wav' });
  } catch {
    // If decoding is unsupported, upload the original WebM rather than losing the recording.
    return blob;
  } finally {
    if (typeof context.close === 'function') {
      await context.close().catch(() => undefined);
    }
  }
}

/** Starts a recording immediately (after microphone permission) and returns a stop handle. */
export async function startRecording(): Promise<RecorderSession> {
  if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    throw new Error('Microphone is not available in this browser.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Audio recording is not supported in this browser.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, sampleRate: TARGET_SAMPLE_RATE },
  });
  const mimeType = supportedMimeType();
  const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  const chunks: Blob[] = [];

  const stopped = new Promise<Blob>((resolve, reject) => {
    recorder.addEventListener('dataavailable', (event: BlobEvent) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    recorder.addEventListener('error', () => reject(new Error('Recording failed.')));
    recorder.addEventListener('stop', () => {
      resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'audio/webm' }));
    });
  });

  recorder.start();

  return {
    stop: async () => {
      if (recorder.state !== 'inactive') recorder.stop();
      const blob = await stopped;
      stream.getTracks().forEach((track) => track.stop());
      const wav = await toWavBlob(blob);
      return {
        blob: wav,
        filename: wav.type.includes('wav') ? 'voice.wav' : 'voice.webm',
      };
    },
  };
}
