import {
  BUILT_IN_KIDS,
  MorningCheckinRecord,
  RoutineButtonConfig,
  RoutineLogRecord,
  RoutineMemberPenaltySummary,
  RoutineMode,
  RoutinePenaltyType,
  RoutineSystemConfig,
  RoutineVerificationMethod,
} from '../types';

// Exact 15 Kids PIN groupings per BARNHEM specification
export const LITTLE_KIDS_PINS = ['1000', '2000', '3000', '4000', '5000']; // เก้า, บาส, ลีโอ, เพชร, หยก
export const BOW_PIN = '9090'; // พี่ใหญ่ โบว์ (ไปโรงเรียนพร้อมเด็กเล็ก)
export const SUEA_PIN = '1012'; // พี่ใหญ่ เสือ (ไปฝึกงาน — แยกเฉพาะ 2 ปุ่ม)

export const LITTLE_WITH_BOW_PINS = [...LITTLE_KIDS_PINS, BOW_PIN];
export const BIG_MOBILE_PINS = ['3674', '8042', '2111', '2424', '2279', '2703']; // กวาง, แบงค์, ใบเตย, ยิ้ม, ฟ้า, แตงโม
export const BIG_NO_MOBILE_PINS = ['2855', '0311']; // แน็ก, ฟา
export const BIG_ALL_PINS = [...BIG_MOBILE_PINS, ...BIG_NO_MOBILE_PINS]; // 8 พี่โต
export const MOBILE_WITH_BOW_PINS = [BOW_PIN, ...BIG_MOBILE_PINS]; // 7 คนมีมือถือ (ไม่รวมเสือ)
export const BIG_AND_BOW_PINS = [BOW_PIN, ...BIG_ALL_PINS]; // 9 คน (โบว์ + พี่โต 8 คน ไม่รวมเสือ)
export const ALL_NON_SUEA_PINS = [...LITTLE_KIDS_PINS, BOW_PIN, ...BIG_ALL_PINS]; // 14 คน (ไม่รวมเสือ)

export const ROUTINE_MODE_LABELS: Record<RoutineMode, string> = {
  school: 'โหมดไปโรงเรียน',
  holiday: 'โหมดวันหยุด',
  weekend: 'โหมดวันหยุดสุดสัปดาห์',
  wakeup: 'โหมดเช็คอินตื่นนอน',
};

export const ROUTINE_VERIFICATION_LABELS: Record<RoutineVerificationMethod, string> = {
  nanny_unlock_persistent: 'วิธี 1: พี่เลี้ยงปลดล็อก 1 ครั้ง ค้างรายชื่อกดต่อเนื่อง',
  instant_tap: 'วิธี 2: รายชื่อขึ้นเอง น้องจิ้มกดชื่อตัวเองทันที',
  name_then_pin: 'วิธี 3: จิ้มชื่อแล้วใส่รหัส PIN ของตัวเอง',
  photo_only: 'วิธี 4: ถ่ายรูปเช็กอินเท่านั้น',
  creator_random_code: 'วิธี 5: ใส่รหัสสุ่มจากผู้สร้าง (ไม่ระบุตัวตน)',
};

export const ROUTINE_VERIFICATION_SHORT_LABELS: Record<RoutineVerificationMethod, string> = {
  nanny_unlock_persistent: 'พี่เลี้ยงปลดล็อก 1 ครั้ง',
  instant_tap: 'จิ้มชื่อยืนยันทันที',
  name_then_pin: 'จิ้มชื่อ + PIN ส่วนตัว',
  photo_only: 'ถ่ายรูปเช็กอิน',
  creator_random_code: 'รหัสสุ่มผู้สร้าง',
};

export const ROUTINE_PENALTY_LABELS: Record<RoutinePenaltyType, string> = {
  fine: 'ค่าปรับ (บาท)',
  deduct_free_day: 'หักวันฟรีเดย์ 1 วัน',
  clean_kitchen: 'ทำความสะอาดครัว',
};

