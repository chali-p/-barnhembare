/**
 * Decode any File, Blob, or Data URL into an HTMLCanvasElement scaled down to maxDimension,
 * using memory-safe createImageBitmap (EXIF-aware) with URL.createObjectURL and FileReader fallbacks
 * so iPhone, iPad, Android, LINE In-App Browser, and Desktop uploads never fail on large photos.
 */
async function decodeAndScaleToCanvas(
  source: File | Blob | string,
  maxDimension: number
): Promise<HTMLCanvasElement> {
  let width = 0;
  let height = 0;
  let drawSource: CanvasImageSource | null = null;
  let cleanup: (() => void) | undefined;

  if (typeof source !== 'string' && typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(source, {
        imageOrientation: 'from-image',
      });
      width = bitmap.width;
      height = bitmap.height;
      drawSource = bitmap;
      cleanup = () => bitmap.close();
    } catch {
      // Fallback to <img> element below if createImageBitmap rejects format/options
    }
  }

  if (!drawSource) {
    let imgSrc = '';
    let objectUrl = '';

    if (typeof source === 'string') {
      imgSrc = source;
    } else if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      objectUrl = URL.createObjectURL(source);
      imgSrc = objectUrl;
    } else {
      imgSrc = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
        reader.readAsDataURL(source);
      });
    }

    const loadImg = (src: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้องหรืออุปกรณ์ไม่รองรับ'));
        image.src = src;
      });

    let img: HTMLImageElement;
    try {
      img = await loadImg(imgSrc);
    } catch (err) {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
        objectUrl = '';
      }
      if (typeof source !== 'string') {
        const fallbackDataUrl = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.onerror = () => reject(err);
          reader.readAsDataURL(source);
        });
        img = await loadImg(fallbackDataUrl);
      } else {
        throw err;
      }
    }

    width = img.naturalWidth || img.width;
    height = img.naturalHeight || img.height;
    drawSource = img;
    cleanup = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }

  try {
    if (width > maxDimension || height > maxDimension) {
      if (width >= height) {
        height = Math.round((height * maxDimension) / width);
        width = maxDimension;
      } else {
        width = Math.round((width * maxDimension) / height);
        height = maxDimension;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, width);
    canvas.height = Math.max(1, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('เบราว์เซอร์ไม่รองรับการย่อรูปภาพ');
    }

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(drawSource, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    cleanup?.();
  }
}

function downscaleCanvas(sourceCanvas: HTMLCanvasElement, scale: number): HTMLCanvasElement {
  const smallerCanvas = document.createElement('canvas');
  smallerCanvas.width = Math.max(1, Math.round(sourceCanvas.width * scale));
  smallerCanvas.height = Math.max(1, Math.round(sourceCanvas.height * scale));
  const sCtx = smallerCanvas.getContext('2d');
  if (!sCtx) return sourceCanvas;
  sCtx.fillStyle = '#FFFFFF';
  sCtx.fillRect(0, 0, smallerCanvas.width, smallerCanvas.height);
  sCtx.drawImage(sourceCanvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
  return smallerCanvas;
}

function dataUrlToBlobFallback(dataUrl: string): Blob {
  const [header, base64] = dataUrl.split(',');
  const mimeMatch = header.match(/:(.*?);/);
  const mime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  const binary = atob(base64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

async function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), 'image/jpeg', quality);
      } catch {
        resolve(null);
      }
    });
    if (blob) return blob;
  }
  return dataUrlToBlobFallback(canvas.toDataURL('image/jpeg', quality));
}

/**
 * Compress an uploaded image File or Blob to a lightweight JPEG Data URL
 * suitable for fast LINE In-App Browser uploads and Firestore limits (< 450KB).
 */
export async function compressImageFile(
  file: File,
  options: { maxDimension?: number; quality?: number; maxChars?: number } = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? 960;
  const initialQuality = options.quality ?? 0.72;
  const maxChars = options.maxChars ?? 420000;

  let activeCanvas = await decodeAndScaleToCanvas(file, maxDimension);
  let quality = initialQuality;
  let result = activeCanvas.toDataURL('image/jpeg', quality);

  while (result.length > maxChars && quality > 0.3) {
    quality -= 0.12;
    result = activeCanvas.toDataURL('image/jpeg', quality);
  }

  let passes = 0;
  while (result.length > maxChars && passes < 3 && (activeCanvas.width > 420 || activeCanvas.height > 420)) {
    activeCanvas = downscaleCanvas(activeCanvas, 0.7);
    result = activeCanvas.toDataURL('image/jpeg', 0.65);
    passes += 1;
  }

  return result;
}

