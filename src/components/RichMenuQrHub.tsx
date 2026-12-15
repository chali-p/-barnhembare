import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Maximize2,
  Printer,
  QrCode,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  A4LayoutMode,
  QrExportItem,
  exportA4PdfFile,
  exportA4PngFiles,
  renderA4QrSheets,
} from '../utils/qrA4Export';
import { BearAvatar, BearPawIcon } from './BearIcons';

const DEFAULT_PRODUCTION_BASE_URL = 'https://barnhembare-line.vercel.app';

type LinkGroup = 'all' | 'public' | 'kids' | 'staff' | 'admin';
type CardTone = 'rose' | 'mint' | 'honey' | 'espresso';

interface RichMenuLinkItem {
  key: string;
  queryPath: string;
  label: string;
  shortDesc: string;
  group: Exclude<LinkGroup, 'all'>;
  groupLabel: string;
  tone: CardTone;
}

const RICH_MENU_LINKS: RichMenuLinkItem[] = [
  {
    key: 'home',
    queryPath: '/',
    label: 'หน้าหลัก BARNHEM (เมนูรวม 6 ช่อง)',
    shortDesc: 'หน้าแรกสำหรับน้องๆ พี่เลี้ยง และลงทะเบียนผู้ใช้ใหม่',
    group: 'public',
    groupLabel: 'ทั่วไป / ผู้เยี่ยมชม',
    tone: 'honey',
  },
  {
    key: 'gallery',
    queryPath: '/?page=gallery',
    label: 'ผลงานและกิจกรรมน้องๆ BARNHEM',
    shortDesc: 'QR สำหรับผู้เยี่ยมชม & ผู้สนับสนุน เข้าดูได้ทันทีไม่ต้องล็อกอิน',
    group: 'public',
    groupLabel: 'ทั่วไป / ผู้เยี่ยมชม',
    tone: 'rose',
  },
  {
    key: 'register',
    queryPath: '/?page=register',
    label: 'ลงทะเบียนผู้ใช้ใหม่',
    shortDesc: 'ตั้งรหัส PIN 4 หลักสำหรับเด็กและทีมงานใหม่',
    group: 'public',
    groupLabel: 'ทั่วไป / ผู้เยี่ยมชม',
    tone: 'honey',
  },
  {
    key: 'star-game',
    queryPath: '/?game=star',
    label: '⭐ พี่หมีสอยดาว BARNHEM',
    shortDesc: 'สแกนดูคลังสิทธิ์สะสม และร่วมสอยดาวลุ้นรางวัลรอบประจำเดือน (09:00–20:30 น.)',
    group: 'kids',
    groupLabel: 'สำหรับเด็ก (Kids)',
    tone: 'rose',
  },
  {
    key: 'kid-checkin',
    queryPath: '/?checkin=kid',
    label: 'เช็กอินกิจวัตรเด็กด่วน (PIN 4 หลัก)',
    shortDesc: 'สแกนป้าย/บัตรห้อยคอแล้วกดรหัส PIN 4 หลัก บันทึกกิจวัตรตามเวลาทันที',
    group: 'kids',
    groupLabel: 'สำหรับเด็ก (Kids)',
    tone: 'rose',
  },
  {
    key: 'morning-checkin',
    queryPath: '/?page=morning-checkin',
    label: 'เช็กอินตื่นเช้า',
    shortDesc: 'เช็กอินวันอาทิตย์ 08:00–08:20 น. (มือถือ/โหมดตื่นนอน)',
    group: 'kids',
    groupLabel: 'สำหรับเด็ก (Kids)',
    tone: 'rose',
  },
  {
    key: 'shopping',
    queryPath: '/?page=shopping',
    label: 'เบิกรายการซื้อของใช้',
    shortDesc: 'สำหรับน้องๆ ส่งคำขอเบิกซื้อของใช้ส่วนตัวและอุปกรณ์เรียน',
    group: 'kids',
    groupLabel: 'สำหรับเด็ก (Kids)',
    tone: 'rose',
  },
  {
    key: 'health',
    queryPath: '/?page=health',
    label: 'อัปเดตข้อมูลสุขภาพประจำเดือน',
    shortDesc: 'บันทึกน้ำหนัก ส่วนสูง ไซส์เสื้อ/รองเท้า และอาการประจำเดือน',
    group: 'kids',
    groupLabel: 'สำหรับเด็ก (Kids)',
    tone: 'rose',
  },
  {
    key: 'attendance',
    queryPath: '/?page=attendance',
    label: 'เข้า-ออกงาน (พี่เลี้ยง)',
    shortDesc: 'สแกนเวลาเข้างาน ออกงาน กะ A/B/C/D และไนท์วอช',
    group: 'staff',
    groupLabel: 'พี่เลี้ยง & คนขับรถ',
    tone: 'mint',
  },
  {
    key: 'leave',
    queryPath: '/?page=leave',
    label: 'แจ้งลางานล่วงหน้า',
    shortDesc: 'ยื่นลาพักผ่อน ลาป่วย แลกกะ และดูปฏิทินวันลา',
    group: 'staff',
    groupLabel: 'พี่เลี้ยง & คนขับรถ',
    tone: 'mint',
  },
  {
    key: 'driver',
    queryPath: '/?page=driver',
    label: 'เช็คสถานะคนขับรถ (KOOK & KIK)',
    shortDesc: 'ดูสถานะสด ปฏิทินวันว่าง/ไม่ว่าง (1 เดือน) และกระปุกดาว OT',
    group: 'staff',
    groupLabel: 'พี่เลี้ยง & คนขับรถ',
    tone: 'mint',
  },
  {
    key: 'leave-approve',
    queryPath: '/?page=leave-approve',
    label: 'ดูแจ้งลางาน & อนุมัติวันลา (ผู้จัดการ)',
    shortDesc: 'เปิดหน้าอนุมัติวันลาของผู้จัดการผ่าน LINE Rich Menu ทันที',
    group: 'admin',
    groupLabel: 'ผู้จัดการ & ผู้ดูแล',
    tone: 'mint',
  },
  {
    key: 'settings',
    queryPath: '/?page=settings',
    label: 'ตั้งค่าปุ่มคำสั่งเด็ก & สรุปข้อมูล',
    shortDesc: 'หน้าผู้สร้าง/ผู้ดูแล สำหรับตั้งค่าธีม รายงาน CSV และ QR Code',
    group: 'admin',
    groupLabel: 'ผู้จัดการ & ผู้ดูแล',
    tone: 'espresso',
  },
  {
    key: 'quick-qa',
    queryPath: '/?page=quick-qa',
    label: 'ถามตอบอัตโนมัติ (น้องหมี BARNHEM)',
    shortDesc: 'ถาม-ตอบข้อมูลสดจากฐานข้อมูลแบบแชทอัตโนมัติ',
    group: 'admin',
    groupLabel: 'ผู้จัดการ & ผู้ดูแล',
    tone: 'honey',
  },
];