export const THAI_DAY_SHORT = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];

export function generateAnonymousCode(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return String(num);
}

export const DEFAULT_ROUTINE_BUTTONS: RoutineButtonConfig[] = [
  // === 1. โหมดไปโรงเรียน (8 ปุ่ม) ===
  {
    id: 'school_little_breakfast',
    mode: 'school',
    period: 'เช้า',
    emoji: '🍚',
    title: 'เด็กเล็กกินข้าวเช้า',
    ruleStart: '06:30',
    ruleEnd: '06:40',
    lateStart: '06:41',
    showStart: '06:00',
    showEnd: '07:10',
    memberPins: LITTLE_WITH_BOW_PINS,
    selectionMode: 'fixed_list',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '4821',
    penaltyType: 'clean_kitchen',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 1,
  },
  {
    id: 'school_little_go',
    mode: 'school',
    period: 'เช้า',
    emoji: '🎒',
    title: 'เด็กเล็กไปโรงเรียน',
    ruleStart: '06:45',
    ruleEnd: '07:01',
    lateStart: '07:02',
    showStart: '06:15',
    showEnd: '07:31',
    memberPins: LITTLE_WITH_BOW_PINS,
    selectionMode: 'fixed_list',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '5190',
    penaltyType: 'fine',
    finePerMinute: 5,
    maxFineBaht: 20,
    enabled: true,
    sortOrder: 2,
  },
  {
    id: 'school_big_go',
    mode: 'school',
    period: 'เช้า',
    emoji: '🎒',
    title: 'เด็กโตไปโรงเรียน',
    ruleStart: '07:10',
    ruleEnd: '07:21',
    lateStart: '07:22',
    showStart: '06:40',
    showEnd: '07:51',
    memberPins: BIG_ALL_PINS,
    selectionMode: 'fixed_list',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '7342',
    penaltyType: 'fine',
    finePerMinute: 5,
    maxFineBaht: 50,
    enabled: true,
    sortOrder: 3,
  },
  {
    id: 'school_return_phone',
    mode: 'school',
    period: 'เย็น',
    emoji: '🏠',
    title: 'กลับบ้าน + เก็บมือถือ',
    ruleStart: '15:00',
    ruleEnd: '18:30',
    lateStart: '18:31',
    showStart: '14:55',
    showEnd: '18:35',
    memberPins: MOBILE_WITH_BOW_PINS,
    selectionMode: 'fixed_list',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '6018',
    penaltyType: 'deduct_free_day',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 4,
  },
  {
    id: 'school_uniform_phone_pc',
    mode: 'school',
    period: 'เย็น',
    emoji: '👕',
    title: 'ตรวจชุด + ขอรับมือถือ +ใช้คอม',
    ruleStart: '18:30',
    ruleEnd: '21:00',
    lateStart: '21:01',
    showStart: '18:25',
    showEnd: '21:05',
    memberPins: BIG_AND_BOW_PINS,
    selectionMode: 'fixed_list',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '3914',
    penaltyType: 'clean_kitchen',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 5,
  },
  {
    id: 'school_cartoon',
    mode: 'school',
    period: 'ค่ำ',
    emoji: '📺',
    title: 'ลงทะเบียนดูการ์ตูน',
    ruleStart: '19:45',
    ruleEnd: '20:00',
    lateStart: '20:01',
    showStart: '19:40',
    showEnd: '20:05',
    memberPins: LITTLE_KIDS_PINS,
    selectionMode: 'fixed_list',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '2845',
    penaltyType: 'clean_kitchen',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 6,
  },
  {
    id: 'school_homework_extend',
    mode: 'school',
    period: 'ค่ำ',
    emoji: '📚',
    title: 'ขอขยายเวลาทำการบ้าน',
    ruleStart: '20:30',
    ruleEnd: '20:45',
    lateStart: '20:46',
    showStart: '20:25',
    showEnd: '20:50',
    memberPins: MOBILE_WITH_BOW_PINS,
    selectionMode: 'fixed_list',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '8420',
    penaltyType: 'deduct_free_day',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 7,
  },
  {
    id: 'school_bedtime_extend',
    mode: 'school',
    period: 'ค่ำ',
    emoji: '🛌',
    title: 'เก็บมือถือ & เข้านอน (ขยายเวลา)',
    ruleStart: '20:30',
    ruleEnd: '22:45',
    lateStart: '22:46',
    showStart: '20:25',
    showEnd: '22:50',
    memberPins: ALL_NON_SUEA_PINS,
    selectionMode: 'custom_selectable',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '9104',
    penaltyType: 'deduct_free_day',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 8,
  },

  // === 2. โหมดเช็คอินตื่นนอน (แยกเฉพาะโหมดตื่นนอน) ===
  {
    id: 'holiday_sunday_wakeup',
    mode: 'wakeup',
    period: 'เช้า (วันอาทิตย์)',
    emoji: '⏰',
    title: 'เช็คอินตื่นนอน',
    ruleStart: '08:00',
    ruleEnd: '08:20',
    lateStart: '08:21',
    showStart: '07:55',
    showEnd: '08:25',
    daysOfWeek: [0],
    memberPins: ALL_NON_SUEA_PINS,
    selectionMode: 'custom_selectable',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '1753',
    penaltyType: 'fine',
    finePerMinute: 5,
    maxFineBaht: 20,
    enabled: true,
    sortOrder: 9,
  },

  // === 3. โหมดวันหยุด (2 ปุ่ม) ===
  {
    id: 'holiday_phone_extend',
    mode: 'holiday',
    period: 'ค่ำ',
    emoji: '🌙',
    title: 'ขอขยายเวลาใช้มือถือ',
    ruleStart: '19:00',
    ruleEnd: '20:45',
    lateStart: '20:46',
    showStart: '18:55',
    showEnd: '20:50',
    memberPins: MOBILE_WITH_BOW_PINS,
    selectionMode: 'fixed_list',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '6532',
    penaltyType: 'deduct_free_day',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 10,
  },
  {
    id: 'holiday_bedtime',
    mode: 'holiday',
    period: 'ค่ำ',
    emoji: '🛌',
    title: 'เก็บมือถือ & เข้านอน',
    ruleStart: '19:30',
    ruleEnd: '21:00',
    lateStart: '21:01',
    showStart: '19:25',
    showEnd: '21:05',
    memberPins: BIG_AND_BOW_PINS,
    selectionMode: 'fixed_list',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '4498',
    penaltyType: 'deduct_free_day',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 11,
  },

  // === 3. โหมดวันหยุดสุดสัปดาห์ (2 ปุ่ม) ===
  {
    id: 'weekend_uniform_phone',
    mode: 'weekend',
    period: 'เย็นวันหยุดสุดสัปดาห์',
    emoji: '👕',
    title: 'ตรวจชุด + ขอรับมือถือ',
    ruleStart: '18:15',
    ruleEnd: '20:30',
    lateStart: '20:31',
    showStart: '18:10',
    showEnd: '20:35',
    memberPins: ALL_NON_SUEA_PINS,
    selectionMode: 'custom_selectable',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '3091',
    penaltyType: 'clean_kitchen',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 12,
  },
  {
    id: 'weekend_bedtime',
    mode: 'weekend',
    period: 'ค่ำ',
    emoji: '🛌',
    title: 'เก็บมือถือ & เข้านอน',
    ruleStart: '19:30',
    ruleEnd: '21:00',
    lateStart: '21:01',
    showStart: '19:25',
    showEnd: '21:05',
    memberPins: BIG_AND_BOW_PINS,
    selectionMode: 'fixed_list',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: '7741',
    penaltyType: 'deduct_free_day',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 13,
  },

  // === 4. กติกาเฉพาะของ "เสือ" (ไปฝึกงาน — เฉพาะ 2 ปุ่มนี้เท่านั้น ไม่ปนกับคนอื่น) ===
  {
    id: 'suea_sunday_wakeup',
    mode: 'suea_special',
    period: 'เช้าวันอาทิตย์',
    emoji: '⏰',
    title: 'เช็คอินตื่นนอน (เสือ)',
    ruleStart: '08:00',
    ruleEnd: '08:20',
    lateStart: '08:21',
    showStart: '07:55',
    showEnd: '08:25',
    daysOfWeek: [0],
    memberPins: [SUEA_PIN],
    selectionMode: 'fixed_list',
    isSueaOnly: true,
    verificationMethod: 'instant_tap',
    anonymousCode: '1092',
    penaltyType: 'fine',
    finePerMinute: 5,
    maxFineBaht: 20,
    enabled: true,
    sortOrder: 14,
  },
  {
    id: 'suea_bedtime_nightly',
    mode: 'suea_special',
    period: 'ทุกคืน (เว้นเสาร์)',
    emoji: '🛌',
    title: 'เก็บมือถือ & เข้านอน (เสือ)',
    ruleStart: '21:00',
    ruleEnd: '22:45',
    lateStart: '22:46',
    showStart: '20:55',
    showEnd: '22:50',
    daysOfWeek: [0, 1, 2, 3, 4, 5], // ทุกคืน ยกเว้นวันเสาร์ (day 6 วันฟรีเดย์)
    memberPins: [SUEA_PIN],
    selectionMode: 'fixed_list',
    isSueaOnly: true,
    verificationMethod: 'instant_tap',
    anonymousCode: '8812',
    penaltyType: 'deduct_free_day',
    finePerMinute: 0,
    maxFineBaht: 0,
    enabled: true,
    sortOrder: 15,
  },
];

