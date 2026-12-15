import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  Unsubscribe,
  addDoc,
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  increment,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  getStorage,
  ref,
  uploadBytes,
} from 'firebase/storage';
import { firebaseConfig } from './firebaseConfig';
import {
  BUILT_IN_USERS,
  BarnhemUser,
  CORE_STAFF_MEMBERS,
  CoreStaffKey,
  DeviceMode,
  DriverLogRecord,
  DriverStatusConfig,
  DriverUnavailabilityRecord,
  DriverWeatherAssetsMap,
  DriverWeatherSlotId,
  GalleryCategory,
  GalleryComment,
  GalleryItem,
  HealthLogRecord,
  MorningCheckinRecord,
  OtLogRecord,
  OtRedemptionRecord,
  RosterModeConfig,
  RoutineButtonConfig,
  RoutineLogRecord,
  RoutineMode,
  RoutinePenaltyType,
  RoutineSystemConfig,
  RoutineUnlockRecord,
  RoutineVerificationMethod,
  RoutineWeeklySummaryRecord,
  SecretPromptVaultRecord,
  StaffAttendanceRecord,
  StaffLeaveRecord,
  StaffLeaveType,
  SupplyRequestRecord,
  SystemConfig,
  SystemThemeAssets,
  TrashDutyDay,
  TrashDutyLogRecord,
  TrashDutyZone,
  UserRole,
  VaultBlock,
  WeatherMood,
  WeatherPinConfig,
  formatKidDisplayName,
} from './types';
import {
  isAutoLateDeductionLeave,
  resolveLeaveStaffKey,
} from './utils/rosterSchedule';
import {
  DEFAULT_ROUTINE_BUTTONS,
  DEFAULT_ROUTINE_CONFIG,
  buildWeeklySummaryItems,
  formatWeekCyclePeriodLabel,
  getPreviousWeekCycleKey,
  getWeekCycleKey,
  isFridaySummaryWindowReached,
  isSaturdayPreNoonCleanupWindow,
} from './utils/routineEngine';

const app = initializeApp(firebaseConfig);
export const db = firebaseConfig.firestoreDatabaseId
  ? getFirestore(app, firebaseConfig.firestoreDatabaseId)
  : getFirestore(app);
export const auth = getAuth(app);
export const storage = getStorage(app);

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function formatFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): Error {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid ?? null,
      email: auth.currentUser?.email ?? null,
      emailVerified: auth.currentUser?.emailVerified ?? null,
      isAnonymous: auth.currentUser?.isAnonymous ?? null,
      tenantId: auth.currentUser?.tenantId ?? null,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  const serialized = JSON.stringify(errInfo);
  console.error('Firestore Error: ', serialized);
  return new Error(serialized);
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  throw formatFirestoreError(error, operationType, path);
}

export async function testConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
    return true;
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
      return false;
    }
    return true;
  }
}

void testConnection();

const RETIRED_DEFAULT_STAFF_PINS = new Set(['1111', '2222', '3333', '4444']);