export async function compressImageToJpegBlob(
  source: File | Blob | string,
  options: { maxDimension?: number; quality?: number; maxBytes?: number } = {}
): Promise<{ blob: Blob; previewDataUrl: string }> {
  const maxDimension = options.maxDimension ?? 1280;
  const initialQuality = options.quality ?? 0.78;
  const maxBytes = options.maxBytes ?? 350000;

  let activeCanvas = await decodeAndScaleToCanvas(source, maxDimension);
  let quality = initialQuality;
  let blob = await canvasToJpegBlob(activeCanvas, quality);

  while (blob.size > maxBytes && quality > 0.35) {
    quality -= 0.12;
    blob = await canvasToJpegBlob(activeCanvas, quality);
  }

  let passes = 0;
  while (blob.size > maxBytes && passes < 3 && (activeCanvas.width > 480 || activeCanvas.height > 480)) {
    activeCanvas = downscaleCanvas(activeCanvas, 0.7);
    blob = await canvasToJpegBlob(activeCanvas, 0.68);
    passes += 1;
  }

  const previewDataUrl = activeCanvas.toDataURL('image/jpeg', 0.75);
  return { blob, previewDataUrl };
}

export function compressVideoFrame(
  video: HTMLVideoElement,
  options: { maxDimension?: number; quality?: number } = {}
): string {
  const maxDimension = options.maxDimension ?? 900;
  const quality = options.quality ?? 0.75;

  let width = video.videoWidth || 720;
  let height = video.videoHeight || 540;

  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('ไม่สามารถบันทึกภาพจากกล้องได้');
  }
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

