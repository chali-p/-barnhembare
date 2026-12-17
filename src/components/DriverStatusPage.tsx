import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CalendarDays,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CloudRain,
  CloudSun,
  Delete,
  Edit3,
  Gift,
  ImagePlus,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  Moon,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  Trash2,
  Unlock,
  X,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_DRIVER_STATUS,
  DEFAULT_WEATHER_PIN,
  clearAllDriverLogs,
  clearAllDriverRideRequests,
  clearAllDriverUnavailability,
  clearAllOtLogs,
  clearAllOtRedemptions,
  deleteDriverLog,
  deleteDriverRideRequest,
  deleteOtLogByAdmin,
  deleteOtRedemption,
  fetchDriverLogs,
  fetchDriverRideRequests,
  fetchDriverStatus,
  fetchDriverUnavailability,
  fetchDriverWeatherAssets,
  fetchOtLogs,
  fetchThalangOpenMeteoWeather,
  fetchWeatherPin,
  getUserByPin,
  resetDriverStatusToDefault,
  resetStaleMidnightDriversIfNeeded,
  resetWeatherPinToAuto,
  reviewDriverRideRequest,
  reviewOtRedemption,
  saveDriverWeatherAsset,
  saveWeatherPin,
  startDriverSession,
  stopDriverSession,
  submitDriverRideRequest,
  submitOtRedemption,
  subscribeDriverLogs,
  subscribeDriverRideRequests,
  subscribeDriverStatus,
  subscribeDriverUnavailability,
  subscribeDriverWeatherAssets,
  subscribeOtLogs,
  subscribeOtRedemptions,
  subscribeWeatherPin,
  toggleDriverUnavailability,
  updateOtLogByAdmin,
} from '../firebase';
import {
  BarnhemUser,
  DEFAULT_DRIVER_WEATHER_IMAGES,
  DriverLogRecord,
  DriverRideRequestRecord,
  DriverStatusConfig,
  DriverStatusValue,
  DriverUnavailabilityRecord,
  DriverWeatherAssetsMap,
  DriverWeatherSlotId,
  OtLogRecord,
  OtRedemptionRecord,
  WeatherMood,
  WeatherPinConfig,
  formatKidDisplayName,
  isManagerUser,
} from '../types';
import {
  compressImageFile,
  formatThaiDateTime,
  getTodayDateInput,
} from '../utils/imageCompress';
import { formatDateStrLocal, resolveStaffKey } from '../utils/rosterSchedule';
import { BearAlertBox, BearAvatar, BearPawIcon } from './BearIcons';
import { ChangePinButton } from './ChangePinModal';
import { ConfirmActionModal, ConfirmActionState } from './ConfirmActionModal';

interface DriverStatusPageProps {
  user: BarnhemUser | null;
  onOpenSettings: () => void;
  onUserUpdated?: (updated: BarnhemUser) => void;
  onLogoutDriver?: () => void;
}

type NormalizedDriverStatus = 'at_foundation' | 'driving_kids' | 'driving_ot';

const DEFAULT_DRIVER_IMAGE =
  '/assets/aistudio/Gemini_Generated_Image_ftudq8ftudq8ftud_405e9f35.jpeg';

const QUICK_DESTINATION_CHIPS = [
  '🏫 รับ-ส่งโรงเรียน',
  '🏥 พาน้องหาหมอ',
  '🛒 ซื้อของเข้าบ้าน',
  '✈️ รับ-ส่งสนามบิน',
];

const WEATHER_OPTIONS: {
  id: WeatherMood;
  label: string;
  shortLabel: string;
  emoji: string;
  Icon: React.ComponentType<{ className?: string }>;
  badgeCls: string;
}[] = [
  {
    id: 'rain',
    label: '🌧️ ฝนตก',
    shortLabel: 'ฝนตก',
    emoji: '🌧️',
    Icon: CloudRain,
    badgeCls: 'bg-[#E3F2FD] border-[#90CAF9] text-[#1565C0]',
  },
  {
    id: 'hot',
    label: '☀️ แดดจัด (เหงื่อตก)',
    shortLabel: 'แดดจัด',
    emoji: '☀️',
    Icon: Sun,
    badgeCls: 'bg-[#FFF3E0] border-[#FFB74D] text-[#B45309]',
  },
  {
    id: 'clear',
    label: '⛅ แจ่มใส',
    shortLabel: 'แจ่มใส',
    emoji: '⛅',
    Icon: CloudSun,
    badgeCls: 'bg-[#E8F8F2] border-[#8FD0B9] text-[#287863]',
  },
  {
    id: 'cold',
    label: '❄️ อากาศหนาว',
    shortLabel: 'อากาศหนาว',
    emoji: '❄️',
    Icon: Snowflake,
    badgeCls: 'bg-[#EEF6FB] border-[#B3D8F2] text-[#2B6CB0]',
  },
];

const THAI_MONTHS = [
  'มกราคม',
  'กุมภาพันธ์',
  'มีนาคม',
  'เมษายน',
  'พฤษภาคม',
  'มิถุนายน',
  'กรกฎาคม',
  'สิงหาคม',
  'กันยายน',
  'ตุลาคม',
  'พฤศจิกายน',
  'ธันวาคม',
];

const THAI_WEEKDAYS = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const RAIN_DROPS = [
  { left: '8%', delay: '0s', dur: '0.85s' },
  { left: '19%', delay: '0.3s', dur: '0.95s' },
  { left: '31%', delay: '0.15s', dur: '0.8s' },
  { left: '44%', delay: '0.5s', dur: '0.9s' },
  { left: '58%', delay: '0.2s', dur: '0.85s' },
  { left: '70%', delay: '0.45s', dur: '0.78s' },
  { left: '82%', delay: '0.1s', dur: '0.92s' },
  { left: '91%', delay: '0.35s', dur: '0.82s' },
];

function normalizeStatus(status: DriverStatusValue): NormalizedDriverStatus {
  if (status === 'driving_kids' || status === 'driving') return 'driving_kids';
  if (status === 'driving_ot') return 'driving_ot';
  return 'at_foundation';
}

function getStatusBadgeInfo(status: DriverStatusValue): {
  label: string;
  badgeClass: string;
  dotColor: string;
} {
  const norm = normalizeStatus(status);
  if (norm === 'driving_kids') {
    return {
      label: '🚗 ขับรถรับ-ส่งปกติ (แทนพี่แบงค์)',
      badgeClass: 'bg-[#FEF6E0] border-[#E8C067] text-[#8F6814]',
      dotColor: 'bg-[#E59E25]',
    };
  }
  if (norm === 'driving_ot') {
    return {
      label: '🌙 ขับรถนอกเวลา / วันหยุด (OT)',
      badgeClass: 'bg-[#EAE0FA] border-[#B194E5] text-[#5B3B99]',
      dotColor: 'bg-[#8462C2]',
    };
  }
  return {
    label: '🟢 ถึงที่ทำงาน / อยู่ที่มูลนิธิ',
    badgeClass: 'bg-[#D8F2E8] border-[#62B59E] text-[#287863]',
    dotColor: 'bg-[#287863]',
  };
}

