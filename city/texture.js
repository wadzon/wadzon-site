/** Prepare a repeatable material sample locally. Input should show a flat surface. */
export async function sample(file) {
  if (!(file instanceof Blob)) throw new TypeError('Выбери фотографию.');
  if (file.type && !file.type.startsWith('image/')) {
    throw new TypeError('Нужен файл изображения.');
  }

  let source;
  let release = () => {};
  try {
    if (typeof createImageBitmap === 'function') {
      try {
        source = await createImageBitmap(file, { imageOrientation: 'from-image' });
        release = () => source.close();
      } catch (_) {
        // The image element also handles EXIF orientation in current browsers.
      }
    }
    if (!source) {
      const url = URL.createObjectURL(file);
      release = () => URL.revokeObjectURL(url);
      source = await new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error('Не удалось открыть фото. Попробуй JPEG или PNG.'));
        img.src = url;
      });
    }

    const width = source.naturalWidth || source.width;
    const height = source.naturalHeight || source.height;
    if (!width || !height) throw new Error('В фотографии нет изображения.');
    const size = 768;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new Error('Браузер не смог обработать фотографию.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const side = Math.min(width, height);
    ctx.drawImage(source, (width - side) / 2, (height - side) / 2, side, side, 0, 0, size, size);
    const pixels = ctx.getImageData(0, 0, size, size);
    const data = pixels.data;

    // Fit only a broad luminance plane. This weakly reduces directional light
    // without treating the actual wallpaper pattern as an illumination map.
    let sum = 0;
    let sx = 0;
    let sy = 0;
    let xx = 0;
    let yy = 0;
    let count = 0;
    for (let y = 0; y < size; y += 4) {
      for (let x = 0; x < size; x += 4) {
        const i = (y * size + x) * 4;
        const l = data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
        const u = x / (size - 1) - 0.5;
        const v = y / (size - 1) - 0.5;
        sum += l;
        sx += l * u;
        sy += l * v;
        xx += u * u;
        yy += v * v;
        count++;
      }
    }
    const mean = sum / count;
    // Sampling starts at zero, so compensate the small coordinate bias.
    const coordinateMean = ((size - 4) / 2) / (size - 1) - 0.5;
    const slopeX = (sx - mean * coordinateMean * count) / (xx - count * coordinateMean ** 2);
    const slopeY = (sy - mean * coordinateMean * count) / (yy - count * coordinateMean ** 2);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const light = 0.55 * (slopeX * (x / (size - 1) - 0.5) + slopeY * (y / (size - 1) - 0.5));
        const gain = Math.max(0.8, Math.min(1.25, Math.max(mean, 12) / Math.max(mean + light, 12)));
        const i = (y * size + x) * 4;
        for (let c = 0; c < 3; c++) data[i + c] *= gain;
      }
    }

    // Match opposite boundaries using an additive, smoothly tapered correction.
    // Original pixels retain their positions. The texture is never reflected.
    const band = 96;
    const taper = d => {
      const t = d / band;
      return 1 - t * t * (3 - 2 * t);
    };
    for (let y = 0; y < size; y++) {
      for (let c = 0; c < 3; c++) {
        const first = (y * size) * 4 + c;
        const last = (y * size + size - 1) * 4 + c;
        const difference = (data[last] - data[first]) / 2;
        for (let d = 0; d < band; d++) {
          const correction = difference * taper(d);
          data[first + d * 4] += correction;
          data[last - d * 4] -= correction;
        }
        data[last] = data[first];
      }
    }
    for (let x = 0; x < size; x++) {
      for (let c = 0; c < 3; c++) {
        const first = x * 4 + c;
        const last = ((size - 1) * size + x) * 4 + c;
        const difference = (data[last] - data[first]) / 2;
        for (let d = 0; d < band; d++) {
          const correction = difference * taper(d);
          data[first + d * size * 4] += correction;
          data[last - d * size * 4] -= correction;
        }
        data[last] = data[first];
      }
    }
    ctx.putImageData(pixels, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.9);
  } finally {
    release();
  }
}
