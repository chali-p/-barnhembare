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

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์รูปภาพได้'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('ไฟล์รูปภาพไม่ถูกต้อง'));
    image.src = dataUrl;
  });

  let width = img.naturalWidth || img.width;
  let height = img.naturalHeight || img.height;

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
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let quality = initialQuality;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > maxChars && quality > 0.3) {
    quality -= 0.12;
    result = canvas.toDataURL('image/jpeg', quality);
  }

  if (result.length > maxChars) {
    // Downscale once more if still large
    const smallerCanvas = document.createElement('canvas');
    smallerCanvas.width = Math.max(1, Math.round(canvas.width * 0.65));
    smallerCanvas.height = Math.max(1, Math.round(canvas.height * 0.65));
    const sCtx = smallerCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#FFFFFF';
      sCtx.fillRect(0, 0, smallerCanvas.width, smallerCanvas.height);
      sCtx.drawImage(canvas, 0, 0, smallerCanvas.width, smallerCanvas.height);
      result = smallerCanvas.toDataURL('image/jpeg', 0.65);
    }
  }

  return result;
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

/**
 * Resize to <= 800px, stamp diagonal BARNHEM + real-time timestamp watermark across the photo,
 * and compress as JPEG 75% to prevent old-photo reuse.
 */
export async function stampDiagonalWatermark(
  imageDataUrl: string,
  timestamp = new Date(),
  options: { maxDimension?: number; quality?: number; maxChars?: number } = {}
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

  const label = `BARNHEM • ${formatWatermarkTimestamp(timestamp)}`;

  // Repeating diagonal watermark bands across the image
  ctx.save();
  const fontSize = Math.max(16, Math.round(Math.min(canvas.width, canvas.height) * 0.042));
  ctx.font = `700 ${fontSize}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const centerX = canvas.width / 2;
  const centerY = canvas.height / 2;
  ctx.translate(centerX, centerY);
  ctx.rotate((-24 * Math.PI) / 180);

  const diag = Math.hypot(canvas.width, canvas.height);
  const stepX = Math.max(240, ctx.measureText(label).width + 64);
  const stepY = Math.max(100, fontSize * 3.6);

  for (let y = -diag; y <= diag; y += stepY) {
    for (let x = -diag; x <= diag; x += stepX) {
      const offsetX = Math.abs(Math.round(y / stepY)) % 2 === 1 ? stepX * 0.5 : 0;
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(74, 46, 32, 0.34)';
      ctx.strokeText(label, x + offsetX, y);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
      ctx.fillText(label, x + offsetX, y);
    }
  }
  ctx.restore();

  // Crisp timestamp bar at bottom right
  ctx.save();
  const badgeFontSize = Math.max(13, Math.round(canvas.width * 0.028));
  ctx.font = `700 ${badgeFontSize}px sans-serif`;
  const textWidth = ctx.measureText(label).width;
  const padX = 12;
  const padY = 7;
  const boxW = textWidth + padX * 2;
  const boxH = badgeFontSize + padY * 2;
  const boxX = Math.max(8, canvas.width - boxW - 12);
  const boxY = Math.max(8, canvas.height - boxH - 12);

  ctx.fillStyle = 'rgba(74, 46, 32, 0.72)';
  ctx.beginPath();
  ctx.roundRect(boxX, boxY, boxW, boxH, 8);
  ctx.fill();

  ctx.fillStyle = '#FFF9F2';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, boxX + padX, boxY + boxH / 2 + 1);
  ctx.restore();

  let quality = initialQuality;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > maxChars && quality > 0.35) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  return result;
}
