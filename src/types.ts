export type AppPage =
  | 'home'
  | 'register'
  | 'wakeup'
  | 'shopping'
  | 'health'
  | 'attendance'
  | 'leave'
  | 'driver'
  | 'gallery'
  | 'star-game'
  | 'settings';

export type UserRole = 'kid' | 'staff';

export type DeviceMode = 'iphone' | 'android';

export type CoreStaffKey = 'kook' | 'kik' | 'ked' | 'ake';

export type UserPosition =
  | 'ผู้จัดการ'
  | 'พี่เลี้ยง'
  | 'พี่ใหญ่'
  | 'พี่โต'
  | 'น้องเล็ก';

export interface BarnhemUser {
  userId: string;
  nickname: string;
  role: UserRole;
  pin: string;
  position?: UserPosition;
  hasMobile?: boolean;
  staffKey?: CoreStaffKey | '';
  isMasterAdmin?: boolean;
  createdAt?: unknown;
}

export interface BarnhemDirectoryUser {
  pin: string;
  nickname: string;
  role: UserRole;
  position: UserPosition;
  hasMobile: boolean;
  staffKey?: CoreStaffKey | '';
}

export const CORE_STAFF_MEMBERS: {
  staffKey: CoreStaffKey;
  nickname: string;
  defaultPin: string;
}[] = [
  { staffKey: 'kook', nickname: 'พี่กุ๊ก', defaultPin: '3693' },
  { staffKey: 'kik', nickname: 'พี่กิ๊ก', defaultPin: '1629' },
  { staffKey: 'ked', nickname: 'พี่เกด', defaultPin: '2525' },
  { staffKey: 'ake', nickname: 'พี่เอก', defaultPin: '9794' },
];

export const BUILT_IN_USERS: BarnhemDirectoryUser[] = [
  // กลุ่มผู้จัดการ / หัวหน้างาน
  {
    pin: '9015',
    nickname: 'SuSan',
    role: 'staff',
    position: 'ผู้จัดการ',
    hasMobile: true,
    staffKey: '',
  },
  {
    pin: '4382',
    nickname: 'พี่เหว่า',
    role: 'staff',
    position: 'ผู้จัดการ',
    hasMobile: true,
    staffKey: '',
  },

  // กลุ่มพี่เลี้ยง (Staff/Nanny)
  {
    pin: '9794',
    nickname: 'พี่เอก',
    role: 'staff',
    position: 'พี่เลี้ยง',
    hasMobile: true,
    staffKey: 'ake',
  },
  {
    pin: '2525',
    nickname: 'พี่เกด',
    role: 'staff',
    position: 'พี่เลี้ยง',
    hasMobile: true,
    staffKey: 'ked',
  },
  {
    pin: '3693',
    nickname: 'พี่กุ๊ก',
    role: 'staff',
    position: 'พี่เลี้ยง',
    hasMobile: true,
    staffKey: 'kook',
  },
  {
    pin: '1629',
    nickname: 'พี่กิ๊ก',
    role: 'staff',
    position: 'พี่เลี้ยง',
    hasMobile: true,
    staffKey: 'kik',
  },

  // กลุ่มพี่ใหญ่ — ทุกคนมีมือถือ (hasMobile: true)
  {
    pin: '1012',
    nickname: 'เสือ',
    role: 'kid',
    position: 'พี่ใหญ่',
    hasMobile: true,
  },
  {
    pin: '9090',
    nickname: 'โบว์',
    role: 'kid',
    position: 'พี่ใหญ่',
    hasMobile: true,
  },

  // กลุ่มพี่โต — 6 คนแรกมีมือถือ, แน็ก และ ฟา ('0311') ไม่มีมือถือ
  {
    pin: '3674',
    nickname: 'กวาง',
    role: 'kid',
    position: 'พี่โต',
    hasMobile: true,
  },
  {
    pin: '8042',
    nickname: 'แบงค์',
    role: 'kid',
    position: 'พี่โต',
    hasMobile: true,
  },
  {
    pin: '2111',
    nickname: 'ใบเตย',
    role: 'kid',
    position: 'พี่โต',
    hasMobile: true,
  },
  {
    pin: '2424',
    nickname: 'ยิ้ม',
    role: 'kid',
    position: 'พี่โต',
    hasMobile: true,
  },
  {
    pin: '2279',
    nickname: 'ฟ้า',
    role: 'kid',
    position: 'พี่โต',
    hasMobile: true,
  },
  {
    pin: '2703',
    nickname: 'แตงโม',
    role: 'kid',
    position: 'พี่โต',
    hasMobile: true,
  },
  {
    pin: '2855',
    nickname: 'แน็ก',
    role: 'kid',
    position: 'พี่โต',
    hasMobile: false,
  },
  {
    pin: '0311',
    nickname: 'ฟา',
    role: 'kid',
    position: 'พี่โต',
    hasMobile: false,
  },

  // กลุ่มน้องเล็ก — ไม่มีมือถือ
  {
    pin: '1000',
    nickname: 'เก้า',
    role: 'kid',
    position: 'น้องเล็ก',
    hasMobile: false,
  },
  {
    pin: '2000',
    nickname: 'บาส',
    role: 'kid',
    position: 'น้องเล็ก',
    hasMobile: false,
  },
  {
    pin: '3000',
    nickname: 'ลีโอ',
    role: 'kid',
    position: 'น้องเล็ก',
    hasMobile: false,
  },
  {
    pin: '4000',
    nickname: 'เพชร',
    role: 'kid',
    position: 'น้องเล็ก',
    hasMobile: false,
  },
  {
    pin: '5000',
    nickname: 'หยก',
    role: 'kid',
    position: 'น้องเล็ก',
    hasMobile: false,
  },
];

