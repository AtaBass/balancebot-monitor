import { theme } from '../../theme/tokens';
import { useMemo } from 'react';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { MathUtils } from 'three';
import { GloveModel, type GlovePose } from './GloveModel';
import type { RobotVisualizationState } from './contracts';
export interface SceneProps {
  state: RobotVisualizationState;
  viewRotation: number;
  sceneWidth?: number;
  kind?: 'robot' | 'glove';
  glovePose?: GlovePose;
}
function Box({
  position,
  size,
  color,
  metalness = 0.25,
}: {
  position: [number, number, number];
  size: [number, number, number];
  color: string;
  metalness?: number;
}) {
  return (
    <mesh position={position}>
      <boxGeometry args={size} />
      <meshStandardMaterial
        color={color}
        metalness={metalness}
        roughness={0.35}
      />
    </mesh>
  );
}
export function RobotScene({
  state,
  viewRotation,
  sceneWidth = 350,
  kind = 'robot',
  glovePose,
}: SceneProps) {
  const platform = theme.colors.balance[state.balance ?? 'unknown'];
  const shell = useMemo(
    () => new RoundedBoxGeometry(2.04, 1.61, 0.86, 4, 0.085),
    [],
  );
  if (kind === 'glove')
    return (
      <>
        <ambientLight intensity={1.85} />
        <directionalLight position={[4, 7, 5]} intensity={3.2} />
        <directionalLight
          position={[-4, 2, -3]}
          intensity={3.5}
          color="#b5e8ff"
        />
        <group position={[0, 0.5, 0]} rotation={[0, viewRotation, 0]}>
          <GloveModel
            pose={glovePose}
            scale={0.216 * Math.min(1, sceneWidth / 250)}
          />
        </group>
      </>
    );
  return (
    <>
      <ambientLight intensity={1.4} />
      <directionalLight position={[4, 7, 5]} intensity={3.2} color="#ffffff" />
      <directionalLight
        position={[-4, 3, -3]}
        intensity={2.2}
        color="#f2ede7"
      />

      <>
        <mesh position={[0, -0.57, 0]}>
          <cylinderGeometry args={[1.7, 1.8, 0.12, 64]} />
          <meshStandardMaterial
            color="#aeb4b8"
            emissive={platform}
            emissiveIntensity={state.balance === 'unknown' ? 0 : 0.21}
            metalness={0.6}
            roughness={0.35}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
          <ringGeometry args={[1.51, 1.58, 64]} />
          <meshBasicMaterial color={platform} />
        </mesh>
      </>
      <group
        rotation={[0, (state.yawRad ?? 0) - 0.3 + viewRotation, 0]}
        position={[0, -0.06, 0]}
      >
        {[-1, 1].map((side) => (
          <group
            key={side}
            position={[side * 0.69, 0, 0]}
            rotation={[
              state.wheelAngles?.[side === -1 ? 0 : 1] ?? 0,
              0,
              Math.PI / 2,
            ]}
          >
            <mesh>
              <cylinderGeometry args={[0.44, 0.44, 0.27, 48]} />
              <meshStandardMaterial color="#12151b" roughness={0.65} />
            </mesh>
            {[-1, 1].map((face) => (
              <mesh key={face} position={[0, face * 0.145, 0]}>
                <cylinderGeometry args={[0.393, 0.393, 0.025, 56]} />
                <meshStandardMaterial
                  color="#ffcd27"
                  metalness={0.1}
                  roughness={0.45}
                />
              </mesh>
            ))}
            {state.wheelAngles && (
              <Box
                position={[0.246, -side * 0.16, 0]}
                size={[0.22, 0.01, 0.04]}
                color="#343339"
              />
            )}
            <mesh position={[0, -side * 0.17, 0]}>
              <cylinderGeometry args={[0.08, 0.08, 0.04, 24]} />
              <meshStandardMaterial
                color="#d79818"
                metalness={0.8}
                roughness={0.3}
              />
            </mesh>
          </group>
        ))}
        {/* Wheel axle is X; body pitch pivots around that axle. */}
        <group rotation={[MathUtils.degToRad(state.tiltAngleDeg ?? 0), 0, 0]}>
          <Box position={[0, 0, 0]} size={[1.4, 0.07, 0.12]} color="#171e26" />
          {[-0.69, 0.69].map((x) => (
            <Box
              key={x}
              position={[x, 0.3, 0]}
              size={[0.075, 0.61, 0.09]}
              color="#1b2128"
            />
          ))}
          <mesh position={[0, 1.375, 0]} geometry={shell}>
            <meshStandardMaterial
              color="#22252a"
              roughness={0.5}
              metalness={0.22}
            />
          </mesh>
          <Box
            position={[0, 1.93, 0]}
            size={[2.046, 0.016, 0.866]}
            color="#090c11"
          />
          <mesh position={[0, 0.72, 0.434]}>
            <boxGeometry args={[0.24, 0.035, 0.015]} />
            <meshStandardMaterial
              color={state.charging ? '#73e4c1' : '#526b80'}
              emissive="#3cbb75"
              emissiveIntensity={state.charging ? 0.8 : 0}
            />
          </mesh>
        </group>
      </group>
    </>
  );
}