const TONE_PALETTE: Record<
  CardTone,
  {
    cardBg: string;
    cardBorder: string;
    headerBg: string;
    accent: string;
    textAccent: string;
    qrDark: string;
  }
> = {
  rose: {
    cardBg: 'bg-[#FFF8F9]',
    cardBorder: 'border-[#F2CFD6]',
    headerBg: 'bg-[#FCE8EB]',
    accent: '#D65A69',
    textAccent: 'text-[#8F2835]',
    qrDark: '#4A2E20',
  },
  mint: {
    cardBg: 'bg-[#F4FBF8]',
    cardBorder: 'border-[#B6E4D4]',
    headerBg: 'bg-[#E3F3EE]',
    accent: '#388575',
    textAccent: 'text-[#1F5A4F]',
    qrDark: '#1F4B42',
  },
  honey: {
    cardBg: 'bg-[#FFFBF2]',
    cardBorder: 'border-[#F0D395]',
    headerBg: 'bg-[#FEF3D8]',
    accent: '#D98A36',
    textAccent: 'text-[#8F5310]',
    qrDark: '#4A2E20',
  },
  espresso: {
    cardBg: 'bg-[#FFF9F2]',
    cardBorder: 'border-[#DFC4AE]',
    headerBg: 'bg-[#F4E7DA]',
    accent: '#4A2E20',
    textAccent: 'text-[#4A2E20]',
    qrDark: '#4A2E20',
  },
};

function normalizeBaseUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (!trimmed) return DEFAULT_PRODUCTION_BASE_URL;
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`;
  }
  return trimmed;
}

function buildFullUrl(baseUrl: string, queryPath: string): string {
  const cleanBase = normalizeBaseUrl(baseUrl);
  return `${cleanBase}${queryPath}`;
}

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

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (current && ctx.measureText(candidate).width > maxWidth) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  }
  if (current) lines.push(current);
  return lines;
}

async function generateBrandedQrPosterPng(
  item: RichMenuLinkItem,
  fullUrl: string
): Promise<string> {
  const palette = TONE_PALETTE[item.tone];
  const canvas = document.createElement('canvas');
  canvas.width = 760;
  canvas.height = 980;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการสร้างภาพ QR Code');
  }

  // Outer warm cream backdrop
  ctx.fillStyle = '#FFF9F2';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Decorative pastel corner circles
  ctx.save();
  ctx.globalAlpha = 0.22;
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.arc(85, 90, 120, 0, Math.PI * 2);
  ctx.arc(690, 900, 140, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Main white rounded poster card
  const cardX = 44;
  const cardY = 44;
  const cardW = canvas.width - 88;
  const cardH = canvas.height - 88;

  ctx.save();
  ctx.shadowColor = 'rgba(74, 46, 32, 0.12)';
  ctx.shadowBlur = 26;
  ctx.shadowOffsetY = 10;
  ctx.fillStyle = '#FFFFFF';
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.fill();
  ctx.restore();

  ctx.lineWidth = 4;
  ctx.strokeStyle = palette.accent;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 36);
  ctx.stroke();

  // Top Accent Header Band inside Card
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, 196, 34);
  ctx.clip();
  ctx.fillStyle = palette.accent;
  ctx.fillRect(cardX, cardY, cardW, 196);
  ctx.restore();

  // Square off bottom of header band cleanly
  ctx.fillStyle = palette.accent;
  ctx.fillRect(cardX + 2, cardY + 150, cardW - 4, 46);

  // Header Subtitle
  ctx.fillStyle = '#FFF9F2';
  ctx.textAlign = 'center';
  ctx.font = '700 22px sans-serif';
  ctx.fillText('BARNHEM FOUNDATION · LINE & QR', canvas.width / 2, cardY + 58);

  // Header Title (wraps cleanly if long)
  ctx.font = '700 32px sans-serif';
  const titleLines = wrapCanvasText(ctx, item.label, cardW - 64).slice(0, 2);
  const startTitleY = titleLines.length === 1 ? cardY + 122 : cardY + 106;
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, canvas.width / 2, startTitleY + idx * 40);
  });

  // Short Description
  ctx.fillStyle = '#6B4E3D';
  ctx.font = '500 21px sans-serif';
  const descLines = wrapCanvasText(ctx, item.shortDesc, cardW - 84).slice(0, 2);
  descLines.forEach((line, idx) => {
    ctx.fillText(line, canvas.width / 2, cardY + 242 + idx * 30);
  });

  // High-contrast QR container frame
  const qrBoxSize = 448;
  const qrBoxX = (canvas.width - qrBoxSize) / 2;
  const qrBoxY = cardY + 305;

  ctx.fillStyle = '#FFFDF9';
  drawRoundedRect(ctx, qrBoxX - 18, qrBoxY - 18, qrBoxSize + 36, qrBoxSize + 36, 28);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#EAD5C3';
  drawRoundedRect(ctx, qrBoxX - 18, qrBoxY - 18, qrBoxSize + 36, qrBoxSize + 36, 28);
  ctx.stroke();

  // Generate QR Data URL at high resolution
  const qrDataUrl = await QRCode.toDataURL(fullUrl, {
    width: qrBoxSize,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: palette.qrDark,
      light: '#FFFFFF',
    },
  });

  const qrImg = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('ไม่สามารถสร้างรูปภาพ QR ได้'));
    img.src = qrDataUrl;
  });

  ctx.drawImage(qrImg, qrBoxX, qrBoxY, qrBoxSize, qrBoxSize);

  // Small cute centered bear-paw stamp within safe error-correction zone (<13%)
  const cx = canvas.width / 2;
  const cy = qrBoxY + qrBoxSize / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(cx, cy, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = palette.accent;
  ctx.stroke();

  // Draw mini bear paw inside center circle
  ctx.fillStyle = palette.accent;
  ctx.beginPath();
  ctx.ellipse(cx, cy + 5, 11, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx - 10, cy - 6, 3.6, 0, Math.PI * 2);
  ctx.arc(cx, cy - 10, 3.8, 0, Math.PI * 2);
  ctx.arc(cx + 10, cy - 6, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Bottom Scan CTA + Full URL
  ctx.fillStyle = '#4A2E20';
  ctx.font = '700 22px sans-serif';
  ctx.fillText(
    'สแกนด้วยกล้องมือถือ หรือ LINE QR Code',
    canvas.width / 2,
    qrBoxY + qrBoxSize + 64
  );

  ctx.fillStyle = '#FFF3E8';
  drawRoundedRect(ctx, cardX + 36, cardY + cardH - 86, cardW - 72, 48, 14);
  ctx.fill();
  ctx.fillStyle = '#7C5C4C';
  ctx.font = '600 18px monospace';
  const displayUrl =
    fullUrl.length > 52 ? `${fullUrl.slice(0, 49)}...` : fullUrl;
  ctx.fillText(displayUrl, canvas.width / 2, cardY + cardH - 56);

  return canvas.toDataURL('image/png');
}

export function RichMenuQrHub() {
  const [baseUrlInput, setBaseUrlInput] = useState(DEFAULT_PRODUCTION_BASE_URL);
  const [groupFilter, setGroupFilter] = useState<LinkGroup>('all');
  const [qrMap, setQrMap] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState('');
  const [copiedAll, setCopiedAll] = useState(false);
  const [downloadingKey, setDownloadingKey] = useState('');
  const [previewItem, setPreviewItem] = useState<RichMenuLinkItem | null>(null);
  const [showPlainList, setShowPlainList] = useState(false);

  // A4 Print & Export Studio state
  const [a4ModalOpen, setA4ModalOpen] = useState(false);
  const [a4Layout, setA4Layout] = useState<A4LayoutMode>('4-up');
  const [a4SelectedKeys, setA4SelectedKeys] = useState<string[]>(() =>
    RICH_MENU_LINKS.map((l) => l.key)
  );
  const [a4PreviewUrls, setA4PreviewUrls] = useState<string[]>([]);
  const [a4PreviewPage, setA4PreviewPage] = useState(0);
  const [a4RenderingPreview, setA4RenderingPreview] = useState(false);
  const [a4Exporting, setA4Exporting] = useState<'pdf' | 'png' | ''>('');
  const [a4Notice, setA4Notice] = useState('');

  const activeBaseUrl = useMemo(
    () => normalizeBaseUrl(baseUrlInput),
    [baseUrlInput]
  );

  const filteredLinks = useMemo(() => {
    if (groupFilter === 'all') return RICH_MENU_LINKS;
    return RICH_MENU_LINKS.filter((l) => l.group === groupFilter);
  }, [groupFilter]);

  const a4ExportItems = useMemo<QrExportItem[]>(() => {
    return RICH_MENU_LINKS.filter((l) => a4SelectedKeys.includes(l.key)).map(
      (l) => ({
        key: l.key,
        queryPath: l.queryPath,
        label: l.label,
        shortDesc: l.shortDesc,
        groupLabel: l.groupLabel,
        tone: l.tone,
        fullUrl: buildFullUrl(activeBaseUrl, l.queryPath),
      })
    );
  }, [a4SelectedKeys, activeBaseUrl]);

  useEffect(() => {
    if (!a4ModalOpen) return;
    if (a4ExportItems.length === 0) {
      setA4PreviewUrls([]);
      return;
    }
    let cancelled = false;
    setA4RenderingPreview(true);
    void renderA4QrSheets({
      items: a4ExportItems,
      layout: a4Layout,
      baseUrl: activeBaseUrl,
    })
      .then((canvases) => {
        if (cancelled) return;
        const urls = canvases.map((c) => c.toDataURL('image/jpeg', 0.85));
        setA4PreviewUrls(urls);
        setA4PreviewPage((prev) =>
          Math.min(prev, Math.max(0, urls.length - 1))
        );
      })
      .catch((err) => {
        console.error('A4 preview render error:', err);
      })
      .finally(() => {
        if (!cancelled) setA4RenderingPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [a4ModalOpen, a4ExportItems, a4Layout, activeBaseUrl]);

  useEffect(() => {
    let cancelled = false;
    const generateAll = async () => {
      const nextMap: Record<string, string> = {};
      await Promise.all(
        RICH_MENU_LINKS.map(async (item) => {
          const url = buildFullUrl(activeBaseUrl, item.queryPath);
          const palette = TONE_PALETTE[item.tone];
          try {
            const dataUrl = await QRCode.toDataURL(url, {
              width: 300,
              margin: 2,
              errorCorrectionLevel: 'H',
              color: {
                dark: palette.qrDark,
                light: '#FFFFFF',
              },
            });
            nextMap[item.key] = dataUrl;
          } catch (err) {
            console.error('QR generation error for', item.key, err);
          }
        })
      );
      if (!cancelled) {
        setQrMap(nextMap);
      }
    };
    void generateAll();
    return () => {
      cancelled = true;
    };
  }, [activeBaseUrl]);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (key === '__all__') {
        setCopiedAll(true);
        setTimeout(() => setCopiedAll(false), 2000);
      } else {
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(''), 1800);
      }
      return;
    } catch {
      // Fallback
    }
    try {
      const el = document.createElement('textarea');
      el.value = text;
      el.style.position = 'fixed';
      el.style.left = '-9999px';
      document.body.appendChild(el);
      el.focus();
      el.select();
      if (document.execCommand('copy')) {
        if (key === '__all__') {
          setCopiedAll(true);
          setTimeout(() => setCopiedAll(false), 2000);
        } else {
          setCopiedKey(key);
          setTimeout(() => setCopiedKey(''), 1800);
        }
      }
      document.body.removeChild(el);
    } catch {
      // Ignore copy errors
    }
  };

  const handleCopyAllLinks = () => {
    const lines = RICH_MENU_LINKS.map(
      (item, idx) =>
        `${idx + 1}. ${item.label}\n${buildFullUrl(activeBaseUrl, item.queryPath)}`
    ).join('\n\n');
    void copyText(lines, '__all__');
  };

  const handleDownloadPoster = async (item: RichMenuLinkItem) => {
    setDownloadingKey(item.key);
    try {
      const fullUrl = buildFullUrl(activeBaseUrl, item.queryPath);
      const pngUrl = await generateBrandedQrPosterPng(item, fullUrl);
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download = `barnhem-qr-${item.key}.png`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('Failed to download QR poster:', err);
    } finally {
      setDownloadingKey('');
    }
  };

  const currentWindowOrigin =
    typeof window !== 'undefined' ? window.location.origin : '';

  return (
    <section
      id="rich-menu-qr-hub"
      className="rounded-3xl bg-white border-2 border-[#EDD8C7] p-5 sm:p-6 shadow-sm space-y-5"
    >
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#FCE8EB] border border-[#F2CFD6] text-[#D65A69] flex items-center justify-center shrink-0">
            <QrCode className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-[#4A2E20] font-display">
              ศูนย์รวมลิงก์ LINE Rich Menu &amp; ออกแบบคิวอาร์โค้ด BARNHEM
            </h2>
            <p className="text-xs sm:text-sm text-[#7C5C4C] mt-0.5">
              รวมทุกลิงก์ปลายทางพร้อม QR Code ดีไซน์พาสเทลพร้อมป้ายชื่อ ดาวน์โหลดเป็นภาพ PNG นำไปแปะบอร์ดหรือใส่ LINE Rich Menu ได้ทันที
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setA4Notice('');
              setA4ModalOpen(true);
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D65A69] text-white text-xs sm:text-sm font-bold hover:bg-[#C24A59] inline-flex items-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
          >
            <Printer className="w-4 h-4" />
            <span>ส่งออกขนาด A4 (สำหรับปริ้น)</span>
          </button>
          <button
            type="button"
            onClick={() => setShowPlainList((v) => !v)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] text-xs font-bold text-[#4A2E20] hover:bg-[#FFF3E8] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-4 h-4 text-[#D98A36]" />
            <span>{showPlainList ? 'ซ่อนตารางรวมลิงก์' : 'ดูตารางรวมทุกลิงก์'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyAllLinks}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#388575] text-white text-xs sm:text-sm font-bold hover:bg-[#2E7062] inline-flex items-center gap-1.5 active:scale-[0.98] transition-all cursor-pointer shadow-xs"
          >
            {copiedAll ? (
              <>
                <Check className="w-4 h-4" />
                <span>คัดลอกครบทั้ง {RICH_MENU_LINKS.length} ลิงก์แล้ว!</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                <span>คัดลอกรวมทั้ง {RICH_MENU_LINKS.length} ลิงก์</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Hosting Base URL Bar */}
      <div className="rounded-2xl bg-[#FFF9F2] border-2 border-[#EAD5C3] p-4 space-y-2.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label
            htmlFor="rich-menu-base-url"
            className="text-xs sm:text-sm font-bold text-[#4A2E20] inline-flex items-center gap-1.5"
          >
            <Globe className="w-4 h-4 text-[#388575]" />
            <span>โฮสติ้งปลายทางสำหรับสร้างลิงก์ &amp; QR Code ทั้งหมด</span>
          </label>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setBaseUrlInput(DEFAULT_PRODUCTION_BASE_URL)}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                activeBaseUrl === DEFAULT_PRODUCTION_BASE_URL
                  ? 'bg-[#388575] border-[#388575] text-white'
                  : 'bg-white border-[#EAD5C3] text-[#5C3A21] hover:bg-[#FFF3E8]'
              }`}
            >
              ใช้โฮสต์จริง (barnhembare-line.vercel.app)
            </button>
            {currentWindowOrigin &&
              currentWindowOrigin !== DEFAULT_PRODUCTION_BASE_URL && (
                <button
                  type="button"
                  onClick={() => setBaseUrlInput(currentWindowOrigin)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                    activeBaseUrl === normalizeBaseUrl(currentWindowOrigin)
                      ? 'bg-[#4A2E20] border-[#4A2E20] text-white'
                      : 'bg-white border-[#EAD5C3] text-[#5C3A21] hover:bg-[#FFF3E8]'
                  }`}
                >
                  ใช้โดเมนทดสอบปัจจุบัน
                </button>
              )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <input
            id="rich-menu-base-url"
            type="url"
            value={baseUrlInput}
            onChange={(e) => setBaseUrlInput(e.target.value)}
            placeholder="https://barnhembare-line.vercel.app"
            className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-white border border-[#DFC4AE] px-3.5 py-2 text-xs sm:text-sm font-mono text-[#4A2E20] focus:outline-none focus:border-[#388575]"
          />
          {activeBaseUrl !== DEFAULT_PRODUCTION_BASE_URL && (
            <button
              type="button"
              onClick={() => setBaseUrlInput(DEFAULT_PRODUCTION_BASE_URL)}
              title="รีเซ็ตกลับเป็น https://barnhembare-line.vercel.app"
              className="shrink-0 min-h-[42px] px-3 rounded-xl bg-white border border-[#EAD5C3] text-xs font-bold text-[#7C5C4C] hover:text-[#4A2E20] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>รีเซ็ต</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Unified Plain Links Summary List */}
      {showPlainList && (
        <div className="rounded-2xl bg-[#FFFDF9] border border-[#EAD5C3] p-4 space-y-2">
          <div className="text-xs font-bold text-[#388575]">
            สรุปลิงก์ทั้งหมด ({RICH_MENU_LINKS.length} ลิงก์ · ปลายทาง {activeBaseUrl})
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {RICH_MENU_LINKS.map((item) => {
              const fullUrl = buildFullUrl(activeBaseUrl, item.queryPath);
              return (
                <div
                  key={`plain-${item.key}`}
                  className="flex items-center justify-between gap-2 rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-[#4A2E20] truncate">
                      {item.label}
                    </div>
                    <div className="text-[11px] font-mono text-[#7C5C4C] truncate">
                      {fullUrl}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(fullUrl, `plain_${item.key}`)}
                    className="shrink-0 px-2.5 py-1.5 rounded-lg bg-white border border-[#DFC4AE] font-semibold text-[#4A2E20] hover:bg-[#FFF3E8] inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedKey === `plain_${item.key}` ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#388575]" />
                        <span>แล้ว</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>คัดลอก</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Group Filter Buttons */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'all', label: `ทั้งหมด (${RICH_MENU_LINKS.length})` },
            { id: 'public', label: 'ทั่วไป / ผู้เยี่ยมชม (3)' },
            { id: 'kids', label: 'สำหรับเด็ก (3)' },
            { id: 'staff', label: 'พี่เลี้ยง & คนขับรถ (3)' },
            { id: 'admin', label: 'ผู้จัดการ & ผู้ดูแล (3)' },
          ] as { id: LinkGroup; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setGroupFilter(tab.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              groupFilter === tab.id
                ? 'bg-[#4A2E20] border-[#4A2E20] text-white shadow-xs'
                : 'bg-[#FFF9F2] border-[#EAD5C3] text-[#5C3A21] hover:bg-[#FFF3E8]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Branded QR Code Cards Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {filteredLinks.map((item) => {
          const fullUrl = buildFullUrl(activeBaseUrl, item.queryPath);
          const palette = TONE_PALETTE[item.tone];
          const qrDataUrl = qrMap[item.key];

          return (
            <article
              key={item.key}
              className={`rounded-3xl border-2 ${palette.cardBorder} ${palette.cardBg} overflow-hidden flex flex-col shadow-2xs`}
            >
              {/* Pastel Header Strip */}
              <div
                className={`${palette.headerBg} px-4 py-3 border-b ${palette.cardBorder} space-y-0.5`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[11px] font-bold tracking-wide ${palette.textAccent}`}
                  >
                    {item.groupLabel}
                  </span>
                  <BearPawIcon
                    className={`w-4 h-4 shrink-0 ${palette.textAccent}`}
                  />
                </div>
                <h3 className="text-sm sm:text-base font-bold text-[#4A2E20] font-display leading-snug">
                  {item.label}
                </h3>
              </div>

              {/* QR Preview Frame */}
              <div className="p-4 flex-1 flex flex-col items-center text-center space-y-3">
                <button
                  type="button"
                  onClick={() => setPreviewItem(item)}
                  aria-label={`ขยายดู QR Code: ${item.label}`}
                  className="group relative rounded-2xl bg-white border-2 border-[#EAD5C3] p-3 shadow-2xs hover:border-[#D65A69] transition-all cursor-pointer"
                >
                  {qrDataUrl ? (
                    <div className="relative w-40 h-40">
                      <img
                        src={qrDataUrl}
                        alt={`QR Code สำหรับ ${item.label}`}
                        className="w-full h-full object-contain block"
                      />
                      {/* Mini center bear-paw seal inside safe QR H-level center */}
                      <div
                        className="absolute inset-0 flex items-center justify-center pointer-events-none"
                        aria-hidden="true"
                      >
                        <div className="w-7 h-7 rounded-full bg-white border border-[#EAD5C3] flex items-center justify-center shadow-2xs">
                          <BearPawIcon
                            className={`w-4 h-4 ${palette.textAccent}`}
                          />
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="w-40 h-40 flex items-center justify-center text-xs text-[#7C5C4C]">
                      กำลังสร้าง QR...
                    </div>
                  )}
                  <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-[#7C5C4C] group-hover:text-[#D65A69]">
                    <Maximize2 className="w-3 h-3" />
                    <span>แตะเพื่อขยายเต็มจอ</span>
                  </span>
                </button>

                <p className="text-xs text-[#5C3A21] leading-relaxed">
                  {item.shortDesc}
                </p>

                <div className="w-full rounded-xl bg-white border border-[#EAD5C3] px-2.5 py-1.5 text-[11px] font-mono text-[#7C5C4C] break-all">
                  {fullUrl}
                </div>

                {/* Card Actions */}
                <div className="w-full grid grid-cols-2 gap-2 pt-1 mt-auto">
                  <button
                    type="button"
                    onClick={() => void copyText(fullUrl, item.key)}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white border border-[#DFC4AE] text-xs font-bold text-[#4A2E20] hover:bg-[#FFF3E8] inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    {copiedKey === item.key ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#388575]" />
                        <span>คัดลอกแล้ว</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>คัดลอกลิงก์</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    disabled={downloadingKey === item.key}
                    onClick={() => void handleDownloadPoster(item)}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#4A2E20] text-white text-xs font-bold hover:bg-[#3A2318] inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {downloadingKey === item.key ? 'กำลังโหลด...' : 'โหลด QR'}
                    </span>
                  </button>
                </div>

                <div className="w-full grid grid-cols-2 gap-2">
                  <a
                    href={fullUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[34px] px-2.5 py-1 rounded-xl bg-white/80 border border-[#EAD5C3] text-[11px] font-bold text-[#388575] hover:bg-[#E3F3EE] inline-flex items-center justify-center gap-1 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>เปิดทดสอบ</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setA4SelectedKeys([item.key]);
                      setA4Layout('1-up');
                      setA4PreviewPage(0);
                      setA4Notice('');
                      setA4ModalOpen(true);
                    }}
                    className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#FCE8EB] border border-[#F2CFD6] text-[11px] font-bold text-[#8F2835] hover:bg-[#FAD6DC] inline-flex items-center justify-center gap-1 transition-colors cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>ปริ้น A4 หน้านี้</span>
                  </button>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Fullscreen Scannable QR Preview Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewItem.label}
          onClick={() => setPreviewItem(null)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-[#FFFDF9] border-2 border-[#EDD8C7] p-5 sm:p-6 shadow-2xl space-y-4 text-center"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-left">
                <BearAvatar className="w-9 h-9 shrink-0" />
                <div>
                  <div className="text-[11px] font-bold text-[#388575]">
                    {previewItem.groupLabel}
                  </div>
                  <h3 className="text-base font-bold text-[#4A2E20] font-display leading-snug">
                    {previewItem.label}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="ปิดหน้าต่าง QR Code"
                className="w-9 h-9 rounded-xl bg-[#FFF3E8] text-[#7C5C4C] flex items-center justify-center hover:bg-[#FFE8D6] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {qrMap[previewItem.key] && (
              <div className="mx-auto w-fit rounded-2xl bg-white border-2 border-[#EAD5C3] p-4 shadow-xs relative">
                <img
                  src={qrMap[previewItem.key]}
                  alt={previewItem.label}
                  className="w-60 h-60 object-contain block"
                />
                <div
                  className="absolute inset-0 flex items-center justify-center pointer-events-none"
                  aria-hidden="true"
                >
                  <div className="w-9 h-9 rounded-full bg-white border border-[#EAD5C3] flex items-center justify-center shadow-xs">
                    <BearPawIcon className="w-5 h-5 text-[#D65A69]" />
                  </div>
                </div>
              </div>
            )}

            <p className="text-xs text-[#5C3A21]">{previewItem.shortDesc}</p>

            <div className="rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 py-2 text-[11px] font-mono text-[#7C5C4C] break-all">
              {buildFullUrl(activeBaseUrl, previewItem.queryPath)}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  void copyText(
                    buildFullUrl(activeBaseUrl, previewItem.queryPath),
                    `modal_${previewItem.key}`
                  )
                }
                className="flex-1 min-h-[42px] rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-xs font-bold text-[#4A2E20] inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedKey === `modal_${previewItem.key}` ? (
                  <>
                    <Check className="w-4 h-4 text-[#388575]" />
                    <span>คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4" />
                    <span>คัดลอกลิงก์</span>
                  </>
                )}
              </button>
              <button
                type="button"
                disabled={downloadingKey === previewItem.key}
                onClick={() => void handleDownloadPoster(previewItem)}
                className="flex-1 min-h-[42px] rounded-xl bg-[#388575] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#2E7062] cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>ดาวน์โหลด PNG</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A4 Print & Export Studio Modal */}
      {a4ModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="a4-export-title"
          onClick={() => {
            if (!a4Exporting) setA4ModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl my-auto rounded-3xl bg-[#FFFDF9] border-2 border-[#EDD8C7] p-5 sm:p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#FCE8EB] border border-[#F2CFD6] text-[#D65A69] flex items-center justify-center shrink-0">
                  <Printer className="w-5 h-5" />
                </div>
                <div>
                  <h3
                    id="a4-export-title"
                    className="text-lg font-bold text-[#4A2E20] font-display"
                  >
                    ส่งออก QR Code ขนาดกระดาษ A4 สำหรับปริ้น
                  </h3>
                  <p className="text-xs text-[#7C5C4C]">
                    ขนาดมาตรฐาน A4 (210 × 297 มม.) ความละเอียดสูง พร้อมเส้นประรอยตัดและป้ายชื่อ BARNHEM
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={Boolean(a4Exporting)}
                onClick={() => setA4ModalOpen(false)}
                aria-label="ปิดหน้าต่างส่งออก A4"
                className="w-9 h-9 rounded-xl bg-[#FFF3E8] text-[#7C5C4C] flex items-center justify-center hover:bg-[#FFE8D6] shrink-0 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Left Controls: Layout + Item Checkboxes */}
              <div className="lg:col-span-6 space-y-4">
                <div className="space-y-2">
                  <div className="text-xs font-bold text-[#4A2E20]">
                    1. เลือกการจัดวางต่อ 1 แผ่น A4
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        {
                          id: '1-up',
                          title: '1 การ์ด / หน้า',
                          sub: 'โปสเตอร์ใหญ่',
                        },
                        {
                          id: '4-up',
                          title: '4 การ์ด / หน้า',
                          sub: '2×2 ตัดแบ่งได้',
                        },
                        {
                          id: '6-up',
                          title: '6 การ์ด / หน้า',
                          sub: '2×3 ประหยัด',
                        },
                      ] as { id: A4LayoutMode; title: string; sub: string }[]
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setA4Layout(opt.id);
                          setA4PreviewPage(0);
                        }}
                        className={`p-2.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                          a4Layout === opt.id
                            ? 'bg-[#FCE8EB] border-[#D65A69] text-[#8F2835]'
                            : 'bg-white border-[#EAD5C3] text-[#4A2E20] hover:bg-[#FFF9F2]'
                        }`}
                      >
                        <div className="text-xs font-bold">{opt.title}</div>
                        <div className="text-[11px] opacity-80">{opt.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#4A2E20]">
                      2. เลือกเมนูที่จะพิมพ์ ({a4SelectedKeys.length}/{RICH_MENU_LINKS.length})
                    </span>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setA4SelectedKeys(RICH_MENU_LINKS.map((l) => l.key));
                          setA4PreviewPage(0);
                        }}
                        className="px-2 py-1 rounded-lg bg-[#FFF3E8] border border-[#EAD5C3] text-[11px] font-bold text-[#4A2E20] cursor-pointer"
                      >
                        ทั้งหมด
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setA4SelectedKeys(
                            RICH_MENU_LINKS.filter((l) => l.group === 'public').map(
                              (l) => l.key
                            )
                          );
                          setA4PreviewPage(0);
                        }}
                        className="px-2 py-1 rounded-lg bg-[#FFF3E8] border border-[#EAD5C3] text-[11px] font-bold text-[#4A2E20] cursor-pointer"
                      >
                        ผู้เยี่ยมชม
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setA4SelectedKeys(
                            RICH_MENU_LINKS.filter((l) => l.group === 'kids').map(
                              (l) => l.key
                            )
                          );
                          setA4PreviewPage(0);
                        }}
                        className="px-2 py-1 rounded-lg bg-[#FFF3E8] border border-[#EAD5C3] text-[11px] font-bold text-[#4A2E20] cursor-pointer"
                      >
                        เด็กๆ
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setA4SelectedKeys(
                            RICH_MENU_LINKS.filter((l) => l.group === 'staff').map(
                              (l) => l.key
                            )
                          );
                          setA4PreviewPage(0);
                        }}
                        className="px-2 py-1 rounded-lg bg-[#FFF3E8] border border-[#EAD5C3] text-[11px] font-bold text-[#4A2E20] cursor-pointer"
                      >
                        พี่เลี้ยง/รถ
                      </button>
                      <button
                        type="button"
                        onClick={() => setA4SelectedKeys([])}
                        className="px-2 py-1 rounded-lg bg-white border border-[#EAD5C3] text-[11px] font-semibold text-[#7C5C4C] cursor-pointer"
                      >
                        ล้าง
                      </button>
                    </div>
                  </div>

                  <div className="max-h-60 overflow-y-auto rounded-2xl bg-white border border-[#EAD5C3] p-2.5 space-y-1.5">
                    {RICH_MENU_LINKS.map((item) => {
                      const checked = a4SelectedKeys.includes(item.key);
                      return (
                        <label
                          key={`chk-${item.key}`}
                          className={`flex items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs cursor-pointer transition-colors ${
                            checked ? 'bg-[#FFF9F2]' : 'hover:bg-[#FFFDF9]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setA4PreviewPage(0);
                              setA4SelectedKeys((prev) =>
                                prev.includes(item.key)
                                  ? prev.filter((k) => k !== item.key)
                                  : [...prev, item.key]
                              );
                            }}
                            className="w-4 h-4 accent-[#D65A69] rounded shrink-0"
                          />
                          <span className="font-bold text-[#4A2E20] flex-1 truncate">
                            {item.label}
                          </span>
                          <span className="text-[11px] text-[#7C5C4C] shrink-0">
                            {item.groupLabel}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </div>

                {a4Notice && (
                  <div className="rounded-xl bg-[#E3F3EE] border border-[#A7DACD] px-3 py-2 text-xs font-bold text-[#1F5A4F]">
                    {a4Notice}
                  </div>
                )}

                {/* Export Buttons */}
                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    disabled={a4ExportItems.length === 0 || Boolean(a4Exporting)}
                    onClick={async () => {
                      setA4Exporting('pdf');
                      setA4Notice('');
                      try {
                        await exportA4PdfFile({
                          items: a4ExportItems,
                          layout: a4Layout,
                          baseUrl: activeBaseUrl,
                        });
                        setA4Notice(
                          `สร้างไฟล์ PDF ขนาด A4 (${a4PreviewUrls.length} หน้า) เรียบร้อยแล้วค่ะ`
                        );
                      } catch (err) {
                        console.error('Export A4 PDF error:', err);
                      } finally {
                        setA4Exporting('');
                      }
                    }}
                    className="w-full min-h-[48px] rounded-2xl bg-[#D65A69] text-white text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#C24A59] active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer shadow-xs"
                  >
                    <FileText className="w-4 h-4" />
                    <span>
                      {a4Exporting === 'pdf'
                        ? 'กำลังสร้างไฟล์ PDF ขนาด A4...'
                        : `ดาวน์โหลด PDF ขนาด A4 (${a4PreviewUrls.length || 0} หน้า พร้อมปริ้น)`}
                    </span>
                  </button>

                  <button
                    type="button"
                    disabled={a4ExportItems.length === 0 || Boolean(a4Exporting)}
                    onClick={async () => {
                      setA4Exporting('png');
                      setA4Notice('');
                      try {
                        const total = await exportA4PngFiles({
                          items: a4ExportItems,
                          layout: a4Layout,
                          baseUrl: activeBaseUrl,
                        });
                        setA4Notice(
                          `ดาวน์โหลดภาพขนาด A4 (PNG) ทั้งหมด ${total} หน้าแล้วค่ะ`
                        );
                      } catch (err) {
                        console.error('Export A4 PNG error:', err);
                      } finally {
                        setA4Exporting('');
                      }
                    }}
                    className="w-full min-h-[44px] rounded-2xl bg-[#388575] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#2E7062] active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {a4Exporting === 'png'
                        ? 'กำลังสร้างภาพ A4...'
                        : 'ดาวน์โหลดภาพขนาด A4 (PNG แยกหน้า)'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Right: Live A4 Paper Sheet Preview */}
              <div className="lg:col-span-6 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#4A2E20]">
                    ตัวอย่างกระดาษ A4 (210 × 297 มม.)
                  </span>
                  {a4PreviewUrls.length > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={a4PreviewPage === 0}
                        onClick={() =>
                          setA4PreviewPage((p) => Math.max(0, p - 1))
                        }
                        aria-label="หน้าก่อนหน้า"
                        className="w-8 h-8 rounded-lg bg-white border border-[#EAD5C3] flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="text-xs font-bold text-[#5C3A21] px-1">
                        หน้า {a4PreviewPage + 1} / {a4PreviewUrls.length}
                      </span>
                      <button
                        type="button"
                        disabled={a4PreviewPage >= a4PreviewUrls.length - 1}
                        onClick={() =>
                          setA4PreviewPage((p) =>
                            Math.min(a4PreviewUrls.length - 1, p + 1)
                          )
                        }
                        aria-label="หน้าถัดไป"
                        className="w-8 h-8 rounded-lg bg-white border border-[#EAD5C3] flex items-center justify-center disabled:opacity-40 cursor-pointer"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="mx-auto max-w-[360px] aspect-[210/297] rounded-2xl bg-white border-2 border-[#EAD5C3] shadow-md overflow-hidden flex items-center justify-center">
                  {a4ExportItems.length === 0 ? (
                    <p className="text-xs text-[#7C5C4C] px-6 text-center">
                      กรุณาเลือกรายการ QR Code อย่างน้อย 1 รายการเพื่อดูตัวอย่างหน้ากระดาษ A4
                    </p>
                  ) : a4RenderingPreview && a4PreviewUrls.length === 0 ? (
                    <p className="text-xs text-[#7C5C4C]">
                      กำลังจัดวางหน้ากระดาษ A4...
                    </p>
                  ) : a4PreviewUrls[a4PreviewPage] ? (
                    <img
                      src={a4PreviewUrls[a4PreviewPage]}
                      alt={`ตัวอย่างหน้ากระดาษ A4 หน้า ${a4PreviewPage + 1}`}
                      className="w-full h-full object-contain block"
                    />
                  ) : null}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
