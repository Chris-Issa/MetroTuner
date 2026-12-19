import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { stripMarks } from '../strip.ts';

const HEIGHT = 96;
const SPACING = 110; // distance between two notes

type Props = {
  /** MIDI note number with a fraction: what is under the middle line. */
  pitch: number;
  color: string;
  width: number;
};

/** A ruler of notes that slides under a fixed middle line. */
export function NoteStrip({ pitch, color, width }: Props) {
  return (
    <Svg width={width} height={HEIGHT}>
      <Rect x={1} y={1} width={width - 2} height={HEIGHT - 2} rx={12} fill="#f4f4f5" stroke="#d4d4d8" />
      {stripMarks(pitch, width, SPACING).map((mark) => {
        const length = mark.name ? 16 : 9;
        return [
          <Line key={`t${mark.x}`} x1={mark.x} y1={1} x2={mark.x} y2={1 + length} stroke="#71717a" />,
          <Line key={`b${mark.x}`} x1={mark.x} y1={HEIGHT - 1} x2={mark.x} y2={HEIGHT - 1 - length} stroke="#71717a" />,
          mark.name && (
            <SvgText key={`n${mark.x}`} x={mark.x} y={HEIGHT / 2 + 13} fontSize={38} fontWeight="700" fill="#27272a" textAnchor="middle">
              {mark.name}
            </SvgText>
          ),
        ];
      })}
      <Line x1={width / 2} y1={0} x2={width / 2} y2={HEIGHT} stroke={color} strokeWidth={4} />
    </Svg>
  );
}
