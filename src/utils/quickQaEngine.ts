import {
  BUILT_IN_KIDS,
  BUILT_IN_USERS,
  CORE_STAFF_MEMBERS,
  CoreStaffKey,
  DriverStatusConfig,
  DriverUnavailabilityRecord,
  HealthLogRecord,
  MorningCheckinRecord,
  OtLogRecord,
  RosterModeConfig,
  RoutineLogRecord,
  RoutineSystemConfig,
  StaffAttendanceRecord,
  StaffLeaveRecord,
  SupplyRequestRecord,
} from '../types';
import { getActiveHealthCycleState } from './healthSchedule';
import {
  ANNUAL_LEAVE_QUOTA,
  FORGOT_TAP_CLOCK_OUT_COMPENSATION_MINUTES,
  LATE_GRACE_MINUTES,
  MORNING_FIXED_DEADLINE_HOUR,
  MORNING_FIXED_DEADLINE_MINUTE,
  computeRosterForDate,
  formatDateStrLocal,
  formatStaffList,
  getEffectiveAttendanceTimestampMs,
  getForgotTapClockOutUnlockMs,
  getLeaveBreakdownInYear,
  getPersonalDutyForDate,
  getStaffDisplayName,
  isAutoLateDeductionLeave,
  isDateInLeaveRange,
  resolveLeaveStaffKey,
} from './rosterSchedule';
import {
  ROUTINE_MODE_LABELS,
  buildWeeklySummaryItems,
  formatDateKeyLocal,
  getCompletedPinsForButtonToday,
  getKidEmoji,
  getKidNameByPin,
  getWeekCycleKey,
  isButtonScheduledDay,
  isExcusedRoutineLeaveLog,
  isWakeupRoutineButton,
} from './routineEngine';

export interface QuickQaDataset {
  routineConfig: RoutineSystemConfig;
  routineLogs: RoutineLogRecord[];
  wakeups: MorningCheckinRecord[];
  supplies: SupplyRequestRecord[];
  healths: HealthLogRecord[];
  attendances: StaffAttendanceRecord[];
  leaves: StaffLeaveRecord[];
  driverStatus: DriverStatusConfig;
  otLogs: OtLogRecord[];
  driverUnavailability: DriverUnavailabilityRecord[];
  rosterMode?: RosterModeConfig;
  loadedAtMs: number;
}

export interface QuickQaAnswer {
  matched: boolean;
  categoryLabel: string;
  headline: string;
  subline?: string;
  items: string[];
  suggestions?: string[];
}

export const QUICK_QA_CHIPS: string[] = [
  'สรุปยอดวันนี้',
  'ตารางเวรวันนี้',
  'ใครยังไม่ส่ง/ยังไม่มา',
  'วันลา & โควตา',
  'อัปเดตกติกาปัจจุบัน',
  'เช็กสถานะทั้งหมด',
  'สถานะคนขับรถ',
  'รายการเบิกของ',
  'สรุปค่าปรับสัปดาห์นี้',
  'รายการล่าสุด',
];

const FALLBACK_ROSTER_MODE: RosterModeConfig = {
  schoolMode: 'normal',
  weekendSchool: false,
  clearedLateKeys: [],
  attendanceVerificationMode: 'photo',
  dailyBoardCode: '',
  dailyBoardCodeDate: '',
  dailyBoardCodeUpdatedAtMs: 0,
};

function getRosterMode(dataset: QuickQaDataset): RosterModeConfig {
  return dataset.rosterMode ?? FALLBACK_ROSTER_MODE;
}

function cleanName(name: string): string {
  return (name || '').replace(/\s*📱/g, '').trim();
}

function getRecordDateMs(createdAt: unknown, fallbackMs = 0): number {
  if (createdAt && typeof createdAt === 'object' && 'seconds' in createdAt) {
    const sec = (createdAt as { seconds?: unknown }).seconds;
    if (typeof sec === 'number') return sec * 1000;
  }
  if (createdAt instanceof Date) return createdAt.getTime();
  return fallbackMs;
}

function getAttendanceRecordMs(rec: StaffAttendanceRecord): number {
  return getEffectiveAttendanceTimestampMs(rec) || getRecordDateMs(rec.createdAt);
}

function getRecordDateKey(createdAt: unknown, fallbackDateKey = ''): string {
  const ms = getRecordDateMs(createdAt, 0);
  if (ms > 0) return formatDateKeyLocal(new Date(ms));
  return fallbackDateKey;
}

function getAttendanceDateKey(rec: StaffAttendanceRecord): string {
  const ms = getAttendanceRecordMs(rec);
  if (ms > 0) return formatDateKeyLocal(new Date(ms));
  return '';
}

