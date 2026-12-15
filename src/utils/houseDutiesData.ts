import { BarnhemUser, TrashDutyDay, TrashDutyZone } from '../types';

export interface TrashDutyWeekRow {
  week: number;
  startDateKey: string; // YYYY-MM-DD (Sunday)
  endDateKey: string; // YYYY-MM-DD (Saturday)
  sundayDateKey: string; // YYYY-MM-DD
  wednesdayDateKey: string; // YYYY-MM-DD
  rangeLabel: string;
  sundayLabel: string;
  wednesdayLabel: string;
  boyName: string;
  girlName: string;
}

export const TRASH_DUTY_PERIOD_LABEL =
  'ระยะเวลา: พฤศจิกายน 2026 – มีนาคม 2027 | วันปฏิบัติหน้าที่: ทุกวันพุธ และ วันอาทิตย์';

export const TRASH_DUTY_GIRLS_NOTE = '*รบกวนเด็กๆ ไม่ทิ้งขยะในห้องนอนค่ะ*';

export const TRASH_DUTY_WEEKS: TrashDutyWeekRow[] = [
  {
    week: 1,
    startDateKey: '2026-11-15',
    endDateKey: '2026-11-21',
    sundayDateKey: '2026-11-15',
    wednesdayDateKey: '2026-11-18',
    rangeLabel: '15 พ.ย. – 21 พ.ย. 2026',
    sundayLabel: '15 พ.ย. 2026',
    wednesdayLabel: '18 พ.ย. 2026',
    boyName: 'เสือ',
    girlName: 'โบ',
  },
  {
    week: 2,
    startDateKey: '2026-11-22',
    endDateKey: '2026-11-28',
    sundayDateKey: '2026-11-22',
    wednesdayDateKey: '2026-11-25',
    rangeLabel: '22 พ.ย. – 28 พ.ย. 2026',
    sundayLabel: '22 พ.ย. 2026',
    wednesdayLabel: '25 พ.ย. 2026',
    boyName: 'แบงค์',
    girlName: 'กวาง',
  },
  {
    week: 3,
    startDateKey: '2026-11-29',
    endDateKey: '2026-12-05',
    sundayDateKey: '2026-11-29',
    wednesdayDateKey: '2026-12-02',
    rangeLabel: '29 พ.ย. – 5 ธ.ค. 2026',
    sundayLabel: '29 พ.ย. 2026',
    wednesdayLabel: '2 ธ.ค. 2026',
    boyName: 'แน็ก',
    girlName: 'ใบเตย',
  },
  {
    week: 4,
    startDateKey: '2026-12-06',
    endDateKey: '2026-12-12',
    sundayDateKey: '2026-12-06',
    wednesdayDateKey: '2026-12-09',
    rangeLabel: '6 ธ.ค. – 12 ธ.ค. 2026',
    sundayLabel: '6 ธ.ค. 2026',
    wednesdayLabel: '9 ธ.ค. 2026',
    boyName: 'เก้า',
    girlName: 'ยิ้ม',
  },
  {
    week: 5,
    startDateKey: '2026-12-13',
    endDateKey: '2026-12-19',
    sundayDateKey: '2026-12-13',
    wednesdayDateKey: '2026-12-16',
    rangeLabel: '13 ธ.ค. – 19 ธ.ค. 2026',
    sundayLabel: '13 ธ.ค. 2026',
    wednesdayLabel: '16 ธ.ค. 2026',
    boyName: 'บาส',
    girlName: 'ฟ้า',
  },
  {
    week: 6,
    startDateKey: '2026-12-20',
    endDateKey: '2026-12-26',
    sundayDateKey: '2026-12-20',
    wednesdayDateKey: '2026-12-23',
    rangeLabel: '20 ธ.ค. – 26 ธ.ค. 2026',
    sundayLabel: '20 ธ.ค. 2026',
    wednesdayLabel: '23 ธ.ค. 2026',
    boyName: 'ลีโอ',
    girlName: 'แตงโม',
  },
  {
    week: 7,
    startDateKey: '2026-12-27',
    endDateKey: '2027-01-02',
    sundayDateKey: '2026-12-27',
    wednesdayDateKey: '2026-12-30',
    rangeLabel: '27 ธ.ค. 2026 – 2 ม.ค. 2027',
    sundayLabel: '27 ธ.ค. 2026',
    wednesdayLabel: '30 ธ.ค. 2026',
    boyName: 'เพชร',
    girlName: 'ฟา',
  },
  {
    week: 8,
    startDateKey: '2027-01-03',
    endDateKey: '2027-01-09',
    sundayDateKey: '2027-01-03',
    wednesdayDateKey: '2027-01-06',
    rangeLabel: '3 ม.ค. – 9 ม.ค. 2027',
    sundayLabel: '3 ม.ค. 2027',
    wednesdayLabel: '6 ม.ค. 2027',
    boyName: 'เสือ',
    girlName: 'หยก+พี่เลี้ยง',
  },
  {
    week: 9,
    startDateKey: '2027-01-10',
    endDateKey: '2027-01-16',
    sundayDateKey: '2027-01-10',
    wednesdayDateKey: '2027-01-13',
    rangeLabel: '10 ม.ค. – 16 ม.ค. 2027',
    sundayLabel: '10 ม.ค. 2027',
    wednesdayLabel: '13 ม.ค. 2027',
    boyName: 'แบงค์',
    girlName: 'โบ',
  },
  {
    week: 10,
    startDateKey: '2027-01-17',
    endDateKey: '2027-01-23',
    sundayDateKey: '2027-01-17',
    wednesdayDateKey: '2027-01-20',
    rangeLabel: '17 ม.ค. – 23 ม.ค. 2027',
    sundayLabel: '17 ม.ค. 2027',
    wednesdayLabel: '20 ม.ค. 2027',
    boyName: 'แน็ก',
    girlName: 'กวาง',
  },
  {
    week: 11,
    startDateKey: '2027-01-24',
    endDateKey: '2027-01-30',
    sundayDateKey: '2027-01-24',
    wednesdayDateKey: '2027-01-27',
    rangeLabel: '24 ม.ค. – 30 ม.ค. 2027',
    sundayLabel: '24 ม.ค. 2027',
    wednesdayLabel: '27 ม.ค. 2027',
    boyName: 'เก้า',
    girlName: 'ใบเตย',
  },
  {
    week: 12,
    startDateKey: '2027-01-31',
    endDateKey: '2027-02-06',
    sundayDateKey: '2027-01-31',
    wednesdayDateKey: '2027-02-03',
    rangeLabel: '31 ม.ค. – 6 ก.พ. 2027',
    sundayLabel: '31 ม.ค. 2027',
    wednesdayLabel: '3 ก.พ. 2027',
    boyName: 'บาส',
    girlName: 'ยิ้ม',
  },
  {
    week: 13,
    startDateKey: '2027-02-07',
    endDateKey: '2027-02-13',
    sundayDateKey: '2027-02-07',
    wednesdayDateKey: '2027-02-10',
    rangeLabel: '7 ก.พ. – 13 ก.พ. 2027',
    sundayLabel: '7 ก.พ. 2027',
    wednesdayLabel: '10 ก.พ. 2027',
    boyName: 'ลีโอ',
    girlName: 'ฟ้า',
  },
  {
    week: 14,
    startDateKey: '2027-02-14',
    endDateKey: '2027-02-20',
    sundayDateKey: '2027-02-14',
    wednesdayDateKey: '2027-02-17',
    rangeLabel: '14 ก.พ. – 20 ก.พ. 2027',
    sundayLabel: '14 ก.พ. 2027',
    wednesdayLabel: '17 ก.พ. 2027',
    boyName: 'เพชร',
    girlName: 'แตงโม',
  },
  {
    week: 15,
    startDateKey: '2027-02-21',
    endDateKey: '2027-02-27',
    sundayDateKey: '2027-02-21',
    wednesdayDateKey: '2027-02-24',
    rangeLabel: '21 ก.พ. – 27 ก.พ. 2027',
    sundayLabel: '21 ก.พ. 2027',
    wednesdayLabel: '24 ก.พ. 2027',
    boyName: 'เสือ',
    girlName: 'ฟา',
  },
  {
    week: 16,
    startDateKey: '2027-02-28',
    endDateKey: '2027-03-06',
    sundayDateKey: '2027-02-28',
    wednesdayDateKey: '2027-03-03',
    rangeLabel: '28 ก.พ. – 6 มี.ค. 2027',
    sundayLabel: '28 ก.พ. 2027',
    wednesdayLabel: '3 มี.ค. 2027',
    boyName: 'แบงค์',
    girlName: 'หยก+พี่เลี้ยง',
  },
];

