import { jsPDF } from 'jspdf';
import {
  BUILT_IN_KIDS,
  RoutineButtonConfig,
  RoutineMode,
} from '../types';
import {
  ROUTINE_MODE_LABELS,
  ROUTINE_VERIFICATION_SHORT_LABELS,
  THAI_DAY_SHORT,
} from './routineEngine';

export type RoutineSummaryFilter = 'all' | RoutineMode | 'suea_special';

export interface RoutineSummarySection {
  id: string;
  title: string;
  accentHex: string;
  softHex: string;
  buttons: RoutineButtonConfig[];
}

export function formatDaysOfWeekThai(daysOfWeek?: number[]): string {
  if (!daysOfWeek || daysOfWeek.length === 0 || daysOfWeek.length === 7) {
    return 'ทุกวัน';
  }
  if (daysOfWeek.length === 6 && !daysOfWeek.includes(6)) {
    return 'ทุกคืน (เว้นเสาร์)';
  }
  if (daysOfWeek.length === 1) {
    return `เฉพาะวัน ${THAI_DAY_SHORT[daysOfWeek[0]] || ''}`;
  }
  return daysOfWeek.map((d) => THAI_DAY_SHORT[d] || '').join(', ');
}

export function formatPenaltyThai(btn: RoutineButtonConfig): string {
  if (btn.penaltyType === 'deduct_free_day') {
    return 'หักวันฟรีเดย์ 1 วัน';
  }
  if (btn.penaltyType === 'clean_kitchen') {
    return 'ทำความสะอาดครัว';
  }
  const perMin = Number(btn.finePerMinute) || 0;
  const maxB = Number(btn.maxFineBaht) || 0;
  if (perMin > 0 && maxB > 0) {
    return `ค่าปรับ ${perMin} บ./นาที (สูงสุด ${maxB} บ.)`;
  }
  if (maxB > 0) {
    return `ค่าปรับสูงสุด ${maxB} บาท`;
  }
  return 'ค่าปรับ (บาท)';
}

export function getMemberNicknamesList(memberPins: string[]): string[] {
  const pinToName = new Map(BUILT_IN_KIDS.map((k) => [k.pin, k.nickname]));
  return memberPins.map((p) => pinToName.get(p) || p);
}