function formatDisplayDate(dateStr: string): string {
  const m = (dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return dateStr;
}

function formatDisplayMonth(monthStr: string): string {
  const m = (monthStr || '').trim().match(/^(\d{4})-(\d{2})$/);
  if (m) return `${m[2]}-${m[1]}`;
  return monthStr;
}

function formatTimeShort(ms: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleTimeString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

function formatDateTimeShort(ms: number): string {
  if (!ms) return '';
  try {
    const d = new Date(ms);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${dd}-${mm}-${yyyy} ${hh}:${min}`;
  } catch {
    return '';
  }
}

function isEarlyMorningNightWatchWindow(now: Date): boolean {
  const totalMin = now.getHours() * 60 + now.getMinutes();
  return totalMin >= 0 && totalMin <= 240;
}

function getWeeklyOffDayLabel(staffKey: CoreStaffKey): string {
  switch (staffKey) {
    case 'kik':
      return 'ทุกวันศุกร์';
    case 'ked':
      return 'ทุกวันพฤหัสบดี';
    case 'kook':
      return 'ทุกวันเสาร์';
    case 'ake':
      return 'ทุกวันอาทิตย์';
  }
}

function getVerificationModeLabel(rosterMode: RosterModeConfig): string {
  return rosterMode.attendanceVerificationMode === 'board_code'
    ? 'โหมด B: 🔢 กรอกรหัสสุ่ม 4 หลักประจำวันจากกระดานหน้างาน'
    : 'โหมด A: 📸 ถ่ายรูปประทับลายน้ำวัน-เวลาจริง';
}

function getSchoolModeLabel(rosterMode: RosterModeConfig): string {
  const base =
    rosterMode.schoolMode === 'school_holiday'
      ? 'โหมดปิดเทอม (กะ A ปรับเริ่ม 07:00–15:00 น.)'
      : 'โหมดเปิดโรงเรียนปกติ (กะ A 05:30–13:30 น.)';
  return rosterMode.weekendSchool
    ? `${base} · เสาร์-อาทิตย์ไปโรงเรียน (กะ B เป็น 05:30–13:30 น.)`
    : base;
}

function translateVerificationBadge(rec: StaffAttendanceRecord): string {
  if (rec.verificationMethod === 'forgot_tap') {
    const statusLabel =
      rec.approvalStatus === 'approved'
        ? 'อนุมัติแล้ว'
        : rec.approvalStatus === 'rejected'
        ? 'ไม่อนุมัติ'
        : 'รออนุมัติ';
    const adj = rec.adjustedTimeStr
      ? ` · ปรับเวลา ${rec.adjustedTimeStr} น.`
      : '';
    return ` [🆘 ลืมกดลงเวลา · ชดเชย +${FORGOT_TAP_CLOCK_OUT_COMPENSATION_MINUTES} นาที · ${statusLabel}${adj}]`;
  }
  if (rec.verificationMethod === 'board_code') {
    return ' [🔢 รหัส 4 หลัก]';
  }
  if (rec.verificationMethod === 'photo') {
    return ' [📸 ถ่ายรูป]';
  }
  return '';
}

function translateDriverStatus(status: string): string {
  switch (status) {
    case 'driving_kids':
      return 'กำลังขับรถรับ-ส่งน้อง';
    case 'driving_ot':
      return 'กำลังขับรถ OT นอกเวลา';
    case 'driving':
      return 'กำลังขับรถ';
    case 'standby':
      return 'สแตนด์บาย';
    case 'off_duty':
      return 'นอกเวลางาน / หยุด';
    default:
      return 'อยู่ที่มูลนิธิ (ว่าง)';
  }
}

function translateAttendanceAction(action: StaffAttendanceRecord['actionType']): string {
  switch (action) {
    case 'clock_in':
      return 'เข้างาน';
    case 'clock_out':
      return 'ออกงาน';
    case 'night_watch':
      return 'ไนท์วอช';
    case 'driving_ot':
      return 'ขับรถ OT';
    case 'emergency_leave':
      return 'ลาด่วน';
    default:
      return action;
  }
}

function translateSupplyStatus(status: SupplyRequestRecord['status']): string {
  switch (status) {
    case 'approved':
      return 'อนุมัติแล้ว';
    case 'purchased':
      return 'ซื้อแล้ว';
    default:
      return 'รอดำเนินการ';
  }
}

function translateLeaveStatus(status: StaffLeaveRecord['status']): string {
  switch (status) {
    case 'approved':
      return 'อนุมัติแล้ว';
    case 'rejected':
      return 'ไม่อนุมัติ';
    case 'acknowledged':
      return 'รับทราบแล้ว';
    default:
      return 'รออนุมัติ';
  }
}

function translateLeaveType(leaveType: StaffLeaveRecord['leaveType']): string {
  switch (leaveType) {
    case 'sick_cert':
      return 'ลาป่วย (มีใบรับรองแพทย์)';
    case 'sick_nocert':
      return 'ลาป่วย (ไม่มีใบรับรองแพทย์)';
    case 'sick':
      return 'ลาป่วย';
    case 'personal':
      return 'ลากิจ';
    case 'vacation':
      return 'ลาพักร้อน';
    case 'long_leave':
      return 'ลาหยุดยาว';
    case 'swap':
      return 'สลับกะ';
    case 'ot_holiday':
      return 'วันหยุดชดเชย OT';
    default:
      return leaveType;
  }
}

function formatRoutineLogStatusTag(r: RoutineLogRecord): string {
  if (isExcusedRoutineLeaveLog(r)) {
    return ' (ลาช่วงเช้า · ไม่มีบทลงโทษ)';
  }
  if (r.isLate) {
    return ` (${r.penaltyLabel})`;
  }
  return ' (ตรงเวลา)';
}

function findMatchedPeople(queryText: string, dataset: QuickQaDataset): {
  pin: string;
  nickname: string;
  role: 'kid' | 'staff';
  position?: string;
  staffKey?: string;
}[] {
  const q = queryText.toLowerCase().trim();
  const candidates = new Map<
    string,
    { pin: string; nickname: string; role: 'kid' | 'staff'; position?: string; staffKey?: string }
  >();

  for (const u of BUILT_IN_USERS) {
    candidates.set(u.pin, {
      pin: u.pin,
      nickname: u.nickname,
      role: u.role,
      position: u.position,
      staffKey: u.staffKey,
    });
  }

  const extraRecords: { userId?: string; nickname?: string; role?: string }[] = [
    ...dataset.wakeups,
    ...dataset.supplies,
    ...dataset.healths,
    ...dataset.attendances,
    ...dataset.leaves,
    ...dataset.routineLogs,
  ];
  for (const rec of extraRecords) {
    const pin = String(rec.userId || '').trim();
    const nick = cleanName(rec.nickname || '');
    if (pin && nick && !candidates.has(pin)) {
      candidates.set(pin, {
        pin,
        nickname: nick,
        role: rec.role === 'staff' ? 'staff' : 'kid',
      });
    }
  }

  const matched: {
    pin: string;
    nickname: string;
    role: 'kid' | 'staff';
    position?: string;
    staffKey?: string;
  }[] = [];

  for (const person of candidates.values()) {
    const nickLower = person.nickname.toLowerCase();
    const stripped = nickLower.replace(/^(พี่|น้อง)/, '');
    const aliases = [nickLower];
    if (stripped && stripped.length >= 2) aliases.push(stripped);
    if (person.staffKey === 'kook') aliases.push('kook', 'กุ๊ก');
    if (person.staffKey === 'kik') aliases.push('kik', 'กิ๊ก');
    if (person.staffKey === 'ked') aliases.push('ked', 'เกด');
    if (person.staffKey === 'ake') aliases.push('ake', 'เอก');
    if (person.pin && q.includes(person.pin)) aliases.push(person.pin);

    const hit = aliases.some((alias) => {
      if (!alias) return false;
      if (alias.length <= 2) {
        return (
          q === alias ||
          q.includes(` ${alias}`) ||
          q.includes(`${alias} `) ||
          q.includes(`พี่${alias}`) ||
          q.includes(`น้อง${alias}`) ||
          q === `ใครคือ${alias}`
        );
      }
      return q.includes(alias);
    });

    if (hit) matched.push(person);
  }

  return matched;
}

function formatRosterShiftSummaryLine(
  roster: ReturnType<typeof computeRosterForDate>
): string {
  const parts: string[] = [];
  if (roster.shiftA.length > 0) {
    parts.push(`กะ A: ${formatStaffList(roster.shiftA)}`);
  }
  if (roster.shiftB.length > 0) {
    parts.push(`กะ B: ${formatStaffList(roster.shiftB)}`);
  }
  if (roster.shiftC.length > 0) {
    parts.push(`กะ C: ${formatStaffList(roster.shiftC)}`);
  }
  if (roster.shiftD.length > 0) {
    parts.push(`กะ D: ${formatStaffList(roster.shiftD)}`);
  }
  parts.push(`ไนท์วอช: ${getStaffDisplayName(roster.nightWatch)}`);
  if (roster.off.length > 0) {
    parts.push(`หยุด/ลา: ${formatStaffList(roster.off)}`);
  }
  return parts.join(' · ');
}

function buildTodaySummaryAnswer(
  dataset: QuickQaDataset,
  now: Date
): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const monthKey = todayKey.slice(0, 7);
  const rosterMode = getRosterMode(dataset);
  const roster = computeRosterForDate({
    dateStr: todayKey,
    rosterMode,
    approvedLeaves: dataset.leaves,
    isEarlyMorningNightWatchWindow: isEarlyMorningNightWatchWindow(now),
  });

  const todayRoutines = dataset.routineLogs.filter((l) => l.dateKey === todayKey);
  const excusedToday = todayRoutines.filter((l) => isExcusedRoutineLeaveLog(l));
  const lateToday = todayRoutines.filter(
    (l) => !isExcusedRoutineLeaveLog(l) && l.isLate
  );
  const todayWakeups = dataset.wakeups.filter(
    (w) =>
      w.checkedInDate === todayKey ||
      getRecordDateKey(w.createdAt) === todayKey
  );
  const todayAttendances = dataset.attendances.filter(
    (a) => getAttendanceDateKey(a) === todayKey
  );
  const pendingForgotTap = todayAttendances.filter(
    (a) =>
      a.verificationMethod === 'forgot_tap' && a.approvalStatus === 'pending'
  );
  const pendingSupplies = dataset.supplies.filter((s) => s.status === 'pending');

  const todayPlannedLeaves = dataset.leaves.filter((l) => {
    if (l.status === 'rejected') return false;
    if (isAutoLateDeductionLeave(l)) return false;
    return isDateInLeaveRange(todayKey, l);
  });
  const todayAutoLateLeaves = dataset.leaves.filter(
    (l) =>
      l.status !== 'rejected' &&
      isAutoLateDeductionLeave(l) &&
      isDateInLeaveRange(todayKey, l)
  );

  const monthHealthCount = new Set(
    dataset.healths.filter((h) => h.monthKey === monthKey).map((h) => h.userId)
  ).size;
  const healthCycle = getActiveHealthCycleState(now);

  const totalActions =
    todayRoutines.length +
    todayWakeups.length +
    todayAttendances.length +
    pendingSupplies.length;

  const routineSummaryParts: string[] = [];
  if (lateToday.length > 0) routineSummaryParts.push(`สาย ${lateToday.length} ครั้ง`);
  if (excusedToday.length > 0) {
    routineSummaryParts.push(`ลาช่วงเช้า ${excusedToday.length} ครั้ง (ไม่มีโทษ)`);
  }
  const routineStatusNote =
    routineSummaryParts.length > 0
      ? ` (${routineSummaryParts.join(', ')})`
      : ' (ตรงเวลาทั้งหมด)';

  const leaveNoteParts: string[] = [];
  if (todayPlannedLeaves.length > 0) {
    leaveNoteParts.push(
      `ลาวันนี้: ${todayPlannedLeaves.map((l) => cleanName(l.nickname)).join(', ')}`
    );
  } else {
    leaveNoteParts.push('ไม่มีคนลาวันนี้');
  }
  if (todayAutoLateLeaves.length > 0) {
    leaveNoteParts.push(
      `ตัดวันลาอัตโนมัติ (มาสายเกินกำหนด): ${todayAutoLateLeaves
        .map((l) => cleanName(l.nickname))
        .join(', ')}`
    );
  }

  const items: string[] = [
    `• ตารางเวรวัน${roster.dayNameTh} (${getSchoolModeLabel(rosterMode)}): ${formatRosterShiftSummaryLine(roster)}`,
    `• ยืนยันตัวตนลงเวลาวันนี้: ${getVerificationModeLabel(rosterMode)}`,
    `• พนักงานเข้า-ออกงานวันนี้: ${todayAttendances.length} รายการ${
      pendingForgotTap.length > 0
        ? ` (รออนุมัติลืมกดลงเวลา ${pendingForgotTap.length})`
        : ''
    } · ${leaveNoteParts.join(' · ')}`,
    `• กิจวัตรวันนี้ (${ROUTINE_MODE_LABELS[dataset.routineConfig.activeMode]}): กดแล้ว ${todayRoutines.length} ครั้ง${routineStatusNote}`,
    `• เช็กอินตื่นเช้าวันนี้: ${todayWakeups.length} คน`,
    `• รายการเบิกซื้อของค้างพิจารณา: ${pendingSupplies.length} รายการ`,
    `• สุขภาพเดือน ${formatDisplayMonth(monthKey)}: ส่งแล้ว ${monthHealthCount}/${BUILT_IN_KIDS.length} คน (${
      healthCycle.isOpen
        ? `เปิดรับส่งถึง ${healthCycle.activeWindow.dueDateLabelTh}`
        : `รอบถัดไป ${healthCycle.nextWindow.shortRangeLabelTh}`
    })`,
    `• รถรับส่ง: พี่กุ๊ก (${translateDriverStatus(dataset.driverStatus.kookStatus)}) · พี่กิ๊ก (${translateDriverStatus(dataset.driverStatus.kikStatus)})`,
  ];

  return {
    matched: true,
    categoryLabel: 'สรุปยอดวันนี้',
    headline: `วันนี้ (${formatDisplayDate(todayKey)}) มีความเคลื่อนไหวรวม ${totalActions} รายการ`,
    subline: `โหมดกิจวัตร: ${ROUTINE_MODE_LABELS[dataset.routineConfig.activeMode]} · เวรไนท์วอช: ${getStaffDisplayName(roster.nightWatch)}`,
    items,
  };
}

function buildMissingAnswer(
  dataset: QuickQaDataset,
  now: Date
): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const monthKey = todayKey.slice(0, 7);
  const activeMode = dataset.routineConfig.activeMode;

  const scheduledButtons = dataset.routineConfig.buttons.filter(
    (b) =>
      b.enabled &&
      (b.isSueaOnly ? true : b.mode === activeMode) &&
      isButtonScheduledDay(b, now)
  );

  const routineMissingLines: string[] = [];
  let totalMissingCount = 0;

  for (const btn of scheduledButtons) {
    const donePins = getCompletedPinsForButtonToday(
      btn.id,
      todayKey,
      dataset.routineLogs,
      {
        isWakeupButton: isWakeupRoutineButton(btn),
        morningCheckins: dataset.wakeups,
      }
    );
    const missingPins = btn.memberPins.filter((pin) => !donePins.has(pin));
    if (missingPins.length > 0 && missingPins.length < btn.memberPins.length) {
      totalMissingCount += missingPins.length;
      const names = missingPins
        .map((p) => `${getKidEmoji(p)} ${getKidNameByPin(p)}`)
        .join(', ');
      routineMissingLines.push(
        `• ${btn.emoji} ${btn.title} (ค้าง ${missingPins.length} คน): ${names}`
      );
    } else if (
      missingPins.length === btn.memberPins.length &&
      btn.memberPins.length > 0
    ) {
      const curMin = now.getHours() * 60 + now.getMinutes();
      const [sh, sm] = btn.showStart.split(':').map(Number);
      const startMin = (sh || 0) * 60 + (sm || 0);
      if (curMin >= startMin) {
        totalMissingCount += missingPins.length;
        routineMissingLines.push(
          `• ${btn.emoji} ${btn.title}: ยังไม่มีคนกดเช็กอิน (${missingPins.length} คน)`
        );
      }
    }
  }

  const excusedTodayLogs = dataset.routineLogs.filter(
    (l) => l.dateKey === todayKey && isExcusedRoutineLeaveLog(l)
  );
  if (excusedTodayLogs.length > 0) {
    const excusedNames = Array.from(
      new Set(excusedTodayLogs.map((l) => cleanName(l.nickname)))
    );
    routineMissingLines.push(
      `• 🏥 แจ้งลาช่วงเช้า (ไม่ไปโรงเรียน · ไม่มีบทลงโทษ): ${excusedNames.join(', ')}`
    );
  }

  const todayWakeups = dataset.wakeups.filter(
    (w) =>
      w.checkedInDate === todayKey ||
      getRecordDateKey(w.createdAt) === todayKey
  );
  if (now.getDay() === 0 || todayWakeups.length > 0) {
    const doneWakePins = new Set(todayWakeups.map((w) => w.userId));
    const missingWake = BUILT_IN_KIDS.filter((k) => !doneWakePins.has(k.pin));
    if (missingWake.length > 0) {
      routineMissingLines.push(
        `• ⏰ เช็กอินตื่นเช้าวันนี้ (ยังไม่ส่ง ${missingWake.length} คน): ${missingWake
          .map((k) => `${getKidEmoji(k.pin)} ${k.nickname}`)
          .join(', ')}`
      );
    }
  }

  const healthCycle = getActiveHealthCycleState(now);
  const healthDonePins = new Set(
    dataset.healths.filter((h) => h.monthKey === monthKey).map((h) => h.userId)
  );
  const missingHealth = BUILT_IN_KIDS.filter((k) => !healthDonePins.has(k.pin));
  if (missingHealth.length > 0) {
    routineMissingLines.push(
      `• 🩺 สุขภาพเดือน ${formatDisplayMonth(monthKey)} (ยังไม่ส่ง ${missingHealth.length}/${BUILT_IN_KIDS.length} คน · ${
        healthCycle.isOpen
          ? `รอบเปิดส่งถึง ${healthCycle.activeWindow.dueDateLabelTh}`
          : `รอบเปิด 3 วันทำการก่อนวันที่ 1 (${healthCycle.nextWindow.shortRangeLabelTh})`
      }): ${missingHealth
        .slice(0, 8)
        .map((k) => k.nickname)
        .join(', ')}${missingHealth.length > 8 ? ` และอีก ${missingHealth.length - 8} คน` : ''}`
    );
  }

  if (routineMissingLines.length === 0) {
    return {
      matched: true,
      categoryLabel: 'รายการค้าง / ตกหล่น',
      headline: 'ครบถ้วนแล้ว! ไม่มีรายชื่อตกหล่นในรอบเวลานี้',
      subline: `อัปเดต ณ ${formatTimeShort(now.getTime())} น.`,
      items: ['• กิจวัตรที่เปิดรอบและข้อมูลสุขภาพเดือนนี้ส่งครบแล้ว'],
    };
  }

  return {
    matched: true,
    categoryLabel: 'รายการค้าง / ตกหล่น',
    headline:
      totalMissingCount > 0
        ? `พบรายการที่ยังไม่ส่ง / ยังไม่กดเช็กอิน (${routineMissingLines.length} หมวด)`
        : `สรุปรายชื่อที่ยังไม่ส่งข้อมูล (${routineMissingLines.length} หมวด)`,
    subline: `ข้อมูล ณ ${formatDisplayDate(todayKey)} เวลา ${formatTimeShort(now.getTime())} น.`,
    items: routineMissingLines.slice(0, 10),
  };
}

function buildLatestRecordsAnswer(dataset: QuickQaDataset): QuickQaAnswer {
  type UnifiedEvent = { ms: number; text: string };
  const events: UnifiedEvent[] = [];

  for (const r of dataset.routineLogs.slice(0, 20)) {
    const ms = r.pressedAtMs || getRecordDateMs(r.createdAt);
    events.push({
      ms,
      text: `• [${formatDateTimeShort(ms)}] กิจวัตร "${r.buttonTitle}" — ${cleanName(r.nickname)}${formatRoutineLogStatusTag(r)}`,
    });
  }
  for (const w of dataset.wakeups.slice(0, 15)) {
    const ms = getRecordDateMs(w.createdAt);
    events.push({
      ms,
      text: `• [${formatDateTimeShort(ms)}] เช็กอินตื่นเช้า — ${cleanName(w.nickname)}`,
    });
  }
  for (const s of dataset.supplies.slice(0, 15)) {
    const ms = getRecordDateMs(s.createdAt);
    events.push({
      ms,
      text: `• [${formatDateTimeShort(ms)}] เบิกของ "${s.itemName}" (${s.quantity} ${s.unit}) — ${cleanName(s.nickname)} [${translateSupplyStatus(s.status)}]`,
    });
  }
  for (const h of dataset.healths.slice(0, 15)) {
    const ms = getRecordDateMs(h.createdAt);
    events.push({
      ms,
      text: `• [${formatDateTimeShort(ms)}] สุขภาพ (${formatDisplayMonth(h.monthKey)}) — ${cleanName(h.nickname)}: ${h.weightKg} กก. / ${h.heightCm} ซม.`,
    });
  }
  for (const a of dataset.attendances.slice(0, 15)) {
    const ms = getAttendanceRecordMs(a);
    events.push({
      ms,
      text: `• [${formatDateTimeShort(ms)}] ${translateAttendanceAction(a.actionType)} — ${cleanName(a.nickname)}${
        a.shiftLabel ? ` (${a.shiftLabel})` : ''
      }${translateVerificationBadge(a)}`,
    });
  }
  for (const l of dataset.leaves.slice(0, 15)) {
    const ms = getRecordDateMs(l.createdAt);
    const label = isAutoLateDeductionLeave(l)
      ? 'ตัดวันลาอัตโนมัติ (มาสายเกินกำหนด)'
      : translateLeaveType(l.leaveType);
    events.push({
      ms,
      text: `• [${formatDateTimeShort(ms)}] ${label} (${formatDisplayDate(l.leaveDate)}) — ${cleanName(l.nickname)} [${translateLeaveStatus(l.status)}]`,
    });
  }

  events.sort((a, b) => b.ms - a.ms);
  const top = events.slice(0, 8);

  return {
    matched: true,
    categoryLabel: 'รายการล่าสุด',
    headline:
      top.length > 0
        ? `อัปเดตล่าสุด ${top.length} รายการจากทุกเมนู`
        : 'ยังไม่มีรายการบันทึกในระบบ',
    items: top.length > 0 ? top.map((e) => e.text) : ['• ยังไม่พบข้อมูลล่าสุด'],
  };
}

function buildAllStatusAnswer(
  dataset: QuickQaDataset,
  now: Date
): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const monthKey = todayKey.slice(0, 7);
  const weekKey = getWeekCycleKey(now);
  const currentYear = now.getFullYear();
  const rosterMode = getRosterMode(dataset);
  const roster = computeRosterForDate({
    dateStr: todayKey,
    rosterMode,
    approvedLeaves: dataset.leaves,
    isEarlyMorningNightWatchWindow: isEarlyMorningNightWatchWindow(now),
  });

  const weekly = buildWeeklySummaryItems(dataset.routineLogs, weekKey);
  const totalFines = weekly.reduce((acc, w) => acc + w.totalFineBaht, 0);
  const totalFreeDeductions = weekly.reduce(
    (acc, w) => acc + w.freeDayDeductions,
    0
  );
  const totalKitchen = weekly.reduce((acc, w) => acc + w.kitchenCleanings, 0);
  const weekExcusedCount = dataset.routineLogs.filter(
    (l) => l.weekCycleKey === weekKey && isExcusedRoutineLeaveLog(l)
  ).length;

  const pendingSupplies = dataset.supplies.filter((s) => s.status === 'pending');
  const pendingLeaves = dataset.leaves.filter(
    (l) => l.status === 'submitted' && !isAutoLateDeductionLeave(l)
  );
  const pendingForgotTap = dataset.attendances.filter(
    (a) =>
      a.verificationMethod === 'forgot_tap' && a.approvalStatus === 'pending'
  );
  const healthDoneCount = new Set(
    dataset.healths.filter((h) => h.monthKey === monthKey).map((h) => h.userId)
  ).size;
  const healthCycle = getActiveHealthCycleState(now);

  const kookOtMins = dataset.otLogs
    .filter((o) => o.staffKey === 'kook')
    .reduce((sum, o) => sum + (o.durationMinutes || 0), 0);
  const kikOtMins = dataset.otLogs
    .filter((o) => o.staffKey === 'kik')
    .reduce((sum, o) => sum + (o.durationMinutes || 0), 0);

  const quotaSummary = CORE_STAFF_MEMBERS.map((m) => {
    const bd = getLeaveBreakdownInYear(dataset.leaves, m.staffKey, currentYear);
    return `${m.nickname} ${bd.totalUsed}/${ANNUAL_LEAVE_QUOTA} วัน`;
  }).join(' · ');

  return {
    matched: true,
    categoryLabel: 'เช็กสถานะทั้งหมด',
    headline: `ภาพรวมระบบ BARNHEM (${ROUTINE_MODE_LABELS[dataset.routineConfig.activeMode]})`,
    subline: `รอบสัปดาห์เริ่ม ${formatDisplayDate(weekKey)} · ${getVerificationModeLabel(rosterMode)}`,
    items: [
      `• เวรวัน${roster.dayNameTh} (${getSchoolModeLabel(rosterMode)}): ${formatRosterShiftSummaryLine(roster)}`,
      `• โควตาวันลาทีมงานปี ${currentYear + 543} (30 วัน/ปี): ${quotaSummary}`,
      `• คำขอรออนุมัติ: ใบลา ${pendingLeaves.length} รายการ · ลืมกดลงเวลา ${pendingForgotTap.length} รายการ · เบิกของ ${pendingSupplies.length} รายการ`,
      `• พี่กุ๊ก: ${translateDriverStatus(dataset.driverStatus.kookStatus)} (OT ${(kookOtMins / 60).toFixed(1)} ชม.) · พี่กิ๊ก: ${translateDriverStatus(dataset.driverStatus.kikStatus)} (OT ${(kikOtMins / 60).toFixed(1)} ชม.)`,
      `• กิจวัตรสัปดาห์นี้: กดรวม ${dataset.routineLogs.filter((l) => l.weekCycleKey === weekKey).length} ครั้ง · ปรับ ${totalFines} บ. · หักฟรีเดย์ ${totalFreeDeductions} · ล้างครัว ${totalKitchen}${
        weekExcusedCount > 0 ? ` · ลาช่วงเช้า ${weekExcusedCount} ครั้ง (ไม่มีโทษ)` : ''
      }`,
      `• สุขภาพเดือน ${formatDisplayMonth(monthKey)}: ส่งแล้ว ${healthDoneCount}/${BUILT_IN_KIDS.length} คน (${
        healthCycle.isOpen
          ? `เปิดรับส่งถึง ${healthCycle.activeWindow.dueDateLabelTh}`
          : `สรุปวันที่ 2 / รอบถัดไป ${healthCycle.nextWindow.shortRangeLabelTh}`
      })`,
    ],
  };
}

function buildPersonAnswer(
  person: {
    pin: string;
    nickname: string;
    role: 'kid' | 'staff';
    position?: string;
    staffKey?: string;
  },
  dataset: QuickQaDataset,
  now: Date
): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const monthKey = todayKey.slice(0, 7);
  const weekKey = getWeekCycleKey(now);
  const currentYear = now.getFullYear();

  const items: string[] = [];

  if (person.role === 'kid') {
    const todayRoutines = dataset.routineLogs.filter(
      (l) => l.userId === person.pin && l.dateKey === todayKey
    );
    const todayNormalRoutines = todayRoutines.filter(
      (l) => !isExcusedRoutineLeaveLog(l)
    );
    const todayExcusedRoutines = todayRoutines.filter((l) =>
      isExcusedRoutineLeaveLog(l)
    );
    const weekSummary = buildWeeklySummaryItems(dataset.routineLogs, weekKey).find(
      (w) => w.userId === person.pin
    );
    const weeklyExcusedCount = dataset.routineLogs.filter(
      (l) =>
        l.userId === person.pin &&
        l.weekCycleKey === weekKey &&
        isExcusedRoutineLeaveLog(l)
    ).length;

    const todayWake = dataset.wakeups.find(
      (w) =>
        w.userId === person.pin &&
        (w.checkedInDate === todayKey || getRecordDateKey(w.createdAt) === todayKey)
    );
    const latestHealth = dataset.healths.find((h) => h.userId === person.pin);
    const personSupplies = dataset.supplies.filter((s) => s.userId === person.pin);

    const pendingTodayButtons = dataset.routineConfig.buttons.filter((b) => {
      if (!b.enabled) return false;
      const modeOk = b.isSueaOnly ? true : b.mode === dataset.routineConfig.activeMode;
      if (!modeOk || !isButtonScheduledDay(b, now)) return false;
      if (!b.memberPins.includes(person.pin)) return false;
      const done = dataset.routineLogs.some(
        (l) =>
          l.buttonId === b.id &&
          l.dateKey === todayKey &&
          l.userId === person.pin
      );
      return !done;
    });

    const todayParts: string[] = [];
    if (todayNormalRoutines.length > 0) {
      todayParts.push(
        `กดแล้ว ${todayNormalRoutines.length} (${todayNormalRoutines
          .map((r) => r.buttonTitle)
          .join(', ')})`
      );
    }
    if (todayExcusedRoutines.length > 0) {
      todayParts.push(
        `ลาช่วงเช้า ${todayExcusedRoutines.length} (${todayExcusedRoutines
          .map((r) => r.buttonTitle)
          .join(', ')} · ไม่มีโทษ)`
      );
    }
    items.push(
      `• กิจวัตรวันนี้: ${
        todayParts.length > 0 ? todayParts.join(' · ') : 'ยังไม่มีการกดวันนี้'
      }`
    );

    if (pendingTodayButtons.length > 0) {
      items.push(
        `• กิจวัตรวันนี้ที่ยังไม่กด (${pendingTodayButtons.length}): ${pendingTodayButtons
          .map((b) => `${b.title} (${b.ruleStart}-${b.ruleEnd})`)
          .join(', ')}`
      );
    } else {
      items.push('• กิจวัตรในรอบวันนี้: ครบตามรายการแล้ว');
    }

    if (weekSummary) {
      const statParts = [
        `ตรงเวลา ${weekSummary.onTimeCount}`,
        `สาย ${weekSummary.lateCount}`,
      ];
      if (weeklyExcusedCount > 0) {
        statParts.push(`ลาช่วงเช้า ${weeklyExcusedCount} (ไม่มีโทษ)`);
      }
      if (weekSummary.totalFineBaht > 0) {
        statParts.push(`ปรับ ${weekSummary.totalFineBaht} บ.`);
      }
      if (weekSummary.freeDayDeductions > 0) {
        statParts.push(`หักฟรีเดย์ ${weekSummary.freeDayDeductions}`);
      }
      if (weekSummary.kitchenCleanings > 0) {
        statParts.push(`ล้างครัว ${weekSummary.kitchenCleanings}`);
      }
      items.push(
        `• สถิติสัปดาห์นี้: กดรวม ${weekSummary.totalCheckins} ครั้ง (${statParts.join(', ')})`
      );
    }

    items.push(
      todayWake
        ? `• เช็กอินตื่นเช้าวันนี้: เช็กอินแล้ว (${formatTimeShort(getRecordDateMs(todayWake.createdAt))} น.)`
        : '• เช็กอินตื่นเช้าวันนี้: ยังไม่พบรายการวันนี้'
    );

    if (latestHealth) {
      const doneThisMonth = latestHealth.monthKey === monthKey;
      items.push(
        `• สุขภาพล่าสุด (${formatDisplayMonth(latestHealth.monthKey)}${doneThisMonth ? ' · เดือนนี้ส่งแล้ว' : ' · เดือนนี้ยังไม่ส่ง'}): น้ำหนัก ${latestHealth.weightKg} กก. สูง ${latestHealth.heightCm} ซม. (${latestHealth.condition})`
      );
    } else {
      items.push('• ข้อมูลสุขภาพ: ยังไม่พบประวัติการส่ง');
    }

    if (personSupplies.length > 0) {
      const latestSup = personSupplies[0];
      items.push(
        `• เบิกรายการซื้อของ (${personSupplies.length} รายการ): ล่าสุด "${latestSup.itemName}" [${translateSupplyStatus(latestSup.status)}]`
      );
    }

    return {
      matched: true,
      categoryLabel: 'ข้อมูลรายบุคคล (น้อง)',
      headline: `${getKidEmoji(person.pin)} ${person.nickname}${person.position ? ` (${person.position})` : ''}`,
      subline: `สรุปสถานะล่าสุด ณ ${formatDisplayDate(todayKey)}`,
      items,
    };
  }

  // Staff / Driver / Manager
  const rosterMode = getRosterMode(dataset);
  const earlyNightWatch = isEarlyMorningNightWatchWindow(now);
  const normalRoster = computeRosterForDate({
    dateStr: todayKey,
    rosterMode,
    absentStaffKey: null,
    isEarlyMorningNightWatchWindow: earlyNightWatch,
  });
  const effectiveRoster = computeRosterForDate({
    dateStr: todayKey,
    rosterMode,
    approvedLeaves: dataset.leaves,
    isEarlyMorningNightWatchWindow: earlyNightWatch,
  });

  const coreKey = (
    person.staffKey === 'kook' ||
    person.staffKey === 'kik' ||
    person.staffKey === 'ked' ||
    person.staffKey === 'ake'
      ? person.staffKey
      : null
  ) as CoreStaffKey | null;

  const staffAttendToday = dataset.attendances.filter(
    (a) =>
      (a.userId === person.pin || (coreKey && a.staffKey === coreKey)) &&
      getAttendanceDateKey(a) === todayKey
  );
  const latestAttend = dataset.attendances.find(
    (a) => a.userId === person.pin || (coreKey && a.staffKey === coreKey)
  );
  const staffLeaves = dataset.leaves.filter(
    (l) =>
      l.userId === person.pin ||
      (coreKey && resolveLeaveStaffKey(l) === coreKey)
  );
  const onLeaveToday = staffLeaves.find(
    (l) =>
      l.status !== 'rejected' &&
      !isAutoLateDeductionLeave(l) &&
      isDateInLeaveRange(todayKey, l)
  );

  if (coreKey) {
    const duty = getPersonalDutyForDate(
      coreKey,
      effectiveRoster,
      normalRoster,
      earlyNightWatch
    );
    const bd = getLeaveBreakdownInYear(dataset.leaves, coreKey, currentYear);
    const remainingQuota = Math.max(0, ANNUAL_LEAVE_QUOTA - bd.totalUsed);
    items.push(
      `• ตารางเวรวันนี้ (${duty.shiftCode === 'OFF' ? 'หยุด' : `กะ ${duty.shiftCode}`}): ${duty.headline} · ${duty.nightWatchText}`
    );
    items.push(
      `• วันหยุดประจำสัปดาห์: ${getWeeklyOffDayLabel(coreKey)} (ระบบล็อกสีเทาอัตโนมัติ ไม่หักโควตา)`
    );
    items.push(
      `• โควตาวันลาปี ${currentYear + 543}: ใช้แล้ว ${bd.totalUsed}/${ANNUAL_LEAVE_QUOTA} วัน (อนุมัติ ${bd.approvedDays}, รออนุมัติ ${bd.pendingDays}${
        bd.autoLateDays > 0 ? `, ตัดวันลาอัตโนมัติ ${bd.autoLateDays}` : ''
      }) · คงเหลือ ${remainingQuota} วัน`
    );
  }

  if (coreKey === 'kook' || coreKey === 'kik') {
    const isKook = coreKey === 'kook';
    const dStatus = isKook
      ? dataset.driverStatus.kookStatus
      : dataset.driverStatus.kikStatus;
    const dNote = isKook
      ? dataset.driverStatus.kookNote
      : dataset.driverStatus.kikNote;
    const otMins = dataset.otLogs
      .filter((o) => o.staffKey === coreKey)
      .reduce((acc, o) => acc + (o.durationMinutes || 0), 0);
    items.push(
      `• สถานะคนขับรถตอนนี้: ${translateDriverStatus(dStatus)}${dNote ? ` — "${dNote}"` : ''} · OT สะสม ${(otMins / 60).toFixed(1)} ชม.`
    );
  }

  if (staffAttendToday.length > 0) {
    items.push(
      `• เข้า-ออกงานวันนี้ (${staffAttendToday.length} ครั้ง): ${staffAttendToday
        .map(
          (a) =>
            `${translateAttendanceAction(a.actionType)} ${formatTimeShort(getAttendanceRecordMs(a))} น.${translateVerificationBadge(a)}`
        )
        .join(', ')}`
    );
    const forgotClockInToday = staffAttendToday.find(
      (a) =>
        a.actionType === 'clock_in' &&
        a.verificationMethod === 'forgot_tap' &&
        a.approvalStatus !== 'rejected'
    );
    if (forgotClockInToday) {
      const unlockInfo = getForgotTapClockOutUnlockMs({
        dateStr: todayKey,
        shiftLabel: forgotClockInToday.shiftLabel,
        rosterMode,
        clockInMs: getAttendanceRecordMs(forgotClockInToday),
      });
      items.push(
        `• ชดเชยเวลาออกงาน (ลืมกดลงเวลา): ปลดล็อกปุ่มออกงานเวลา ${unlockInfo.unlockLabel} น. (ปกติ ${unlockInfo.normalEndLabel} น. +15 นาที)`
      );
    }
  } else {
    items.push(
      latestAttend
        ? `• เข้า-ออกงานวันนี้: ยังไม่พบรายการวันนี้ (ล่าสุด ${translateAttendanceAction(latestAttend.actionType)} เมื่อ ${formatDateTimeShort(getAttendanceRecordMs(latestAttend))}${translateVerificationBadge(latestAttend)})`
        : '• เข้า-ออกงาน: ยังไม่พบรายการในระบบ'
    );
  }

  const latestNormalLeave = staffLeaves.find((l) => !isAutoLateDeductionLeave(l));
  items.push(
    onLeaveToday
      ? `• สถานะวันลาวันนี้: ${translateLeaveType(onLeaveToday.leaveType)} [${translateLeaveStatus(onLeaveToday.status)}]`
      : `• ประวัติการลา: ทั้งหมด ${staffLeaves.filter((l) => !isAutoLateDeductionLeave(l)).length} รายการ${
          latestNormalLeave
            ? ` (ล่าสุด ${translateLeaveType(latestNormalLeave.leaveType)} ${formatDisplayDate(latestNormalLeave.leaveDate)} [${translateLeaveStatus(latestNormalLeave.status)}])`
            : ''
        }`
  );

  return {
    matched: true,
    categoryLabel: 'ข้อมูลรายบุคคล (ทีมงาน)',
    headline: `${person.nickname}${person.position ? ` (${person.position})` : ''}`,
    subline: `สรุปสถานะ ณ ${formatDisplayDate(todayKey)}`,
    items,
  };
}

function buildRosterAnswer(dataset: QuickQaDataset, now: Date): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const tomorrowDate = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1
  );
  const tomorrowKey = formatDateStrLocal(tomorrowDate);
  const rosterMode = getRosterMode(dataset);
  const earlyNightWatch = isEarlyMorningNightWatchWindow(now);

  const todayRoster = computeRosterForDate({
    dateStr: todayKey,
    rosterMode,
    approvedLeaves: dataset.leaves,
    isEarlyMorningNightWatchWindow: earlyNightWatch,
  });
  const tomorrowRoster = computeRosterForDate({
    dateStr: tomorrowKey,
    rosterMode,
    approvedLeaves: dataset.leaves,
  });

  const items: string[] = [
    `• กะเช้าวันนี้: ${
      todayRoster.shiftA.length > 0
        ? `กะ A (${todayRoster.shiftTimes.A}): ${formatStaffList(todayRoster.shiftA)}`
        : todayRoster.shiftB.length > 0
        ? `กะ B (${todayRoster.shiftTimes.B}): ${formatStaffList(todayRoster.shiftB)}`
        : '-'
    }`,
    `• กะสาย/บ่ายวันนี้: ${
      todayRoster.shiftC.length > 0
        ? `กะ C (${todayRoster.shiftTimes.C}): ${formatStaffList(todayRoster.shiftC)} · `
        : ''
    }กะ D (${todayRoster.shiftTimes.D}): ${formatStaffList(todayRoster.shiftD)}`,
    `• เวรไนท์วอช (${earlyNightWatch ? 'ช่วงเช้ามืด 00:00–04:00 น.' : 'คืนนี้'}): ${getStaffDisplayName(todayRoster.nightWatch)}${
      todayRoster.off.length > 0
        ? ` · หยุดประจำสัปดาห์/ลา: ${formatStaffList(todayRoster.off)}`
        : ''
    }`,
  ];

  if (todayRoster.swapSummary) {
    items.push(`• การสลับกะวันนี้: ${todayRoster.swapSummary}`);
  }
  if (todayRoster.substitutionNote) {
    items.push(`• หมายเหตุแทนกะ: ${todayRoster.substitutionNote}`);
  }

  items.push(
    `• พรีวิววันพรุ่งนี้ (วัน${tomorrowRoster.dayNameTh} ${formatDisplayDate(tomorrowKey)}): ${formatRosterShiftSummaryLine(tomorrowRoster)}`
  );
  items.push(
    '• วันหยุดประจำสัปดาห์ (ล็อกสีเทาอัตโนมัติ): พี่กิ๊ก (ศุกร์) · พี่เกด (พฤหัสบดี) · พี่กุ๊ก (เสาร์) · พี่เอก (อาทิตย์)'
  );
  items.push(
    '• กฎเวรไนท์วอช & แทนกะ: ช่วง 00:00–04:00 น. = คนเข้ากะเช้าวันนั้น · ช่วง 04:01–23:59 น. = คนเข้ากะเช้าวันถัดไป (คำนวณแทนกะ 4 กรณีอัตโนมัติ)'
  );

  return {
    matched: true,
    categoryLabel: 'ตารางเวร & กะงาน',
    headline: `ตารางเวรวัน${todayRoster.dayNameTh} (${formatDisplayDate(todayKey)})`,
    subline: `${getSchoolModeLabel(rosterMode)} · ${getVerificationModeLabel(rosterMode)}`,
    items,
  };
}

function buildDriverAnswer(dataset: QuickQaDataset, now: Date): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const currentMonthKey = todayKey.slice(0, 7);
  const kookOtMins = dataset.otLogs
    .filter((o) => o.staffKey === 'kook')
    .reduce((sum, o) => sum + (o.durationMinutes || 0), 0);
  const kikOtMins = dataset.otLogs
    .filter((o) => o.staffKey === 'kik')
    .reduce((sum, o) => sum + (o.durationMinutes || 0), 0);

  const upcomingUnavail = dataset.driverUnavailability
    .filter((u) => u.date >= todayKey && u.date.startsWith(currentMonthKey))
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 6);

  const items: string[] = [
    `• พี่กุ๊ก (KOOK): ${translateDriverStatus(dataset.driverStatus.kookStatus)}${
      dataset.driverStatus.kookNote ? ` (${dataset.driverStatus.kookNote})` : ''
    } · OT สะสม ${(kookOtMins / 60).toFixed(1)} ชม.`,
    `• พี่กิ๊ก (KIK): ${translateDriverStatus(dataset.driverStatus.kikStatus)}${
      dataset.driverStatus.kikNote ? ` (${dataset.driverStatus.kikNote})` : ''
    } · OT สะสม ${(kikOtMins / 60).toFixed(1)} ชม.`,
  ];

  if (upcomingUnavail.length > 0) {
    items.push(
      `• วันไม่สะดวกขับรถเดือนนี้ (${formatDisplayMonth(currentMonthKey)}): ${upcomingUnavail
        .map((u) => `${u.nickname} (${formatDisplayDate(u.date)})`)
        .join(', ')}`
    );
  } else {
    items.push(
      `• ปฏิทินงดขับรถเดือนนี้ (${formatDisplayMonth(currentMonthKey)}): ไม่มีวันที่ลงงดขับตั้งแต่วันนี้จนสิ้นเดือน`
    );
  }

  return {
    matched: true,
    categoryLabel: 'สถานะคนขับรถ & OT',
    headline: `พี่กุ๊ก: ${translateDriverStatus(dataset.driverStatus.kookStatus)} · พี่กิ๊ก: ${translateDriverStatus(dataset.driverStatus.kikStatus)}`,
    items,
  };
}

function buildSupplyAnswer(dataset: QuickQaDataset): QuickQaAnswer {
  const pending = dataset.supplies.filter((s) => s.status === 'pending');
  const approved = dataset.supplies.filter((s) => s.status === 'approved');
  const purchased = dataset.supplies.filter((s) => s.status === 'purchased');
  const pendingTotal = pending.reduce(
    (sum, s) => sum + (Number(s.estimatedPrice) || 0),
    0
  );

  const topList = (pending.length > 0 ? pending : dataset.supplies)
    .slice(0, 6)
    .map(
      (s) =>
        `• ${s.itemName} (${s.quantity} ${s.unit}) — ${cleanName(s.nickname)} · ${
          s.estimatedPrice > 0 ? `${s.estimatedPrice.toLocaleString()} บ. · ` : ''
        }[${translateSupplyStatus(s.status)}]`
    );

  return {
    matched: true,
    categoryLabel: 'เบิกรายการซื้อของใช้',
    headline: `ทั้งหมด ${dataset.supplies.length} รายการ (รอพิจารณา ${pending.length} รายการ${
      pendingTotal > 0 ? ` · ประมาณ ${pendingTotal.toLocaleString()} บาท` : ''
    })`,
    subline: `อนุมัติแล้ว ${approved.length} · ซื้อแล้ว ${purchased.length}`,
    items: topList.length > 0 ? topList : ['• ยังไม่มีรายการเบิกซื้อของใช้ในระบบ'],
  };
}

function buildHealthAnswer(dataset: QuickQaDataset, now: Date): QuickQaAnswer {
  const monthKey = formatDateKeyLocal(now).slice(0, 7);
  const thisMonth = dataset.healths.filter((h) => h.monthKey === monthKey);
  const donePins = new Set(thisMonth.map((h) => h.userId));
  const missing = BUILT_IN_KIDS.filter((k) => !donePins.has(k.pin));
  const symptomatic = thisMonth.filter(
    (h) => h.condition && !h.condition.includes('แข็งแรงดี')
  );
  const healthCycle = getActiveHealthCycleState(now);

  const items: string[] = [
    `• รอบบันทึกสุขภาพประจำเดือน: เปิดรับ ${healthCycle.activeWindow.shortRangeLabelTh} (3 วันทำการก่อนวันที่ 1 ถึงวันที่ 1) · สรุปให้ผู้จัดการวันที่ 2 (${
      healthCycle.isOpen ? 'กำลังเปิดรับข้อมูลอยู่' : `รอบถัดไป ${healthCycle.nextWindow.shortRangeLabelTh}`
    })`,
    `• ส่งข้อมูลเดือน ${formatDisplayMonth(monthKey)} แล้ว: ${donePins.size}/${BUILT_IN_KIDS.length} คน`,
  ];

  if (symptomatic.length > 0) {
    items.push(
      `• น้องที่มีอาการผิดปกติ/ต้องดูแล (${symptomatic.length}): ${symptomatic
        .map((h) => `${cleanName(h.nickname)} (${h.condition})`)
        .join(', ')}`
    );
  } else if (thisMonth.length > 0) {
    items.push('• อาการสุขภาพเดือนนี้: ทุกคนที่ส่งรายงานแข็งแรงดีปกติ');
  }

  if (missing.length > 0) {
    items.push(
      `• ยังไม่ส่งเดือนนี้ (${missing.length} คน): ${missing
        .map((k) => k.nickname)
        .join(', ')}`
    );
  }

  return {
    matched: true,
    categoryLabel: 'ข้อมูลสุขภาพประจำเดือน',
    headline: `สุขภาพเดือน ${formatDisplayMonth(monthKey)}: ส่งแล้ว ${donePins.size}/${BUILT_IN_KIDS.length} คน`,
    subline: healthCycle.isOpen
      ? `รอบ ${healthCycle.activeWindow.monthLabelTh} เปิดให้บันทึกแล้ว`
      : `นอกรอบบันทึกปกติ (เปิดรอบถัดไป ${healthCycle.nextWindow.windowStartLabelTh})`,
    items,
  };
}

function buildLeaveAnswer(dataset: QuickQaDataset, now: Date): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const currentYear = now.getFullYear();

  const activeToday = dataset.leaves.filter(
    (l) =>
      l.status !== 'rejected' &&
      !isAutoLateDeductionLeave(l) &&
      isDateInLeaveRange(todayKey, l)
  );
  const autoLateToday = dataset.leaves.filter(
    (l) =>
      l.status !== 'rejected' &&
      isAutoLateDeductionLeave(l) &&
      isDateInLeaveRange(todayKey, l)
  );
  const pending = dataset.leaves.filter(
    (l) => l.status === 'submitted' && !isAutoLateDeductionLeave(l)
  );
  const upcoming = dataset.leaves
    .filter(
      (l) =>
        l.status !== 'rejected' &&
        !isAutoLateDeductionLeave(l) &&
        (l.endDate || l.leaveDate) >= todayKey
    )
    .slice(0, 5);

  const quotaLines = CORE_STAFF_MEMBERS.map((m) => {
    const bd = getLeaveBreakdownInYear(dataset.leaves, m.staffKey, currentYear);
    const rem = Math.max(0, ANNUAL_LEAVE_QUOTA - bd.totalUsed);
    return `${m.nickname} ใช้ ${bd.totalUsed}/${ANNUAL_LEAVE_QUOTA} (เหลือ ${rem} · หยุด${getWeeklyOffDayLabel(m.staffKey)})`;
  }).join(' | ');

  const items: string[] = [];
  if (activeToday.length > 0) {
    items.push(
      `• ลาวันนี้ (${formatDisplayDate(todayKey)}): ${activeToday
        .map((l) => `${cleanName(l.nickname)} (${translateLeaveType(l.leaveType)})`)
        .join(', ')}`
    );
  } else {
    items.push(`• ลาวันนี้ (${formatDisplayDate(todayKey)}): ไม่มีทีมงานแจ้งลางาน`);
  }

  if (autoLateToday.length > 0) {
    items.push(
      `• ตัดวันลาอัตโนมัติวันนี้ (มาสายเกินกำหนด): ${autoLateToday
        .map((l) => `${cleanName(l.nickname)}`)
        .join(', ')}`
    );
  }

  items.push(`• โควตาวันลาปี ${currentYear + 543} (คนละ ${ANNUAL_LEAVE_QUOTA} วัน/ปี): ${quotaLines}`);
  items.push(
    '• กติกาปฏิทินทีม: ปฏิทินแสดง 3 สถานะ (🟠 รออนุมัติ กดยกเลิกคืนโควตาได้, 🟢 อนุมัติแล้ว, 🚫 วันหยุดปกติสีเทา) · เลือกวันลาหลายวันระบบข้ามวันหยุดสีเทาให้อัตโนมัติ ไม่หักโควตา + ป้องกันลากะเช้า/ไนท์วอชชนกัน'
  );

  for (const l of upcoming) {
    items.push(
      `• ${cleanName(l.nickname)}: ${translateLeaveType(l.leaveType)} วันที่ ${formatDisplayDate(l.leaveDate)}${
        l.endDate && l.endDate !== l.leaveDate ? ` ถึง ${formatDisplayDate(l.endDate)}` : ''
      } [${translateLeaveStatus(l.status)}]`
    );
  }

  return {
    matched: true,
    categoryLabel: 'วันลา & โควตาทีมงาน',
    headline: `วันนี้ลา ${activeToday.length} คน · รออนุมัติ ${pending.length} รายการ`,
    subline: `โควตาปีละ ${ANNUAL_LEAVE_QUOTA} วัน/คน (ไม่หักวันหยุดประจำสัปดาห์ · ชดเชย OT/สลับกะไม่ตัดโควตา)`,
    items,
  };
}

function buildAttendanceAnswer(dataset: QuickQaDataset, now: Date): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const rosterMode = getRosterMode(dataset);
  const todayLogs = dataset.attendances.filter(
    (a) => getAttendanceDateKey(a) === todayKey
  );
  const pendingForgotTap = dataset.attendances.filter(
    (a) =>
      a.verificationMethod === 'forgot_tap' && a.approvalStatus === 'pending'
  );
  const list = (todayLogs.length > 0 ? todayLogs : dataset.attendances)
    .slice(0, 6)
    .map((a) => {
      const ms = getAttendanceRecordMs(a);
      return `• [${formatDateTimeShort(ms)}] ${cleanName(a.nickname)} — ${translateAttendanceAction(a.actionType)}${
        a.shiftLabel ? ` (${a.shiftLabel})` : ''
      }${translateVerificationBadge(a)}`;
    });

  const morningDeadline = `${String(MORNING_FIXED_DEADLINE_HOUR).padStart(
    2,
    '0'
  )}:${String(MORNING_FIXED_DEADLINE_MINUTE).padStart(2, '0')}`;

  const items = [
    `• โหมดยืนยันตัวตนหลักวันนี้: ${getVerificationModeLabel(rosterMode)}`,
    ...(list.length > 0 ? list : ['• ยังไม่พบประวัติการเข้า-ออกงาน']),
    `• กติกาลงเวลา: กะเช้า (A/B) เช็กอินได้ถึง ${morningDeadline} น. · กะบ่าย (C/D) สายได้ไม่เกิน ${LATE_GRACE_MINUTES} นาที (เกินกำหนดตัดวันลาอัตโนมัติ 1 วัน) · 🆘 ลืมกดลงเวลาชดเชยเวลาออกงาน +${FORGOT_TAP_CLOCK_OUT_COMPENSATION_MINUTES} นาที (A 13:45, B 15:15, C 17:15, D 23:15 น.)`,
  ];

  return {
    matched: true,
    categoryLabel: 'เข้า-ออกงานทีมงาน',
    headline: `บันทึกเข้า-ออกงานวันนี้ ${todayLogs.length} รายการ${
      pendingForgotTap.length > 0
        ? ` · รออนุมัติลืมกด ${pendingForgotTap.length}`
        : ''
    }`,
    subline:
      todayLogs.length === 0
        ? 'แสดงรายการล่าสุดที่มีในระบบแทน'
        : `วิธีหลักวันนี้: ${getVerificationModeLabel(rosterMode)}`,
    items,
  };
}

function buildAttendanceRulesAnswer(
  dataset: QuickQaDataset,
  now: Date
): QuickQaAnswer {
  const rosterMode = getRosterMode(dataset);
  const todayKey = formatDateKeyLocal(now);
  const pendingForgotTap = dataset.attendances.filter(
    (a) =>
      a.verificationMethod === 'forgot_tap' && a.approvalStatus === 'pending'
  );
  const morningDeadline = `${String(MORNING_FIXED_DEADLINE_HOUR).padStart(
    2,
    '0'
  )}:${String(MORNING_FIXED_DEADLINE_MINUTE).padStart(2, '0')}`;

  return {
    matched: true,
    categoryLabel: 'กติกาลงเวลา & ยืนยันตัวตน',
    headline: `กติกาลงเวลาเข้า-ออกงาน (${formatDisplayDate(todayKey)})`,
    subline: `โหมดที่ผู้จัดการเปิดใช้วันนี้: ${getVerificationModeLabel(rosterMode)}`,
    items: [
      `• โหมดยืนยันตัวตนหลัก: ผู้จัดการสลับได้ระหว่าง โหมด A (📸 ถ่ายรูปประทับลายน้ำวัน-เวลาจริง) หรือ โหมด B (🔢 รหัสสุ่ม 4 หลักบนกระดานหน้างาน รีเฟรชทุกวัน 00:00 น.)`,
      `• ช่วงเวลาเข้างาน & ตัดวันลาอัตโนมัติ: ปุ่มเปิดก่อนเริ่มกะ 15 นาที (ซ่อนฟังก์ชันกด 5 ครั้งเข้าก่อนเวลาแล้ว) · กะเช้า A/B เช็กอินได้ถึง ${morningDeadline} น. · กะบ่าย C/D สายได้ ${LATE_GRACE_MINUTES} นาที · เกินกำหนดระบบตัดวันลาอัตโนมัติ 1 วัน`,
      `• 🆘 ลืมกดลงเวลา (ชดเชย +${FORGOT_TAP_CLOCK_OUT_COMPENSATION_MINUTES} นาที): ต้องส่งคำขอให้ผู้จัดการตรวจสอบและปรับเวลาเข้างาน (รออนุมัติตอนนี้ ${pendingForgotTap.length} รายการ) โดยปุ่มออกงานจะปลดล็อกช้ากว่าเวลาเลิกกะปกติ ${FORGOT_TAP_CLOCK_OUT_COMPENSATION_MINUTES} นาที (กะ A 13:45 · กะ B 15:15 · กะ C 17:15 · กะ D 23:15 น.)`,
      '• ลาด่วน: ซ่อนตัวเลขโควตา 3/3 บนปุ่มแล้ว และปุ่มจะแสดงขึ้นที่หน้าเข้างานเฉพาะเมื่อกดเข้างานครบ 2 ชั่วโมงแล้วเท่านั้น (หากมีเวรไนท์วอชคืนนั้นจะไม่สามารถกดลาด่วนได้)',
    ],
  };
}

function buildPenaltyAndRoutineAnswer(
  dataset: QuickQaDataset,
  now: Date
): QuickQaAnswer {
  const weekKey = getWeekCycleKey(now);
  const itemsSummary = buildWeeklySummaryItems(dataset.routineLogs, weekKey);
  const withPenalties = itemsSummary.filter((w) => w.lateCount > 0);
  const totalFine = itemsSummary.reduce((acc, w) => acc + w.totalFineBaht, 0);
  const totalFree = itemsSummary.reduce(
    (acc, w) => acc + w.freeDayDeductions,
    0
  );
  const totalKitchen = itemsSummary.reduce(
    (acc, w) => acc + w.kitchenCleanings,
    0
  );
  const weekExcusedLogs = dataset.routineLogs.filter(
    (l) => l.weekCycleKey === weekKey && isExcusedRoutineLeaveLog(l)
  );

  const items: string[] = [];
  if (withPenalties.length === 0) {
    items.push('• สัปดาห์นี้ยังไม่มีน้องคนใดมาสายหรือถูกบันทึกบทลงโทษ');
  } else {
    for (const w of withPenalties) {
      const parts: string[] = [`สาย ${w.lateCount} ครั้ง`];
      if (w.totalFineBaht > 0) parts.push(`ปรับ ${w.totalFineBaht} บ.`);
      if (w.freeDayDeductions > 0)
        parts.push(`หักฟรีเดย์ ${w.freeDayDeductions} วัน`);
      if (w.kitchenCleanings > 0) parts.push(`ล้างครัว ${w.kitchenCleanings} ครั้ง`);
      items.push(
        `• ${getKidEmoji(w.userId)} ${w.nickname}: ${parts.join(' · ')}`
      );
    }
  }

  if (weekExcusedLogs.length > 0) {
    const names = Array.from(
      new Set(weekExcusedLogs.map((l) => cleanName(l.nickname)))
    ).join(', ');
    items.push(
      `• 🏥 ลาช่วงเช้า (ไม่ไปโรงเรียน) สัปดาห์นี้ ${weekExcusedLogs.length} ครั้ง (${names}): ถือว่าไม่มีบทลงโทษใดๆ (ไม่เสียค่าปรับ / ไม่หักฟรีเดย์ / ไม่ล้างครัว)`
    );
  } else {
    items.push(
      '• กติกาเช็คอินช่วงเช้า (ปุ่มลา): หากน้องไม่ได้ไปโรงเรียนช่วงเช้า พี่เลี้ยงสามารถกดรายชื่อและกด "ปุ่มลา" ได้ โดยน้องจะไม่ได้รับบทลงโทษใดๆ ค่ะ'
    );
  }

  return {
    matched: true,
    categoryLabel: 'กิจวัตร & บทลงโทษสัปดาห์นี้',
    headline: `สัปดาห์นี้ (เริ่ม ${formatDisplayDate(weekKey)}) สายรวม ${withPenalties.reduce((a, b) => a + b.lateCount, 0)} ครั้ง · ค่าปรับรวม ${totalFine} บ.`,
    subline:
      totalFree > 0 || totalKitchen > 0
        ? `หักฟรีเดย์รวม ${totalFree} วัน · ทำความสะอาดครัว ${totalKitchen} ครั้ง`
        : 'สรุปรอบสัปดาห์ทุกวันศุกร์ 22:45 น. · ไม่ถูกลงโทษสะสมสิทธิ์เกมพี่หมีสอยดาว',
    items,
  };
}

function buildSystemUpdatesSummaryAnswer(
  dataset: QuickQaDataset,
  now: Date
): QuickQaAnswer {
  const rosterMode = getRosterMode(dataset);
  const healthCycle = getActiveHealthCycleState(now);
  const morningDeadline = `${String(MORNING_FIXED_DEADLINE_HOUR).padStart(
    2,
    '0'
  )}:${String(MORNING_FIXED_DEADLINE_MINUTE).padStart(2, '0')}`;

  return {
    matched: true,
    categoryLabel: 'อัปเดตกติกาและระบบปัจจุบัน',
    headline: 'สรุปฟีเจอร์และกติกาทั้งหมดที่อัปเดตล่าสุดในระบบ BARNHEM',
    subline: `โหมดกิจวัตร: ${ROUTINE_MODE_LABELS[dataset.routineConfig.activeMode]} · ${getVerificationModeLabel(rosterMode)}`,
    items: [
      `1) ตารางเวร 4 พี่เลี้ยง & แทนกะอัตโนมัติ: พี่กิ๊ก (หยุด ศ.) · พี่เกด (หยุด พฤ.) · พี่กุ๊ก (หยุด ส.) · พี่เอก (หยุด อา.) + แทนกะเช้าและคำนวณเวรไนท์วอชตามคนเข้ากะเช้าวันถัดไปอัตโนมัติ 4 กรณี (${getSchoolModeLabel(rosterMode)})`,
      `2) ยืนยันตัวตนลงเวลาเข้า-ออกงาน: ผู้จัดการสลับโหมดหลักได้ระหว่าง โหมด A (📸 ถ่ายรูปประทับลายน้ำ) กับ โหมด B (🔢 รหัสสุ่ม 4 หลักบนกระดานหน้างาน รีเฟรชทุก 00:00 น.)`,
      `3) กติกาเข้า-ออกงาน & 🆘 ลืมกดลงเวลา: กะเช้า (A/B) เช็กอินได้ถึง ${morningDeadline} น. · กะบ่าย (C/D) สายได้ ${LATE_GRACE_MINUTES} นาที (เกินกำหนดตัดวันลา 1 วัน) · ซ่อนปุ่มกด 5 ครั้งเข้าก่อนเวลาแล้ว · หากกด 🆘 ลืมกดลงเวลา ปุ่มออกงานจะปลดล็อกชดเชย +${FORGOT_TAP_CLOCK_OUT_COMPENSATION_MINUTES} นาที (A 13:45, B 15:15, C 17:15, D 23:15 น.) และรออนุมัติจากผู้จัดการ`,
      '4) ปุ่มลาด่วน: ซ่อนตัวเลขโควตา 3/3 และซ่อนปุ่มจนกว่าจะกดเข้างานครบ 2 ชั่วโมงแล้วจึงขึ้นให้ใช้ในหน้าเข้างาน (เว้นคืนมีเวรไนท์วอช)',
      `5) ระบบลางาน & ปฏิทินทีม: โควตา ${ANNUAL_LEAVE_QUOTA} วัน/ปี · เลือกวันลาหลายวันระบบข้ามวันหยุดสีเทา (🚫) อัตโนมัติไม่หักโควตา · แสดง 3 สถานะ (🟠 รออนุมัติ กดยกเลิกคืนโควตาได้, 🟢 อนุมัติแล้ว, 🚫 วันหยุดปกติ)`,
      '6) เช็คอินกิจวัตรช่วงเช้าเพิ่ม "ปุ่มลา": สำหรับน้องที่ไม่ได้ไปโรงเรียนช่วงเช้า พี่เลี้ยงกดรายชื่อแล้วกดปุ่มลาได้เลย ถือว่าไม่ได้รับบทลงโทษใดๆ (ไม่ปรับ/ไม่หักฟรีเดย์/ไม่ล้างครัว)',
      `7) สุขภาพประจำเดือน & พี่หมีสอยดาว: สุขภาพเปิดส่ง 3 วันทำการก่อนวันที่ 1 ถึงวันที่ 1 และสรุปรายงานวันที่ 2 (${
        healthCycle.isOpen
          ? 'รอบนี้เปิดอยู่'
          : `รอบถัดไป ${healthCycle.nextWindow.shortRangeLabelTh}`
      }) · เกมพี่หมีสอยดาวสะสมสิทธิ์รายสัปดาห์เมื่อไม่ถูกลงโทษ`,
    ],
  };
}

function extractDateKeyFromQuery(queryText: string, now: Date): string | null {
  const q = queryText.trim();
  const isoMatch = q.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const dmyFullMatch = q.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/);
  if (dmyFullMatch) {
    const day = Number(dmyFullMatch[1]);
    const month = Number(dmyFullMatch[2]);
    const year = Number(dmyFullMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }

  if (q.includes('เมื่อวาน')) {
    const y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    return formatDateKeyLocal(y);
  }

  if (q.includes('พรุ่งนี้')) {
    const t = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return formatDateKeyLocal(t);
  }

  const dmMatch = q.match(/\b(\d{1,2})[-/](\d{1,2})\b/);
  if (dmMatch) {
    const day = Number(dmMatch[1]);
    const month = Number(dmMatch[2]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      return `${now.getFullYear()}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return null;
}

