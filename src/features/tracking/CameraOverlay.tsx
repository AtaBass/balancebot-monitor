import { StyleSheet, View } from 'react-native';
import Svg, { Rect, Circle, Line, Polyline, Text } from 'react-native-svg';
import type { Point, Pose } from './motion';
import { theme } from '../../theme/tokens';

import type { Course } from '../evaluation/course';
import { strings as t } from '../../i18n';
const yellow = '#FFCD40';
const points = (path: Point[]) => path.map((p) => p.x + ',' + p.y).join(' ');
function RobotBox({ pose }: { pose: Pose }) {
  const xs = pose.points.map((p) => p.x),
    ys = pose.points.map((p) => p.y);
  for (const w of pose.wheels ?? []) {
    xs.push(w.left ?? w.x, w.right ?? w.x);
    ys.push(w.top ?? w.y, w.bottom ?? w.y);
  }
  const x = Math.min(...xs) - 2,
    y = Math.min(...ys) - 2;
  const angle = pose.angle + (pose.headingOffset ?? 0);
  return (
    <>
      <Rect
        x={x}
        y={y}
        width={Math.max(...xs) - x + 2}
        height={Math.max(...ys) - y + 2}
        stroke={yellow}
        strokeWidth={1.7}
        fill="none"
      />
      {pose.headingOffset != null && (
        <Line
          x1={pose.x}
          y1={pose.y}
          x2={pose.x + Math.sin(angle) * pose.size * 0.65}
          y2={pose.y - Math.cos(angle) * pose.size * 0.65}
          stroke={yellow}
          strokeWidth={1.4}
        />
      )}
    </>
  );
}
export function CameraOverlay({
  course,
  first,
  size,
  pose,
  route,
  corners,
}: {
  course: Course;
  first: Point | null;
  size: { width: number; height: number };
  pose: Pose | null;
  route: Point[];
  corners: Point[];
}) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg
        width="100%"
        height="100%"
        viewBox={`0 0 ${size.width} ${size.height}`}
        preserveAspectRatio="none"
      >
        {first && <Circle cx={first.x} cy={first.y} r={3} fill="white" />}
        {(['dock', 'target'] as const).map((k) => {
          const r = course[k];
          if (!r) return null;
          const x = Math.min(r.a.x, r.b.x),
            y = Math.min(r.a.y, r.b.y),
            color = k === 'dock' ? '#62ffca' : '#ff95da';
          return [
            <Rect
              key={k}
              x={x}
              y={y}
              width={Math.abs(r.a.x - r.b.x)}
              height={Math.abs(r.a.y - r.b.y)}
              fill="none"
              stroke={color}
              strokeDasharray="4 2"
            />,
            <Text
              key={k + 'label'}
              x={x}
              y={Math.max(10, y - 2)}
              fill={color}
              fontSize={10}
            >
              {t.tests.mark[k]}
            </Text>,
          ];
        })}
        {route.length > 1 && (
          <Polyline
            points={points(route)}
            stroke={theme.colors.tracking}
            strokeWidth={1.4}
            fill="none"
          />
        )}
        {pose && <RobotBox pose={pose} />}
        {corners.length > 1 && (
          <Polyline
            points={points(
              corners.length === 4 ? [...corners, corners[0]!] : corners,
            )}
            stroke={yellow}
            strokeWidth={1.2}
            fill={corners.length === 4 ? 'rgba(255,205,64,0.12)' : 'none'}
          />
        )}
        {corners.map((p, i) => {
          const x = Math.min(size.width - 7, Math.max(7, p.x)),
            y = p.y < 19 ? p.y + 12 : p.y - 12;
          return (
            <ViewMarker
              key={i}
              point={p}
              x={x}
              y={y}
              label={'ABCD'.charAt(i)}
            />
          );
        })}
      </Svg>
    </View>
  );
}
function ViewMarker({
  point,
  x,
  y,
  label,
}: {
  point: Point;
  x: number;
  y: number;
  label: string;
}) {
  return (
    <>
      <Circle
        cx={point.x}
        cy={point.y}
        r={2.8}
        fill={yellow}
        stroke="#171717"
        strokeWidth={0.8}
      />
      <Circle cx={x} cy={y} r={6} fill={yellow} />
      <Text
        x={x}
        y={y + 2.6}
        fontSize={8}
        fontWeight="bold"
        textAnchor="middle"
        fill="#171717"
      >
        {label}
      </Text>
    </>
  );
}
