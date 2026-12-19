import { useEffect, useRef, useState } from 'react';
import { useSharedValue } from 'react-native-reanimated';
import { AudioManager, AudioRecorder } from 'react-native-audio-api';
import { analyze } from './pitch.ts';
import { pushReading, type TracePoint } from './trace.ts';
import { DEFAULT_OPTIONS, INITIAL_STATE, nextState, type TunerState } from './tuning.ts';

const SAMPLE_RATE = 48000;
const WINDOW = 4096; // long enough to hear low strings
const CHUNK = WINDOW / 2;
/** The screen is redrawn at most this often. The audio arrives about 23 times a second. */
const RENDER_INTERVAL_MS = 1000 / 30;
/** Readings are kept this long; more than the trace can show. */
const KEEP_MS = 30000;

type View = {
  tuner: TunerState;
  trace: TracePoint[];
  /** Time of the newest reading. */
  now: number;
  /** MIDI note number with a fraction of the last note heard (69 = A4). */
  pitch: number;
};

/** Reads the microphone and turns it into the state the tuner screen shows. */
export function useTuner() {
  const [view, setView] = useState<View>({ tuner: INITIAL_STATE, trace: [], now: 0, pitch: 69 });
  const [message, setMessage] = useState('Starting…');
  // The needle reads this directly, so it moves without re-rendering the screen.
  const cents = useSharedValue(0);
  const last = useRef({ tuner: INITIAL_STATE, trace: [] as TracePoint[], pitch: 69, renderedAt: 0 });

  useEffect(() => {
    let cancelled = false;
    let recorder: AudioRecorder | null = null;
    const samples = new Float32Array(WINDOW);

    async function start() {
      const permission = await AudioManager.requestRecordingPermissions();
      if (cancelled) return;
      if (permission !== 'Granted') {
        setMessage('Allow microphone access in Settings');
        return;
      }

      // "measurement" turns off iOS voice processing, which would distort the pitch.
      AudioManager.setSystemOptions({ ios: { category: 'playAndRecord', mode: 'measurement' } });
      await AudioManager.setAudioSessionActivity(true);
      if (cancelled) return;

      recorder = new AudioRecorder();
      const ready = recorder.onAudioReady(
        { sampleRate: SAMPLE_RATE, bufferLength: CHUNK, channelCount: 1 },
        ({ buffer }) => {
          // Slide the newest audio into the end of the window.
          const chunk = buffer.getChannelData(0).subarray(-WINDOW);
          samples.copyWithin(0, chunk.length);
          samples.set(chunk, WINDOW - chunk.length);

          const now = Date.now();
          const state = last.current;
          const { hz, level } = analyze(samples, buffer.sampleRate);
          const tuner = nextState(state.tuner, hz, now, DEFAULT_OPTIONS, level);
          const trace = pushReading(state.trace, { time: now, cents: tuner.note === null ? null : tuner.cents, status: tuner.status }, KEEP_MS);
          const pitch = tuner.midi !== null && tuner.cents !== null ? tuner.midi + tuner.cents / 100 : state.pitch;
          if (tuner.cents !== null) cents.set(tuner.cents);

          const render = now - state.renderedAt >= RENDER_INTERVAL_MS;
          last.current = { tuner, trace, pitch, renderedAt: render ? now : state.renderedAt };
          if (render) setView({ tuner, trace, now, pitch });
        },
      );
      if (ready.status === 'error') throw new Error(ready.message);

      const started = await recorder.start();
      if (started.status === 'error') throw new Error(started.message);
      setMessage('Listening');
    }

    start().catch((error: Error) => setMessage(error.message));

    return () => {
      cancelled = true;
      recorder?.clearOnAudioReady();
      recorder?.stop();
    };
  }, [cents]);

  return { ...view, cents, message };
}