export const BUILT_IN_KIDS: BarnhemDirectoryUser[] = BUILT_IN_USERS.filter(
  (u) => u.role === 'kid'
);

export const MOBILE_KID_NAMES = new Set<string>(
  BUILT_IN_KIDS.filter((u) => u.hasMobile).map((u) => u.nickname)
);

export const MOBILE_KID_PINS = new Set<string>(
  BUILT_IN_KIDS.filter((u) => u.hasMobile).map((u) => u.pin)
);

export function hasMobilePhone(
  user?: {
    pin?: string;
    userId?: string;
    nickname?: string;
    hasMobile?: boolean;
    role?: UserRole;
  } | null
): boolean {
  if (!user) return false;
  if (user.role === 'staff') return Boolean(user.hasMobile);
  if (typeof user.hasMobile === 'boolean') return user.hasMobile;
  const cleanPin = String(user.pin || user.userId || '').trim();
  if (MOBILE_KID_PINS.has(cleanPin)) return true;
  const cleanName = (user.nickname || '').replace(/\s*📱/g, '').trim();
  return MOBILE_KID_NAMES.has(cleanName);
}

export function isManagerUser(
  user?: {
    pin?: string;
    userId?: string;
    nickname?: string;
    position?: UserPosition;
    isMasterAdmin?: boolean;
  } | null
): boolean {
  if (!user || user.isMasterAdmin || user.pin === '1942') return false;
  if (user.position === 'ผู้จัดการ') return true;
  const cleanPin = String(user.pin || user.userId || '').trim();
  if (cleanPin === '9015' || cleanPin === '4382') return true;
  const cleanName = (user.nickname || '').trim();
  return cleanName === 'SuSan' || cleanName === 'พี่เหว่า';
}

export function formatKidDisplayName(
  nickname: string,
  userOrPin?:
    | {
        pin?: string;
        userId?: string;
        nickname?: string;
        hasMobile?: boolean;
        role?: UserRole;
      }
    | string
    | null
): string {
  const cleanBase = (nickname || '').replace(/\s*📱/g, '').trim();
  if (!cleanBase) return '';
  let isMobileKid = false;
  if (typeof userOrPin === 'string') {
    isMobileKid =
      MOBILE_KID_PINS.has(userOrPin) || MOBILE_KID_NAMES.has(cleanBase);
  } else if (userOrPin) {
    isMobileKid =
      userOrPin.role === 'kid'
        ? hasMobilePhone({ ...userOrPin, nickname: cleanBase })
        : false;
  } else {
    isMobileKid = MOBILE_KID_NAMES.has(cleanBase);
  }
  return isMobileKid ? `${cleanBase} 📱` : cleanBase;
}