export function buildRoutineSummarySections(
  buttons: RoutineButtonConfig[],
  filter: RoutineSummaryFilter
): RoutineSummarySection[] {
  const modeConfigs: Array<{
    id: RoutineMode;
    title: string;
    accentHex: string;
    softHex: string;
  }> = [
    {
      id: 'school',
      title: ROUTINE_MODE_LABELS.school,
      accentHex: '#388575',
      softHex: '#EEF9F4',
    },
    {
      id: 'holiday',
      title: ROUTINE_MODE_LABELS.holiday,
      accentHex: '#D98A36',
      softHex: '#FFF8E8',
    },
    {
      id: 'weekend',
      title: ROUTINE_MODE_LABELS.weekend,
      accentHex: '#D65A69',
      softHex: '#FFF1F3',
    },
    {
      id: 'wakeup',
      title: ROUTINE_MODE_LABELS.wakeup,
      accentHex: '#C85A2B',
      softHex: '#FFF3E8',
    },
  ];

  const sections: RoutineSummarySection[] = [];

  for (const mc of modeConfigs) {
    if (filter !== 'all' && filter !== mc.id) continue;
    const list = buttons
      .filter((b) => !b.isSueaOnly && b.mode === mc.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    if (list.length > 0) {
      sections.push({
        id: mc.id,
        title: mc.title,
        accentHex: mc.accentHex,
        softHex: mc.softHex,
        buttons: list,
      });
    }
  }

  if (filter === 'all' || filter === 'suea_special') {
    const sueaList = buttons
      .filter((b) => Boolean(b.isSueaOnly))
      .sort((a, b) => a.sortOrder - b.sortOrder);
    if (sueaList.length > 0) {
      sections.push({
        id: 'suea_special',
        title: 'กติกาเฉพาะของ "เสือ" (ไปฝึกงาน · แยก 2 ปุ่ม)',
        accentHex: '#6D4C9D',
        softHex: '#F6F2FC',
        buttons: sueaList,
      });
    }
  }

  return sections;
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

function wrapThaiText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  const pushWrappedWord = (word: string) => {
    for (const ch of word) {
      const cand = current + ch;
      if (current && ctx.measureText(cand).width > maxWidth) {
        lines.push(current);
        current = ch;
        if (lines.length >= maxLines) return;
      } else {
        current = cand;
      }
    }
  };

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else if (!current) {
      pushWrappedWord(word);
    } else {
      lines.push(current);
      if (lines.length >= maxLines) {
        current = '';
        break;
      }
      if (ctx.measureText(word).width > maxWidth) {
        current = '';
        pushWrappedWord(word);
      } else {
        current = word;
      }
    }
    if (lines.length >= maxLines) break;
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

function getTodayDDMMYYYY(): string {
  const d = new Date();
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

type RenderEntry =
  | { type: 'section'; section: RoutineSummarySection; height: number }
  | {
      type: 'row';
      section: RoutineSummarySection;
      button: RoutineButtonConfig;
      indexInSection: number;
      kidsLines: string[];
      height: number;
    };

interface LayoutPreset {
  sectionH: number;
  sectionGap: number;
  sectionBottomGap: number;
  cardTopPad: number;
  cardMinBaseH: number;
  lineGap: number;
  kidsLineH: number;
  rowGap: number;
  titleFontPx: number;
  metaFontPx: number;
  subFontPx: number;
}

const STANDARD_PRESET: LayoutPreset = {
  sectionH: 50,
  sectionGap: 14,
  sectionBottomGap: 10,
  cardTopPad: 36,
  cardMinBaseH: 126,
  lineGap: 36,
  kidsLineH: 28,
  rowGap: 10,
  titleFontPx: 27,
  metaFontPx: 22,
  subFontPx: 21,
};

const COMPACT_PRESET: LayoutPreset = {
  sectionH: 44,
  sectionGap: 10,
  sectionBottomGap: 8,
  cardTopPad: 32,
  cardMinBaseH: 108,
  lineGap: 31,
  kidsLineH: 25,
  rowGap: 8,
  titleFontPx: 25,
  metaFontPx: 20,
  subFontPx: 19,
};

function buildEntriesForSections(
  sections: RoutineSummarySection[],
  includeKids: boolean,
  mCtx: CanvasRenderingContext2D,
  contentW: number,
  preset: LayoutPreset
): RenderEntry[] {
  const entries: RenderEntry[] = [];
  sections.forEach((section, secIdx) => {
    entries.push({
      type: 'section',
      section,
      height: preset.sectionH + (secIdx > 0 ? 4 : 0),
    });
    section.buttons.forEach((btn, idx) => {
      let kidsLines: string[] = [];
      if (includeKids) {
        const names = getMemberNicknamesList(btn.memberPins);
        const kidsText = `น้องๆ (${names.length} คน): ${names.join(', ')}`;
        mCtx.font = `600 ${preset.subFontPx}px sans-serif`;
        kidsLines = wrapThaiText(mCtx, kidsText, contentW - 52, 2);
      }
      const rowHeight = includeKids
        ? preset.cardMinBaseH + Math.max(1, kidsLines.length) * preset.kidsLineH
        : preset.cardMinBaseH - 6;
      entries.push({
        type: 'row',
        section,
        button: btn,
        indexInSection: idx + 1,
        kidsLines,
        height: rowHeight,
      });
    });
  });
  return entries;
}

function paginateEntriesGroup(
  entries: RenderEntry[],
  startY: number,
  usableBottom: number,
  preset: LayoutPreset
): RenderEntry[][] {
  const pages: RenderEntry[][] = [];
  let currentPage: RenderEntry[] = [];
  let cursorY = startY;

  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const nextEntry = entries[i + 1];
    const needed =
      entry.type === 'section' && nextEntry
        ? entry.height + nextEntry.height + preset.sectionBottomGap
        : entry.height;

    if (currentPage.length > 0 && cursorY + needed > usableBottom) {
      pages.push(currentPage);
      currentPage = [];
      cursorY = startY;
    }

    currentPage.push(entry);
    cursorY +=
      entry.height +
      (entry.type === 'section' ? preset.sectionBottomGap : preset.rowGap);
  }
  if (currentPage.length > 0) {
    pages.push(currentPage);
  }
  return pages;
}

interface PlannedPage {
  entries: RenderEntry[];
  preset: LayoutPreset;
  subtitleText: string;
}

/**
 * Render filtered Routine Button Summary sections into crisp ISO A4 portrait canvases (1654 x 2339 px).
 * - "โหมดไปโรงเรียน" is placed on its own dedicated standalone A4 page (1 หน้าเดี่ยวๆ).
 * - All remaining modes ("วันหยุด", "วันหยุดสุดสัปดาห์", "เช็คอินตื่นนอน", and "เสือ") are combined together starting on the next A4 page.
 */
export function renderRoutineSummaryA4Canvases(params: {
  buttons: RoutineButtonConfig[];
  filter: RoutineSummaryFilter;
  includeKids: boolean;
}): HTMLCanvasElement[] {
  const A4_W = 1654;
  const A4_H = 2339;
  const marginX = 72;
  const contentW = A4_W - marginX * 2;
  const headerH = 186;
  const footerH = 80;
  const startY = headerH + 24;
  const usableBottom = A4_H - footerH - 18;

  const sections = buildRoutineSummarySections(params.buttons, params.filter);
  if (sections.length === 0) return [];

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d');
  if (!mCtx) {
    throw new Error('เบราว์เซอร์ไม่รองรับการสร้างเอกสารขนาด A4');
  }

  // Separate School Mode into Group 1 (Page 1) and all other modes into Group 2 (Page 2),
  // repeating Suea's special rules on BOTH sheets when both groups are present.
  const schoolSections = sections.filter((s) => s.id === 'school');
  const otherSections = sections.filter((s) => s.id !== 'school');
  const sueaSection = otherSections.find((s) => s.id === 'suea_special');

  const groups: Array<{
    sections: RoutineSummarySection[];
    isSchoolGroup: boolean;
  }> = [];

  if (schoolSections.length > 0) {
    const page1Sections =
      otherSections.length > 0 && sueaSection
        ? [...schoolSections, sueaSection]
        : schoolSections;
    groups.push({ sections: page1Sections, isSchoolGroup: true });
  }
  if (otherSections.length > 0) {
    groups.push({ sections: otherSections, isSchoolGroup: false });
  }

  const plannedPages: PlannedPage[] = [];
  const hasTwoSheetSplit = schoolSections.length > 0 && otherSections.length > 0;

  for (const group of groups) {
    const stdEntries = buildEntriesForSections(
      group.sections,
      params.includeKids,
      mCtx,
      contentW,
      STANDARD_PRESET
    );
    const stdPages = paginateEntriesGroup(
      stdEntries,
      startY,
      usableBottom,
      STANDARD_PRESET
    );

    let chosenPages = stdPages;
    let chosenPreset = STANDARD_PRESET;

    // If standard spacing overflows to > 1 page, switch this group to compact preset so it fits cleanly on 1 A4 sheet
    if (stdPages.length > 1) {
      const cmpEntries = buildEntriesForSections(
        group.sections,
        params.includeKids,
        mCtx,
        contentW,
        COMPACT_PRESET
      );
      const cmpPages = paginateEntriesGroup(
        cmpEntries,
        startY,
        usableBottom,
        COMPACT_PRESET
      );
      if (cmpPages.length <= stdPages.length) {
        chosenPages = cmpPages;
        chosenPreset = COMPACT_PRESET;
      }
    }

    const groupButtonCount = group.sections.reduce(
      (sum, s) => sum + s.buttons.length,
      0
    );
    const hasSueaInGroup = group.sections.some((s) => s.id === 'suea_special');
    const groupLabel = group.isSchoolGroup
      ? hasTwoSheetSplit && hasSueaInGroup
        ? `ใบที่ 1: โหมดไปโรงเรียน + กติกาเฉพาะ "เสือ" · รวม ${groupButtonCount} ปุ่ม`
        : `โหมดไปโรงเรียน (หน้าเดี่ยว) · ${groupButtonCount} ปุ่ม`
      : hasTwoSheetSplit
      ? `ใบที่ 2: ${group.sections
          .map((s) =>
            s.id === 'suea_special' ? 'กติกาเฉพาะ "เสือ"' : s.title.replace('โหมด', '')
          )
          .join(' · ')} · รวม ${groupButtonCount} ปุ่ม`
      : `${group.sections.map((s) => s.title.replace('โหมด', '')).join(' · ')} · รวม ${groupButtonCount} ปุ่ม`;

    chosenPages.forEach((pageEntries) => {
      plannedPages.push({
        entries: pageEntries,
        preset: chosenPreset,
        subtitleText: groupLabel,
      });
    });
  }

  const dateTag = getTodayDDMMYYYY();

  return plannedPages.map((planned, pageIdx) => {
    const { entries: pageEntries, preset, subtitleText } = planned;
    const canvas = document.createElement('canvas');
    canvas.width = A4_W;
    canvas.height = A4_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('เบราว์เซอร์ไม่รองรับการสร้างหน้ากระดาษ A4');
    }

    // Crisp white paper sheet
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, A4_W, A4_H);

    // Warm Cream Top Banner
    ctx.fillStyle = '#FFF9F2';
    ctx.fillRect(0, 0, A4_W, headerH);
    ctx.strokeStyle = '#EDD8C7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(marginX, headerH);
    ctx.lineTo(A4_W - marginX, headerH);
    ctx.stroke();

    drawMiniBearPaw(ctx, marginX + 24, 102, 1.75, '#D65A69');

    ctx.textAlign = 'left';
    ctx.fillStyle = '#4A2E20';
    ctx.font = '700 36px sans-serif';
    ctx.fillText('สรุปปุ่มคำสั่งเด็ก & กติกาประจำวัน BARNHEM', marginX + 68, 110);

    ctx.fillStyle = '#7C5C4C';
    ctx.font = '600 22px sans-serif';
    ctx.fillText(subtitleText, marginX + 68, 150);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#388575';
    ctx.font = '700 24px sans-serif';
    ctx.fillText(
      `หน้า ${pageIdx + 1} / ${plannedPages.length}`,
      A4_W - marginX,
      108
    );

    ctx.fillStyle = '#8C6D5D';
    ctx.font = '500 20px sans-serif';
    ctx.fillText(`อัปเดตวันที่ ${dateTag}`, A4_W - marginX, 148);

    let y = startY;

    for (const entry of pageEntries) {
      if (entry.type === 'section') {
        const boxH = preset.sectionH;
        const boxY = y + (entry.height - boxH);

        ctx.fillStyle = entry.section.softHex;
        drawRoundedRect(ctx, marginX, boxY, contentW, boxH, 14);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = entry.section.accentHex;
        drawRoundedRect(ctx, marginX, boxY, contentW, boxH, 14);
        ctx.stroke();

        ctx.fillStyle = entry.section.accentHex;
        ctx.beginPath();
        ctx.arc(marginX + 26, boxY + boxH / 2, 7, 0, Math.PI * 2);
        ctx.fill();

        ctx.textAlign = 'left';
        ctx.fillStyle = '#4A2E20';
        ctx.font = '700 25px sans-serif';
        ctx.fillText(entry.section.title, marginX + 46, boxY + boxH / 2 + 9);

        ctx.textAlign = 'right';
        ctx.fillStyle = entry.section.accentHex;
        ctx.font = '700 22px sans-serif';
        ctx.fillText(
          `${entry.section.buttons.length} ปุ่ม`,
          A4_W - marginX - 22,
          boxY + boxH / 2 + 8
        );

        y += entry.height + preset.sectionBottomGap;
      } else {
        const { button, indexInSection, kidsLines, section } = entry;
        const cardH = entry.height;

        ctx.fillStyle = button.enabled ? '#FFFDF9' : '#F8F4F0';
        drawRoundedRect(ctx, marginX, y, contentW, cardH, 18);
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#EAD5C3';
        drawRoundedRect(ctx, marginX, y, contentW, cardH, 18);
        ctx.stroke();

        const line1Y = y + preset.cardTopPad;
        const line2Y = line1Y + preset.lineGap;
        const line3Y = line2Y + preset.lineGap - 4;
        const line4Y = line3Y + preset.lineGap - 2;

        // Line 1: Index + Title (left) | Period + Enabled Status (right)
        ctx.textAlign = 'left';
        ctx.fillStyle = section.accentHex;
        ctx.font = `700 ${preset.titleFontPx}px sans-serif`;
        ctx.fillText(`${indexInSection}.`, marginX + 22, line1Y);

        ctx.fillStyle = '#4A2E20';
        ctx.font = `700 ${preset.titleFontPx}px sans-serif`;
        ctx.fillText(button.title, marginX + 60, line1Y);

        ctx.textAlign = 'right';
        const statusText = button.enabled ? 'เปิดใช้งาน' : 'ปิดชั่วคราว';
        ctx.fillStyle = button.enabled ? '#287863' : '#9A7A68';
        ctx.font = `700 ${preset.subFontPx}px sans-serif`;
        ctx.fillText(
          `ช่วง${button.period} · ${statusText}`,
          A4_W - marginX - 22,
          line1Y
        );

        // Line 2: Rule time, Show time, Days
        const daysLabel = formatDaysOfWeekThai(button.daysOfWeek);
        const lateLabel = button.lateStart
          ? ` (สายตั้งแต่ ${button.lateStart})`
          : '';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#5C3A21';
        ctx.font = `600 ${preset.metaFontPx}px sans-serif`;
        ctx.fillText(
          `กติกาตรงเวลา: ${button.ruleStart}–${button.ruleEnd} น.${lateLabel}  ·  โชว์ปุ่ม: ${button.showStart}–${button.showEnd} น.  ·  รอบวัน: ${daysLabel}`,
          marginX + 24,
          line2Y
        );

        // Line 3: Verification method + Late penalty
        const verifyLabel =
          ROUTINE_VERIFICATION_SHORT_LABELS[button.verificationMethod];
        const penaltyLabel = formatPenaltyThai(button);
        ctx.fillStyle = '#7C5C4C';
        ctx.font = `500 ${preset.subFontPx}px sans-serif`;
        ctx.fillText(
          `วิธียืนยัน: ${verifyLabel}  ·  บทลงโทษเมื่อสาย: ${penaltyLabel}`,
          marginX + 24,
          line3Y
        );

        // Line 4+: Kids Names
        if (params.includeKids && kidsLines.length > 0) {
          ctx.fillStyle = '#287863';
          ctx.font = `600 ${preset.subFontPx}px sans-serif`;
          kidsLines.forEach((line, lIdx) => {
            ctx.fillText(line, marginX + 24, line4Y + lIdx * preset.kidsLineH);
          });
        }

        y += cardH + preset.rowGap;
      }
    }

    // Bottom A4 Footer
    ctx.strokeStyle = '#F2E4D8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(marginX, A4_H - footerH);
    ctx.lineTo(A4_W - marginX, A4_H - footerH);
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#8C6D5D';
    ctx.font = '500 19px sans-serif';
    ctx.fillText(
      'เอกสารสรุปปุ่มคำสั่งเด็ก มูลนิธิ BARNHEM · ขนาดกระดาษ A4 (210 × 297 มม.) พร้อมพิมพ์ติดบอร์ดหรือคู่มือ',
      A4_W / 2,
      A4_H - 34
    );

    return canvas;
  });
}

export function exportRoutineSummaryA4Pdf(params: {
  buttons: RoutineButtonConfig[];
  filter: RoutineSummaryFilter;
  includeKids: boolean;
}): number {
  const canvases = renderRoutineSummaryA4Canvases(params);
  if (canvases.length === 0) return 0;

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

  pdf.save(`barnhem-routine-summary-a4-${params.filter}.pdf`);
  return canvases.length;
}

export async function exportRoutineSummaryA4Png(params: {
  buttons: RoutineButtonConfig[];
  filter: RoutineSummaryFilter;
  includeKids: boolean;
}): Promise<number> {
  const canvases = renderRoutineSummaryA4Canvases(params);
  for (let i = 0; i < canvases.length; i += 1) {
    const pngUrl = canvases[i].toDataURL('image/png');
    const link = document.createElement('a');
    link.href = pngUrl;
    link.download = `barnhem-routine-a4-${params.filter}-page-${i + 1}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    if (i < canvases.length - 1) {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  return canvases.length;
}
