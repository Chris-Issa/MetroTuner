import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useDerivedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Line, Path, Text as SvgText } from 'react-native-svg';
import { DEFAULT_OPTIONS } from '../tuning.ts';
import { STATUS_COLORS } from '../theme.ts';

export const NEEDLE_WIDTH = 320;
const HEIGHT = 190;
const CENTER_X = NEEDLE_WIDTH / 2;
const CENTER_Y = 170;
const RADIUS = 150;
const MAX_CENTS = 50; // the dial runs from -50 to +50 cents
const ANGLE_MAX = 60; // degrees from straight up at ±50 cents

const at = (cents: number, radius: number) => {
  const angle = ((cents / MAX_CENTS) * ANGLE_MAX * Math.PI) / 180;
  return { x: CENTER_X + radius * Math.sin(angle), y: CENTER_Y - radius * Math.cos(angle) };
};
const arc = (from: number, to: number, radius: number) => {
  const a = at(from, radius);
  const b = at(to, radius);
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} A ${radius} ${radius} 0 0 1 ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
};

const { tolerance, yellowLimit } = DEFAULT_OPTIONS;
const ZONES = [
  { from: -MAX_CENTS, to: -yellowLimit, color: STATUS_COLORS.red },
  { from: -yellowLimit, to: -tolerance, color: STATUS_COLORS.yellow },
  { from: -tolerance, to: tolerance, color: STATUS_COLORS.green },
  { from: tolerance, to: yellowLimit, color: STATUS_COLORS.yellow },
  { from: yellowLimit, to: MAX_CENTS, color: STATUS_COLORS.red },
];
const TICKS = Array.from({ length: 21 }, (_, i) => -MAX_CENTS + i * 5);

type Props = {
  /** Smoothed cents off the note, driven from the audio callback. */
  cents: SharedValue<number>;
  color: string;
  /** False when nothing is heard: the needle fades out. */
  active: boolean;
};

export function Needle({ cents, color, active }: Props) {
  // Glide between readings: they arrive about 23 times a second, the screen draws 60.
  // With no note it goes back to the middle and fades out.
  const angle = useDerivedValue(() => {
    const clamped = active ? Math.max(-MAX_CENTS, Math.min(MAX_CENTS, cents.get())) : 0;
    return withTiming((clamped / MAX_CENTS) * ANGLE_MAX, { duration: 90 });
  });
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${angle.get()}deg` }],
    opacity: withTiming(active ? 1 : 0.2, { duration: 200 }),
  }));

  return (
    <View style={styles.dial}>
      <Svg width={NEEDLE_WIDTH} height={HEIGHT}>
        {ZONES.map((zone) => (
          <Path key={`${zone.from}`} d={arc(zone.from, zone.to, RADIUS)} stroke={zone.color} strokeWidth={10} strokeOpacity={0.4} fill="none" />
        ))}
        {TICKS.map((tick) => {
          const major = tick % 10 === 0;
          const a = at(tick, RADIUS - 10);
          const b = at(tick, RADIUS - (tick === 0 ? 26 : major ? 20 : 15));
          return <Line key={tick} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#555" strokeWidth={tick === 0 ? 2.5 : 1.5} />;
        })}
        <SvgText x={at(-MAX_CENTS, RADIUS - 34).x} y={at(-MAX_CENTS, RADIUS - 34).y + 6} fontSize={22} fill="#555" textAnchor="middle">♭</SvgText>
        <SvgText x={at(MAX_CENTS, RADIUS - 34).x} y={at(MAX_CENTS, RADIUS - 34).y + 6} fontSize={22} fill="#555" textAnchor="middle">♯</SvgText>
        <Circle cx={CENTER_X} cy={CENTER_Y} r={9} fill="#333" />
      </Svg>
      <Animated.View style={[styles.needle, { backgroundColor: color }, style]} />
    </View>
  );
}

const NEEDLE_LENGTH = RADIUS - 18;
const styles = StyleSheet.create({
  dial: { width: NEEDLE_WIDTH, height: HEIGHT },
  needle: {
    position: 'absolute',
    left: CENTER_X - 2.5,
    top: CENTER_Y - NEEDLE_LENGTH,
    width: 5,
    height: NEEDLE_LENGTH,
    borderRadius: 3,
    transformOrigin: '50% 100%',
  },
});