export function formatLocalDateKey(date: Date): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function getCurrentTrashDutyWeek(date: Date): TrashDutyWeekRow | null {
  const key = formatLocalDateKey(date);
  return (
    TRASH_DUTY_WEEKS.find(
      (row) => key >= row.startDateKey && key <= row.endDateKey
    ) ?? null
  );
}

export function getTrashDutySlotId(
  zone: TrashDutyZone,
  week: number,
  dutyDay: TrashDutyDay
): string {
  return `${zone}_w${week}_${dutyDay}`;
}

function normalizeKidAlias(rawName: string): string {
  const clean = (rawName || '').replace(/\s*📱/g, '').trim();
  if (clean === 'โบว์') return 'โบ';
  return clean;
}

export function isMatchingTrashDutyAssignee(
  user: BarnhemUser,
  assigneeName: string
): boolean {
  const userNorm = normalizeKidAlias(user.nickname);
  const targetNorm = normalizeKidAlias(assigneeName);

  if (targetNorm.includes('พี่เลี้ยง')) {
    if (user.role === 'staff') return true;
    const parts = targetNorm
      .split('+')
      .map((part) => normalizeKidAlias(part))
      .filter(Boolean);
    return parts.includes(userNorm);
  }

  return userNorm === targetNorm;
}
