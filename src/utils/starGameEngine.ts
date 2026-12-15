import {
  BUILT_IN_KIDS,
  BarnhemDirectoryUser,
  RoutineLogRecord,
  RoutineWeeklySummaryRecord,
  StarGameBankRecord,
  StarGameConfig,
  StarGamePrize,
  StarGameRoundRecord,
  StarGameRoundStar,
} from '../types';
import { formatDateKeyLocal, getWeekCycleKey } from './routineEngine';

export const STAR_GAME_DEEP_LINK_URL =
  'https://barnhembare-line.vercel.app/?game=star';

export const DEFAULT_STAR_GAME_PRIZES: StarGamePrize[] = [
  {
    id: 'prize_snack',
    title: 'คูปองขนมพิเศษจากพี่หมี',
    emoji: '🍪',
    weight: 26,
    enabled: true,
  },
  {
    id: 'prize_drink',
    title: 'คูปองชานม / ไอศกรีม 1 แก้ว',
    emoji: '🧋',
    weight: 22,
    enabled: true,
  },
  {
    id: 'prize_playtime',
    title: 'เพิ่มเวลาเล่นเกม / ดูการ์ตูน +30 นาที',
    emoji: '🎮',
    weight: 18,
    enabled: true,
  },
  {
    id: 'prize_dinner',
    title: 'สิทธิ์เลือกเมนูอาหารเย็น 1 มื้อ',
    emoji: '🍲',
    weight: 14,
    enabled: true,
  },
  {
    id: 'prize_duty_pass',
    title: 'บัตรพักเวรบ้าน 1 วัน',
    emoji: '🧹',
    weight: 12,
    enabled: true,
  },
  {
    id: 'prize_teddy',
    title: 'รางวัลใหญ่ ตุ๊กตาพี่หมีคริสต์มาส',
    emoji: '🧸',
    weight: 8,
    enabled: true,
  },
];

export function shiftDateDays(base: Date, days: number): Date {
  return new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate() + days,
    base.getHours(),
    base.getMinutes(),
    base.getSeconds()
  );
}

function getLastSundayOfMonth(year: number, monthZeroIdx: number): Date {
  const lastDay = new Date(year, monthZeroIdx + 1, 0);
  const diff = lastDay.getDay(); // 0 = Sun
  return new Date(year, monthZeroIdx, lastDay.getDate() - diff);
}

/**
 * Default monthly open date: the last Sunday of the current month
 * (or next month if that Sunday has already passed).
 */
export function getDefaultMonthlyOpenDate(now = new Date()): string {
  const todayKey = formatDateKeyLocal(now);
  const thisMonthSun = getLastSundayOfMonth(now.getFullYear(), now.getMonth());
  const thisKey = formatDateKeyLocal(thisMonthSun);
  if (thisKey >= todayKey) {
    return thisKey;
  }
  const nextMonthSun = getLastSundayOfMonth(
    now.getFullYear(),
    now.getMonth() + 1
  );
  return formatDateKeyLocal(nextMonthSun);
}

export const DEFAULT_STAR_GAME_CONFIG: StarGameConfig = {
  creatorPin: '1942',
  creatorName: 'ผู้สร้าง (Creator)',
  monthlyOpenDate: getDefaultMonthlyOpenDate(),
  sundayStart: '09:00',
  sundayEnd: '20:30',
  forceOpenForTest: false,
  prizes: DEFAULT_STAR_GAME_PRIZES,
  updatedByPin: '1942',
};

function parseHHMM(hhmm: string, fallbackMin: number): number {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return fallbackMin;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return fallbackMin;
  return Math.max(0, Math.min(23 * 60 + 59, hh * 60 + mm));
}

export function resolveEffectiveMonthlyOpenDate(
  now: Date,
  config: StarGameConfig
): string {
  if (
    config.monthlyOpenDate &&
    /^\d{4}-\d{2}-\d{2}$/.test(config.monthlyOpenDate)
  ) {
    return config.monthlyOpenDate;
  }
  return getDefaultMonthlyOpenDate(now);
}

