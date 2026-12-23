import type { Point, Pose } from './motion';

export interface Frame {
  width: number;
  height: number;
  pixels: ArrayLike<number>;
  yellow?: Uint8Array;
  rgb?: Uint32Array;
  jpeg?: string;
}
export interface PreviewProps {
  width: number;
  height: number;
  enabled: boolean;
  recording?: boolean;
  onFrame: (frame: Frame) => void;
  onError: () => void;
  onUnavailable: () => void;
}

export function frameSize(width: number, height: number) {
  const k = 256 / Math.max(width, height, 1);
  return {
    width: Math.max(1, Math.round(width * k)),
    height: Math.max(1, Math.round(height * k)),
  };
}

// Native sends one 0xRRGGBB integer per pixel. Canvas provides RGBA bytes.
export function rgbFrame(
  width: number,
  height: number,
  data: ArrayLike<number>,
  rgba = false,
): Frame {
  const rgb = new Uint32Array(width * height);
  const pixels = new Uint8Array(width * height),
    yellow = new Uint8Array(pixels.length);
  if (data.length !== pixels.length * (rgba ? 4 : 1))
    throw new Error('Invalid frame size');
  for (let i = 0; i < pixels.length; i++) {
    const c = data[i]!;
    const r = rgba ? data[4 * i]! : c >> 16,
      g = rgba ? data[4 * i + 1]! : (c >> 8) & 255,
      b = rgba ? data[4 * i + 2]! : c & 255;
    rgb[i] = (r << 16) | (g << 8) | b;
    pixels[i] = (r + 2 * g + b) >> 2;
    if (
      r > 85 &&
      g > 65 &&
      g > r * 0.58 &&
      g < r * 1.22 &&
      Math.min(r, g) - b > Math.max(30, r * 0.24)
    )
      yellow[i] = 1;
  }
  return { width, height, pixels, yellow, rgb };
}

type Blob = Point & {
  area: number;
  span: number;
  bottom: number;
  left: number;
  right: number;
  top: number;
};
type Body = Pose & {
  area: number;
  aspect: number;
  fill: number;
  tapped: boolean;
};

// Extract connected components once, keeping dark silhouettes and yellow patches separate.
function components(
  { width: w, height: h, pixels, yellow }: Frame,
  target: Point | null,
) {
  const bodies: Body[] = [],
    wheels: Blob[] = [];
  let sum = 0;
  for (let i = 0; i < pixels.length; i++) sum += pixels[i]!;
  const threshold = Math.min(135, (sum / pixels.length) * 0.68);
  const mask = new Uint8Array(w * h),
    queue = new Int32Array(w * h);
  for (let i = 0; i < mask.length; i++)
    mask[i] = yellow?.[i] ? 2 : pixels[i]! < threshold ? 1 : 0;
  for (let start = 0; start < mask.length; start++) {
    const kind = mask[start];
    if (!kind) continue;
    let n = 0,
      sx = 0,
      sy = 0,
      xx = 0,
      yy = 0,
      xy = 0,
      edge = false,
      tapped = false;
    let xmin = w,
      xmax = 0,
      ymin = h,
      ymax = 0;
    function add(i: number) {
      if (mask[i] === kind) {
        queue[n++] = i;
        mask[i] = 0;
      }
    }
    add(start);
    for (let k = 0; k < n; k++) {
      const i = queue[k]!,
        x = i % w,
        y = Math.floor(i / w);
      sx += x;
      sy += y;
      xx += x * x;
      yy += y * y;
      xy += x * y;
      xmin = Math.min(xmin, x);
      xmax = Math.max(xmax, x);
      ymin = Math.min(ymin, y);
      ymax = Math.max(ymax, y);
      if (target && Math.abs(x - target.x) <= 2 && Math.abs(y - target.y) <= 2)
        tapped = true;
      if (!x || !y || x === w - 1 || y === h - 1) edge = true;
      if (x) add(i - 1);
      if (x < w - 1) add(i + 1);
      if (y) add(i - w);
      if (y < h - 1) add(i + w);
    }
    if (edge || n < 6) continue;
    const x = sx / n,
      y = sy / n;
    if (kind === 2) {
      const width = xmax - xmin + 1,
        height = ymax - ymin + 1;
      if (
        n >= width * height * 0.38 &&
        Math.max(width, height) <= 6 * Math.min(width, height)
      )
        wheels.push({
          x,
          y,
          bottom: ymax,
          left: xmin,
          right: xmax,
          top: ymin,
          area: n,
          span: Math.max(width, height),
        });
      continue;
    }
    if (n < 100 || n > w * h * 0.65) continue;
    const a = xx / n - x * x,
      b = yy / n - y * y,
      c = xy / n - x * y;
    const angle = Math.atan2(2 * c, a - b) / 2;
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (let k = 0; k < n; k++) {
      const i = queue[k]!,
        dx = (i % w) - x,
        dy = Math.floor(i / w) - y;
      const u = cos * dx + sin * dy,
        v = -sin * dx + cos * dy;
      left = Math.min(left, u);
      right = Math.max(right, u);
      top = Math.min(top, v);
      bottom = Math.max(bottom, v);
    }
    const size = right - left + 1,
      depth = bottom - top + 1,
      fill = n / (size * depth);
    if (size < 16 || depth < 7 || size / depth > 5 || fill < 0.32) continue;
    const corner = (u: number, v: number) => ({
      x: x + u * cos - v * sin,
      y: y + u * sin + v * cos,
    });
    bodies.push({
      x,
      y,
      angle,
      size,
      points: [
        corner(left, top),
        corner(right, top),
        corner(right, bottom),
        corner(left, bottom),
      ],
      area: n,
      aspect: size / depth,
      fill,
      tapped,
    });
  }
  return { bodies, wheels };
}

