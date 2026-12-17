import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AudioManager, AudioRecorder } from 'react-native-audio-api';
import { analyze, noteName, type Analysis } from './src/pitch';

const SAMPLE_RATE = 48000;
const WINDOW = 4096; // long enough to hear low strings
const CHUNK = WINDOW / 2;
const HISTORY = 24;

// Temporary readout of what the microphone delivers and why a note is or is not shown.
type Readout = {
  analysis: Analysis;
  frames: number;
  sampleRate: number;
  callbacksPerSecond: number;
  history: string;
};

export default function App() {
  const [readout, setReadout] = useState<Readout | null>(null);
  const [status, setStatus] = useState('Starting…');

  useEffect(() => {
    let cancelled = false;
    let recorder: AudioRecorder | null = null;
    const samples = new Float32Array(WINDOW);
    const intervals: number[] = [];
    let lastCallback = 0;
    let history: string[] = [];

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
          const now = Date.now();
          if (lastCallback) intervals.push(now - lastCallback);
          if (intervals.length > 20) intervals.shift();
          lastCallback = now;
          const average = intervals.reduce((a, b) => a + b, 0) / Math.max(intervals.length, 1);

          // Slide the newest audio into the end of the window.
          const chunk = buffer.getChannelData(0).subarray(-WINDOW);
          samples.copyWithin(0, chunk.length);
          samples.set(chunk, WINDOW - chunk.length);
          const analysis = analyze(samples, buffer.sampleRate);

          const mark =
            analysis.hz !== null ? noteName(analysis.hz) : analysis.reason === 'quiet' ? 'q' : 'u';
          history = [...history, mark].slice(-HISTORY);
          setReadout({
            analysis,
            frames: buffer.length,
            sampleRate: buffer.sampleRate,
            callbacksPerSecond: average > 0 ? 1000 / average : 0,
            history: history.join(' '),
          });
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

  const analysis = readout?.analysis;
  const note = analysis?.hz != null ? noteName(analysis.hz) : null;
  const levelDb = analysis && analysis.level > 0 ? 20 * Math.log10(analysis.level) : -Infinity;

  return (
    <View style={styles.screen}>
      <Text style={styles.note}>{note ?? '–'}</Text>
      <Text style={styles.status}>{status}</Text>
      {readout && analysis && (
        <View style={styles.readout}>
          <Text style={styles.line}>frequency  {analysis.hz !== null ? `${analysis.hz.toFixed(1)} Hz` : '–'}</Text>
          <Text style={styles.line}>level      {Number.isFinite(levelDb) ? `${levelDb.toFixed(1)} dB` : '-inf dB'}</Text>
          <Text style={styles.line}>clarity    {(analysis.clarity * 100).toFixed(0)} %</Text>
          <Text style={styles.line}>result     {analysis.reason === 'ok' ? 'note' : analysis.reason === 'quiet' ? 'too quiet' : 'no clear pitch'}</Text>
          <Text style={styles.line}>audio      {readout.frames} frames @ {readout.sampleRate} Hz</Text>
          <Text style={styles.line}>updates    {readout.callbacksPerSecond.toFixed(1)} per second</Text>
          <Text style={styles.line}>last {HISTORY}   q = quiet, u = unclear</Text>
          <Text style={styles.line}>{readout.history}</Text>
        </View>
      )}
      <StatusBar style="dark" />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', gap: 12 },
  note: { fontSize: 120, fontWeight: '700', color: '#111' },
  status: { fontSize: 16, color: '#777' },
  readout: { alignSelf: 'stretch', marginHorizontal: 20, padding: 12, borderRadius: 8, backgroundColor: '#f2f2f2' },
  line: { fontFamily: 'Menlo', fontSize: 13, color: '#222' },
});
