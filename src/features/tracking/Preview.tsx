import { useEffect, useRef, useState } from 'react';
import { CameraView } from 'expo-camera';
import { requireOptionalNativeModule } from 'expo';
import { rgbFrame, frameSize, type PreviewProps } from './silhouette';

const sampler = requireOptionalNativeModule<{
  sampleRGB(photo: object, width: number, height: number): Promise<number[]>;
}>('RobotVision');

export default function Preview({
  enabled,
  width,
  height,
  onFrame,
  onError,
  onUnavailable,
}: PreviewProps) {
  const camera = useRef<CameraView>(null);
  const [ready, setReady] = useState(false);
  const busy = useRef(false);
  useEffect(() => {
    if (!sampler?.sampleRGB) {
      onUnavailable();
      return;
    }
    if (!enabled || !ready) return;
    const bridge = sampler;
    const size = frameSize(width, height);
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    let failures = 0;
    async function next() {
      if (!active) return;
      if (!camera.current || busy.current) {
        timer = setTimeout(next, 100);
        return;
      }
      busy.current = true;
      try {
        const photo = await camera.current.takePictureAsync({
          pictureRef: true,
          shutterSound: false,
          quality: 0.55,
        });
        try {
          if (!active) return;
          const pixels = await bridge.sampleRGB(photo, size.width, size.height);
          if (active) onFrame(rgbFrame(size.width, size.height, pixels));
          failures = 0;
        } finally {
          photo?.release();
        }
      } catch {
        if (active && ++failures >= 3) {
          onUnavailable();
          return;
        }
      } finally {
        busy.current = false;
      }
      if (active) timer = setTimeout(next, 100);
    }
    void next();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [enabled, ready, width, height, onFrame, onUnavailable]);
  return (
    <CameraView
      ref={camera}
      facing="back"
      style={{ flex: 1 }}
      animateShutter={false}
      onCameraReady={() => setReady(true)}
      onMountError={onError}
    />
  );
}
