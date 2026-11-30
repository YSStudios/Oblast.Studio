/** Decode the source asset once for pointer proximity, without GPU readback. */
export function createLogoDistanceSampler(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const read = (x: number, y: number) => {
    const i = (Math.max(0, Math.min(height - 1, Math.round(y))) * width + Math.max(0, Math.min(width - 1, Math.round(x)))) * 4;
    return ((data[i] * 256 + data[i + 1]) / 65535 * 2 - 1) * 256;
  };
  return (x: number, y: number, viewportWidth: number, viewportHeight: number, zoom: number) => {
    const baseX = (x - .54) / zoom + .54;
    const baseY = (1 - y - .5) / zoom + .5;
    const localX = (baseX - .1) / .8, localY = (baseY - .311) / .37846116;
    const px = localX * width - .5, py = localY * height - .5;
    const nx = read(px + 1, py) - read(px - 1, py);
    const ny = read(px, py + 1) - read(px, py - 1);
    const length = Math.hypot(nx, ny);
    const sx = viewportWidth * .8 * zoom / width, sy = viewportHeight * .37846116 * zoom / height;
    const scale = length > .0001 ? length / Math.hypot(nx / sx, ny / sy) : Math.min(sx, sy);
    const outsideX = Math.max(0, -localX, localX - 1) * viewportWidth * .8 * zoom;
    const outsideY = Math.max(0, -localY, localY - 1) * viewportHeight * .37846116 * zoom;
    return read(px, py) * scale + Math.hypot(outsideX, outsideY);
  };
}