function buildDateSpecificAnswer(
  dateKey: string,
  dataset: QuickQaDataset
): QuickQaAnswer {
  const rosterMode = getRosterMode(dataset);
  const dateRoster = computeRosterForDate({
    dateStr: dateKey,
    rosterMode,
    approvedLeaves: dataset.leaves,
  });

  const rLogs = dataset.routineLogs.filter((l) => l.dateKey === dateKey);
  const rLate = rLogs.filter((r) => !isExcusedRoutineLeaveLog(r) && r.isLate);
  const rExcused = rLogs.filter((r) => isExcusedRoutineLeaveLog(r));

  const wLogs = dataset.wakeups.filter(
    (w) =>
      w.checkedInDate === dateKey || getRecordDateKey(w.createdAt) === dateKey
  );
  const aLogs = dataset.attendances.filter(
    (a) => getAttendanceDateKey(a) === dateKey
  );
  const lLogs = dataset.leaves.filter(
    (l) =>
      l.status !== 'rejected' &&
      !isAutoLateDeductionLeave(l) &&
      isDateInLeaveRange(dateKey, l)
  );
  const autoLateLogs = dataset.leaves.filter(
    (l) =>
      l.status !== 'rejected' &&
      isAutoLateDeductionLeave(l) &&
      isDateInLeaveRange(dateKey, l)
  );

  const routineNotes: string[] = [];
  if (rLate.length > 0) routineNotes.push(`สาย ${rLate.length} ครั้ง`);
  if (rExcused.length > 0) routineNotes.push(`ลาช่วงเช้า ${rExcused.length} ครั้ง`);

  const items: string[] = [
    `• ตารางเวรวัน${dateRoster.dayNameTh}: ${formatRosterShiftSummaryLine(dateRoster)}`,
    `• กิจวัตร: ${rLogs.length} รายการ${
      routineNotes.length > 0 ? ` (${routineNotes.join(', ')})` : ''
    }`,
    `• เช็กอินตื่นเช้า: ${wLogs.length} คน${
      wLogs.length > 0 ? ` (${wLogs.map((w) => cleanName(w.nickname)).join(', ')})` : ''
    }`,
    `• พนักงานเข้า-ออกงาน: ${aLogs.length} รายการ`,
    `• วันลา: ${
      lLogs.length > 0
        ? lLogs
            .map((l) => `${cleanName(l.nickname)} (${translateLeaveType(l.leaveType)})`)
            .join(', ')
        : 'ไม่มี'
    }${
      autoLateLogs.length > 0
        ? ` · ตัดวันลาอัตโนมัติ: ${autoLateLogs
            .map((l) => cleanName(l.nickname))
            .join(', ')}`
        : ''
    }`,
  ];

  const displayDate = formatDisplayDate(dateKey);
  return {
    matched: true,
    categoryLabel: `ข้อมูลวันที่ ${displayDate}`,
    headline: `วันที่ ${displayDate} (วัน${dateRoster.dayNameTh}): รวมพบ ${rLogs.length + wLogs.length + aLogs.length + lLogs.length} รายการ`,
    items,
  };
}

