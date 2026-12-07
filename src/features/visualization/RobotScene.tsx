import { MathUtils } from 'three';
import { GloveModel, type GlovePose } from './GloveModel';
import type { RobotVisualizationState } from './contracts';
export interface SceneProps {
  state: RobotVisualizationState;
  viewRotation: number;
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
  kind = 'robot',
  glovePose,
}: SceneProps) {
  return (
    <>
      <ambientLight intensity={1.4} />
      <directionalLight position={[4, 7, 5]} intensity={3.2} color="#c9f5ff" />
      <directionalLight
        position={[-4, 3, -3]}
        intensity={2.2}
        color="#63c7c0"
      />
      {kind === 'robot' && (
        <>
          <mesh position={[0, -0.57, 0]}>
            <cylinderGeometry args={[1.7, 1.8, 0.12, 64]} />
            <meshStandardMaterial
              color="#172d3b"
              metalness={0.6}
              roughness={0.35}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.5, 0]}>
            <ringGeometry args={[1.55, 1.57, 64]} />
            <meshBasicMaterial
              color={kind === 'robot' && state.charging ? '#73e4c1' : '#426578'}
            />
          </mesh>
        </>
      )}
      <group
        rotation={[0, (state.yawRad ?? 0) - 0.3 + viewRotation, 0]}
        position={[0, -0.06, 0]}
      >
        {kind === 'glove' ? (
          <GloveModel pose={glovePose} />
        ) : (
          <>
            {[-1, 1].map((side) => (
              <group
                key={side}
                position={[side * 0.96, 0, 0]}
                rotation={[0, 0, Math.PI / 2]}
              >
                <mesh>
                  <cylinderGeometry args={[0.44, 0.44, 0.27, 48]} />
                  <meshStandardMaterial color="#101f75" roughness={0.65} />
                </mesh>
                <mesh position={[0, -side * 0.145, 0]}>
                  <cylinderGeometry args={[0.29, 0.29, 0.025, 40]} />
                  <meshStandardMaterial
                    color="#183d9a"
                    metalness={0.35}
                    roughness={0.45}
                  />
                </mesh>
                <mesh position={[0, -side * 0.17, 0]}>
                  <cylinderGeometry args={[0.08, 0.08, 0.04, 24]} />
                  <meshStandardMaterial
                    color="#a6b8ca"
                    metalness={0.8}
                    roughness={0.3}
                  />
                </mesh>
              </group>
            ))}
            {/* Wheel axle is X; body pitch pivots around that axle. */}
            <group
              rotation={[MathUtils.degToRad(state.tiltAngleDeg ?? 0), 0, 0]}
            >
              <Box
                position={[0, 0, 0]}
                size={[1.88, 0.09, 0.12]}
                color="#233341"
              />
              {[-0.87, 0.87].map((x) =>
                [-0.26, 0.26].map((z) => (
                  <Box
                    key={`${x}-${z}`}
                    position={[x, 0.85, z]}
                    size={[0.065, 1.7, 0.065]}
                    color="#344653"
                    metalness={0.75}
                  />
                )),
              )}
              {[0.07, 1.13, 1.72].map((y) => (
                <group key={y}>
                  {[-0.26, 0.26].map((z) => (
                    <Box
                      key={z}
                      position={[0, y, z]}
                      size={[1.8, 0.065, 0.065]}
                      color="#344653"
                      metalness={0.75}
                    />
                  ))}
                  {[-0.87, 0.87].map((x) => (
                    <Box
                      key={x}
                      position={[x, y, 0]}
                      size={[0.065, 0.065, 0.58]}
                      color="#344653"
                      metalness={0.75}
                    />
                  ))}
                </group>
              ))}
              <Box
                position={[0, 1.12, 0]}
                size={[1.73, 0.045, 0.53]}
                color="#8d9fae"
                metalness={0.7}
              />
              {/* Low walls leave the upper carrying compartment visibly open. */}
              {[-0.27, 0.27].map((z) => (
                <Box
                  key={z}
                  position={[0, 1.25, z]}
                  size={[1.73, 0.21, 0.025]}
                  color="#627b89"
                />
              ))}
              {[-0.86, 0.86].map((x) => (
                <Box
                  key={x}
                  position={[x, 1.25, 0]}
                  size={[0.025, 0.21, 0.53]}
                  color="#627b89"
                />
              ))}
              <Box
                position={[0, 0.14, 0]}
                size={[1.45, 0.065, 0.48]}
                color="#253b49"
              />
              <mesh position={[0, 0.185, 0.25]}>
                <boxGeometry args={[0.24, 0.035, 0.015]} />
                <meshStandardMaterial
                  color={state.charging ? '#73e4c1' : '#526b80'}
                  emissive="#3cbb75"
                  emissiveIntensity={state.charging ? 0.8 : 0}
                />
              </mesh>
            </group>
          </>
        )}
      </group>
    </>
  );
}