// --- Users & Core Staff PIN Resolution ---
export async function getUserByPin(pin: string): Promise<BarnhemUser | null> {
  if (!/^\d{4}$/.test(pin) || pin === '1942') return null;
  const path = `users/${pin}`;
  try {
    const snap = await getDoc(doc(db, 'users', pin));
    if (snap.exists()) {
      const data = snap.data() as BarnhemUser;
      // If linked to a core staff key, double-check that staff_pins didn't migrate away
      if (data.staffKey) {
        const staffPinSnap = await getDoc(doc(db, 'staff_pins', data.staffKey));
        if (staffPinSnap.exists()) {
          const activePin = (staffPinSnap.data() as { activePin?: string })
            .activePin;
          if (
            activePin &&
            !RETIRED_DEFAULT_STAFF_PINS.has(activePin) &&
            activePin !== pin
          ) {
            return null;
          }
        }
      }
      const matchedBuiltIn = BUILT_IN_USERS.find(
        (u) =>
          u.pin === data.pin ||
          (data.staffKey && u.staffKey === data.staffKey)
      );
      return {
        ...data,
        position: data.position || matchedBuiltIn?.position,
        hasMobile:
          typeof data.hasMobile === 'boolean'
            ? data.hasMobile
            : matchedBuiltIn?.hasMobile,
      };
    }

    // Check built-in 21-user directory (Managers, Staff/Nannies, Kids with/without mobile)
    const builtIn = BUILT_IN_USERS.find((u) => u.pin === pin);
    if (builtIn) {
      if (builtIn.staffKey) {
        const staffPinSnap = await getDoc(
          doc(db, 'staff_pins', builtIn.staffKey)
        );
        if (staffPinSnap.exists()) {
          const activePin = (staffPinSnap.data() as { activePin?: string })
            .activePin;
          if (
            activePin &&
            !RETIRED_DEFAULT_STAFF_PINS.has(activePin) &&
            activePin !== pin
          ) {
            return null;
          }
        }
      }
      // Lazily ensure built-in user document exists in Firestore users/{pin}
      try {
        await setDoc(doc(db, 'users', builtIn.pin), {
          userId: builtIn.pin,
          nickname: builtIn.nickname,
          role: builtIn.role,
          pin: builtIn.pin,
          staffKey: builtIn.staffKey || '',
          createdAt: serverTimestamp(),
        });
      } catch {
        // Ignore if rules block auto-create; built-in profile still works seamlessly
      }
      return {
        userId: builtIn.pin,
        nickname: builtIn.nickname,
        role: builtIn.role,
        pin: builtIn.pin,
        position: builtIn.position,
        hasMobile: builtIn.hasMobile,
        staffKey: builtIn.staffKey || '',
      };
    }

    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function syncBuiltInUsersToFirestore(): Promise<number> {
  let createdCount = 0;
  for (const member of BUILT_IN_USERS) {
    if (member.pin === '1942') continue;
    const ref = doc(db, 'users', member.pin);
    try {
      const snap = await getDoc(ref);
      if (!snap.exists()) {
        await setDoc(ref, {
          userId: member.pin,
          nickname: member.nickname,
          role: member.role,
          pin: member.pin,
          staffKey: member.staffKey || '',
          createdAt: serverTimestamp(),
        });
        createdCount += 1;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${member.pin}`);
    }
  }
  return createdCount;
}

export async function isPinAlreadyInUse(pin: string): Promise<boolean> {
  if (!/^\d{4}$/.test(pin) || pin === '1942') return true;
  if (BUILT_IN_USERS.some((u) => u.pin === pin)) return true;
  const existingUser = await getUserByPin(pin);
  if (existingUser) return true;

  // Also ensure none of the 4 core staff currently own this PIN via staff_pins
  const checks = await Promise.all(
    CORE_STAFF_MEMBERS.map(async (m) => {
      const s = await getDoc(doc(db, 'staff_pins', m.staffKey));
      if (s.exists()) {
        const activePin = (s.data() as { activePin?: string }).activePin;
        if (activePin && !RETIRED_DEFAULT_STAFF_PINS.has(activePin)) {
          return activePin === pin;
        }
      }
      return m.defaultPin === pin;
    })
  );
  return checks.some(Boolean);
}

export async function changeStaffPersonalPin(params: {
  user: BarnhemUser;
  newPin: string;
}): Promise<BarnhemUser> {
  const cleanNewPin = params.newPin.trim();
  if (!/^\d{4}$/.test(cleanNewPin)) {
    throw new Error('รหัส PIN ใหม่ต้องเป็นตัวเลข 4 หลัก');
  }
  if (cleanNewPin === '1942') {
    throw new Error('รหัส PIN นี้ถูกสงวนไว้ กรุณาเลือกเลขอื่น');
  }
  if (cleanNewPin === params.user.pin) {
    throw new Error('รหัส PIN ใหม่ซ้ำกับรหัสเดิม');
  }

  const taken = await isPinAlreadyInUse(cleanNewPin);
  if (taken) {
    throw new Error('รหัส PIN นี้มีผู้ใช้งานแล้ว กรุณาเลือกเลข 4 หลักอื่น');
  }

  const matchedCore = CORE_STAFF_MEMBERS.find(
    (m) =>
      m.staffKey === params.user.staffKey || m.nickname === params.user.nickname
  );
  const staffKey: CoreStaffKey | '' = matchedCore ? matchedCore.staffKey : '';

  const newDocPath = `users/${cleanNewPin}`;
  try {
    await setDoc(doc(db, 'users', cleanNewPin), {
      userId: cleanNewPin,
      nickname: params.user.nickname.slice(0, 60),
      role: 'staff',
      pin: cleanNewPin,
      staffKey,
      createdAt: serverTimestamp(),
    });

    if (staffKey) {
      await setDoc(doc(db, 'staff_pins', staffKey), {
        staffKey,
        nickname: params.user.nickname.slice(0, 60),
        activePin: cleanNewPin,
        updatedAt: serverTimestamp(),
      });
    }

    // Remove old users/{oldPin} doc if it exists so old PIN cannot log in
    const oldSnap = await getDoc(doc(db, 'users', params.user.pin));
    if (oldSnap.exists()) {
      await deleteDoc(doc(db, 'users', params.user.pin));
    }

    return {
      ...params.user,
      userId: cleanNewPin,
      pin: cleanNewPin,
      staffKey,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, newDocPath);
  }
}

export async function registerUserWithPin(params: {
  nickname: string;
  role: UserRole;
  pin: string;
}): Promise<BarnhemUser> {
  const cleanNickname = params.nickname.trim().slice(0, 60);
  const cleanPin = params.pin.trim();
  if (!cleanNickname) {
    throw new Error('กรุณากรอกชื่อเล่น');
  }
  if (!/^\d{4}$/.test(cleanPin)) {
    throw new Error('รหัส PIN ต้องเป็นตัวเลข 4 หลัก');
  }
  if (cleanPin === '1942') {
    throw new Error('PIN_DUPLICATE');
  }

  const taken = await isPinAlreadyInUse(cleanPin);
  if (taken) {
    throw new Error('PIN_DUPLICATE');
  }

  const path = `users/${cleanPin}`;
  const payload = {
    userId: cleanPin,
    nickname: cleanNickname,
    role: params.role,
    pin: cleanPin,
    staffKey: '',
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', cleanPin), payload);
    return {
      userId: cleanPin,
      nickname: cleanNickname,
      role: params.role,
      pin: cleanPin,
      staffKey: '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- System Settings & Theme Assets ---
export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  allowWakeupDaily: false,
  wakeupAllowPhoto: true,
  wakeupAllowPin: true,
  enableShopping: true,
  enableHealth: true,
};

export async function fetchSystemConfig(): Promise<SystemConfig> {
  const path = 'system_settings/config';
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'config'));
    if (!snap.exists()) return DEFAULT_SYSTEM_CONFIG;
    const data = snap.data() as Partial<SystemConfig>;
    return {
      allowWakeupDaily: Boolean(data.allowWakeupDaily),
      wakeupAllowPhoto:
        data.wakeupAllowPhoto !== undefined ? Boolean(data.wakeupAllowPhoto) : true,
      wakeupAllowPin:
        data.wakeupAllowPin !== undefined ? Boolean(data.wakeupAllowPin) : true,
      enableShopping: data.enableShopping !== undefined ? Boolean(data.enableShopping) : true,
      enableHealth: data.enableHealth !== undefined ? Boolean(data.enableHealth) : true,
      updatedByPin: data.updatedByPin,
      updatedAt: data.updatedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSystemConfig(
  config: Pick<
    SystemConfig,
    'allowWakeupDaily' | 'wakeupAllowPhoto' | 'wakeupAllowPin' | 'enableShopping' | 'enableHealth'
  >,
  staffPin: string
): Promise<void> {
  const path = 'system_settings/config';
  try {
    await setDoc(doc(db, 'system_settings', 'config'), {
      allowWakeupDaily: Boolean(config.allowWakeupDaily),
      wakeupAllowPhoto:
        config.wakeupAllowPhoto !== undefined ? Boolean(config.wakeupAllowPhoto) : true,
      wakeupAllowPin:
        config.wakeupAllowPin !== undefined ? Boolean(config.wakeupAllowPin) : true,
      enableShopping: Boolean(config.enableShopping),
      enableHealth: Boolean(config.enableHealth),
      updatedByPin: staffPin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchSystemThemeAssets(): Promise<SystemThemeAssets> {
  const path = 'system_settings/theme_assets';
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'theme_assets'));
    if (!snap.exists()) {
      return {
        menuGridImage: '',
        registerBannerImage: '',
        themeLabel: 'ค่าเริ่มต้น',
      };
    }
    const data = snap.data() as Partial<SystemThemeAssets>;
    return {
      menuGridImage: typeof data.menuGridImage === 'string' ? data.menuGridImage : '',
      registerBannerImage: typeof data.registerBannerImage === 'string' ? data.registerBannerImage : '',
      themeLabel: typeof data.themeLabel === 'string' ? data.themeLabel : 'ค่าเริ่มต้น',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveSystemThemeAssets(
  assets: Pick<SystemThemeAssets, 'menuGridImage' | 'registerBannerImage' | 'themeLabel'>,
  staffPin: string
): Promise<void> {
  const path = 'system_settings/theme_assets';
  try {
    await setDoc(doc(db, 'system_settings', 'theme_assets'), {
      menuGridImage: assets.menuGridImage.slice(0, 450000),
      registerBannerImage: assets.registerBannerImage.slice(0, 450000),
      themeLabel: assets.themeLabel.trim().slice(0, 80) || 'ธีมพิเศษ',
      updatedByPin: staffPin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export const DEFAULT_ROSTER_MODE: RosterModeConfig = {
  schoolMode: 'normal',
  weekendSchool: false,
  clearedLateKeys: [],
};

export async function fetchRosterMode(): Promise<RosterModeConfig> {
  const path = 'system_settings/roster_mode';
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'roster_mode'));
    if (!snap.exists()) return DEFAULT_ROSTER_MODE;
    const data = snap.data() as Partial<RosterModeConfig>;
    return {
      schoolMode:
        data.schoolMode === 'school_holiday' ? 'school_holiday' : 'normal',
      weekendSchool: Boolean(data.weekendSchool),
      clearedLateKeys: Array.isArray(data.clearedLateKeys)
        ? data.clearedLateKeys.filter((k): k is string => typeof k === 'string')
        : [],
      updatedByPin: data.updatedByPin,
      updatedAt: data.updatedAt,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveRosterMode(
  mode: Pick<
    RosterModeConfig,
    'schoolMode' | 'weekendSchool' | 'clearedLateKeys'
  >,
  staffPin: string
): Promise<void> {
  const path = 'system_settings/roster_mode';
  try {
    let existingCleared: string[] = [];
    if (mode.clearedLateKeys) {
      existingCleared = mode.clearedLateKeys;
    } else {
      try {
        const snap = await getDoc(doc(db, 'system_settings', 'roster_mode'));
        if (snap.exists()) {
          const data = snap.data() as Partial<RosterModeConfig>;
          if (Array.isArray(data.clearedLateKeys)) {
            existingCleared = data.clearedLateKeys.filter(
              (k): k is string => typeof k === 'string'
            );
          }
        }
      } catch {
        // Ignore read error
      }
    }
    await setDoc(doc(db, 'system_settings', 'roster_mode'), {
      schoolMode: mode.schoolMode,
      weekendSchool: Boolean(mode.weekendSchool),
      clearedLateKeys: existingCleared.slice(-80),
      updatedByPin: staffPin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function markLatePenaltyKeysCleared(
  keysToAdd: string[],
  managerPin: string
): Promise<void> {
  if (keysToAdd.length === 0) return;
  const current = await fetchRosterMode().catch(() => DEFAULT_ROSTER_MODE);
  const merged = Array.from(
    new Set([...(current.clearedLateKeys || []), ...keysToAdd])
  ).slice(-80);
  await saveRosterMode(
    {
      schoolMode: current.schoolMode,
      weekendSchool: current.weekendSchool,
      clearedLateKeys: merged,
    },
    managerPin
  );
}

export const DEFAULT_DRIVER_STATUS: DriverStatusConfig = {
  kookStatus: 'at_foundation',
  kookNote: '',
  kookStartedAt: '',
  kookStartedAtMs: 0,
  kookDateKey: '',
  kikStatus: 'at_foundation',
  kikNote: '',
  kikStartedAt: '',
  kikStartedAtMs: 0,
  kikDateKey: '',
};

export async function fetchDriverStatus(): Promise<DriverStatusConfig> {
  const path = 'system_settings/driver_status';
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'driver_status'));
    if (!snap.exists()) return DEFAULT_DRIVER_STATUS;
    const data = snap.data() as Partial<DriverStatusConfig>;
    return {
      kookStatus: data.kookStatus || 'at_foundation',
      kookNote: typeof data.kookNote === 'string' ? data.kookNote : '',
      kookStartedAt:
        typeof data.kookStartedAt === 'string' ? data.kookStartedAt : '',
      kookStartedAtMs:
        typeof data.kookStartedAtMs === 'number' ? data.kookStartedAtMs : 0,
      kookDateKey:
        typeof data.kookDateKey === 'string' ? data.kookDateKey : '',
      kikStatus: data.kikStatus || 'at_foundation',
      kikNote: typeof data.kikNote === 'string' ? data.kikNote : '',
      kikStartedAt:
        typeof data.kikStartedAt === 'string' ? data.kikStartedAt : '',
      kikStartedAtMs:
        typeof data.kikStartedAtMs === 'number' ? data.kikStartedAtMs : 0,
      kikDateKey: typeof data.kikDateKey === 'string' ? data.kikDateKey : '',
      updatedByPin: data.updatedByPin,
      updatedAt: data.updatedAt ?? null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveDriverStatus(
  status: Pick<
    DriverStatusConfig,
    | 'kookStatus'
    | 'kookNote'
    | 'kookStartedAt'
    | 'kookStartedAtMs'
    | 'kookDateKey'
    | 'kikStatus'
    | 'kikNote'
    | 'kikStartedAt'
    | 'kikStartedAtMs'
    | 'kikDateKey'
  >,
  staffPin: string
): Promise<void> {
  const path = 'system_settings/driver_status';
  try {
    await setDoc(doc(db, 'system_settings', 'driver_status'), {
      kookStatus: status.kookStatus,
      kookNote: status.kookNote.trim().slice(0, 200),
      kookStartedAt: (status.kookStartedAt || '').slice(0, 40),
      kookStartedAtMs: Math.max(0, Number(status.kookStartedAtMs) || 0),
      kookDateKey: (status.kookDateKey || '').slice(0, 10),
      kikStatus: status.kikStatus,
      kikNote: status.kikNote.trim().slice(0, 200),
      kikStartedAt: (status.kikStartedAt || '').slice(0, 40),
      kikStartedAtMs: Math.max(0, Number(status.kikStartedAtMs) || 0),
      kikDateKey: (status.kikDateKey || '').slice(0, 10),
      updatedByPin: staffPin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function logDriverTrip(params: {
  staffKey: 'kook' | 'kik';
  nickname: string;
  status: 'at_foundation' | 'driving_kids' | 'driving_ot';
  note: string;
  startedAt: string;
  updatedByPin: string;
}): Promise<void> {
  const path = 'driver_logs';
  try {
    await addDoc(collection(db, path), {
      staffKey: params.staffKey,
      nickname: params.nickname.slice(0, 60),
      status: params.status,
      note: params.note.trim().slice(0, 200),
      startedAt: params.startedAt.slice(0, 40),
      updatedByPin: params.updatedByPin,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Weather Pin (Thalang, Phuket) & 8 Seasonal Driver Cartoons ---
export const DEFAULT_WEATHER_PIN: WeatherPinConfig = {
  weather: 'clear',
  tempC: 30,
  source: 'auto',
  pinnedByName: 'ระบบอัตโนมัติ (อ.ถลาง)',
};

export async function fetchWeatherPin(): Promise<WeatherPinConfig | null> {
  const path = 'weather_pin/current';
  try {
    const snap = await getDoc(doc(db, 'weather_pin', 'current'));
    if (!snap.exists()) return null;
    const data = snap.data() as Partial<WeatherPinConfig>;
    return {
      weather: data.weather || 'clear',
      tempC: typeof data.tempC === 'number' ? data.tempC : 30,
      source: data.source === 'manual' ? 'manual' : 'auto',
      pinnedByName:
        typeof data.pinnedByName === 'string' ? data.pinnedByName : 'ระบบอัตโนมัติ',
      updatedByPin: data.updatedByPin,
      updatedAt: data.updatedAt ?? null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveWeatherPin(params: {
  weather: WeatherMood;
  tempC: number;
  source: 'auto' | 'manual';
  pinnedByName: string;
  updatedByPin: string;
}): Promise<void> {
  const path = 'weather_pin/current';
  try {
    await setDoc(doc(db, 'weather_pin', 'current'), {
      weather: params.weather,
      tempC: Math.max(-20, Math.min(60, Number(params.tempC) || 30)),
      source: params.source,
      pinnedByName: params.pinnedByName.trim().slice(0, 60) || 'ทีมงาน',
      updatedByPin: params.updatedByPin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchThalangOpenMeteoWeather(): Promise<{
  weather: WeatherMood;
  tempC: number;
} | null> {
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 4500);
    const res = await fetch(
      'https://api.open-meteo.com/v1/forecast?latitude=8.0315&longitude=98.3340&current=temperature_2m,weather_code',
      { signal: controller.signal }
    );
    window.clearTimeout(timer);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      current?: { temperature_2m?: number; weather_code?: number };
    };
    const temp = Number(json.current?.temperature_2m ?? 30);
    const code = Number(json.current?.weather_code ?? 2);

    let weather: WeatherMood = 'clear';
    if (
      (code >= 51 && code <= 67) ||
      (code >= 80 && code <= 82) ||
      (code >= 95 && code <= 99)
    ) {
      weather = 'rain';
    } else if (temp <= 24) {
      weather = 'cold';
    } else if ((code <= 1 && temp >= 31) || (code <= 2 && temp >= 32)) {
      weather = 'hot';
    } else {
      weather = 'clear';
    }
    return { weather, tempC: Math.round(temp * 10) / 10 };
  } catch {
    return null;
  }
}

const DRIVER_WEATHER_SLOTS: DriverWeatherSlotId[] = [
  'kook_rain',
  'kook_hot',
  'kook_clear',
  'kook_cold',
  'kik_rain',
  'kik_hot',
  'kik_clear',
  'kik_cold',
];

export async function fetchDriverWeatherAssets(): Promise<DriverWeatherAssetsMap> {
  const colName = 'driver_weather_assets';
  try {
    const snaps = await Promise.all(
      DRIVER_WEATHER_SLOTS.map((slotId) =>
        getDoc(doc(db, colName, slotId))
      )
    );
    const map: DriverWeatherAssetsMap = {};
    snaps.forEach((snap, idx) => {
      if (snap.exists()) {
        const data = snap.data() as { imageDataUrl?: string };
        if (data.imageDataUrl) {
          map[DRIVER_WEATHER_SLOTS[idx]] = data.imageDataUrl;
        }
      }
    });
    return map;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, colName);
  }
}

export async function saveDriverWeatherAsset(
  slotId: DriverWeatherSlotId,
  imageDataUrl: string,
  updatedByPin: string
): Promise<void> {
  const path = `driver_weather_assets/${slotId}`;
  try {
    await setDoc(doc(db, 'driver_weather_assets', slotId), {
      slotId,
      imageDataUrl: imageDataUrl.slice(0, 450000),
      updatedByPin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function getCreatedAtSortScore(createdAt: unknown, fallbackMs = 0): number {
  if (createdAt && typeof createdAt === 'object' && 'seconds' in createdAt) {
    const sec = (createdAt as { seconds?: unknown }).seconds;
    if (typeof sec === 'number') return sec * 1000;
  }
  return fallbackMs;
}

// --- Driver Unavailability Calendar ---
export async function fetchDriverUnavailability(): Promise<
  DriverUnavailabilityRecord[]
> {
  const colName = 'driver_unavailability';
  try {
    const q = query(
      collection(db, colName),
      where('staffKey', 'in', ['kook', 'kik']),
      limit(600)
    );
    const snap = await getDocs(q);
    return snap.docs.map(
      (d) =>
        ({
          id: d.id,
          ...(d.data() as Omit<DriverUnavailabilityRecord, 'id'>),
        })
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function toggleDriverUnavailability(params: {
  staffKey: 'kook' | 'kik';
  nickname: string;
  date: string;
  createdByPin: string;
  currentlyUnavailable: boolean;
}): Promise<void> {
  const docId = `${params.staffKey}_${params.date}`;
  const path = `driver_unavailability/${docId}`;
  try {
    if (params.currentlyUnavailable) {
      await deleteDoc(doc(db, 'driver_unavailability', docId));
    } else {
      await setDoc(doc(db, 'driver_unavailability', docId), {
        staffKey: params.staffKey,
        nickname: params.nickname.slice(0, 60),
        date: params.date.slice(0, 10),
        createdByPin: params.createdByPin,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- OT Logs & Holiday Redemptions ---
export async function fetchOtLogs(maxRows = 150): Promise<OtLogRecord[]> {
  const colName = 'ot_logs';
  try {
    const q = query(
      collection(db, colName),
      where('staffKey', 'in', ['kook', 'kik']),
      limit(Math.max(maxRows, 300))
    );
    const snap = await getDocs(q);
    const items = snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<OtLogRecord, 'id'>) })
    );
    items.sort(
      (a, b) =>
        getCreatedAtSortScore(b.createdAt, b.startedAtMs || 0) -
        getCreatedAtSortScore(a.createdAt, a.startedAtMs || 0)
    );
    return items.slice(0, maxRows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function fetchOtRedemptions(
  maxRows = 60
): Promise<OtRedemptionRecord[]> {
  const colName = 'ot_redemptions';
  try {
    const q = query(
      collection(db, colName),
      where('staffKey', 'in', ['kook', 'kik']),
      limit(Math.max(maxRows, 250))
    );
    const snap = await getDocs(q);
    const items = snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<OtRedemptionRecord, 'id'>) })
    );
    items.sort(
      (a, b) =>
        getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
    );
    return items.slice(0, maxRows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

function getTodayDateKeyLocal(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function startDriverSession(params: {
  driverKey: 'kook' | 'kik';
  mode: 'driving_kids' | 'driving_ot';
  note: string;
  pin: string;
}): Promise<void> {
  const nickname = params.driverKey === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก';
  const now = new Date();
  const nowMs = now.getTime();
  const dateKey = getTodayDateKeyLocal(now);
  const startedAtStr = `${now.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  })} น.`;
  const cleanNote =
    params.note.trim().slice(0, 200) ||
    (params.mode === 'driving_kids'
      ? 'ขับรถรับ-ส่งปกติ (แทนพี่แบงค์)'
      : 'ขับรถนอกเวลา / วันหยุด (OT)');

  try {
    // Close any lingering active OT sessions for this driver before starting a new one
    const existingOt = await fetchOtLogs(40);
    const activeOnes = existingOt.filter(
      (l) => l.staffKey === params.driverKey && l.status === 'active'
    );
    for (const active of activeOnes) {
      const mins = Math.max(1, Math.round((nowMs - active.startedAtMs) / 60000));
      await updateDoc(doc(db, 'ot_logs', active.id), {
        endedAtMs: nowMs,
        durationMinutes: Math.min(1440, mins),
        status: 'completed',
        updatedByPin: params.pin,
      });
    }

    if (params.mode === 'driving_ot') {
      await addDoc(collection(db, 'ot_logs'), {
        staffKey: params.driverKey,
        nickname,
        dateKey,
        startedAtMs: nowMs,
        endedAtMs: 0,
        durationMinutes: 0,
        status: 'active',
        note: cleanNote,
        createdByPin: params.pin,
        createdAt: serverTimestamp(),
      });
    }

    const currentStatus = await fetchDriverStatus();
    const nextConfig = {
      kookStatus:
        params.driverKey === 'kook' ? params.mode : currentStatus.kookStatus,
      kookNote:
        params.driverKey === 'kook' ? cleanNote : currentStatus.kookNote,
      kookStartedAt:
        params.driverKey === 'kook'
          ? startedAtStr
          : currentStatus.kookStartedAt || '',
      kookStartedAtMs:
        params.driverKey === 'kook' ? nowMs : currentStatus.kookStartedAtMs || 0,
      kookDateKey:
        params.driverKey === 'kook' ? dateKey : currentStatus.kookDateKey || '',
      kikStatus:
        params.driverKey === 'kik' ? params.mode : currentStatus.kikStatus,
      kikNote:
        params.driverKey === 'kik' ? cleanNote : currentStatus.kikNote,
      kikStartedAt:
        params.driverKey === 'kik'
          ? startedAtStr
          : currentStatus.kikStartedAt || '',
      kikStartedAtMs:
        params.driverKey === 'kik' ? nowMs : currentStatus.kikStartedAtMs || 0,
      kikDateKey:
        params.driverKey === 'kik' ? dateKey : currentStatus.kikDateKey || '',
    };

    await Promise.all([
      saveDriverStatus(nextConfig, params.pin),
      logDriverTrip({
        staffKey: params.driverKey,
        nickname,
        status: params.mode,
        note: cleanNote,
        startedAt: startedAtStr,
        updatedByPin: params.pin,
      }),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'ot_logs');
  }
}

export async function stopDriverSession(params: {
  driverKey: 'kook' | 'kik';
  note?: string;
  pin: string;
}): Promise<void> {
  const nickname = params.driverKey === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก';
  const now = new Date();
  const nowMs = now.getTime();
  const dateKey = getTodayDateKeyLocal(now);
  const stoppedAtStr = `${now.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  })} น.`;
  const cleanNote =
    (params.note || '').trim().slice(0, 200) || 'ถึงที่ทำงาน / จอดรถแล้ว';

  try {
    const existingOt = await fetchOtLogs(40);
    const activeOnes = existingOt.filter(
      (l) => l.staffKey === params.driverKey && l.status === 'active'
    );
    for (const active of activeOnes) {
      const mins = Math.max(1, Math.round((nowMs - active.startedAtMs) / 60000));
      await updateDoc(doc(db, 'ot_logs', active.id), {
        endedAtMs: nowMs,
        durationMinutes: Math.min(1440, mins),
        status: 'completed',
        updatedByPin: params.pin,
      });
    }

    const currentStatus = await fetchDriverStatus();
    const nextConfig = {
      kookStatus:
        params.driverKey === 'kook' ? 'at_foundation' : currentStatus.kookStatus,
      kookNote:
        params.driverKey === 'kook' ? cleanNote : currentStatus.kookNote,
      kookStartedAt:
        params.driverKey === 'kook'
          ? stoppedAtStr
          : currentStatus.kookStartedAt || '',
      kookStartedAtMs:
        params.driverKey === 'kook' ? 0 : currentStatus.kookStartedAtMs || 0,
      kookDateKey:
        params.driverKey === 'kook' ? dateKey : currentStatus.kookDateKey || '',
      kikStatus:
        params.driverKey === 'kik' ? 'at_foundation' : currentStatus.kikStatus,
      kikNote:
        params.driverKey === 'kik' ? cleanNote : currentStatus.kikNote,
      kikStartedAt:
        params.driverKey === 'kik'
          ? stoppedAtStr
          : currentStatus.kikStartedAt || '',
      kikStartedAtMs:
        params.driverKey === 'kik' ? 0 : currentStatus.kikStartedAtMs || 0,
      kikDateKey:
        params.driverKey === 'kik' ? dateKey : currentStatus.kikDateKey || '',
    };

    await Promise.all([
      saveDriverStatus(nextConfig, params.pin),
      logDriverTrip({
        staffKey: params.driverKey,
        nickname,
        status: 'at_foundation',
        note: cleanNote,
        startedAt: stoppedAtStr,
        updatedByPin: params.pin,
      }),
    ]);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'ot_logs');
  }
}

export async function resetStaleMidnightDriversIfNeeded(
  currentStatus: DriverStatusConfig,
  otLogs: OtLogRecord[],
  fallbackPin: string
): Promise<boolean> {
  const todayKey = getTodayDateKeyLocal();
  const kookNeedsReset =
    (currentStatus.kookStatus === 'driving_kids' ||
      currentStatus.kookStatus === 'driving' ||
      currentStatus.kookStatus === 'driving_ot') &&
    Boolean(currentStatus.kookDateKey) &&
    currentStatus.kookDateKey !== todayKey;
  const kikNeedsReset =
    (currentStatus.kikStatus === 'driving_kids' ||
      currentStatus.kikStatus === 'driving' ||
      currentStatus.kikStatus === 'driving_ot') &&
    Boolean(currentStatus.kikDateKey) &&
    currentStatus.kikDateKey !== todayKey;

  const staleActiveOts = otLogs.filter(
    (l) => l.status === 'active' && l.dateKey < todayKey
  );

  if (!kookNeedsReset && !kikNeedsReset && staleActiveOts.length === 0) {
    return false;
  }

  for (const ot of staleActiveOts) {
    const [y, m, d] = ot.dateKey.split('-').map(Number);
    const midnightEndMs = new Date(y, (m || 1) - 1, d || 1, 23, 59, 0).getTime();
    const mins = Math.max(
      1,
      Math.min(720, Math.round((midnightEndMs - ot.startedAtMs) / 60000))
    );
    await updateDoc(doc(db, 'ot_logs', ot.id), {
      endedAtMs: midnightEndMs,
      durationMinutes: mins,
      status: 'completed',
      updatedByPin: fallbackPin,
    });
  }

  if (kookNeedsReset || kikNeedsReset) {
    await saveDriverStatus(
      {
        kookStatus: kookNeedsReset ? 'at_foundation' : currentStatus.kookStatus,
        kookNote: kookNeedsReset
          ? 'รีเซ็ตอัตโนมัติหลังเที่ยงคืน'
          : currentStatus.kookNote,
        kookStartedAt: kookNeedsReset ? '' : currentStatus.kookStartedAt || '',
        kookStartedAtMs: kookNeedsReset ? 0 : currentStatus.kookStartedAtMs || 0,
        kookDateKey: kookNeedsReset ? todayKey : currentStatus.kookDateKey || '',
        kikStatus: kikNeedsReset ? 'at_foundation' : currentStatus.kikStatus,
        kikNote: kikNeedsReset
          ? 'รีเซ็ตอัตโนมัติหลังเที่ยงคืน'
          : currentStatus.kikNote,
        kikStartedAt: kikNeedsReset ? '' : currentStatus.kikStartedAt || '',
        kikStartedAtMs: kikNeedsReset ? 0 : currentStatus.kikStartedAtMs || 0,
        kikDateKey: kikNeedsReset ? todayKey : currentStatus.kikDateKey || '',
      },
      fallbackPin
    );
  }
  return true;
}

export async function updateOtLogByAdmin(params: {
  id: string;
  durationMinutes: number;
  note: string;
  updatedByPin: string;
}): Promise<void> {
  const path = `ot_logs/${params.id}`;
  try {
    await updateDoc(doc(db, 'ot_logs', params.id), {
      durationMinutes: Math.max(0, Math.min(1440, Math.round(params.durationMinutes))),
      note: params.note.trim().slice(0, 200),
      updatedByPin: params.updatedByPin,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteOtLogByAdmin(id: string): Promise<void> {
  const path = `ot_logs/${id}`;
  try {
    await deleteDoc(doc(db, 'ot_logs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitOtRedemption(params: {
  staffKey: 'kook' | 'kik';
  nickname: string;
  targetDate: string;
  note: string;
  requestedByPin: string;
}): Promise<void> {
  const path = 'ot_redemptions';
  try {
    await addDoc(collection(db, path), {
      staffKey: params.staffKey,
      nickname: params.nickname.slice(0, 60),
      hoursDeducted: 8,
      targetDate: params.targetDate.slice(0, 10),
      note:
        params.note.trim().slice(0, 300) ||
        'ขอแลกวันหยุด 1 วัน (จากเวลาสะสม OT 8 ชม.)',
      status: 'pending',
      requestedByPin: params.requestedByPin,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reviewOtRedemption(params: {
  redemption: OtRedemptionRecord;
  status: 'approved' | 'rejected';
  reviewedByPin: string;
}): Promise<void> {
  const path = `ot_redemptions/${params.redemption.id}`;
  try {
    await updateDoc(doc(db, 'ot_redemptions', params.redemption.id), {
      status: params.status,
      reviewedByPin: params.reviewedByPin,
    });

    if (params.status === 'approved') {
      const matchedCore = CORE_STAFF_MEMBERS.find(
        (m) => m.staffKey === params.redemption.staffKey
      );
      const staffPin =
        params.redemption.requestedByPin || matchedCore?.defaultPin || '3693';
      await addDoc(collection(db, 'staff_leaves'), {
        userId: staffPin,
        nickname: params.redemption.nickname.slice(0, 60),
        staffKey: params.redemption.staffKey,
        requestType: 'leave',
        leaveType: 'ot_holiday',
        leaveDate: params.redemption.targetDate.slice(0, 10),
        endDate: params.redemption.targetDate.slice(0, 10),
        selectedDates: [params.redemption.targetDate.slice(0, 10)],
        swapWithStaffKey: '',
        swapWithName: '',
        attachmentImage: '',
        reason: `วันหยุดชดเชย OT (แลก 8 ชม.) · ${params.redemption.note}`.slice(
          0,
          500
        ),
        status: 'approved',
        reviewedByPin: params.reviewedByPin,
        createdAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchDriverLogs(maxRows = 20): Promise<DriverLogRecord[]> {
  const colName = 'driver_logs';
  try {
    const q = query(
      collection(db, colName),
      where('staffKey', 'in', ['kook', 'kik']),
      limit(Math.max(maxRows, 250))
    );
    const snap = await getDocs(q);
    const items = snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<DriverLogRecord, 'id'>) })
    );
    items.sort(
      (a, b) =>
        getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
    );
    return items.slice(0, maxRows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function fetchRecentDriverAttendance(
  maxRows = 12
): Promise<StaffAttendanceRecord[]> {
  const colName = 'staff_attendance';
  try {
    const q = query(
      collection(db, colName),
      where('userId', '>=', '0000'),
      where('userId', '<=', '9999'),
      limit(Math.max(maxRows, 300))
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffAttendanceRecord, 'id'>) }))
      .filter((r) => r.userId !== '1942' && r.nickname !== 'ผู้ดูแลระบบ');
    items.sort(
      (a, b) =>
        getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
    );
    return items.slice(0, maxRows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

// --- Morning Check-ins ---
export async function submitMorningCheckin(params: {
  user: BarnhemUser;
  photoDataUrl: string;
  deviceMode: DeviceMode;
  checkedInDate: string;
  note: string;
}): Promise<void> {
  const path = 'morning_checkins';
  const displayNickname = formatKidDisplayName(params.user.nickname, params.user).slice(
    0,
    60
  );
  try {
    await addDoc(collection(db, path), {
      userId: params.user.userId,
      nickname: displayNickname,
      role: params.user.role,
      photoDataUrl: params.photoDataUrl.slice(0, 450000),
      deviceMode: params.deviceMode,
      checkedInDate: params.checkedInDate.slice(0, 10),
      note: params.note.trim().slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

// --- Supply Requests ---
export async function submitSupplyRequest(params: {
  user: BarnhemUser;
  requesterNickname?: string;
  category: string;
  itemName: string;
  quantity: number;
  unit: string;
  estimatedPrice: number;
  receiptImage: string;
  note: string;
}): Promise<void> {
  const path = 'supply_requests';
  const rawNickname = (params.requesterNickname || params.user.nickname).trim();
  const displayNickname = formatKidDisplayName(rawNickname, params.user).slice(
    0,
    60
  );
  try {
    await addDoc(collection(db, path), {
      userId: params.user.userId,
      nickname: displayNickname || params.user.nickname.slice(0, 60),
      role: params.user.role,
      category: params.category.trim().slice(0, 80) || 'ค่าของใช้ส่วนตัว',
      itemName: params.itemName.trim().slice(0, 120),
      quantity: Math.max(0.01, Math.min(10000, Number(params.quantity) || 1)),
      unit: params.unit.trim().slice(0, 30) || 'รายการ',
      estimatedPrice: Math.max(0, Math.min(1000000, Number(params.estimatedPrice) || 0)),
      receiptImage: params.receiptImage.slice(0, 450000),
      note: params.note.trim().slice(0, 500),
      status: 'pending',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserSupplyRequests(
  user: BarnhemUser
): Promise<SupplyRequestRecord[]> {
  const colName = 'supply_requests';
  try {
    const q = query(collection(db, colName), where('userId', '==', user.pin));
    const snap = await getDocs(q);
    const items = snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<SupplyRequestRecord, 'id'>) })
    );

    items.sort((a, b) => {
      const aSec =
        a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt
          ? a.createdAt.seconds
          : 0;
      const bSec =
        b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt
          ? b.createdAt.seconds
          : 0;
      return bSec - aSec;
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function updateSupplyRequestStatus(
  requestId: string,
  status: 'pending' | 'approved' | 'purchased'
): Promise<void> {
  const path = `supply_requests/${requestId}`;
  try {
    await updateDoc(doc(db, 'supply_requests', requestId), { status });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Health Logs ---
export async function submitHealthLog(params: {
  user: BarnhemUser;
  weightKg: number;
  heightCm: number;
  shirtSize: string;
  shoeSize: number;
  conditions: string[];
  photoDataUrl: string;
  note: string;
  monthKey: string;
}): Promise<void> {
  const path = 'health_logs';
  const cleanConditions =
    params.conditions.length > 0
      ? params.conditions.slice(0, 10)
      : ['😊 แข็งแรงดี ปกติ'];
  const joinedCondition = cleanConditions.join(', ').slice(0, 300);

  try {
    await addDoc(collection(db, path), {
      userId: params.user.userId,
      nickname: formatKidDisplayName(params.user.nickname, params.user).slice(0, 60),
      role: params.user.role,
      weightKg: Math.max(0.1, Math.min(300, Number(params.weightKg))),
      heightCm: Math.max(1, Math.min(250, Number(params.heightCm))),
      shirtSize: params.shirtSize.trim().slice(0, 10),
      shoeSize: Math.max(0, Math.min(50, Number(params.shoeSize) || 0)),
      condition: joinedCondition,
      conditions: cleanConditions,
      photoDataUrl: params.photoDataUrl.slice(0, 450000),
      note: params.note.trim().slice(0, 500),
      monthKey: params.monthKey.slice(0, 7),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchUserHealthLogs(
  pin: string
): Promise<HealthLogRecord[]> {
  const colName = 'health_logs';
  try {
    const q = query(collection(db, colName), where('userId', '==', pin));
    const snap = await getDocs(q);
    const items = snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<HealthLogRecord, 'id'>) })
    );
    items.sort((a, b) => {
      const aSec =
        a.createdAt && typeof a.createdAt === 'object' && 'seconds' in a.createdAt
          ? a.createdAt.seconds
          : 0;
      const bSec =
        b.createdAt && typeof b.createdAt === 'object' && 'seconds' in b.createdAt
          ? b.createdAt.seconds
          : 0;
      return bSec - aSec;
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

// --- Staff Attendance ---
export async function submitStaffAttendance(params: {
  user: BarnhemUser;
  staffKey?: CoreStaffKey | '';
  actionType: StaffAttendanceRecord['actionType'];
  shiftLabel?: string;
  photoDataUrl: string;
  deviceMode: DeviceMode;
  note: string;
}): Promise<void> {
  const path = 'staff_attendance';
  try {
    await addDoc(collection(db, path), {
      userId: params.user.userId,
      nickname: params.user.nickname.slice(0, 60),
      staffKey: params.staffKey || params.user.staffKey || '',
      actionType: params.actionType,
      shiftLabel: (params.shiftLabel || '').slice(0, 160),
      photoDataUrl: params.photoDataUrl.slice(0, 450000),
      deviceMode: params.deviceMode,
      note: params.note.trim().slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchStaffAttendanceHistory(
  maxRows = 80
): Promise<StaffAttendanceRecord[]> {
  const colName = 'staff_attendance';
  try {
    const q = query(
      collection(db, colName),
      where('userId', '>=', '0000'),
      where('userId', '<=', '9999'),
      limit(Math.max(maxRows, 300))
    );
    const snap = await getDocs(q);
    const items = snap.docs.map(
      (d) => ({ id: d.id, ...(d.data() as Omit<StaffAttendanceRecord, 'id'>) })
    );
    items.sort(
      (a, b) =>
        getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
    );
    return items.slice(0, maxRows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

// --- Staff Leaves ---
export async function submitStaffLeave(params: {
  user: BarnhemUser;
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
}): Promise<void> {
  const path = 'staff_leaves';
  const sortedDates =
    params.selectedDates && params.selectedDates.length > 0
      ? [...params.selectedDates].sort()
      : [params.leaveDate.slice(0, 10)];
  try {
    await addDoc(collection(db, path), {
      userId: params.user.userId,
      nickname: params.user.nickname.slice(0, 60),
      staffKey: params.staffKey || params.user.staffKey || '',
      requestType: params.requestType || 'leave',
      leaveType: params.leaveType,
      leaveDate: sortedDates[0].slice(0, 10),
      endDate: (params.endDate || sortedDates[sortedDates.length - 1]).slice(
        0,
        10
      ),
      selectedDates: sortedDates.slice(0, 31),
      swapWithStaffKey: params.swapWithStaffKey || '',
      swapWithName: (params.swapWithName || '').slice(0, 60),
      attachmentImage: (params.attachmentImage || '').slice(0, 450000),
      reason: params.reason.trim().slice(0, 500),
      status: 'submitted',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export interface AutoLateDeductionResult {
  created: boolean;
  alreadyExists?: boolean;
  error?: string;
}

export async function recordAutoLateLeaveDeduction(params: {
  staffKey: CoreStaffKey;
  nickname: string;
  dateStr: string;
  shiftCode: 'A' | 'B' | 'C' | 'D';
  startTimeStr: string;
  deadlineTimeStr: string;
}): Promise<AutoLateDeductionResult> {
  const cleanDate = params.dateStr.slice(0, 10);
  const docId = `late_${params.staffKey}_${cleanDate}`;
  const path = `staff_leaves/${docId}`;
  try {
    try {
      const existing = await getDoc(doc(db, 'staff_leaves', docId));
      if (existing.exists()) {
        return { created: false, alreadyExists: true };
      }
    } catch {
      // Ignore getDoc failure if rules restrict reading non-existent docIds; proceed to create
    }

    const matchedCore = CORE_STAFF_MEMBERS.find(
      (m) => m.staffKey === params.staffKey
    );
    let staffPin = matchedCore?.defaultPin || '9794';
    try {
      const pinSnap = await getDoc(doc(db, 'staff_pins', params.staffKey));
      if (pinSnap.exists()) {
        const activePin = (pinSnap.data() as { activePin?: string }).activePin;
        if (
          activePin &&
          /^\d{4}$/.test(activePin) &&
          activePin !== '1942' &&
          !RETIRED_DEFAULT_STAFF_PINS.has(activePin)
        ) {
          staffPin = activePin;
        }
      }
    } catch {
      // Fallback to matchedCore.defaultPin
    }

    const staffNickname = (matchedCore?.nickname || params.nickname).slice(
      0,
      60
    );

    // Ensure users/{staffPin} exists so Firestore rules that check users/{pin}.role == 'staff' pass
    try {
      const userSnap = await getDoc(doc(db, 'users', staffPin));
      if (!userSnap.exists()) {
        await setDoc(doc(db, 'users', staffPin), {
          userId: staffPin,
          nickname: staffNickname,
          role: 'staff',
          pin: staffPin,
          staffKey: params.staffKey,
          createdAt: serverTimestamp(),
        });
      }
    } catch {
      // Ignore if users/{pin} already exists or rules block lazy creation
    }

    const reason =
      `มาสายเกิน 30 นาที (ยังไม่เช็คอินเข้างาน กะ ${params.shiftCode} เริ่ม ${params.startTimeStr} น. กำหนดไม่เกิน ${params.deadlineTimeStr} น.) · ระบบตัดวันลาอัตโนมัติ 1 วัน`.slice(
        0,
        500
      );

    await setDoc(doc(db, 'staff_leaves', docId), {
      userId: staffPin,
      nickname: staffNickname,
      staffKey: params.staffKey,
      requestType: 'leave',
      leaveType: 'personal',
      leaveDate: cleanDate,
      endDate: cleanDate,
      selectedDates: [cleanDate],
      swapWithStaffKey: '',
      swapWithName: '',
      attachmentImage: '',
      reason,
      status: 'submitted',
      createdAt: serverTimestamp(),
    });
    return { created: true };
  } catch (error) {
    const errMsg =
      error instanceof Error
        ? error.message
        : 'ไม่สามารถบันทึกตัดวันลาอัตโนมัติลงฐานข้อมูลได้';
    console.warn('Auto late leave deduction failed:', path, error);
    return { created: false, error: errMsg };
  }
}

export async function cancelOwnStaffLeaveDate(params: {
  leave: StaffLeaveRecord;
  targetDate?: string;
}): Promise<void> {
  const path = `staff_leaves/${params.leave.id}`;
  try {
    const dates =
      params.leave.selectedDates && params.leave.selectedDates.length > 0
        ? params.leave.selectedDates
        : [params.leave.leaveDate];

    if (params.targetDate && dates.length > 1) {
      const remaining = dates.filter((d) => d !== params.targetDate).sort();
      if (remaining.length > 0) {
        await updateDoc(doc(db, 'staff_leaves', params.leave.id), {
          selectedDates: remaining,
          leaveDate: remaining[0],
          endDate: remaining[remaining.length - 1],
        });
        return;
      }
    }
    await deleteDoc(doc(db, 'staff_leaves', params.leave.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchAllStaffLeaves(
  maxRows = 150
): Promise<StaffLeaveRecord[]> {
  const colName = 'staff_leaves';
  try {
    const q = query(
      collection(db, colName),
      where('userId', '>=', '0000'),
      where('userId', '<=', '9999'),
      limit(Math.max(maxRows, 300))
    );
    const snap = await getDocs(q);
    const items = snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffLeaveRecord, 'id'>) }))
      .filter((r) => r.userId !== '1942' && r.nickname !== 'ผู้ดูแลระบบ');
    items.sort(
      (a, b) =>
        getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
    );
    return items.slice(0, maxRows);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, colName);
  }
}

export async function updateStaffLeaveStatus(
  leaveId: string,
  status: StaffLeaveRecord['status'],
  reviewedByPin?: string
): Promise<void> {
  const path = `staff_leaves/${leaveId}`;
  try {
    const payload: Record<string, string> = { status };
    if (reviewedByPin) {
      payload.reviewedByPin = reviewedByPin;
    }
    await updateDoc(doc(db, 'staff_leaves', leaveId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function reviewSingleLeaveDate(params: {
  leave: StaffLeaveRecord;
  targetDate: string;
  status: 'approved' | 'rejected';
  reviewedByPin?: string;
}): Promise<void> {
  const cleanDate = params.targetDate.slice(0, 10);
  const dates =
    params.leave.selectedDates && params.leave.selectedDates.length > 0
      ? params.leave.selectedDates
      : [params.leave.leaveDate];

  if (!dates.includes(cleanDate) || dates.length <= 1) {
    await updateStaffLeaveStatus(
      params.leave.id,
      params.status,
      params.reviewedByPin
    );
    return;
  }

  const remaining = dates.filter((d) => d !== cleanDate).sort();
  if (remaining.length === 0) {
    await updateStaffLeaveStatus(
      params.leave.id,
      params.status,
      params.reviewedByPin
    );
    return;
  }

  const path = `staff_leaves/${params.leave.id}`;
  try {
    await updateDoc(doc(db, 'staff_leaves', params.leave.id), {
      selectedDates: remaining,
      leaveDate: remaining[0],
      endDate: remaining[remaining.length - 1],
    });

    const newRef = await addDoc(collection(db, 'staff_leaves'), {
      userId: params.leave.userId,
      nickname: (params.leave.nickname || '').slice(0, 60),
      staffKey: params.leave.staffKey || '',
      requestType: params.leave.requestType || 'leave',
      leaveType: params.leave.leaveType,
      leaveDate: cleanDate,
      endDate: cleanDate,
      selectedDates: [cleanDate],
      swapWithStaffKey: params.leave.swapWithStaffKey || '',
      swapWithName: (params.leave.swapWithName || '').slice(0, 60),
      attachmentImage: (params.leave.attachmentImage || '').slice(0, 450000),
      reason:
        (params.leave.reason || 'ขอลาหยุด').trim().slice(0, 500) || 'ขอลาหยุด',
      status: 'submitted',
      createdAt: serverTimestamp(),
    });

    const updatePayload: Record<string, string> = { status: params.status };
    if (params.reviewedByPin) {
      updatePayload.reviewedByPin = params.reviewedByPin;
    }
    await updateDoc(doc(db, 'staff_leaves', newRef.id), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Summary Reports Fetchers ---
export async function fetchAllReports(maxRows = 100): Promise<{
  wakeups: MorningCheckinRecord[];
  supplies: SupplyRequestRecord[];
  healths: HealthLogRecord[];
  attendances: StaffAttendanceRecord[];
  leaves: StaffLeaveRecord[];
}> {
  const safeLoad = async <
    T extends { userId?: string; nickname?: string; createdAt?: unknown }
  >(
    colName: string
  ): Promise<T[]> => {
    try {
      const q = query(
        collection(db, colName),
        where('userId', '>=', '0000'),
        where('userId', '<=', '9999'),
        limit(Math.max(maxRows, 300))
      );
      const snap = await getDocs(q);
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as unknown as T)
        .filter((row) => row.userId !== '1942' && row.nickname !== 'ผู้ดูแลระบบ');
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
      );
      return items.slice(0, maxRows);
    } catch (error) {
      handleFirestoreError(error, OperationType.LIST, colName);
    }
  };

  const [wakeups, supplies, healths, attendances, leaves] = await Promise.all([
    safeLoad<MorningCheckinRecord>('morning_checkins'),
    safeLoad<SupplyRequestRecord>('supply_requests'),
    safeLoad<HealthLogRecord>('health_logs'),
    safeLoad<StaffAttendanceRecord>('staff_attendance'),
    safeLoad<StaffLeaveRecord>('staff_leaves'),
  ]);

  return { wakeups, supplies, healths, attendances, leaves };
}

// --- Real-time Firestore Subscriptions (onSnapshot) ---
export function subscribeSystemConfig(
  onData: (cfg: SystemConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'system_settings/config';
  return onSnapshot(
    doc(db, 'system_settings', 'config'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_SYSTEM_CONFIG);
        return;
      }
      const data = snap.data() as Partial<SystemConfig>;
      onData({
        allowWakeupDaily: Boolean(data.allowWakeupDaily),
        wakeupAllowPhoto:
          data.wakeupAllowPhoto !== undefined ? Boolean(data.wakeupAllowPhoto) : true,
        wakeupAllowPin:
          data.wakeupAllowPin !== undefined ? Boolean(data.wakeupAllowPin) : true,
        enableShopping:
          data.enableShopping !== undefined ? Boolean(data.enableShopping) : true,
        enableHealth:
          data.enableHealth !== undefined ? Boolean(data.enableHealth) : true,
        updatedByPin: data.updatedByPin,
        updatedAt: data.updatedAt,
      });
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.GET, path));
    }
  );
}

export function subscribeSystemThemeAssets(
  onData: (assets: SystemThemeAssets) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'system_settings/theme_assets';
  return onSnapshot(
    doc(db, 'system_settings', 'theme_assets'),
    (snap) => {
      if (!snap.exists()) {
        onData({
          menuGridImage: '',
          registerBannerImage: '',
          themeLabel: 'ค่าเริ่มต้น',
        });
        return;
      }
      const data = snap.data() as Partial<SystemThemeAssets>;
      onData({
        menuGridImage:
          typeof data.menuGridImage === 'string' ? data.menuGridImage : '',
        registerBannerImage:
          typeof data.registerBannerImage === 'string'
            ? data.registerBannerImage
            : '',
        themeLabel:
          typeof data.themeLabel === 'string' ? data.themeLabel : 'ค่าเริ่มต้น',
      });
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.GET, path));
    }
  );
}

export function subscribeRosterMode(
  onData: (mode: RosterModeConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'system_settings/roster_mode';
  return onSnapshot(
    doc(db, 'system_settings', 'roster_mode'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_ROSTER_MODE);
        return;
      }
      const data = snap.data() as Partial<RosterModeConfig>;
      onData({
        schoolMode:
          data.schoolMode === 'school_holiday' ? 'school_holiday' : 'normal',
        weekendSchool: Boolean(data.weekendSchool),
        clearedLateKeys: Array.isArray(data.clearedLateKeys)
          ? data.clearedLateKeys.filter((k): k is string => typeof k === 'string')
          : [],
        updatedByPin: data.updatedByPin,
        updatedAt: data.updatedAt,
      });
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.GET, path));
    }
  );
}

export function subscribeDriverStatus(
  onData: (status: DriverStatusConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'system_settings/driver_status';
  return onSnapshot(
    doc(db, 'system_settings', 'driver_status'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_DRIVER_STATUS);
        return;
      }
      const data = snap.data() as Partial<DriverStatusConfig>;
      onData({
        kookStatus: data.kookStatus || 'at_foundation',
        kookNote: typeof data.kookNote === 'string' ? data.kookNote : '',
        kookStartedAt:
          typeof data.kookStartedAt === 'string' ? data.kookStartedAt : '',
        kookStartedAtMs:
          typeof data.kookStartedAtMs === 'number' ? data.kookStartedAtMs : 0,
        kookDateKey:
          typeof data.kookDateKey === 'string' ? data.kookDateKey : '',
        kikStatus: data.kikStatus || 'at_foundation',
        kikNote: typeof data.kikNote === 'string' ? data.kikNote : '',
        kikStartedAt:
          typeof data.kikStartedAt === 'string' ? data.kikStartedAt : '',
        kikStartedAtMs:
          typeof data.kikStartedAtMs === 'number' ? data.kikStartedAtMs : 0,
        kikDateKey: typeof data.kikDateKey === 'string' ? data.kikDateKey : '',
        updatedByPin: data.updatedByPin,
        updatedAt: data.updatedAt ?? null,
      });
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.GET, path));
    }
  );
}

export function subscribeWeatherPin(
  onData: (pin: WeatherPinConfig | null) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'weather_pin/current';
  return onSnapshot(
    doc(db, 'weather_pin', 'current'),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as Partial<WeatherPinConfig>;
      onData({
        weather: data.weather || 'clear',
        tempC: typeof data.tempC === 'number' ? data.tempC : 30,
        source: data.source === 'manual' ? 'manual' : 'auto',
        pinnedByName:
          typeof data.pinnedByName === 'string'
            ? data.pinnedByName
            : 'ระบบอัตโนมัติ',
        updatedByPin: data.updatedByPin,
        updatedAt: data.updatedAt ?? null,
      });
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.GET, path));
    }
  );
}

export function subscribeDriverWeatherAssets(
  onData: (assets: DriverWeatherAssetsMap) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'driver_weather_assets';
  const q = query(
    collection(db, colName),
    where('slotId', 'in', DRIVER_WEATHER_SLOTS),
    limit(16)
  );
  return onSnapshot(
    q,
    (snap) => {
      const map: DriverWeatherAssetsMap = {};
      snap.docs.forEach((d) => {
        const data = d.data() as { slotId?: DriverWeatherSlotId; imageDataUrl?: string };
        const slotId = data.slotId || (d.id as DriverWeatherSlotId);
        if (data.imageDataUrl && DRIVER_WEATHER_SLOTS.includes(slotId)) {
          map[slotId] = data.imageDataUrl;
        }
      });
      onData(map);
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeDriverUnavailability(
  onData: (records: DriverUnavailabilityRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'driver_unavailability';
  const q = query(
    collection(db, colName),
    where('staffKey', 'in', ['kook', 'kik']),
    limit(250)
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(
        snap.docs.map(
          (d) =>
            ({
              id: d.id,
              ...(d.data() as Omit<DriverUnavailabilityRecord, 'id'>),
            })
        )
      );
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeOtLogs(
  maxRows: number,
  onData: (logs: OtLogRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'ot_logs';
  const q = query(
    collection(db, colName),
    where('staffKey', 'in', ['kook', 'kik']),
    limit(Math.max(maxRows, 300))
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<OtLogRecord, 'id'>) })
      );
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt, b.startedAtMs || 0) -
          getCreatedAtSortScore(a.createdAt, a.startedAtMs || 0)
      );
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeOtRedemptions(
  maxRows: number,
  onData: (items: OtRedemptionRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'ot_redemptions';
  const q = query(
    collection(db, colName),
    where('staffKey', 'in', ['kook', 'kik']),
    limit(Math.max(maxRows, 250))
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<OtRedemptionRecord, 'id'>) })
      );
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
      );
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeDriverLogs(
  maxRows: number,
  onData: (items: DriverLogRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'driver_logs';
  const q = query(
    collection(db, colName),
    where('staffKey', 'in', ['kook', 'kik']),
    limit(Math.max(maxRows, 250))
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<DriverLogRecord, 'id'>) })
      );
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
      );
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeStaffAttendanceHistory(
  maxRows: number,
  onData: (items: StaffAttendanceRecord[]) => void,
  onError?: (err: Error) => void,
  excludeMasterAdmin = false
): Unsubscribe {
  const colName = 'staff_attendance';
  const q = query(
    collection(db, colName),
    where('userId', '>=', '0000'),
    where('userId', '<=', '9999'),
    limit(Math.max(maxRows, 300))
  );
  return onSnapshot(
    q,
    (snap) => {
      let items = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<StaffAttendanceRecord, 'id'>) })
      );
      if (excludeMasterAdmin) {
        items = items.filter(
          (r) => r.userId !== '1942' && r.nickname !== 'ผู้ดูแลระบบ'
        );
      }
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
      );
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeAllStaffLeaves(
  maxRows: number,
  onData: (items: StaffLeaveRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'staff_leaves';
  const q = query(
    collection(db, colName),
    where('userId', '>=', '0000'),
    where('userId', '<=', '9999'),
    limit(Math.max(maxRows, 300))
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<StaffLeaveRecord, 'id'>) }))
        .filter((r) => r.userId !== '1942' && r.nickname !== 'ผู้ดูแลระบบ');
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
      );
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeUserSupplyRequests(
  pin: string,
  onData: (items: SupplyRequestRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'supply_requests';
  const q = query(
    collection(db, colName),
    where('userId', '==', pin),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<SupplyRequestRecord, 'id'>) })
      );
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
      );
      onData(items);
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeUserHealthLogs(
  pin: string,
  onData: (items: HealthLogRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'health_logs';
  const q = query(
    collection(db, colName),
    where('userId', '==', pin),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<HealthLogRecord, 'id'>) })
      );
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
      );
      onData(items);
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeMorningCheckins(
  maxRows: number,
  onData: (items: MorningCheckinRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'morning_checkins';
  const q = query(
    collection(db, colName),
    where('userId', '>=', '0000'),
    where('userId', '<=', '9999'),
    limit(Math.max(maxRows, 300))
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map(
          (d) =>
            ({ id: d.id, ...(d.data() as Omit<MorningCheckinRecord, 'id'>) })
        )
        .filter((r) => r.userId !== '1942' && r.nickname !== 'ผู้ดูแลระบบ');
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
      );
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeAllSupplies(
  maxRows: number,
  onData: (items: SupplyRequestRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'supply_requests';
  const q = query(
    collection(db, colName),
    where('userId', '>=', '0000'),
    where('userId', '<=', '9999'),
    limit(Math.max(maxRows, 300))
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map(
          (d) =>
            ({ id: d.id, ...(d.data() as Omit<SupplyRequestRecord, 'id'>) })
        )
        .filter((r) => r.userId !== '1942' && r.nickname !== 'ผู้ดูแลระบบ');
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
      );
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export function subscribeAllHealthLogs(
  maxRows: number,
  onData: (items: HealthLogRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'health_logs';
  const q = query(
    collection(db, colName),
    where('userId', '>=', '0000'),
    where('userId', '<=', '9999'),
    limit(Math.max(maxRows, 300))
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<HealthLogRecord, 'id'>) }))
        .filter((r) => r.userId !== '1942' && r.nickname !== 'ผู้ดูแลระบบ');
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt) - getCreatedAtSortScore(a.createdAt)
      );
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

// --- Manager / Admin Delete, Penalty-Clear & Reset Operations ---
async function deleteAllDocsInCollection(
  colName: string,
  maxDelete = 300
): Promise<number> {
  try {
    const q = query(collection(db, colName), limit(maxDelete));
    const snap = await getDocs(q);
    let count = 0;
    for (const d of snap.docs) {
      await deleteDoc(doc(db, colName, d.id));
      count += 1;
    }
    return count;
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, colName);
  }
}

export async function deleteMorningCheckin(id: string): Promise<void> {
  const path = `morning_checkins/${id}`;
  try {
    await deleteDoc(doc(db, 'morning_checkins', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllMorningCheckins(): Promise<number> {
  return deleteAllDocsInCollection('morning_checkins');
}

export async function deleteSupplyRequest(id: string): Promise<void> {
  const path = `supply_requests/${id}`;
  try {
    await deleteDoc(doc(db, 'supply_requests', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllSupplyRequests(): Promise<number> {
  return deleteAllDocsInCollection('supply_requests');
}

export async function deleteHealthLog(id: string): Promise<void> {
  const path = `health_logs/${id}`;
  try {
    await deleteDoc(doc(db, 'health_logs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllHealthLogs(): Promise<number> {
  return deleteAllDocsInCollection('health_logs');
}

export async function deleteStaffAttendance(id: string): Promise<void> {
  const path = `staff_attendance/${id}`;
  try {
    await deleteDoc(doc(db, 'staff_attendance', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllStaffAttendance(): Promise<number> {
  return deleteAllDocsInCollection('staff_attendance');
}

export async function deleteStaffLeaveRecord(
  leave: StaffLeaveRecord,
  managerPin: string
): Promise<void> {
  const path = `staff_leaves/${leave.id}`;
  try {
    if (isAutoLateDeductionLeave(leave)) {
      const sk = resolveLeaveStaffKey(leave);
      const cleanDate = (leave.leaveDate || '').slice(0, 10);
      if (sk && cleanDate) {
        await markLatePenaltyKeysCleared([`${sk}_${cleanDate}`], managerPin);
      }
    }
    await deleteDoc(doc(db, 'staff_leaves', leave.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllStaffLeaves(
  leavesToClear: StaffLeaveRecord[],
  managerPin: string
): Promise<number> {
  const lateKeys: string[] = [];
  for (const lv of leavesToClear) {
    if (isAutoLateDeductionLeave(lv)) {
      const sk = resolveLeaveStaffKey(lv);
      const cleanDate = (lv.leaveDate || '').slice(0, 10);
      if (sk && cleanDate) {
        lateKeys.push(`${sk}_${cleanDate}`);
      }
    }
  }
  if (lateKeys.length > 0) {
    await markLatePenaltyKeysCleared(lateKeys, managerPin);
  }
  return deleteAllDocsInCollection('staff_leaves');
}

export async function deleteDriverLog(id: string): Promise<void> {
  const path = `driver_logs/${id}`;
  try {
    await deleteDoc(doc(db, 'driver_logs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllDriverLogs(): Promise<number> {
  return deleteAllDocsInCollection('driver_logs');
}

export async function deleteOtRedemption(id: string): Promise<void> {
  const path = `ot_redemptions/${id}`;
  try {
    await deleteDoc(doc(db, 'ot_redemptions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearAllOtRedemptions(): Promise<number> {
  return deleteAllDocsInCollection('ot_redemptions');
}

export async function clearAllOtLogs(): Promise<number> {
  return deleteAllDocsInCollection('ot_logs');
}

export async function clearAllDriverUnavailability(): Promise<number> {
  return deleteAllDocsInCollection('driver_unavailability');
}

export async function resetDriverStatusToDefault(pin: string): Promise<void> {
  await saveDriverStatus(DEFAULT_DRIVER_STATUS, pin);
}

export async function resetWeatherPinToAuto(pin: string): Promise<void> {
  await saveWeatherPin({
    weather: 'clear',
    tempC: 30,
    source: 'auto',
    pinnedByName: 'ระบบอัตโนมัติ (รีเซ็ต)',
    updatedByPin: pin,
  });
}

// --- Routine Command & Penalty System ---
function normalizeRoutineConfig(
  raw?: Partial<RoutineSystemConfig> | null
): RoutineSystemConfig {
  if (!raw) return DEFAULT_ROUTINE_CONFIG;
  const instantTapDefaultApplied = Boolean(raw.instantTapDefaultApplied);
  const wakeupMovedToWakeupModeApplied = Boolean(
    raw.wakeupMovedToWakeupModeApplied
  );
  const showWindow5MinApplied = Boolean(raw.showWindow5MinApplied);
  const kidQrPrimaryEnabled =
    raw.kidQrPrimaryEnabled !== undefined
      ? Boolean(raw.kidQrPrimaryEnabled)
      : true;
  const kidQrBackupEnabled =
    raw.kidQrBackupEnabled !== undefined
      ? Boolean(raw.kidQrBackupEnabled)
      : false;
  const activeMode: RoutineMode =
    raw.activeMode === 'holiday' ||
    raw.activeMode === 'weekend' ||
    raw.activeMode === 'wakeup'
      ? raw.activeMode
      : 'school';
  const buttons: RoutineButtonConfig[] =
    Array.isArray(raw.buttons) && raw.buttons.length > 0
      ? raw.buttons.map((b, idx) => {
          const btnId = String(b.id || `btn_${idx + 1}`);
          const btnTitle = String(b.title || 'ปุ่มคำสั่ง');
          const rawMode =
            b.mode === 'holiday' ||
            b.mode === 'weekend' ||
            b.mode === 'wakeup' ||
            b.mode === 'suea_special'
              ? b.mode
              : 'school';
          const isWakeupRoutineButton =
            btnId === 'holiday_sunday_wakeup' ||
            (!b.isSueaOnly && btnTitle.trim() === 'เช็คอินตื่นนอน');
          const resolvedMode: RoutineButtonConfig['mode'] =
            !wakeupMovedToWakeupModeApplied &&
            isWakeupRoutineButton &&
            rawMode !== 'suea_special'
              ? 'wakeup'
              : btnId === 'holiday_sunday_wakeup' && rawMode === 'holiday'
              ? 'wakeup'
              : rawMode;
          return {
            id: btnId,
            mode: resolvedMode,
            period: String(b.period || 'เช้า'),
            emoji: String(b.emoji || '🐾'),
            title: btnTitle,
            ruleStart: String(b.ruleStart || '08:00'),
            ruleEnd: String(b.ruleEnd || '08:20'),
            lateStart: b.lateStart ? String(b.lateStart) : undefined,
            showStart: String(b.showStart || '07:55'),
            showEnd: String(b.showEnd || '08:25'),
            daysOfWeek: Array.isArray(b.daysOfWeek) ? b.daysOfWeek : undefined,
            memberPins: Array.isArray(b.memberPins) ? b.memberPins : [],
            selectionMode:
              b.selectionMode === 'custom_selectable'
                ? 'custom_selectable'
                : 'fixed_list',
            isSueaOnly: Boolean(b.isSueaOnly),
            verificationMethod: instantTapDefaultApplied
              ? b.verificationMethod || 'instant_tap'
              : 'instant_tap',
            anonymousCode: b.anonymousCode ? String(b.anonymousCode) : '1234',
            penaltyType: b.penaltyType || 'fine',
            finePerMinute: Number(b.finePerMinute) || 0,
            maxFineBaht: Number(b.maxFineBaht) || 0,
            enabled: b.enabled !== undefined ? Boolean(b.enabled) : true,
            sortOrder: Number(b.sortOrder) || idx + 1,
          };
        })
      : DEFAULT_ROUTINE_BUTTONS;

  return {
    activeMode,
    buttons,
    lastAutoCleanupCycleKey: raw.lastAutoCleanupCycleKey || '',
    lastFridaySummaryCycleKey: raw.lastFridaySummaryCycleKey || '',
    instantTapDefaultApplied,
    wakeupMovedToWakeupModeApplied,
    showWindow5MinApplied,
    kidQrPrimaryEnabled,
    kidQrBackupEnabled,
    updatedByPin: raw.updatedByPin,
    updatedAt: raw.updatedAt,
  };
}

export async function fetchRoutineConfig(): Promise<RoutineSystemConfig> {
  const path = 'system_settings/routine_config';
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'routine_config'));
    if (!snap.exists()) return DEFAULT_ROUTINE_CONFIG;
    return normalizeRoutineConfig(snap.data() as Partial<RoutineSystemConfig>);
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function saveRoutineConfig(
  config: RoutineSystemConfig,
  staffPin: string
): Promise<void> {
  const path = 'system_settings/routine_config';
  try {
    const sanitizedButtons = config.buttons.slice(0, 40).map((b, idx) => {
      const clean: Record<string, unknown> = {
        id: String(b.id || `btn_${Date.now()}_${idx}`),
        mode: b.mode,
        period: b.period.slice(0, 40),
        emoji: b.emoji.slice(0, 12),
        title: b.title.slice(0, 100),
        ruleStart: b.ruleStart,
        ruleEnd: b.ruleEnd,
        showStart: b.showStart,
        showEnd: b.showEnd,
        memberPins: b.memberPins.slice(0, 25),
        selectionMode: b.selectionMode,
        isSueaOnly: Boolean(b.isSueaOnly),
        verificationMethod: b.verificationMethod,
        anonymousCode: String(b.anonymousCode || '1234').slice(0, 12),
        penaltyType: b.penaltyType,
        finePerMinute: Math.max(0, Number(b.finePerMinute) || 0),
        maxFineBaht: Math.max(0, Number(b.maxFineBaht) || 0),
        enabled: Boolean(b.enabled),
        sortOrder: Number(b.sortOrder) || idx + 1,
      };
      if (b.lateStart) clean.lateStart = b.lateStart;
      if (b.daysOfWeek && b.daysOfWeek.length > 0) {
        clean.daysOfWeek = b.daysOfWeek.slice(0, 7);
      }
      return clean;
    });

    await setDoc(doc(db, 'system_settings', 'routine_config'), {
      activeMode: config.activeMode,
      buttons: sanitizedButtons,
      lastAutoCleanupCycleKey: (config.lastAutoCleanupCycleKey || '').slice(0, 20),
      lastFridaySummaryCycleKey: (config.lastFridaySummaryCycleKey || '').slice(0, 20),
      instantTapDefaultApplied:
        config.instantTapDefaultApplied !== undefined
          ? Boolean(config.instantTapDefaultApplied)
          : true,
      showWindow5MinApplied:
        config.showWindow5MinApplied !== undefined
          ? Boolean(config.showWindow5MinApplied)
          : true,
      kidQrPrimaryEnabled:
        config.kidQrPrimaryEnabled !== undefined
          ? Boolean(config.kidQrPrimaryEnabled)
          : true,
      kidQrBackupEnabled:
        config.kidQrBackupEnabled !== undefined
          ? Boolean(config.kidQrBackupEnabled)
          : false,
      updatedByPin: staffPin,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function switchRoutineModeInstant(
  nextMode: RoutineMode,
  currentConfig: RoutineSystemConfig
): Promise<void> {
  const path = 'system_settings/routine_config';
  try {
    const docRef = doc(db, 'system_settings', 'routine_config');
    const snap = await getDoc(docRef);
    if (snap.exists()) {
      await updateDoc(docRef, {
        activeMode: nextMode,
        updatedAt: serverTimestamp(),
      });
    } else {
      await saveRoutineConfig(
        {
          ...currentConfig,
          activeMode: nextMode,
        },
        'quick_mode'
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeRoutineConfig(
  onData: (cfg: RoutineSystemConfig) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'system_settings/routine_config';
  return onSnapshot(
    doc(db, 'system_settings', 'routine_config'),
    (snap) => {
      if (!snap.exists()) {
        onData(DEFAULT_ROUTINE_CONFIG);
        return;
      }
      onData(normalizeRoutineConfig(snap.data() as Partial<RoutineSystemConfig>));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.GET, path));
    }
  );
}

export async function submitRoutineLog(params: {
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
  note?: string;
}): Promise<string> {
  const colName = 'routine_logs';
  try {
    const payload: Record<string, unknown> = {
      weekCycleKey: params.weekCycleKey,
      dateKey: params.dateKey,
      buttonId: params.buttonId.slice(0, 80),
      buttonTitle: params.buttonTitle.slice(0, 120),
      mode: params.mode.slice(0, 30),
      userId: params.userId,
      nickname: params.nickname.slice(0, 60),
      verifiedByMethod: params.verifiedByMethod,
      pressedAtMs: params.pressedAtMs,
      isLate: Boolean(params.isLate),
      lateMinutes: Math.max(0, Math.min(1440, Math.round(params.lateMinutes))),
      penaltyType: params.penaltyType,
      penaltyLabel: params.penaltyLabel.slice(0, 120),
      fineBaht: Math.max(0, Math.min(10000, Math.round(params.fineBaht))),
      note: (params.note || '').slice(0, 300),
      createdAt: serverTimestamp(),
    };
    if (params.photoDataUrl) {
      payload.photoDataUrl = params.photoDataUrl;
    }
    const ref = await addDoc(collection(db, colName), payload);
    return ref.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, colName);
  }
}

export function subscribeRoutineLogs(
  maxRows: number,
  onData: (items: RoutineLogRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'routine_logs';
  const q = query(
    collection(db, colName),
    where('userId', '>=', '0000'),
    where('userId', '<=', '9999'),
    limit(Math.max(maxRows, 400))
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<RoutineLogRecord, 'id'>) })
      );
      items.sort(
        (a, b) =>
          getCreatedAtSortScore(b.createdAt, b.pressedAtMs || 0) -
          getCreatedAtSortScore(a.createdAt, a.pressedAtMs || 0)
      );
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export async function deleteRoutineLog(id: string): Promise<void> {
  const path = `routine_logs/${id}`;
  try {
    await deleteDoc(doc(db, 'routine_logs', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function submitRoutineUnlock(params: {
  weekCycleKey: string;
  dateKey: string;
  buttonId: string;
  unlockedByPin: string;
  unlockedByName: string;
}): Promise<string> {
  const docId = `${params.dateKey}_${params.buttonId}`.slice(0, 120);
  const path = `routine_unlocks/${docId}`;
  try {
    await setDoc(doc(db, 'routine_unlocks', docId), {
      weekCycleKey: params.weekCycleKey,
      dateKey: params.dateKey,
      buttonId: params.buttonId.slice(0, 80),
      unlockedByPin: params.unlockedByPin,
      unlockedByName: params.unlockedByName.slice(0, 60),
      unlockedAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeRoutineUnlocks(
  onData: (items: RoutineUnlockRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'routine_unlocks';
  const q = query(
    collection(db, colName),
    where('dateKey', '>=', '2000-01-01'),
    where('dateKey', '<=', '2099-12-31'),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(
        (d) => ({ id: d.id, ...(d.data() as Omit<RoutineUnlockRecord, 'id'>) })
      );
      onData(items);
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export async function saveRoutineWeeklySummary(params: {
  weekKey: string;
  generatedBy: string;
  logs: RoutineLogRecord[];
}): Promise<void> {
  const path = `routine_weekly_summaries/${params.weekKey}`;
  try {
    const items = buildWeeklySummaryItems(params.logs, params.weekKey);
    await setDoc(
      doc(db, 'routine_weekly_summaries', params.weekKey),
      {
        weekKey: params.weekKey,
        periodLabel: formatWeekCyclePeriodLabel(params.weekKey),
        generatedAtMs: Date.now(),
        generatedBy: params.generatedBy.slice(0, 60),
        items,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeRoutineWeeklySummaries(
  maxRows: number,
  onData: (items: RoutineWeeklySummaryRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'routine_weekly_summaries';
  const q = query(
    collection(db, colName),
    where('weekKey', '>=', '2000-01-01'),
    where('weekKey', '<=', '2099-12-31'),
    limit(Math.max(maxRows, 30))
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(
        (d) =>
          ({
            id: d.id,
            ...(d.data() as Omit<RoutineWeeklySummaryRecord, 'id'>),
          })
      );
      items.sort((a, b) => b.weekKey.localeCompare(a.weekKey));
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export async function clearOldRoutineLogsAndUnlocks(options?: {
  beforeOrEqualWeekKey?: string;
  onlyBeforeWeekKey?: string;
}): Promise<{ logsDeleted: number; unlocksDeleted: number }> {
  let logsDeleted = 0;
  let unlocksDeleted = 0;
  try {
    const logsSnap = await getDocs(
      query(
        collection(db, 'routine_logs'),
        where('userId', '>=', '0000'),
        where('userId', '<=', '9999'),
        limit(400)
      )
    );
    for (const d of logsSnap.docs) {
      const data = d.data() as Partial<RoutineLogRecord>;
      const wk = data.weekCycleKey || '';
      const shouldDelete = options?.onlyBeforeWeekKey
        ? wk < options.onlyBeforeWeekKey
        : options?.beforeOrEqualWeekKey
        ? wk <= options.beforeOrEqualWeekKey
        : true;
      if (shouldDelete) {
        await deleteDoc(doc(db, 'routine_logs', d.id));
        logsDeleted += 1;
      }
    }

    const unlocksSnap = await getDocs(
      query(
        collection(db, 'routine_unlocks'),
        where('dateKey', '>=', '2000-01-01'),
        where('dateKey', '<=', '2099-12-31'),
        limit(300)
      )
    );
    for (const d of unlocksSnap.docs) {
      const data = d.data() as Partial<RoutineUnlockRecord>;
      const wk = data.weekCycleKey || '';
      const shouldDelete = options?.onlyBeforeWeekKey
        ? wk < options.onlyBeforeWeekKey
        : options?.beforeOrEqualWeekKey
        ? wk <= options.beforeOrEqualWeekKey
        : true;
      if (shouldDelete) {
        await deleteDoc(doc(db, 'routine_unlocks', d.id));
        unlocksDeleted += 1;
      }
    }

    return { logsDeleted, unlocksDeleted };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'routine_logs');
  }
}

/**
 * Automated Lifecycle Runner:
 * 1) Friday >= 22:45 (or Saturday): Finalize & archive Friday penalty summary to Manager Page (`routine_weekly_summaries`).
 * 2) Saturday < 12:00 noon (or leftover logs from previous weeks on Sunday+): Auto-clear non-summary `routine_logs` and `routine_unlocks` while preserving all Manager summaries.
 */
export async function runRoutineLifecycleCheck(params: {
  now: Date;
  logs: RoutineLogRecord[];
  summaries: RoutineWeeklySummaryRecord[];
}): Promise<{ summarySavedWeek?: string; cleanedCount?: number }> {
  const { now, logs, summaries } = params;
  const currentWeekKey = getWeekCycleKey(now);
  const existingKeys = new Set(summaries.map((s) => s.weekKey));
  let summarySavedWeek: string | undefined;
  let cleanedCount = 0;

  // 1. Archive any older week that still has logs before clearing
  const olderWeekKeys = Array.from(
    new Set(logs.map((l) => l.weekCycleKey).filter((wk) => wk && wk < currentWeekKey))
  );
  for (const wk of olderWeekKeys) {
    if (!existingKeys.has(wk)) {
      await saveRoutineWeeklySummary({
        weekKey: wk,
        generatedBy: 'ระบบสรุปอัตโนมัติ (ศุกร์ 22:45 น.)',
        logs,
      });
      summarySavedWeek = wk;
      existingKeys.add(wk);
    }
  }

  // 2. Friday 22:45 summary for current week
  if (isFridaySummaryWindowReached(now)) {
    const currentLogsCount = logs.filter((l) => l.weekCycleKey === currentWeekKey).length;
    if (!existingKeys.has(currentWeekKey) || currentLogsCount > 0) {
      const existing = summaries.find((s) => s.weekKey === currentWeekKey);
      const totalLoggedInSummary = existing
        ? existing.items.reduce((acc, i) => acc + i.totalCheckins, 0)
        : -1;
      if (!existing || totalLoggedInSummary !== currentLogsCount) {
        await saveRoutineWeeklySummary({
          weekKey: currentWeekKey,
          generatedBy: 'ระบบสรุปอัตโนมัติ (ศุกร์ 22:45 น.)',
          logs,
        });
        summarySavedWeek = currentWeekKey;
      }
    }
  }

  // 3. Saturday before 12:00 noon: auto-cleanup non-summary logs & unlocks for this week (after Friday summary is saved!)
  if (isSaturdayPreNoonCleanupWindow(now)) {
    const hasCurrentOrOlderLogs = logs.some((l) => l.weekCycleKey <= currentWeekKey);
    if (hasCurrentOrOlderLogs) {
      const res = await clearOldRoutineLogsAndUnlocks({
        beforeOrEqualWeekKey: currentWeekKey,
      });
      cleanedCount += res.logsDeleted + res.unlocksDeleted;
    }
  } else if (now.getDay() !== 6) {
    // On Sunday–Friday, ensure any logs from older cycles (before currentWeekKey) are cleaned up
    const prevKey = getPreviousWeekCycleKey(now);
    const hasStale = logs.some((l) => l.weekCycleKey <= prevKey);
    if (hasStale) {
      const res = await clearOldRoutineLogsAndUnlocks({
        onlyBeforeWeekKey: currentWeekKey,
      });
      cleanedCount += res.logsDeleted + res.unlocksDeleted;
    }
  }

  return { summarySavedWeek, cleanedCount };
}

// --- Hidden Prompt Vault (secret_prompt_vault) ---
const SECRET_VAULT_SCOPE = 'barnh_secret_92' as const;

function sanitizeVaultBlocks(blocks: VaultBlock[]): VaultBlock[] {
  const cleaned = blocks.slice(0, 40).map((b, idx) => ({
    id: (b.id || `blk_${idx}_${Date.now()}`).trim().slice(0, 64),
    type: b.type === 'code' ? ('code' as const) : ('prompt' as const),
    label: (b.label || '').trim().slice(0, 120),
    content: (b.content || '').slice(0, 100000),
  }));
  if (cleaned.length === 0) {
    cleaned.push({
      id: `blk_0_${Date.now()}`,
      type: 'prompt',
      label: 'Prompt #1',
      content: '',
    });
  }
  return cleaned;
}

function sanitizeVaultTags(tags: string[]): string[] {
  const unique = new Set<string>();
  for (const t of tags) {
    const clean = t.trim().slice(0, 40);
    if (clean) unique.add(clean);
    if (unique.size >= 10) break;
  }
  return Array.from(unique);
}

export function subscribeSecretPromptVault(
  maxRows: number,
  onData: (items: SecretPromptVaultRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'secret_prompt_vault';
  const q = query(
    collection(db, colName),
    where('vaultScope', '==', SECRET_VAULT_SCOPE),
    limit(Math.max(maxRows, 100))
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map(
        (d) =>
          ({
            id: d.id,
            ...(d.data() as Omit<SecretPromptVaultRecord, 'id'>),
          })
      );
      items.sort(
        (a, b) =>
          (b.updatedAtMs || getCreatedAtSortScore(b.updatedAt)) -
          (a.updatedAtMs || getCreatedAtSortScore(a.updatedAt))
      );
      onData(items.slice(0, maxRows));
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export async function createSecretPromptVaultEntry(params: {
  title: string;
  tags: string[];
  blocks: VaultBlock[];
}): Promise<string> {
  const path = 'secret_prompt_vault';
  const cleanTitle = params.title.trim().slice(0, 160);
  if (!cleanTitle) {
    throw new Error('กรุณาระบุชื่อหัวข้อโปรเจกต์');
  }
  const cleanBlocks = sanitizeVaultBlocks(params.blocks);
  const cleanTags = sanitizeVaultTags(params.tags);
  const nowMs = Date.now();
  try {
    const docRef = await addDoc(collection(db, path), {
      vaultScope: SECRET_VAULT_SCOPE,
      title: cleanTitle,
      tags: cleanTags,
      blocks: cleanBlocks,
      createdAtMs: nowMs,
      updatedAtMs: nowMs,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSecretPromptVaultEntry(params: {
  id: string;
  title: string;
  tags: string[];
  blocks: VaultBlock[];
}): Promise<void> {
  const path = `secret_prompt_vault/${params.id}`;
  const cleanTitle = params.title.trim().slice(0, 160);
  if (!cleanTitle) {
    throw new Error('กรุณาระบุชื่อหัวข้อโปรเจกต์');
  }
  const cleanBlocks = sanitizeVaultBlocks(params.blocks);
  const cleanTags = sanitizeVaultTags(params.tags);
  try {
    await updateDoc(doc(db, 'secret_prompt_vault', params.id), {
      title: cleanTitle,
      tags: cleanTags,
      blocks: cleanBlocks,
      updatedAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSecretPromptVaultEntry(id: string): Promise<void> {
  const path = `secret_prompt_vault/${id}`;
  try {
    await deleteDoc(doc(db, 'secret_prompt_vault', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- BARNHEM Gallery & Student Achievements ---
export const DEFAULT_GALLERY_CATEGORIES: Array<{
  id: string;
  name: string;
  order: number;
}> = [
  { id: 'cat_foundation', name: 'กิจกรรมในมูลนิธิ', order: 1 },
  { id: 'cat_school', name: 'กิจกรรมที่โรงเรียน', order: 2 },
];

export async function ensureDefaultGalleryCategories(): Promise<void> {
  const path = 'gallery_categories';
  try {
    const snap = await getDocs(
      query(
        collection(db, path),
        where('order', '>=', 0),
        limit(5)
      )
    );
    if (!snap.empty) return;
    await Promise.all(
      DEFAULT_GALLERY_CATEGORIES.map((cat) =>
        setDoc(doc(db, path, cat.id), {
          id: cat.id,
          name: cat.name,
          order: cat.order,
          createdAt: serverTimestamp(),
        })
      )
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeGalleryCategories(
  onData: (categories: GalleryCategory[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'gallery_categories';
  const q = query(
    collection(db, colName),
    where('order', '>=', 0),
    limit(50)
  );
  let seededChecked = false;
  return onSnapshot(
    q,
    (snap) => {
      if (snap.empty && !seededChecked) {
        seededChecked = true;
        void ensureDefaultGalleryCategories().catch((err) => {
          onError?.(err instanceof Error ? err : new Error('ไม่สามารถสร้างหัวข้อเริ่มต้นได้'));
        });
        return;
      }
      seededChecked = true;
      const list = snap.docs.map((d) => {
        const data = d.data() as Omit<GalleryCategory, 'id'> & { id?: string };
        return {
          ...data,
          id: data.id || d.id,
        };
      });
      list.sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
      onData(list);
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export async function createGalleryCategory(params: {
  name: string;
  order?: number;
}): Promise<string> {
  const path = 'gallery_categories';
  const cleanName = params.name.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('กรุณาระบุชื่อหัวข้อ');
  }
  try {
    const newRef = doc(collection(db, path));
    await setDoc(newRef, {
      id: newRef.id,
      name: cleanName,
      order: Math.max(0, Math.min(1000, Number(params.order) || 10)),
      createdAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGalleryCategory(params: {
  id: string;
  name: string;
  order?: number;
}): Promise<void> {
  const cleanName = params.name.trim().slice(0, 80);
  if (!cleanName) {
    throw new Error('กรุณาระบุชื่อหัวข้อ');
  }
  const path = `gallery_categories/${params.id}`;
  try {
    const payload: { name: string; order?: number } = { name: cleanName };
    if (params.order !== undefined) {
      payload.order = Math.max(0, Math.min(1000, Number(params.order) || 1));
    }
    await updateDoc(doc(db, 'gallery_categories', params.id), payload);

    // Sync categoryName across existing items in this category
    const itemSnap = await getDocs(
      query(
        collection(db, 'gallery_items'),
        where('likes', '>=', 0),
        limit(200)
      )
    );
    const matching = itemSnap.docs.filter(
      (d) => (d.data() as { categoryId?: string }).categoryId === params.id
    );
    await Promise.all(
      matching.map((d) => updateDoc(d.ref, { categoryName: cleanName }))
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGalleryCategory(categoryId: string): Promise<void> {
  const path = `gallery_categories/${categoryId}`;
  try {
    await deleteDoc(doc(db, 'gallery_categories', categoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function uploadGalleryImageToStorage(
  blob: Blob
): Promise<{ imageUrl: string; storagePath: string }> {
  const fileKey = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`;
  const storagePath = `barnhem_gallery/${fileKey}`;
  const storageRef = ref(storage, storagePath);
  await uploadBytes(storageRef, blob, {
    contentType: 'image/jpeg',
    cacheControl: 'public,max-age=31536000',
  });
  const imageUrl = await getDownloadURL(storageRef);
  return { imageUrl, storagePath };
}

async function deleteGalleryStorageFileSafely(storagePath?: string): Promise<void> {
  if (!storagePath || !storagePath.startsWith('barnhem_gallery/')) return;
  try {
    await deleteObject(ref(storage, storagePath));
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code !== 'storage/object-not-found') {
      console.warn('Could not delete gallery image from Storage:', err);
    }
  }
}