function wheelEvidence(body: Body, wheels: Blob[]) {
  const near = wheels
    .filter((w) => {
      const d = Math.hypot(w.x - body.x, w.y - body.y) / body.size;
      return (
        d >= 0.19 &&
        d < 1.04 &&
        w.span <= 0.75 * body.size &&
        w.area >= body.area * 0.008 &&
        w.area < body.area * 0.46
      );
    })
    .sort((a, b) => b.area - a.area)
    .slice(0, 8);
  for (const [i, a] of near.entries()) {
    for (const b of near.slice(i + 1)) {
      const distance = Math.hypot(a.x - b.x, a.y - b.y) / body.size;
      if (distance > 0.25 && distance < 1.5 && b.area > a.area * 0.22)
        return [a, b];
    }
  }
  return near.slice(0, 1);
}

// A silhouette or wheel axis has no intrinsic front. Only propagate a confirmed heading.
export function locate(
  frame: Frame,
  target: Point | null,
  previous: Pose | null,
): Pose | null {
  if (
    frame.width * frame.height !== frame.pixels.length ||
    frame.width < 16 ||
    frame.height < 16
  )
    return null;
  const { bodies, wheels } = components(frame, target);
  let best: Pose | null = null,
    score = -Infinity,
    second = -Infinity;
  for (const body of bodies) {
    if (target && !previous && !body.tapped) continue;
    const { x, y, size, points } = body;
    const dist = previous
      ? Math.hypot(x - previous.x, y - previous.y) / previous.size
      : 0;
    if (previous && (dist > 0.85 || Math.abs(size / previous.size - 1) > 0.4))
      continue;
    const visible = wheelEvidence(body, wheels);
    if (
      !visible.length &&
      (body.aspect < 1.15 || body.fill < 0.5) &&
      !(previous && dist < 0.3)
    )
      continue;
    if (!previous && !target && !visible.length) continue;
    const pair = visible.length === 2;
    const raw = pair
      ? Math.atan2(visible[1]!.y - visible[0]!.y, visible[1]!.x - visible[0]!.x)
      : body.angle;
    const ref = previous?.angle ?? 0;
    const axis = raw + Math.round((ref - raw) / Math.PI) * Math.PI;
    const reliable = pair || body.aspect >= 1.15;
    const sameAxis = previous && (previous.wheels?.length === 2) === pair;
    const continuous =
      !previous || (sameAxis && Math.abs(axis - ref) < Math.PI / 3);
    const angle = reliable ? axis : ref;
    const rank = previous
      ? -dist - Math.abs(size / previous.size - 1) * 0.6 + visible.length * 0.09
      : visible.length + body.fill * 0.25;
    if (rank <= score) {
      second = Math.max(second, rank);
      continue;
    }
    second = score;
    score = rank;
    best = {
      x,
      y,
      size,
      points,
      angle,
      wheels: visible,
      axisReliable: reliable,
      headingOffset: previous
        ? continuous && reliable
          ? previous.headingOffset
          : null
        : target && !frame.yellow && Math.abs(axis) < Math.PI / 3
          ? 0
          : null,
    };
  }
  return !previous && !target && score - second < 0.12 ? null : best;
}
