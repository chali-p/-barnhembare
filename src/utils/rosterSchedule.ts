import {
  BarnhemUser,
  CORE_STAFF_MEMBERS,
  CoreStaffKey,
  RosterModeConfig,
  StaffAttendanceRecord,
  StaffLeaveRecord,
} from '../types';

export interface DailyRoster {
  dayOfWeek: number; // 0 = Sun ... 6 = Sat
  dayNameTh: string;
  shiftA: CoreStaffKey[];
  shiftB: CoreStaffKey[];
  shiftC: CoreStaffKey[];
  shiftD: CoreStaffKey[];
  off: CoreStaffKey[];
  nightWatch: CoreStaffKey;
  driverMorning: CoreStaffKey[];
  driverEvening: CoreStaffKey[];
  absentStaffKey?: CoreStaffKey | null;
  absentStaffKeys?: CoreStaffKey[];
  substitutionNote?: string;
  swapSummary?: string;
  shiftTimes: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
}

const THAI_DAY_NAMES = [
  'อาทิตย์',
  'จันทร์',
  'อังคาร',
  'พุธ',
  'พฤหัสบดี',
  'ศุกร์',
  'เสาร์',
];

interface RawDaySchedule {
  shiftA?: CoreStaffKey[];
  shiftB?: CoreStaffKey[];
  shiftC?: CoreStaffKey[];
  shiftD?: CoreStaffKey[];
  off?: CoreStaffKey[];
  nightWatch: CoreStaffKey;
  driverMorning?: CoreStaffKey[];
  driverEvening?: CoreStaffKey[];
}

// ก. ตารางเวลาทำงานปกติ (7 วัน)
export const NORMAL_WEEKLY_ROSTER: Record<number, RawDaySchedule> = {
  // จันทร์
  1: {
    shiftA: ['kook'],
    shiftC: ['ake'],
    shiftD: ['ked'],
    off: [],
    nightWatch: 'ake',
    driverMorning: ['kook'],
    driverEvening: ['kik'],
  },
  // อังคาร
  2: {
    shiftA: ['ake'],
    shiftC: ['ked'],
    shiftD: ['kook'],
    off: [],
    nightWatch: 'ked',
    driverMorning: [],
    driverEvening: ['kook', 'kik'],
  },
  // พุธ
  3: {
    shiftA: ['ked'],
    shiftC: ['ake'],
    shiftD: ['kook'],
    off: [],
    nightWatch: 'kik',
    driverMorning: [],
    driverEvening: ['kook', 'kik'],
  },
  // พฤหัสบดี
  4: {
    shiftA: ['kik'],
    shiftC: ['ake'],
    shiftD: ['kook'],
    off: ['ked'],
    nightWatch: 'kook',
    driverMorning: ['kik'],
    driverEvening: ['kook'],
  },
  // ศุกร์
  5: {
    shiftA: ['kook'],
    shiftC: ['ake'],
    shiftD: ['ked'],
    off: ['kik'],
    nightWatch: 'ake',
    driverMorning: ['kook'],
    driverEvening: [],
  },
  // เสาร์
  6: {
    shiftB: ['ake'],
    shiftC: ['kik'],
    shiftD: ['ked'],
    off: ['kook'],
    nightWatch: 'ked',
    driverMorning: ['kik'],
    driverEvening: ['kik'],
  },
  // อาทิตย์
  0: {
    shiftB: ['ked'],
    shiftC: ['kik'],
    shiftD: ['kook'],
    off: ['ake'],
    nightWatch: 'kook',
    driverMorning: ['kik'],
    driverEvening: ['kook'],
  },
};

// ข. ตารางแทนกะอัตโนมัติเมื่อพี่เลี้ยงลาหยุด (4 กรณี)
export const SUBSTITUTION_ROSTERS: Record<
  CoreStaffKey,
  Record<number, RawDaySchedule>
