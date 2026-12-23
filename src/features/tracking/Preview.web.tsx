import { useEffect, useRef } from 'react';
import { rgbFrame, frameSize, type PreviewProps } from './silhouette';
export default function Preview({
  onFrame,
  onError,
  width,
  height,
  enabled,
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
      onFrame(rgbFrame(size.width, size.height, rgba, true));
    }, 100);
    return () => clearInterval(timer);
  }, [width, height, enabled, onError, onFrame]);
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
