import { StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useDerivedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { centsToX, type TraceGeometry } from '../trace.ts';
import type { Direction } from '../tuning.ts';

const CIRCLE = 56;
const SIGN = 24;
const POINT = 12;
const WIDTH = CIRCLE + 2 * SIGN;
export const MARKER_HEIGHT = CIRCLE + POINT;
/** Room the scale needs at each end so the circle and its sign stay on screen. */
export const MARKER_INSET = WIDTH / 2;

type Props = {
  /** Smoothed cents off the note, driven from the audio callback. */
  cents: SharedValue<number>;
  /** The number written in the circle, or null when nothing is heard. */
  value: number | null;
  color: string;
  direction: Direction | null;
  geometry: TraceGeometry;
};

/** The circle with a point that draws the trace. */
export function Marker({ cents, value, color, direction, geometry }: Props) {
  const active = value !== null;
  // With no note it fades where it is, so a short gap does not make it jump.
  const x = useDerivedValue(() =>
    withTiming(centsToX(cents.get(), geometry) - WIDTH / 2, { duration: 150, easing: Easing.linear }),
  );
  const style = useAnimatedStyle(() => ({
    transform: [{ translateX: x.get() }],
    opacity: withTiming(active ? 1 : 0.35, { duration: 200 }),
  }));

  return (
    <Animated.View style={[styles.marker, style]}>
      <Text style={[styles.sign, { color }]}>{direction === 'flat' ? '♭' : ''}</Text>
      <View style={styles.pin}>
        <View style={[styles.circle, { backgroundColor: color }]}>
          <Text style={styles.value}>{value === null ? '–' : `${value > 0 ? '+' : ''}${value}`}</Text>
        </View>
        <View style={[styles.point, { borderTopColor: color }]} />
      </View>
      <Text style={[styles.sign, { color }]}>{direction === 'sharp' ? '♯' : ''}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  marker: { width: WIDTH, height: MARKER_HEIGHT, flexDirection: 'row' },
  sign: { width: SIGN, height: CIRCLE, lineHeight: CIRCLE, fontSize: 30, fontWeight: '700', textAlign: 'center' },
  pin: { width: CIRCLE, alignItems: 'center' },
  circle: { width: CIRCLE, height: CIRCLE, borderRadius: CIRCLE / 2, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
  value: { color: '#fff', fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
  point: {
    marginTop: -5,
    borderLeftWidth: 12,
    borderRightWidth: 12,
    borderTopWidth: POINT + 5,
    borderLeftColor: 'transparent',
    borderRightColor: 'transparent',
  },
});
