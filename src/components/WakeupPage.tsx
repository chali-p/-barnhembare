import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Delete,
  KeyRound,
  LogOut,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Sun,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  clearAllMorningCheckins,
  deleteMorningCheckin,
  getUserByPin,
  submitMorningCheckin,
  subscribeMorningCheckins,
} from '../firebase';
import {
  BUILT_IN_KIDS,
  BarnhemDirectoryUser,
  BarnhemUser,
  DeviceMode,
  MorningCheckinRecord,
  PIN_VERIFIED_WAKEUP_TOKEN,
  RoutineLogRecord,
  RoutineSystemConfig,
  SystemConfig,
  formatKidDisplayName,
  hasMobilePhone,
  isManagerUser,
} from '../types';
import {
  DEFAULT_ROUTINE_CONFIG,
  getMorningCheckinPinsForDate,
  getRoutineWakeupPinsForDate,
} from '../utils/routineEngine';
import {
  formatThaiDateTime,
  getTodayDateInput,
  isSundayWakeupWindowOpen,
  stampDiagonalWatermark,
} from '../utils/imageCompress';
import { BearAlertBox, BearAvatar, BearPawIcon } from './BearIcons';
import { CameraCapture } from './CameraCapture';
import { ConfirmActionModal, ConfirmActionState } from './ConfirmActionModal';

interface WakeupPageProps {
  user: BarnhemUser | null;
  deviceMode: DeviceMode;
  systemConfig: SystemConfig;
  routineConfig?: RoutineSystemConfig;
  routineLogs?: RoutineLogRecord[];
  morningCheckins?: MorningCheckinRecord[];
  onSuccess: (
    message: string,
    options?: { returnHome?: boolean; keepUser?: boolean }
  ) => void;
  onUserUpdated?: (updated: BarnhemUser) => void;
  onLogout?: () => void;
  onGoRegister?: () => void;
}

const MOBILE_KIDS: BarnhemDirectoryUser[] = BUILT_IN_KIDS.filter(
  (k) => k.hasMobile
);