function formatDurationClock(elapsedMs: number): string {
  const totalSec = Math.max(0, Math.floor(elapsedMs / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(
    2,
    '0'
  )}:${String(secs).padStart(2, '0')}`;
}

function formatHoursAndMinutes(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hrs} ชม. ${mins} นาที`;
}

function getTimestampDateKey(
  val?: { seconds: number; nanoseconds?: number } | Date | null
): string {
  if (!val) return '';
  const d =
    val instanceof Date
      ? val
      : typeof val.seconds === 'number'
      ? new Date(val.seconds * 1000)
      : null;
  if (!d) return '';
  return formatDateStrLocal(d);
}

export function DriverStatusPage({
  user,
  onOpenSettings,
  onUserUpdated,
  onLogoutDriver,
}: DriverStatusPageProps) {
  const staffKey = useMemo(() => (user ? resolveStaffKey(user) : ''), [user]);
  const isMasterAdmin = Boolean(
    user && (user.isMasterAdmin || user.pin === '1942')
  );
  const isManager = Boolean(user && !isMasterAdmin && isManagerUser(user));
  const canManageDrivers = isMasterAdmin || isManager;
  const canQuickUpdate =
    staffKey === 'kook' || staffKey === 'kik' || isMasterAdmin;
  const canReviewRideRequests = Boolean(user && user.role === 'staff');

  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(
    null
  );
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [targetDriver, setTargetDriver] = useState<'kook' | 'kik'>(
    staffKey === 'kik' ? 'kik' : 'kook'
  );
  useEffect(() => {
    if (staffKey === 'kook' || staffKey === 'kik') {
      setTargetDriver(staffKey);
    }
  }, [staffKey]);

  // Bear-in-Car PIN Login Modal state
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [loginModalDriver, setLoginModalDriver] = useState<'kook' | 'kik'>(
    'kook'
  );
  const [modalPin, setModalPin] = useState('');
  const [modalChecking, setModalChecking] = useState(false);
  const [modalError, setModalError] = useState('');
  const [modalShake, setModalShake] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const [driverStatus, setDriverStatus] = useState<DriverStatusConfig>(
    DEFAULT_DRIVER_STATUS
  );
  const [driverLogs, setDriverLogs] = useState<DriverLogRecord[]>([]);
  const [weatherPin, setWeatherPin] =
    useState<WeatherPinConfig>(DEFAULT_WEATHER_PIN);
  const [weatherAssets, setWeatherAssets] = useState<DriverWeatherAssetsMap>(
    {}
  );
  const [unavailRecords, setUnavailRecords] = useState<
    DriverUnavailabilityRecord[]
  >([]);
  const [rideRequests, setRideRequests] = useState<DriverRideRequestRecord[]>(
    []
  );
  const [otLogs, setOtLogs] = useState<OtLogRecord[]>([]);
  const [otRedemptions, setOtRedemptions] = useState<OtRedemptionRecord[]>([]);

  const [quickNote, setQuickNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [savingAction, setSavingAction] = useState(false);
  const [savingWeather, setSavingWeather] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // OT Redemption & Manager OT Edit state
  const [redeemOpenFor, setRedeemOpenFor] = useState<'kook' | 'kik' | null>(
    null
  );
  const [redeemDate, setRedeemDate] = useState(() => getTodayDateInput());
  const [redeemNote, setRedeemNote] = useState('');
  const [submittingRedeem, setSubmittingRedeem] = useState(false);
  const [reviewingRedeemId, setReviewingRedeemId] = useState('');
  const [showOtManager, setShowOtManager] = useState(false);
  const [editingOtId, setEditingOtId] = useState('');
  const [editOtMinutes, setEditOtMinutes] = useState('0');
  const [editOtNote, setEditOtNote] = useState('');
  const [savingOtEdit, setSavingOtEdit] = useState(false);

  // Driver 4-Season Photo Editor state (inside DriverStatusPage for KOOK / KIK / 1942)
  const [showSeasonPhotoEditor, setShowSeasonPhotoEditor] = useState(false);
  const [savingWeatherSlot, setSavingWeatherSlot] = useState('');

  // Calendar state for driver unavailability / locking driving days
  const todayStr = getTodayDateInput();
  const currentCalYear = Number(todayStr.slice(0, 4));
  const currentCalMonthIdx = Number(todayStr.slice(5, 7)) - 1;
  const currentMonthKey = todayStr.slice(0, 7);
  const canViewAllMonths = canQuickUpdate || canManageDrivers;

  const [lockDateInput, setLockDateInput] = useState(() => getTodayDateInput());
  const [calMonth, setCalMonth] = useState(() => ({
    year: currentCalYear,
    month: currentCalMonthIdx,
  }));
  const [togglingDate, setTogglingDate] = useState('');
  const [calendarNotice, setCalendarNotice] = useState('');

  // Kid PIN + Ride Request Form Modal state
  const [kidPinModalOpen, setKidPinModalOpen] = useState(false);
  const [pendingRideDate, setPendingRideDate] = useState('');
  const [kidPinValue, setKidPinValue] = useState('');
  const [kidPinChecking, setKidPinChecking] = useState(false);
  const [kidPinError, setKidPinError] = useState('');
  const [kidPinShake, setKidPinShake] = useState(false);

  const [rideFormOpen, setRideFormOpen] = useState(false);
  const [verifiedRideKid, setVerifiedRideKid] = useState<{
    userId: string;
    nickname: string;
    displayName: string;
  } | null>(null);
  const [rideRequestDate, setRideRequestDate] = useState(() =>
    getTodayDateInput()
  );
  const [rideDestination, setRideDestination] = useState('');
  const [rideDepartTime, setRideDepartTime] = useState('09:00');
  const [rideReturnTime, setRideReturnTime] = useState('11:00');
  const [rideFormError, setRideFormError] = useState('');
  const [submittingRide, setSubmittingRide] = useState(false);

  // Staff/Nanny/Driver quick PIN unlock for Ride Request Inbox
  const [staffReviewPinOpen, setStaffReviewPinOpen] = useState(false);
  const [staffReviewPinValue, setStaffReviewPinValue] = useState('');
  const [staffReviewChecking, setStaffReviewChecking] = useState(false);
  const [staffReviewError, setStaffReviewError] = useState('');
  const [staffReviewShake, setStaffReviewShake] = useState(false);

  const [reviewingRideId, setReviewingRideId] = useState('');
  const [rideReplyNotes, setRideReplyNotes] = useState<Record<string, string>>(
    {}
  );

  useEffect(() => {
    if (!canViewAllMonths) {
      setCalMonth({ year: currentCalYear, month: currentCalMonthIdx });
    }
  }, [canViewAllMonths, currentCalYear, currentCalMonthIdx]);

  const isDateUnavailableOnCalendar = (dateStr: string): boolean => {
    return unavailRecords.some(
      (r) =>
        (r.staffKey === 'kook' || r.staffKey === 'kik') && r.date === dateStr
    );
  };

  const findFirstAvailableRideDate = (): string => {
    const base = new Date(`${todayStr}T00:00:00`);
    for (let i = 0; i < 31; i += 1) {
      const candidate = new Date(base);
      candidate.setDate(base.getDate() + i);
      const str = formatDateStrLocal(candidate);
      if (!isDateUnavailableOnCalendar(str)) return str;
    }
    return todayStr;
  };

  const openKidRidePinModal = (dateStr?: string) => {
    const targetDate = dateStr || findFirstAvailableRideDate();
    if (isDateUnavailableOnCalendar(targetDate)) {
      setCalendarNotice('วันดังกล่าวไม่ว่างออกรถ กรุณาเลือกวันอื่น');
      return;
    }
    setCalendarNotice('');
    setPendingRideDate(targetDate);
    setKidPinValue('');
    setKidPinError('');
    setKidPinShake(false);
    setKidPinModalOpen(true);
  };

  const triggerKidPinError = (msg: string) => {
    setKidPinError(msg);
    setKidPinShake(true);
    window.setTimeout(() => {
      setKidPinShake(false);
      setKidPinValue('');
    }, 450);
  };

  const verifyKidRidePin = async (fullPin: string) => {
    setKidPinChecking(true);
    setKidPinError('');
    try {
      if (fullPin === '1942') {
        triggerKidPinError(
          'รหัสนี้เป็นของผู้ดูแลระบบ กรุณากรอก PIN 4 หลักของน้อง'
        );
        return;
      }
      const found = await getUserByPin(fullPin);
      if (!found) {
        triggerKidPinError('รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
        return;
      }
      if (found.role !== 'kid') {
        triggerKidPinError(
          'รหัสนี้เป็นของพี่เลี้ยง/เจ้าหน้าที่ กรุณากรอก PIN 4 หลักของน้อง'
        );
        return;
      }
      const cleanNick = found.nickname.replace(/\s*📱/g, '').trim();
      const displayName = formatKidDisplayName(cleanNick, found) || cleanNick;
      setVerifiedRideKid({
        userId: found.userId,
        nickname: cleanNick || found.nickname,
        displayName,
      });
      setRideRequestDate(pendingRideDate || findFirstAvailableRideDate());
      setRideDestination('');
      setRideDepartTime('09:00');
      setRideReturnTime('11:00');
      setRideFormError('');
      setKidPinModalOpen(false);
      setKidPinValue('');
      setRideFormOpen(true);
    } catch {
      triggerKidPinError('ไม่สามารถตรวจสอบรหัส PIN ได้ กรุณาลองใหม่');
    } finally {
      setKidPinChecking(false);
    }
  };

  const handleKidPinDigit = (digit: string) => {
    if (kidPinChecking || kidPinValue.length >= 4) return;
    const next = kidPinValue + digit;
    setKidPinValue(next);
    setKidPinError('');
    if (next.length === 4) {
      void verifyKidRidePin(next);
    }
  };

  const handleSubmitRideRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifiedRideKid) return;
    setRideFormError('');
    if (!rideRequestDate || !/^\d{4}-\d{2}-\d{2}$/.test(rideRequestDate)) {
      setRideFormError('กรุณาเลือกวันที่ต้องการไป');
      return;
    }
    if (rideRequestDate < todayStr) {
      setRideFormError('ไม่สามารถขอรถย้อนหลังได้ กรุณาเลือกตั้งแต่วันนี้เป็นต้นไป');
      return;
    }
    if (isDateUnavailableOnCalendar(rideRequestDate)) {
      setRideFormError('วันดังกล่าวไม่ว่างออกรถ กรุณาเลือกวันอื่น');
      return;
    }
    const cleanDest = rideDestination.trim();
    if (!cleanDest) {
      setRideFormError('กรุณากรอกสถานที่หรือเหตุผลที่จะไป');
      return;
    }
    if (!/^\d{2}:\d{2}$/.test(rideDepartTime) || !/^\d{2}:\d{2}$/.test(rideReturnTime)) {
      setRideFormError('กรุณาระบุเวลาไปและเวลากลับให้ครบถ้วน');
      return;
    }
    if (rideReturnTime <= rideDepartTime) {
      setRideFormError('เวลากลับควรอยู่หลังเวลาที่จะออกเดินทาง');
      return;
    }

    setSubmittingRide(true);
    try {
      await submitDriverRideRequest({
        userId: verifiedRideKid.userId,
        nickname: verifiedRideKid.nickname,
        requestDate: rideRequestDate,
        destination: cleanDest,
        departTime: rideDepartTime,
        returnTime: rideReturnTime,
      });
      setRideFormOpen(false);
      const [y, m, d] = rideRequestDate.split('-');
      const datePretty = y && m && d ? `${d}-${m}-${y}` : rideRequestDate;
      setCalendarNotice('');
      setStatusMessage(
        `ส่งคำขอพาไปข้างนอกของ ${verifiedRideKid.displayName} วันที่ ${datePretty} (${rideDepartTime} - ${rideReturnTime} น.) เรียบร้อยแล้ว — สถานะ: 🟠 รอตอบรับ`
      );
      setVerifiedRideKid(null);
    } catch (err) {
      setRideFormError(
        err instanceof Error ? err.message : 'ไม่สามารถส่งคำขอได้ กรุณาลองใหม่'
      );
    } finally {
      setSubmittingRide(false);
    }
  };

  const triggerStaffReviewPinError = (msg: string) => {
    setStaffReviewError(msg);
    setStaffReviewShake(true);
    window.setTimeout(() => {
      setStaffReviewShake(false);
      setStaffReviewPinValue('');
    }, 450);
  };

  const verifyStaffReviewPin = async (fullPin: string) => {
    setStaffReviewChecking(true);
    setStaffReviewError('');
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
      if (!verified || verified.role !== 'staff') {
        triggerStaffReviewPinError(
          'รหัสนี้ไม่ใช่รหัสของพี่เลี้ยง / คนขับรถ / ผู้จัดการ'
        );
        return;
      }
      onUserUpdated?.(verified);
      setStaffReviewPinOpen(false);
      setStaffReviewPinValue('');
      setStatusMessage(
        `เข้าสู่ระบบ ${verified.nickname} แล้ว — สามารถกดตอบรับคำขอพาไปข้างนอกได้ทันที`
      );
    } catch {
      triggerStaffReviewPinError('ไม่สามารถตรวจสอบรหัส PIN ได้ กรุณาลองใหม่');
    } finally {
      setStaffReviewChecking(false);
    }
  };

  const handleStaffReviewPinDigit = (digit: string) => {
    if (staffReviewChecking || staffReviewPinValue.length >= 4) return;
    const next = staffReviewPinValue + digit;
    setStaffReviewPinValue(next);
    setStaffReviewError('');
    if (next.length === 4) {
      void verifyStaffReviewPin(next);
    }
  };

  const handleReviewRideRequest = async (
    req: DriverRideRequestRecord,
    status: 'approved' | 'rejected'
  ) => {
    if (!user || user.role !== 'staff') return;
    setReviewingRideId(req.id);
    setErrorMessage('');
    try {
      const noteText = (rideReplyNotes[req.id] || '').trim();
      await reviewDriverRideRequest({
        requestId: req.id,
        status,
        replyNote: noteText,
        reviewedByPin: user.pin,
        reviewedByName: user.nickname,
      });
      setRideReplyNotes((prev) => {
        const next = { ...prev };
        delete next[req.id];
        return next;
      });
      setStatusMessage(
        status === 'approved'
          ? `✅ อนุมัติคำขอพา ${req.nickname} ไปข้างนอกวันที่ ${req.requestDate} แล้ว`
          : `❌ แจ้งกลับไม่สะดวกสำหรับคำขอของ ${req.nickname} วันที่ ${req.requestDate} แล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถตอบรับคำขอได้'
      );
    } finally {
      setReviewingRideId('');
    }
  };

  const requestDeleteRideRequest = (req: DriverRideRequestRecord) => {
    if (!canManageDrivers) return;
    setConfirmAction({
      title: 'ยืนยันลบคำขอพาไปข้างนอก',
      description: `ต้องการลบคำขอของ ${req.nickname} วันที่ ${req.requestDate} (${req.destination}) ออกจากรายการใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบคำขอ',
      onConfirm: async () => {
        await deleteDriverRideRequest(req.id);
        setRideRequests((prev) => prev.filter((item) => item.id !== req.id));
        setStatusMessage(`ลบคำขอของ ${req.nickname} เรียบร้อยแล้ว`);
      },
    });
  };

  const requestClearAllRideRequests = () => {
    if (!canManageDrivers) return;
    setConfirmAction({
      title: 'ยืนยันล้างรายการคำขอพาไปข้างนอกทั้งหมด',
      description: `ต้องการลบรายการคำขอพาไปข้างนอกทั้งหมด (${rideRequests.length} รายการ) เพื่อรีเซ็ตใหม่ใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างคำขอทั้งหมด',
      onConfirm: async () => {
        const count = await clearAllDriverRideRequests();
        setRideRequests([]);
        setStatusMessage(`ล้างคำขอพาไปข้างนอกแล้ว ${count} รายการ`);
      },
    });
  };

  const openDriverLoginModal = (driver: 'kook' | 'kik') => {
    setLoginModalDriver(driver);
    setModalPin('');
    setModalError('');
    setModalShake(false);
    setLoginModalOpen(true);
  };

  const triggerModalError = (msg: string) => {
    setModalError(msg);
    setModalShake(true);
    window.setTimeout(() => {
      setModalShake(false);
      setModalPin('');
    }, 450);
  };

  const verifyDriverModalPin = async (fullPin: string) => {
    setModalChecking(true);
    setModalError('');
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
        triggerModalError('รหัส PIN ไม่ถูกต้อง กรุณาลองใหม่อีกครั้ง');
        return;
      }

      const resolved = resolveStaffKey(verified);
      const isTargetMatch =
        verified.pin === '1942' || resolved === loginModalDriver;

      if (!isTargetMatch) {
        triggerModalError(
          `รหัสนี้ไม่ใช่รหัสของ ${
            loginModalDriver === 'kook' ? 'พี่กุ๊ก (KOOK)' : 'พี่กิ๊ก (KIK)'
          } กรุณากรอกรหัสให้ตรงคนหรือสลับแท็บด้านบน`
        );
        return;
      }

      onUserUpdated?.(verified);
      setTargetDriver(loginModalDriver);
      setLoginModalOpen(false);
      setModalPin('');
      setErrorMessage('');
      setStatusMessage(
        `ยินดีต้อนรับ ${
          verified.pin === '1942'
            ? `ผู้ดูแลระบบ (โหมด${
                loginModalDriver === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก'
              })`
            : verified.nickname
        } — เปิดใช้งานการตั้งค่าขับรถและสิทธิ์ล็อควันขับรถแล้ว`
      );
    } catch {
      triggerModalError('ไม่สามารถตรวจสอบรหัส PIN ได้ กรุณาลองใหม่');
    } finally {
      setModalChecking(false);
    }
  };

  const handleModalDigit = (digit: string) => {
    if (modalChecking || modalPin.length >= 4) return;
    const next = modalPin + digit;
    setModalPin(next);
    setModalError('');
    if (next.length === 4) {
      void verifyDriverModalPin(next);
    }
  };

  const loadDriverPanel = async (syncWeather = true) => {
    setLoading(true);
    setErrorMessage('');
    try {
      const [statusData, logs, pinData, assets, unavails, rides, ots] =
        await Promise.all([
          fetchDriverStatus(),
          fetchDriverLogs(20),
          fetchWeatherPin(),
          fetchDriverWeatherAssets(),
          fetchDriverUnavailability(),
          fetchDriverRideRequests(120),
          fetchOtLogs(150),
        ]);

      let finalStatus = statusData;
      if (user && canQuickUpdate) {
        const didReset = await resetStaleMidnightDriversIfNeeded(
          statusData,
          ots,
          user.pin
        );
        if (didReset) {
          finalStatus = await fetchDriverStatus();
        }
      }

      setDriverStatus(finalStatus);
      setDriverLogs(logs);
      setWeatherAssets(assets);
      setUnavailRecords(unavails);
      setRideRequests(rides);
      setOtLogs(ots);

      const pinnedDateKey = getTimestampDateKey(pinData?.updatedAt);
      const isManualToday =
        pinData?.source === 'manual' && pinnedDateKey === getTodayDateInput();

      if (pinData && isManualToday) {
        if (syncWeather) {
          const liveW = await fetchThalangOpenMeteoWeather();
          setWeatherPin(
            liveW ? { ...pinData, tempC: liveW.tempC } : pinData
          );
        } else {
          setWeatherPin(pinData);
        }
      } else if (syncWeather) {
        const autoW = await fetchThalangOpenMeteoWeather();
        if (autoW) {
          const autoCfg: WeatherPinConfig = {
            weather: autoW.weather,
            tempC: autoW.tempC,
            source: 'auto',
            pinnedByName: 'ระบบอัตโนมัติ (อ.ถลาง)',
          };
          setWeatherPin(autoCfg);
          if (user && canQuickUpdate) {
            void saveWeatherPin({
              weather: autoW.weather,
              tempC: autoW.tempC,
              source: 'auto',
              pinnedByName: 'ระบบอัตโนมัติ (อ.ถลาง)',
              updatedByPin: user.pin,
            });
          }
        } else if (pinData) {
          setWeatherPin(pinData);
        }
      } else if (pinData) {
        setWeatherPin(pinData);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดสถานะคนขับรถได้'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDriverPanel(true);
    const handleSubErr = (err: Error) => {
      setErrorMessage(
        err.message || 'ไม่สามารถเชื่อมต่อข้อมูลคนขับรถแบบเรียลไทม์ได้'
      );
    };
    const unsubStatus = subscribeDriverStatus(
      (data) => setDriverStatus(data),
      handleSubErr
    );
    const unsubLogs = subscribeDriverLogs(
      20,
      (logs) => setDriverLogs(logs),
      handleSubErr
    );
    const unsubWeather = subscribeWeatherPin((pinData) => {
      if (pinData) {
        setWeatherPin(pinData);
      }
    }, handleSubErr);
    const unsubAssets = subscribeDriverWeatherAssets(
      (assets) => setWeatherAssets(assets),
      handleSubErr
    );
    const unsubUnavail = subscribeDriverUnavailability(
      (records) => setUnavailRecords(records),
      handleSubErr
    );
    const unsubRides = subscribeDriverRideRequests(
      120,
      (records) => setRideRequests(records),
      handleSubErr
    );

    const unsubOt =
      canQuickUpdate || canManageDrivers
        ? subscribeOtLogs(150, (ots) => setOtLogs(ots), handleSubErr)
        : () => {};
    const unsubRedeem =
      canQuickUpdate || canManageDrivers
        ? subscribeOtRedemptions(
            60,
            (items) => setOtRedemptions(items),
            handleSubErr
          )
        : () => {};

    return () => {
      unsubStatus();
      unsubLogs();
      unsubWeather();
      unsubAssets();
      unsubUnavail();
      unsubRides();
      unsubOt();
      unsubRedeem();
    };
  }, [canQuickUpdate, canManageDrivers]);

  const handlePinWeather = async (mood: WeatherMood) => {
    if (!user || !canQuickUpdate) return;
    setSavingWeather(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await saveWeatherPin({
        weather: mood,
        tempC: weatherPin.tempC,
        source: 'manual',
        pinnedByName: user.nickname,
        updatedByPin: user.pin,
      });
      setWeatherPin((prev) => ({
        ...prev,
        weather: mood,
        source: 'manual',
        pinnedByName: user.nickname,
      }));
      const opt = WEATHER_OPTIONS.find((w) => w.id === mood);
      setStatusMessage(
        `ปักหมุดสภาพอากาศวันนี้เป็น "${opt?.label || mood}" เรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถปักหมุดสภาพอากาศได้'
      );
    } finally {
      setSavingWeather(false);
    }
  };

  const handleSyncAutoWeather = async () => {
    if (!user || !canQuickUpdate) return;
    setSavingWeather(true);
    setErrorMessage('');
    try {
      const autoW = await fetchThalangOpenMeteoWeather();
      if (!autoW) {
        setErrorMessage('ไม่สามารถเชื่อมต่อพยากรณ์อากาศ อ.ถลาง ได้ในขณะนี้');
        return;
      }
      await saveWeatherPin({
        weather: autoW.weather,
        tempC: autoW.tempC,
        source: 'auto',
        pinnedByName: 'ระบบอัตโนมัติ (อ.ถลาง)',
        updatedByPin: user.pin,
      });
      setWeatherPin({
        weather: autoW.weather,
        tempC: autoW.tempC,
        source: 'auto',
        pinnedByName: 'ระบบอัตโนมัติ (อ.ถลาง)',
      });
      setStatusMessage(
        `อัปเดตสภาพอากาศ อ.ถลาง ล่าสุด (${autoW.tempC}°C) แล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถดึงสภาพอากาศได้'
      );
    } finally {
      setSavingWeather(false);
    }
  };

  const handleQuickAction = async (
    action: 'driving_kids' | 'driving_ot' | 'at_foundation'
  ) => {
    if (!user || !canQuickUpdate) return;
    setSavingAction(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const activeKey: 'kook' | 'kik' = targetDriver;
      const driverName =
        activeKey === 'kook' ? 'พี่กุ๊ก (KOOK)' : 'พี่กิ๊ก (KIK)';

      if (action === 'at_foundation') {
        await stopDriverSession({
          driverKey: activeKey,
          note: quickNote.trim() || 'ถึงที่ทำงาน / จอดรถแล้ว',
          pin: user.pin,
        });
        setStatusMessage(
          `บันทึก "${driverName}: ถึงที่ทำงาน / จอดรถแล้ว" เรียบร้อย!`
        );
      } else {
        await startDriverSession({
          driverKey: activeKey,
          mode: action,
          note: quickNote,
          pin: user.pin,
        });
        setStatusMessage(
          action === 'driving_ot'
            ? `เริ่มขับรถ OT ของ ${driverName} แล้ว กำลังนับเวลาสะสมดาว`
            : `อัปเดต ${driverName} กำลังขับรถรับ-ส่งปกติ แล้ว!`
        );
      }
      setQuickNote('');
      await loadDriverPanel(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะขับรถได้'
      );
    } finally {
      setSavingAction(false);
    }
  };

  const handleToggleDateUnavailability = async (dateStr: string) => {
    if (!user || (!canQuickUpdate && !canManageDrivers)) return;
    const activeKey: 'kook' | 'kik' = targetDriver;
    const existing = unavailRecords.some(
      (r) => r.staffKey === activeKey && r.date === dateStr
    );
    const otherKey: 'kook' | 'kik' = activeKey === 'kook' ? 'kik' : 'kook';
    const otherExisting = unavailRecords.some(
      (r) => r.staffKey === otherKey && r.date === dateStr
    );

    if (canManageDrivers && !canQuickUpdate) {
      const targetToRemove = existing
        ? activeKey
        : otherExisting
        ? otherKey
        : null;
      if (!targetToRemove) return;
      const driverLabel = targetToRemove === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก';
      setConfirmAction({
        title: 'ยืนยันปลดล็อกวันไม่ว่างคนขับรถ',
        description: `ต้องการลบสถานะ "ไม่ว่าง / ล็อควันหยุดขับรถ" วันที่ ${dateStr} ของ ${driverLabel} ออกจากปฏิทินใช่หรือไม่?`,
        confirmLabel: 'ยืนยันปลดล็อกวันขับรถ',
        tone: 'warning',
        onConfirm: async () => {
          setTogglingDate(dateStr);
          try {
            await toggleDriverUnavailability({
              staffKey: targetToRemove,
              nickname: driverLabel,
              date: dateStr,
              createdByPin: user.pin,
              currentlyUnavailable: true,
            });
            await loadDriverPanel(false);
            setStatusMessage(
              `ปลดล็อกวันไม่ว่างวันที่ ${dateStr} ของ ${driverLabel} เรียบร้อยแล้ว`
            );
          } finally {
            setTogglingDate('');
          }
        },
      });
      return;
    }

    if (existing) {
      const driverLabel = activeKey === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก';
      setConfirmAction({
        title: 'ยืนยันปลดล็อกวันขับรถ (ยกเลิกวันไม่ว่าง)',
        description: `ต้องการปลดล็อกวันที่ ${dateStr} ของ ${driverLabel} ให้กลับมาพร้อมออกรถใช่หรือไม่?`,
        confirmLabel: 'ยืนยันปลดล็อก',
        tone: 'warning',
        onConfirm: async () => {
          setTogglingDate(dateStr);
          try {
            await toggleDriverUnavailability({
              staffKey: activeKey,
              nickname: driverLabel,
              date: dateStr,
              createdByPin: user.pin,
              currentlyUnavailable: true,
            });
            await loadDriverPanel(false);
            setStatusMessage(
              `ปลดล็อกวันที่ ${dateStr} ของ ${driverLabel} เรียบร้อยแล้ว`
            );
          } finally {
            setTogglingDate('');
          }
        },
      });
      return;
    }

    setTogglingDate(dateStr);
    setErrorMessage('');
    try {
      const driverLabel = activeKey === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก';
      await toggleDriverUnavailability({
        staffKey: activeKey,
        nickname: driverLabel,
        date: dateStr,
        createdByPin: user.pin,
        currentlyUnavailable: false,
      });
      await loadDriverPanel(false);
      setStatusMessage(
        `ล็อควันไม่ว่างออกรถวันที่ ${dateStr} ของ ${driverLabel} เรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตปฏิทินคนขับรถได้'
      );
    } finally {
      setTogglingDate('');
    }
  };

  // --- OT Star Jar & Redemption Logic ---
  const otStatsByDriver = useMemo(() => {
    const compute = (driver: 'kook' | 'kik') => {
      let totalMinutes = 0;
      let activeSession: OtLogRecord | null = null;
      let completedTrips = 0;

      for (const log of otLogs) {
        if (log.staffKey !== driver) continue;
        if (log.status === 'active') {
          activeSession = log;
          const liveMins = Math.max(
            0,
            Math.floor((nowMs - log.startedAtMs) / 60000)
          );
          totalMinutes += liveMins;
        } else {
          completedTrips += 1;
          totalMinutes += Math.max(0, Number(log.durationMinutes) || 0);
        }
      }

      const usedHours = otRedemptions
        .filter((r) => r.staffKey === driver && r.status === 'approved')
        .reduce((sum, r) => sum + (Number(r.hoursDeducted) || 8), 0);

      const pendingCount = otRedemptions.filter(
        (r) => r.staffKey === driver && r.status === 'pending'
      ).length;

      const remainingMinutes = Math.max(0, totalMinutes - usedHours * 60);
      const redeemableDays = Math.floor(remainingMinutes / 480);
      const currentCycleMinutes = remainingMinutes % 480;
      const currentCycleHours = currentCycleMinutes / 60;
      const starsFilled = Math.min(8, Math.floor(currentCycleHours));
      const starProgressPct = Math.min(
        100,
        Math.round((currentCycleMinutes / 480) * 100)
      );

      return {
        totalMinutes,
        usedHours,
        pendingCount,
        remainingMinutes,
        redeemableDays,
        currentCycleHours,
        starsFilled,
        starProgressPct,
        activeSession,
        completedTrips,
      };
    };

    return {
      kook: compute('kook'),
      kik: compute('kik'),
    };
  }, [otLogs, otRedemptions, nowMs]);

  const handleRequestRedemption = async (driver: 'kook' | 'kik') => {
    if (!user) return;
    if (!redeemDate) {
      setErrorMessage('กรุณาเลือกวันที่ต้องการใช้สิทธิ์หยุด OT');
      return;
    }
    setSubmittingRedeem(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const nickname = driver === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก';
      await submitOtRedemption({
        staffKey: driver,
        nickname,
        targetDate: redeemDate,
        note: redeemNote,
        requestedByPin: user.pin,
      });
      setRedeemOpenFor(null);
      setRedeemNote('');
      setStatusMessage(
        `ส่งคำขอแลกวันหยุด (จากกระปุกดาว OT 8 ชม.) สำหรับวันที่ ${redeemDate} แล้ว รอผู้จัดการอนุมัติ`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถส่งคำขอแลกวันหยุด OT ได้'
      );
    } finally {
      setSubmittingRedeem(false);
    }
  };

  const handleReviewRedemption = async (
    redemption: OtRedemptionRecord,
    status: 'approved' | 'rejected'
  ) => {
    if (!user || !canManageDrivers) return;
    setReviewingRedeemId(redemption.id);
    setErrorMessage('');
    try {
      await reviewOtRedemption({
        redemption,
        status,
        reviewedByPin: user.pin,
      });
      setStatusMessage(
        status === 'approved'
          ? `อนุมัติแลกวันหยุด OT วันที่ ${redemption.targetDate} ของ ${redemption.nickname} และหักเวลา 8 ชม. แล้ว`
          : `ปฏิเสธคำขอแลกวันหยุด OT ของ ${redemption.nickname} แล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะคำขอแลก OT ได้'
      );
    } finally {
      setReviewingRedeemId('');
    }
  };

  const handleSaveOtEdit = async (id: string) => {
    if (!user || !canManageDrivers) return;
    const mins = Math.max(0, Math.round(Number(editOtMinutes) || 0));
    setSavingOtEdit(true);
    setErrorMessage('');
    try {
      await updateOtLogByAdmin({
        id,
        durationMinutes: mins,
        note: editOtNote,
        updatedByPin: user.pin,
      });
      setEditingOtId('');
      setStatusMessage('บันทึกการแก้ไขเวลา OT เรียบร้อยแล้ว');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถแก้ไขเวลา OT ได้'
      );
    } finally {
      setSavingOtEdit(false);
    }
  };

  const handleDeleteOtLog = (log: OtLogRecord) => {
    if (!canManageDrivers) return;
    setConfirmAction({
      title: 'ยืนยันลบรอบขับรถ OT',
      description: `ต้องการลบรอบ OT ของ ${log.nickname} (${formatHoursAndMinutes(
        log.durationMinutes
      )}) ออกจากกระปุกดาว OT ใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบรอบ OT',
      onConfirm: async () => {
        await deleteOtLogByAdmin(log.id);
        setOtLogs((prev) => prev.filter((item) => item.id !== log.id));
        setStatusMessage(`ลบรอบ OT ของ ${log.nickname} เรียบร้อยแล้ว`);
      },
    });
  };

  const requestClearAllOtLogs = () => {
    setConfirmAction({
      title: 'ยืนยันรีเซ็ตกระปุกสะสมดาว OT ทั้งหมด',
      description: `ต้องการลบบันทึกรอบขับรถ OT ทั้งหมด (${otLogs.length} รายการ) เพื่อรีเซ็ตกระปุกดาว OT ใหม่ใช่หรือไม่?`,
      confirmLabel: 'ยืนยันรีเซ็ตกระปุกดาว OT',
      onConfirm: async () => {
        const count = await clearAllOtLogs();
        setOtLogs([]);
        setStatusMessage(`รีเซ็ตกระปุกดาว OT แล้ว (${count} รายการ)`);
      },
    });
  };

  const requestDeleteRedemption = (req: OtRedemptionRecord) => {
    setConfirmAction({
      title: 'ยืนยันลบคำขอแลกวันหยุด OT',
      description: `ต้องการลบรายการขอแลกวันหยุด OT ของ ${req.nickname} (วันที่ ${req.targetDate}) ออกจากระบบใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบคำขอ OT',
      onConfirm: async () => {
        await deleteOtRedemption(req.id);
        setOtRedemptions((prev) => prev.filter((item) => item.id !== req.id));
        setStatusMessage(`ลบคำขอแลกวันหยุด OT ของ ${req.nickname} แล้ว`);
      },
    });
  };

  const requestClearAllRedemptions = () => {
    setConfirmAction({
      title: 'ยืนยันล้างประวัติขอแลกวันหยุด OT ทั้งหมด',
      description: `ต้องการลบคำขอแลกวันหยุด OT ทั้งหมด (${otRedemptions.length} รายการ) เพื่อรีเซ็ตใหม่ใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างคำขอแลกวันหยุด OT',
      onConfirm: async () => {
        const count = await clearAllOtRedemptions();
        setOtRedemptions([]);
        setStatusMessage(`ล้างประวัติขอแลกวันหยุด OT แล้ว ${count} รายการ`);
      },
    });
  };

  const handleUploadDriverSeasonSlot = async (
    slotId: DriverWeatherSlotId,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !user || !canQuickUpdate) return;
    setSavingWeatherSlot(slotId);
    setErrorMessage('');
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 600,
        quality: 0.72,
        maxChars: 380000,
      });
      await saveDriverWeatherAsset(slotId, compressed, user.pin);
      setWeatherAssets((prev) => ({ ...prev, [slotId]: compressed }));
      setStatusMessage('อัปโหลดรูปการ์ตูน 4 ฤดูเรียบร้อยแล้ว!');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปได้'
      );
    } finally {
      setSavingWeatherSlot('');
    }
  };

  const handleResetDriverSeasonSlot = async (slotId: DriverWeatherSlotId) => {
    if (!user || !canQuickUpdate) return;
    setSavingWeatherSlot(slotId);
    setErrorMessage('');
    try {
      await saveDriverWeatherAsset(slotId, '', user.pin);
      setWeatherAssets((prev) => {
        const next = { ...prev };
        delete next[slotId];
        return next;
      });
      setStatusMessage('คืนค่ารูปหลักสำหรับฤดูนี้เรียบร้อยแล้ว');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถรีเซ็ตรูปได้'
      );
    } finally {
      setSavingWeatherSlot('');
    }
  };

  const runConfirmedAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    setErrorMessage('');
    try {
      await confirmAction.onConfirm();
      setConfirmAction(null);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถลบ/รีเซ็ตข้อมูลได้'
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  const requestResetWeatherPin = () => {
    if (!user) return;
    setConfirmAction({
      title: 'ยืนยันรีเซ็ตหมุดสภาพอากาศ',
      description:
        'ต้องการรีเซ็ตหมุดสภาพอากาศกลับเป็นค่าเริ่มต้นอัตโนมัติ (แจ่มใส 30°C) ใช่หรือไม่?',
      confirmLabel: 'ยืนยันรีเซ็ตหมุดอากาศ',
      tone: 'warning',
      onConfirm: async () => {
        await resetWeatherPinToAuto(user.pin);
        await loadDriverPanel(false);
        setStatusMessage('รีเซ็ตหมุดสภาพอากาศกลับเป็นค่าเริ่มต้นเรียบร้อยแล้ว');
      },
    });
  };

  const requestResetDriverStatus = () => {
    if (!user) return;
    setConfirmAction({
      title: 'ยืนยันรีเซ็ตสถานะคนขับรถทั้งหมด',
      description:
        'ต้องการรีเซ็ตสถานะของ พี่กุ๊ก (KOOK) และ พี่กิ๊ก (KIK) กลับเป็น "อยู่ที่มูลนิธิ (พร้อมออกรถ)" ใช่หรือไม่?',
      confirmLabel: 'ยืนยันรีเซ็ตสถานะคนขับ',
      tone: 'warning',
      onConfirm: async () => {
        await resetDriverStatusToDefault(user.pin);
        await loadDriverPanel(false);
        setStatusMessage('รีเซ็ตสถานะคนขับรถกลับเป็นค่าเริ่มต้นเรียบร้อยแล้ว');
      },
    });
  };

  const requestClearAllUnavailability = () => {
    setConfirmAction({
      title: 'ยืนยันล้างปฏิทินวันไม่ว่างคนขับรถทั้งหมด',
      description: `ต้องการลบรายการ "ไม่ว่าง" ทั้งหมดบนปฏิทินคนขับรถ (${unavailRecords.length} รายการ) เพื่อรีเซ็ตใหม่ใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างปฏิทินคนขับ',
      onConfirm: async () => {
        const count = await clearAllDriverUnavailability();
        setUnavailRecords([]);
        await loadDriverPanel(false);
        setStatusMessage(`ล้างวันไม่ว่างบนปฏิทินคนขับแล้ว ${count} รายการ`);
      },
    });
  };

  const requestDeleteDriverLog = (log: DriverLogRecord) => {
    setConfirmAction({
      title: 'ยืนยันลบประวัติการออกรถ',
      description: `ต้องการลบประวัติ "${log.nickname} (${log.startedAt})" ออกจากรายการล่าสุดใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบประวัติ',
      onConfirm: async () => {
        await deleteDriverLog(log.id);
        setDriverLogs((prev) => prev.filter((item) => item.id !== log.id));
        setStatusMessage(`ลบประวัติการออกรถของ ${log.nickname} เรียบร้อยแล้ว`);
      },
    });
  };

  const requestClearAllDriverLogs = () => {
    setConfirmAction({
      title: 'ยืนยันล้างประวัติการออกรถทั้งหมด',
      description: `ต้องการลบประวัติการออกรถและกลับถึงมูลนิธิทั้งหมด (${driverLogs.length} รายการ) เพื่อรีเซ็ตใหม่ใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างประวัติออกรถทั้งหมด',
      onConfirm: async () => {
        const count = await clearAllDriverLogs();
        setDriverLogs([]);
        setStatusMessage(`ล้างประวัติการออกรถแล้ว ${count} รายการ`);
      },
    });
  };

  const monthCells = useMemo(() => {
    const firstDay = new Date(calMonth.year, calMonth.month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(
      calMonth.year,
      calMonth.month + 1,
      0
    ).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < startWeekday; i += 1) cells.push(null);
    for (let d = 1; d <= daysInMonth; d += 1) {
      cells.push(formatDateStrLocal(new Date(calMonth.year, calMonth.month, d)));
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [calMonth.year, calMonth.month]);

  const activeWeatherOpt =
    WEATHER_OPTIONS.find((w) => w.id === weatherPin.weather) ||
    WEATHER_OPTIONS[2];

  const getDriverSeasonPhoto = (driver: 'kook' | 'kik'): string => {
    const slotKey = `${driver}_${weatherPin.weather}` as DriverWeatherSlotId;
    return weatherAssets[slotKey] || DEFAULT_DRIVER_WEATHER_IMAGES[slotKey];
  };

  const kookIsDriving =
    normalizeStatus(driverStatus.kookStatus) !== 'at_foundation';
  const kikIsDriving =
    normalizeStatus(driverStatus.kikStatus) !== 'at_foundation';

  const visibleDriversForOt: ('kook' | 'kik')[] = useMemo(() => {
    if (isMasterAdmin) return ['kik', 'kook'];
    if (staffKey === 'kook') return ['kook'];
    if (staffKey === 'kik') return ['kik'];
    return [];
  }, [isMasterAdmin, staffKey]);

  const visibleOtRedemptions = useMemo(() => {
    if (isMasterAdmin) return otRedemptions;
    if (staffKey === 'kook' || staffKey === 'kik') {
      return otRedemptions.filter((r) => r.staffKey === staffKey);
    }
    return [];
  }, [isMasterAdmin, otRedemptions, staffKey]);

  const visibleOtLogs = useMemo(() => {
    if (isMasterAdmin) return otLogs;
    if (staffKey === 'kook' || staffKey === 'kik') {
      return otLogs.filter((l) => l.staffKey === staffKey);
    }
    return [];
  }, [isMasterAdmin, otLogs, staffKey]);

  const twelveMonthOptions = useMemo(() => {
    const list: {
      year: number;
      month: number;
      key: string;
      label: string;
    }[] = [];
    for (let i = 0; i < 12; i += 1) {
      const d = new Date(currentCalYear, currentCalMonthIdx + i, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      list.push({
        year: y,
        month: m,
        key: `${y}-${String(m + 1).padStart(2, '0')}`,
        label: `${THAI_MONTHS[m]} ${y + 543}`,
      });
    }
    return list;
  }, [currentCalYear, currentCalMonthIdx]);

  const max12MonthDateStr = useMemo(
    () =>
      formatDateStrLocal(
        new Date(currentCalYear, currentCalMonthIdx + 12, 0)
      ),
    [currentCalYear, currentCalMonthIdx]
  );

  const visibleUnavailRecords = useMemo(() => {
    if (canViewAllMonths) return unavailRecords;
    return unavailRecords.filter((r) => r.date.startsWith(currentMonthKey));
  }, [canViewAllMonths, unavailRecords, currentMonthKey]);

  const isLockDateSelectedBusy = unavailRecords.some(
    (r) => r.staffKey === targetDriver && r.date === lockDateInput
  );
  const isTodaySelectedDriverBusy = unavailRecords.some(
    (r) => r.staffKey === targetDriver && r.date === todayStr
  );
  const myLockedDrivingDates = useMemo(() => {
    return unavailRecords
      .filter(
        (r) =>
          r.staffKey === targetDriver &&
          r.date >= todayStr &&
          r.date <= max12MonthDateStr
      )
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [unavailRecords, targetDriver, todayStr, max12MonthDateStr]);

  const renderIdleTwinCard = () => (
    <div className="max-w-xl mx-auto rounded-3xl bg-[#EEF9F4] border-2 border-[#B6E4D4] p-4 sm:p-5 space-y-3.5 shadow-xs">
      <div className="flex flex-col items-center justify-center text-center gap-2">
        <span className="font-bold text-base sm:text-lg text-[#5C3A21] font-display">
          🐻 พี่กุ๊ก (KOOK) &amp; 🐻 พี่กิ๊ก (KIK)
        </span>
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <span className="rounded-xl bg-[#D8F2E8] border border-[#62B59E] px-3 py-1 text-xs font-bold text-[#287863]">
            🟢 ยังไม่ถูกเรียกใช้งาน (อยู่ที่มูลนิธิ 2 คน)
          </span>
          <span
            className={`rounded-xl border px-3 py-1 text-xs font-bold tabular-nums ${activeWeatherOpt.badgeCls}`}
          >
            {activeWeatherOpt.emoji} {activeWeatherOpt.shortLabel} ·{' '}
            {weatherPin.tempC}°C
          </span>
        </div>
      </div>

      {/* Bear-in-Car Interactive Image: Tap Left for KOOK, Right for KIK */}
      <div className="relative overflow-hidden rounded-2xl border-2 border-[#B6E4D4] bg-white aspect-square sm:aspect-[4/3]">
        <img
          src={DEFAULT_DRIVER_IMAGE}
          alt="พี่กุ๊ก KOOK และพี่กิ๊ก KIK พร้อมปฏิบัติหน้าที่"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover block select-none"
        />
        {weatherPin.weather === 'rain' && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden bg-[#1D4ED8]/10"
          >
            {RAIN_DROPS.map((drop, i) => (
              <span
                key={i}
                className="animate-rain-drop absolute -top-6 w-[2px] h-7 rounded-full bg-white/80 shadow-xs"
                style={{
                  left: drop.left,
                  animationDelay: drop.delay,
                  animationDuration: drop.dur,
                }}
              />
            ))}
          </div>
        )}

        {/* Clickable Bear Hotspots inside the Car */}
        <button
          type="button"
          onClick={() => openDriverLoginModal('kook')}
          aria-label="แตะที่รูปหมีพี่กุ๊ก (ด้านซ้าย) เพื่อเข้าสู่ระบบตั้งค่าขับรถ"
          title="แตะที่หมีพี่กุ๊ก (KOOK) เพื่อเข้าสู่ระบบคนขับรถ"
          className="group absolute inset-y-0 left-0 w-1/2 cursor-pointer bg-transparent hover:bg-white/10 active:bg-white/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#3B947C] transition-colors flex items-end justify-start p-2.5"
        >
          <span className="rounded-xl bg-white/85 backdrop-blur-xs border border-[#B6E4D4] px-2.5 py-1 text-[11px] font-bold text-[#5C3A21] shadow-xs opacity-90 group-hover:opacity-100 inline-flex items-center gap-1">
            <KeyRound className="w-3 h-3 text-[#287863]" />
            <span>หมีพี่กุ๊ก (KOOK)</span>
          </span>
        </button>

        <button
          type="button"
          onClick={() => openDriverLoginModal('kik')}
          aria-label="แตะที่รูปหมีพี่กิ๊ก (ด้านขวา) เพื่อเข้าสู่ระบบตั้งค่าขับรถ"
          title="แตะที่หมีพี่กิ๊ก (KIK) เพื่อเข้าสู่ระบบคนขับรถ"
          className="group absolute inset-y-0 right-0 w-1/2 cursor-pointer bg-transparent hover:bg-white/10 active:bg-white/20 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[#3B947C] transition-colors flex items-end justify-end p-2.5"
        >
          <span className="rounded-xl bg-white/85 backdrop-blur-xs border border-[#B6E4D4] px-2.5 py-1 text-[11px] font-bold text-[#5C3A21] shadow-xs opacity-90 group-hover:opacity-100 inline-flex items-center gap-1">
            <KeyRound className="w-3 h-3 text-[#287863]" />
            <span>หมีพี่กิ๊ก (KIK)</span>
          </span>
        </button>
      </div>

      <p className="text-[11px] text-center font-semibold text-[#287863]">
        🔑 แตะที่รูปหมีในรถ (ซ้าย: พี่กุ๊ก · ขวา: พี่กิ๊ก) เพื่อเข้าสู่ระบบตั้งค่าการขับรถและล็อควันขับรถ
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="relative rounded-2xl bg-white border-2 border-[#B6E4D4] px-3.5 py-2.5 shadow-xs">
          <div className="text-[11px] font-bold text-[#287863]">
            🌻 พี่กุ๊ก (KOOK)
          </div>
          <div className="text-xs sm:text-sm font-bold text-[#5C3A21] mt-0.5 break-words">
            {driverStatus.kookNote || 'อยู่ที่มูลนิธิ (พร้อมออกรถ)'}
          </div>
          {driverStatus.kookStartedAt && (
            <div className="mt-1 text-[11px] text-[#7C5C4C] flex items-center gap-1">
              <Clock className="w-3 h-3" />
              <span>อัปเดตเมื่อ {driverStatus.kookStartedAt}</span>
            </div>
          )}
        </div>

        <div className="relative rounded-2xl bg-white border-2 border-[#B6E4D4] px-3.5 py-2.5 shadow-xs">
          <div className="text-[11px] font-bold text-[#287863]">
            🦋 พี่กิ๊ก (KIK)
          </div>
          <div className="text-xs sm:text-sm font-bold text-[#5C3A21] mt-0.5 break-words">
            {driverStatus.kikNote || 'อยู่ที่มูลนิธิ (พร้อมออกรถ)'}
          </div>
          {driverStatus.kikStartedAt && (
            <div className="mt-1 text-[11px] text-[#7C5C4C] flex items-center gap-1">
              <Clock className="w-3 h-3" />
              <span>อัปเดตเมื่อ {driverStatus.kikStartedAt}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );

  const renderDriverLiveCard = (driver: 'kook' | 'kik') => {
    const isKook = driver === 'kook';
    const title = isKook ? 'พี่กุ๊ก (KOOK)' : 'พี่กิ๊ก (KIK)';
    const statusVal = isKook
      ? driverStatus.kookStatus
      : driverStatus.kikStatus;
    const noteText = isKook ? driverStatus.kookNote : driverStatus.kikNote;
    const startedAtStr = isKook
      ? driverStatus.kookStartedAt
      : driverStatus.kikStartedAt;
    const startedAtMs = isKook
      ? driverStatus.kookStartedAtMs || 0
      : driverStatus.kikStartedAtMs || 0;
    const norm = normalizeStatus(statusVal);
    const badge = getStatusBadgeInfo(statusVal);
    const isDriving = norm === 'driving_kids' || norm === 'driving_ot';
    const photoSrc = getDriverSeasonPhoto(driver);

    return (
      <div className="rounded-3xl bg-[#EEF9F4] border-2 border-[#B6E4D4] p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${badge.dotColor}`} />
            <span className="font-bold text-base sm:text-lg text-[#5C3A21] font-display truncate">
              {isKook ? '🌻 ' : '🦋 '}
              {title}
            </span>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold tabular-nums shrink-0 ${activeWeatherOpt.badgeCls}`}
          >
            <span>{activeWeatherOpt.emoji}</span>
            <span>{activeWeatherOpt.shortLabel}</span>
            <span>·</span>
            <span>{weatherPin.tempC}°C</span>
          </span>
        </div>

        {/* Clickable Seasonal Solo Photo + Live Weather Identity Overlay */}
        <button
          type="button"
          onClick={() => openDriverLoginModal(driver)}
          aria-label={`แตะรูป ${title} เพื่อเข้าสู่ระบบตั้งค่าขับรถ`}
          title={`แตะที่รูปหมี ${title} เพื่อเข้าสู่ระบบตั้งค่าขับรถ`}
          className="group relative block w-full overflow-hidden rounded-2xl border-2 border-[#B6E4D4] bg-white aspect-square cursor-pointer focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#3B947C]"
        >
          <img
            src={photoSrc}
            alt={`${title} สภาพอากาศ ${activeWeatherOpt.label} ${weatherPin.tempC}°C`}
            referrerPolicy="no-referrer"
            onError={(e) => {
              const target = e.currentTarget;
              if (target.dataset.fallbackApplied) return;
              target.dataset.fallbackApplied = '1';
              target.src = DEFAULT_DRIVER_IMAGE;
            }}
            className="w-full h-full object-cover block"
          />
          {weatherPin.weather === 'rain' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden bg-[#1D4ED8]/10"
            >
              {RAIN_DROPS.map((drop, i) => (
                <span
                  key={i}
                  className="animate-rain-drop absolute -top-6 w-[2px] h-7 rounded-full bg-white/80 shadow-xs"
                  style={{
                    left: drop.left,
                    animationDelay: drop.delay,
                    animationDuration: drop.dur,
                  }}
                />
              ))}
            </div>
          )}
          {weatherPin.weather === 'hot' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-linear-to-b from-[#F59E0B]/15 via-transparent to-transparent"
            />
          )}
          {weatherPin.weather === 'cold' && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-linear-to-b from-[#60A5FA]/15 via-transparent to-[#E0F2FE]/15"
            />
          )}
          <span
            className={`absolute top-2.5 left-2.5 rounded-xl border px-2.5 py-1 text-[11px] font-bold shadow-xs backdrop-blur-xs inline-flex items-center gap-1 tabular-nums ${activeWeatherOpt.badgeCls}`}
          >
            <span>{activeWeatherOpt.emoji}</span>
            <span>
              {activeWeatherOpt.shortLabel} {weatherPin.tempC}°C
            </span>
            <span className="opacity-75 font-semibold">· อ.ถลาง</span>
          </span>
          <span className="absolute bottom-2.5 right-2.5 rounded-xl bg-white/85 backdrop-blur-xs border border-[#B6E4D4] px-2.5 py-1 text-[11px] font-bold text-[#5C3A21] shadow-xs inline-flex items-center gap-1 opacity-90 group-hover:opacity-100">
            <KeyRound className="w-3 h-3 text-[#287863]" />
            <span>แตะเพื่อเข้าสู่ระบบ {isKook ? 'KOOK' : 'KIK'}</span>
          </span>
        </button>

        {/* White Rounded Speech Bubble */}
        <div className="relative rounded-2xl bg-white border-2 border-[#B6E4D4] px-3.5 py-2.5 shadow-xs">
          <div
            aria-hidden="true"
            className="absolute -top-2 left-6 w-3.5 h-3.5 rotate-45 bg-white border-l-2 border-t-2 border-[#B6E4D4]"
          />
          <div className="text-[11px] font-bold text-[#287863]">
            💬 สถานะ &amp; ปลายทางตอนนี้
          </div>
          <div className="text-sm font-bold text-[#5C3A21] mt-0.5 break-words">
            {noteText || 'อยู่ที่มูลนิธิ'}
          </div>
          {isDriving && startedAtMs > 0 ? (
            <div className="mt-1.5 inline-flex items-center gap-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] px-2.5 py-1 text-xs font-bold text-[#287863] tabular-nums">
              <Clock className="w-3.5 h-3.5" />
              <span>
                ออกรถมาแล้ว {formatDurationClock(nowMs - startedAtMs)}
              </span>
            </div>
          ) : (
            startedAtStr && (
              <div className="mt-1 text-[11px] text-[#7C5C4C] flex items-center gap-1">
                <Clock className="w-3 h-3" />
                <span>อัปเดตเมื่อ {startedAtStr}</span>
              </div>
            )
          )}
        </div>

        <div
          className={`rounded-xl border px-3 py-2 text-xs sm:text-sm font-bold ${badge.badgeClass}`}
        >
          {badge.label}
        </div>
      </div>
    );
  };

  const renderOtStarJarCard = (driver: 'kook' | 'kik') => {
    const isKook = driver === 'kook';
    const stats = otStatsByDriver[driver];
    const canSubmitRedeem =
      (staffKey === driver || isMasterAdmin) && stats.redeemableDays >= 1;
    const isRedeemFormOpen = redeemOpenFor === driver;

    return (
      <div
        key={driver}
        className={`rounded-3xl border-2 p-4 space-y-3 ${
          isKook
            ? 'bg-[#FFFDF5] border-[#F2D58B]'
            : 'bg-[#FFF9FC] border-[#F1BFE0]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-sm sm:text-base font-bold text-[#5C3A21] font-display">
              {isKook
                ? '🌻 กระปุกดาว OT พี่กุ๊ก (KOOK)'
                : '🦋 กระปุกดาว OT พี่กิ๊ก (KIK)'}
            </div>
            <p className="text-[11px] text-[#7C5C4C]">
              1 ชั่วโมง = 1 ดาว · ครบ 8 ดาว = แลกวันหยุดได้ 1 วัน
            </p>
          </div>
          {stats.activeSession && (
            <span className="rounded-xl bg-[#EAE0FA] border border-[#B194E5] px-2.5 py-1 text-[11px] font-bold text-[#5B3B99] tabular-nums animate-pulse">
              🌙 กำลังสะสมเวลา...
            </span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-white border border-[#E7ECE9] p-3">
            <div className="text-[11px] text-[#7C5C4C]">ยอดคงเหลือสุทธิ</div>
            <div className="text-base sm:text-lg font-bold text-[#5C3A21] tabular-nums mt-0.5">
              {formatHoursAndMinutes(stats.remainingMinutes)}
            </div>
          </div>
          <div
            className={`rounded-2xl bg-white border p-3 ${
              isKook ? 'border-[#F2D58B]' : 'border-[#F1BFE0]'
            }`}
          >
            <div className="text-[11px] text-[#7C5C4C]">
              สิทธิ์แลกวันหยุดสะสม
            </div>
            <div
              className={`text-base sm:text-lg font-bold tabular-nums mt-0.5 ${
                isKook ? 'text-[#B45309]' : 'text-[#9D174D]'
              }`}
            >
              แลกได้ {stats.redeemableDays} วัน{' '}
              <span className="text-xs font-semibold">
                · เศษ {stats.currentCycleHours.toFixed(1)} ชม.
              </span>
            </div>
          </div>
        </div>

        {/* 8-Star Progress Meter */}
        <div className="rounded-2xl bg-white border border-[#E7ECE9] p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-[#5C3A21]">
            <span>แถบดาวสะสมสู่ 8 ชม. (1 วัน)</span>
            <span className="tabular-nums text-[#287863]">
              {stats.starProgressPct}%
            </span>
          </div>
          <div className="grid grid-cols-8 gap-1">
            {Array.from({ length: 8 }, (_, idx) => {
              const filled = idx < stats.starsFilled;
              return (
                <div
                  key={idx}
                  className={`h-8 rounded-lg flex items-center justify-center border transition-all ${
                    filled
                      ? isKook
                        ? 'bg-[#FEF3C7] border-[#F59E0B] text-[#D97706]'
                        : 'bg-[#FCE7F3] border-[#EC4899] text-[#DB2777]'
                      : 'bg-[#F8FAF9] border-[#E5EAE7] text-[#C5D0CA]'
                  }`}
                >
                  <Star className={`w-4 h-4 ${filled ? 'fill-current' : ''}`} />
                </div>
              );
            })}
          </div>
          <div className="h-2 rounded-full bg-[#EEF3F0] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                isKook ? 'bg-[#F59E0B]' : 'bg-[#EC4899]'
              }`}
              style={{ width: `${stats.starProgressPct}%` }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px] text-[#5C3A21]">
          <div className="rounded-xl bg-white/80 border border-[#E5EAE7] px-3 py-1.5">
            <div className="text-[#7C5C4C]">สะสมทั้งหมด</div>
            <div className="font-bold tabular-nums">
              {formatHoursAndMinutes(stats.totalMinutes)} (
              {stats.completedTrips} รอบ)
            </div>
          </div>
          <div className="rounded-xl bg-white/80 border border-[#E5EAE7] px-3 py-1.5">
            <div className="text-[#7C5C4C]">แลกไปแล้ว</div>
            <div className="font-bold tabular-nums">
              {Math.floor(stats.usedHours / 8)} วัน ({stats.usedHours} ชม.)
            </div>
          </div>
        </div>

        {(staffKey === driver || isMasterAdmin) && (
          <div className="space-y-2 pt-1">
            {canSubmitRedeem ? (
              <button
                type="button"
                onClick={() =>
                  setRedeemOpenFor(isRedeemFormOpen ? null : driver)
                }
                className="w-full min-h-[42px] rounded-xl bg-[#3B947C] text-white font-bold text-xs px-4 py-2 flex items-center justify-center gap-1.5 hover:bg-[#2F7D68] transition-all"
              >
                <Gift className="w-4 h-4" />
                <span>
                  {isRedeemFormOpen
                    ? 'ปิดฟอร์มขอแลกวันหยุด'
                    : '🎁 ขอแลกวันหยุด (ใช้ 8 ชม. = 1 วัน)'}
                </span>
              </button>
            ) : (
              <div className="rounded-xl bg-white/70 border border-dashed border-[#C1E8DA] px-3 py-2 text-[11px] text-[#7C5C4C] text-center">
                สะสมเวลา OT อีก{' '}
                {Math.max(0, 8 - stats.currentCycleHours).toFixed(1)} ชม.
                เพื่อปลดล็อกสิทธิ์ขอแลกวันหยุด 1 วัน
              </div>
            )}

            {isRedeemFormOpen && (
              <div className="rounded-2xl bg-white border-2 border-[#3B947C] p-3 space-y-2.5">
                <div className="text-xs font-bold text-[#287863]">
                  เลือกวันที่ต้องการหยุดชดเชย OT (หัก 8 ชม.)
                </div>
                <input
                  type="date"
                  value={redeemDate}
                  min={todayStr}
                  onChange={(e) => setRedeemDate(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl bg-[#F6FCF9] border border-[#B6E4D4] px-3 text-xs font-semibold text-[#5C3A21]"
                />
                <input
                  type="text"
                  maxLength={200}
                  value={redeemNote}
                  onChange={(e) => setRedeemNote(e.target.value)}
                  placeholder="เหตุผล / หมายเหตุเพิ่มเติม (ถ้ามี)"
                  className="w-full min-h-[40px] rounded-xl bg-[#F6FCF9] border border-[#B6E4D4] px-3 text-xs text-[#5C3A21]"
                />
                <button
                  type="button"
                  disabled={submittingRedeem}
                  onClick={() => void handleRequestRedemption(driver)}
                  className="w-full min-h-[40px] rounded-xl bg-[#287863] text-white font-bold text-xs px-3 py-2 hover:bg-[#1E6150] disabled:opacity-50"
                >
                  {submittingRedeem
                    ? 'กำลังส่งคำขอ...'
                    : 'ยืนยันส่งคำขอแลกวันหยุดให้ผู้จัดการอนุมัติ'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <main className="max-w-5xl mx-auto px-3.5 sm:px-6 py-5 pb-safe space-y-5">
      {/* Header */}
      <div className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <BearAvatar className="w-12 h-12 shrink-0" />
          <div>
            <p className="text-sm font-bold text-[#287863]">
              {user
                ? `สวัสดี ${user.nickname}`
                : 'โหมดดูสถานะคนขับรถ (ทุกคนเข้าดูได้ไม่ต้องล็อกอิน)'}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-[#5C3A21] font-display">
              เช็คสถานะคนขับรถ (KOOK &amp; KIK)
            </h1>
            <p className="text-xs text-[#7C5C4C]">
              {canQuickUpdate
                ? 'ปลดล็อกโหมดคนขับแล้ว · กดอัปเดตออกรถ, ล็อควันขับรถ, และดูชั่วโมง OT ได้เลย'
                : 'ดูสถานะสด & ปฏิทินวันว่าง/ไม่ว่าง (พี่กุ๊ก/พี่กิ๊ก แตะรูปหมีในรถเพื่อล็อกอินตั้งค่า)'}
            </p>
          </div>
        </div>

        {user && (
          <div className="flex flex-wrap items-center gap-2">
            <ChangePinButton user={user} onPinChanged={onUserUpdated} />
            {canQuickUpdate && (
              <button
                type="button"
                onClick={() => setShowSeasonPhotoEditor((v) => !v)}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#5C3A21] inline-flex items-center justify-center gap-1.5 hover:bg-[#D8F2E8] transition-colors shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#287863]" />
                <span>ตั้งค่ารูปหมี 4 ฤดู</span>
              </button>
            )}
            {isMasterAdmin && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#5C3A21] inline-flex items-center justify-center gap-1.5 hover:bg-[#D8F2E8] transition-colors shrink-0"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-[#287863]" />
                <span>ตั้งค่าระบบ (1942)</span>
              </button>
            )}
            {onLogoutDriver && (
              <button
                type="button"
                onClick={() => {
                  onLogoutDriver();
                  setShowSeasonPhotoEditor(false);
                  setStatusMessage('ออกจากโหมดตั้งค่าแล้ว (กลับสู่โหมดดูอย่างเดียว)');
                }}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-xs font-bold text-[#8F2835] inline-flex items-center justify-center gap-1.5 hover:bg-[#FAD6DC] transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>ล็อค / ออกจากโหมดแก้ไข</span>
              </button>
            )}
          </div>
        )}
      </div>

      {statusMessage && (
        <BearAlertBox variant="success">
          <p className="font-semibold">{statusMessage}</p>
        </BearAlertBox>
      )}
      {errorMessage && (
        <BearAlertBox variant="error">
          <p className="font-semibold">{errorMessage}</p>
        </BearAlertBox>
      )}

      {/* Section 1: Thalang Weather Pin */}
      <section className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-5 shadow-xs space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#5C3A21] font-display">
              📌 ปักหมุดสภาพอากาศวันนี้ (ถลาง ภูเก็ต)
            </h2>
            <p className="text-xs text-[#7C5C4C]">
              อุณหภูมิปัจจุบัน{' '}
              <span className="font-bold text-[#287863] tabular-nums">
                {weatherPin.tempC}°C
              </span>{' '}
              · ปักหมุดโดย {weatherPin.pinnedByName} (
              {weatherPin.source === 'manual'
                ? 'กำหนดเอง'
                : 'Open-Meteo อัตโนมัติ'}
              )
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canQuickUpdate && (
              <button
                type="button"
                disabled={savingWeather}
                onClick={() => void handleSyncAutoWeather()}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#287863] inline-flex items-center gap-1 hover:bg-[#D8F2E8]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>ดึงค่าอัตโนมัติ</span>
              </button>
            )}
            {canManageDrivers && (
              <button
                type="button"
                onClick={requestResetWeatherPin}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-xs font-bold text-[#8F2835] inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>รีเซ็ตหมุดอากาศ</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadDriverPanel(false)}
              disabled={loading}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#287863] inline-flex items-center gap-1 hover:bg-[#D8F2E8]"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span>รีเฟรช</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {WEATHER_OPTIONS.map((opt) => {
            const active = weatherPin.weather === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                disabled={!canQuickUpdate || savingWeather}
                onClick={() => void handlePinWeather(opt.id)}
                className={`min-h-[48px] rounded-2xl border-2 px-3 py-2 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all disabled:cursor-default ${
                  active
                    ? `${opt.badgeCls} shadow-xs`
                    : 'bg-white border-[#C1E8DA] text-[#5C3A21] hover:bg-[#EEF9F4]'
                }`}
              >
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Section 2: Live KOOK & KIK Bear Cards + Quick Controls (when logged in) */}
      <section className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-6 shadow-sm space-y-5">
        {canManageDrivers && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-[#D5EFE5]">
            <span className="text-xs font-bold text-[#287863]">
              สถานะคนขับรถล่าสุด (KOOK &amp; KIK)
            </span>
            <button
              type="button"
              onClick={requestResetDriverStatus}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>รีเซ็ตสถานะคนขับเป็นค่าเริ่มต้น</span>
            </button>
          </div>
        )}

        {!kookIsDriving && !kikIsDriving ? (
          renderIdleTwinCard()
        ) : kookIsDriving && kikIsDriving ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {renderDriverLiveCard('kook')}
            {renderDriverLiveCard('kik')}
          </div>
        ) : (
          <div className="max-w-lg mx-auto space-y-2.5">
            {renderDriverLiveCard(kookIsDriving ? 'kook' : 'kik')}
            <div className="rounded-xl bg-[#EEF9F4] border border-[#C1E8DA] px-3.5 py-2 text-xs font-semibold text-[#5C3A21] text-center">
              🟢 {kookIsDriving ? 'พี่กิ๊ก (KIK)' : 'พี่กุ๊ก (KOOK)'}{' '}
              ยังสแตนด์บายอยู่ที่มูลนิธิ
            </div>
          </div>
        )}

        {/* Driver Quick Controls — ONLY visible after KOOK / KIK / 1942 logs in */}
        {canQuickUpdate && (
          <div className="rounded-2xl bg-[#EEF9F4] border-2 border-[#8FD0B9] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Unlock className="w-4 h-4 text-[#287863]" />
                <span className="text-xs sm:text-sm font-bold text-[#5C3A21]">
                  แผงกดอัปเดตการออกรถ (
                  {targetDriver === 'kook' ? 'พี่กุ๊ก KOOK' : 'พี่กิ๊ก KIK'})
                </span>
              </div>
              {isMasterAdmin && (
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white border border-[#B6E4D4]">
                  <button
                    type="button"
                    onClick={() => setTargetDriver('kook')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold ${
                      targetDriver === 'kook'
                        ? 'bg-[#3B947C] text-white'
                        : 'text-[#5C3A21]'
                    }`}
                  >
                    พี่กุ๊ก
                  </button>
                  <button
                    type="button"
                    onClick={() => setTargetDriver('kik')}
                    className={`px-3 py-1 rounded-lg text-xs font-bold ${
                      targetDriver === 'kik'
                        ? 'bg-[#3B947C] text-white'
                        : 'text-[#5C3A21]'
                    }`}
                  >
                    พี่กิ๊ก
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_DESTINATION_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setQuickNote(chip)}
                  className={`min-h-[34px] px-2.5 py-1 rounded-xl border text-xs font-bold transition-all ${
                    quickNote === chip
                      ? 'bg-[#3B947C] border-[#287863] text-white'
                      : 'bg-white border-[#C1E8DA] text-[#5C3A21] hover:bg-[#D8F2E8]'
                  }`}
                >
                  {chip}
                </button>
              ))}
            </div>

            <input
              type="text"
              maxLength={200}
              value={quickNote}
              onChange={(e) => setQuickNote(e.target.value)}
              placeholder="พิมพ์จุดหมายเพิ่มเติม (จะขึ้นในกรอบคำพูดของหมี)"
              className="w-full min-h-[44px] rounded-xl bg-white border border-[#B6E4D4] px-3.5 py-2 text-sm text-[#5C3A21] placeholder:text-[#8DA79D] focus:outline-none focus:border-[#3B947C]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={savingAction}
                onClick={() => void handleQuickAction('driving_kids')}
                className="min-h-[50px] rounded-xl bg-[#E59E25] text-white font-bold text-xs sm:text-sm px-3 py-2.5 flex items-center justify-center gap-1.5 hover:bg-[#CF8B18] active:scale-[0.98] transition-all disabled:opacity-50"
              >
                <Car className="w-4 h-4 shrink-0" />
                <span>ขับรถรับ-ส่งปกติ (แทนพี่แบงค์)</span>
              </button>

              <button
                type="button"
                disabled={savingAction}
                onClick={() => void handleQuickAction('driving_ot')}
                className="min-h-[50px] rounded-xl bg-[#8462C2] text-white font-bold text-xs sm:text-sm px-3 py-2.5 flex items-center justify-center gap-1.5 hover:bg-[#6E49B3] active:scale-[0.98] transition-all disabled:opacity-50"
              >
                <Moon className="w-4 h-4 shrink-0" />
                <span>ขับรถนอกเวลา / วันหยุด (OT สะสมดาว)</span>
              </button>

              <button
                type="button"
                disabled={savingAction}
                onClick={() => void handleQuickAction('at_foundation')}
                className="min-h-[50px] rounded-xl bg-[#3B947C] text-white font-bold text-xs sm:text-sm px-3 py-2.5 flex items-center justify-center gap-1.5 hover:bg-[#2F7D68] active:scale-[0.98] transition-all disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>ถึงที่ทำงาน / จอดรถแล้ว</span>
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Optional 4-Season Bear Photo Settings (visible when driver clicks "ตั้งค่ารูปหมี 4 ฤดู") */}
      {canQuickUpdate && showSeasonPhotoEditor && (
        <section className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#5C3A21] font-display">
                🎨 ตั้งค่ารูปการ์ตูนหมี 4 ฤดู (
                {targetDriver === 'kook' ? 'พี่กุ๊ก KOOK' : 'พี่กิ๊ก KIK'})
              </h2>
              <p className="text-xs text-[#7C5C4C]">
                เปลี่ยนรูปหมีประจำตัวตามสภาพอากาศ 4 ฤดู (ฝนตก / แดดจัด / แจ่มใส / หนาว)
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowSeasonPhotoEditor(false)}
              className="min-h-[34px] px-3 py-1 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#5C3A21]"
            >
              ปิดแผงตั้งค่ารูป
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {WEATHER_OPTIONS.map(({ id: mood, label }) => {
              const slotId = `${targetDriver}_${mood}` as DriverWeatherSlotId;
              const currentImg = weatherAssets[slotId];
              const busy = savingWeatherSlot === slotId;
              return (
                <div
                  key={slotId}
                  className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] p-2.5 space-y-2"
                >
                  <div className="text-xs font-bold text-[#5C3A21] text-center">
                    {label}
                  </div>
                  <div className="overflow-hidden rounded-xl border border-[#C1E8DA] bg-white aspect-square">
                    <img
                      src={currentImg || DEFAULT_DRIVER_WEATHER_IMAGES[slotId]}
                      alt={slotId}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover block"
                    />
                  </div>
                  <div className="flex flex-col gap-1">
                    <label className="min-h-[34px] rounded-lg bg-white border border-[#B6E4D4] px-2 py-1 flex items-center justify-center gap-1 text-[11px] font-bold text-[#287863] cursor-pointer hover:bg-[#D8F2E8]">
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>{busy ? 'กำลังบันทึก...' : 'อัปโหลดรูป'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={busy}
                        onChange={(e) =>
                          void handleUploadDriverSeasonSlot(slotId, e)
                        }
                        className="hidden"
                      />
                    </label>
                    {currentImg && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleResetDriverSeasonSlot(slotId)}
                        className="min-h-[30px] rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[10px] font-bold text-[#8F2835]"
                      >
                        ลบ / ใช้รูปหลัก
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Section 3: Personal OT Star Jar (ONLY visible to KOOK / KIK / Master Admin 1942) */}
      {canQuickUpdate &&
        visibleDriversForOt.length > 0 && (
          <section className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-6 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-bold text-[#5C3A21] font-display">
                  ✨ กระปุกสะสมดาว OT{' '}
                  {isMasterAdmin
                    ? '(แยกบุคคล)'
                    : staffKey === 'kook'
                    ? 'ส่วนตัว (พี่กุ๊ก KOOK)'
                    : 'ส่วนตัว (พี่กิ๊ก KIK)'}
                </h2>
                <p className="text-xs text-[#7C5C4C]">
                  กดเริ่มขับรถ OT เวลาจะนับเข้ากระปุกดาวทันทีแบบเรียลไทม์ (สะสมครบ 8 ชม. แลกวันหยุดได้ 1 วัน)
                </p>
              </div>
              {isMasterAdmin && (
                <button
                  type="button"
                  onClick={() => setShowOtManager((v) => !v)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#287863] inline-flex items-center gap-1.5 hover:bg-[#D8F2E8]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>จัดการ/แก้/ลบรอบ OT ({otLogs.length})</span>
                </button>
              )}
            </div>

            <div
              className={`grid grid-cols-1 ${
                visibleDriversForOt.length > 1 ? 'lg:grid-cols-2' : ''
              } gap-4`}
            >
              {visibleDriversForOt.map((drv) => renderOtStarJarCard(drv))}
            </div>

            {visibleOtRedemptions.length > 0 && (
              <div className="pt-3 border-t border-[#D5EFE5] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#5C3A21]">
                    {isMasterAdmin
                      ? 'คำขอแลกวันหยุด OT จากกระปุกดาว (สำหรับแอดมิน)'
                      : 'ประวัติคำขอแลกวันหยุด OT ของฉัน'}
                  </div>
                  {isMasterAdmin && otRedemptions.length > 0 && (
                    <button
                      type="button"
                      onClick={requestClearAllRedemptions}
                      className="min-h-[30px] px-2.5 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>ล้างประวัติแลกวันหยุด OT</span>
                    </button>
                  )}
                </div>
                <div className="space-y-2">
                  {visibleOtRedemptions.slice(0, 8).map((req) => (
                    <div
                      key={req.id}
                      className="rounded-2xl bg-[#EEF9F4] border border-[#C1E8DA] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#5C3A21]">
                          {req.nickname} · ขอหยุดวันที่ {req.targetDate}
                        </span>
                        <span className="ml-2 text-[11px] font-semibold text-[#7C5C4C]">
                          (หัก {req.hoursDeducted} ชม.)
                        </span>
                        <p className="text-[11px] text-[#7C5C4C] mt-0.5">
                          {req.note}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {req.status === 'pending' && isMasterAdmin ? (
                          <>
                            <button
                              type="button"
                              disabled={reviewingRedeemId === req.id}
                              onClick={() =>
                                void handleReviewRedemption(req, 'approved')
                              }
                              className="min-h-[34px] px-3 py-1 rounded-xl bg-[#3B947C] text-white font-bold inline-flex items-center gap-1 hover:bg-[#2F7D68]"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>อนุมัติแลกวันหยุด</span>
                            </button>
                            <button
                              type="button"
                              disabled={reviewingRedeemId === req.id}
                              onClick={() =>
                                void handleReviewRedemption(req, 'rejected')
                              }
                              className="min-h-[34px] px-3 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>ไม่อนุมัติ</span>
                            </button>
                          </>
                        ) : (
                          <span
                            className={`rounded-xl px-2.5 py-1 font-bold text-[11px] ${
                              req.status === 'approved'
                                ? 'bg-[#D8F2E8] text-[#287863]'
                                : req.status === 'rejected'
                                ? 'bg-[#FCE8EB] text-[#8F2835]'
                                : 'bg-[#FEF6E0] text-[#9A4300]'
                            }`}
                          >
                            {req.status === 'approved'
                              ? '✅ อนุมัติแล้ว'
                              : req.status === 'rejected'
                              ? '❌ ไม่อนุมัติ'
                              : '⏳ รออนุมัติ'}
                          </span>
                        )}
                        {isMasterAdmin && (
                          <button
                            type="button"
                            onClick={() => requestDeleteRedemption(req)}
                            aria-label="ลบคำขอแลกวันหยุด OT"
                            className="p-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {visibleOtLogs.length > 0 && !isMasterAdmin && (
              <div className="pt-3 border-t border-[#D5EFE5] space-y-2">
                <div className="text-xs font-bold text-[#5C3A21]">
                  รอบขับรถ OT สะสมล่าสุดของฉัน ({visibleOtLogs.length} รอบ)
                </div>
                <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                  {visibleOtLogs.slice(0, 8).map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl bg-[#EEF9F4] border border-[#C1E8DA] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-bold text-[#5C3A21]">
                          {log.dateKey} ·{' '}
                          {log.status === 'active'
                            ? 'กำลังจับเวลา...'
                            : formatHoursAndMinutes(log.durationMinutes)}
                        </span>
                        <p className="text-[11px] text-[#7C5C4C] truncate">
                          {log.note}
                        </p>
                      </div>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                          log.status === 'active'
                            ? 'bg-[#EAE0FA] text-[#5B3B99]'
                            : 'bg-[#D8F2E8] text-[#287863]'
                        }`}
                      >
                        {log.status === 'active' ? 'กำลังขับ OT' : 'สะสมแล้ว'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {isMasterAdmin && showOtManager && (
              <div className="pt-3 border-t border-[#D5EFE5] space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold text-[#287863]">
                    แก้ไข/ลบบันทึกเวลา OT รายรอบ (สำหรับแอดมิน)
                  </div>
                  {otLogs.length > 0 && (
                    <button
                      type="button"
                      onClick={requestClearAllOtLogs}
                      className="min-h-[32px] px-2.5 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>รีเซ็ตกระปุกดาว OT</span>
                    </button>
                  )}
                </div>
                {otLogs.length === 0 ? (
                  <p className="text-xs text-[#7C5C4C]">ยังไม่มีบันทึก OT</p>
                ) : (
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {otLogs.slice(0, 20).map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl bg-[#EEF9F4] border border-[#C1E8DA] p-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
                      >
                        {editingOtId === log.id ? (
                          <div className="w-full flex flex-wrap items-center gap-2">
                            <span className="font-bold text-[#5C3A21]">
                              {log.nickname} ({log.dateKey})
                            </span>
                            <input
                              type="number"
                              min={0}
                              max={1440}
                              value={editOtMinutes}
                              onChange={(e) => setEditOtMinutes(e.target.value)}
                              className="w-24 rounded-lg border border-[#B6E4D4] px-2 py-1 text-xs"
                              placeholder="นาที"
                            />
                            <input
                              type="text"
                              value={editOtNote}
                              onChange={(e) => setEditOtNote(e.target.value)}
                              className="flex-1 min-w-[140px] rounded-lg border border-[#B6E4D4] px-2 py-1 text-xs"
                              placeholder="หมายเหตุ"
                            />
                            <button
                              type="button"
                              disabled={savingOtEdit}
                              onClick={() => void handleSaveOtEdit(log.id)}
                              className="px-3 py-1 rounded-lg bg-[#3B947C] text-white font-bold"
                            >
                              บันทึก
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingOtId('')}
                              className="px-2.5 py-1 rounded-lg bg-white border border-[#C1E8DA] text-[#5C3A21]"
                            >
                              ยกเลิก
                            </button>
                          </div>
                        ) : (
                          <>
                            <div>
                              <span className="font-bold text-[#5C3A21]">
                                {log.nickname} · {log.dateKey} ·{' '}
                                {log.status === 'active'
                                  ? 'กำลังขับ OT'
                                  : formatHoursAndMinutes(log.durationMinutes)}
                              </span>
                              <p className="text-[11px] text-[#7C5C4C]">
                                {log.note}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingOtId(log.id);
                                  setEditOtMinutes(
                                    String(log.durationMinutes || 0)
                                  );
                                  setEditOtNote(log.note || '');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-white border border-[#B6E4D4] text-[#287863] font-bold"
                              >
                                แก้ไข
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteOtLog(log)}
                                className="px-2.5 py-1 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] font-bold"
                              >
                                ลบ
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

      {/* Section 4: Driver Unavailability & Driving-Day Lock Calendar */}
      <section className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#287863]" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#5C3A21] font-display">
                ปฏิทินเช็กวันว่าง / ล็อควันไม่ว่างออกรถ (🚫 ไม่ว่าง)
              </h2>
              <p className="text-xs text-[#7C5C4C]">
                {canQuickUpdate
                  ? `🔓 สิทธิ์ล็อควันขับรถเปิดอยู่ — ดูและแจ้งวันว่าง/ไม่ว่างได้ตลอด 12 เดือนสำหรับ ${
                      targetDriver === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก'
                    }`
                  : canManageDrivers
                  ? 'ดูปฏิทินคนขับรถได้ทั้ง 12 เดือน (แตะวันที่ที่ไม่ว่างเพื่อปลดล็อกได้)'
                  : `แสดงเฉพาะเดือนปัจจุบัน (${THAI_MONTHS[currentCalMonthIdx]} ${
                      currentCalYear + 543
                    }) · น้องๆ แตะวันว่างสีขาว หรือปุ่มขอรถเพื่อกรอก PIN 4 หลักส่งคำขอได้ทันที`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openKidRidePinModal()}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#3B947C] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm hover:bg-[#2F7D68] active:scale-[0.98] transition-all"
            >
              <Car className="w-4 h-4 shrink-0" />
              <span>🚗 ขอรบกวนพาไปข้างนอกหน่อยครับ/ค่ะ</span>
            </button>
            {canManageDrivers && unavailRecords.length > 0 && (
              <button
                type="button"
                onClick={requestClearAllUnavailability}
                className="min-h-[38px] px-3 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ล้างปฏิทินไม่ว่าง</span>
              </button>
            )}
            {canViewAllMonths ? (
              (() => {
                const curTotal = calMonth.year * 12 + calMonth.month;
                const minTotal = currentCalYear * 12 + currentCalMonthIdx;
                const maxTotal = minTotal + 11;
                const activeKey = `${calMonth.year}-${String(
                  calMonth.month + 1
                ).padStart(2, '0')}`;
                return (
                  <>
                    <button
                      type="button"
                      disabled={curTotal <= minTotal}
                      onClick={() =>
                        setCalMonth((p) =>
                          p.month === 0
                            ? { year: p.year - 1, month: 11 }
                            : { year: p.year, month: p.month - 1 }
                        )
                      }
                      aria-label="เดือนก่อนหน้า"
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] flex items-center justify-center disabled:opacity-40"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <select
                      aria-label="เลือกเดือนใน 12 เดือน"
                      value={activeKey}
                      onChange={(e) => {
                        const [y, m] = e.target.value.split('-').map(Number);
                        if (y && m) {
                          setCalMonth({ year: y, month: m - 1 });
                        }
                      }}
                      className="min-h-[38px] rounded-xl bg-white border border-[#B6E4D4] px-2.5 text-xs sm:text-sm font-bold text-[#5C3A21] focus:outline-none focus:border-[#3B947C]"
                    >
                      {twelveMonthOptions.map((opt) => (
                        <option key={opt.key} value={opt.key}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={curTotal >= maxTotal}
                      onClick={() =>
                        setCalMonth((p) =>
                          p.month === 11
                            ? { year: p.year + 1, month: 0 }
                            : { year: p.year, month: p.month + 1 }
                        )
                      }
                      aria-label="เดือนถัดไป"
                      className="min-h-[38px] min-w-[38px] rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] flex items-center justify-center disabled:opacity-40"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                );
              })()
            ) : (
              <span className="min-h-[36px] inline-flex items-center rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] px-3 text-xs sm:text-sm font-bold text-[#287863]">
                {THAI_MONTHS[currentCalMonthIdx]} {currentCalYear + 543} · เฉพาะเดือนนี้
              </span>
            )}
          </div>
        </div>

        {/* Quick Lock-Driving-Day Control Bar (only when KOOK / KIK / 1942 logged in) */}
        {canQuickUpdate && (
          <div className="rounded-2xl bg-[#EEF9F4] border border-[#8FD0B9] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs font-bold text-[#287863]">
                <Lock className="w-4 h-4 shrink-0" />
                <span>
                  แจ้งวันว่าง / ไม่ว่างล่วงหน้า 12 เดือน ({targetDriver === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก'})
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={togglingDate === todayStr}
                  onClick={() => void handleToggleDateUnavailability(todayStr)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all disabled:opacity-50 ${
                    isTodaySelectedDriverBusy
                      ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                      : 'bg-white border-[#B6E4D4] text-[#5C3A21] hover:bg-[#FCE8EB]'
                  }`}
                >
                  <Ban className="w-3.5 h-3.5" />
                  <span>
                    {isTodaySelectedDriverBusy
                      ? 'วันนี้ตั้งไม่ว่างอยู่ (แตะเพื่อยกเลิก)'
                      : 'ตั้งวันนี้ไม่ว่างออกรถ'}
                  </span>
                </button>
                <input
                  type="date"
                  min={todayStr}
                  max={max12MonthDateStr}
                  value={lockDateInput}
                  onChange={(e) => setLockDateInput(e.target.value)}
                  className="min-h-[38px] rounded-xl bg-white border border-[#B6E4D4] px-3 text-xs font-semibold text-[#5C3A21]"
                />
                <button
                  type="button"
                  disabled={!lockDateInput || togglingDate === lockDateInput}
                  onClick={() => void handleToggleDateUnavailability(lockDateInput)}
                  className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 transition-all disabled:opacity-50 ${
                    isLockDateSelectedBusy
                      ? 'bg-white border border-[#EFAFB7] text-[#8F2835] hover:bg-[#FCE8EB]'
                      : 'bg-[#3B947C] text-white hover:bg-[#2F7D68]'
                  }`}
                >
                  {isLockDateSelectedBusy ? (
                    <>
                      <Unlock className="w-3.5 h-3.5" />
                      <span>ปลดล็อควันนี้ (ตั้งเป็นว่าง)</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span>ล็อควันนี้ไม่ว่างออกรถ</span>
                    </>
                  )}
                </button>
              </div>
            </div>
            {myLockedDrivingDates.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1.5 border-t border-[#C1E8DA]/70">
                <span className="text-[11px] font-semibold text-[#287863] mr-1">
                  วันที่ตั้งไม่ว่างใน 12 เดือน ({myLockedDrivingDates.length}):
                </span>
                {myLockedDrivingDates.map((rec) => {
                  const [y, m, d] = rec.date.split('-');
                  const displayDate =
                    y && m && d ? `${d}-${m}-${y}` : rec.date;
                  return (
                    <button
                      key={rec.id}
                      type="button"
                      disabled={togglingDate === rec.date}
                      onClick={() => void handleToggleDateUnavailability(rec.date)}
                      className="rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] px-2.5 py-0.5 text-[11px] font-bold text-[#8F2835] hover:bg-[#FAD6DC] disabled:opacity-50 tabular-nums"
                    >
                      🚫 {displayDate} ×
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {calendarNotice && (
          <BearAlertBox variant="error">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold">{calendarNotice}</p>
              <button
                type="button"
                onClick={() => setCalendarNotice('')}
                aria-label="ปิดการแจ้งเตือนปฏิทิน"
                className="p-0.5 rounded hover:bg-black/5"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </BearAlertBox>
        )}

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#287863]">
          {THAI_WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {monthCells.map((dateStr, idx) => {
            if (!dateStr)
              return <div key={`empty-${idx}`} className="min-h-[58px]" />;
            const dayNum = Number(dateStr.split('-')[2]);
            const kookBusy = visibleUnavailRecords.some(
              (r) => r.staffKey === 'kook' && r.date === dateStr
            );
            const kikBusy = visibleUnavailRecords.some(
              (r) => r.staffKey === 'kik' && r.date === dateStr
            );
            const dayRides = rideRequests.filter(
              (r) => r.requestDate === dateStr
            );
            const isToday = dateStr === todayStr;
            const isPastDate = dateStr < todayStr;
            const isDriverOrManagerMode = canQuickUpdate || canManageDrivers;

            const handleCellClick = () => {
              if (isDriverOrManagerMode) {
                if (canQuickUpdate || (canManageDrivers && (kookBusy || kikBusy))) {
                  void handleToggleDateUnavailability(dateStr);
                }
                return;
              }
              if (kookBusy || kikBusy) {
                setCalendarNotice('วันดังกล่าวไม่ว่างออกรถ กรุณาเลือกวันอื่น');
                return;
              }
              if (isPastDate) {
                setCalendarNotice(
                  'ไม่สามารถขอรถย้อนหลังได้ กรุณาเลือกตั้งแต่วันนี้เป็นต้นไป'
                );
                return;
              }
              openKidRidePinModal(dateStr);
            };

            const cellDisabled =
              togglingDate === dateStr ||
              (isDriverOrManagerMode &&
                !canQuickUpdate &&
                !(kookBusy || kikBusy));

            return (
              <button
                key={dateStr}
                type="button"
                disabled={cellDisabled}
                onClick={handleCellClick}
                className={`min-h-[64px] rounded-xl border p-1 flex flex-col items-stretch justify-start text-left transition-all disabled:cursor-default ${
                  kookBusy || kikBusy
                    ? 'bg-[#FCE8EB] border-[#EFAFB7] hover:bg-[#FADCE1]'
                    : !isDriverOrManagerMode && isPastDate
                    ? 'bg-[#F8FAFC] border-[#E2E8F0] opacity-75'
                    : 'bg-white border-[#C1E8DA] hover:border-[#3B947C] hover:bg-[#F5FCF9]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span
                    className={`text-[11px] font-bold tabular-nums ${
                      isToday
                        ? 'px-1.5 py-0.5 rounded bg-[#3B947C] text-white'
                        : 'text-[#5C3A21]'
                    }`}
                  >
                    {dayNum}
                  </span>
                  {(kookBusy || kikBusy) && (
                    <Ban className="w-3 h-3 text-[#8F2835]" />
                  )}
                </div>
                <div className="mt-1 space-y-0.5">
                  {kookBusy && (
                    <div className="rounded px-1 py-0.5 bg-white/90 text-[#8F2835] text-[9px] font-bold truncate">
                      🚫 ไม่ว่าง (พี่กุ๊ก)
                    </div>
                  )}
                  {kikBusy && (
                    <div className="rounded px-1 py-0.5 bg-white/90 text-[#8F2835] text-[9px] font-bold truncate">
                      🚫 ไม่ว่าง (พี่กิ๊ก)
                    </div>
                  )}
                  {dayRides.slice(0, 2).map((req) => {
                    const pillCls =
                      req.status === 'approved'
                        ? 'bg-[#D8F2E8] text-[#1F6A55] border-[#8FD0B9]'
                        : req.status === 'rejected'
                        ? 'bg-[#FCE8EB] text-[#8F2835] border-[#EFAFB7]'
                        : 'bg-[#FFF4E0] text-[#9A5B13] border-[#F6C88A]';
                    const prefix =
                      req.status === 'approved'
                        ? '✅ อนุมัติ'
                        : req.status === 'rejected'
                        ? '❌ ไม่สะดวก'
                        : '🟠 รอตอบรับ';
                    return (
                      <div
                        key={req.id}
                        className={`rounded border px-1 py-0.5 text-[9px] font-bold truncate ${pillCls}`}
                      >
                        {prefix} ({req.nickname})
                      </div>
                    );
                  })}
                  {dayRides.length > 2 && (
                    <div className="text-[9px] font-bold text-[#7C5C4C] px-0.5">
                      +{dayRides.length - 2} คำขอ
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>

        {/* Ride Requests Inbox inside Section 4 */}
        <div className="pt-3 border-t border-[#C1E8DA] space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-[#5C3A21] font-display flex items-center gap-1.5">
                <Car className="w-4 h-4 text-[#287863]" />
                <span>กล่องรายการคำขอพาไปข้างนอก ({rideRequests.length})</span>
              </h3>
              <span className="rounded-lg bg-[#FFF4E0] border border-[#F6C88A] px-2 py-0.5 text-[11px] font-bold text-[#9A5B13] tabular-nums">
                🟠 รอตอบรับ{' '}
                {rideRequests.filter((r) => r.status === 'pending').length}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {!canReviewRideRequests && (
                <button
                  type="button"
                  onClick={() => {
                    setStaffReviewPinValue('');
                    setStaffReviewError('');
                    setStaffReviewShake(false);
                    setStaffReviewPinOpen(true);
                  }}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#EEF9F4] border border-[#8FD0B9] text-[#287863] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#D8F2E8]"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>เข้าสู่ระบบพี่เลี้ยง / คนขับรถ เพื่อตอบรับคำขอ</span>
                </button>
              )}
              {canManageDrivers && rideRequests.length > 0 && (
                <button
                  type="button"
                  onClick={requestClearAllRideRequests}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ล้างคำขอทั้งหมด</span>
                </button>
              )}
            </div>
          </div>

          {rideRequests.length === 0 ? (
            <div className="rounded-2xl bg-[#EEF9F4] border border-[#C1E8DA] p-3.5 text-xs text-[#7C5C4C]">
              ยังไม่มีคำขอพาไปข้างนอก — น้องๆ สามารถกดปุ่ม &ldquo;🚗 ขอรบกวนพาไปข้างนอกหน่อยครับ/ค่ะ&rdquo; หรือแตะวันว่างสีขาวบนปฏิทินได้เลย
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {rideRequests.map((req) => {
                const [y, m, d] = req.requestDate.split('-');
                const dateLabel =
                  y && m && d ? `${d}-${m}-${y}` : req.requestDate;
                const statusBadge =
                  req.status === 'approved'
                    ? {
                        cls: 'bg-[#D8F2E8] border-[#62B59E] text-[#1F6A55]',
                        text: '✅ อนุมัติพาไปได้',
                      }
                    : req.status === 'rejected'
                    ? {
                        cls: 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]',
                        text: '❌ ไม่สะดวก',
                      }
                    : {
                        cls: 'bg-[#FFF4E0] border-[#F6C88A] text-[#9A5B13]',
                        text: '🟠 รอตอบรับ',
                      };

                return (
                  <div
                    key={req.id}
                    className={`rounded-2xl border p-3.5 space-y-2 transition-all ${
                      req.status === 'pending'
                        ? 'bg-[#FFFDF8] border-[#F6C88A]'
                        : req.status === 'approved'
                        ? 'bg-[#F3FBF8] border-[#B6E4D4]'
                        : 'bg-[#FFF7F8] border-[#EFAFB7]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-bold text-[#5C3A21]">
                          น้อง{req.nickname}
                        </span>
                        <span
                          className={`rounded-lg border px-2 py-0.5 text-[11px] font-bold ${statusBadge.cls}`}
                        >
                          {statusBadge.text}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-[#287863] tabular-nums">
                          📅 {dateLabel}
                        </span>
                        {canManageDrivers && (
                          <button
                            type="button"
                            onClick={() => requestDeleteRideRequest(req)}
                            aria-label="ลบคำขอพาไปข้างนอก"
                            className="p-1 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-xs text-[#5C3A21] space-y-1">
                      <div className="flex items-center gap-1.5 font-semibold text-[#287863] tabular-nums">
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          เวลาไป {req.departTime} น. — กลับ {req.returnTime} น.
                        </span>
                      </div>
                      <div className="flex items-start gap-1.5">
                        <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#7C5C4C]" />
                        <span className="font-medium break-words">
                          {req.destination}
                        </span>
                      </div>
                    </div>

                    {req.status !== 'pending' && (
                      <div className="rounded-xl bg-white/80 border border-[#E2E8F0] px-2.5 py-1.5 text-[11px] text-[#5C3A21] space-y-0.5">
                        <div className="font-bold text-[#287863]">
                          ตอบรับโดย: {req.reviewedByName || 'พี่เลี้ยง/คนขับรถ'}
                        </div>
                        {req.replyNote && (
                          <div className="text-[#7C5C4C]">
                            หมายเหตุ: {req.replyNote}
                          </div>
                        )}
                      </div>
                    )}

                    {canReviewRideRequests && req.status === 'pending' && (
                      <div className="pt-1.5 border-t border-[#F3E2C6] space-y-2">
                        <input
                          type="text"
                          maxLength={200}
                          value={rideReplyNotes[req.id] || ''}
                          onChange={(e) =>
                            setRideReplyNotes((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          placeholder="ข้อความแจ้งกลับน้อง (ไม่บังคับ) เช่น รอหน้าบ้าน 09:00 น."
                          className="w-full min-h-[34px] rounded-xl bg-white border border-[#C1E8DA] px-2.5 text-xs text-[#5C3A21] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#3B947C]"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            disabled={reviewingRideId === req.id}
                            onClick={() =>
                              void handleReviewRideRequest(req, 'approved')
                            }
                            className="min-h-[38px] rounded-xl bg-[#3B947C] text-white text-xs font-bold inline-flex items-center justify-center gap-1 hover:bg-[#2F7D68] disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                            <span>✅ อนุมัติพาไปได้</span>
                          </button>
                          <button
                            type="button"
                            disabled={reviewingRideId === req.id}
                            onClick={() =>
                              void handleReviewRideRequest(req, 'rejected')
                            }
                            className="min-h-[38px] rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center justify-center gap-1 hover:bg-[#FAD6DC] disabled:opacity-50"
                          >
                            <XCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>❌ ไม่สะดวก (แจ้งกลับ)</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Section 5: Recent Driver Logs */}
      <section className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-6 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-bold text-[#5C3A21]">
            ประวัติการออกรถและกลับถึงมูลนิธิล่าสุด ({driverLogs.length})
          </div>
          {canManageDrivers && driverLogs.length > 0 && (
            <button
              type="button"
              onClick={requestClearAllDriverLogs}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>ล้างประวัติออกรถทั้งหมด</span>
            </button>
          )}
        </div>
        {driverLogs.length === 0 ? (
          <p className="text-xs text-[#7C5C4C]">
            ยังไม่มีประวัติการออกรถในระบบ
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {driverLogs.map((log) => {
              const badge = getStatusBadgeInfo(log.status);
              return (
                <div
                  key={log.id}
                  className="rounded-xl bg-[#EEF9F4] border border-[#C1E8DA] p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#5C3A21]">
                      {log.nickname} · {badge.label}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-[11px] font-semibold text-[#7C5C4C] tabular-nums">
                        {log.startedAt}
                      </span>
                      {canManageDrivers && (
                        <button
                          type="button"
                          onClick={() => requestDeleteDriverLog(log)}
                          aria-label="ลบประวัติออกรถ"
                          className="p-1 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-[#5C3A21]">{log.note || '-'}</div>
                  <div className="text-[11px] text-[#7C5C4C]">
                    บันทึกเมื่อ {formatThaiDateTime(log.createdAt)}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Bear-in-Car PIN Login Modal for KOOK & KIK */}
      {loginModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="เข้าสู่ระบบคนขับรถ"
          className="fixed inset-0 z-50 bg-[#3B2618]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#FBFEFD] border-2 border-[#8FD0B9] p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <BearAvatar className="w-10 h-10 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-[#5C3A21] font-display">
                    เข้าสู่ระบบคนขับรถ
                  </h2>
                  <p className="text-[11px] text-[#7C5C4C]">
                    เลือกชื่อคนขับและกรอกรหัส PIN 4 หลัก
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!modalChecking) setLoginModalOpen(false);
                }}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-[#5C3A21] hover:bg-[#D8F2E8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4]">
              <button
                type="button"
                disabled={modalChecking}
                onClick={() => {
                  setLoginModalDriver('kook');
                  setModalPin('');
                  setModalError('');
                }}
                className={`min-h-[38px] rounded-xl text-xs font-bold transition-all ${
                  loginModalDriver === 'kook'
                    ? 'bg-[#3B947C] text-white shadow-xs'
                    : 'text-[#5C3A21] hover:bg-white/70'
                }`}
              >
                🌻 พี่กุ๊ก (KOOK)
              </button>
              <button
                type="button"
                disabled={modalChecking}
                onClick={() => {
                  setLoginModalDriver('kik');
                  setModalPin('');
                  setModalError('');
                }}
                className={`min-h-[38px] rounded-xl text-xs font-bold transition-all ${
                  loginModalDriver === 'kik'
                    ? 'bg-[#3B947C] text-white shadow-xs'
                    : 'text-[#5C3A21] hover:bg-white/70'
                }`}
              >
                🦋 พี่กิ๊ก (KIK)
              </button>
            </div>

            <div className="text-center text-xs font-semibold text-[#287863]">
              ใส่รหัส PIN 4 หลักของ{' '}
              {loginModalDriver === 'kook' ? 'พี่กุ๊ก (KOOK)' : 'พี่กิ๊ก (KIK)'}
            </div>

            <div
              className={`grid grid-cols-4 gap-2 max-w-[220px] mx-auto ${
                modalShake ? 'animate-pin-shake' : ''
              }`}
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < modalPin.length;
                return (
                  <div
                    key={idx}
                    className={`h-12 rounded-2xl border-2 flex items-center justify-center transition-all ${
                      filled
                        ? 'bg-[#D8F2E8] border-[#3B947C] text-[#287863] scale-[1.03]'
                        : 'bg-white border-[#C1E8DA]'
                    }`}
                  >
                    {filled ? (
                      <BearPawIcon className="w-5 h-5" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[#B6E4D4]" />
                    )}
                  </div>
                );
              })}
            </div>

            {modalChecking && (
              <p className="text-center text-xs font-semibold text-[#287863]">
                กำลังตรวจสอบรหัส PIN...
              </p>
            )}

            {modalError && (
              <BearAlertBox variant="error">
                <p className="text-xs font-semibold">{modalError}</p>
              </BearAlertBox>
            )}

            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={modalChecking}
                  onClick={() => handleModalDigit(digit)}
                  className="min-h-[48px] rounded-2xl bg-white border-2 border-[#C1E8DA] text-lg font-bold text-[#4A2E20] tabular-nums hover:bg-[#EEF9F4] active:scale-95 transition-all disabled:opacity-50"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={modalChecking}
                onClick={() => {
                  setModalPin('');
                  setModalError('');
                }}
                className="min-h-[48px] rounded-2xl bg-[#EEF9F4] border-2 border-[#C1E8DA] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ล้าง</span>
              </button>
              <button
                type="button"
                disabled={modalChecking}
                onClick={() => handleModalDigit('0')}
                className="min-h-[48px] rounded-2xl bg-white border-2 border-[#C1E8DA] text-lg font-bold text-[#4A2E20] tabular-nums hover:bg-[#EEF9F4] active:scale-95 transition-all disabled:opacity-50"
              >
                0
              </button>
              <button
                type="button"
                disabled={modalChecking}
                onClick={() => setModalPin((prev) => prev.slice(0, -1))}
                aria-label="ลบตัวเลข"
                className="min-h-[48px] rounded-2xl bg-[#EEF9F4] border-2 border-[#C1E8DA] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
              >
                <Delete className="w-4 h-4" />
                <span>ลบ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kid 4-Digit PIN Modal for Ride Request */}
      {kidPinModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ยืนยันตัวตนผู้ขอด้วยรหัส PIN 4 หลัก"
          className="fixed inset-0 z-50 bg-[#3B2618]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#FBFEFD] border-2 border-[#8FD0B9] p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <BearAvatar className="w-10 h-10 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-[#5C3A21] font-display">
                    🚗 ขอรบกวนพาไปข้างนอก
                  </h2>
                  <p className="text-[11px] text-[#7C5C4C]">
                    กรอกรหัสผ่าน (PIN 4 หลัก) ของน้อง เพื่อดึงชื่อผู้ขออัตโนมัติ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!kidPinChecking) setKidPinModalOpen(false);
                }}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-[#5C3A21] hover:bg-[#D8F2E8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {pendingRideDate && (
              <div className="rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] px-3 py-1.5 text-center text-xs font-bold text-[#287863] tabular-nums">
                📅 วันที่เลือกขอรถ:{' '}
                {(() => {
                  const [y, m, d] = pendingRideDate.split('-');
                  return y && m && d ? `${d}-${m}-${y}` : pendingRideDate;
                })()}
              </div>
            )}

            <div
              className={`grid grid-cols-4 gap-2 max-w-[220px] mx-auto ${
                kidPinShake ? 'animate-pin-shake' : ''
              }`}
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < kidPinValue.length;
                return (
                  <div
                    key={idx}
                    className={`h-12 rounded-2xl border-2 flex items-center justify-center transition-all ${
                      filled
                        ? 'bg-[#D8F2E8] border-[#3B947C] text-[#287863] scale-[1.03]'
                        : 'bg-white border-[#C1E8DA]'
                    }`}
                  >
                    {filled ? (
                      <BearPawIcon className="w-5 h-5" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[#B6E4D4]" />
                    )}
                  </div>
                );
              })}
            </div>

            {kidPinChecking && (
              <p className="text-center text-xs font-semibold text-[#287863]">
                กำลังตรวจสอบรหัส PIN ของน้อง...
              </p>
            )}

            {kidPinError && (
              <BearAlertBox variant="error">
                <p className="text-xs font-semibold">{kidPinError}</p>
              </BearAlertBox>
            )}

            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={kidPinChecking}
                  onClick={() => handleKidPinDigit(digit)}
                  className="min-h-[48px] rounded-2xl bg-white border-2 border-[#C1E8DA] text-lg font-bold text-[#4A2E20] tabular-nums hover:bg-[#EEF9F4] active:scale-95 transition-all disabled:opacity-50"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={kidPinChecking}
                onClick={() => {
                  setKidPinValue('');
                  setKidPinError('');
                }}
                className="min-h-[48px] rounded-2xl bg-[#EEF9F4] border-2 border-[#C1E8DA] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ล้าง</span>
              </button>
              <button
                type="button"
                disabled={kidPinChecking}
                onClick={() => handleKidPinDigit('0')}
                className="min-h-[48px] rounded-2xl bg-white border-2 border-[#C1E8DA] text-lg font-bold text-[#4A2E20] tabular-nums hover:bg-[#EEF9F4] active:scale-95 transition-all disabled:opacity-50"
              >
                0
              </button>
              <button
                type="button"
                disabled={kidPinChecking}
                onClick={() => setKidPinValue((prev) => prev.slice(0, -1))}
                aria-label="ลบตัวเลข"
                className="min-h-[48px] rounded-2xl bg-[#EEF9F4] border-2 border-[#C1E8DA] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
              >
                <Delete className="w-4 h-4" />
                <span>ลบ</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Kid Ride Request Form Modal */}
      {rideFormOpen && verifiedRideKid && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ฟอร์มขอรบกวนพาไปข้างนอก"
          className="fixed inset-0 z-50 bg-[#3B2618]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSubmitRideRequest}
            className="w-full max-w-md rounded-3xl bg-[#FBFEFD] border-2 border-[#8FD0B9] p-5 shadow-xl space-y-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#D8F2E8] border border-[#8FD0B9] flex items-center justify-center text-[#287863] shrink-0">
                  <Car className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-[#5C3A21] font-display">
                    🚗 ขอรบกวนพาไปข้างนอกหน่อยครับ/ค่ะ
                  </h2>
                  <p className="text-[11px] text-[#7C5C4C]">
                    กรอกรายละเอียดสั้นๆ เพื่อส่งให้พี่เลี้ยงและคนขับรถตอบรับ
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!submittingRide) setRideFormOpen(false);
                }}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-[#5C3A21] hover:bg-[#D8F2E8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 1. ชื่อผู้ขอ (Auto-filled & Locked) */}
            <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-[11px] font-bold text-[#287863]">
                  1. ชื่อผู้ขอ (ยืนยันจากรหัส PIN แล้ว)
                </div>
                <div className="text-sm font-bold text-[#5C3A21]">
                  น้อง{verifiedRideKid.displayName}
                </div>
              </div>
              <span className="rounded-xl bg-[#D8F2E8] border border-[#62B59E] px-2.5 py-1 text-[11px] font-bold text-[#1F6A55] inline-flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>ยืนยันแล้ว</span>
              </span>
            </div>

            {/* 2. วันที่ต้องการไป */}
            <div className="space-y-1">
              <label
                htmlFor="ride-request-date"
                className="block text-xs font-bold text-[#5C3A21]"
              >
                2. วันที่ต้องการไป
              </label>
              <input
                id="ride-request-date"
                type="date"
                min={todayStr}
                max={max12MonthDateStr}
                value={rideRequestDate}
                onChange={(e) => {
                  setRideRequestDate(e.target.value);
                  setRideFormError('');
                }}
                className="w-full min-h-[42px] rounded-xl bg-white border-2 border-[#C1E8DA] px-3 text-sm font-semibold text-[#5C3A21] focus:outline-none focus:border-[#3B947C]"
              />
              {rideRequestDate &&
                isDateUnavailableOnCalendar(rideRequestDate) && (
                  <p className="text-xs font-bold text-[#8F2835]">
                    🚫 วันดังกล่าวไม่ว่างออกรถ กรุณาเลือกวันอื่น
                  </p>
                )}
            </div>

            {/* 3. จะไปไหน / เพื่ออะไร */}
            <div className="space-y-1">
              <label
                htmlFor="ride-destination"
                className="block text-xs font-bold text-[#5C3A21]"
              >
                3. จะไปไหน / เพื่ออะไร
              </label>
              <input
                id="ride-destination"
                type="text"
                maxLength={200}
                required
                value={rideDestination}
                onChange={(e) => {
                  setRideDestination(e.target.value);
                  setRideFormError('');
                }}
                placeholder="เช่น ไปซื้อของทำรายงาน, ไปหาหมอ, ไปทำธุระที่โรงเรียน"
                className="w-full min-h-[42px] rounded-xl bg-white border-2 border-[#C1E8DA] px-3 text-sm text-[#5C3A21] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#3B947C]"
              />
            </div>

            {/* 4. อยากไปกี่โมง & 5. กลับกี่โมง */}
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label
                  htmlFor="ride-depart-time"
                  className="block text-xs font-bold text-[#5C3A21]"
                >
                  4. อยากไปกี่โมง
                </label>
                <input
                  id="ride-depart-time"
                  type="time"
                  required
                  value={rideDepartTime}
                  onChange={(e) => {
                    setRideDepartTime(e.target.value);
                    setRideFormError('');
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-white border-2 border-[#C1E8DA] px-3 text-sm font-semibold text-[#5C3A21] tabular-nums focus:outline-none focus:border-[#3B947C]"
                />
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="ride-return-time"
                  className="block text-xs font-bold text-[#5C3A21]"
                >
                  5. กลับกี่โมง
                </label>
                <input
                  id="ride-return-time"
                  type="time"
                  required
                  value={rideReturnTime}
                  onChange={(e) => {
                    setRideReturnTime(e.target.value);
                    setRideFormError('');
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-white border-2 border-[#C1E8DA] px-3 text-sm font-semibold text-[#5C3A21] tabular-nums focus:outline-none focus:border-[#3B947C]"
                />
              </div>
            </div>

            {rideFormError && (
              <BearAlertBox variant="error">
                <p className="text-xs font-semibold">{rideFormError}</p>
              </BearAlertBox>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submittingRide}
                onClick={() => setRideFormOpen(false)}
                className="min-h-[42px] px-4 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#5C3A21] hover:bg-[#D8F2E8]"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={
                  submittingRide ||
                  !rideRequestDate ||
                  isDateUnavailableOnCalendar(rideRequestDate)
                }
                className="min-h-[42px] px-5 rounded-xl bg-[#3B947C] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 shadow-sm hover:bg-[#2F7D68] disabled:opacity-50"
              >
                <Send className="w-4 h-4 shrink-0" />
                <span>{submittingRide ? 'กำลังส่งคำขอ...' : 'ส่งคำขอ'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Staff / Nanny / Driver Quick PIN Login for Ride Request Inbox */}
      {staffReviewPinOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="เข้าสู่ระบบพี่เลี้ยงหรือคนขับรถเพื่อตอบรับคำขอ"
          className="fixed inset-0 z-50 bg-[#3B2618]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-[#FBFEFD] border-2 border-[#8FD0B9] p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <BearAvatar className="w-10 h-10 shrink-0" />
                <div>
                  <h2 className="text-base font-bold text-[#5C3A21] font-display">
                    เข้าสู่ระบบพี่เลี้ยง / คนขับรถ
                  </h2>
                  <p className="text-[11px] text-[#7C5C4C]">
                    กรอก PIN 4 หลัก เพื่ออนุมัติหรือแจ้งกลับคำขอพาไปข้างนอก
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!staffReviewChecking) setStaffReviewPinOpen(false);
                }}
                aria-label="ปิดหน้าต่าง"
                className="p-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-[#5C3A21] hover:bg-[#D8F2E8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div
              className={`grid grid-cols-4 gap-2 max-w-[220px] mx-auto ${
                staffReviewShake ? 'animate-pin-shake' : ''
              }`}
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < staffReviewPinValue.length;
                return (
                  <div
                    key={idx}
                    className={`h-12 rounded-2xl border-2 flex items-center justify-center transition-all ${
                      filled
                        ? 'bg-[#D8F2E8] border-[#3B947C] text-[#287863] scale-[1.03]'
                        : 'bg-white border-[#C1E8DA]'
                    }`}
                  >
                    {filled ? (
                      <BearPawIcon className="w-5 h-5" />
                    ) : (
                      <span className="w-2 h-2 rounded-full bg-[#B6E4D4]" />
                    )}
                  </div>
                );
              })}
            </div>

            {staffReviewChecking && (
              <p className="text-center text-xs font-semibold text-[#287863]">
                กำลังตรวจสอบรหัส PIN...
              </p>
            )}

            {staffReviewError && (
              <BearAlertBox variant="error">
                <p className="text-xs font-semibold">{staffReviewError}</p>
              </BearAlertBox>
            )}

            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={staffReviewChecking}
                  onClick={() => handleStaffReviewPinDigit(digit)}
                  className="min-h-[48px] rounded-2xl bg-white border-2 border-[#C1E8DA] text-lg font-bold text-[#4A2E20] tabular-nums hover:bg-[#EEF9F4] active:scale-95 transition-all disabled:opacity-50"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={staffReviewChecking}
                onClick={() => {
                  setStaffReviewPinValue('');
                  setStaffReviewError('');
                }}
                className="min-h-[48px] rounded-2xl bg-[#EEF9F4] border-2 border-[#C1E8DA] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ล้าง</span>
              </button>
              <button
                type="button"
                disabled={staffReviewChecking}
                onClick={() => handleStaffReviewPinDigit('0')}
                className="min-h-[48px] rounded-2xl bg-white border-2 border-[#C1E8DA] text-lg font-bold text-[#4A2E20] tabular-nums hover:bg-[#EEF9F4] active:scale-95 transition-all disabled:opacity-50"
              >
                0
              </button>
              <button
                type="button"
                disabled={staffReviewChecking}
                onClick={() =>
                  setStaffReviewPinValue((prev) => prev.slice(0, -1))
                }
                aria-label="ลบตัวเลข"
                className="min-h-[48px] rounded-2xl bg-[#EEF9F4] border-2 border-[#C1E8DA] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50"
              >
                <Delete className="w-4 h-4" />
                <span>ลบ</span>
              </button>
            </div>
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
