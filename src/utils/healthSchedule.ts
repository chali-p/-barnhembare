import {
  BUILT_IN_KIDS,
  HealthLogRecord,
  HealthMonthlySummaryItem,
  formatKidDisplayName,
} from '../types';

const THAI_MONTH_NAMES = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const THAI_SHORT_MONTH_NAMES = [
  'ม.ค.',
  'ก.พ.',
  'มี.ค.',
  'เม.ย.',
  'พ.ค.',
  'มิ.ย.',
  'ก.ค.',
  'ส.ค.',
  'ก.ย.',
  'ต.ค.',
  'พ.ย.',
  'ธ.ค.',
];

export interface HealthCycleWindow {
  monthKey: string; // YYYY-MM (target month whose 1st is the due date)
  monthLabelTh: string; // e.g. มกราคม 2570
  shortMonthLabelTh: string; // e.g. ม.ค. 2570
  windowStartDateKey: string; // YYYY-MM-DD (3 business days before the 1st)
  dueDateKey: string; // YYYY-MM-01
  summaryDateKey: string; // YYYY-MM-02
  windowStartLabelTh: string; // e.g. 29 ธันวาคม 2569
  dueDateLabelTh: string; // e.g. 1 มกราคม 2570
  summaryDateLabelTh: string; // e.g. 2 มกราคม 2570
  shortRangeLabelTh: string; // e.g. 29 ธ.ค. - 1 ม.ค.
}

export interface ActiveHealthCycleState {
  todayDateKey: string;
  isOpen: boolean;
  activeWindow: HealthCycleWindow;
  nextWindow: HealthCycleWindow;
}

export function formatLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatLocalMonthKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function parseLocalDateKey(dateKey: string): Date | null {
  const match = (dateKey || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  if (!y || m < 1 || m > 12 || d < 1 || d > 31) return null;
  return new Date(y, m - 1, d);
}

export function formatThaiMonthYear(monthKey: string): string {
  const match = (monthKey || '').trim().match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthKey;
  const yearBe = Number(match[1]) + 543;
  const monthIdx = Number(match[2]) - 1;
  const monthName = THAI_MONTH_NAMES[monthIdx] || match[2];
  return `${monthName} ${yearBe}`;
}

export function formatThaiShortMonthYear(monthKey: string): string {
  const match = (monthKey || '').trim().match(/^(\d{4})-(\d{2})$/);
  if (!match) return monthKey;
  const yearBe = Number(match[1]) + 543;
  const monthIdx = Number(match[2]) - 1;
  const monthName = THAI_SHORT_MONTH_NAMES[monthIdx] || match[2];
  return `${monthName} ${yearBe}`;
}

export function formatThaiFullDateFromKey(dateKey?: string | null): string {
  if (!dateKey) return '-';
  const parsed = parseLocalDateKey(dateKey);
  if (!parsed) return dateKey;
  const day = parsed.getDate();
  const monthName = THAI_MONTH_NAMES[parsed.getMonth()] || '';
  const yearBe = parsed.getFullYear() + 543;
  return `${day} ${monthName} ${yearBe}`;
}

export function formatThaiShortDateFromKey(dateKey?: string | null): string {
  if (!dateKey) return '-';
  const parsed = parseLocalDateKey(dateKey);
  if (!parsed) return dateKey;
  const day = parsed.getDate();
  const monthName = THAI_SHORT_MONTH_NAMES[parsed.getMonth()] || '';
  return `${day} ${monthName}`;
}

export function getHealthRecordTimestampMs(
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null
): number {
  if (!createdAt) return 0;
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'object' && typeof createdAt.seconds === 'number') {
    return createdAt.seconds * 1000;
  }
  return 0;
}

export function getHealthCheckupDateKey(
  record: Pick<HealthLogRecord, 'checkupDate' | 'createdAt' | 'monthKey'>
): string {
  if (record.checkupDate && /^\d{4}-\d{2}-\d{2}$/.test(record.checkupDate)) {
    return record.checkupDate;
  }
  const ms = getHealthRecordTimestampMs(record.createdAt);
  if (ms > 0) {
    return formatLocalDateKey(new Date(ms));
  }
  if (record.monthKey && /^\d{4}-\d{2}$/.test(record.monthKey)) {
    return `${record.monthKey}-01`;
  }
  return '';
}

export function formatHealthCheckupDateThai(
  record: Pick<HealthLogRecord, 'checkupDate' | 'createdAt' | 'monthKey'>
): string {
  const key = getHealthCheckupDateKey(record);
  if (!key) return '-';
  return formatThaiFullDateFromKey(key);
}

/**
 * Business day = Monday (1) to Friday (5), excluding Saturday (6) and Sunday (0).
 */
export function isBusinessDay(date: Date): boolean {
  const day = date.getDay();
  return day !== 0 && day !== 6;
}

/**
 * Calculates the submission window for a target month (YYYY-MM):
 * Opens 3 business days before the 1st of that month, through the 1st of that month.
 * Summary for managers is archived on the 2nd of that month.
 */
