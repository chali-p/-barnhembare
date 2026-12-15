import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';

export type A4LayoutMode = '1-up' | '4-up' | '6-up';
export type QrCardTone = 'rose' | 'mint' | 'honey' | 'espresso';

export interface QrExportItem {
  key: string;
  queryPath: string;
  label: string;
  shortDesc: string;
  groupLabel: string;
  tone: QrCardTone;
  fullUrl: string;
}

const TONE_HEX: Record<
  QrCardTone,
  { accent: string; softBg: string; border: string; qrDark: string }
> = {
  rose: {
    accent: '#D65A69',
    softBg: '#FFF8F9',
    border: '#F2CFD6',
    qrDark: '#4A2E20',
  },
  mint: {
    accent: '#388575',
    softBg: '#F4FBF8',
    border: '#B6E4D4',
    qrDark: '#1F4B42',
  },
  honey: {
    accent: '#D98A36',
    softBg: '#FFFBF2',
    border: '#F0D395',
    qrDark: '#4A2E20',
  },
  espresso: {
    accent: '#4A2E20',
    softBg: '#FFF9F2',
    border: '#DFC4AE',
    qrDark: '#4A2E20',
  },
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const tokens = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';
  for (const token of tokens) {
    const candidate = current ? `${current} ${token}` : token;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = token;
      if (lines.length >= maxLines) break;
    } else {
      current = candidate;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function drawMiniBearPaw(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  color: string
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4 * scale, 10 * scale, 7.5 * scale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx - 9 * scale, cy - 5 * scale, 3.3 * scale, 0, Math.PI * 2);
  ctx.arc(cx, cy - 9 * scale, 3.5 * scale, 0, Math.PI * 2);
  ctx.arc(cx + 9 * scale, cy - 5 * scale, 3.3 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

async function loadQrImage(
  url: string,
  sizePx: number,
  darkHex: string
): Promise<HTMLImageElement> {
  const dataUrl = await QRCode.toDataURL(url, {
    width: sizePx,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: { dark: darkHex, light: '#FFFFFF' },
  });
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ไม่สามารถสร้างรูปภาพ QR ได้'));
    img.src = dataUrl;
  });
}

async function drawQrCardInsideRect(
  ctx: CanvasRenderingContext2D,
  item: QrExportItem,
  x: number,
  y: number,
  w: number,
  h: number,
  compact: boolean
) {
  const tone = TONE_HEX[item.tone];
  const radius = compact ? 24 : 32;
  const headerH = compact ? 118 : 158;

  // Card background & border
  ctx.save();
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.fill();
  ctx.lineWidth = compact ? 3 : 4;
  ctx.strokeStyle = tone.accent;
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.stroke();

  // Header clip
  ctx.save();
  drawRoundedRect(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.fillStyle = tone.accent;
  ctx.fillRect(x, y, w, headerH);
  ctx.restore();

  // Header Group Label + Bear Paw
  ctx.fillStyle = '#FFF9F2';
  ctx.textAlign = 'left';
  ctx.font = compact ? '700 18px sans-serif' : '700 22px sans-serif';
  ctx.fillText(
    `BARNHEM · ${item.groupLabel}`,
    x + (compact ? 22 : 28),
    y + (compact ? 36 : 44)
  );
  drawMiniBearPaw(
    ctx,
    x + w - (compact ? 32 : 40),
    y + (compact ? 32 : 40),
    compact ? 1.05 : 1.25,
    '#FFF9F2'
  );

  // Header Title
  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = compact ? '700 24px sans-serif' : '700 30px sans-serif';
  const titleLines = wrapLines(ctx, item.label, w - (compact ? 42 : 56), 2);
  const titleStartY =
    titleLines.length === 1
      ? y + headerH - (compact ? 32 : 42)
      : y + headerH - (compact ? 52 : 66);
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, x + w / 2, titleStartY + idx * (compact ? 29 : 36));
  });

  // QR Box
  const qrSize = compact
    ? Math.min(286, h - headerH - 185)
    : Math.min(430, h - headerH - 255);
  const qrX = x + (w - qrSize) / 2;
  const qrY = y + headerH + (compact ? 22 : 34);
  const framePad = compact ? 12 : 16;

  ctx.fillStyle = '#FFFDF9';
  drawRoundedRect(
    ctx,
    qrX - framePad,
    qrY - framePad,
    qrSize + framePad * 2,
    qrSize + framePad * 2,
    compact ? 18 : 24
  );
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = '#EAD5C3';
  drawRoundedRect(
    ctx,
    qrX - framePad,
    qrY - framePad,
    qrSize + framePad * 2,
    qrSize + framePad * 2,
    compact ? 18 : 24
  );
  ctx.stroke();

  const qrImg = await loadQrImage(item.fullUrl, qrSize * 2, tone.qrDark);
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Centered Mini Bear Paw within QR Error Correction Zone
  const centerR = compact ? 18 : 25;
  const cx = x + w / 2;
  const cy = qrY + qrSize / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, centerR, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = tone.accent;
  ctx.stroke();
  drawMiniBearPaw(ctx, cx, cy, compact ? 0.8 : 1.05, tone.accent);

  // Short Description below QR
  const textStartY = qrY + qrSize + framePad + (compact ? 26 : 36);
  ctx.fillStyle = '#5C3A21';
  ctx.font = compact ? '500 17px sans-serif' : '500 21px sans-serif';
  const descLines = wrapLines(ctx, item.shortDesc, w - (compact ? 36 : 56), 2);
  descLines.forEach((line, idx) => {
    ctx.fillText(line, x + w / 2, textStartY + idx * (compact ? 22 : 28));
  });

  // Footer URL Pill
  const pillH = compact ? 36 : 46;
  const pillY = y + h - pillH - (compact ? 16 : 22);
  ctx.fillStyle = '#FFF3E8';
  drawRoundedRect(ctx, x + 22, pillY, w - 44, pillH, 12);
  ctx.fill();
  ctx.fillStyle = '#7C5C4C';
  ctx.font = compact ? '600 15px monospace' : '600 18px monospace';
  const maxUrlChars = compact ? 40 : 48;
  const displayUrl =
    item.fullUrl.length > maxUrlChars
      ? `${item.fullUrl.slice(0, maxUrlChars - 3)}...`
      : item.fullUrl;
  ctx.fillText(displayUrl, x + w / 2, pillY + pillH / 2 + 5);

  ctx.restore();
}