export function subscribeGalleryItems(
  onData: (items: GalleryItem[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'gallery_items';
  const q = query(
    collection(db, colName),
    where('likes', '>=', 0),
    limit(200)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data() as Omit<GalleryItem, 'id'> & { id?: string };
        return {
          ...data,
          id: data.id || d.id,
          likes: Number(data.likes) || 0,
          comments: Array.isArray(data.comments) ? data.comments : [],
        };
      });
      items.sort((a, b) => {
        const dateCmp = (b.activityDate || '').localeCompare(
          a.activityDate || ''
        );
        if (dateCmp !== 0) return dateCmp;
        return (
          getCreatedAtSortScore(b.createdAt) -
          getCreatedAtSortScore(a.createdAt)
        );
      });
      onData(items);
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export async function createGalleryItem(params: {
  categoryId: string;
  categoryName: string;
  title: string;
  kidsNames: string;
  activityDate: string;
  description: string;
  imageBlob: Blob;
}): Promise<string> {
  const path = 'gallery_items';
  const cleanTitle = params.title.trim().slice(0, 160);
  if (!cleanTitle) {
    throw new Error('กรุณากรอกชื่อกิจกรรมหรือเกียรติบัตร');
  }
  try {
    const { imageUrl, storagePath } = await uploadGalleryImageToStorage(
      params.imageBlob
    );
    const newRef = doc(collection(db, path));
    await setDoc(newRef, {
      id: newRef.id,
      categoryId: params.categoryId.trim().slice(0, 128),
      categoryName: params.categoryName.trim().slice(0, 80),
      title: cleanTitle,
      kidsNames: params.kidsNames.trim().slice(0, 200),
      activityDate: params.activityDate.trim().slice(0, 10),
      description: params.description.trim().slice(0, 1000),
      imageUrl,
      storagePath,
      likes: 0,
      comments: [],
      createdAt: serverTimestamp(),
    });
    return newRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateGalleryItem(params: {
  id: string;
  categoryId: string;
  categoryName: string;
  title: string;
  kidsNames: string;
  activityDate: string;
  description: string;
  currentImageUrl: string;
  currentStoragePath: string;
  newImageBlob?: Blob | null;
}): Promise<void> {
  const path = `gallery_items/${params.id}`;
  const cleanTitle = params.title.trim().slice(0, 160);
  if (!cleanTitle) {
    throw new Error('กรุณากรอกชื่อกิจกรรมหรือเกียรติบัตร');
  }
  try {
    let imageUrl = params.currentImageUrl;
    let storagePath = params.currentStoragePath;
    if (params.newImageBlob) {
      const uploaded = await uploadGalleryImageToStorage(params.newImageBlob);
      imageUrl = uploaded.imageUrl;
      storagePath = uploaded.storagePath;
      if (params.currentStoragePath && params.currentStoragePath !== storagePath) {
        await deleteGalleryStorageFileSafely(params.currentStoragePath);
      }
    }
    await updateDoc(doc(db, 'gallery_items', params.id), {
      categoryId: params.categoryId.trim().slice(0, 128),
      categoryName: params.categoryName.trim().slice(0, 80),
      title: cleanTitle,
      kidsNames: params.kidsNames.trim().slice(0, 200),
      activityDate: params.activityDate.trim().slice(0, 10),
      description: params.description.trim().slice(0, 1000),
      imageUrl,
      storagePath,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteGalleryItem(item: {
  id: string;
  storagePath?: string;
}): Promise<void> {
  const path = `gallery_items/${item.id}`;
  try {
    await deleteGalleryStorageFileSafely(item.storagePath);
    await deleteDoc(doc(db, 'gallery_items', item.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function likeGalleryItem(itemId: string): Promise<void> {
  const path = `gallery_items/${itemId}`;
  try {
    await updateDoc(doc(db, 'gallery_items', itemId), {
      likes: increment(1),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function addGalleryComment(params: {
  itemId: string;
  text: string;
  authorName?: string;
}): Promise<void> {
  const cleanText = params.text.trim().slice(0, 400);
  if (!cleanText) {
    throw new Error('กรุณาพิมพ์คำชื่นชมก่อนส่งค่ะ');
  }
  const cleanAuthor = (params.authorName || '').trim().slice(0, 60);
  const path = `gallery_items/${params.itemId}`;
  const newComment: GalleryComment = {
    id: `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    text: cleanText,
    ...(cleanAuthor ? { authorName: cleanAuthor } : {}),
    createdAtMs: Date.now(),
  };
  try {
    await updateDoc(doc(db, 'gallery_items', params.itemId), {
      comments: arrayUnion(newComment),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- House Trash Duty Verification ---
export function subscribeTrashDutyLogs(
  onData: (items: TrashDutyLogRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const colName = 'trash_duty_logs';
  const q = query(
    collection(db, colName),
    where('week', '>=', 1),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => {
        const data = d.data() as Omit<TrashDutyLogRecord, 'id'> & { id?: string };
        return {
          ...data,
          id: data.id || d.id,
        };
      });
      onData(items);
    },
    (error) => {
      onError?.(formatFirestoreError(error, OperationType.LIST, colName));
    }
  );
}

export async function submitTrashDutyVerification(params: {
  id: string;
  zone: TrashDutyZone;
  week: number;
  dutyDay: TrashDutyDay;
  dutyDateKey: string;
  assigneeName: string;
  verifiedByPin: string;
  verifiedByName: string;
}): Promise<void> {
  const path = `trash_duty_logs/${params.id}`;
  try {
    const cleanPin = params.verifiedByPin.trim().slice(0, 4);
    const cleanVerifiedName = params.verifiedByName.trim().slice(0, 60);
    const cleanAssignee = params.assigneeName.trim().slice(0, 60);
    await setDoc(doc(db, 'trash_duty_logs', params.id), {
      id: params.id,
      zone: params.zone,
      week: Math.max(1, Math.min(16, Math.trunc(params.week))),
      dutyDay: params.dutyDay,
      dutyDateKey: params.dutyDateKey.trim().slice(0, 10),
      assigneeName: cleanAssignee,
      verifiedByPin: cleanPin,
      verifiedByName: cleanVerifiedName,
      verifiedAtMs: Date.now(),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteTrashDutyVerification(logId: string): Promise<void> {
  const path = `trash_duty_logs/${logId}`;
  try {
    await deleteDoc(doc(db, 'trash_duty_logs', logId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