> = {
  // 1. กรณี "พี่เอก" ลาหยุด
  ake: {
    0: {
      shiftB: ['ked'],
      shiftC: ['kik'],
      shiftD: ['kook'],
      off: ['ake'],
      nightWatch: 'kook',
      driverMorning: ['kik'],
      driverEvening: ['kook'],
    },
    1: {
      shiftA: ['kook'],
      shiftD: ['ked', 'kik'],
      off: ['ake'],
      nightWatch: 'kik',
      driverMorning: ['kook'],
      driverEvening: ['kik'],
    },
    2: {
      shiftA: ['kik'],
      shiftD: ['ked', 'kook'],
      off: ['ake'],
      nightWatch: 'kik',
      driverMorning: [],
      driverEvening: ['kook', 'kik'],
    },
    3: {
      shiftA: ['ked'],
      shiftD: ['kook', 'kik'],
      off: ['ake'],
      nightWatch: 'kik',
      driverMorning: [],
      driverEvening: ['kook', 'kik'],
    },
    4: {
      shiftA: ['kik'],
      shiftD: ['kook'],
      off: ['ked', 'ake'],
      nightWatch: 'kook',
      driverMorning: ['kik'],
      driverEvening: ['kook'],
    },
    5: {
      shiftA: ['kook'],
      shiftD: ['ked'],
      off: ['kik', 'ake'],
      nightWatch: 'kook',
      driverMorning: ['kook'],
      driverEvening: [],
    },
    6: {
      shiftB: ['kik'],
      shiftD: ['ked'],
      off: ['kook', 'ake'],
      nightWatch: 'kik',
      driverMorning: ['kik'],
      driverEvening: ['kik'],
    },
  },

  // 2. กรณี "พี่เกด" ลาหยุด (พี่กิ๊กแทนกะเช้าวันอาทิตย์/พุธ และเวรไนท์วอช)
  ked: {
    4: {
      shiftA: ['kik'],
      shiftD: ['ake', 'kook'],
      off: ['ked'],
      nightWatch: 'kook',
      driverMorning: ['kik'],
      driverEvening: ['kook'],
    },
    1: {
      shiftA: ['kook'],
      shiftD: ['ake', 'kik'],
      off: ['ked'],
      nightWatch: 'ake',
      driverMorning: ['kook'],
      driverEvening: ['kik'],
    },
    2: {
      shiftA: ['ake'],
      shiftD: ['kook', 'kik'],
      off: ['ked'],
      nightWatch: 'kik',
      driverMorning: [],
      driverEvening: ['kook', 'kik'],
    },
    3: {
      shiftA: ['kik'],
      shiftD: ['ake', 'kook'],
      off: ['ked'],
      nightWatch: 'kik',
      driverMorning: [],
      driverEvening: ['kook', 'kik'],
    },
    5: {
      shiftA: ['kook'],
      shiftD: ['ake'],
      off: ['kik', 'ked'],
      nightWatch: 'ake',
      driverMorning: ['kook'],
      driverEvening: [],
    },
    6: {
      shiftB: ['ake'],
      shiftD: ['kik'],
      off: ['kook', 'ked'],
      nightWatch: 'kik',
      driverMorning: ['kik'],
      driverEvening: ['kik'],
    },
    0: {
      shiftB: ['kik'],
      shiftD: ['kook'],
      off: ['ake', 'ked'],
      nightWatch: 'kik',
      driverMorning: ['kik'],
      driverEvening: ['kook'],
    },
  },

  // 3. กรณี "พี่กุ๊ก" ลาหยุด (พี่กิ๊กแทนกะเช้าวันจันทร์/ศุกร์ และเวรไนท์วอช)
  kook: {
    6: {
      shiftB: ['ake'],
      shiftD: ['ked'],
      off: ['kook'],
      nightWatch: 'ked',
      driverMorning: ['kik'],
      driverEvening: ['kik'],
    },
    1: {
      shiftA: ['kik'],
      shiftD: ['ake', 'ked'],
      off: ['kook'],
      nightWatch: 'kik',
      driverMorning: ['kik'],
      driverEvening: [],
    },
    2: {
      shiftA: ['ake'],
      shiftD: ['ked', 'kik'],
      off: ['kook'],
      nightWatch: 'ked',
      driverMorning: [],
      driverEvening: ['kik'],
    },
    3: {
      shiftA: ['ked'],
      shiftD: ['ake', 'kik'],
      off: ['kook'],
      nightWatch: 'kik',
      driverMorning: [],
      driverEvening: ['kik'],
    },
    4: {
      shiftA: ['kik'],
      shiftD: ['ake'],
      off: ['ked', 'kook'],
      nightWatch: 'kik',
      driverMorning: ['kik'],
      driverEvening: ['kik'],
    },
    5: {
      shiftA: ['kik'],
      shiftD: ['ake', 'ked'],
      off: ['kook'],
      nightWatch: 'kik',
      driverMorning: ['kik'],
      driverEvening: [],
    },
    0: {
      shiftB: ['ked'],
      shiftD: ['kik'],
      off: ['ake', 'kook'],
      nightWatch: 'kik',
      driverMorning: ['kik'],
      driverEvening: ['kik'],
    },
  },

  // 4. กรณี "พี่กิ๊ก" ลาหยุด
  kik: {
    6: {
      shiftB: ['ake'],
      shiftD: ['ked'],
      off: ['kik'],
      nightWatch: 'ked',
      driverMorning: [],
      driverEvening: [],
    },
    1: {
      shiftA: ['kook'],
      shiftD: ['ake', 'ked'],
      off: ['kik'],
      nightWatch: 'ake',
      driverMorning: ['kook'],
      driverEvening: [],
    },
    2: {
      shiftA: ['ake'],
      shiftD: ['ked', 'kook'],
      off: ['kik'],
      nightWatch: 'ked',
      driverMorning: [],
      driverEvening: ['kook'],
    },
    3: {
      shiftA: ['ked'],
      shiftD: ['ake', 'kook'],
      off: ['kik'],
      nightWatch: 'kook',
      driverMorning: [],
      driverEvening: ['kook'],
    },
    4: {
      shiftA: ['kook'],
      shiftD: ['ake'],
      off: ['ked', 'kik'],
      nightWatch: 'kook',
      driverMorning: ['kook'],
      driverEvening: ['kook'],
    },
    5: {
      shiftA: ['kook'],
      shiftD: ['ake', 'ked'],
      off: ['kik'],
      nightWatch: 'ake',
      driverMorning: ['kook'],
      driverEvening: [],
    },
    0: {
      shiftB: ['ked'],
      shiftD: ['kook'],
      off: ['ake', 'kik'],
      nightWatch: 'kook',
      driverMorning: [],
      driverEvening: ['kook'],
    },
  },
};

const STAFF_NICKNAME_ALIASES: Record<CoreStaffKey, string[]> = {
  kook: ['พี่กุ๊ก', 'กุ๊ก', 'kook'],
  kik: ['พี่กิ๊ก', 'กิ๊ก', 'kik'],
  ked: ['พี่เกด', 'เกด', 'ked'],
  ake: ['พี่เอก', 'เอก', 'ake'],
};

function matchStaffKeyByName(rawName?: string | null): CoreStaffKey | null {
  const clean = (rawName || '').trim().toLowerCase();
  if (!clean) return null;
  for (const [key, aliases] of Object.entries(STAFF_NICKNAME_ALIASES) as [
    CoreStaffKey,
    string[],
  ][]) {
    if (aliases.some((alias) => alias.toLowerCase() === clean)) {
      return key;
    }
  }
  return null;
}

export function resolveStaffKey(
  user?: Pick<BarnhemUser, 'staffKey' | 'nickname' | 'pin'> | null
): CoreStaffKey | null {
  if (!user) return null;
  if (
    user.staffKey === 'kook' ||
    user.staffKey === 'kik' ||
    user.staffKey === 'ked' ||
    user.staffKey === 'ake'
  ) {
    return user.staffKey;
  }
  const byAlias = matchStaffKeyByName(user.nickname);
  if (byAlias) return byAlias;
  const byPin = CORE_STAFF_MEMBERS.find((m) => m.defaultPin === user.pin);
  return byPin ? byPin.staffKey : null;
}