export const DEFAULT_ROUTINE_CONFIG: RoutineSystemConfig = {
  activeMode: 'school',
  buttons: DEFAULT_ROUTINE_BUTTONS,
  lastAutoCleanupCycleKey: '',
  lastFridaySummaryCycleKey: '',
  instantTapDefaultApplied: true,
  wakeupMovedToWakeupModeApplied: true,
  showWindow5MinApplied: true,
  kidQrPrimaryEnabled: true,
  kidQrBackupEnabled: false,
};

export function parseHHMMToMinutes(hhmm: string): number {
  const parts = (hhmm || '').split(':');
  if (parts.length !== 2) return 0;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(23 * 60 + 59, h * 60 + m));
}

export function shiftHHMM(hhmm: string, deltaMinutes: number): string {
  const base = parseHHMMToMinutes(hhmm);
  const clamped = Math.max(0, Math.min(23 * 60 + 59, base + deltaMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function isMorningSchoolRoutineButton(
  button: Pick<RoutineButtonConfig, 'id' | 'mode' | 'period' | 'isSueaOnly'>
): boolean {
  if (button.isSueaOnly) return false;
  if (button.mode !== 'school') return false;
  return (
    button.id === 'school_little_breakfast' ||
    button.id === 'school_little_go' ||
    button.id === 'school_big_go' ||
    button.period.trim() === 'เช้า'
  );
}

export function isMorningRoutineActivity(
  button: Pick<
    RoutineButtonConfig,
    'id' | 'mode' | 'period' | 'isSueaOnly' | 'ruleStart'
  >
): boolean {
  if (isMorningSchoolRoutineButton(button)) return true;
  if ((button.period || '').includes('เช้า')) return true;
  return parseHHMMToMinutes(button.ruleStart) < 12 * 60;
}

export function isExcusedRoutineLeaveLog(
  log: Pick<RoutineLogRecord, 'isExcusedLeave' | 'penaltyLabel'>
): boolean {
  return Boolean(log.isExcusedLeave) || (log.penaltyLabel || '').startsWith('ลา');
}

export function getShowWindowMarginMinutes(
  button: Pick<RoutineButtonConfig, 'id' | 'mode' | 'period' | 'isSueaOnly'>
): number {
  return isMorningSchoolRoutineButton(button) ? 30 : 5;
}

export function computeRecommendedShowWindow(
  button: Pick<
    RoutineButtonConfig,
    'id' | 'mode' | 'period' | 'isSueaOnly' | 'ruleStart' | 'ruleEnd'
  >
): { showStart: string; showEnd: string } {
  const margin = getShowWindowMarginMinutes(button);
  return {
    showStart: shiftHHMM(button.ruleStart, -margin),
    showEnd: shiftHHMM(button.ruleEnd, margin),
  };
}

export function isWithinTimeWindow(
  now: Date,
  startHHMM: string,
  endHHMM: string
): boolean {
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = parseHHMMToMinutes(startHHMM);
  const end = parseHHMMToMinutes(endHHMM);
  if (end >= start) {
    return cur >= start && cur <= end;
  }
  return cur >= start || cur <= end;
}

export function isButtonScheduledDay(
  button: RoutineButtonConfig,
  now: Date
): boolean {
  if (!button.daysOfWeek || button.daysOfWeek.length === 0) return true;
  return button.daysOfWeek.includes(now.getDay());
}

export function isButtonVisibleNow(
  button: RoutineButtonConfig,
  activeMode: RoutineMode,
  now: Date
): boolean {
  if (!button.enabled) return false;
  const modeMatch = button.isSueaOnly
    ? true
    : button.mode === activeMode;
  if (!modeMatch) return false;
  if (!isButtonScheduledDay(button, now)) return false;
  return isWithinTimeWindow(now, button.showStart, button.showEnd);
}

export function isWakeupRoutineButton(
  button: Pick<RoutineButtonConfig, 'id' | 'mode' | 'title'>
): boolean {
  return (
    button.id === 'holiday_sunday_wakeup' ||
    button.id === 'suea_sunday_wakeup' ||
    button.mode === 'wakeup' ||
    (button.title || '').includes('เช็คอินตื่นนอน')
  );
}

export function getMorningCheckinPinsForDate(
  morningCheckins: MorningCheckinRecord[],
  dateKey: string
): Set<string> {
  const set = new Set<string>();
  for (const row of morningCheckins) {
    if (row.checkedInDate === dateKey && row.userId) {
      set.add(row.userId);
    }
  }
  return set;
}

export function getRoutineWakeupPinsForDate(
  routineConfig: RoutineSystemConfig,
  logs: RoutineLogRecord[],
  dateKey: string
): Set<string> {
  const wakeupButtonIds = new Set(
    routineConfig.buttons
      .filter((b) => isWakeupRoutineButton(b))
      .map((b) => b.id)
  );
  const set = new Set<string>();
  for (const log of logs) {
    if (log.dateKey !== dateKey) continue;
    const isWakeupLog =
      wakeupButtonIds.has(log.buttonId) ||
      log.buttonId === 'holiday_sunday_wakeup' ||
      log.buttonId === 'suea_sunday_wakeup' ||
      log.mode === 'wakeup' ||
      (log.buttonTitle || '').includes('เช็คอินตื่นนอน');
    if (isWakeupLog && log.userId) {
      set.add(log.userId);
    }
  }
  return set;
}

export function getCompletedPinsForButtonToday(
  buttonId: string,
  dateKey: string,
  logs: RoutineLogRecord[],
  morningSync?: {
    isWakeupButton?: boolean;
    morningCheckins?: MorningCheckinRecord[];
  }
): Set<string> {
  const set = new Set<string>();
  for (const log of logs) {
    if (log.buttonId === buttonId && log.dateKey === dateKey) {
      set.add(log.userId);
    }
  }
  if (morningSync?.isWakeupButton && morningSync.morningCheckins) {
    for (const row of morningSync.morningCheckins) {
      if (row.checkedInDate === dateKey && row.userId) {
        set.add(row.userId);
      }
    }
  }
  return set;
}

export function getExcusedLeavePinsForButtonToday(
  buttonId: string,
  dateKey: string,
  logs: RoutineLogRecord[]
): Set<string> {
  const set = new Set<string>();
  for (const log of logs) {
    if (
      log.buttonId === buttonId &&
      log.dateKey === dateKey &&
      isExcusedRoutineLeaveLog(log)
    ) {
      set.add(log.userId);
    }
  }
  return set;
}

export function isButtonAllCompleted(
  button: RoutineButtonConfig,
  completedPins: Set<string>
): boolean {
  if (button.memberPins.length === 0) return false;
  return button.memberPins.every((pin) => completedPins.has(pin));
}

export function evaluateRoutineLateness(
  button: RoutineButtonConfig,
  now: Date
): {
  isLate: boolean;
  lateMinutes: number;
  penaltyType: RoutinePenaltyType;
  penaltyLabel: string;
  fineBaht: number;
} {
  const curMin = now.getHours() * 60 + now.getMinutes();
  const endMin = parseHHMMToMinutes(button.ruleEnd);
  const lateStartMin = button.lateStart
    ? parseHHMMToMinutes(button.lateStart)
    : endMin + 1;

  if (curMin < lateStartMin) {
    return {
      isLate: false,
      lateMinutes: 0,
      penaltyType: button.penaltyType,
      penaltyLabel: 'ตรงเวลา',
      fineBaht: 0,
    };
  }

  // Inclusive minute count starting at lateStart (e.g., 07:02 = 1 min late)
  const lateMinutes = Math.max(1, curMin - lateStartMin + 1);

  if (button.penaltyType === 'deduct_free_day') {
    return {
      isLate: true,
      lateMinutes,
      penaltyType: 'deduct_free_day',
      penaltyLabel: `สาย ${lateMinutes} นาที · หักวันฟรีเดย์ 1 วัน`,
      fineBaht: 0,
    };
  }

  if (button.penaltyType === 'clean_kitchen') {
    return {
      isLate: true,
      lateMinutes,
      penaltyType: 'clean_kitchen',
      penaltyLabel: `สาย ${lateMinutes} นาที · ทำความสะอาดครัว`,
      fineBaht: 0,
    };
  }

  const perMin = Math.max(0, Number(button.finePerMinute) || 0);
  const maxFine = Math.max(0, Number(button.maxFineBaht) || 0);
  let fine = perMin > 0 ? lateMinutes * perMin : maxFine;
  if (maxFine > 0) {
    fine = Math.min(maxFine, fine);
  }

  return {
    isLate: true,
    lateMinutes,
    penaltyType: 'fine',
    penaltyLabel:
      fine > 0
        ? `สาย ${lateMinutes} นาที · ปรับ ${fine} บ.`
        : `สาย ${lateMinutes} นาที`,
    fineBaht: fine,
  };
}

export function formatDateKeyLocal(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Weekly cycle starts Sunday (00:00) and summarizes Friday 22:45.
 * Returns the Sunday YYYY-MM-DD key for the cycle containing `date`.
 */
export function getWeekCycleKey(date = new Date()): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay(); // 0 = Sun ... 6 = Sat
  copy.setDate(copy.getDate() - day);
  return formatDateKeyLocal(copy);
}

export function getPreviousWeekCycleKey(date = new Date()): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay();
  copy.setDate(copy.getDate() - day - 7);
  return formatDateKeyLocal(copy);
}

export function formatWeekCyclePeriodLabel(weekKey: string): string {
  const [y, m, d] = weekKey.split('-').map(Number);
  if (!y || !m || !d) return weekKey;
  const sun = new Date(y, m - 1, d);
  const fri = new Date(y, m - 1, d + 5);
  const fmt = new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'short',
    year: '2-digit',
  });
  return `อา. ${fmt.format(sun)} – ศ. ${fmt.format(fri)} (22:45 น.)`;
}

