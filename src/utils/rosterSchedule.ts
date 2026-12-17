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
  weeklyOffStaff: CoreStaffKey[];
  nightWatch: CoreStaffKey;
  absentStaffKey?: CoreStaffKey | null;
  absentStaffKeys?: CoreStaffKey[];
  substitutionNote?: string;
  swapSummary?: string;
  weeklyRestLabel?: string;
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
  restLabel?: string;
}

const WEEKLY_REST_LABELS: Partial<Record<number, string>> = {
  4: 'พัก 49 ชม. 30 นาที',
  5: 'พัก 43 ชม. 30 นาที',
  6: 'พัก 49 ชม. 30 นาที',
  0: 'พัก 48 ชม.',
};

// ก. ตารางเวลาทำงานปกติ (7 วัน)
// กะ C (09:00-17:00) มีเฉพาะเสาร์-อาทิตย์เท่านั้น · จันทร์-ศุกร์ไม่มี กะ C
export const NORMAL_WEEKLY_ROSTER: Record<number, RawDaySchedule> = {
  // จันทร์
  1: {
    shiftA: ['kook'],
    shiftC: [],
    shiftD: ['ake', 'ked', 'kik'],
    off: [],
    nightWatch: 'ake',
  },
  // อังคาร
  2: {
    shiftA: ['ake'],
    shiftC: [],
    shiftD: ['ked', 'kook', 'kik'],
    off: [],
    nightWatch: 'ked',
  },
  // พุธ
  3: {
    shiftA: ['ked'],
    shiftC: [],
    shiftD: ['ake', 'kook', 'kik'],
    off: [],
    nightWatch: 'kik',
  },
  // พฤหัสบดี
  4: {
    shiftA: ['kik'],
    shiftC: [],
    shiftD: ['ake', 'kook'],
    off: ['ked'],
    nightWatch: 'kook',
    restLabel: 'พัก 49 ชม. 30 นาที',
  },
  // ศุกร์
  5: {
    shiftA: ['kook'],
    shiftC: [],
    shiftD: ['ake', 'ked'],
    off: ['kik'],
    nightWatch: 'ake',
    restLabel: 'พัก 43 ชม. 30 นาที',
  },
  // เสาร์
  6: {
    shiftB: ['ake'],
    shiftC: ['kik'],
    shiftD: ['ked'],
    off: ['kook'],
    nightWatch: 'ked',
    restLabel: 'พัก 49 ชม. 30 นาที',
  },
  // อาทิตย์
  0: {
    shiftB: ['ked'],
    shiftC: ['kik'],
    shiftD: ['kook'],
    off: ['ake'],
    nightWatch: 'kook',
    restLabel: 'พัก 48 ชม.',
  },
};

// ข. ตารางแทนกะอัตโนมัติเมื่อพี่เลี้ยงลาหยุด (4 กรณี)
// แทนเฉพาะกะเช้า (กะ A และ กะ B) และคำนวณเวรไนท์วอชตามคนเข้ากะเช้าวันถัดไป
export const SUBSTITUTION_ROSTERS: Record<
  CoreStaffKey,
  Record<number, RawDaySchedule>