export function resolveLeaveStaffKey(
  leave: Pick<StaffLeaveRecord, 'staffKey' | 'nickname' | 'userId'>
): CoreStaffKey | null {
  if (
    leave.staffKey === 'kook' ||
    leave.staffKey === 'kik' ||
    leave.staffKey === 'ked' ||
    leave.staffKey === 'ake'
  ) {
    return leave.staffKey;
  }
  const byAlias = matchStaffKeyByName(leave.nickname);
  if (byAlias) return byAlias;
  const byPin = CORE_STAFF_MEMBERS.find((m) => m.defaultPin === leave.userId);
  return byPin ? byPin.staffKey : null;
}

export function getStaffDisplayName(key: CoreStaffKey): string {
  return (
    CORE_STAFF_MEMBERS.find((m) => m.staffKey === key)?.nickname ?? key
  );
}

export function formatStaffList(keys: CoreStaffKey[]): string {
  if (keys.length === 0) return '-';
  return keys.map(getStaffDisplayName).join(', ');
}

export function getShiftTimesForDate(
  dayOfWeek: number,
  rosterMode: Pick<RosterModeConfig, 'schoolMode' | 'weekendSchool'>
): DailyRoster['shiftTimes'] {
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const shiftATime =
    rosterMode.schoolMode === 'school_holiday'
      ? '07:00-15:00 (เวลา กะ B)'
      : '05:30-13:30';
  const shiftBTime =
    isWeekend && rosterMode.weekendSchool
      ? '05:30-13:30 (เวลา กะ A)'
      : '07:00-15:00';
  return {
    A: shiftATime,
    B: shiftBTime,
    C: '09:00-17:00',
    D: '15:00-23:00',
  };
}