export function answerQuickQuestion(
  rawQuery: string,
  dataset: QuickQaDataset,
  now = new Date()
): QuickQaAnswer {
  const q = rawQuery.trim();
  const qLower = q.toLowerCase();

  if (!q) {
    return buildTodaySummaryAnswer(dataset, now);
  }

  // 1. Exact Quick Chip / High-Level Summary & Rule Updates Intents
  if (
    qLower.includes('สรุปยอดวันนี้') ||
    qLower === 'สรุปวันนี้' ||
    qLower === 'ยอดวันนี้' ||
    qLower === 'วันนี้'
  ) {
    return buildTodaySummaryAnswer(dataset, now);
  }

  if (
    qLower.includes('อัปเดตกติกา') ||
    qLower.includes('กติกาปัจจุบัน') ||
    qLower.includes('กติกาใหม่') ||
    qLower.includes('กติกาทั้งหมด') ||
    qLower.includes('เปลี่ยนแปลง') ||
    qLower.includes('ระบบใหม่') ||
    qLower.includes('ฟีเจอร์ใหม่') ||
    qLower.includes('อัพเดทล่าสุด')
  ) {
    return buildSystemUpdatesSummaryAnswer(dataset, now);
  }

  if (
    qLower.includes('ยังไม่ส่ง') ||
    qLower.includes('ยังไม่มา') ||
    qLower.includes('ตกหล่น') ||
    qLower.includes('ค้างส่ง') ||
    qLower.includes('ยังไม่กด') ||
    qLower.includes('ใครขาด')
  ) {
    return buildMissingAnswer(dataset, now);
  }

  if (
    qLower.includes('รายการล่าสุด') ||
    qLower === 'ล่าสุด' ||
    qLower === 'อัปเดตล่าสุด'
  ) {
    return buildLatestRecordsAnswer(dataset);
  }

  if (
    qLower.includes('เช็กสถานะทั้งหมด') ||
    qLower.includes('สถานะทั้งหมด') ||
    qLower.includes('ภาพรวม')
  ) {
    return buildAllStatusAnswer(dataset, now);
  }

  // 2. Person lookup (and optional comparison)
  const matchedPeople = findMatchedPeople(q, dataset);
  if (matchedPeople.length === 1) {
    return buildPersonAnswer(matchedPeople[0], dataset, now);
  }
  if (matchedPeople.length >= 2) {
    const firstTwo = matchedPeople.slice(0, 3);
    const items = firstTwo.map((p) => {
      const ans = buildPersonAnswer(p, dataset, now);
      return `【${ans.headline}】\n${ans.items.slice(0, 3).join('\n')}`;
    });
    return {
      matched: true,
      categoryLabel: 'เปรียบเทียบ / หลายคน',
      headline: `ข้อมูลเปรียบเทียบ ${firstTwo.map((p) => p.nickname).join(' vs ')}`,
      items,
    };
  }

  // 3. Date-specific query
  const explicitDate = extractDateKeyFromQuery(q, now);
  if (explicitDate) {
    return buildDateSpecificAnswer(explicitDate, dataset);
  }

  // 4. Domain keyword matchers
  if (
    qLower.includes('ลืมกดลงเวลา') ||
    qLower.includes('ลืมลงเวลา') ||
    qLower.includes('ชดเชย 15') ||
    qLower.includes('15 นาที') ||
    qLower.includes('ยืนยันตัวตน') ||
    qLower.includes('รหัส 4 หลัก') ||
    qLower.includes('รหัสกระดาน') ||
    qLower.includes('ลาด่วน') ||
    qLower.includes('2 ชั่วโมง') ||
    qLower.includes('กด 5 ครั้ง') ||
    qLower.includes('ตัดวันลา')
  ) {
    return buildAttendanceRulesAnswer(dataset, now);
  }

  if (
    qLower.includes('ตารางเวร') ||
    qLower.includes('เวรวันนี้') ||
    qLower.includes('ใครเข้าเวร') ||
    qLower.includes('กะเช้า') ||
    qLower.includes('กะบ่าย') ||
    qLower.includes('กะ a') ||
    qLower.includes('กะ b') ||
    qLower.includes('กะ c') ||
    qLower.includes('กะ d') ||
    qLower.includes('วันหยุดประจำสัปดาห์') ||
    qLower.includes('แทนกะ') ||
    qLower.includes('ปิดเทอม')
  ) {
    return buildRosterAnswer(dataset, now);
  }

  if (
    qLower.includes('ปุ่มลา') ||
    qLower.includes('ลาช่วงเช้า') ||
    qLower.includes('ไม่ไปโรงเรียน') ||
    qLower.includes('เช็คอินช่วงเช้า') ||
    qLower.includes('เช็กอินช่วงเช้า')
  ) {
    return buildPenaltyAndRoutineAnswer(dataset, now);
  }

  if (
    qLower.includes('คนขับ') ||
    qLower.includes('ขับรถ') ||
    qLower.includes('ot') ||
    qLower.includes('โอที') ||
    qLower.includes('รถ')
  ) {
    return buildDriverAnswer(dataset, now);
  }

  if (
    qLower.includes('เบิก') ||
    qLower.includes('ซื้อของ') ||
    qLower.includes('ของใช้') ||
    qLower.includes('รอซื้อ') ||
    qLower.includes('งบ')
  ) {
    return buildSupplyAnswer(dataset);
  }

  if (
    qLower.includes('สุขภาพ') ||
    qLower.includes('ป่วย') ||
    qLower.includes('น้ำหนัก') ||
    qLower.includes('ส่วนสูง') ||
    qLower.includes('เสื้อ') ||
    qLower.includes('รองเท้า') ||
    qLower.includes('ไข้') ||
    qLower.includes('หวัด')
  ) {
    return buildHealthAnswer(dataset, now);
  }

  if (
    qLower.includes('ลางาน') ||
    qLower.includes('วันลา') ||
    qLower.includes('โควตา') ||
    qLower.includes('สลับกะ') ||
    qLower.includes('แลกกะ') ||
    qLower.includes('ใครลา') ||
    qLower === 'ลา'
  ) {
    return buildLeaveAnswer(dataset, now);
  }

  if (
    qLower.includes('เข้างาน') ||
    qLower.includes('ออกงาน') ||
    qLower.includes('ไนท์วอช') ||
    qLower.includes('เข้า-ออก') ||
    qLower.includes('ลงเวลา')
  ) {
    return buildAttendanceAnswer(dataset, now);
  }

  if (
    qLower.includes('ตื่นเช้า') ||
    qLower.includes('ตื่นนอน') ||
    qLower.includes('เช็กอินเช้า')
  ) {
    const todayKey = formatDateKeyLocal(now);
    const todayWake = dataset.wakeups.filter(
      (w) =>
        w.checkedInDate === todayKey || getRecordDateKey(w.createdAt) === todayKey
    );
    const recentWake = (todayWake.length > 0 ? todayWake : dataset.wakeups).slice(
      0,
      8
    );
    return {
      matched: true,
      categoryLabel: 'เช็กอินตื่นเช้า',
      headline: `เช็กอินตื่นเช้าวันนี้ ${todayWake.length} คน`,
      subline:
        todayWake.length === 0 ? 'แสดงรายการล่าสุดที่บันทึกไว้แทน' : undefined,
      items:
        recentWake.length > 0
          ? recentWake.map(
              (w) =>
                `• ${cleanName(w.nickname)} (${formatDisplayDate(w.checkedInDate || getRecordDateKey(w.createdAt))} ${formatTimeShort(getRecordDateMs(w.createdAt))} น.)`
            )
          : ['• ยังไม่มีรายการเช็กอินตื่นเช้า'],
    };
  }

  if (
    qLower.includes('ค่าปรับ') ||
    qLower.includes('สาย') ||
    qLower.includes('ลงโทษ') ||
    qLower.includes('ฟรีเดย์') ||
    qLower.includes('ล้างครัว') ||
    qLower.includes('กิจวัตร') ||
    qLower.includes('สอยดาว')
  ) {
    return buildPenaltyAndRoutineAnswer(dataset, now);
  }

  // 5. Fuzzy text search across all Firebase records
  const tokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
  const searchTerms = tokens.length > 0 ? tokens : [qLower];
  const fuzzyHits: string[] = [];

  for (const s of dataset.supplies) {
    const blob = `${s.itemName} ${s.category || ''} ${s.nickname} ${s.note}`.toLowerCase();
    if (searchTerms.some((t) => blob.includes(t))) {
      fuzzyHits.push(
        `• [เบิกของ] ${s.itemName} (${s.quantity} ${s.unit}) — ${cleanName(s.nickname)} [${translateSupplyStatus(s.status)}]`
      );
    }
  }
  for (const r of dataset.routineLogs) {
    const blob = `${r.buttonTitle} ${r.nickname} ${r.penaltyLabel} ${r.note}`.toLowerCase();
    if (searchTerms.some((t) => blob.includes(t))) {
      fuzzyHits.push(
        `• [กิจวัตร ${formatDisplayDate(r.dateKey)}] ${r.buttonTitle} — ${cleanName(r.nickname)}${formatRoutineLogStatusTag(r)}`
      );
    }
  }
  for (const l of dataset.leaves) {
    const blob = `${l.nickname} ${l.reason} ${translateLeaveType(l.leaveType)}`.toLowerCase();
    if (searchTerms.some((t) => blob.includes(t))) {
      fuzzyHits.push(
        `• [วันลา ${formatDisplayDate(l.leaveDate)}] ${cleanName(l.nickname)} — ${l.reason}`
      );
    }
  }
  for (const h of dataset.healths) {
    const blob = `${h.nickname} ${h.condition} ${h.note} ${h.monthKey}`.toLowerCase();
    if (searchTerms.some((t) => blob.includes(t))) {
      fuzzyHits.push(
        `• [สุขภาพ ${formatDisplayMonth(h.monthKey)}] ${cleanName(h.nickname)} — ${h.condition}`
      );
    }
  }

  if (fuzzyHits.length > 0) {
    return {
      matched: true,
      categoryLabel: 'ผลการค้นหาในฐานข้อมูล',
      headline: `พบข้อมูลที่เกี่ยวข้อง ${fuzzyHits.length} รายการ สำหรับ "${q}"`,
      items: fuzzyHits.slice(0, 8),
    };
  }

  // Out of scope / not found -> friendly bear handoff + Mueang Thalang LINE group notice
  return {
    matched: false,
    categoryLabel: 'รับเรื่องคำถามเพิ่มเติมแล้ว',
    headline:
      'ได้รับคำถามเพิ่มเติมแล้วนะคะ น้องหมีจะช่วยแจ้งให้พี่เลี้ยงทราบให้เร็วที่สุด 🐻💌',
    subline:
      'ถ้าต้องการคำตอบด่วนสามารถ สอบถามเข้าไปในกลุ่มไลน์ ชื่อกลุ่มเมืองถลาง ได้เลยค่ะ',
    items: [
      `• คำถามของคุณ: "${q}"`,
      '• หากต้องการค้นหาข้อมูลในระบบ ลองพิมพ์ชื่อเล่น (เช่น เสือ, โบว์, พี่กุ๊ก) หรือเลือกคำถามแนะนำด้านล่างได้เลยค่ะ',
    ],
    suggestions: [
      'สรุปยอดวันนี้',
      'ตารางเวรวันนี้',
      'วันลา & โควตา',
      'อัปเดตกติกาปัจจุบัน',
      'ใครยังไม่ส่ง/ยังไม่มา',
    ],
  };
}

export function formatQaAnswerForCopy(
  question: string,
  answer: QuickQaAnswer
): string {
  const lines = [
    `คำถาม: ${question || answer.categoryLabel}`,
    `${answer.headline}`,
  ];
  if (answer.subline) lines.push(answer.subline);
  if (answer.items.length > 0) {
    lines.push(...answer.items);
  }
  return lines.join('\n');
}