> = {
  // 1. กรณี "พี่เอก" ลาหยุด (เหลือ พี่กุ๊ก, พี่เกด, พี่กิ๊ก)
  ake: {
    1: {
      shiftA: ['kook'],
      shiftC: [],
      shiftD: ['ked', 'kik'],
      off: ['ake'],
      nightWatch: 'kik',
    },
    2: {
      shiftA: ['kik'],
      shiftC: [],
      shiftD: ['ked', 'kook'],
      off: ['ake'],
      nightWatch: 'ked',
    },
    3: {
      shiftA: ['ked'],
      shiftC: [],
      shiftD: ['kik', 'kook'],
      off: ['ake'],
      nightWatch: 'kik',
    },
    4: {
      shiftA: ['kik'],
      shiftC: [],
      shiftD: ['kook'],
      off: ['ked', 'ake'],
      nightWatch: 'kook',
      restLabel: 'พัก 49 ชม. 30 นาที',
    },
    5: {
      shiftA: ['kook'],
      shiftC: [],
      shiftD: ['ked'],
      off: ['kik', 'ake'],
      nightWatch: 'kik',
      restLabel: 'พัก 41 ชม. 30 นาที',
    },
    6: {
      shiftB: ['kik'],
      shiftC: [],
      shiftD: ['ked'],
      off: ['kook', 'ake'],
      nightWatch: 'ked',
      restLabel: 'พัก 49 ชม. 30 นาที',
    },
    0: {
      shiftB: ['ked'],
      shiftC: ['kik'],
      shiftD: ['kook'],
      off: ['ake'],
      nightWatch: 'kook',
    },
  },

  // 2. กรณี "พี่เกด" ลาหยุด (เหลือ พี่กุ๊ก, พี่เอก, พี่กิ๊ก)
  ked: {
    1: {
      shiftA: ['kook'],
      shiftC: [],
      shiftD: ['ake', 'kik'],
      off: ['ked'],
      nightWatch: 'ake',
    },
    2: {
      shiftA: ['ake'],
      shiftC: [],
      shiftD: ['kik', 'kook'],
      off: ['ked'],
      nightWatch: 'kik',
    },
    3: {
      shiftA: ['kik'],
      shiftC: [],
      shiftD: ['ake', 'kook'],
      off: ['ked'],
      nightWatch: 'kik',
    },
    4: {
      shiftA: ['kik'],
      shiftC: [],
      shiftD: ['ake', 'kook'],
      off: ['ked'],
      nightWatch: 'kook',
    },
    5: {
      shiftA: ['kook'],
      shiftC: [],
      shiftD: ['ake'],
      off: ['kik', 'ked'],
      nightWatch: 'ake',
      restLabel: 'พัก 49 ชม. 30 นาที',
    },
    6: {
      shiftB: ['ake'],
      shiftC: [],
      shiftD: ['kik'],
      off: ['kook', 'ked'],
      nightWatch: 'kik',
      restLabel: 'พัก 49 ชม. 30 นาที',
    },
    0: {
      shiftB: ['kik'],
      shiftC: [],
      shiftD: ['kook'],
      off: ['ake', 'ked'],
      nightWatch: 'kook',
      restLabel: 'พัก 48 ชม.',
    },
  },

  // 3. กรณี "พี่กุ๊ก" ลาหยุด (เหลือ พี่เอก, พี่เกด, พี่กิ๊ก)
  kook: {
    1: {
      shiftA: ['kik'],
      shiftC: [],
      shiftD: ['ake', 'ked'],
      off: ['kook'],
      nightWatch: 'ake',
    },
    2: {
      shiftA: ['ake'],
      shiftC: [],
      shiftD: ['ked', 'kik'],
      off: ['kook'],
      nightWatch: 'ked',
    },
    3: {
      shiftA: ['ked'],
      shiftC: [],
      shiftD: ['ake', 'kik'],
      off: ['kook'],
      nightWatch: 'kik',
    },
    4: {
      shiftA: ['kik'],
      shiftC: [],
      shiftD: ['ake'],
      off: ['ked', 'kook'],
      nightWatch: 'kik',
      restLabel: 'พัก 49 ชม. 30 นาที',
    },
    5: {
      shiftA: ['kik'],
      shiftC: [],
      shiftD: ['ake', 'ked'],
      off: ['kook'],
      nightWatch: 'ake',
    },
    6: {
      shiftB: ['ake'],
      shiftC: [],
      shiftD: ['ked'],
      off: ['kik', 'kook'],
      nightWatch: 'ked',
      restLabel: 'พัก 49 ชม. 30 นาที',
    },
    0: {
      shiftB: ['ked'],
      shiftC: [],
      shiftD: ['kik'],
      off: ['ake', 'kook'],
      nightWatch: 'kik',
      restLabel: 'พัก 48 ชม.',
    },
  },

  // 4. กรณี "พี่กิ๊ก" ลาหยุด (เหลือ พี่กุ๊ก, พี่เอก, พี่เกด)
  kik: {
    1: {
      shiftA: ['kook'],
      shiftC: [],
      shiftD: ['ake', 'ked'],
      off: ['kik'],
      nightWatch: 'ake',
    },
    2: {
      shiftA: ['ake'],
      shiftC: [],
      shiftD: ['ked', 'kook'],
      off: ['kik'],
      nightWatch: 'ked',
    },
    3: {
      shiftA: ['ked'],
      shiftC: [],
      shiftD: ['ake', 'kook'],
      off: ['kik'],
      nightWatch: 'kook',
    },
    4: {
      shiftA: ['kook'],
      shiftC: [],
      shiftD: ['ake'],
      off: ['ked', 'kik'],
      nightWatch: 'kook',
      restLabel: 'พัก 49 ชม. 30 นาที',
    },
    5: {
      shiftA: ['kook'],
      shiftC: [],
      shiftD: ['ake', 'ked'],
      off: ['kik'],
      nightWatch: 'ake',
    },
    6: {
      shiftB: ['ake'],
      shiftC: [],
      shiftD: ['ked'],
      off: ['kook', 'kik'],
      nightWatch: 'ked',
      restLabel: 'พัก 49 ชม. 30 นาที',
    },
    0: {
      shiftB: ['ked'],
      shiftC: ['kook'],
      shiftD: ['kook'],
      off: ['ake', 'kik'],
      nightWatch: 'kook',
      restLabel: 'พัก 48 ชม.',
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
      ? '07:00-15:00 (เปลี่ยนเป็น กะ B)'
      : '05:30-13:30';
  const shiftBTime =
    isWeekend && rosterMode.weekendSchool
      ? '05:30-13:30 (เปลี่ยนเป็น กะ A)'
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
  lockReasonType?: 'morning_sub' | 'night_watch' | 'night_watch_sub' | 'thursday_d';
  customMessage?: string;
}

/**
 * Smart Shift-Lock:
 * 1. ห้ามลากะเช้าชนกัน (มาก่อนได้สิทธิ์ก่อน) โดยอ้างอิงจากฐานข้อมูลตารางแทนกะ 4 กรณี:
 *    - หากมีผู้ขอลาในวันใด (รออนุมัติหรืออนุมัติแล้ว) และตารางแทนกำหนดให้คุณอยู่กะเช้า (กะ A / กะ B)
 *      ระบบจะล็อกวันนั้น รวมถึงล็อกคืนก่อนหน้าที่ต้องเข้าเวรไนท์วอชรับช่วงต่อกะเช้าด้วย
 * 2. คนที่มีเวรไนท์วอช (ต้องเข้ากะเช้าวันถัดไป) จะไม่สามารถกดลาเฉพาะวันที่เข้าไนท์วอชได้:
 *    - ต้องแจ้งลาตรงวันกะเช้าของตัวเอง หรือเลือกวันกะเช้าวันถัดไปร่วมด้วยกรณีลาหยุดยาว
 *    - ส่วนคนที่ไม่มีเวรไนท์วอชและไม่ได้อยู่กะเช้า สามารถขอลาได้ตามปกติ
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
  const nextDateObjForLock = parseDateLocal(params.dateStr);
  nextDateObjForLock.setDate(nextDateObjForLock.getDate() + 1);
  const nextDateStrForLock = formatDateStrLocal(nextDateObjForLock);
  const tomorrowDayOfWeek = nextDateObjForLock.getDay();

  const tomorrowOtherLeaves = params.allLeaves.filter(
    (lv) =>
      (lv.status === 'submitted' || lv.status === 'approved') &&
      !isAutoLateDeductionLeave(lv) &&
      lv.requestType !== 'swap' &&
      lv.leaveType !== 'swap' &&
      isDateInLeaveRange(nextDateStrForLock, lv)
  );
  const activeTomorrowOthers = tomorrowOtherLeaves
    .map((lv) => resolveLeaveStaffKey(lv))
    .filter((k): k is CoreStaffKey => Boolean(k && k !== params.myStaffKey));

  const tomorrowRosterForLock = computeRosterForDate({
    dateStr: nextDateStrForLock,
    rosterMode: { schoolMode: 'normal', weekendSchool: false },
    absentStaffKeys: activeTomorrowOthers,
    skipNightWatchLookahead: true,
  });
  const tomorrowMorningWorker =
    tomorrowRosterForLock.shiftA[0] || tomorrowRosterForLock.shiftB[0];

  const effectiveRoster = computeRosterForDate({
    dateStr: params.dateStr,
    rosterMode: { schoolMode: 'normal', weekendSchool: false },
    absentStaffKeys: otherAbsentKeys,
    skipNightWatchLookahead: true,
  });
  const effectiveNightWatchToday =
    tomorrowMorningWorker || effectiveRoster.nightWatch;

  const isMorningToday =
    effectiveRoster.shiftA.includes(params.myStaffKey) ||
    effectiveRoster.shiftB.includes(params.myStaffKey);
  const isWeeklyOff = Boolean(
    NORMAL_WEEKLY_ROSTER[dayOfWeek]?.off?.includes(params.myStaffKey)
  );

  if (
    !isMorningToday &&
    !isWeeklyOff &&
    effectiveNightWatchToday === params.myStaffKey
  ) {
    const nextDateStr = nextDateStrForLock;
    const nextDayNameTh = THAI_DAY_NAMES[tomorrowDayOfWeek] || '';

    // ตรวจสอบว่ากะเช้าวันพรุ่งนี้ถูกล็อกเพราะต้องเข้าแทน/รักษากะจากใบลาของคนอื่นหรือไม่
    for (const lv of tomorrowOtherLeaves) {
      const tAbsentKey = resolveLeaveStaffKey(lv);
      if (!tAbsentKey || tAbsentKey === params.myStaffKey) continue;
      const tSubDay = SUBSTITUTION_ROSTERS[tAbsentKey]?.[tomorrowDayOfWeek];
      if (!tSubDay) continue;
      if (
        tSubDay.shiftA?.includes(params.myStaffKey) ||
        tSubDay.shiftB?.includes(params.myStaffKey)
      ) {
        return {
          locked: true,
          absentStaffKey: tAbsentKey,
          absentNickname: getStaffDisplayName(tAbsentKey),
          shiftLabel: 'เวรไนท์วอช (รับช่วงต่อกะเช้าวันถัดไป)',
          leaveStatus: lv.status,
          lockReasonType: 'night_watch_sub',
          customMessage: `🌙 ไม่สามารถขอลาซ้อนได้: ${getStaffDisplayName(
            tAbsentKey
          )} ขอลาหยุดวันที่ ${nextDateStr} แล้ว ทำให้คืนวันที่ ${
            params.dateStr
          } คุณต้องเข้าเวรไนท์วอชรับช่วงต่อกะเช้าวัน${nextDayNameTh}ที่ ${nextDateStr} ค่ะ`,
        };
      }
    }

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
        customMessage: `🌙 วันที่ ${params.dateStr} คุณมีเวรไนท์วอช (ต้องเข้ากะเช้าวัน${nextDayNameTh}ที่ ${nextDateStr}) ไม่สามารถลาเฉพาะวันนี้ได้ค่ะ กรุณาแจ้งลาตรงวันกะเช้าของตัวเอง หรือเลือกวัน${nextDayNameTh}ที่ ${nextDateStr} ร่วมด้วยกรณีลาหยุดยาว`,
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
    shiftC: [],
    shiftD: ['kook'],
    off: ['ake', 'kik'],
    nightWatch: 'kook',
  },
  1: {
    shiftA: ['kook'],
    shiftC: [],
    shiftD: ['ked'],
    off: ['kik', 'ake'],
    nightWatch: 'ked',
  },
  2: {
    shiftA: ['kook'],
    shiftC: [],
    shiftD: ['ked'],
    off: ['kik', 'ake'],
    nightWatch: 'ked',
  },
  3: {
    shiftA: ['ked'],
    shiftC: [],
    shiftD: ['kook'],
    off: ['kik', 'ake'],
    nightWatch: 'kik',
  },
  4: {
    shiftA: ['kook'],
    shiftC: [],
    shiftD: [],
    off: ['ked', 'kik', 'ake'],
    nightWatch: 'kook',
  },
  5: {
    shiftA: ['kook'],
    shiftC: [],
    shiftD: ['ked'],
    off: ['kik', 'ake'],
    nightWatch: 'kook',
  },
  6: {
    shiftB: ['ked'],
    shiftC: [],
    shiftD: [],
    off: ['kook', 'kik', 'ake'],
    nightWatch: 'ked',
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
  // พี่กิ๊ก (kik) เป็นคนเดียวที่สามารถแทนกะเช้าของ พี่เอก พี่เกด พี่กุ๊ก ได้ (กะบ่ายไม่ต้องเข้าแทนใคร)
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
  // กะ C มีเฉพาะวันเสาร์-อาทิตย์เท่านั้น
  const shiftC = isWeekend
    ? (base.shiftC ?? []).filter((k) => !absentSet.has(k) && !morningSet.has(k))
    : [];
  const shiftD = (base.shiftD ?? []).filter(
    (k) => !absentSet.has(k) && !morningSet.has(k)
  );

  const nightWatch: CoreStaffKey =
    morningReplaced && morningStaff[0] === 'kik'
      ? 'kik'
      : !absentSet.has(base.nightWatch)
      ? base.nightWatch
      : !absentSet.has('kik')
      ? 'kik'
      : shiftD[0] || shiftC[0] || morningStaff[0] || available[0] || base.nightWatch;

  const keptBaseOff = Array.from(baseOff).filter((k) => !absentSet.has(k));

  return {
    raw: {
      ...(isWeekend ? { shiftB: morningStaff } : { shiftA: morningStaff }),
      shiftC,
      shiftD,
      off: allOff.filter((k) => !morningSet.has(k)),
      nightWatch,
      restLabel: keptBaseOff.length > 0 ? WEEKLY_REST_LABELS[dayOfWeek] : undefined,
    },
  };
}

export function computeRosterForDate(params: {
  dateStr: string;
  rosterMode: Pick<RosterModeConfig, 'schoolMode' | 'weekendSchool'>;
  absentStaffKey?: CoreStaffKey | null;
  absentStaffKeys?: CoreStaffKey[];
  approvedLeaves?: StaffLeaveRecord[];
  skipNightWatchLookahead?: boolean;
  isEarlyMorningNightWatchWindow?: boolean;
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
      (lv) =>
        !isAutoLateDeductionLeave(lv) &&
        lv.requestType !== 'swap' &&
        lv.leaveType !== 'swap'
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

  // กฎเหล็กเวรไนท์วอช:
  // - ช่วง 00:00 - 04:00 น. (กำลังเปิดเช็คอินไนท์วอช) = คนเข้ากะเช้า (กะ A หรือ กะ B) ของเช้าวันนี้
  // - ช่วง 04:01 - 23:59 น. = คนเข้ากะเช้า (กะ A หรือ กะ B) ของวันพรุ่งนี้
  if (params.isEarlyMorningNightWatchWindow) {
    const todayMorningWorker = shiftA[0] || shiftB[0];
    if (todayMorningWorker) {
      nightWatch = todayMorningWorker;
    }
  } else if (!params.skipNightWatchLookahead && params.approvedLeaves) {
    const tomorrowObj = parseDateLocal(params.dateStr);
    tomorrowObj.setDate(tomorrowObj.getDate() + 1);
    const tomorrowStr = formatDateStrLocal(tomorrowObj);
    const tomorrowRoster = computeRosterForDate({
      dateStr: tomorrowStr,
      rosterMode: params.rosterMode,
      approvedLeaves: params.approvedLeaves,
      skipNightWatchLookahead: true,
    });
    const tomorrowMorningWorker =
      tomorrowRoster.shiftA[0] || tomorrowRoster.shiftB[0];
    if (tomorrowMorningWorker) {
      nightWatch = tomorrowMorningWorker;
    }
  }

  let swapSummary: string | undefined;
  if (approvedSwap) {
    const { a, b } = approvedSwap;
    shiftA = swapKeysInArray(shiftA, a, b);
    shiftB = swapKeysInArray(shiftB, a, b);
    shiftC = swapKeysInArray(shiftC, a, b);
    shiftD = swapKeysInArray(shiftD, a, b);
    off = swapKeysInArray(off, a, b);
    nightWatch = nightWatch === a ? b : nightWatch === b ? a : nightWatch;
    swapSummary = `แลกกะระหว่าง ${getStaffDisplayName(a)} ↔ ${getStaffDisplayName(b)}`;
  }

  const weeklyOffStaff = off.filter((k) => !absentList.includes(k));

  return {
    dayOfWeek,
    dayNameTh,
    shiftA,
    shiftB,
    shiftC,
    shiftD,
    off,
    weeklyOffStaff,
    nightWatch,
    absentStaffKey: effectiveAbsent,
    absentStaffKeys: absentList,
    substitutionNote,
    swapSummary,
    weeklyRestLabel: raw.restLabel,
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
  normalRoster: DailyRoster,
  isEarlyMorningNightWatchWindow?: boolean
): PersonalDutySummary {
  let shiftCode: PersonalDutySummary['shiftCode'] = 'OFF';
  let shiftLabel = 'วันหยุดประจำสัปดาห์';

  if (roster.shiftA.includes(staffKey)) {
    shiftCode = 'A';
    shiftLabel = `กะ A (${roster.shiftTimes.A})`;
  } else if (roster.shiftB.includes(staffKey)) {
    shiftCode = 'B';
    shiftLabel = `กะ B (${roster.shiftTimes.B})`;
  } else if (
    roster.shiftC.includes(staffKey) &&
    roster.shiftD.includes(staffKey)
  ) {
    shiftCode = 'C';
    shiftLabel = `กะ C (${roster.shiftTimes.C}) และ กะ D (${roster.shiftTimes.D})`;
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

  const absentName = absentKeys.map(getStaffDisplayName).join(', ');

  let headline = `วันนี้คุณอยู่ ${shiftLabel}`;
  if (absentKeys.includes(staffKey)) {
    headline = `วันนี้คุณลาหยุด (ระบบคำนวณผู้แทนกะอัตโนมัติแล้ว)`;
  } else if (isSubstituting) {
    headline = `วันนี้คุณเข้าแทน${shiftLabel} แทน${absentName}`;
  } else if (shiftCode === 'OFF') {
    headline = isWeeklyOff
      ? `วันนี้เป็นวันหยุดประจำสัปดาห์ของคุณ`
      : `วันนี้ไม่มีกะประจำของคุณ`;
  }

  const isMyNightWatch = roster.nightWatch === staffKey;
  const nightWatchPrefix =
    isEarlyMorningNightWatchWindow === true
      ? 'เวรไนท์วอช (00:00–04:00 น.)'
      : isEarlyMorningNightWatchWindow === false
      ? 'เวรไนท์วอชคืนนี้'
      : 'เวรไนท์วอชวันนี้';
  const nightWatchText = isMyNightWatch
    ? `${nightWatchPrefix}: คุณ (${getStaffDisplayName(roster.nightWatch)})`
    : `${nightWatchPrefix}: ${getStaffDisplayName(roster.nightWatch)}`;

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

export const MORNING_FIXED_DEADLINE_HOUR = 7;
export const MORNING_FIXED_DEADLINE_MINUTE = 30;

export function getShiftStartTimeInfo(
  shiftCode: 'A' | 'B' | 'C' | 'D',
  dayOfWeek: number,
  rosterMode: Pick<RosterModeConfig, 'schoolMode' | 'weekendSchool'>
): {
  hour: number;
  minute: number;
  deadlineHour: number;
  deadlineMinute: number;
  startLabel: string;
  deadlineLabel: string;
  isMorningGraceExtended: boolean;
} {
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

  const isMorningGraceExtended = shiftCode === 'A' || shiftCode === 'B';
  const startLabel = `${String(hour).padStart(2, '0')}:${String(minute).padStart(
    2,
    '0'
  )}`;
  const deadlineObj = isMorningGraceExtended
    ? new Date(
        2000,
        0,
        1,
        MORNING_FIXED_DEADLINE_HOUR,
        MORNING_FIXED_DEADLINE_MINUTE
      )
    : new Date(2000, 0, 1, hour, minute + LATE_GRACE_MINUTES);
  const deadlineHour = deadlineObj.getHours();
  const deadlineMinute = deadlineObj.getMinutes();
  const deadlineLabel = `${String(deadlineHour).padStart(2, '0')}:${String(
    deadlineMinute
  ).padStart(2, '0')}`;

  return {
    hour,
    minute,
    deadlineHour,
    deadlineMinute,
    startLabel,
    deadlineLabel,
    isMorningGraceExtended,
  };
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
  isMorningGraceExtended: boolean;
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
  const deadlineMs = info.isMorningGraceExtended
    ? new Date(
        d.getFullYear(),
        d.getMonth(),
        d.getDate(),
        info.deadlineHour,
        info.deadlineMinute,
        0,
        0
      ).getTime()
    : startMs + LATE_GRACE_MINUTES * 60 * 1000;
  return {
    startMs,
    deadlineMs,
    startLabel: info.startLabel,
    deadlineLabel: info.deadlineLabel,
    isMorningGraceExtended: info.isMorningGraceExtended,
  };
}

export const FORGOT_TAP_CLOCK_OUT_COMPENSATION_MINUTES = 15;

export function getForgotTapClockOutUnlockMs(params: {
  dateStr: string;
  shiftCode?: PersonalDutySummary['shiftCode'];
  shiftLabel?: string;
  rosterMode: Pick<RosterModeConfig, 'schoolMode' | 'weekendSchool'>;
  clockInMs: number;
}): {
  unlockMs: number;
  unlockLabel: string;
  normalEndLabel: string;
} {
  const { dateStr, shiftCode, shiftLabel, rosterMode, clockInMs } = params;
  const eightHoursMs = 8 * 3600 * 1000;
  const compensationMs = FORGOT_TAP_CLOCK_OUT_COMPENSATION_MINUTES * 60 * 1000;

  let resolvedShiftCode: 'A' | 'B' | 'C' | 'D' | null =
    shiftCode === 'A' || shiftCode === 'B' || shiftCode === 'C' || shiftCode === 'D'
      ? shiftCode
      : null;

  if (!resolvedShiftCode && shiftLabel) {
    const codeMatch = shiftLabel.match(/กะ\s*([ABCD])/);
    if (codeMatch) {
      resolvedShiftCode = codeMatch[1] as 'A' | 'B' | 'C' | 'D';
    }
  }

  let normalEndMs: number | null = null;
  if (resolvedShiftCode) {
    const { startMs } = getShiftDeadlineMsForDate(
      dateStr,
      resolvedShiftCode,
      rosterMode
    );
    normalEndMs = startMs + eightHoursMs;
  } else if (shiftLabel) {
    const timeRangeMatch = shiftLabel.match(
      /(\d{2}):(\d{2})\s*-\s*(\d{2}):(\d{2})/
    );
    if (timeRangeMatch) {
      const startH = Number(timeRangeMatch[1]);
      const startM = Number(timeRangeMatch[2]);
      const endH = Number(timeRangeMatch[3]);
      const endM = Number(timeRangeMatch[4]);
      const d = parseDateLocal(dateStr);
      const endDate = new Date(
        d.getFullYear(),
        d.getMonth(),
        d.getDate(),
        endH,
        endM,
        0,
        0
      );
      if (endH * 60 + endM <= startH * 60 + startM) {
        endDate.setDate(endDate.getDate() + 1);
      }
      normalEndMs = endDate.getTime();
    }
  }

  if (normalEndMs === null) {
    normalEndMs = clockInMs + eightHoursMs;
  }

  const unlockMs = normalEndMs + compensationMs;
  const formatTime = (ms: number) => {
    const dt = new Date(ms);
    return `${String(dt.getHours()).padStart(2, '0')}:${String(
      dt.getMinutes()
    ).padStart(2, '0')}`;
  };

  return {
    unlockMs,
    unlockLabel: formatTime(unlockMs),
    normalEndLabel: formatTime(normalEndMs),
  };
}

export function getEffectiveAttendanceTimestampMs(
  rec: Pick<StaffAttendanceRecord, 'adjustedTimestampMs' | 'createdAt'>,
  fallbackDateStr?: string
): number {
  if (
    typeof rec.adjustedTimestampMs === 'number' &&
    rec.adjustedTimestampMs > 0
  ) {
    return rec.adjustedTimestampMs;
  }
  const createdAt = rec.createdAt;
  if (!createdAt) {
    if (fallbackDateStr) {
      const todayNow = formatDateStrLocal(new Date());
      return fallbackDateStr === todayNow ? Date.now() : 0;
    }
    return 0;
  }
  if (createdAt instanceof Date) return createdAt.getTime();
  if (typeof createdAt === 'object') {
    const obj = createdAt as { seconds?: number; toMillis?: () => number };
    if (typeof obj.toMillis === 'function') return obj.toMillis();
    if (typeof obj.seconds === 'number') return obj.seconds * 1000;
  }
  return 0;
}

export function deriveDailyBoardCode(dateStr: string): string {
  const clean = (dateStr || formatDateStrLocal(new Date())).slice(0, 10);
  const seedStr = `BARNHEM_ATT_${clean}_BOARD_CODE_2025`;
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  let num = (hash >>> 0) % 10000;
  if (num === 1942 || num === 0) {
    num = 2749;
  }
  return String(num).padStart(4, '0');
}

export function resolveEffectiveDailyBoardCode(
  rosterMode:
    | Pick<RosterModeConfig, 'dailyBoardCode' | 'dailyBoardCodeDate'>
    | null
    | undefined,
  dateStr: string
): string {
  const cleanDate = dateStr.slice(0, 10);
  if (
    rosterMode?.dailyBoardCodeDate === cleanDate &&
    typeof rosterMode.dailyBoardCode === 'string' &&
    /^\d{4}$/.test(rosterMode.dailyBoardCode)
  ) {
    return rosterMode.dailyBoardCode;
  }
  return deriveDailyBoardCode(cleanDate);
}

export function generateNewDailyBoardCode(excludeCode?: string): string {
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const n = 1000 + Math.floor(Math.random() * 9000);
    const code = String(n);
    if (code !== '1942' && code !== excludeCode) {
      return code;
    }
  }
  return excludeCode === '4829' ? '7351' : '4829';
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
      if (rec.approvalStatus === 'rejected') return false;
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
      const ms = getEffectiveAttendanceTimestampMs(rec, dateStr);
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
