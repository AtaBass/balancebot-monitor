import { useEffect, useRef } from 'react';
import { rgbFrame, frameSize, type PreviewProps } from './silhouette';
export default function Preview({
  onFrame,
  onError,
  width,
  height,
  enabled,
  recording,
}: PreviewProps) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current!;
    let active = true;
    let stream: MediaStream | undefined;

    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        video.srcObject = stream;
        await video.play();
      } catch {
        if (active) onError();
      }
    }
    void start();
    return () => {
      active = false;

      stream?.getTracks().forEach((t) => t.stop());
      video.srcObject = null;
    };
  }, [onError]);
  useEffect(() => {
    if (!enabled) return;
    const video = ref.current!;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      onError();
      return;
    }
    const size = frameSize(width, height);
    canvas.width = size.width;
    canvas.height = size.height;
    let captured = -Infinity;
    let lastFrame = -1;
    const timer = setInterval(() => {
      if (video.readyState < 2 || !video.videoWidth || !video.videoHeight)
        return;
      const frame =
        video.getVideoPlaybackQuality?.().totalVideoFrames || video.currentTime;
      if (frame === lastFrame) return;
      lastFrame = frame;
      const factor = Math.max(
        canvas.width / video.videoWidth,
        canvas.height / video.videoHeight,
      );
      const w = video.videoWidth * factor,
        h = video.videoHeight * factor;
      ctx.drawImage(
        video,
        (canvas.width - w) / 2,
        (canvas.height - h) / 2,
        w,
        h,
      );
      const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const image = rgbFrame(size.width, size.height, rgba, true);
      if (recording && performance.now() - captured >= 240) {
        image.jpeg = canvas.toDataURL('image/jpeg', 0.72);
        captured = performance.now();
      }
      onFrame(image);
    }, 100);
    return () => clearInterval(timer);
  }, [width, height, enabled, recording, onError, onFrame]);
  return (
    <video
      muted
      autoPlay
      playsInline
      ref={ref}
      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
    />
  );
}