export type SchoolMode = 'normal' | 'school_holiday';

export type AttendanceVerificationMode = 'photo' | 'board_code';
export type AttendanceVerificationMethod = 'photo' | 'board_code' | 'forgot_tap';
export type AttendanceApprovalStatus = 'approved' | 'pending' | 'rejected';

export interface RosterModeConfig {
  schoolMode: SchoolMode;
  weekendSchool: boolean;
  clearedLateKeys?: string[];
  attendanceVerificationMode?: AttendanceVerificationMode;
  dailyBoardCode?: string;
  dailyBoardCodeDate?: string;
  dailyBoardCodeUpdatedAtMs?: number;
  updatedByPin?: string;
  updatedAt?: unknown;
}

export const PIN_VERIFIED_WAKEUP_TOKEN = 'PIN_VERIFIED_MORNING_CHECKIN';

export interface SystemConfig {
  allowWakeupDaily: boolean;
  wakeupAllowPhoto?: boolean;
  wakeupAllowPin?: boolean;
  enableShopping: boolean;
  enableHealth: boolean;
  updatedByPin?: string;
  updatedAt?: unknown;
}

export interface SystemThemeAssets {
  menuGridImage: string;
  registerBannerImage: string;
  themeLabel: string;
  updatedByPin?: string;
  updatedAt?: unknown;
}

export type WeatherMood = 'rain' | 'hot' | 'clear' | 'cold';

