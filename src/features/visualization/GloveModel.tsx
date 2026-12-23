import gloveAsset from '../../../assets/models/smart-glove.glb';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { Box3, Vector3, type Group } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export interface GlovePose {
  readonly wrist: readonly [number, number, number];
}
async function loadGlove() {
  const asset = Asset.fromModule(gloveAsset);
  await asset.downloadAsync();
  const uri = asset.localUri ?? asset.uri;
  const bytes =
    Platform.OS === 'web'
      ? await (await fetch(uri)).arrayBuffer()
      : await new File(uri).arrayBuffer();
  const { scene } = await new GLTFLoader().parseAsync(bytes, '');
  const center = new Box3().setFromObject(scene).getCenter(new Vector3());
  scene.position.sub(center);
  return scene;
}
let cached: Promise<Group> | undefined;
export function GloveModel({
  pose,
  scale,
}: {
  pose?: GlovePose | undefined;
  scale: number;
}) {
  const [glove, setGlove] = useState<Group>();
  const [error, setError] = useState<Error>();
  useEffect(() => {
    let mounted = true;
    cached ??= loadGlove();
    cached
      .then((model) => {
        if (mounted) setGlove(model.clone());
      })
      .catch((err) => {
        cached = undefined;
        if (mounted) setError(err);
      });
    return () => {
      mounted = false;
    };
  }, []);
  if (error) throw error;
  if (!glove) return null;
  return (
    <group rotation={pose ? [...pose.wrist] : [0, 0, 0]}>
      <group rotation={[0, -1.25, 0]} scale={scale}>
        <primitive object={glove} />
      </group>
    </group>
  );
}