export function formatThaiDateTime(
  value?: { seconds: number; nanoseconds?: number } | Date | null
): string {
  if (!value) return '-';
  let date: Date;
  if (value instanceof Date) {
    date = value;
  } else if (typeof value.seconds === 'number') {
    date = new Date(value.seconds * 1000);
  } else {
    return '-';
  }

  return new Intl.DateTimeFormat('th-TH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMonthKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escapeCell = (cell: string | number): string => {
    const str = String(cell ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const csvContent = '\uFEFF' + csvLines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Wakeup check-in strict schedule: Sunday 08:00 - 08:20 (inclusive of minute 08:20).
 */
export function isSundayWakeupWindowOpen(now = new Date()): boolean {
  if (now.getDay() !== 0) return false;
  const totalMinutes = now.getHours() * 60 + now.getMinutes();
  return totalMinutes >= 8 * 60 && totalMinutes <= 8 * 60 + 20;
}

export function formatWatermarkTimestamp(date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function splitWatermarkLines(
  ctx: CanvasRenderingContext2D,
  rawLabel: string,
  maxLineWidth: number
): string[] {
  const explicitLines = rawLabel
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);

  const result: string[] = [];
  for (const line of explicitLines) {
    if (ctx.measureText(line).width <= maxLineWidth) {
      result.push(line);
      continue;
    }
    const tokens = line.includes(' • ')
      ? line.split(' • ').map((t, idx) => (idx === 0 ? t : `• ${t}`))
      : line.split(' ');
    let current = '';
    for (const token of tokens) {
      const candidate = current ? `${current} ${token}` : token;
      if (current && ctx.measureText(candidate).width > maxLineWidth && result.length < 2) {
        result.push(current);
        current = token.replace(/^•\s*/, '');
      } else {
        current = candidate;
      }
    }
    if (current) result.push(current);
  }
  return result.slice(0, 3);
}

/**
 * Resize to <= 800px, stamp a single centered diagonal BARNHEM + real-time timestamp watermark (1-3 lines),
 * plus a crisp bottom-right summary badge, and compress as JPEG 75% to prevent old-photo reuse.
 */
export async function stampDiagonalWatermark(
  imageDataUrl: string,
  timestamp = new Date(),
  options: {
    maxDimension?: number;
    quality?: number;
    maxChars?: number;
    customLabel?: string;
  } = {}
): Promise<string> {
  const maxDimension = options.maxDimension ?? 800;
  const initialQuality = options.quality ?? 0.75;
  const maxChars = options.maxChars ?? 420000;

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('ไม่สามารถประมวลผลรูปภาพสำหรับประทับลายน้ำได้'));
    image.src = imageDataUrl;
  });

  let width = img.naturalWidth || img.width || 800;
  let height = img.naturalHeight || img.height || 600;
  if (width > maxDimension || height > maxDimension) {
    if (width >= height) {
      height = Math.round((height * maxDimension) / width);
      width = maxDimension;
    } else {
      width = Math.round((width * maxDimension) / height);
      height = maxDimension;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการประทับลายน้ำบนรูปภาพ');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  const label =
    options.customLabel?.trim() ||
    `BARNHEM • ${formatWatermarkTimestamp(timestamp)}`;

  // Single centered diagonal watermark block (supports 1-3 clean lines)
  ctx.save();
  let fontSize = Math.max(
    16,
    Math.round(Math.min(canvas.width, canvas.height) * 0.044)
  );
  ctx.font = `700 ${fontSize}px sans-serif`;
  const maxDiagTextWidth = Math.hypot(canvas.width, canvas.height) * 0.64;
  let diagLines = splitWatermarkLines(ctx, label, maxDiagTextWidth);
  while (
    diagLines.some((l) => ctx.measureText(l).width > maxDiagTextWidth) &&
    fontSize > 11
  ) {
    fontSize -= 1;
    ctx.font = `700 ${fontSize}px sans-serif`;
    diagLines = splitWatermarkLines(ctx, label, maxDiagTextWidth);
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((-22 * Math.PI) / 180);

  const diagLineHeight = fontSize * 1.32;
  const diagStartY = -((diagLines.length - 1) * diagLineHeight) / 2;
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = 'rgba(74, 46, 32, 0.36)';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.74)';

  diagLines.forEach((lineText, idx) => {
    const yPos = diagStartY + idx * diagLineHeight;
    ctx.strokeText(lineText, 0, yPos);
    ctx.fillText(lineText, 0, yPos);
  });
  ctx.restore();

  // Crisp summary timestamp card at bottom right (supports 1-3 lines)
  ctx.save();
  let badgeFontSize = Math.max(12, Math.round(canvas.width * 0.026));
  const padX = 12;
  const padY = 8;
  const maxBadgeTextWidth = Math.max(120, canvas.width * 0.68 - padX * 2);
  ctx.font = `700 ${badgeFontSize}px sans-serif`;
  let badgeLines = splitWatermarkLines(ctx, label, maxBadgeTextWidth);
  while (
    badgeLines.some((l) => ctx.measureText(l).width > canvas.width - 24 - padX * 2) &&
    badgeFontSize > 10
  ) {
    badgeFontSize -= 1;
    ctx.font = `700 ${badgeFontSize}px sans-serif`;
    badgeLines = splitWatermarkLines(ctx, label, maxBadgeTextWidth);
  }

  const maxMeasuredWidth = Math.max(
    ...badgeLines.map((l) => ctx.measureText(l).width)
  );
  const badgeLineHeight = badgeFontSize * 1.35;
  const boxW = Math.min(canvas.width - 16, maxMeasuredWidth + padX * 2);
  const boxH = badgeLines.length * badgeLineHeight + padY * 2 - (badgeLineHeight - badgeFontSize);
  const boxX = Math.max(8, canvas.width - boxW - 12);
  const boxY = Math.max(8, canvas.height - boxH - 12);

  ctx.fillStyle = 'rgba(74, 46, 32, 0.78)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 10);
  ctx.fill();

  ctx.fillStyle = '#FFF9F2';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const firstLineCenterY = boxY + padY + badgeFontSize / 2 + 1;
  badgeLines.forEach((lineText, idx) => {
    ctx.fillText(lineText, boxX + padX, firstLineCenterY + idx * badgeLineHeight);
  });
  ctx.restore();

  let quality = initialQuality;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > maxChars && quality > 0.35) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  return result;
}
