import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Marker, MARKER_HEIGHT, MARKER_INSET } from './src/components/Marker';
import { NoteStrip } from './src/components/NoteStrip';
import { Trace } from './src/components/Trace';
import { REFERENCE_HZ } from './src/pitch';
import { STATUS_COLORS } from './src/theme';
import type { TraceGeometry } from './src/trace';
import { useTuner } from './src/useTuner';

/** How fast the trace scrolls down. */
const PIXELS_PER_SECOND = 20;

export default function App() {
  useKeepAwake();
  const { tuner, trace, now, pitch, cents, message } = useTuner();
  const width = useWindowDimensions().width - 24;
  const [traceHeight, setTraceHeight] = useState(0);

  const color = STATUS_COLORS[tuner.status];
  const heard = tuner.note !== null && tuner.cents !== null && tuner.targetHz !== null;
  const hz = heard ? tuner.targetHz! * Math.pow(2, tuner.cents! / 1200) : null;
  const geometry: TraceGeometry = {
    width,
    height: traceHeight,
    maxCents: 50,
    inset: MARKER_INSET,
    pixelsPerSecond: PIXELS_PER_SECOND,
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Text style={[styles.note, { color }]}>{tuner.note ?? '–'}</Text>
      <NoteStrip pitch={pitch} color={color} width={width} />

      <View style={[styles.scroll, { width }]}>
        <Marker cents={cents} value={heard ? Math.round(tuner.cents!) : null} color={color} direction={tuner.direction} geometry={geometry} />
        <View style={styles.trace} onLayout={(event) => setTraceHeight(event.nativeEvent.layout.height)}>
          {traceHeight > 0 && <Trace history={trace} now={now} geometry={geometry} />}
        </View>
      </View>

      <Text style={styles.hz}>{hz === null ? '–' : `${hz.toFixed(1)} Hz`}</Text>
      <Text style={styles.reference}>
        A4 = {REFERENCE_HZ} Hz · {message}
      </Text>
      <StatusBar style="dark" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', alignItems: 'center', gap: 8, paddingVertical: 8 },
  note: { fontSize: 56, fontWeight: '700' },
  scroll: { flex: 1 },
  trace: { flex: 1, overflow: 'hidden' },
  hz: { fontSize: 28, color: '#333', fontVariant: ['tabular-nums'] },
  reference: { fontSize: 13, color: '#777' },
});
