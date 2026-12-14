import {
  BUILT_IN_KIDS,
  BUILT_IN_USERS,
  DriverStatusConfig,
  DriverUnavailabilityRecord,
  HealthLogRecord,
  MorningCheckinRecord,
  OtLogRecord,
  RoutineLogRecord,
  RoutineSystemConfig,
  StaffAttendanceRecord,
  StaffLeaveRecord,
  SupplyRequestRecord,
} from '../types';
import {
  ROUTINE_MODE_LABELS,
  buildWeeklySummaryItems,
  formatDateKeyLocal,
  getCompletedPinsForButtonToday,
  getKidEmoji,
  getKidNameByPin,
  getWeekCycleKey,
  isButtonScheduledDay,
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
  'ใครยังไม่ส่ง/ยังไม่มา',
  'รายการล่าสุด',
  'เช็กสถานะทั้งหมด',
  'สถานะคนขับรถ',
  'รายการเบิกของ',
  'สรุปค่าปรับสัปดาห์นี้',
];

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

function getRecordDateKey(createdAt: unknown, fallbackDateKey = ''): string {
  const ms = getRecordDateMs(createdAt, 0);
  if (ms > 0) return formatDateKeyLocal(new Date(ms));
  return fallbackDateKey;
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
      return 'ลาฉุกเฉิน';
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
      return 'อนุมัติ';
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
      return 'ลาป่วย (มีใบรับรอง)';
    case 'sick_nocert':
    case 'sick':
      return 'ลาป่วย';
    case 'personal':
      return 'ลากิจ';
    case 'vacation':
      return 'ลาพักร้อน';
    case 'long_leave':
      return 'ลาระยะยาว';
    case 'swap':
      return 'สลับกะ';
    case 'ot_holiday':
      return 'วันหยุดชดเชย OT';
    default:
      return leaveType;
  }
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

  // Also include any dynamically registered nicknames found in logs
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

    // Prevent short English/Thai accidental match inside generic words unless exact or >= 2 chars
    const hit = aliases.some((alias) => {
      if (!alias) return false;
      if (alias.length <= 2) {
        // Match standalone token or exact name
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

function buildTodaySummaryAnswer(
  dataset: QuickQaDataset,
  now: Date
): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const monthKey = todayKey.slice(0, 7);
  const todayRoutines = dataset.routineLogs.filter((l) => l.dateKey === todayKey);
  const lateToday = todayRoutines.filter((l) => l.isLate);
  const todayWakeups = dataset.wakeups.filter(
    (w) =>
      w.checkedInDate === todayKey ||
      getRecordDateKey(w.createdAt) === todayKey
  );
  const todayAttendances = dataset.attendances.filter(
    (a) => getRecordDateKey(a.createdAt) === todayKey
  );
  const pendingSupplies = dataset.supplies.filter((s) => s.status === 'pending');
  const todayLeaves = dataset.leaves.filter((l) => {
    if (l.status === 'rejected') return false;
    const dates =
      l.selectedDates && l.selectedDates.length > 0
        ? l.selectedDates
        : [l.leaveDate];
    return dates.includes(todayKey);
  });
  const monthHealthCount = new Set(
    dataset.healths.filter((h) => h.monthKey === monthKey).map((h) => h.userId)
  ).size;

  const totalActions =
    todayRoutines.length +
    todayWakeups.length +
    todayAttendances.length +
    pendingSupplies.length;

  const items: string[] = [
    `• กิจวัตรวันนี้ (${ROUTINE_MODE_LABELS[dataset.routineConfig.activeMode]}): กดแล้ว ${todayRoutines.length} ครั้ง${
      lateToday.length > 0 ? ` (สาย ${lateToday.length} ครั้ง)` : ' (ตรงเวลาทั้งหมด)'
    }`,
    `• เช็กอินตื่นเช้าวันนี้: ${todayWakeups.length} คน`,
    `• พนักงานเข้า-ออกงานวันนี้: ${todayAttendances.length} รายการ${
      todayLeaves.length > 0
        ? ` · ลาวันนี้ ${todayLeaves.map((l) => cleanName(l.nickname)).join(', ')}`
        : ' · ไม่มีคนลาวันนี้'
    }`,
    `• รายการเบิกซื้อของค้างพิจารณา: ${pendingSupplies.length} รายการ`,
    `• อัปเดตสุขภาพเดือน ${formatDisplayMonth(monthKey)}: ${monthHealthCount}/${BUILT_IN_KIDS.length} คน`,
    `• รถรับส่ง: พี่กุ๊ก (${translateDriverStatus(dataset.driverStatus.kookStatus)}) · พี่กิ๊ก (${translateDriverStatus(dataset.driverStatus.kikStatus)})`,
  ];

  return {
    matched: true,
    categoryLabel: 'สรุปยอดวันนี้',
    headline: `วันนี้ (${formatDisplayDate(todayKey)}) มีความเคลื่อนไหวรวม ${totalActions} รายการ`,
    subline: `โหมดปัจจุบัน: ${ROUTINE_MODE_LABELS[dataset.routineConfig.activeMode]}`,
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
      // Partial completion -> highlight exact missing kids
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

  // Morning wake-up missing today (if today is Sunday or already has wake-up logs)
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

  // Monthly health missing
  const healthDonePins = new Set(
    dataset.healths.filter((h) => h.monthKey === monthKey).map((h) => h.userId)
  );
  const missingHealth = BUILT_IN_KIDS.filter((k) => !healthDonePins.has(k.pin));
  if (missingHealth.length > 0) {
    routineMissingLines.push(
      `• 🩺 สุขภาพเดือน ${formatDisplayMonth(monthKey)} (ยังไม่ส่ง ${missingHealth.length}/${BUILT_IN_KIDS.length} คน): ${missingHealth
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
      text: `• [${formatDateTimeShort(ms)}] กิจวัตร "${r.buttonTitle}" — ${cleanName(r.nickname)}${
        r.isLate ? ` (${r.penaltyLabel})` : ' (ตรงเวลา)'
      }`,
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
    const ms = getRecordDateMs(a.createdAt);
    events.push({
      ms,
      text: `• [${formatDateTimeShort(ms)}] ${translateAttendanceAction(a.actionType)} — ${cleanName(a.nickname)}`,
    });
  }
  for (const l of dataset.leaves.slice(0, 15)) {
    const ms = getRecordDateMs(l.createdAt);
    events.push({
      ms,
      text: `• [${formatDateTimeShort(ms)}] ${translateLeaveType(l.leaveType)} (${formatDisplayDate(l.leaveDate)}) — ${cleanName(l.nickname)} [${translateLeaveStatus(l.status)}]`,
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

  const weekly = buildWeeklySummaryItems(dataset.routineLogs, weekKey);
  const totalFines = weekly.reduce((acc, w) => acc + w.totalFineBaht, 0);
  const totalFreeDeductions = weekly.reduce(
    (acc, w) => acc + w.freeDayDeductions,
    0
  );
  const totalKitchen = weekly.reduce((acc, w) => acc + w.kitchenCleanings, 0);

  const pendingSupplies = dataset.supplies.filter((s) => s.status === 'pending');
  const pendingLeaves = dataset.leaves.filter((l) => l.status === 'submitted');
  const healthDoneCount = new Set(
    dataset.healths.filter((h) => h.monthKey === monthKey).map((h) => h.userId)
  ).size;

  const kookOtMins = dataset.otLogs
    .filter((o) => o.staffKey === 'kook')
    .reduce((sum, o) => sum + (o.durationMinutes || 0), 0);
  const kikOtMins = dataset.otLogs
    .filter((o) => o.staffKey === 'kik')
    .reduce((sum, o) => sum + (o.durationMinutes || 0), 0);

  return {
    matched: true,
    categoryLabel: 'เช็กสถานะทั้งหมด',
    headline: `ภาพรวมระบบ BARNHEM (${ROUTINE_MODE_LABELS[dataset.routineConfig.activeMode]})`,
    subline: `รอบสัปดาห์เริ่ม ${formatDisplayDate(weekKey)} · อัปเดตเมื่อ ${formatTimeShort(dataset.loadedAtMs)} น.`,
    items: [
      `• พี่กุ๊ก (KOOK): ${translateDriverStatus(dataset.driverStatus.kookStatus)} (OT สะสม ${(kookOtMins / 60).toFixed(1)} ชม.)`,
      `• พี่กิ๊ก (KIK): ${translateDriverStatus(dataset.driverStatus.kikStatus)} (OT สะสม ${(kikOtMins / 60).toFixed(1)} ชม.)`,
      `• กิจวัตรสัปดาห์นี้: กดรวม ${dataset.routineLogs.filter((l) => l.weekCycleKey === weekKey).length} ครั้ง · ปรับรวม ${totalFines} บ. · หักฟรีเดย์ ${totalFreeDeductions} · ล้างครัว ${totalKitchen}`,
      `• เบิกซื้อของใช้: รอพิจารณา ${pendingSupplies.length} รายการ (ทั้งหมด ${dataset.supplies.length} รายการ)`,
      `• ใบลางานรออนุมัติ: ${pendingLeaves.length} รายการ`,
      `• สุขภาพเดือน ${formatDisplayMonth(monthKey)}: ส่งแล้ว ${healthDoneCount}/${BUILT_IN_KIDS.length} คน`,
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

  const items: string[] = [];

  if (person.role === 'kid') {
    const todayRoutines = dataset.routineLogs.filter(
      (l) => l.userId === person.pin && l.dateKey === todayKey
    );
    const weekSummary = buildWeeklySummaryItems(dataset.routineLogs, weekKey).find(
      (w) => w.userId === person.pin
    );
    const todayWake = dataset.wakeups.find(
      (w) =>
        w.userId === person.pin &&
        (w.checkedInDate === todayKey || getRecordDateKey(w.createdAt) === todayKey)
    );
    const latestHealth = dataset.healths.find((h) => h.userId === person.pin);
    const personSupplies = dataset.supplies.filter((s) => s.userId === person.pin);

    // Check remaining routines today for this kid in active mode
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

    items.push(
      `• กิจวัตรวันนี้: กดแล้ว ${todayRoutines.length} รายการ${
        todayRoutines.length > 0
          ? ` (${todayRoutines.map((r) => r.buttonTitle).join(', ')})`
          : ''
      }`
    );
    if (pendingTodayButtons.length > 0) {
      items.push(
        `• กิจวัตรวันนี้ที่ยังไม่กด (${pendingTodayButtons.length}): ${pendingTodayButtons
          .map((b) => `${b.title} (${b.ruleStart}-${b.ruleEnd})`)
          .join(', ')}`
      );
    } else {
      items.push('• กิจวัตรในรอบวันนี้: กดครบตามรายการแล้ว');
    }

    if (weekSummary) {
      items.push(
        `• สถิติสัปดาห์นี้: กด ${weekSummary.totalCheckins} ครั้ง (ตรงเวลา ${weekSummary.onTimeCount}, สาย ${weekSummary.lateCount}${
          weekSummary.totalFineBaht > 0 ? `, ปรับ ${weekSummary.totalFineBaht} บ.` : ''
        })`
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
  const staffAttendToday = dataset.attendances.filter(
    (a) => a.userId === person.pin && getRecordDateKey(a.createdAt) === todayKey
  );
  const latestAttend = dataset.attendances.find((a) => a.userId === person.pin);
  const staffLeaves = dataset.leaves.filter(
    (l) =>
      l.userId === person.pin ||
      (person.staffKey && l.staffKey === person.staffKey)
  );
  const onLeaveToday = staffLeaves.some((l) => {
    if (l.status === 'rejected') return false;
    const dates =
      l.selectedDates && l.selectedDates.length > 0
        ? l.selectedDates
        : [l.leaveDate];
    return dates.includes(todayKey);
  });

  if (person.staffKey === 'kook' || person.staffKey === 'kik') {
    const isKook = person.staffKey === 'kook';
    const dStatus = isKook
      ? dataset.driverStatus.kookStatus
      : dataset.driverStatus.kikStatus;
    const dNote = isKook
      ? dataset.driverStatus.kookNote
      : dataset.driverStatus.kikNote;
    const otMins = dataset.otLogs
      .filter((o) => o.staffKey === person.staffKey)
      .reduce((acc, o) => acc + (o.durationMinutes || 0), 0);
    items.push(
      `• สถานะคนขับรถตอนนี้: ${translateDriverStatus(dStatus)}${dNote ? ` — "${dNote}"` : ''}`
    );
    items.push(`• เวลาสะสมขับรถ OT: ${(otMins / 60).toFixed(1)} ชม. (${otMins} นาที)`);
  }

  items.push(
    staffAttendToday.length > 0
      ? `• เข้า-ออกงานวันนี้ (${staffAttendToday.length} ครั้ง): ${staffAttendToday
          .map(
            (a) =>
              `${translateAttendanceAction(a.actionType)} ${formatTimeShort(getRecordDateMs(a.createdAt))} น.`
          )
          .join(', ')}`
      : latestAttend
      ? `• เข้า-ออกงานวันนี้: ยังไม่พบรายการวันนี้ (ล่าสุด ${translateAttendanceAction(latestAttend.actionType)} เมื่อ ${formatDateTimeShort(getRecordDateMs(latestAttend.createdAt))})`
      : '• เข้า-ออกงาน: ยังไม่พบรายการในระบบ'
  );

  items.push(
    onLeaveToday
      ? '• สถานะวันลาวันนี้: อยู่ในวันลาวันนี้'
      : `• ประวัติการลา: ทั้งหมด ${staffLeaves.length} รายการ${
          staffLeaves[0]
            ? ` (ล่าสุด ${translateLeaveType(staffLeaves[0].leaveType)} ${formatDisplayDate(staffLeaves[0].leaveDate)} [${translateLeaveStatus(staffLeaves[0].status)}])`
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

  const items: string[] = [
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
    items,
  };
}

function buildLeaveAnswer(dataset: QuickQaDataset, now: Date): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const activeToday = dataset.leaves.filter((l) => {
    if (l.status === 'rejected') return false;
    const dates =
      l.selectedDates && l.selectedDates.length > 0
        ? l.selectedDates
        : [l.leaveDate];
    return dates.includes(todayKey);
  });
  const pending = dataset.leaves.filter((l) => l.status === 'submitted');
  const upcoming = dataset.leaves
    .filter((l) => l.status !== 'rejected' && (l.endDate || l.leaveDate) >= todayKey)
    .slice(0, 6);

  const items: string[] = [];
  if (activeToday.length > 0) {
    items.push(
      `• ลาวันนี้ (${formatDisplayDate(todayKey)}): ${activeToday
        .map((l) => `${cleanName(l.nickname)} (${translateLeaveType(l.leaveType)})`)
        .join(', ')}`
    );
  } else {
    items.push(`• ลาวันนี้ (${formatDisplayDate(todayKey)}): ไม่มีทีมงานลางาน`);
  }

  for (const l of upcoming) {
    items.push(
      `• ${cleanName(l.nickname)}: ${translateLeaveType(l.leaveType)} วันที่ ${formatDisplayDate(l.leaveDate)}${
        l.endDate && l.endDate !== l.leaveDate ? ` ถึง ${formatDisplayDate(l.endDate)}` : ''
      } [${translateLeaveStatus(l.status)}]`
    );
  }

  return {
    matched: true,
    categoryLabel: 'วันลา & สลับกะทีมงาน',
    headline: `วันนี้ลา ${activeToday.length} คน · รออนุมัติ ${pending.length} รายการ`,
    items,
  };
}

function buildAttendanceAnswer(dataset: QuickQaDataset, now: Date): QuickQaAnswer {
  const todayKey = formatDateKeyLocal(now);
  const todayLogs = dataset.attendances.filter(
    (a) => getRecordDateKey(a.createdAt) === todayKey
  );
  const list = (todayLogs.length > 0 ? todayLogs : dataset.attendances)
    .slice(0, 8)
    .map((a) => {
      const ms = getRecordDateMs(a.createdAt);
      return `• [${formatDateTimeShort(ms)}] ${cleanName(a.nickname)} — ${translateAttendanceAction(a.actionType)}${
        a.shiftLabel ? ` (${a.shiftLabel})` : ''
      }`;
    });

  return {
    matched: true,
    categoryLabel: 'เข้า-ออกงานทีมงาน',
    headline: `บันทึกเข้า-ออกงานวันนี้ ${todayLogs.length} รายการ`,
    subline: todayLogs.length === 0 ? 'แสดงรายการล่าสุดที่มีในระบบแทน' : undefined,
    items: list.length > 0 ? list : ['• ยังไม่พบประวัติการเข้า-ออกงาน'],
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

  return {
    matched: true,
    categoryLabel: 'กิจวัตร & บทลงโทษสัปดาห์นี้',
    headline: `สัปดาห์นี้ (เริ่ม ${formatDisplayDate(weekKey)}) สายรวม ${withPenalties.reduce((a, b) => a + b.lateCount, 0)} ครั้ง · ค่าปรับรวม ${totalFine} บ.`,
    subline:
      totalFree > 0 || totalKitchen > 0
        ? `หักฟรีเดย์รวม ${totalFree} วัน · ทำความสะอาดครัว ${totalKitchen} ครั้ง`
        : undefined,
    items,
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
  const rLogs = dataset.routineLogs.filter((l) => l.dateKey === dateKey);
  const wLogs = dataset.wakeups.filter(
    (w) =>
      w.checkedInDate === dateKey || getRecordDateKey(w.createdAt) === dateKey
  );
  const aLogs = dataset.attendances.filter(
    (a) => getRecordDateKey(a.createdAt) === dateKey
  );
  const lLogs = dataset.leaves.filter((l) => {
    const dates =
      l.selectedDates && l.selectedDates.length > 0
        ? l.selectedDates
        : [l.leaveDate];
    return dates.includes(dateKey);
  });

  const items: string[] = [
    `• กิจวัตร: ${rLogs.length} รายการ${
      rLogs.filter((r) => r.isLate).length > 0
        ? ` (สาย ${rLogs.filter((r) => r.isLate).length} ครั้ง)`
        : ''
    }`,
    `• เช็กอินตื่นเช้า: ${wLogs.length} คน${
      wLogs.length > 0 ? ` (${wLogs.map((w) => cleanName(w.nickname)).join(', ')})` : ''
    }`,
    `• พนักงานเข้า-ออกงาน: ${aLogs.length} รายการ`,
    `• วันลา: ${lLogs.length > 0 ? lLogs.map((l) => `${cleanName(l.nickname)} (${translateLeaveType(l.leaveType)})`).join(', ') : 'ไม่มี'}`,
  ];

  const displayDate = formatDisplayDate(dateKey);
  return {
    matched: true,
    categoryLabel: `ข้อมูลวันที่ ${displayDate}`,
    headline: `วันที่ ${displayDate}: รวมพบ ${rLogs.length + wLogs.length + aLogs.length + lLogs.length} รายการ`,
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

  // 1. Exact Quick Chip / High-Level Summary Intents
  if (
    qLower.includes('สรุปยอดวันนี้') ||
    qLower === 'สรุปวันนี้' ||
    qLower === 'ยอดวันนี้' ||
    qLower === 'วันนี้'
  ) {
    return buildTodaySummaryAnswer(dataset, now);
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
    qLower.includes('อัปเดตล่าสุด')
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
    qLower.includes('เข้า-ออก')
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
    qLower.includes('กิจวัตร')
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
        `• [กิจวัตร ${formatDisplayDate(r.dateKey)}] ${r.buttonTitle} — ${cleanName(r.nickname)} (${r.penaltyLabel})`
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
      'ใครยังไม่ส่ง/ยังไม่มา',
      'สถานะคนขับรถ',
      'รายการเบิกของ',
      'สรุปค่าปรับสัปดาห์นี้',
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
