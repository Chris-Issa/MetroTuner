import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AudioManager, AudioRecorder } from 'react-native-audio-api';
import { detectPitch, noteName, REFERENCE_HZ } from './src/pitch';

const SAMPLE_RATE = 48000;
const WINDOW = 4096; // long enough to hear low strings
const CHUNK = WINDOW / 2;

export default function App() {
  const [hz, setHz] = useState<number | null>(null);
  const [status, setStatus] = useState('Starting…');

  useEffect(() => {
    let cancelled = false;
    let recorder: AudioRecorder | null = null;
    const samples = new Float32Array(WINDOW);

    async function start() {
      const permission = await AudioManager.requestRecordingPermissions();
      if (cancelled) return;
      if (permission !== 'Granted') {
        setStatus('Allow microphone access in Settings');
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
          setHz(detectPitch(samples, buffer.sampleRate));
        },
      );
      if (ready.status === 'error') throw new Error(ready.message);

      const started = await recorder.start();
      if (started.status === 'error') throw new Error(started.message);
      setStatus('Listening');
    }

    start().catch((error: Error) => setStatus(error.message));

    return () => {
      cancelled = true;
      recorder?.clearOnAudioReady();
      recorder?.stop();
    };
  }, []);

  return (
    <View style={styles.screen}>
      <Text style={styles.note}>{hz === null ? '–' : noteName(hz)}</Text>
      <Text style={styles.hz}>{hz === null ? '–' : `${hz.toFixed(1)} Hz`}</Text>
      <Text style={styles.reference}>A4 = {REFERENCE_HZ} Hz</Text>
      <Text style={styles.status}>{status}</Text>
      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 8 },
  note: { fontSize: 120, fontWeight: '700', color: '#111' },
  hz: { fontSize: 28, color: '#333', fontVariant: ['tabular-nums'] },
  reference: { fontSize: 16, color: '#777' },
  status: { fontSize: 14, color: '#999', marginTop: 16 },
});