export function getHealthWindowForCycle(
  year: number,
  monthIndex0: number
): HealthCycleWindow {
  const dueDate = new Date(year, monthIndex0, 1);
  const summaryDate = new Date(year, monthIndex0, 2);

  // Count backwards 3 business days before dueDate (the 1st of the month)
  const cursor = new Date(dueDate.getTime());
  let businessDaysCounted = 0;
  while (businessDaysCounted < 3) {
    cursor.setDate(cursor.getDate() - 1);
    if (isBusinessDay(cursor)) {
      businessDaysCounted += 1;
    }
  }

  const monthKey = formatLocalMonthKey(dueDate);
  const windowStartDateKey = formatLocalDateKey(cursor);
  const dueDateKey = formatLocalDateKey(dueDate);
  const summaryDateKey = formatLocalDateKey(summaryDate);

  return {
    monthKey,
    monthLabelTh: formatThaiMonthYear(monthKey),
    shortMonthLabelTh: formatThaiShortMonthYear(monthKey),
    windowStartDateKey,
    dueDateKey,
    summaryDateKey,
    windowStartLabelTh: formatThaiFullDateFromKey(windowStartDateKey),
    dueDateLabelTh: formatThaiFullDateFromKey(dueDateKey),
    summaryDateLabelTh: formatThaiFullDateFromKey(summaryDateKey),
    shortRangeLabelTh: `${formatThaiShortDateFromKey(
      windowStartDateKey
    )} - ${formatThaiShortDateFromKey(dueDateKey)}`,
  };
}

/**
 * Determines whether today is within a monthly health submission window
 * (3 business days before the 1st through the 1st of a month).
 */
export function getActiveHealthCycleState(
  now = new Date()
): ActiveHealthCycleState {
  const todayDateKey = formatLocalDateKey(now);
  const thisMonthWin = getHealthWindowForCycle(
    now.getFullYear(),
    now.getMonth()
  );
  const nextMonthDate = new Date(now.getFullYear(), now.getMonth() + 1, 1);
  const nextMonthWin = getHealthWindowForCycle(
    nextMonthDate.getFullYear(),
    nextMonthDate.getMonth()
  );

  // On the 1st (or earlier if window overlapped): check this month's window
  if (
    todayDateKey >= thisMonthWin.windowStartDateKey &&
    todayDateKey <= thisMonthWin.dueDateKey
  ) {
    return {
      todayDateKey,
      isOpen: true,
      activeWindow: thisMonthWin,
      nextWindow: thisMonthWin,
    };
  }

  // Late in the month: check next month's pre-window (3 business days before next month's 1st)
  if (
    todayDateKey >= nextMonthWin.windowStartDateKey &&
    todayDateKey <= nextMonthWin.dueDateKey
  ) {
    return {
      todayDateKey,
      isOpen: true,
      activeWindow: nextMonthWin,
      nextWindow: nextMonthWin,
    };
  }

  const upcomingWindow =
    todayDateKey < thisMonthWin.windowStartDateKey ? thisMonthWin : nextMonthWin;

  return {
    todayDateKey,
    isOpen: false,
    activeWindow: upcomingWindow,
    nextWindow: upcomingWindow,
  };
}

export function buildHealthMonthlySummaryItems(
  logs: HealthLogRecord[],
  monthKey: string
): {
  items: HealthMonthlySummaryItem[];
  totalKids: number;
  submittedCount: number;
  missingCount: number;
} {
  const monthLogs = logs
    .filter((l) => l.monthKey === monthKey)
    .slice()
    .sort(
      (a, b) =>
        getHealthRecordTimestampMs(b.createdAt) -
        getHealthRecordTimestampMs(a.createdAt)
    );

  const latestByPin = new Map<string, HealthLogRecord>();
  for (const log of monthLogs) {
    if (!latestByPin.has(log.userId)) {
      latestByPin.set(log.userId, log);
    }
  }

  const kidMap = new Map<
    string,
    { userId: string; nickname: string }
  >();

  for (const kid of BUILT_IN_KIDS) {
    kidMap.set(kid.pin, {
      userId: kid.pin,
      nickname: formatKidDisplayName(kid.nickname, kid),
    });
  }

  for (const log of monthLogs) {
    if (!kidMap.has(log.userId) && log.role === 'kid') {
      kidMap.set(log.userId, {
        userId: log.userId,
        nickname: formatKidDisplayName(log.nickname, log.userId),
      });
    }
  }

  const items: HealthMonthlySummaryItem[] = Array.from(kidMap.values()).map(
    (kid) => {
      const log = latestByPin.get(kid.userId);
      if (!log) {
        return {
          userId: kid.userId,
          nickname: kid.nickname,
          submitted: false,
          checkupDate: '',
          checkupDateLabel: 'ยังไม่ส่งข้อมูล',
          weightKg: 0,
          heightCm: 0,
          bmi: '-',
          shirtSize: '-',
          shoeSize: 0,
          condition: '-',
          note: '',
        };
      }

      const checkupDate = getHealthCheckupDateKey(log);
      const bmi =
        log.heightCm > 0
          ? (log.weightKg / Math.pow(log.heightCm / 100, 2)).toFixed(1)
          : '-';

      return {
        userId: kid.userId,
        nickname: kid.nickname,
        submitted: true,
        checkupDate,
        checkupDateLabel: formatThaiFullDateFromKey(checkupDate),
        weightKg: log.weightKg,
        heightCm: log.heightCm,
        bmi,
        shirtSize: log.shirtSize || '-',
        shoeSize: log.shoeSize || 0,
        condition: log.condition || '😊 แข็งแรงดี ปกติ',
        note: log.note || '',
      };
    }
  );

  const submittedCount = items.filter((i) => i.submitted).length;
  const totalKids = items.length;
  return {
    items,
    totalKids,
    submittedCount,
    missingCount: Math.max(0, totalKids - submittedCount),
  };
}