export interface WeatherPinConfig {
  weather: WeatherMood;
  tempC: number;
  source: 'auto' | 'manual';
  pinnedByName: string;
  updatedByPin?: string;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export type DriverWeatherSlotId =
  | 'kook_rain'
  | 'kook_hot'
  | 'kook_clear'
  | 'kook_cold'
  | 'kik_rain'
  | 'kik_hot'
  | 'kik_clear'
  | 'kik_cold';

export type DriverWeatherAssetsMap = Partial<Record<DriverWeatherSlotId, string>>;

export type DriverStatusValue =
  | 'at_foundation'
  | 'driving_kids'
  | 'driving_ot'
  | 'standby'
  | 'driving'
  | 'off_duty';

export interface DriverStatusConfig {
  kookStatus: DriverStatusValue;
  kookNote: string;
  kookStartedAt?: string;
  kookStartedAtMs?: number;
  kookDateKey?: string;
  kikStatus: DriverStatusValue;
  kikNote: string;
  kikStartedAt?: string;
  kikStartedAtMs?: number;
  kikDateKey?: string;
  updatedByPin?: string;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface DriverLogRecord {
  id: string;
  staffKey: 'kook' | 'kik';
  nickname: string;
  status: 'at_foundation' | 'driving_kids' | 'driving_ot';
  note: string;
  startedAt: string;
  updatedByPin?: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface DriverUnavailabilityRecord {
  id: string;
  staffKey: 'kook' | 'kik';
  nickname: string;
  date: string;
  createdByPin: string;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export type DriverRideRequestStatus = 'pending' | 'approved' | 'rejected';

export interface DriverRideRequestRecord {
  id: string;
  userId: string;
  nickname: string;
  requestDate: string;
  destination: string;
  departTime: string;
  returnTime: string;
  status: DriverRideRequestStatus;
  replyNote?: string;
  reviewedByPin?: string;
  reviewedByName?: string;
  reviewedAtMs?: number;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export interface OtLogRecord {
  id: string;
  staffKey: 'kook' | 'kik';
  nickname: string;
  dateKey: string;
  startedAtMs: number;
  endedAtMs: number;
  durationMinutes: number;
  status: 'active' | 'completed';
  note: string;
  createdByPin: string;
  updatedByPin?: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface OtRedemptionRecord {
  id: string;
  staffKey: 'kook' | 'kik';
  nickname: string;
  hoursDeducted: number;
  targetDate: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedByPin: string;
  reviewedByPin?: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface MorningCheckinRecord {
  id: string;
  userId: string;
  nickname: string;
  role: UserRole;
  photoDataUrl: string;
  deviceMode: DeviceMode;
  checkedInDate: string;
  note: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface SupplyRequestRecord {
  id: string;
  userId: string;
  nickname: string;
  role: UserRole;
  category?: string;
  itemName: string;
  quantity: number;
  unit: string;
  estimatedPrice: number;
  receiptImage: string;
  note: string;
  status: 'pending' | 'approved' | 'purchased';
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface HealthLogRecord {
  id: string;
  userId: string;
  nickname: string;
  role: UserRole;
  weightKg: number;
  heightCm: number;
  shirtSize?: string;
  shoeSize?: number;
  condition: string;
  conditions?: string[];
  photoDataUrl?: string;
  note: string;
  monthKey: string;
  checkupDate?: string; // YYYY-MM-DD
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface HealthMonthlySummaryItem {
  userId: string;
  nickname: string;
  submitted: boolean;
  checkupDate: string;
  checkupDateLabel: string;
  weightKg: number;
  heightCm: number;
  bmi: string;
  shirtSize: string;
  shoeSize: number;
  condition: string;
  note: string;
}

export interface HealthMonthlySummaryRecord {
  id: string;
  monthKey: string;
  monthLabel: string;
  summaryDateKey: string;
  generatedAtMs: number;
  generatedBy: string;
  totalKids: number;
  submittedCount: number;
  missingCount: number;
  items: HealthMonthlySummaryItem[];
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export interface StaffAttendanceRecord {
  id: string;
  userId: string;
  nickname: string;
  staffKey?: CoreStaffKey | '';
  actionType:
    | 'clock_in'
    | 'clock_out'
    | 'night_watch'
    | 'driving_ot'
    | 'emergency_leave';
  shiftLabel?: string;
  photoDataUrl: string;
  deviceMode: DeviceMode;
  note: string;
  verificationMethod?: AttendanceVerificationMethod;
  boardCodeUsed?: string;
  approvalStatus?: AttendanceApprovalStatus;
  adjustedTimeStr?: string;
  adjustedTimestampMs?: number;
  reviewedByPin?: string;
  reviewedAtMs?: number;
  linkedLeaveId?: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export type StaffLeaveType =
  | 'long_leave'
  | 'personal'
  | 'sick_cert'
  | 'sick_nocert'
  | 'sick'
  | 'vacation'
  | 'swap'
  | 'ot_holiday';

export interface StaffLeaveRecord {
  id: string;
  userId: string;
  nickname: string;
  staffKey?: CoreStaffKey | '';
  requestType?: 'leave' | 'swap';
  leaveType: StaffLeaveType;
  leaveDate: string;
  endDate: string;
  selectedDates?: string[];
  swapWithStaffKey?: CoreStaffKey | '';
  swapWithName?: string;
  attachmentImage?: string;
  reason: string;
  status: 'submitted' | 'acknowledged' | 'approved' | 'rejected';
  reviewedByPin?: string;
  createdAt?: { seconds: number; nanoseconds: number } | Date | null;
}

export const STAFF_ONLY_PAGES: AppPage[] = [
  'attendance',
  'leave',
  'driver',
  'settings',
];

export const KID_ONLY_PAGES: AppPage[] = ['shopping'];

export const MENU_METADATA: Record<
  Exclude<AppPage, 'home' | 'register'>,
  { title: string; subtitle: string; audience: 'kid' | 'kid_only' | 'staff' }
> = {
  wakeup: {
    title: 'เช็กอินตื่นเช้า',
    subtitle: 'ถ่ายรูปยืนยันตัวตนตอนเช้า',
    audience: 'kid',
  },
  shopping: {
    title: 'เบิกรายการซื้อของใช้',
    subtitle: 'สำหรับน้องๆ เท่านั้น (แจ้งรายการเบิกซื้อของใช้)',
    audience: 'kid_only',
  },
  health: {
    title: 'อัปเดตข้อมูลสุขภาพประจำเดือน',
    subtitle: 'บันทึกน้ำหนัก ส่วนสูง และอาการทั่วไป',
    audience: 'kid',
  },
  attendance: {
    title: 'เข้า-ออกงาน',
    subtitle: 'บันทึกเวลาเข้างาน ออกงาน ไนท์วอช หรือขับรถ OT',
    audience: 'staff',
  },
  leave: {
    title: 'แจ้งลางานล่วงหน้า',
    subtitle: 'ปฏิทินวันลาของทีม คำนวณแทนกะอัตโนมัติ (โควตา 30 วัน/ปี)',
    audience: 'staff',
  },
  driver: {
    title: 'เช็คสถานะคนขับรถ',
    subtitle: 'สถานะสด KOOK & KIK · สภาพอากาศถลาง · ปฏิทิน · กระปุกดาว OT',
    audience: 'staff',
  },
  gallery: {
    title: 'ผลงานและกิจกรรมน้องๆ มูลนิธิ BARNHEM',
    subtitle: 'ภาพกิจกรรม เกียรติบัตร และคำชื่นชมจากผู้เยี่ยมชม',
    audience: 'staff',
  },
  'star-game': {
    title: 'พี่หมีสอยดาว BARNHEM',
    subtitle: 'สะสมสิทธิ์รายสัปดาห์เมื่อไม่ถูกลงโทษ · สอยดาวลุ้นรางวัลรอบประจำเดือน 09:00–20:30 น.',
    audience: 'kid',
  },
  settings: {
    title: 'ภาพรวมส่วนตัว & รายงานระบบ',
    subtitle: 'สำหรับผู้จัดการและผู้ดูแลระบบเท่านั้น',
    audience: 'staff',
  },
};

export const SUPPLY_CATEGORIES = [
  'ค่าอุปกรณ์การเรียน',
  'ค่ากิจกรรมโรงเรียน',
  'ค่ายา / หาหมอ',
  'ค่าของใช้ส่วนตัว',
  'ค่าของใช้ส่วนกลางบ้าน',
] as const;

export const SHIRT_SIZES = ['SS', 'S', 'M', 'L', 'XL', '2XL', '3XL'] as const;

export const SHOE_SIZES = Array.from({ length: 16 }, (_, idx) => 30 + idx);

export const HEALTH_CONDITION_OPTIONS = [
  '😊 แข็งแรงดี ปกติ',
  '🤧 เป็นหวัด/ไอ',
  '🤒 ตัวร้อน/ปวดหัว',
  '🦷 ปวดฟัน/หาหมอฟัน',
  '🩹 มีแผล/ผื่นแพ้',
  '🩸 รอบเดือนมาปกติ',
] as const;

export const DEFAULT_MENU_GRID_IMAGE =
  '/assets/aistudio/Gemini_Generated_Image_nqymlqnqymlqnqym_334d87a6.jpeg';
export const DEFAULT_REGISTER_BANNER_IMAGE = '/images/register-banner.jpg';

export const DEFAULT_DRIVER_WEATHER_IMAGES: Record<DriverWeatherSlotId, string> = {
  kook_rain: '/assets/aistudio/Gemini_Generated_Image_3nlmw33nlmw33nlm_526af24e.jpeg',
  kook_hot: '/assets/aistudio/Gemini_Generated_Image_3nlmw33nlmw33nlm__1__20479a9f.jpeg',
  kook_clear: '/assets/aistudio/Gemini_Generated_Image_3nlmw33nlmw33nlm__2__61021907.jpeg',
  kook_cold: '/assets/aistudio/Gemini_Generated_Image_3nlmw33nlmw33nlm__3__82f99add.jpeg',
  kik_rain: '/assets/aistudio/Gemini_Generated_Image_3nlmw33nlmw33nlm__4__63a4268b.jpeg',
  kik_hot: '/assets/aistudio/Gemini_Generated_Image_3nlmw33nlmw33nlm__5__ec068b03.jpeg',
  kik_clear: '/assets/aistudio/Gemini_Generated_Image_3nlmw33nlmw33nlm__6__8af2bb72.jpeg',
  kik_cold: '/assets/aistudio/Gemini_Generated_Image_3nlmw33nlmw33nlm__7__6bda1b89.jpeg',
};

// --- Routine Commands & Penalty System ---
export type RoutineMode = 'school' | 'holiday' | 'weekend' | 'wakeup';

export type RoutineVerificationMethod =
  | 'nanny_unlock_persistent'
  | 'instant_tap'
  | 'name_then_pin'
  | 'photo_only'
  | 'creator_random_code';

export type RoutinePenaltyType =
  | 'fine'
  | 'deduct_free_day'
  | 'clean_kitchen';

export interface RoutineButtonConfig {
  id: string;
  mode: RoutineMode | 'suea_special';
  period: string;
  emoji: string;
  title: string;
  ruleStart: string;
  ruleEnd: string;
  lateStart?: string;
  showStart: string;
  showEnd: string;
  daysOfWeek?: number[];
  memberPins: string[];
  selectionMode: 'fixed_list' | 'custom_selectable';
  isSueaOnly?: boolean;
  verificationMethod: RoutineVerificationMethod;
  anonymousCode?: string;
  penaltyType: RoutinePenaltyType;
  finePerMinute: number;
  maxFineBaht: number;
  enabled: boolean;
  sortOrder: number;
}

export interface RoutineSystemConfig {
  activeMode: RoutineMode;
  buttons: RoutineButtonConfig[];
  lastAutoCleanupCycleKey?: string;
  lastFridaySummaryCycleKey?: string;
  instantTapDefaultApplied?: boolean;
  wakeupMovedToWakeupModeApplied?: boolean;
  showWindow5MinApplied?: boolean;
  kidQrPrimaryEnabled?: boolean;
  kidQrBackupEnabled?: boolean;
  updatedByPin?: string;
  updatedAt?: unknown;
}

export interface RoutineLogRecord {
  id: string;
  weekCycleKey: string;
  dateKey: string;
  buttonId: string;
  buttonTitle: string;
  mode: string;
  userId: string;
  nickname: string;
  verifiedByMethod: RoutineVerificationMethod;
  photoDataUrl?: string;
  pressedAtMs: number;
  isLate: boolean;
  lateMinutes: number;
  penaltyType: RoutinePenaltyType;
  penaltyLabel: string;
  fineBaht: number;
  note: string;
  isExcusedLeave?: boolean;
  excusedByName?: string;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export interface RoutineUnlockRecord {
  id: string;
  weekCycleKey: string;
  dateKey: string;
  buttonId: string;
  unlockedByPin: string;
  unlockedByName: string;
  unlockedAtMs: number;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export interface RoutineMemberPenaltySummary {
  userId: string;
  nickname: string;
  totalCheckins: number;
  onTimeCount: number;
  lateCount: number;
  totalFineBaht: number;
  freeDayDeductions: number;
  kitchenCleanings: number;
  details: string;
}

export interface RoutineWeeklySummaryRecord {
  id: string;
  weekKey: string;
  periodLabel: string;
  generatedAtMs: number;
  generatedBy: string;
  items: RoutineMemberPenaltySummary[];
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

// --- Hidden Prompt Vault ---
export type VaultBlockType = 'prompt' | 'code';

export interface VaultBlock {
  id: string;
  type: VaultBlockType;
  label: string;
  content: string;
}

export interface SecretPromptVaultRecord {
  id: string;
  vaultScope: 'barnh_secret_92';
  title: string;
  tags: string[];
  blocks: VaultBlock[];
  createdAtMs: number;
  updatedAtMs: number;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

// --- BARNHEM Gallery & Student Achievements ---
export interface GalleryCategory {
  id: string;
  name: string;
  order: number;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export interface GalleryComment {
  id: string;
  text: string;
  authorName?: string;
  createdAtMs: number;
}

export interface GalleryItem {
  id: string;
  categoryId: string;
  categoryName: string;
  title: string;
  kidsNames: string;
  activityDate: string; // YYYY-MM-DD
  description: string;
  imageUrl: string;
  storagePath: string;
  likes: number;
  comments: GalleryComment[];
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

// --- House Duties & Trash Duty Verification ---
export type TrashDutyZone = 'boys' | 'girls';
export type TrashDutyDay = 'sunday' | 'wednesday';

export interface TrashDutyLogRecord {
  id: string;
  zone: TrashDutyZone;
  week: number;
  dutyDay: TrashDutyDay;
  dutyDateKey: string;
  assigneeName: string;
  verifiedByPin: string;
  verifiedByName: string;
  verifiedAtMs: number;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export interface MemberPinDirectoryEntry {
  pin: string;
  defaultPin?: string;
  nickname: string;
  role: UserRole;
  position: string;
  hasMobile: boolean;
  staffKey?: CoreStaffKey | '';
  source: 'built_in' | 'registered';
  isPinChanged: boolean;
}

// --- Christmas Star-Picking Mini-Game (พี่หมีสอยดาวคริสต์มาส BARNHEM) ---
export interface StarGamePrize {
  id: string;
  title: string;
  emoji: string;
  weight: number;
  enabled: boolean;
}

export interface StarGameConfig {
  creatorPin: string;
  creatorName: string;
  monthlyOpenDate?: string; // YYYY-MM-DD chosen by Creator
  sundayStart: string; // HH:mm default '09:00'
  sundayEnd: string; // HH:mm default '20:30'
  forceOpenForTest: boolean;
  prizes: StarGamePrize[];
  updatedByPin: string;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export interface StarGameBankRecord {
  userId: string;
  nickname: string;
  cycleStartDate: string; // YYYY-MM-DD
  resetForEventDate: string; // '' or last reset monthlyOpenDate
  earnedWeeklyDraws: number;
  manualBonusDraws: number;
  usedDraws: number;
  creditedWeekKeys: string[];
  evaluatedPenaltyWeekKeys: string[];
  updatedByCreatorPin: string;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export interface StarGameQuotaAdjustment {
  id: string; // `${roundKey}_${userId}`
  roundKey: string;
  userId: string;
  nickname: string;
  deltaDraws: number;
  note: string;
  updatedByCreatorPin: string;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export interface StarGameRoundStar {
  starNumber: number;
  prizeId: string;
  prizeTitle: string;
  prizeEmoji: string;
  claimedByPin: string;
  claimedByName: string;
  claimedAtMs: number;
  couponId: string;
}

export interface StarGameRoundRecord {
  roundKey: string; // Sunday YYYY-MM-DD
  totalQuotaStars: number;
  stars: StarGameRoundStar[];
  usedDrawsByPin: Record<string, number>;
  updatedBy: string;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export type StarGameCouponStatus = 'available' | 'redeemed';

export interface StarGameCouponRecord {
  id: string;
  roundKey: string;
  starNumber: number;
  userId: string;
  nickname: string;
  prizeId: string;
  prizeTitle: string;
  prizeEmoji: string;
  status: StarGameCouponStatus;
  wonAtMs: number;
  redeemedAtMs: number;
  redeemedByCreatorPin: string;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | null;
}

export interface PersistentQrSessionRecord {
  isActive: boolean;
  manualToken: string;
  rotatedAtMs: number;
  disabledAtMs: number;
  updatedByCreatorPin: string;
  createdAt?: { seconds: number; nanoseconds?: number } | Date | null;
  updatedAt?: { seconds: number; nanoseconds?: number } | Date | null;
}
