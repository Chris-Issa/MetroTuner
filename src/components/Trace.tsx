import Svg, { Line, Path, Rect } from 'react-native-svg';
import { STATUS_COLORS } from '../theme.ts';
import { centsToX, gridLines, traceSegments, type TraceGeometry, type TracePoint } from '../trace.ts';
import { DEFAULT_OPTIONS } from '../tuning.ts';

type Props = {
  history: TracePoint[];
  /** Time of the newest reading; it sets how far everything has scrolled. */
  now: number;
  geometry: TraceGeometry;
};

const CENT_LINES = [-50, -40, -30, -20, -10, 10, 20, 30, 40, 50];

export function Trace({ history, now, geometry }: Props) {
  const { width, height } = geometry;
  const tolerance = DEFAULT_OPTIONS.tolerance;
  const middle = width / 2;

  return (
    <Svg width={width} height={height}>
      <Rect
        x={centsToX(-tolerance, geometry)}
        y={0}
        width={centsToX(tolerance, geometry) - centsToX(-tolerance, geometry)}
        height={height}
        fill={STATUS_COLORS.green}
        fillOpacity={0.15}
      />
      {CENT_LINES.map((cents) => (
        <Line key={cents} x1={centsToX(cents, geometry)} y1={0} x2={centsToX(cents, geometry)} y2={height} stroke="#ececef" />
      ))}
      {gridLines(now, geometry).map((y, i) => (
        <Line key={i} x1={0} y1={y} x2={width} y2={y} stroke="#d4d4d8" />
      ))}
      <Line x1={middle} y1={0} x2={middle} y2={height} stroke="#a1a1aa" />
      {traceSegments(history, now, geometry).map((segment, i) => (
        <Path key={i} d={segment.d} stroke={STATUS_COLORS[segment.status]} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      ))}
    </Svg>
  );
}
