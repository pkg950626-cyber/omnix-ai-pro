// Browser-only: converts a video (URL or File) or a still image into a real animated GIF.
import { GIFEncoder, quantize, applyPalette } from "gifenc";

export type GifOptions = { fps: number; width: number; speed: number; maxSeconds?: number; onProgress?: (p: number) => void };

function waitFor(el: HTMLVideoElement, event: string) {
  return new Promise<void>((resolve, reject) => {
    const ok = () => { cleanup(); resolve(); };
    const bad = () => { cleanup(); reject(new Error("Could not read the video.")); };
    const cleanup = () => { el.removeEventListener(event, ok); el.removeEventListener("error", bad); };
    el.addEventListener(event, ok, { once: true });
    el.addEventListener("error", bad, { once: true });
  });
}

export async function videoToGif(src: string, opts: GifOptions): Promise<Blob> {
  const video = document.createElement("video");
  video.crossOrigin = "anonymous";
  video.muted = true;
  video.playsInline = true;
  video.preload = "auto";
  video.src = src;
  await waitFor(video, "loadeddata");
  const duration = Math.min(video.duration || 1, opts.maxSeconds ?? 10);
  const width = Math.min(opts.width, video.videoWidth || opts.width);
  const height = Math.round(width * ((video.videoHeight || 9) / (video.videoWidth || 16)));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const gif = GIFEncoder();
  const step = 1 / opts.fps;
  const delay = Math.round(1000 / opts.fps / opts.speed);
  const frames = Math.max(1, Math.floor(duration / step));
  for (let i = 0; i < frames; i++) {
    video.currentTime = Math.min(duration - 0.01, i * step);
    await waitFor(video, "seeked");
    ctx.drawImage(video, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    const palette = quantize(data, 256);
    const index = applyPalette(data, palette);
    gif.writeFrame(index, width, height, { palette, delay, repeat: 0 });
    opts.onProgress?.((i + 1) / frames);
  }
  gif.finish();
  return new Blob([gif.bytes() as BlobPart], { type: "image/gif" });
}