export function parseDateLocal(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function formatDateStrLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLeaveDatesList(
  leave: Pick<StaffLeaveRecord, 'leaveDate' | 'endDate' | 'selectedDates'>
): string[] {
  if (Array.isArray(leave.selectedDates) && leave.selectedDates.length > 0) {
    return leave.selectedDates;
  }
  const startStr = leave.leaveDate;
  const endStr =
    leave.endDate && leave.endDate >= startStr ? leave.endDate : startStr;
  const result: string[] = [];
  const cursor = parseDateLocal(startStr);
  const endDate = parseDateLocal(endStr);
  let guard = 0;
  while (cursor <= endDate && guard < 45) {
    result.push(formatDateStrLocal(cursor));
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return result.length > 0 ? result : [startStr];
}

export function isDateInLeaveRange(
  targetDateStr: string,
  leave: Pick<StaffLeaveRecord, 'leaveDate' | 'endDate' | 'selectedDates'>
): boolean {
  if (Array.isArray(leave.selectedDates) && leave.selectedDates.length > 0) {
    return leave.selectedDates.includes(targetDateStr);
  }
  const start = leave.leaveDate;
  const end = leave.endDate && leave.endDate >= start ? leave.endDate : start;
  return targetDateStr >= start && targetDateStr <= end;
}

/**
 * Weekly fixed off-days (auto-locked without quota deduction):
 * พี่กิ๊ก (kik): Fri (5) | พี่เกด (ked): Thu (4) | พี่กุ๊ก (kook): Sat (6) | พี่เอก (ake): Sun (0)
 */
export function isWeeklyOffDay(
  staffKey: CoreStaffKey | null,
  dateStr: string
): boolean {
  if (!staffKey) return false;
  const day = parseDateLocal(dateStr).getDay();
  return Boolean(NORMAL_WEEKLY_ROSTER[day]?.off?.includes(staffKey));
}

export interface SmartShiftLockInfo {
  locked: boolean;
  absentStaffKey: CoreStaffKey;
  absentNickname: string;
  shiftLabel: string;
  leaveStatus: StaffLeaveRecord['status'];
  lockReasonType?: 'morning_sub' | 'night_watch' | 'thursday_d';
  customMessage?: string;
}

/**
 * Smart Shift-Lock:
 * 1. พี่เลี้ยงทั้ง 4 คนไม่สามารถลาเช้าชนกันได้:
 *    - หากมีผู้ขอลาในวันใด (รออนุมัติหรืออนุมัติแล้ว) ระบบจะล็อกวันของคนที่อยู่กะเช้า (กะ A / กะ B) ในวันนั้นทันที
 *    - พี่กิ๊ก (kik) เป็นคนเดียวที่แทนกะเช้าของ พี่เอก พี่เกด พี่กุ๊ก รวมถึงไนท์วอช จึงถูกล็อกวันเมื่อมีคนลากะเช้า
 *    - พี่กุ๊ก (kook) แทนพี่กิ๊กได้เฉพาะวันพฤหัส (1 วัน) กรณีพี่กิ๊กขอลาตรงกับวันพฤหัส และพี่เอกถูกล็อกวันพฤหัสด้วยเพราะเหลือประจำกะ D เพียงคนเดียว
 * 2. คนที่มีเวรไนท์วอช (ต้องเข้ากะเช้าวันถัดไป) จะไม่สามารถลาในวันที่มีเวรไนท์วอชได้:
 *    - จะลาได้ก็ต่อเมื่อแจ้งลาตรงวันกะเช้าของตัวเอง (หรือเลือกวันกะเช้าวันถัดไปร่วมด้วยกรณีลาหยุดยาว)
 *    - ส่วนคนที่ไม่มีเวรไนท์วอชและไม่ได้อยู่กะเช้า (เช่น พี่เกดวันจันทร์) สามารถลาไปหาหมอ/ลาฉุกเฉินได้โดยไม่ต้องมีคนแทน
 */
export function getSmartShiftLockForDate(params: {
  dateStr: string;
  myStaffKey: CoreStaffKey | null;
  allLeaves: StaffLeaveRecord[];
  selectedDates?: string[];
}): SmartShiftLockInfo | null {
  if (!params.myStaffKey) return null;
  const dayOfWeek = parseDateLocal(params.dateStr).getDay();

  const activeOthers = params.allLeaves.filter(
    (lv) =>
      (lv.status === 'submitted' || lv.status === 'approved') &&
      !isAutoLateDeductionLeave(lv) &&
      lv.requestType !== 'swap' &&
      lv.leaveType !== 'swap' &&
      isDateInLeaveRange(params.dateStr, lv)
  );

  const otherAbsentKeys: CoreStaffKey[] = [];
  for (const lv of activeOthers) {
    const absentKey = resolveLeaveStaffKey(lv);
    if (!absentKey || absentKey === params.myStaffKey) continue;
    if (!otherAbsentKeys.includes(absentKey)) {
      otherAbsentKeys.push(absentKey);
    }
    const subDay = SUBSTITUTION_ROSTERS[absentKey]?.[dayOfWeek];
    if (!subDay) continue;

    if (absentKey === 'kik' && params.myStaffKey === 'ake' && dayOfWeek === 4) {
      return {
        locked: true,
        absentStaffKey: absentKey,
        absentNickname: getStaffDisplayName(absentKey),
        shiftLabel: 'กะ D (15:00-23:00)',
        leaveStatus: lv.status,
        lockReasonType: 'thursday_d',
        customMessage:
          'ช่วงพี่กิ๊กขอลาหยุด วันพฤหัสบดีพี่เกดหยุดประจำสัปดาห์และพี่กุ๊กต้องเข้าเช้าวันพฤหัส+ไนท์วอชแทนพี่กิ๊ก จึงเหลือพี่เอกประจำกะ D เพียงคนเดียวค่ะ',
      };
    }

    if (subDay.shiftA?.includes(params.myStaffKey)) {
      return {
        locked: true,
        absentStaffKey: absentKey,
        absentNickname: getStaffDisplayName(absentKey),
        shiftLabel: 'กะ A (05:30-13:30)',
        leaveStatus: lv.status,
        lockReasonType: 'morning_sub',
        customMessage: `⚠️ ไม่สามารถลาเช้าชนกันได้: ${getStaffDisplayName(
          absentKey
        )} ได้ขอลาหยุดวันที่ ${
          params.dateStr
        } แล้ว โดยตารางกำหนดให้คุณอยู่ กะ A (05:30-13:30) ค่ะ`,
      };
    }
    if (subDay.shiftB?.includes(params.myStaffKey)) {
      return {
        locked: true,
        absentStaffKey: absentKey,
        absentNickname: getStaffDisplayName(absentKey),
        shiftLabel: 'กะ B (07:00-15:00)',
        leaveStatus: lv.status,
        lockReasonType: 'morning_sub',
        customMessage: `⚠️ ไม่สามารถลาเช้าชนกันได้: ${getStaffDisplayName(
          absentKey
        )} ได้ขอลาหยุดวันที่ ${
          params.dateStr
        } แล้ว โดยตารางกำหนดให้คุณอยู่ กะ B (07:00-15:00) ค่ะ`,
      };
    }
  }

  // ตรวจสอบเวรไนท์วอช: คนที่มีเวรไนท์วอชคืนนี้ (ต้องเข้ากะเช้าวันถัดไป) ไม่สามารถลาเฉพาะวันที่มีเวรได้
  const effectiveRoster = computeRosterForDate({
    dateStr: params.dateStr,
    rosterMode: { schoolMode: 'normal', weekendSchool: false },
    absentStaffKeys: otherAbsentKeys,
  });
  const isMorningToday =
    effectiveRoster.shiftA.includes(params.myStaffKey) ||
    effectiveRoster.shiftB.includes(params.myStaffKey);
  const isWeeklyOff = Boolean(
    NORMAL_WEEKLY_ROSTER[dayOfWeek]?.off?.includes(params.myStaffKey)
  );

  if (
    !isMorningToday &&
    !isWeeklyOff &&
    effectiveRoster.nightWatch === params.myStaffKey
  ) {
    const nextDateObj = parseDateLocal(params.dateStr);
    nextDateObj.setDate(nextDateObj.getDate() + 1);
    const nextDateStr = formatDateStrLocal(nextDateObj);
    const nextDayNameTh = THAI_DAY_NAMES[nextDateObj.getDay()] || '';

    const isCoveringMorningNextDay =
      Boolean(params.selectedDates?.includes(nextDateStr)) ||
      params.allLeaves.some(
        (lv) =>
          (lv.status === 'submitted' || lv.status === 'approved') &&
          !isAutoLateDeductionLeave(lv) &&
          lv.requestType !== 'swap' &&
          lv.leaveType !== 'swap' &&
          resolveLeaveStaffKey(lv) === params.myStaffKey &&
          isDateInLeaveRange(nextDateStr, lv)
      );

    if (!isCoveringMorningNextDay) {
      return {
        locked: true,
        absentStaffKey: params.myStaffKey,
        absentNickname: getStaffDisplayName(params.myStaffKey),
        shiftLabel: 'เวรไนท์วอช (เข้าเช้าวันถัดไป)',
        leaveStatus: 'approved',
        lockReasonType: 'night_watch',
        customMessage: `🌙 วันที่ ${params.dateStr} คุณมีเวรไนท์วอช (ต้องเข้ากะเช้าวัน${nextDayNameTh}ที่ ${nextDateStr}) ไม่สามารถลาได้ค่ะ แจ้งลาได้เฉพาะตรงวันกะเช้าของตัวเอง (หรือเลือกวัน${nextDayNameTh}ที่ ${nextDateStr} ด้วยหากต้องการลาหยุดยาว)`,
      };
    }
  }

  return null;
}

export const ANNUAL_LEAVE_QUOTA = 30;

export function countLeaveDaysUsedInYear(
  leaves: StaffLeaveRecord[],
  staffKey: CoreStaffKey,
  year: number
): number {
  const uniqueDates = new Set<string>();
  const yearPrefix = `${year}-`;
  for (const lv of leaves) {
    if (
      lv.status !== 'submitted' &&
      lv.status !== 'approved' &&
      lv.status !== 'acknowledged'
    ) {
      continue;
    }
    if (
      lv.leaveType === 'ot_holiday' ||
      lv.leaveType === 'swap' ||
      lv.requestType === 'swap'
    ) {
      continue;
    }
    const lvKey = resolveLeaveStaffKey(lv);
    if (lvKey !== staffKey) continue;
    for (const d of getLeaveDatesList(lv)) {
      if (d.startsWith(yearPrefix) && !isWeeklyOffDay(staffKey, d)) {
        uniqueDates.add(d);
      }
    }
  }
  return uniqueDates.size;
}

export function getLeaveBreakdownInYear(
  leaves: StaffLeaveRecord[],
  staffKey: CoreStaffKey,
  year: number
): {
  totalUsed: number;
  approvedDays: number;
  pendingDays: number;
  autoLateDays: number;
} {
  const dateStatus = new Map<
    string,
    { status: 'approved' | 'pending'; isAutoLate: boolean }
  >();
  const yearPrefix = `${year}-`;

  for (const lv of leaves) {
    if (
      lv.status !== 'submitted' &&
      lv.status !== 'approved' &&
      lv.status !== 'acknowledged'
    ) {
      continue;
    }
    if (
      lv.leaveType === 'ot_holiday' ||
      lv.leaveType === 'swap' ||
      lv.requestType === 'swap'
    ) {
      continue;
    }
    const lvKey = resolveLeaveStaffKey(lv);
    if (lvKey !== staffKey) continue;

    const isApproved =
      lv.status === 'approved' || lv.status === 'acknowledged';
    const isAutoLate = isAutoLateDeductionLeave(lv);

    for (const d of getLeaveDatesList(lv)) {
      if (!d.startsWith(yearPrefix) || isWeeklyOffDay(staffKey, d)) continue;
      const existing = dateStatus.get(d);
      if (!existing) {
        dateStatus.set(d, {
          status: isApproved ? 'approved' : 'pending',
          isAutoLate,
        });
      } else {
        dateStatus.set(d, {
          status:
            existing.status === 'approved' || isApproved
              ? 'approved'
              : 'pending',
          isAutoLate: existing.isAutoLate || isAutoLate,
        });
      }
    }
  }

  let approvedDays = 0;
  let pendingDays = 0;
  let autoLateDays = 0;
  for (const item of dateStatus.values()) {
    if (item.status === 'approved') approvedDays += 1;
    else pendingDays += 1;
    if (item.isAutoLate) autoLateDays += 1;
  }

  return {
    totalUsed: dateStatus.size,
    approvedDays,
    pendingDays,
    autoLateDays,
  };
}

function swapKeysInArray(
  arr: CoreStaffKey[],
  a: CoreStaffKey,
  b: CoreStaffKey
): CoreStaffKey[] {
  return arr.map((item) => (item === a ? b : item === b ? a : item));
}

// กรณีพิเศษเมื่อ "พี่กิ๊ก" (kik) และ "พี่เอก" (ake) ลาหยุดตรงกัน:
// - วันอังคาร (2): พี่กุ๊กเข้ากะเช้า (กะ A) แทนพี่เอกได้ 1 วัน, พี่เกดอยู่กะ D + ไนท์วอช
// - วันพุธ (3): พี่กุ๊กเข้าเวรไนท์วอชแทนพี่กิ๊กตามปกติ
// - วันพฤหัสบดี (4): พี่กุ๊กเข้ากะเช้าวันพฤหัส + ไนท์วอชในเวรพี่กิ๊ก
const DOUBLE_ABSENCE_KIK_AKE: Record<number, RawDaySchedule> = {
  0: {
    shiftB: ['ked'],
    shiftD: ['kook'],
    off: ['ake', 'kik'],
    nightWatch: 'kook',
    driverMorning: [],
    driverEvening: ['kook'],
  },
  1: {
    shiftA: ['kook'],
    shiftD: ['ked'],
    off: ['kik', 'ake'],
    nightWatch: 'ked',
    driverMorning: ['kook'],
    driverEvening: [],
  },
  2: {
    shiftA: ['kook'],
    shiftD: ['ked'],
    off: ['kik', 'ake'],
    nightWatch: 'ked',
    driverMorning: [],
    driverEvening: ['kook'],
  },
  3: {
    shiftA: ['ked'],
    shiftD: ['kook'],
    off: ['kik', 'ake'],
    nightWatch: 'kook',
    driverMorning: [],
    driverEvening: ['kook'],
  },
  4: {
    shiftA: ['kook'],
    shiftD: [],
    off: ['ked', 'kik', 'ake'],
    nightWatch: 'kook',
    driverMorning: ['kook'],
    driverEvening: ['kook'],
  },
  5: {
    shiftA: ['kook'],
    shiftD: ['ked'],
    off: ['kik', 'ake'],
    nightWatch: 'kook',
    driverMorning: ['kook'],
    driverEvening: [],
  },
  6: {
    shiftB: ['ked'],
    shiftD: [],
    off: ['kook', 'kik', 'ake'],
    nightWatch: 'ked',
    driverMorning: [],
    driverEvening: [],
  },
};

function buildMultiAbsenceSchedule(
  dayOfWeek: number,
  absentKeys: CoreStaffKey[]
): { raw: RawDaySchedule; note?: string } {
  const absentSet = new Set<CoreStaffKey>(absentKeys);
  if (absentSet.has('kik') && absentSet.has('ake') && absentSet.size === 2) {
    const note =
      dayOfWeek === 2
        ? 'พี่กิ๊กลาหยุด · พี่กุ๊กเข้ากะเช้าวันอังคารแทนพี่เอก (1 วัน)'
        : dayOfWeek === 3
        ? 'พี่กิ๊กลาหยุด · พี่กุ๊กเข้าเวรไนท์วอชในเวรพี่กิ๊ก'
        : dayOfWeek === 4
        ? 'พี่กิ๊กลาหยุด · พี่กุ๊กเข้าเช้าวันพฤหัสและไนท์วอชในเวรพี่กิ๊ก'
        : undefined;
    return { raw: DOUBLE_ABSENCE_KIK_AKE[dayOfWeek], note };
  }

  const base = NORMAL_WEEKLY_ROSTER[dayOfWeek];
  const baseOff = new Set<CoreStaffKey>(base.off ?? []);
  const allOff = Array.from(new Set<CoreStaffKey>([...baseOff, ...absentKeys]));
  // พี่กิ๊ก (kik) เป็นคนเดียวที่สามารถแทนกะเช้าและไนท์วอชของทุกคนได้
  const available: CoreStaffKey[] = (
    ['kik', 'ake', 'ked', 'kook'] as CoreStaffKey[]
  ).filter((k) => !absentSet.has(k) && !baseOff.has(k));

  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  const origMorning = (isWeekend ? base.shiftB : base.shiftA) ?? [];
  const keptMorning = origMorning.filter((k) => !absentSet.has(k));
  const morningReplaced = keptMorning.length === 0;
  const morningStaff: CoreStaffKey[] =
    keptMorning.length > 0
      ? keptMorning
      : available.length > 0
      ? [available[0]]
      : !absentSet.has('kik')
      ? ['kik']
      : [];
  const morningSet = new Set(morningStaff);
  const afternoonStaff = available.filter((k) => !morningSet.has(k));

  const nightWatch: CoreStaffKey =
    morningReplaced && morningStaff[0] === 'kik'
      ? 'kik'
      : !absentSet.has(base.nightWatch)
      ? base.nightWatch
      : !absentSet.has('kik')
      ? 'kik'
      : afternoonStaff[0] || morningStaff[0] || available[0] || base.nightWatch;

  return {
    raw: {
      ...(isWeekend ? { shiftB: morningStaff } : { shiftA: morningStaff }),
      shiftD: afternoonStaff,
      off: allOff.filter((k) => !morningSet.has(k)),
      nightWatch,
      driverMorning: (base.driverMorning ?? []).filter((k) => !absentSet.has(k)),
      driverEvening: (base.driverEvening ?? []).filter((k) => !absentSet.has(k)),
    },
  };
}

export function computeRosterForDate(params: {
  dateStr: string;
  rosterMode: Pick<RosterModeConfig, 'schoolMode' | 'weekendSchool'>;
  absentStaffKey?: CoreStaffKey | null;
  absentStaffKeys?: CoreStaffKey[];
  approvedLeaves?: StaffLeaveRecord[];
}): DailyRoster {
  const dateObj = parseDateLocal(params.dateStr);
  const dayOfWeek = dateObj.getDay();
  const dayNameTh = THAI_DAY_NAMES[dayOfWeek] || '';
  const shiftTimes = getShiftTimesForDate(dayOfWeek, params.rosterMode);

  const absentList: CoreStaffKey[] = [];
  const pushAbsent = (k: CoreStaffKey | null | undefined) => {
    if (k && !absentList.includes(k)) absentList.push(k);
  };

  if (params.absentStaffKeys && params.absentStaffKeys.length > 0) {
    params.absentStaffKeys.forEach(pushAbsent);
  } else if (params.absentStaffKey) {
    pushAbsent(params.absentStaffKey);
  }

  let approvedSwap: { a: CoreStaffKey; b: CoreStaffKey } | null = null;

  if (absentList.length === 0 && params.approvedLeaves) {
    const activeToday = params.approvedLeaves.filter(
      (lv) => lv.status === 'approved' && isDateInLeaveRange(params.dateStr, lv)
    );
    const leaveEntries = activeToday.filter(
      (lv) => lv.requestType !== 'swap' && lv.leaveType !== 'swap'
    );
    for (const lv of leaveEntries) {
      pushAbsent(resolveLeaveStaffKey(lv));
    }
    const swapEntry = activeToday.find(
      (lv) => lv.requestType === 'swap' || lv.leaveType === 'swap'
    );
    if (swapEntry && swapEntry.swapWithStaffKey) {
      const a = resolveLeaveStaffKey(swapEntry);
      const b = swapEntry.swapWithStaffKey as CoreStaffKey;
      if (a && b && a !== b) {
        approvedSwap = { a, b };
      }
    }
  }

  const effectiveAbsent: CoreStaffKey | null = absentList[0] ?? null;

  let raw: RawDaySchedule;
  let substitutionNote: string | undefined;
  if (absentList.length >= 2) {
    const multi = buildMultiAbsenceSchedule(dayOfWeek, absentList);
    raw = multi.raw;
    substitutionNote = multi.note;
  } else if (effectiveAbsent) {
    raw = SUBSTITUTION_ROSTERS[effectiveAbsent][dayOfWeek];
    const normalDay = NORMAL_WEEKLY_ROSTER[dayOfWeek];
    const sameMorning =
      JSON.stringify(raw.shiftA ?? []) === JSON.stringify(normalDay.shiftA ?? []) &&
      JSON.stringify(raw.shiftB ?? []) === JSON.stringify(normalDay.shiftB ?? []);
    const sameNightWatch = raw.nightWatch === normalDay.nightWatch;
    const isOff = Boolean(normalDay.off?.includes(effectiveAbsent));
    if (!isOff && sameMorning && sameNightWatch) {
      substitutionNote = `${getStaffDisplayName(
        effectiveAbsent
      )} ไม่มีเวรไนท์วอชและไม่ได้อยู่กะเช้าวันนี้ สามารถลาได้โดยไม่ต้องมีคนแทนกะเช้า/ไนท์วอชค่ะ`;
    }
  } else {
    raw = NORMAL_WEEKLY_ROSTER[dayOfWeek];
  }

  let shiftA = [...(raw.shiftA ?? [])];
  let shiftB = [...(raw.shiftB ?? [])];
  let shiftC = [...(raw.shiftC ?? [])];
  let shiftD = [...(raw.shiftD ?? [])];
  let off = [...(raw.off ?? [])];
  let nightWatch = raw.nightWatch;
  let driverMorning = [...(raw.driverMorning ?? [])];
  let driverEvening = [...(raw.driverEvening ?? [])];

  let swapSummary: string | undefined;
  if (approvedSwap) {
    const { a, b } = approvedSwap;
    shiftA = swapKeysInArray(shiftA, a, b);
    shiftB = swapKeysInArray(shiftB, a, b);
    shiftC = swapKeysInArray(shiftC, a, b);
    shiftD = swapKeysInArray(shiftD, a, b);
    off = swapKeysInArray(off, a, b);
    nightWatch = nightWatch === a ? b : nightWatch === b ? a : nightWatch;
    driverMorning = swapKeysInArray(driverMorning, a, b);
    driverEvening = swapKeysInArray(driverEvening, a, b);
    swapSummary = `แลกกะระหว่าง ${getStaffDisplayName(a)} ↔ ${getStaffDisplayName(b)}`;
  }

  return {
    dayOfWeek,
    dayNameTh,
    shiftA,
    shiftB,
    shiftC,
    shiftD,
    off,
    nightWatch,
    driverMorning,
    driverEvening,
    absentStaffKey: effectiveAbsent,
    absentStaffKeys: absentList,
    substitutionNote,
    swapSummary,
    shiftTimes,
  };
}

export interface PersonalDutySummary {
  shiftCode: 'A' | 'B' | 'C' | 'D' | 'OFF';
  shiftLabel: string;
  headline: string;
  isSubstituting: boolean;
  nightWatchText: string;
}

export function getPersonalDutyForDate(
  staffKey: CoreStaffKey,
  roster: DailyRoster,
  normalRoster: DailyRoster
): PersonalDutySummary {
  let shiftCode: PersonalDutySummary['shiftCode'] = 'OFF';
  let shiftLabel = 'วันหยุดประจำสัปดาห์';

  if (roster.shiftA.includes(staffKey)) {
    shiftCode = 'A';
    shiftLabel = `กะ A (${roster.shiftTimes.A})`;
  } else if (roster.shiftB.includes(staffKey)) {
    shiftCode = 'B';
    shiftLabel = `กะ B (${roster.shiftTimes.B})`;
  } else if (roster.shiftC.includes(staffKey)) {
    shiftCode = 'C';
    shiftLabel = `กะ C (${roster.shiftTimes.C})`;
  } else if (roster.shiftD.includes(staffKey)) {
    shiftCode = 'D';
    shiftLabel = `กะ D (${roster.shiftTimes.D})`;
  }

  let normalShiftCode: PersonalDutySummary['shiftCode'] = 'OFF';
  if (normalRoster.shiftA.includes(staffKey)) normalShiftCode = 'A';
  else if (normalRoster.shiftB.includes(staffKey)) normalShiftCode = 'B';
  else if (normalRoster.shiftC.includes(staffKey)) normalShiftCode = 'C';
  else if (normalRoster.shiftD.includes(staffKey)) normalShiftCode = 'D';

  const absentKeys =
    roster.absentStaffKeys && roster.absentStaffKeys.length > 0
      ? roster.absentStaffKeys
      : roster.absentStaffKey
      ? [roster.absentStaffKey]
      : [];

  const isSubstituting =
    absentKeys.length > 0 &&
    !absentKeys.includes(staffKey) &&
    shiftCode !== normalShiftCode &&
    shiftCode !== 'OFF';

  const isWeeklyOff = roster.off.includes(staffKey);
  if (shiftCode === 'OFF' && !isWeeklyOff) {
    shiftLabel = 'ขับรถรับ-ส่ง / เวรประจำวัน';
  }

  const absentName = absentKeys.map(getStaffDisplayName).join(', ');

  let headline = `วันนี้คุณอยู่ ${shiftLabel}`;
  if (absentKeys.includes(staffKey)) {
    headline = `วันนี้คุณลาหยุด (ระบบคำนวณผู้แทนกะอัตโนมัติแล้ว)`;
  } else if (isSubstituting) {
    headline = `วันนี้คุณเข้าแทน${shiftLabel} แทน${absentName}`;
  } else if (shiftCode === 'OFF') {
    headline = isWeeklyOff
      ? `วันนี้เป็นวันหยุดประจำสัปดาห์ของคุณ`
      : `วันนี้คุณปฏิบัติงานรับ-ส่ง / เวรประจำวัน (ไม่ได้ประจำกะดูแลน้อง)`;
  }

  const isMyNightWatch = roster.nightWatch === staffKey;
  const nightWatchText = isMyNightWatch
    ? `เวรไนท์วอชวันนี้: คุณ (${getStaffDisplayName(roster.nightWatch)})`
    : `เวรไนท์วอชวันนี้: ${getStaffDisplayName(roster.nightWatch)}`;

  return {
    shiftCode,
    shiftLabel,
    headline,
    isSubstituting,
    nightWatchText,
  };
}

export const LATE_GRACE_MINUTES = 30;

export function isAutoLateDeductionLeave(
  leave: Pick<StaffLeaveRecord, 'id' | 'reason'>
): boolean {
  return (
    leave.id.startsWith('late_') ||
    (leave.reason || '').includes('ตัดวันลาอัตโนมัติ') ||
    (leave.reason || '').includes('ตัดวันลาทันที 1 วัน')
  );
}

export function getShiftStartTimeInfo(
  shiftCode: 'A' | 'B' | 'C' | 'D',
  dayOfWeek: number,
  rosterMode: Pick<RosterModeConfig, 'schoolMode' | 'weekendSchool'>
): { hour: number; minute: number; startLabel: string; deadlineLabel: string } {
  const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;
  let hour = 9;
  let minute = 0;

  if (shiftCode === 'A') {
    if (rosterMode.schoolMode === 'school_holiday') {
      hour = 7;
      minute = 0;
    } else {
      hour = 5;
      minute = 30;
    }
  } else if (shiftCode === 'B') {
    if (isWeekend && rosterMode.weekendSchool) {
      hour = 5;
      minute = 30;
    } else {
      hour = 7;
      minute = 0;
    }
  } else if (shiftCode === 'C') {
    hour = 9;
    minute = 0;
  } else if (shiftCode === 'D') {
    hour = 15;
    minute = 0;
  }

  const startLabel = `${String(hour).padStart(2, '0')}:${String(minute).padStart(
    2,
    '0'
  )}`;
  const deadlineObj = new Date(2000, 0, 1, hour, minute + LATE_GRACE_MINUTES);
  const deadlineLabel = `${String(deadlineObj.getHours()).padStart(
    2,
    '0'
  )}:${String(deadlineObj.getMinutes()).padStart(2, '0')}`;

  return { hour, minute, startLabel, deadlineLabel };
}

export function getShiftDeadlineMsForDate(
  dateStr: string,
  shiftCode: 'A' | 'B' | 'C' | 'D',
  rosterMode: Pick<RosterModeConfig, 'schoolMode' | 'weekendSchool'>
): {
  startMs: number;
  deadlineMs: number;
  startLabel: string;
  deadlineLabel: string;
} {
  const d = parseDateLocal(dateStr);
  const info = getShiftStartTimeInfo(shiftCode, d.getDay(), rosterMode);
  const startMs = new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    info.hour,
    info.minute,
    0,
    0
  ).getTime();
  const deadlineMs = startMs + LATE_GRACE_MINUTES * 60 * 1000;
  return {
    startMs,
    deadlineMs,
    startLabel: info.startLabel,
    deadlineLabel: info.deadlineLabel,
  };
}

function getAttendanceTimestampMs(
  createdAt: StaffAttendanceRecord['createdAt'],
  fallbackDateStr: string
): number {
  if (!createdAt) {
    // Optimistic local write before serverTimestamp resolves counts as today
    const todayNow = formatDateStrLocal(new Date());
    return fallbackDateStr === todayNow ? Date.now() : 0;
  }
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'object' && typeof createdAt.seconds === 'number') {
    return createdAt.seconds * 1000;
  }
  return 0;
}