/**
 * Render an array of selected items into exact ISO A4 portrait canvases (1654 x 2339 px, ~200 DPI).
 */
export async function renderA4QrSheets(params: {
  items: QrExportItem[];
  layout: A4LayoutMode;
  baseUrl: string;
}): Promise<HTMLCanvasElement[]> {
  const A4_W = 1654;
  const A4_H = 2339;
  const perPage = params.layout === '1-up' ? 1 : params.layout === '4-up' ? 4 : 6;
  const pages: QrExportItem[][] = [];

  for (let i = 0; i < params.items.length; i += perPage) {
    pages.push(params.items.slice(i, i + perPage));
  }
  if (pages.length === 0) return [];

  const canvases: HTMLCanvasElement[] = [];

  for (let pageIdx = 0; pageIdx < pages.length; pageIdx += 1) {
    const pageItems = pages[pageIdx];
    const canvas = document.createElement('canvas');
    canvas.width = A4_W;
    canvas.height = A4_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('เบราว์เซอร์ไม่รองรับการสร้างหน้ากระดาษ A4');
    }

    // Pure white print background with warm cream sheet header
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, A4_W, A4_H);

    if (params.layout === '1-up') {
      // Single giant A4 Poster Card
      const item = pageItems[0];
      const tone = TONE_HEX[item.tone];
      const pad = 76;
      const cardW = A4_W - pad * 2;
      const cardH = A4_H - pad * 2;

      // Subtle pastel outer margin tint
      ctx.fillStyle = '#FFF9F2';
      ctx.fillRect(0, 0, A4_W, A4_H);

      ctx.fillStyle = '#FFFFFF';
      drawRoundedRect(ctx, pad, pad, cardW, cardH, 48);
      ctx.fill();
      ctx.lineWidth = 6;
      ctx.strokeStyle = tone.accent;
      drawRoundedRect(ctx, pad, pad, cardW, cardH, 48);
      ctx.stroke();

      // Header band
      ctx.save();
      drawRoundedRect(ctx, pad, pad, cardW, cardH, 48);
      ctx.clip();
      ctx.fillStyle = tone.accent;
      ctx.fillRect(pad, pad, cardW, 330);
      ctx.restore();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#FFF9F2';
      ctx.font = '700 34px sans-serif';
      ctx.fillText(
        `BARNHEM FOUNDATION · ${item.groupLabel}`,
        A4_W / 2,
        pad + 96
      );

      ctx.fillStyle = '#FFFFFF';
      ctx.font = '700 58px sans-serif';
      const titleLines = wrapLines(ctx, item.label, cardW - 120, 2);
      const startY = titleLines.length === 1 ? pad + 215 : pad + 185;
      titleLines.forEach((line, idx) => {
        ctx.fillText(line, A4_W / 2, startY + idx * 72);
      });

      ctx.fillStyle = '#5C3A21';
      ctx.font = '500 36px sans-serif';
      const descLines = wrapLines(ctx, item.shortDesc, cardW - 140, 2);
      descLines.forEach((line, idx) => {
        ctx.fillText(line, A4_W / 2, pad + 420 + idx * 48);
      });

      // Giant Scannable QR Box
      const qrSize = 960;
      const qrX = (A4_W - qrSize) / 2;
      const qrY = pad + 560;
      const qrPad = 36;

      ctx.fillStyle = '#FFFDF9';
      drawRoundedRect(
        ctx,
        qrX - qrPad,
        qrY - qrPad,
        qrSize + qrPad * 2,
        qrSize + qrPad * 2,
        44
      );
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#EAD5C3';
      drawRoundedRect(
        ctx,
        qrX - qrPad,
        qrY - qrPad,
        qrSize + qrPad * 2,
        qrSize + qrPad * 2,
        44
      );
      ctx.stroke();

      const qrImg = await loadQrImage(item.fullUrl, qrSize * 2, tone.qrDark);
      ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

      // Bear Paw Center Emblem
      const cx = A4_W / 2;
      const cy = qrY + qrSize / 2;
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(cx, cy, 56, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = tone.accent;
      ctx.stroke();
      drawMiniBearPaw(ctx, cx, cy, 2.1, tone.accent);

      // Bottom Scan Callout & URL
      ctx.fillStyle = '#4A2E20';
      ctx.font = '700 40px sans-serif';
      ctx.fillText(
        'สแกนด้วยกล้องมือถือ หรือ LINE QR Code',
        A4_W / 2,
        qrY + qrSize + 130
      );

      ctx.fillStyle = '#FFF3E8';
      drawRoundedRect(ctx, pad + 70, pad + cardH - 165, cardW - 140, 88, 22);
      ctx.fill();
      ctx.fillStyle = '#7C5C4C';
      ctx.font = '600 30px monospace';
      const displayUrl =
        item.fullUrl.length > 56
          ? `${item.fullUrl.slice(0, 53)}...`
          : item.fullUrl;
      ctx.fillText(displayUrl, A4_W / 2, pad + cardH - 110);
    } else {
      // Multi-card A4 grid (2x2 or 2x3)
      const cols = 2;
      const rows = params.layout === '4-up' ? 2 : 3;
      const compact = params.layout === '6-up';
      const marginX = 68;
      const headerStripH = 148;
      const footerStripH = 78;
      const gapX = 48;
      const gapY = compact ? 30 : 44;

      // Top A4 Header Strip
      ctx.fillStyle = '#FFF9F2';
      ctx.fillRect(0, 0, A4_W, headerStripH);
      ctx.strokeStyle = '#EDD8C7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(marginX, headerStripH);
      ctx.lineTo(A4_W - marginX, headerStripH);
      ctx.stroke();

      drawMiniBearPaw(ctx, marginX + 18, 88, 1.35, '#D65A69');
      ctx.textAlign = 'left';
      ctx.fillStyle = '#4A2E20';
      ctx.font = '700 30px sans-serif';
      ctx.fillText(
        'BARNHEM FOUNDATION · รวม QR Code พร้อมใช้งาน',
        marginX + 52,
        98
      );

      ctx.textAlign = 'right';
      ctx.fillStyle = '#7C5C4C';
      ctx.font = '600 22px sans-serif';
      ctx.fillText(
        `หน้า ${pageIdx + 1} / ${pages.length} · ${params.baseUrl}`,
        A4_W - marginX,
        96
      );

      const gridTop = headerStripH + 26;
      const gridAvailW = A4_W - marginX * 2;
      const gridAvailH = A4_H - gridTop - footerStripH - 20;
      const cellW = (gridAvailW - gapX * (cols - 1)) / cols;
      const cellH = (gridAvailH - gapY * (rows - 1)) / rows;

      // Light dashed cut lines between cards
      ctx.save();
      ctx.strokeStyle = '#DEC6B2';
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 10]);
      // Vertical center cut line
      const midX = marginX + cellW + gapX / 2;
      ctx.beginPath();
      ctx.moveTo(midX, gridTop - 10);
      ctx.lineTo(midX, gridTop + gridAvailH + 10);
      ctx.stroke();
      // Horizontal cut lines
      for (let r = 1; r < rows; r += 1) {
        const lineY = gridTop + r * cellH + (r - 0.5) * gapY;
        ctx.beginPath();
        ctx.moveTo(marginX - 10, lineY);
        ctx.lineTo(A4_W - marginX + 10, lineY);
        ctx.stroke();
      }
      ctx.restore();

      for (let idx = 0; idx < pageItems.length; idx += 1) {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cardX = marginX + col * (cellW + gapX);
        const cardY = gridTop + row * (cellH + gapY);
        await drawQrCardInsideRect(
          ctx,
          pageItems[idx],
          cardX,
          cardY,
          cellW,
          cellH,
          compact
        );
      }

      // Bottom A4 Footer Guide
      ctx.textAlign = 'center';
      ctx.fillStyle = '#8C6D5D';
      ctx.font = '500 20px sans-serif';
      ctx.fillText(
        'ขนาดกระดาษ A4 (210 × 297 มม.) · ตัดตามเส้นประเพื่อนำไปติดใช้งาน · สแกนได้ทั้งกล้องมือถือและ LINE',
        A4_W / 2,
        A4_H - 34
      );
    }

    canvases.push(canvas);
  }

  return canvases;
}