/**
 * True when current week has reached Friday >= 22:45 (or Saturday).
 */
export function isFridaySummaryWindowReached(now = new Date()): boolean {
  const day = now.getDay();
  if (day === 6) return true;
  if (day === 5) {
    return now.getHours() * 60 + now.getMinutes() >= 22 * 60 + 45;
  }
  return false;
}

/**
 * Auto-cleanup runs every Saturday before 12:00 noon (00:00 - 11:59).
 */
export function isSaturdayPreNoonCleanupWindow(now = new Date()): boolean {
  return now.getDay() === 6 && now.getHours() < 12;
}

export function buildWeeklySummaryItems(
  logs: RoutineLogRecord[],
  targetWeekKey: string
): RoutineMemberPenaltySummary[] {
  const weekLogs = logs.filter((l) => l.weekCycleKey === targetWeekKey);
  const byPin = new Map<string, RoutineLogRecord[]>();
  for (const log of weekLogs) {
    const arr = byPin.get(log.userId) || [];
    arr.push(log);
    byPin.set(log.userId, arr);
  }

  return BUILT_IN_KIDS.map((kid) => {
    const kidLogs = byPin.get(kid.pin) || [];
    let onTimeCount = 0;
    let lateCount = 0;
    let totalFineBaht = 0;
    let freeDayDeductions = 0;
    let kitchenCleanings = 0;
    const lateNotes: string[] = [];
    const leaveNotes: string[] = [];

    for (const log of kidLogs) {
      if (isExcusedRoutineLeaveLog(log)) {
        leaveNotes.push(`${log.dateKey.slice(5)} ${log.buttonTitle} (ลา · ไม่มีโทษ)`);
      } else if (!log.isLate) {
        onTimeCount += 1;
      } else {
        lateCount += 1;
        totalFineBaht += Number(log.fineBaht) || 0;
        if (log.penaltyType === 'deduct_free_day') {
          freeDayDeductions += 1;
        } else if (log.penaltyType === 'clean_kitchen') {
          kitchenCleanings += 1;
        }
        lateNotes.push(`${log.dateKey.slice(5)} ${log.buttonTitle} (${log.penaltyLabel})`);
      }
    }

    const detailParts: string[] = [];
    if (lateNotes.length > 0) detailParts.push(lateNotes.join(' · '));
    if (leaveNotes.length > 0) detailParts.push(`แจ้งลา: ${leaveNotes.join(' · ')}`);

    return {
      userId: kid.pin,
      nickname: kid.nickname,
      totalCheckins: kidLogs.length,
      onTimeCount,
      lateCount,
      totalFineBaht,
      freeDayDeductions,
      kitchenCleanings,
      details:
        detailParts.length > 0
          ? detailParts.join(' | ')
          : 'ไม่มีรายการสาย/บทลงโทษ',
    };
  });
}