export interface LateStaffEvaluation {
  staffKey: CoreStaffKey;
  nickname: string;
  shiftCode: 'A' | 'B' | 'C' | 'D';
  shiftLabel: string;
  startMs: number;
  deadlineMs: number;
  startLabel: string;
  deadlineLabel: string;
  minutesLate: number;
}

export function evaluateLateStaffForDate(params: {
  dateStr: string;
  nowMs: number;
  rosterMode: Pick<
    RosterModeConfig,
    'schoolMode' | 'weekendSchool' | 'clearedLateKeys'
  >;
  allLeaves: StaffLeaveRecord[];
  attendanceRecords: StaffAttendanceRecord[];
}): LateStaffEvaluation[] {
  const { dateStr, nowMs, rosterMode, allLeaves, attendanceRecords } = params;
  const clearedSet = new Set(rosterMode.clearedLateKeys || []);
  const normalRoster = computeRosterForDate({
    dateStr,
    rosterMode,
    absentStaffKey: null,
  });
  const effectiveRoster = computeRosterForDate({
    dateStr,
    rosterMode,
    approvedLeaves: allLeaves,
  });

  const results: LateStaffEvaluation[] = [];

  for (const member of CORE_STAFF_MEMBERS) {
    const staffKey = member.staffKey;
    if (clearedSet.has(`${staffKey}_${dateStr}`)) continue;
    const duty = getPersonalDutyForDate(
      staffKey,
      effectiveRoster,
      normalRoster
    );
    if (duty.shiftCode === 'OFF') continue;

    const { startMs, deadlineMs, startLabel, deadlineLabel } =
      getShiftDeadlineMsForDate(dateStr, duty.shiftCode, rosterMode);

    if (nowMs <= deadlineMs) continue;

    // Check if an auto-late doc already exists for this staffKey & dateStr (even if rejected/waived)
    const lateDocId = `late_${staffKey}_${dateStr}`;
    const hasAutoLateDoc = allLeaves.some((lv) => lv.id === lateDocId);
    if (hasAutoLateDoc) continue;

    // Check if staff already has submitted/approved leave covering dateStr
    const hasLeaveToday = allLeaves.some(
      (lv) =>
        (lv.status === 'submitted' || lv.status === 'approved') &&
        resolveLeaveStaffKey(lv) === staffKey &&
        isDateInLeaveRange(dateStr, lv)
    );
    if (hasLeaveToday) continue;

    // Check if staff has clocked in (or clocked out / emergency leave) on dateStr
    const hasClockedInToday = attendanceRecords.some((rec) => {
      if (
        rec.actionType !== 'clock_in' &&
        rec.actionType !== 'clock_out' &&
        rec.actionType !== 'emergency_leave'
      ) {
        return false;
      }
      const recKey =
        rec.staffKey === 'kook' ||
        rec.staffKey === 'kik' ||
        rec.staffKey === 'ked' ||
        rec.staffKey === 'ake'
          ? rec.staffKey
          : resolveStaffKey({
              staffKey: '',
              nickname: rec.nickname,
              pin: rec.userId,
            });
      if (recKey !== staffKey) return false;
      const ms = getAttendanceTimestampMs(rec.createdAt, dateStr);
      if (!ms) return false;
      return formatDateStrLocal(new Date(ms)) === dateStr;
    });
    if (hasClockedInToday) continue;

    const minutesLate = Math.max(
      LATE_GRACE_MINUTES + 1,
      Math.floor((nowMs - startMs) / 60000)
    );

    results.push({
      staffKey,
      nickname: member.nickname,
      shiftCode: duty.shiftCode,
      shiftLabel: duty.shiftLabel,
      startMs,
      deadlineMs,
      startLabel,
      deadlineLabel,
      minutesLate,
    });
  }

  return results;
}