export async function exportA4PdfFile(params: {
  items: QrExportItem[];
  layout: A4LayoutMode;
  baseUrl: string;
  filename?: string;
}): Promise<void> {
  const canvases = await renderA4QrSheets(params);
  if (canvases.length === 0) return;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  canvases.forEach((canvas, idx) => {
    if (idx > 0) pdf.addPage('a4', 'portrait');
    const imgData = canvas.toDataURL('image/jpeg', 0.95);
    pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  });

  pdf.save(
    params.filename ||
      `barnhem-qr-a4-${params.layout}-${canvases.length}p.pdf`
  );
}

export async function exportA4PngFiles(params: {
  items: QrExportItem[];
  layout: A4LayoutMode;
  baseUrl: string;
}): Promise<number> {
  const canvases = await renderA4QrSheets(params);
  for (let i = 0; i < canvases.length; i += 1) {
    const pngUrl = canvases[i].toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `barnhem-a4-${params.layout}-page-${i + 1}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (i < canvases.length - 1) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  return canvases.length;
}

export type KidCheckinBadgeVariant = 'primary' | 'backup';

export interface KidCheckinBadgeOptions {
  variant?: KidCheckinBadgeVariant;
}

/**
 * Generate a standalone high-res PNG QR card for ?checkin=kid or ?checkin=kid-backup.
 */
export async function generateKidCheckinSingleQrPng(
  checkinUrl: string,
  options?: KidCheckinBadgeOptions
): Promise<string> {
  const isBackup = options?.variant === 'backup';
  const accentColor = isBackup ? '#287863' : '#D65A69';

  const canvas = document.createElement('canvas');
  const W = 900;
  const H = 1120;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการสร้างภาพ QR');
  }

  ctx.fillStyle = '#FFF9F2';
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 36);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = accentColor;
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 36);
  ctx.stroke();

  ctx.save();
  drawRoundedRect(ctx, 28, 28, W - 56, H - 56, 36);
  ctx.clip();
  ctx.fillStyle = accentColor;
  ctx.fillRect(28, 28, W - 56, 178);
  ctx.restore();

  if (isBackup) {
    drawMiniBearPaw(ctx, 82, 76, 1.5, '#FFF9F2');
    ctx.textAlign = 'right';
    ctx.fillStyle = '#E6F7F1';
    ctx.font = '700 22px monospace';
    ctx.fillText('BACKUP', W - 56, 74);
  } else {
    drawMiniBearPaw(ctx, W - 78, 76, 1.5, '#FFF9F2');
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFF9F2';
  ctx.font = '700 22px sans-serif';
  ctx.fillText(
    isBackup
      ? 'BARNHEM · บัตรสำรองเช็กอินกิจวัตรเด็ก'
      : 'BARNHEM · จุดเช็กอินกิจวัตรเด็ก',
    W / 2,
    82
  );

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 38px sans-serif';
  ctx.fillText('สแกนกดรหัส PIN เช็กอินทันที', W / 2, 152);

  const qrSize = 560;
  const qrX = (W - qrSize) / 2;
  const qrY = 250;
  const pad = 22;

  ctx.fillStyle = '#FFFDF9';
  drawRoundedRect(
    ctx,
    qrX - pad,
    qrY - pad,
    qrSize + pad * 2,
    qrSize + pad * 2,
    28
  );
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#EAD5C3';
  drawRoundedRect(
    ctx,
    qrX - pad,
    qrY - pad,
    qrSize + pad * 2,
    qrSize + pad * 2,
    28
  );
  ctx.stroke();

  const qrImg = await loadQrImage(checkinUrl, qrSize * 2, '#4A2E20');
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  const cx = W / 2;
  const cy = qrY + qrSize / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, 34, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = accentColor;
  ctx.stroke();
  drawMiniBearPaw(ctx, cx, cy, 1.35, accentColor);

  ctx.fillStyle = '#4A2E20';
  ctx.font = '700 26px sans-serif';
  ctx.fillText('1. สแกน QR ด้วยกล้องหรือ LINE', W / 2, qrY + qrSize + 82);

  ctx.fillStyle = '#287863';
  ctx.font = '700 24px sans-serif';
  ctx.fillText(
    '2. กดรหัส PIN 4 หลัก ระบบบันทึกเช็กอินให้อัตโนมัติ',
    W / 2,
    qrY + qrSize + 122
  );

  ctx.fillStyle = '#FFF3E8';
  drawRoundedRect(ctx, 74, H - 108, W - 148, 52, 14);
  ctx.fill();
  ctx.fillStyle = '#7C5C4C';
  ctx.font = '600 20px monospace';
  ctx.fillText(checkinUrl.replace(/^https?:\/\//, ''), W / 2, H - 74);

  return canvas.toDataURL('image/png');
}

/**
 * Render an ISO A4 Portrait sheet (1654 x 2339 px) containing 4 identical Lanyard / Door Badges (2x2)
 * for Kid Quick Check-in (?checkin=kid or ?checkin=kid-backup), with punched hole guides and dashed cut lines.
 */
export async function renderKidCheckinBadgeA4Canvas(
  checkinUrl: string,
  options?: KidCheckinBadgeOptions
): Promise<HTMLCanvasElement> {
  const isBackup = options?.variant === 'backup';
  const accentColor = isBackup ? '#287863' : '#D65A69';

  const A4_W = 1654;
  const A4_H = 2339;
  const marginX = 68;
  const headerStripH = 148;
  const footerStripH = 78;
  const gapX = 48;
  const gapY = 44;

  const canvas = document.createElement('canvas');
  canvas.width = A4_W;
  canvas.height = A4_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการสร้างเอกสารขนาด A4');
  }

  // White paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, A4_W, A4_H);

  // Top Header Strip with comfortable print-safe margin
  ctx.fillStyle = '#FFF9F2';
  ctx.fillRect(0, 0, A4_W, headerStripH);
  ctx.strokeStyle = '#EDD8C7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(marginX, headerStripH);
  ctx.lineTo(A4_W - marginX, headerStripH);
  ctx.stroke();

  drawMiniBearPaw(ctx, marginX + 18, 88, 1.35, accentColor);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#4A2E20';
  ctx.font = '700 30px sans-serif';
  ctx.fillText(
    isBackup
      ? 'ป้าย QR เช็กอินกิจวัตรเด็ก BARNHEM (ชุดบัตรสำรอง · BACKUP)'
      : 'ป้าย QR เช็กอินกิจวัตรเด็ก BARNHEM (บัตรห้อยคอ / ป้ายจุดเช็กอิน)',
    marginX + 52,
    98
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#388575';
  ctx.font = '700 22px sans-serif';
  ctx.fillText(
    isBackup ? 'BACKUP · 4 ใบ / แผ่น A4' : '4 ใบ / แผ่น A4',
    A4_W - marginX,
    96
  );

  const gridTop = headerStripH + 26;
  const gridAvailW = A4_W - marginX * 2;
  const gridAvailH = A4_H - gridTop - footerStripH - 20;
  const cellW = (gridAvailW - gapX) / 2;
  const cellH = (gridAvailH - gapY) / 2;

  // Dashed cut lines
  ctx.save();
  ctx.strokeStyle = '#DEC6B2';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  const midX = marginX + cellW + gapX / 2;
  ctx.beginPath();
  ctx.moveTo(midX, gridTop - 10);
  ctx.lineTo(midX, gridTop + gridAvailH + 10);
  ctx.stroke();

  const midY = gridTop + cellH + gapY / 2;
  ctx.beginPath();
  ctx.moveTo(marginX - 10, midY);
  ctx.lineTo(A4_W - marginX + 10, midY);
  ctx.stroke();
  ctx.restore();

  const qrImg = await loadQrImage(checkinUrl, 960, '#4A2E20');
  const displayUrl = checkinUrl.replace(/^https?:\/\//, '');

  for (let idx = 0; idx < 4; idx += 1) {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = marginX + col * (cellW + gapX);
    const y = gridTop + row * (cellH + gapY);

    // Card frame
    ctx.fillStyle = '#FFFFFF';
    drawRoundedRect(ctx, x, y, cellW, cellH, 32);
    ctx.fill();
    ctx.lineWidth = 4;
    ctx.strokeStyle = accentColor;
    drawRoundedRect(ctx, x, y, cellW, cellH, 32);
    ctx.stroke();

    // Header band
    const bandH = 184;
    ctx.save();
    drawRoundedRect(ctx, x, y, cellW, cellH, 32);
    ctx.clip();
    ctx.fillStyle = accentColor;
    ctx.fillRect(x, y, cellW, bandH);
    ctx.restore();

    // Punched lanyard hole guide at top center
    const holeX = x + cellW / 2;
    const holeY = y + 32;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(holeX, holeY, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = '#EAD5C3';
    ctx.stroke();

    // Small BACKUP label in top-right corner of backup badges
    if (isBackup) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#E6F7F1';
      ctx.font = '700 18px monospace';
      ctx.fillText('BACKUP', x + cellW - 24, y + 42);
    }

    // Header text
    ctx.textAlign = 'center';
    ctx.fillStyle = '#FFF9F2';
    ctx.font = '700 20px sans-serif';
    ctx.fillText(
      isBackup
        ? 'BARNHEM · บัตรสำรองเช็กอินเด็ก'
        : 'BARNHEM · จุดเช็กอินกิจวัตรเด็ก',
      x + cellW / 2,
      y + 84
    );

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 34px sans-serif';
    ctx.fillText('สแกนเช็กอินกด PIN 4 หลัก', x + cellW / 2, y + 144);

    // QR Frame
    const qrSize = 480;
    const qrX = x + (cellW - qrSize) / 2;
    const qrY = y + bandH + 34;
    const framePad = 18;

    ctx.fillStyle = '#FFFDF9';
    drawRoundedRect(
      ctx,
      qrX - framePad,
      qrY - framePad,
      qrSize + framePad * 2,
      qrSize + framePad * 2,
      24
    );
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#EAD5C3';
    drawRoundedRect(
      ctx,
      qrX - framePad,
      qrY - framePad,
      qrSize + framePad * 2,
      qrSize + framePad * 2,
      24
    );
    ctx.stroke();

    ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

    // Bear Paw center badge
    const cx = x + cellW / 2;
    const cy = qrY + qrSize / 2;
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = accentColor;
    ctx.stroke();
    drawMiniBearPaw(ctx, cx, cy, 1.15, accentColor);

    // Step guide
    const textY = qrY + qrSize + framePad + 44;
    ctx.fillStyle = '#4A2E20';
    ctx.font = '700 23px sans-serif';
    ctx.fillText('1. สแกน QR ด้วยกล้องมือถือหรือ LINE', x + cellW / 2, textY);

    ctx.fillStyle = '#287863';
    ctx.font = '700 22px sans-serif';
    ctx.fillText(
      '2. กดรหัส PIN 4 หลัก ระบบบันทึกทันที',
      x + cellW / 2,
      textY + 38
    );

    // Bottom URL bar
    const barH = 48;
    const barY = y + cellH - barH - 22;
    ctx.fillStyle = '#FFF3E8';
    drawRoundedRect(ctx, x + 28, barY, cellW - 56, barH, 12);
    ctx.fill();
    ctx.fillStyle = '#7C5C4C';
    ctx.font = '600 18px monospace';
    ctx.fillText(displayUrl, x + cellW / 2, barY + 30);
  }

  // Bottom footer
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8C6D5D';
  ctx.font = '500 20px sans-serif';
  ctx.fillText(
    isBackup
      ? 'ขนาดกระดาษ A4 (210 × 297 มม.) · ชุดบัตรสำรอง BACKUP · เปิดใช้งานในหน้าตั้งค่าเมื่อต้องการสับเปลี่ยนบัตร'
      : 'ขนาดกระดาษ A4 (210 × 297 มม.) · ตัดตามเส้นประและเจาะรูด้านบนเพื่อทำบัตรห้อยคอ 4 ใบต่อแผ่น',
    A4_W / 2,
    A4_H - 34
  );

  return canvas;
}

export async function exportKidCheckinBadgeA4Pdf(
  checkinUrl: string,
  options?: KidCheckinBadgeOptions
): Promise<void> {
  const isBackup = options?.variant === 'backup';
  const canvas = await renderKidCheckinBadgeA4Canvas(checkinUrl, options);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const imgData = canvas.toDataURL('image/jpeg', 0.95);
  pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  pdf.save(
    isBackup
      ? 'barnhem-kid-checkin-backup-badges-4up-a4.pdf'
      : 'barnhem-kid-checkin-qr-badges-4up-a4.pdf'
  );
}

export async function exportKidCheckinBadgeA4Png(
  checkinUrl: string,
  options?: KidCheckinBadgeOptions
): Promise<void> {
  const isBackup = options?.variant === 'backup';
  const canvas = await renderKidCheckinBadgeA4Canvas(checkinUrl, options);
  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = isBackup
    ? 'barnhem-kid-checkin-backup-badges-4up-a4.png'
    : 'barnhem-kid-checkin-qr-badges-4up-a4.png';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function renderStarGameQrA4Canvas(
  starGameUrl = 'https://barnhembare-line.vercel.app/?game=star',
  monthlyDateLabel = 'รอบสอยดาวประจำเดือน'
): Promise<HTMLCanvasElement> {
  const A4_W = 1654;
  const A4_H = 2339;
  const canvas = document.createElement('canvas');
  canvas.width = A4_W;
  canvas.height = A4_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('ไม่สามารถสร้าง Canvas สำหรับป้าย QR สอยดาวได้');

  // Soft warm pastel Christmas background
  ctx.fillStyle = '#FFF5F3';
  ctx.fillRect(0, 0, A4_W, A4_H);

  // Subtle decorative stars on backdrop
  const starDeco = [
    [140, 180, 18],
    [1510, 200, 22],
    [180, 2140, 20],
    [1470, 2120, 18],
    [220, 1180, 16],
    [1430, 1120, 16],
  ];
  ctx.fillStyle = '#F4C97A';
  for (const [sx, sy, sr] of starDeco) {
    ctx.beginPath();
    ctx.arc(sx, sy, sr * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer card border
  const pad = 76;
  const cardW = A4_W - pad * 2;
  const cardH = A4_H - pad * 2;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, pad, pad, cardW, cardH, 48);
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#D65A69';
  drawRoundedRect(ctx, pad, pad, cardW, cardH, 48);
  ctx.stroke();

  // Inner subtle evergreen dashed frame
  ctx.setLineDash([14, 10]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#6FA789';
  drawRoundedRect(ctx, pad + 26, pad + 26, cardW - 52, cardH - 52, 36);
  ctx.stroke();
  ctx.setLineDash([]);

  // Top festive banner
  const bannerH = 310;
  ctx.save();
  drawRoundedRect(ctx, pad, pad, cardW, cardH, 48);
  ctx.clip();
  ctx.fillStyle = '#D65A69';
  ctx.fillRect(pad, pad, cardW, bannerH);
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFE9C7';
  ctx.font = '700 32px sans-serif';
  ctx.fillText('BARNHEM · กิจกรรมสะสมสิทธิ์สอยดาวประจำเดือน', A4_W / 2, pad + 90);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 64px sans-serif';
  ctx.fillText('⭐ พี่หมีสอยดาว BARNHEM', A4_W / 2, pad + 185);

  ctx.fillStyle = '#FFF5F2';
  ctx.font = '700 32px sans-serif';
  ctx.fillText(
    `เปิดรอบสอยดาว: ${monthlyDateLabel} · เวลา 09:00 – 20:30 น.`,
    A4_W / 2,
    pad + 258
  );

  // QR frame
  const qrSize = 860;
  const qrImg = await loadQrImage(starGameUrl, qrSize, '#4A2E20');
  const qrX = (A4_W - qrSize) / 2;
  const qrY = pad + bannerH + 100;
  const qrPad = 42;

  ctx.fillStyle = '#FFFBF4';
  drawRoundedRect(
    ctx,
    qrX - qrPad,
    qrY - qrPad,
    qrSize + qrPad * 2,
    qrSize + qrPad * 2,
    38
  );
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = '#EAB865';
  drawRoundedRect(
    ctx,
    qrX - qrPad,
    qrY - qrPad,
    qrSize + qrPad * 2,
    qrSize + qrPad * 2,
    38
  );
  ctx.stroke();

  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Center Bear Paw emblem
  const cx = A4_W / 2;
  const cy = qrY + qrSize / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, 52, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#D65A69';
  ctx.stroke();
  drawMiniBearPaw(ctx, cx, cy, 2.0, '#D65A69');

  // Rules & Steps below QR
  const infoY = qrY + qrSize + qrPad + 95;
  ctx.fillStyle = '#4A2E20';
  ctx.font = '700 40px sans-serif';
  ctx.fillText('สแกน QR แล้วกรอกรหัส PIN 4 หลักของหนูเพื่อสอยดาว!', A4_W / 2, infoY);

  const boxY = infoY + 54;
  const boxW = cardW - 160;
  const boxX = (A4_W - boxW) / 2;
  ctx.fillStyle = '#F4FBF8';
  drawRoundedRect(ctx, boxX, boxY, boxW, 290, 28);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#B6E4D4';
  drawRoundedRect(ctx, boxX, boxY, boxW, 290, 28);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#287863';
  ctx.font = '700 32px sans-serif';
  ctx.fillText('กติการับสิทธิ์สอยดาวจากพี่หมี:', boxX + 46, boxY + 66);

  ctx.fillStyle = '#4A2E20';
  ctx.font = '600 26px sans-serif';
  ctx.fillText(
    '• ไม่ถูกลงโทษตลอดสัปดาห์ (จ.–อา.) = รับ +1 สิทธิ์ เข้าคลังสิทธิ์สะสมอัตโนมัติ',
    boxX + 46,
    boxY + 130
  );
  ctx.fillText(
    '• สัปดาห์ไหนถูกลงโทษงดบวกเพิ่ม แต่สิทธิ์เดิมที่สะสมไว้ยังอยู่ครบ ไม่ถูกยึดคืน',
    boxX + 46,
    boxY + 188
  );
  ctx.fillText(
    '• สะสมได้กี่สิทธิ์ นำมาสอยดาวในวันเปิดรอบประจำเดือนได้ครบตามสิทธิ์ที่มีเลย!',
    boxX + 46,
    boxY + 246
  );

  // URL pill bar at bottom
  ctx.textAlign = 'center';
  const urlBarY = pad + cardH - 135;
  ctx.fillStyle = '#FFF3E8';
  drawRoundedRect(ctx, boxX, urlBarY, boxW, 74, 20);
  ctx.fill();
  ctx.fillStyle = '#7C5C4C';
  ctx.font = '700 28px monospace';
  ctx.fillText(starGameUrl, A4_W / 2, urlBarY + 47);

  ctx.fillStyle = '#8C6D5D';
  ctx.font = '500 22px sans-serif';
  ctx.fillText(
    'ป้ายประชาสัมพันธ์ขนาด A4 (210 × 297 มม.) · BARNHEM Star-Picking Game',
    A4_W / 2,
    A4_H - 30
  );

  return canvas;
}

export async function exportStarGameQrA4Pdf(
  starGameUrl = 'https://barnhembare-line.vercel.app/?game=star',
  monthlyDateLabel = 'รอบสอยดาวประจำเดือน'
): Promise<void> {
  const canvas = await renderStarGameQrA4Canvas(starGameUrl, monthlyDateLabel);
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const imgData = canvas.toDataURL('image/jpeg', 0.95);
  pdf.addImage(imgData, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  pdf.save('barnhem-monthly-star-game-poster-a4.pdf');
}

export async function exportStarGameQrA4Png(
  starGameUrl = 'https://barnhembare-line.vercel.app/?game=star',
  monthlyDateLabel = 'รอบสอยดาวประจำเดือน'
): Promise<void> {
  const canvas = await renderStarGameQrA4Canvas(starGameUrl, monthlyDateLabel);
  const pngUrl = canvas.toDataURL('image/png');
  const link = document.createElement('a');
  link.href = pngUrl;
  link.download = 'barnhem-monthly-star-game-poster-a4.png';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}