export function formatThaiRoundDate(roundKey: string): string {
  const [y, m, d] = roundKey.split('-').map(Number);
  if (!y || !m || !d) return roundKey;
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function formatThaiShortDate(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  if (!y || !m || !d) return dateKey;
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat('th-TH', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export interface StarGameWindowStatus {
  monthlyOpenDate: string;
  monthlyOpenDateThai: string;
  isMonthlyOpenDay: boolean;
  isWithinOpenHours: boolean;
  isPlayable: boolean;
  isForcedOpen: boolean;
  isEventFinished: boolean;
  sundayStart: string;
  sundayEnd: string;
  countdownMode: 'until_open' | 'until_close' | 'finished';
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
}

export function getStarGameMonthlyWindowStatus(
  now: Date,
  config: StarGameConfig
): StarGameWindowStatus {
  const startStr = config.sundayStart || '09:00';
  const endStr = config.sundayEnd || '20:30';
  const startMin = parseHHMM(startStr, 9 * 60);
  const endMin = parseHHMM(endStr, 20 * 60 + 30);
  const startH = Math.floor(startMin / 60);
  const startM = startMin % 60;
  const endH = Math.floor(endMin / 60);
  const endM = endMin % 60;

  const monthlyOpenDate = resolveEffectiveMonthlyOpenDate(now, config);
  const todayKey = formatDateKeyLocal(now);
  const currentMin = now.getHours() * 60 + now.getMinutes();

  const isMonthlyOpenDay = todayKey === monthlyOpenDate;
  const isWithinOpenHours =
    isMonthlyOpenDay && currentMin >= startMin && currentMin <= endMin;
  const isForcedOpen = !isWithinOpenHours && Boolean(config.forceOpenForTest);
  const isPlayable = isWithinOpenHours || isForcedOpen;

  const isEventFinished =
    todayKey > monthlyOpenDate ||
    (isMonthlyOpenDay && currentMin > endMin);

  const [oy, om, od] = monthlyOpenDate.split('-').map(Number);
  const openStartDt = new Date(
    oy || now.getFullYear(),
    (om || 1) - 1,
    od || 1,
    startH,
    startM,
    0,
    0
  );
  const openEndDt = new Date(
    oy || now.getFullYear(),
    (om || 1) - 1,
    od || 1,
    endH,
    endM,
    59,
    999
  );

  let countdownMode: 'until_open' | 'until_close' | 'finished' = 'until_open';
  let diffSec = 0;

  if (isWithinOpenHours) {
    countdownMode = 'until_close';
    diffSec = Math.max(
      0,
      Math.floor((openEndDt.getTime() - now.getTime()) / 1000)
    );
  } else if (isEventFinished) {
    countdownMode = 'finished';
    diffSec = 0;
  } else {
    countdownMode = 'until_open';
    diffSec = Math.max(
      0,
      Math.floor((openStartDt.getTime() - now.getTime()) / 1000)
    );
  }

  return {
    monthlyOpenDate,
    monthlyOpenDateThai: formatThaiShortDate(monthlyOpenDate),
    isMonthlyOpenDay,
    isWithinOpenHours,
    isPlayable,
    isForcedOpen,
    isEventFinished,
    sundayStart: startStr,
    sundayEnd: endStr,
    countdownMode,
    days: Math.floor(diffSec / 86400),
    hours: Math.floor((diffSec % 86400) / 3600),
    minutes: Math.floor((diffSec % 3600) / 60),
    seconds: diffSec % 60,
  };
}

/**
 * Returns the Sunday YYYY-MM-DD key for the Mon–Sun week containing `date`.
 */
export function getMonSunWeekSundayKey(date = new Date()): string {
  const copy = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = copy.getDay(); // 0 = Sun, 1 = Mon ... 6 = Sat
  const diffToSunday = day === 0 ? 0 : 7 - day;
  copy.setDate(copy.getDate() + diffToSunday);
  return formatDateKeyLocal(copy);
}

/**
 * Returns all 7 YYYY-MM-DD dateKeys (Mon..Sun) for the week ending on `weekSundayKey`.
 */
export function getDatesInMonSunWeek(weekSundayKey: string): string[] {
  const [y, m, d] = weekSundayKey.split('-').map(Number);
  const sun = new Date(y, (m || 1) - 1, d || 1);
  const dates: string[] = [];
  for (let offset = -6; offset <= 0; offset++) {
    dates.push(formatDateKeyLocal(shiftDateDays(sun, offset)));
  }
  return dates;
}

/**
 * Lists completed Mon–Sun weeks (keyed by their Sunday YYYY-MM-DD) within the
 * active monthly cycle `[cycleStartDate .. activeEventDate]`.
 * A week is eligible for end-of-week evaluation on Sunday (`weekSundayKey <= todayKey`).
 */
export function getCompletedMonSunWeeksInCycle(params: {
  cycleStartDate: string;
  activeEventDate: string;
  now: Date;
}): string[] {
  const todayKey = formatDateKeyLocal(params.now);
  const cutoffKey =
    todayKey <= params.activeEventDate ? todayKey : params.activeEventDate;

  const [sy, sm, sd] = params.cycleStartDate.split('-').map(Number);
  const startDt = new Date(sy, (sm || 1) - 1, sd || 1);
  let cursorSunKey = getMonSunWeekSundayKey(startDt);

  const result: string[] = [];
  let guard = 0;
  while (cursorSunKey <= cutoffKey && guard < 12) {
    result.push(cursorSunKey);
    const [cy, cm, cd] = cursorSunKey.split('-').map(Number);
    cursorSunKey = formatDateKeyLocal(
      shiftDateDays(new Date(cy, (cm || 1) - 1, cd || 1), 7)
    );
    guard++;
  }
  return result;
}

/**
 * Checks whether a child has ANY penalty record across a Mon–Sun week
 * (inspects live `routine_logs` for Mon–Sun AND archived `routine_weekly_summaries`).
 */
export function evaluateMonSunWeekPenaltyStatus(params: {
  weekSundayKey: string;
  userId: string;
  routineLogs: RoutineLogRecord[];
  routineSummaries: RoutineWeeklySummaryRecord[];
}): {
  hasPenalty: boolean;
  penaltyDetails: string[];
} {
  const { weekSundayKey, userId, routineLogs, routineSummaries } = params;
  const weekDates = getDatesInMonSunWeek(weekSundayKey);
  const weekDateSet = new Set(weekDates);
  const mmddPrefixes = weekDates.map((dk) => dk.slice(5)); // MM-DD

  const details: string[] = [];

  // 1. Check live routine_logs inside Mon..Sun
  for (const log of routineLogs) {
    if (
      log.userId === userId &&
      weekDateSet.has(log.dateKey) &&
      log.isLate
    ) {
      details.push(`${log.dateKey.slice(5)} ${log.buttonTitle} (${log.penaltyLabel})`);
    }
  }

  // 2. Check archived routine_weekly_summaries (covers Mon–Fri after Saturday noon auto-clear)
  const [y, m, d] = weekSundayKey.split('-').map(Number);
  const monDate = shiftDateDays(new Date(y, (m || 1) - 1, d || 1), -6);
  const overlappingBarhemWeekKey = getWeekCycleKey(monDate);
  const summary = routineSummaries.find(
    (s) => s.weekKey === overlappingBarhemWeekKey
  );
  if (summary) {
    const item = summary.items.find((it) => it.userId === userId);
    if (item && (item.lateCount > 0 || item.totalFineBaht > 0 || item.freeDayDeductions > 0 || item.kitchenCleanings > 0)) {
      const notes = (item.details || '').split(' · ').filter(Boolean);
      const matchedMonFri = notes.filter((note) =>
        mmddPrefixes.some((pref) => note.startsWith(pref))
      );
      if (matchedMonFri.length > 0) {
        for (const n of matchedMonFri) {
          if (!details.includes(n)) details.push(n);
        }
      } else if (notes.length === 0 || !/^\d{2}-\d{2}/.test(notes[0])) {
        details.push(item.details || 'มีบันทึกบทลงโทษในสรุปรายสัปดาห์');
      }
    }
  }

  return {
    hasPenalty: details.length > 0,
    penaltyDetails: details,
  };
}

export function getCycleStartDateForEvent(
  activeEventDate: string,
  now = new Date()
): string {
  const monthStart = `${activeEventDate.slice(0, 7)}-01`;
  const todayMonthStart = `${formatDateKeyLocal(now).slice(0, 7)}-01`;
  return monthStart <= todayMonthStart ? monthStart : todayMonthStart;
}

export interface KidMonthlyBankSummary {
  userId: string;
  nickname: string;
  position: string;
  earnedWeeklyDraws: number;
  manualBonusDraws: number;
  usedDraws: number;
  bankedAvailableDraws: number;
  creditedWeekKeys: string[];
  evaluatedPenaltyWeekKeys: string[];
  currentWeekSundayKey: string;
  currentWeekHasPenalty: boolean;
  currentWeekPenaltyDetails: string[];
  currentWeekStatusText: string;
}

export function computeKidsMonthlyBankSummary(params: {
  kids?: BarnhemDirectoryUser[];
  banks: StarGameBankRecord[];
  routineLogs: RoutineLogRecord[];
  routineSummaries: RoutineWeeklySummaryRecord[];
  roundRecord: StarGameRoundRecord | null;
  now?: Date;
  config: StarGameConfig;
}): {
  roundKey: string;
  monthlyOpenDate: string;
  totalBankedAvailableDraws: number;
  claimedInRoundCount: number;
  totalEventQuotaStars: number;
  items: KidMonthlyBankSummary[];
} {
  const now = params.now || new Date();
  const kids = params.kids || BUILT_IN_KIDS;
  const monthlyOpenDate = resolveEffectiveMonthlyOpenDate(now, params.config);
  const roundKey = monthlyOpenDate;
  const currentWeekSundayKey = getMonSunWeekSundayKey(now);

  const bankByPin = new Map(params.banks.map((b) => [b.userId, b]));

  const items: KidMonthlyBankSummary[] = kids.map((kid) => {
    const bank = bankByPin.get(kid.pin);
    const earnedWeeklyDraws = Number(bank?.earnedWeeklyDraws || 0);
    const manualBonusDraws = Number(bank?.manualBonusDraws || 0);
    const usedDraws = Number(bank?.usedDraws || 0);
    const bankedAvailableDraws = Math.max(
      0,
      earnedWeeklyDraws + manualBonusDraws - usedDraws
    );

    const curWeekEval = evaluateMonSunWeekPenaltyStatus({
      weekSundayKey: currentWeekSundayKey,
      userId: kid.pin,
      routineLogs: params.routineLogs,
      routineSummaries: params.routineSummaries,
    });

    const alreadyCreditedThisWeek = Boolean(
      bank?.creditedWeekKeys?.includes(currentWeekSundayKey)
    );

    let currentWeekStatusText =
      'สัปดาห์นี้ (จ.–อา.) ยังไม่มีบันทึกถูกลงโทษ · จบวันอาทิตย์รับเพิ่ม +1 สิทธิ์';
    if (curWeekEval.hasPenalty) {
      currentWeekStatusText =
        'สัปดาห์นี้มีบันทึกถูกลงโทษ (งดรับสิทธิ์สัปดาห์นี้ · สิทธิ์เดิมในคลังยังอยู่ครบ)';
    } else if (alreadyCreditedThisWeek) {
      currentWeekStatusText =
        'สัปดาห์นี้ไม่ถูกลงโทษ · บวก +1 สิทธิ์เข้าคลังสะสมเรียบร้อยแล้ว';
    }

    return {
      userId: kid.pin,
      nickname: kid.nickname,
      position: kid.position,
      earnedWeeklyDraws,
      manualBonusDraws,
      usedDraws,
      bankedAvailableDraws,
      creditedWeekKeys: bank?.creditedWeekKeys || [],
      evaluatedPenaltyWeekKeys: bank?.evaluatedPenaltyWeekKeys || [],
      currentWeekSundayKey,
      currentWeekHasPenalty: curWeekEval.hasPenalty,
      currentWeekPenaltyDetails: curWeekEval.penaltyDetails,
      currentWeekStatusText,
    };
  });

  const totalBankedAvailableDraws = items.reduce(
    (sum, it) => sum + it.bankedAvailableDraws,
    0
  );

  const claimedInRoundCount =
    params.roundRecord && params.roundRecord.roundKey === roundKey
      ? params.roundRecord.stars.filter((s) => Boolean(s.claimedByPin)).length
      : 0;

  const totalEventQuotaStars = totalBankedAvailableDraws + claimedInRoundCount;

  return {
    roundKey,
    monthlyOpenDate,
    totalBankedAvailableDraws,
    claimedInRoundCount,
    totalEventQuotaStars,
    items,
  };
}

export function pickWeightedRandomPrize(
  prizes: StarGamePrize[]
): StarGamePrize {
  const pool = prizes.filter((p) => p.enabled && p.title.trim().length > 0);
  const safePool = pool.length > 0 ? pool : DEFAULT_STAR_GAME_PRIZES;
  const totalWeight = safePool.reduce(
    (sum, p) => sum + Math.max(1, Number(p.weight) || 1),
    0
  );
  let r = Math.random() * totalWeight;
  for (const prize of safePool) {
    r -= Math.max(1, Number(prize.weight) || 1);
    if (r <= 0) return prize;
  }
  return safePool[0];
}

export function buildOrExpandRoundStars(params: {
  totalNeededDraws: number;
  existingStars: StarGameRoundStar[];
  prizes: StarGamePrize[];
}): StarGameRoundStar[] {
  const target = Math.max(0, Math.min(100, Math.floor(params.totalNeededDraws)));
  const current = [...params.existingStars].sort(
    (a, b) => a.starNumber - b.starNumber
  );

  if (current.length < target) {
    const usedNums = new Set(current.map((s) => s.starNumber));
    let nextNum = 1;
    while (current.length < target) {
      while (usedNums.has(nextNum)) nextNum++;
      const prize = pickWeightedRandomPrize(params.prizes);
      current.push({
        starNumber: nextNum,
        prizeId: prize.id,
        prizeTitle: prize.title,
        prizeEmoji: prize.emoji || '🎁',
        claimedByPin: '',
        claimedByName: '',
        claimedAtMs: 0,
        couponId: '',
      });
      usedNums.add(nextNum);
      nextNum++;
    }
    return current.sort((a, b) => a.starNumber - b.starNumber);
  }

  if (current.length > target) {
    const kept = [...current];
    for (let i = kept.length - 1; i >= 0 && kept.length > target; i--) {
      if (!kept[i].claimedByPin) {
        kept.splice(i, 1);
      }
    }
    return kept;
  }

  return current;
}

export interface StarNodePosition {
  xPct: number;
  yPct: number;
}

export function getStarTreePositions(count: number): StarNodePosition[] {
  const preset: StarNodePosition[] = [
    { xPct: 11, yPct: 33 },
    { xPct: 23, yPct: 34 },
    { xPct: 35, yPct: 31 },
    { xPct: 46, yPct: 35 },
    { xPct: 17, yPct: 41 },
    { xPct: 65, yPct: 31 },
    { xPct: 76, yPct: 33 },
    { xPct: 89, yPct: 33 },
    { xPct: 29, yPct: 44 },
    { xPct: 43, yPct: 50 },
    { xPct: 57, yPct: 52 },
    { xPct: 71, yPct: 44 },
    { xPct: 82, yPct: 41 },
    { xPct: 37, yPct: 58 },
    { xPct: 50, yPct: 59 },
    { xPct: 62, yPct: 58 },
    { xPct: 37, yPct: 69 },
    { xPct: 45, yPct: 72 },
    { xPct: 55, yPct: 73 },
    { xPct: 63, yPct: 70 },
  ];

  if (count <= preset.length) {
    return preset.slice(0, count);
  }

  const extra: StarNodePosition[] = [...preset];
  const remaining = count - preset.length;
  for (let i = 0; i < remaining; i++) {
    const row = Math.floor(i / 5);
    const col = i % 5;
    const xPct = 33 + col * 8.5 + (row % 2 === 1 ? 3 : 0);
    const yPct = 42 + (row % 4) * 8;
    extra.push({
      xPct: Math.min(88, Math.max(12, xPct)),
      yPct: Math.min(76, Math.max(29, yPct)),
    });
  }
  return extra;
}