export const KID_EMOJIS: Record<string, string> = {
  '1012': '🐯', // เสือ
  '9090': '🎀', // โบว์
  '3674': '🦌', // กวาง
  '8042': '💵', // แบงค์
  '2111': '🌿', // ใบเตย
  '2424': '😊', // ยิ้ม
  '2279': '🌤️', // ฟ้า
  '2703': '🍉', // แตงโม
  '2855': '⚡', // แน็ก
  '0311': '🎵', // ฟา
  '1000': '🐻', // เก้า
  '2000': '🏀', // บาส
  '3000': '🦁', // ลีโอ
  '4000': '💎', // เพชร
  '5000': '💚', // หยก
  เสือ: '🐯',
  โบว์: '🎀',
  กวาง: '🦌',
  แบงค์: '💵',
  ใบเตย: '🌿',
  ยิ้ม: '😊',
  ฟ้า: '🌤️',
  แตงโม: '🍉',
  แน็ก: '⚡',
  ฟา: '🎵',
  เก้า: '🐻',
  บาส: '🏀',
  ลีโอ: '🦁',
  เพชร: '💎',
  หยก: '💚',
};

export function getKidEmoji(pinOrName: string): string {
  return KID_EMOJIS[pinOrName] || '🐾';
}

export function getKidNameByPin(pin: string): string {
  return BUILT_IN_KIDS.find((k) => k.pin === pin)?.nickname || pin;
}
