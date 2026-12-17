import { useKeepAwake } from 'expo-keep-awake';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Needle, NEEDLE_WIDTH } from './src/components/Needle';
import { Trace } from './src/components/Trace';
import { REFERENCE_HZ } from './src/pitch';
import { STATUS_COLORS } from './src/theme';
import { TRACE_POINTS, useTuner } from './src/useTuner';

export default function App() {
  useKeepAwake();
  const { tuner, trace, cents, message } = useTuner();

  const color = STATUS_COLORS[tuner.status];
  const heard = tuner.note !== null && tuner.cents !== null && tuner.targetHz !== null;
  const hz = heard ? tuner.targetHz! * Math.pow(2, tuner.cents! / 1200) : null;
  const rounded = heard ? Math.round(tuner.cents!) : null;
  const direction = tuner.direction === 'flat' ? '♭' : tuner.direction === 'sharp' ? '♯' : '';

  return (
    <SafeAreaView style={styles.screen}>
      <Text style={[styles.note, { color }]}>{tuner.note ?? '–'}</Text>
      <Text style={styles.hz}>{hz === null ? '–' : `${hz.toFixed(1)} Hz`}</Text>
      <Text style={styles.reference}>A4 = {REFERENCE_HZ} Hz</Text>

      <Needle cents={cents} color={color} active={tuner.note !== null} />
      <View style={styles.centsRow}>
        <Text style={[styles.direction, { color }]}>{direction}</Text>
        <Text style={[styles.cents, { color }]}>
          {rounded === null ? '–' : `${rounded > 0 ? '+' : ''}${rounded} cents`}
        </Text>
      </View>

      <Trace history={trace} width={NEEDLE_WIDTH} height={180} maxPoints={TRACE_POINTS} />
      <Text style={styles.message}>{message}</Text>
      <StatusBar style="dark" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'space-evenly' },
  note: { fontSize: 88, fontWeight: '700' },
  hz: { fontSize: 24, color: '#333', fontVariant: ['tabular-nums'] },
  reference: { fontSize: 14, color: '#777' },
  centsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  direction: { fontSize: 32, fontWeight: '700' },
  cents: { fontSize: 24, fontWeight: '600', fontVariant: ['tabular-nums'] },
  message: { fontSize: 13, color: '#999' },
});