export function WakeupPage({
  user,
  deviceMode,
  systemConfig,
  routineConfig = DEFAULT_ROUTINE_CONFIG,
  routineLogs = [],
  morningCheckins = [],
  onSuccess,
  onUserUpdated,
  onLogout,
  onGoRegister,
}: WakeupPageProps) {
  const allowPhotoConfig = systemConfig.wakeupAllowPhoto !== false;
  const allowPinConfig = systemConfig.wakeupAllowPin !== false;
  const allowPhoto = allowPhotoConfig || !allowPinConfig;
  const allowPin = allowPinConfig;

  const [mobileCheckinMethod, setMobileCheckinMethod] = useState<'pin' | 'photo'>(
    () => (allowPin ? 'pin' : 'photo')
  );

  useEffect(() => {
    if (!allowPin && allowPhoto) {
      setMobileCheckinMethod('photo');
    } else if (allowPin && !allowPhoto) {
      setMobileCheckinMethod('pin');
    }
  }, [allowPin, allowPhoto]);

  // Direct PIN mode for newly registered kids (not in built-in 15 kids list)
  const [directPinMode, setDirectPinMode] = useState(false);

  // Embedded PIN Pad state (used for verifying the selected kid's 4-digit PIN)
  const [pinInput, setPinInput] = useState('');
  const [pinChecking, setPinChecking] = useState(false);
  const [pinError, setPinError] = useState('');
  const [pinNotFound, setPinNotFound] = useState(false);
  const [pinShake, setPinShake] = useState(false);

  // Admin / Manager / Staff corner modal
  const [adminModalOpen, setAdminModalOpen] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [adminChecking, setAdminChecking] = useState(false);
  const [adminError, setAdminError] = useState('');
  const [adminShake, setAdminShake] = useState(false);

  const [rawPhotoDataUrl, setRawPhotoDataUrl] = useState('');
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [testUnlock, setTestUnlock] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [recentWakeups, setRecentWakeups] = useState<MorningCheckinRecord[]>([]);
  const [statusMsg, setStatusMsg] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState('');
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(
    null
  );
  const [confirmBusy, setConfirmBusy] = useState(false);

  const isMasterAdmin = Boolean(
    user && (user.isMasterAdmin || user.pin === '1942')
  );
  const isManager = Boolean(user && !isMasterAdmin && isManagerUser(user));
  const canManage = isMasterAdmin || isManager;

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const isWithinWindow = isSundayWakeupWindowOpen(now);
  const isUnlocked =
    isWithinWindow ||
    systemConfig.allowWakeupDaily ||
    (isMasterAdmin && testUnlock);

  useEffect(() => {
    if (!canManage && !isUnlocked) return;
    const unsub = subscribeMorningCheckins(
      60,
      (items) => setRecentWakeups(items),
      (err) => {
        if (canManage) {
          setErrorMsg(err.message || 'ไม่สามารถโหลดประวัติเช็กอินตื่นเช้าได้');
        }
      }
    );
    return unsub;
  }, [canManage, isUnlocked]);

  const todayDateStr = getTodayDateInput();
  const effectiveWakeups = useMemo(() => {
    const map = new Map<string, MorningCheckinRecord>();
    for (const row of morningCheckins) map.set(row.id, row);
    for (const row of recentWakeups) map.set(row.id, row);
    return Array.from(map.values());
  }, [morningCheckins, recentWakeups]);

  const todayMorningCheckedPins = useMemo(
    () => getMorningCheckinPinsForDate(effectiveWakeups, todayDateStr),
    [effectiveWakeups, todayDateStr]
  );

  const todayRoutineWakeupPins = useMemo(
    () => getRoutineWakeupPinsForDate(routineConfig, routineLogs, todayDateStr),
    [routineConfig, routineLogs, todayDateStr]
  );

  const todayCheckedInPins = useMemo(() => {
    const set = new Set<string>(todayMorningCheckedPins);
    for (const pin of todayRoutineWakeupPins) {
      set.add(pin);
    }
    return set;
  }, [todayMorningCheckedPins, todayRoutineWakeupPins]);

  // Selected kid default: logged-in mobile kid if matched, otherwise first mobile kid
  const [selectedKidPin, setSelectedKidPin] = useState<string>(() => {
    if (user?.role === 'kid') {
      const matched = MOBILE_KIDS.find((k) => k.pin === user.pin);
      if (matched) return matched.pin;
    }
    return MOBILE_KIDS[0]?.pin || '';
  });

  useEffect(() => {
    if (user?.role === 'kid') {
      const matched = MOBILE_KIDS.find((k) => k.pin === user.pin);
      if (matched) {
        setSelectedKidPin(matched.pin);
        setDirectPinMode(false);
      }
    }
  }, [user]);

  const isNonMobileLoggedKid = Boolean(
    user && user.role === 'kid' && !hasMobilePhone(user)
  );

  const isCustomLoggedMobileKid = Boolean(
    user &&
      user.role === 'kid' &&
      hasMobilePhone(user) &&
      !MOBILE_KIDS.some((k) => k.pin === user.pin)
  );

  const selectedBuiltInKid =
    MOBILE_KIDS.find((k) => k.pin === selectedKidPin) || MOBILE_KIDS[0];

  const activeKidProfile: {
    pin: string;
    nickname: string;
    hasMobile: boolean;
    position?: BarnhemUser['position'];
    displayName: string;
  } = isCustomLoggedMobileKid && user
    ? {
        pin: user.pin,
        nickname: user.nickname,
        hasMobile: true,
        position: user.position,
        displayName: formatKidDisplayName(user.nickname, user),
      }
    : {
        pin: selectedBuiltInKid.pin,
        nickname: selectedBuiltInKid.nickname,
        hasMobile: selectedBuiltInKid.hasMobile,
        position: selectedBuiltInKid.position,
        displayName: formatKidDisplayName(
          selectedBuiltInKid.nickname,
          selectedBuiltInKid
        ),
      };

  const activeKidAlreadyChecked = todayCheckedInPins.has(activeKidProfile.pin);
  const activeKidCheckedViaRoutine = todayRoutineWakeupPins.has(
    activeKidProfile.pin
  );

  // Mobile kids have 2 selectable modes (PIN & Photo).
  const canKidUsePhoto = activeKidProfile.hasMobile && allowPhoto;
  const canKidUsePin = allowPin || !allowPhoto;
  const effectiveMethod: 'pin' | 'photo' =
    canKidUsePin && canKidUsePhoto
      ? mobileCheckinMethod
      : canKidUsePhoto
      ? 'photo'
      : 'pin';

  const todayLabel = new Intl.DateTimeFormat('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);

  // --- Shared PIN Pad Error Helper ---
  const triggerPinError = (msg: string, isNotFound = false) => {
    setPinError(msg);
    setPinNotFound(isNotFound);
    setPinShake(true);
    window.setTimeout(() => {
      setPinShake(false);
      setPinInput('');
    }, 450);
  };

  // --- Submit PIN Check-in Core ---
  const submitPinCheckinForKid = async (target: {
    pin: string;
    nickname: string;
    displayName: string;
    hasMobile: boolean;
    position?: BarnhemUser['position'];
  }) => {
    if (todayCheckedInPins.has(target.pin)) {
      const viaRoutine = todayRoutineWakeupPins.has(target.pin);
      setErrorMsg(
        `"${target.displayName}" ยืนยันตัวตนไปแล้วว่าตื่นแล้ว (${
          viaRoutine
            ? 'ผ่านปุ่มคำสั่ง "เช็คอินตื่นนอน"'
            : 'ผ่านช่อง "เช็กอินตื่นเช้า"'
        }) ไม่สามารถทำรายการซ้ำได้ค่ะ`
      );
      setPinInput('');
      return;
    }

    const targetUser: BarnhemUser = {
      userId: target.pin,
      pin: target.pin,
      nickname: target.displayName,
      role: 'kid',
      position: target.position,
      hasMobile: target.hasMobile,
    };

    setSubmitting(true);
    setErrorMsg('');
    try {
      await submitMorningCheckin({
        user: targetUser,
        photoDataUrl: PIN_VERIFIED_WAKEUP_TOKEN,
        deviceMode,
        checkedInDate: getTodayDateInput(),
        note: note.trim() || 'เช็กอินด้วยรหัส PIN 4 หลัก',
      });
      setPinInput('');
      setNote('');
      onSuccess(
        `เช็กอินตื่นเช้าของ "${target.displayName}" เรียบร้อยแล้ว!`,
        {
          returnHome: user?.role === 'kid',
          keepUser: user?.role !== 'kid',
        }
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองอีกครั้ง'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // --- Embedded PIN Pad Verification ---
  const verifyEmbeddedPin = async (fullPin: string) => {
    if (!isUnlocked && !directPinMode) return;
    setPinChecking(true);
    setPinError('');
    setPinNotFound(false);

    try {
      if (directPinMode) {
        if (fullPin === '1942') {
          onUserUpdated?.({
            userId: '1942',
            nickname: 'ผู้ดูแลระบบ',
            role: 'staff',
            pin: '1942',
            isMasterAdmin: true,
          });
          setPinInput('');
          setDirectPinMode(false);
          return;
        }
        const found = await getUserByPin(fullPin);
        if (!found) {
          triggerPinError('ไม่พบรหัสนี้ กรุณากดลงทะเบียนใช้งานครั้งแรก', true);
          return;
        }
        if (found.role === 'kid' && !hasMobilePhone(found)) {
          triggerPinError(
            'ช่องเช็กอินตื่นเช้านี้เปิดเฉพาะน้องที่มีโทรศัพท์มือถือเท่านั้นค่ะ น้องที่ไม่มีมือถือสามารถกดชื่อเช็กอินที่ปุ่มคำสั่ง "เช็คอินตื่นนอน" หน้าหลักได้เลยนะคะ',
            false
          );
          return;
        }
        if (todayCheckedInPins.has(found.pin)) {
          const viaRoutine = todayRoutineWakeupPins.has(found.pin);
          const foundName = formatKidDisplayName(found.nickname, found);
          triggerPinError(
            `"${foundName}" ยืนยันตัวตนไปแล้วว่าตื่นแล้ว (${
              viaRoutine
                ? 'ผ่านปุ่มคำสั่ง "เช็คอินตื่นนอน"'
                : 'ผ่านช่อง "เช็กอินตื่นเช้า"'
            }) ไม่สามารถทำรายการซ้ำได้ค่ะ`,
            false
          );
          return;
        }
        onUserUpdated?.(found);
        setPinInput('');
        setDirectPinMode(false);
        const matched = MOBILE_KIDS.find((k) => k.pin === found.pin);
        if (matched) {
          setSelectedKidPin(matched.pin);
        }
        return;
      }

      // Selected Kid verification: PIN must match selected kid!
      if (fullPin !== activeKidProfile.pin) {
        triggerPinError(
          `รหัส PIN 4 หลักไม่ตรงกับชื่อ "${activeKidProfile.displayName}" กรุณาลองใหม่อีกครั้ง`,
          false
        );
        return;
      }

      // Optional Firestore sync for built-in user doc (never blocks check-in if offline)
      await getUserByPin(fullPin).catch(() => null);
      await submitPinCheckinForKid(activeKidProfile);
    } catch {
      triggerPinError('ไม่สามารถตรวจสอบรหัส PIN ได้ กรุณาลองใหม่อีกครั้ง', false);
    } finally {
      setPinChecking(false);
    }
  };

  const handlePinDigit = (digit: string) => {
    if (pinChecking || submitting || pinInput.length >= 4) return;
    const next = pinInput + digit;
    setPinInput(next);
    setPinError('');
    setPinNotFound(false);
    if (next.length === 4) {
      void verifyEmbeddedPin(next);
    }
  };

  // --- Corner Staff/Admin Login Modal ---
  const triggerAdminModalError = (msg: string) => {
    setAdminError(msg);
    setAdminShake(true);
    window.setTimeout(() => {
      setAdminShake(false);
      setAdminPin('');
    }, 450);
  };

  const verifyAdminModalPin = async (fullPin: string) => {
    setAdminChecking(true);
    setAdminError('');
    try {
      let verified: BarnhemUser | null = null;
      if (fullPin === '1942') {
        verified = {
          userId: '1942',
          nickname: 'ผู้ดูแลระบบ',
          role: 'staff',
          pin: '1942',
          isMasterAdmin: true,
        };
      } else {
        verified = await getUserByPin(fullPin);
      }
      if (!verified) {
        triggerAdminModalError('รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่');
        return;
      }
      onUserUpdated?.(verified);
      setAdminModalOpen(false);
      setAdminPin('');
      setErrorMsg('');
    } catch {
      triggerAdminModalError('ไม่สามารถตรวจสอบรหัส PIN ได้');
    } finally {
      setAdminChecking(false);
    }
  };

  const handleAdminModalDigit = (digit: string) => {
    if (adminChecking || adminPin.length >= 4) return;
    const next = adminPin + digit;
    setAdminPin(next);
    setAdminError('');
    if (next.length === 4) {
      void verifyAdminModalPin(next);
    }
  };

  // --- Photo Capture & Submit (Mobile Kids Only) ---
  const handleCapturedPhoto = async (compressedRawUrl: string) => {
    setErrorMsg('');
    if (!compressedRawUrl) {
      setRawPhotoDataUrl('');
      setPreviewPhotoUrl('');
      return;
    }
    setRawPhotoDataUrl(compressedRawUrl);
    try {
      const previewWithWatermark = await stampDiagonalWatermark(
        compressedRawUrl,
        new Date(),
        { maxDimension: 800, quality: 0.75 }
      );
      setPreviewPhotoUrl(previewWithWatermark);
    } catch {
      setPreviewPhotoUrl(compressedRawUrl);
    }
  };

  const handleSubmitPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeKidProfile.hasMobile) {
      setErrorMsg('น้องที่ไม่มีมือถือเช็กอินด้วยรหัส PIN 4 หลักเท่านั้นครับ');
      return;
    }
    if (!canKidUsePhoto) {
      setErrorMsg('ผู้ดูแลปิดโหมดถ่ายรูปเช็กอินไว้ชั่วคราว กรุณาใช้รหัส PIN เช็กอิน');
      return;
    }
    if (!isUnlocked) {
      setErrorMsg(
        'จันทร์–เสาร์ ไม่มีเช็กอินตื่นเช้าค่ะ · เปิดเฉพาะวันอาทิตย์ เวลา 08:00 - 08:20 น.'
      );
      return;
    }
    if (todayCheckedInPins.has(activeKidProfile.pin)) {
      const viaRoutine = todayRoutineWakeupPins.has(activeKidProfile.pin);
      setErrorMsg(
        `"${activeKidProfile.displayName}" ยืนยันตัวตนไปแล้วว่าตื่นแล้ว (${
          viaRoutine
            ? 'ผ่านปุ่มคำสั่ง "เช็คอินตื่นนอน"'
            : 'ผ่านช่อง "เช็กอินตื่นเช้า"'
        }) ไม่สามารถทำรายการซ้ำได้ค่ะ`
      );
      return;
    }
    if (!rawPhotoDataUrl) {
      setErrorMsg('กรุณาถ่ายรูปเช็กอินตื่นเช้าก่อนกดยืนยันส่งรูปนะครับ');
      return;
    }

    const targetUser: BarnhemUser = {
      userId: activeKidProfile.pin,
      pin: activeKidProfile.pin,
      nickname: activeKidProfile.displayName,
      role: 'kid',
      position: activeKidProfile.position,
      hasMobile: activeKidProfile.hasMobile,
    };

    setSubmitting(true);
    setErrorMsg('');
    try {
      const finalWatermarkedPhoto = await stampDiagonalWatermark(
        rawPhotoDataUrl,
        new Date(),
        { maxDimension: 800, quality: 0.75 }
      );
      await submitMorningCheckin({
        user: targetUser,
        photoDataUrl: finalWatermarkedPhoto,
        deviceMode,
        checkedInDate: getTodayDateInput(),
        note,
      });
      setRawPhotoDataUrl('');
      setPreviewPhotoUrl('');
      setNote('');
      onSuccess(
        `บันทึกเช็กอินตื่นเช้า (ถ่ายรูป) ของ "${activeKidProfile.displayName}" เรียบร้อยแล้ว!`,
        {
          returnHome: user?.role === 'kid',
          keepUser: user?.role !== 'kid',
        }
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองอีกครั้ง'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitAlreadyLoggedPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUnlocked) {
      setErrorMsg(
        'จันทร์–เสาร์ ไม่มีเช็กอินตื่นเช้าค่ะ · เปิดเฉพาะวันอาทิตย์ เวลา 08:00 - 08:20 น.'
      );
      return;
    }
    await submitPinCheckinForKid(activeKidProfile);
  };

  const runConfirmedAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    setErrorMsg('');
    try {
      await confirmAction.onConfirm();
      setConfirmAction(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถลบ/รีเซ็ตข้อมูลได้'
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  const requestDeleteWakeup = (row: MorningCheckinRecord) => {
    const label =
      row.role === 'kid'
        ? formatKidDisplayName(row.nickname, row.userId)
        : row.nickname;
    setConfirmAction({
      title: 'ยืนยันลบประวัติเช็กอินตื่นเช้า',
      description: `ต้องการลบข้อมูลเช็กอินตื่นเช้าของ "${label}" วันที่ ${row.checkedInDate} ออกจากฐานข้อมูลจริงหรือไม่?`,
      confirmLabel: 'ยืนยันลบข้อมูลจริงๆ',
      onConfirm: async () => {
        await deleteMorningCheckin(row.id);
        setRecentWakeups((prev) => prev.filter((item) => item.id !== row.id));
        setStatusMsg(`ลบข้อมูลเช็กอินตื่นเช้าของ ${label} เรียบร้อยแล้ว`);
      },
    });
  };

  const requestClearAllWakeups = () => {
    setConfirmAction({
      title: 'ยืนยันล้างประวัติเช็กอินตื่นเช้าทั้งหมด',
      description: `ต้องการลบประวัติเช็กอินตื่นเช้าทั้งหมด (${recentWakeups.length} รายการ) เพื่อรีเซ็ตใหม่ทั้งหมดใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างข้อมูลทั้งหมด',
      onConfirm: async () => {
        const count = await clearAllMorningCheckins();
        setRecentWakeups([]);
        setStatusMsg(
          `ล้างประวัติเช็กอินตื่นเช้าทั้งหมด (${count} รายการ) เรียบร้อยแล้ว`
        );
      },
    });
  };

  const handleSelectKid = (pin: string) => {
    setSelectedKidPin(pin);
    setDirectPinMode(false);
    setPinInput('');
    setPinError('');
    setPinNotFound(false);
    setErrorMsg('');
    setRawPhotoDataUrl('');
    setPreviewPhotoUrl('');
  };

  const greetingName = !user
    ? 'เช็กอินตื่นเช้าวันอาทิตย์'
    : user.role === 'kid'
    ? formatKidDisplayName(user.nickname, user)
    : user.isMasterAdmin
    ? 'โหมดทดสอบ 1942'
    : user.nickname;

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  const renderKidButton = (kid: BarnhemDirectoryUser) => {
    const active = !directPinMode && activeKidProfile.pin === kid.pin;
    const checkedRoutine = todayRoutineWakeupPins.has(kid.pin);
    const checkedMorning = todayMorningCheckedPins.has(kid.pin);
    const checkedToday = checkedRoutine || checkedMorning;
    const label = formatKidDisplayName(kid.nickname, kid);
    return (
      <button
        key={kid.pin}
        type="button"
        onClick={() => handleSelectKid(kid.pin)}
        className={`relative min-h-[48px] rounded-xl border-2 px-2.5 py-2 text-xs sm:text-sm font-bold transition-all text-center flex flex-col items-center justify-center gap-0.5 active:scale-[0.97] ${
          active
            ? 'bg-[#D65A69] border-[#B64150] text-white shadow-xs'
            : checkedToday
            ? 'bg-[#EEF9F4] border-[#8FD0B9] text-[#1F5A4F] hover:border-[#388575]'
            : 'bg-white border-[#EAD5C3] text-[#5C3A21] hover:border-[#D65A69]/60'
        }`}
      >
        <span>{label}</span>
        {checkedToday && (
          <span
            className={`text-[10px] font-bold ${
              active ? 'text-white/90' : 'text-[#287863]'
            }`}
          >
            {checkedRoutine && !checkedMorning
              ? '✅ ตื่นแล้ว (ปุ่มคำสั่ง)'
              : '✅ ตื่นแล้ว'}
          </span>
        )}
      </button>
    );
  };

  const renderLockedBanner = () => (
    <div className="py-4 text-center space-y-4">
      <div className="w-16 h-16 mx-auto rounded-full bg-[#FFF0E2] text-[#C85A2B] flex items-center justify-center border-2 border-[#F4CEB7]">
        <Clock className="w-8 h-8" />
      </div>
      <div className="rounded-2xl bg-[#FFF6EE] border-2 border-[#F4CEB7] p-4 space-y-2">
        <h2 className="text-base sm:text-lg font-bold text-[#5C3A21] font-display">
          จันทร์–เสาร์ ไม่มีเช็กอินตื่นเช้าค่ะ
        </h2>
        <p className="text-sm font-semibold text-[#C85A2B]">
          เปิดเช็กอินเฉพาะวันอาทิตย์ เวลา 08:00 - 08:20 น. เท่านั้น
        </p>
        <p className="text-xs text-[#7C5C4C] leading-relaxed">
          ช่องนี้เปิดเฉพาะน้องที่มีโทรศัพท์มือถือ (เลือกเช็กอินได้ 2 แบบ: ใส่รหัส PIN หรือ ถ่ายรูป)
          ส่วนน้องทุกคนสามารถกดชื่อเช็กอินได้ที่ปุ่มคำสั่ง &ldquo;เช็คอินตื่นนอน&rdquo; บนหน้าหลักค่ะ
        </p>
      </div>
      <button
        type="button"
        disabled
        className="w-full min-h-[52px] rounded-2xl bg-[#EFE6DF] text-[#7C5C4C] font-bold text-sm px-6 py-3 cursor-not-allowed border border-[#DFCFC2]"
      >
        ระบบเช็กอินถูกล็อก (เปิดเฉพาะอาทิตย์ 08:00 - 08:20 น.)
      </button>
    </div>
  );

  const renderKeypad = (titleText: string, subtitleText: string) => (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#FFF6EE] border-2 border-[#F4CEB7] p-4 space-y-3 text-center">
        <div className="text-sm font-bold text-[#5C3A21]">{titleText}</div>
        <p className="text-xs text-[#7C5C4C]">{subtitleText}</p>

        <div
          className={`grid grid-cols-4 gap-2.5 max-w-[230px] mx-auto ${
            pinShake ? 'animate-pin-shake' : ''
          }`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pinInput.length;
            return (
              <div
                key={idx}
                className={`h-13 rounded-2xl border-2 flex items-center justify-center transition-all ${
                  filled
                    ? 'bg-[#FCE8EB] border-[#D65A69] text-[#B64150] scale-[1.03]'
                    : 'bg-white border-[#EAD5C3]'
                }`}
              >
                {filled ? (
                  <BearPawIcon className="w-5 h-5" />
                ) : (
                  <span className="w-2.5 h-2.5 rounded-full bg-[#DFC4AE]" />
                )}
              </div>
            );
          })}
        </div>

        {(pinChecking || submitting) && (
          <p className="text-xs font-semibold text-[#C85A2B]">
            กำลังตรวจสอบรหัส PIN และบันทึกเช็กอิน...
          </p>
        )}

        {pinError && (
          <div className="space-y-2 text-left">
            <BearAlertBox variant="error">
              <p className="text-xs font-semibold">{pinError}</p>
            </BearAlertBox>
            {pinNotFound && onGoRegister && (
              <button
                type="button"
                onClick={onGoRegister}
                className="w-full min-h-[42px] rounded-xl bg-[#D65A69] text-white font-semibold px-4 py-2 text-xs flex items-center justify-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />
                <span>ลงทะเบียนผู้ใช้ใหม่</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="grid grid-cols-3 gap-2.5">
        {keys.map((digit) => (
          <button
            key={digit}
            type="button"
            disabled={pinChecking || submitting}
            onClick={() => handlePinDigit(digit)}
            className="relative min-h-[54px] rounded-2xl bg-white border-2 border-[#EAD5C3] text-xl font-bold text-[#4A2E20] tabular-nums hover:bg-[#FFF6EE] active:scale-95 transition-all disabled:opacity-50"
          >
            {digit}
            <BearPawIcon className="w-3 h-3 absolute bottom-1.5 right-2 text-[#F0C8B2]" />
          </button>
        ))}
        <button
          type="button"
          disabled={pinChecking || submitting}
          onClick={() => {
            setPinInput('');
            setPinError('');
            setPinNotFound(false);
          }}
          className="min-h-[54px] rounded-2xl bg-[#FFF6EE] border-2 border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
        >
          <RotateCcw className="w-4 h-4" />
          <span>ล้าง</span>
        </button>
        <button
          type="button"
          disabled={pinChecking || submitting}
          onClick={() => handlePinDigit('0')}
          className="relative min-h-[54px] rounded-2xl bg-white border-2 border-[#EAD5C3] text-xl font-bold text-[#4A2E20] tabular-nums hover:bg-[#FFF6EE] active:scale-95 transition-all disabled:opacity-50"
        >
          0
          <BearPawIcon className="w-3 h-3 absolute bottom-1.5 right-2 text-[#F0C8B2]" />
        </button>
        <button
          type="button"
          disabled={pinChecking || submitting}
          onClick={() => setPinInput((p) => p.slice(0, -1))}
          aria-label="ลบตัวเลข"
          className="min-h-[54px] rounded-2xl bg-[#FFF6EE] border-2 border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
        >
          <Delete className="w-4 h-4" />
          <span>ลบ</span>
        </button>
      </div>
    </div>
  );

  return (
    <main className="max-w-lg mx-auto px-4 py-5 pb-safe">
      <div className="rounded-3xl bg-white border-2 border-[#F4CEB7] p-5 sm:p-6 shadow-sm space-y-5 relative">
        {/* Silent Master Admin Corner Test Toggle (Only visible when logged in with 1942) */}
        {isMasterAdmin && (
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setTestUnlock((prev) => !prev)}
              className={`min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition-all ${
                testUnlock
                  ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                  : 'bg-[#FFF3E8] border-[#EAD5C3] text-[#7C5C4C] hover:bg-[#FFE8D6]'
              }`}
            >
              {testUnlock ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
              <span>
                {testUnlock
                  ? 'กำลังเปิดทดสอบวันอาทิตย์ (แตะเพื่อปิด)'
                  : 'เปิดทดสอบเช็กอินวันอาทิตย์'}
              </span>
            </button>
          </div>
        )}

        {/* Greeting Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F7DEC9]">
          <div className="flex items-center gap-3 min-w-0">
            <BearAvatar className="w-12 h-12 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#C85A2B]">
                {user ? `สวัสดี ${greetingName}` : greetingName}
              </p>
              <h1 className="text-xl font-bold text-[#5C3A21] font-display">
                เช็กอินตื่นเช้า
              </h1>
              <p className="text-xs text-[#7C5C4C]">{todayLabel} น.</p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user && onLogout && (
              <button
                type="button"
                onClick={() => {
                  onLogout();
                  setPinInput('');
                  setPinError('');
                  setRawPhotoDataUrl('');
                  setPreviewPhotoUrl('');
                  setNote('');
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-xs font-bold text-[#8F2835] inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>สลับคน</span>
              </button>
            )}
            {!user && (
              <button
                type="button"
                onClick={() => {
                  setAdminPin('');
                  setAdminError('');
                  setAdminModalOpen(true);
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-xs font-bold text-[#5C3A21] inline-flex items-center gap-1 hover:bg-[#FFE8D6]"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#C85A2B]" />
                <span>ผู้ดูแลระบบ</span>
              </button>
            )}
          </div>
        </div>

        {/* SCHEDULE LOCK CHECK: Mon-Sat has NO morning check-in */}
        {!isUnlocked ? (
          renderLockedBanner()
        ) : (
          <div className="space-y-5">
            {isNonMobileLoggedKid ? (
              <BearAlertBox variant="warning">
                <div className="space-y-1 text-xs sm:text-sm">
                  <p className="font-bold text-[#5C3A21]">
                    ช่องเช็กอินตื่นเช้านี้เปิดเฉพาะน้องที่มีโทรศัพท์มือถือเท่านั้นค่ะ
                  </p>
                  <p className="text-[#7C5C4C]">
                    น้องที่ไม่มีโทรศัพท์มือถือสามารถกดชื่อเช็กอินได้ทันทีที่ปุ่มคำสั่ง{' '}
                    <span className="font-bold text-[#5C3A21]">
                      &ldquo;เช็คอินตื่นนอน&rdquo;
                    </span>{' '}
                    บนหน้าหลักได้เลยค่ะ
                  </p>
                </div>
              </BearAlertBox>
            ) : (
              <>
            {/* STEP 1: KID NAME SELECTOR (Mobile-Phone Kids Only) */}
            <section className="rounded-2xl bg-[#FFF6EE] border-2 border-[#F4CEB7] p-4 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-sm font-bold text-[#5C3A21]">
                    <Users className="w-4 h-4 text-[#D65A69]" />
                    <span>เช็กอินตื่นเช้า (เฉพาะน้องที่มีโทรศัพท์มือถือ)</span>
                  </div>
                  <p className="text-xs text-[#7C5C4C]">
                    เลือกชื่อตัวเองแล้วเลือกเช็กอินได้ 2 แบบ (ใส่รหัส PIN หรือ ถ่ายรูป) · น้องที่ไม่มีมือถือให้กดชื่อผ่านปุ่มคำสั่ง &ldquo;เช็คอินตื่นนอน&rdquo; หน้าหลักค่ะ
                  </p>
                </div>
                <span className="shrink-0 px-2.5 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[11px] font-bold text-[#8F2835]">
                  {
                    MOBILE_KIDS.filter((k) => todayCheckedInPins.has(k.pin))
                      .length
                  }
                  /{MOBILE_KIDS.length} คน
                </span>
              </div>

              {/* Mobile-Phone Kids Group ONLY */}
              <div className="space-y-2 rounded-2xl bg-white/80 border border-[#EAD5C3] p-3">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-[#5C3A21]">
                    <Smartphone className="w-4 h-4 text-[#2E6FA3]" />
                    <span>น้องที่มีโทรศัพท์มือถือ 📱 ({MOBILE_KIDS.length} คน)</span>
                  </div>
                  <span className="px-2 py-0.5 rounded-lg bg-[#DBEEFC] border border-[#A9D4F5] text-[10px] font-bold text-[#2E6FA3]">
                    {allowPin && allowPhoto
                      ? 'เลือกได้ 2 แบบ: รหัส PIN / ถ่ายรูป'
                      : allowPhoto
                      ? 'โหมดถ่ายรูปเท่านั้น'
                      : 'โหมดรหัส PIN เท่านั้น'}
                  </span>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                  {MOBILE_KIDS.map(renderKidButton)}
                </div>
              </div>

              {/* Discreet button for newly registered mobile kids */}
              <button
                type="button"
                onClick={() => {
                  setDirectPinMode((prev) => !prev);
                  setPinInput('');
                  setPinError('');
                  setPinNotFound(false);
                }}
                className={`w-full min-h-[40px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                  directPinMode
                    ? 'bg-[#D65A69] border-[#B64150] text-white'
                    : 'bg-white border-[#EAD5C3] text-[#5C3A21] hover:bg-[#FFF9F4]'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>
                  {directPinMode
                    ? 'กลับไปเลือกรายชื่อน้องที่มีมือถือด้านบน'
                    : 'น้องที่มีมือถือที่ลงทะเบียนใหม่ — กรอกรหัส PIN ตรง'}
                </span>
              </button>
            </section>

            {/* STEP 2: DIRECT PIN ENTRY FOR NEWLY REGISTERED MOBILE KIDS */}
            {directPinMode ? (
              <div className="space-y-3">
                {renderKeypad(
                  'กรอกรหัส PIN 4 หลักของบัญชีที่ลงทะเบียนใหม่ (เฉพาะผู้มีมือถือ)',
                  'ระบบจะตรวจสอบชื่อและสิทธิ์การใช้โทรศัพท์มือถือให้อัตโนมัติ'
                )}
                {onGoRegister && (
                  <div className="text-center">
                    <button
                      type="button"
                      onClick={onGoRegister}
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C3A21] hover:underline py-1.5 px-3 rounded-xl bg-[#FFF6EE] border border-[#F4CEB7]"
                    >
                      <UserPlus className="w-3.5 h-3.5 text-[#D65A69]" />
                      <span>ยังไม่มีรหัส PIN? กดลงทะเบียนที่นี่</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              /* STEP 2: SELECTED MOBILE KID CHECK-IN AREA */
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="rounded-2xl bg-[#EEF6FD] border border-[#A9D4F5] px-4 py-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Smartphone className="w-4 h-4 text-[#2E6FA3] shrink-0" />
                      <span className="text-sm font-bold text-[#1E4B73] truncate">
                        เช็กอินกลุ่มมีมือถือ: {activeKidProfile.displayName}
                      </span>
                    </div>
                    <span className="shrink-0 rounded-xl bg-white border border-[#A9D4F5] px-2.5 py-0.5 text-[11px] font-bold text-[#2E6FA3]">
                      {activeKidAlreadyChecked
                        ? 'ยืนยันตื่นแล้ว'
                        : canKidUsePin && canKidUsePhoto
                        ? 'เลือกได้ 2 แบบ'
                        : canKidUsePhoto
                        ? 'โหมดถ่ายรูป'
                        : 'โหมดรหัส PIN'}
                    </span>
                  </div>

                  {!activeKidAlreadyChecked && canKidUsePin && canKidUsePhoto ? (
                    <div className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-[#FFF6EE] border-2 border-[#F4CEB7]">
                      <button
                        type="button"
                        onClick={() => {
                          setMobileCheckinMethod('pin');
                          setErrorMsg('');
                        }}
                        className={`min-h-[44px] rounded-xl px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          effectiveMethod === 'pin'
                            ? 'bg-[#D65A69] text-white shadow-xs'
                            : 'text-[#5C3A21] hover:bg-white/80'
                        }`}
                      >
                        <KeyRound className="w-4 h-4 shrink-0" />
                        <span>ใส่รหัส PIN เช็กอิน</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileCheckinMethod('photo');
                          setErrorMsg('');
                        }}
                        className={`min-h-[44px] rounded-xl px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                          effectiveMethod === 'photo'
                            ? 'bg-[#D65A69] text-white shadow-xs'
                            : 'text-[#5C3A21] hover:bg-white/80'
                        }`}
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                        <span>ถ่ายรูปเช็กอิน</span>
                      </button>
                    </div>
                  ) : null}
                </div>

                {activeKidAlreadyChecked ? (
                  <BearAlertBox variant="success">
                    <div className="space-y-1 text-xs sm:text-sm">
                      <p className="font-bold text-[#1F5A4F]">
                        {activeKidProfile.displayName} ยืนยันตัวตนไปแล้วว่าตื่นแล้วค่ะ
                      </p>
                      <p className="text-[#287863]">
                        {activeKidCheckedViaRoutine
                          ? 'รายการนี้ยืนยันแล้วผ่านปุ่มคำสั่ง "เช็คอินตื่นนอน" วันนี้ จึงไม่สามารถทำรายการในช่องนี้ซ้ำได้ค่ะ'
                          : 'รายการนี้ยืนยันแล้วผ่านช่อง "เช็กอินตื่นเช้า" วันนี้ จึงไม่สามารถทำรายการซ้ำได้ค่ะ'}
                      </p>
                    </div>
                  </BearAlertBox>
                ) : (
                  <>
                    {errorMsg && (
                      <BearAlertBox variant="error">
                        <p className="font-semibold">{errorMsg}</p>
                      </BearAlertBox>
                    )}

                    {/* Optional Note */}
                    <div>
                      <label
                        htmlFor="wakeup-note"
                        className="block text-xs sm:text-sm font-bold text-[#5C3A21] mb-1.5"
                      >
                        ข้อความเพิ่มเติม (ถ้ามี)
                      </label>
                      <input
                        id="wakeup-note"
                        type="text"
                        maxLength={300}
                        value={note}
                        onChange={(e) => setNote(e.target.value)}
                        placeholder="เช่น ตื่นสดชื่นพร้อมทานอาหารเช้าครับ"
                        className="w-full min-h-[46px] rounded-2xl bg-[#FFF9F4] border-2 border-[#F4CEB7] px-4 py-2 text-sm text-[#5C3A21] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#E58A5E]"
                      />
                    </div>

                    {/* MODE A: PIN CHECK-IN */}
                    {effectiveMethod === 'pin' && (
                      <>
                        {user && user.pin === activeKidProfile.pin ? (
                          <form
                            onSubmit={handleSubmitAlreadyLoggedPin}
                            className="space-y-3"
                          >
                            <button
                              type="submit"
                              disabled={submitting}
                              className="w-full min-h-[54px] rounded-2xl bg-[#D65A69] text-white font-bold text-base px-6 py-3.5 flex items-center justify-center gap-2 shadow-sm hover:bg-[#C24A59] active:scale-[0.98] transition-all disabled:opacity-50"
                            >
                              <BearPawIcon className="w-5 h-5" />
                              <span>
                                {submitting
                                  ? 'กำลังบันทึกเช็กอิน...'
                                  : `ยืนยันเช็กอินด้วยรหัส PIN (${activeKidProfile.displayName})`}
                              </span>
                              <CheckCircle2 className="w-5 h-5" />
                            </button>
                          </form>
                        ) : (
                          renderKeypad(
                            `ใส่รหัสผ่าน (PIN 4 หลัก) ของ "${activeKidProfile.displayName}"`,
                            'กดรหัส PIN 4 หลักครบแล้ว ระบบจะยืนยันเช็กอินตื่นเช้าให้อัตโนมัติ'
                          )
                        )}
                      </>
                    )}

                    {/* MODE B: PHOTO CHECK-IN (Mobile Kids Only) */}
                    {effectiveMethod === 'photo' && canKidUsePhoto && (
                      <form onSubmit={handleSubmitPhoto} className="space-y-4">
                        <div className="rounded-2xl bg-[#FFF6EE] border border-[#F4CEB7] p-3.5 flex items-center gap-2.5 text-xs sm:text-sm text-[#5C3A21]">
                          <Sun className="w-5 h-5 text-[#D98A36] shrink-0" />
                          <span>
                            {isWithinWindow
                              ? 'สุขสันต์วันอาทิตย์ 08:00 - 08:20 น.! พร้อมถ่ายรูปเช็กอินตื่นเช้าแล้ว'
                              : 'โหมดถ่ายรูปเช็กอิน (ประทับลายน้ำเวลาจริงอัตโนมัติ)'}
                          </span>
                        </div>

                        <CameraCapture
                          deviceMode={deviceMode}
                          photoDataUrl={previewPhotoUrl}
                          onCapture={(url) => void handleCapturedPhoto(url)}
                          label={`ถ่ายรูปยืนยันตอนตื่นเช้า (${activeKidProfile.displayName})`}
                          maxDimension={800}
                          quality={0.75}
                        />

                        <button
                          type="submit"
                          disabled={submitting || !rawPhotoDataUrl}
                          className="w-full min-h-[54px] rounded-2xl bg-[#D65A69] text-white font-bold text-base px-6 py-3.5 flex items-center justify-center gap-2 shadow-sm hover:bg-[#C24A59] active:scale-[0.98] transition-all disabled:opacity-50"
                        >
                          <BearPawIcon className="w-5 h-5" />
                          <span>
                            {submitting
                              ? 'กำลังประทับลายน้ำและส่งรูป...'
                              : `ยืนยันส่งรูปเช็กอิน (${activeKidProfile.displayName})`}
                          </span>
                          <CheckCircle2 className="w-5 h-5" />
                        </button>
                      </form>
                    )}
                  </>
                )}
              </div>
            )}
              </>
            )}
          </div>
        )}

        {canManage && (
          <section className="pt-4 border-t border-[#F7DEC9] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-[#5C3A21]">
                จัดการประวัติเช็กอินตื่นเช้าล่าสุด ({recentWakeups.length})
              </span>
              {recentWakeups.length > 0 && (
                <button
                  type="button"
                  onClick={requestClearAllWakeups}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>รีเซ็ตประวัติตื่นเช้าทั้งหมด</span>
                </button>
              )}
            </div>

            {statusMsg && (
              <BearAlertBox variant="success">
                <p className="font-semibold text-xs">{statusMsg}</p>
              </BearAlertBox>
            )}

            {recentWakeups.length === 0 ? (
              <p className="text-xs text-[#7C5C4C] text-center py-3 bg-[#FFF9F4] rounded-2xl border border-[#F4CEB7]">
                ยังไม่มีประวัติเช็กอินตื่นเช้าในระบบ
              </p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {recentWakeups.map((row) => {
                  const displayName =
                    row.role === 'kid'
                      ? formatKidDisplayName(row.nickname, row.userId)
                      : row.nickname;
                  const hasRealPhoto = Boolean(
                    row.photoDataUrl && row.photoDataUrl.startsWith('data:image/')
                  );
                  return (
                    <div
                      key={row.id}
                      className="rounded-2xl bg-[#FFF9F4] border border-[#F4CEB7] p-2.5 flex items-center gap-2.5 text-xs"
                    >
                      {hasRealPhoto ? (
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(row.photoDataUrl)}
                          className="w-11 h-11 rounded-xl overflow-hidden border border-[#EAD5C3] shrink-0"
                        >
                          <img
                            src={row.photoDataUrl}
                            alt={displayName}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      ) : row.photoDataUrl === PIN_VERIFIED_WAKEUP_TOKEN ? (
                        <span className="w-11 h-11 rounded-xl bg-[#FFF3E8] border border-[#F4CEB7] flex flex-col items-center justify-center text-[10px] font-bold text-[#C85A2B] shrink-0">
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>PIN</span>
                        </span>
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-[#5C3A21] truncate">
                          {displayName} · {row.checkedInDate}
                        </div>
                        <div className="text-[11px] text-[#7C5C4C] truncate">
                          {formatThaiDateTime(row.createdAt)}
                          {row.note ? ` · ${row.note}` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => requestDeleteWakeup(row)}
                        aria-label="ลบประวัติเช็กอินตื่นเช้า"
                        className="px-2.5 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 shrink-0 hover:bg-[#FAD6DC]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ลบ</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Admin / Manager / Staff PIN Login Modal */}
      {adminModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="เข้าสู่ระบบผู้ดูแล"
          className="fixed inset-0 z-50 bg-[#3B2618]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white border-2 border-[#F4CEB7] p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <BearAvatar className="w-10 h-10 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-[#5C3A21] font-display">
                    เข้าสู่ระบบผู้ดูแล / พี่เลี้ยง
                  </h2>
                  <p className="text-[11px] text-[#7C5C4C]">
                    กรอกรหัส PIN 4 หลักเพื่อดูประวัติหรือเปิดทดสอบ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!adminChecking) setAdminModalOpen(false);
                }}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-xl bg-[#FFF6EE] border border-[#F4CEB7] text-[#5C3A21]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`grid grid-cols-4 gap-2 max-w-[220px] mx-auto ${
                adminShake ? 'animate-pin-shake' : ''
              }`}
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < adminPin.length;
                return (
                  <div
                    key={idx}
                    className={`h-12 rounded-2xl border-2 flex items-center justify-center transition-all ${
                      filled
                        ? 'bg-[#FCE8EB] border-[#D65A69] text-[#B64150] scale-[1.03]'
                        : 'bg-white border-[#EAD5C3]'
                    }`}
                  >
                    {filled ? (
                      <BearPawIcon className="w-5 h-5" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[#DFC4AE]" />
                    )}
                  </div>
                );
              })}
            </div>

            {adminChecking && (
              <p className="text-center text-xs font-semibold text-[#C85A2B]">
                กำลังตรวจสอบรหัส PIN...
              </p>
            )}

            {adminError && (
              <BearAlertBox variant="error">
                <p className="text-xs font-semibold">{adminError}</p>
              </BearAlertBox>
            )}

            <div className="grid grid-cols-3 gap-2">
              {keys.map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={adminChecking}
                  onClick={() => handleAdminModalDigit(digit)}
                  className="min-h-[48px] rounded-2xl bg-white border-2 border-[#EAD5C3] text-lg font-bold text-[#4A2E20] tabular-nums hover:bg-[#FFF6EE] active:scale-95 transition-all disabled:opacity-50"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={adminChecking}
                onClick={() => {
                  setAdminPin('');
                  setAdminError('');
                }}
                className="min-h-[48px] rounded-2xl bg-[#FFF6EE] border-2 border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ล้าง</span>
              </button>
              <button
                type="button"
                disabled={adminChecking}
                onClick={() => handleAdminModalDigit('0')}
                className="min-h-[48px] rounded-2xl bg-white border-2 border-[#EAD5C3] text-lg font-bold text-[#4A2E20] tabular-nums hover:bg-[#FFF6EE] active:scale-95 transition-all disabled:opacity-50"
              >
                0
              </button>
              <button
                type="button"
                disabled={adminChecking}
                onClick={() => setAdminPin((p) => p.slice(0, -1))}
                aria-label="ลบตัวเลข"
                className="min-h-[48px] rounded-2xl bg-[#FFF6EE] border-2 border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
              >
                <Delete className="w-4 h-4" />
                <span>ลบ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto('')}
        >
          <div
            className="relative max-w-lg w-full rounded-3xl overflow-hidden bg-white p-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPhoto('')}
              aria-label="ปิดภาพขยาย"
              className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/90 text-[#4A2E20] flex items-center justify-center shadow-md"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewPhoto}
              alt="ภาพเช็กอินตื่นเช้า"
              className="w-full max-h-[80vh] object-contain rounded-2xl"
            />
          </div>
        </div>
      )}

      <ConfirmActionModal
        action={confirmAction}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmAction(null);
        }}
        onConfirm={() => void runConfirmedAction()}
      />
    </main>
  );
}
