import { useMemo } from 'react';
import { MathUtils, Shape } from 'three';

/** Local wrist XYZ angles in radians, relative to the calibrated neutral pose.
 * Finger flexion is optional: a wrist IMU alone cannot measure finger joints.
 * Order: thumb, index, middle, ring, little. No command thresholds are assumed.
 */
export interface GlovePose {
  readonly wrist: readonly [number, number, number];
  readonly flexionDeg?: readonly [number, number, number, number, number];
}
function Segment({ length, radius }: { length: number; radius: number }) {
  const outline = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(-radius * 0.78, 0.04);
    shape.lineTo(radius * 0.78, 0.04);
    shape.lineTo(radius * 0.66, length - 0.04);
    shape.lineTo(-radius * 0.66, length - 0.04);
    shape.closePath();
    return shape;
  }, [length, radius]);
  return (
    <mesh position={[0, 0, -radius * 0.6]}>
      <extrudeGeometry
        args={[
          outline,
          {
            depth: radius * 1.2,
            bevelEnabled: true,
            bevelSize: 0.014,
            bevelThickness: 0.014,
            bevelSegments: 2,
            steps: 1,
          },
        ]}
      />
      <meshStandardMaterial color="#b6c6cf" metalness={0.25} roughness={0.48} />
    </mesh>
  );
}

/** Visible transverse hinge at each knuckle, joining the separated shells. */
function Joint({ radius }: { radius: number }) {
  return (
    <group rotation={[0, 0, Math.PI / 2]}>
      <mesh>
        <cylinderGeometry
          args={[radius * 0.61, radius * 0.61, radius * 1.65, 20]}
        />
        <meshStandardMaterial
          color="#263b4a"
          metalness={0.45}
          roughness={0.5}
        />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh key={side} position={[0, side * radius * 0.85, 0]}>
          <cylinderGeometry args={[radius * 0.36, radius * 0.36, 0.012, 16]} />
          <meshStandardMaterial
            color="#819ca9"
            metalness={0.65}
            roughness={0.35}
          />
        </mesh>
      ))}
    </group>
  );
}

// Visual resting pose only; measured finger angles, when supplied, override it.
const REST_FLEXION_DEG = [8, 9, 11, 14, 17] as const;

function Finger({
  length,
  bend,
  radius = 0.105,
  thumb = false,
}: {
  length: number;
  bend: number;
  radius?: number;
  thumb?: boolean;
}) {
  const angle = MathUtils.degToRad(bend);
  return (
    <group rotation={[-angle, 0, 0]}>
      <Joint radius={radius} />
      <Segment length={length} radius={radius} />
      <group position={[0, length, 0]} rotation={[-angle * 0.7, 0, 0]}>
        <Joint radius={radius * 0.88} />
        <Segment length={length * 0.72} radius={radius * 0.88} />
        {!thumb && (
          <group
            position={[0, length * 0.72, 0]}
            rotation={[-angle * 0.4, 0, 0]}
          >
            <Joint radius={radius * 0.76} />
            <Segment length={length * 0.55} radius={radius * 0.76} />
          </group>
        )}
      </group>
    </group>
  );
}
export function GloveModel({ pose }: { pose?: GlovePose | undefined }) {
  const palm = useMemo(() => {
    const shape = new Shape();
    shape.moveTo(-0.25, -0.18);
    shape.bezierCurveTo(-0.32, 0.1, -0.49, 0.28, -0.48, 0.63);
    shape.bezierCurveTo(-0.47, 0.89, -0.37, 0.99, -0.17, 1.0);
    shape.bezierCurveTo(0.1, 1.05, 0.42, 0.96, 0.46, 0.78);
    shape.bezierCurveTo(0.5, 0.5, 0.3, 0.1, 0.25, -0.18);
    shape.closePath();
    return shape;
  }, []);
  return (
    <group
      position={[-0.65, 0.55, 0]}
      rotation={pose ? [...pose.wrist] : [0, 0, 0]}
    >
      {/* Neutral palm lies parallel to the ground; wrist is the motion pivot. */}
      <group rotation={[-Math.PI / 2, 0, -Math.PI / 2]}>
        <mesh position={[0, 0, -0.1]}>
          <extrudeGeometry
            args={[
              palm,
              {
                depth: 0.2,
                bevelEnabled: true,
                bevelThickness: 0.07,
                bevelSize: 0.07,
                bevelSegments: 4,
                steps: 1,
                curveSegments: 20,
              },
            ]}
          />
          <meshStandardMaterial
            color="#aebfc9"
            metalness={0.25}
            roughness={0.5}
          />
        </mesh>
        <mesh position={[0, -0.22, 0]} scale={[0.3, 0.33, 0.18]}>
          <sphereGeometry args={[1, 24, 20]} />
          <meshStandardMaterial color="#344f60" roughness={0.8} />
        </mesh>
        {([-0.32, -0.09, 0.15, 0.35] as const).map((x, i) => (
          <group
            key={x}
            position={[x, [0.87, 0.97, 0.93, 0.78][i] ?? 0.9, 0]}
            rotation={[0, 0, -x * 0.32]}
          >
            <Finger
              length={[0.49, 0.55, 0.5, 0.39][i] ?? 0.49}
              radius={i === 3 ? 0.085 : 0.105}
              bend={pose?.flexionDeg?.[i + 1] ?? REST_FLEXION_DEG[i + 1] ?? 11}
            />
          </group>
        ))}
        <mesh position={[-0.36, 0.25, 0]} scale={[0.2, 0.3, 0.16]}>
          <sphereGeometry args={[1, 20, 16]} />
          <meshStandardMaterial
            color="#aebfc9"
            metalness={0.25}
            roughness={0.5}
          />
        </mesh>
        <group position={[-0.42, 0.3, 0]} rotation={[0, 0.15, 0.8]}>
          <Finger
            length={0.42}
            radius={0.12}
            bend={pose?.flexionDeg?.[0] ?? REST_FLEXION_DEG[0]}
            thumb
          />
        </group>
        {/* Compact dorsal sensor housing, with no fabricated status light. */}
        <mesh position={[0, 0.42, 0.17]} scale={[0.24, 0.27, 0.055]}>
          <sphereGeometry args={[1, 24, 16]} />
          <meshStandardMaterial
            color="#294652"
            metalness={0.4}
            roughness={0.4}
          />
        </mesh>
        <mesh position={[0, 0.42, 0.22]}>
          <boxGeometry args={[0.12, 0.15, 0.012]} />
          <meshStandardMaterial color="#6bb6b0" roughness={0.5} />
        </mesh>
      </group>
    </group>
  );
}
