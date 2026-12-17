import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { STATUS_COLORS } from '../theme.ts';
import { tracePaths, tracePoint, type TraceGeometry, type TracePoint } from '../trace.ts';
import { DEFAULT_OPTIONS } from '../tuning.ts';

type Props = {
  history: TracePoint[];
  width: number;
  height: number;
  maxPoints: number;
};

const MAX_CENTS = 50;

export function Trace({ history, width, height, maxPoints }: Props) {
  const geometry: TraceGeometry = { width, height, maxCents: MAX_CENTS, maxPoints };
  const band = (DEFAULT_OPTIONS.tolerance / MAX_CENTS) * (width / 2);
  const newest = history[history.length - 1];
  const dot = newest && newest.cents !== null ? tracePoint(newest.cents, history.length - 1, history.length, geometry) : null;

  return (
    <Svg width={width} height={height}>
      <Rect x={width / 2 - band} y={0} width={band * 2} height={height} fill={STATUS_COLORS.green} fillOpacity={0.15} />
      <Line x1={width / 2} y1={0} x2={width / 2} y2={height} stroke="#999" strokeWidth={1} strokeDasharray="4 4" />
      {tracePaths(history, geometry).map((d, i) => (
        <Path key={i} d={d} stroke="#444" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      ))}
      {dot && newest && <Circle cx={dot.x} cy={dot.y} r={5} fill={STATUS_COLORS[newest.status]} />}
    </Svg>
  );
}
