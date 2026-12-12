import { useEffect, useMemo, useState } from 'react';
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
  Edit3,
  Gift,
  Moon,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Snowflake,
  Sparkles,
  Star,
  Sun,
  Trash2,
  XCircle,
} from 'lucide-react';
import {
  DEFAULT_DRIVER_STATUS,
  DEFAULT_WEATHER_PIN,
  clearAllDriverLogs,
  clearAllDriverUnavailability,
  clearAllOtLogs,
  clearAllOtRedemptions,
  deleteDriverLog,
  deleteOtLogByAdmin,
  deleteOtRedemption,
  fetchDriverLogs,
  fetchDriverStatus,
  fetchDriverUnavailability,
  fetchDriverWeatherAssets,
  fetchOtLogs,
  fetchOtRedemptions,
  fetchThalangOpenMeteoWeather,
  fetchWeatherPin,
  resetDriverStatusToDefault,
  resetStaleMidnightDriversIfNeeded,
  resetWeatherPinToAuto,
  reviewOtRedemption,
  saveWeatherPin,
  startDriverSession,
  stopDriverSession,
  submitOtRedemption,
  subscribeDriverLogs,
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
  DriverStatusConfig,
  DriverStatusValue,
  DriverUnavailabilityRecord,
  DriverWeatherAssetsMap,
  DriverWeatherSlotId,
  OtLogRecord,
  OtRedemptionRecord,
  WeatherMood,
  WeatherPinConfig,
  isManagerUser,
} from '../types';
import { formatThaiDateTime, getTodayDateInput } from '../utils/imageCompress';
import { formatDateStrLocal, resolveStaffKey } from '../utils/rosterSchedule';
import { BearAlertBox, BearAvatar } from './BearIcons';
import { ChangePinButton } from './ChangePinModal';
import { ConfirmActionModal, ConfirmActionState } from './ConfirmActionModal';

interface DriverStatusPageProps {
  user: BarnhemUser;
  onOpenSettings: () => void;
  onUserUpdated?: (updated: BarnhemUser) => void;
}

type NormalizedDriverStatus = 'at_foundation' | 'driving_kids' | 'driving_ot';

const DEFAULT_DRIVER_IMAGE =
  '/assets/aistudio/Gemini_Generated_Image_ftudq8ftudq8ftud_405e9f35.jpeg';

const WEATHER_OPTIONS: {
  id: WeatherMood;
  label: string;
  emoji: string;
  Icon: React.ComponentType<{ className?: string }>;
  badgeCls: string;
}[] = [
  {
    id: 'rain',
    label: '🌧️ ฝนตก',
    emoji: '🌧️',
    Icon: CloudRain,
    badgeCls: 'bg-[#E3F2FD] border-[#90CAF9] text-[#1565C0]',
  },
  {
    id: 'hot',
    label: '☀️ แดดจัด (เหงื่อตก)',
    emoji: '☀️',
    Icon: Sun,
    badgeCls: 'bg-[#FFF3E0] border-[#FFB74D] text-[#B45309]',
  },
  {
    id: 'clear',
    label: '⛅ แจ่มใส',
    emoji: '⛅',
    Icon: CloudSun,
    badgeCls: 'bg-[#E8F8F2] border-[#8FD0B9] text-[#287863]',
  },
  {
    id: 'cold',
    label: '❄️ อากาศหนาว',
    emoji: '❄️',
    Icon: Snowflake,
    badgeCls: 'bg-[#EEF6FB] border-[#B3D8F2] text-[#2B6CB0]',
  },
];

const QUICK_DESTINATION_CHIPS = [
  '🏫 รับ-ส่งโรงเรียน',
  '🏥 พาน้องหาหมอ',
  '🛒 ซื้อของเข้าบ้าน',
  '✈️ รับ-ส่งสนามบิน',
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

function formatHoursAndMinutes(totalMinutesFloat: number): string {
  const cleanMins = Math.max(0, Math.floor(totalMinutesFloat));
  const hrs = Math.floor(cleanMins / 60);
  const mins = cleanMins % 60;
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
}: DriverStatusPageProps) {
  const staffKey = useMemo(() => resolveStaffKey(user), [user]);
  const isMasterAdmin = Boolean(user.isMasterAdmin || user.pin === '1942');
  const isManager = !isMasterAdmin && isManagerUser(user);
  const canManageDrivers = isMasterAdmin || isManager;
  const canQuickUpdate =
    staffKey === 'kook' || staffKey === 'kik' || isMasterAdmin;

  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [targetDriver, setTargetDriver] = useState<'kook' | 'kik'>(
    staffKey === 'kik' ? 'kik' : 'kook'
  );
  useEffect(() => {
    if (staffKey === 'kook' || staffKey === 'kik') {
      setTargetDriver(staffKey);
    }
  }, [staffKey]);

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
  const [otLogs, setOtLogs] = useState<OtLogRecord[]>([]);
  const [otRedemptions, setOtRedemptions] = useState<OtRedemptionRecord[]>([]);

  const [quickNote, setQuickNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savingWeather, setSavingWeather] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Calendar state for driver unavailability
  const todayStr = getTodayDateInput();
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });
  const [togglingDate, setTogglingDate] = useState('');

  // OT Redemption state per driver
  const [redeemOpenFor, setRedeemOpenFor] = useState<'kook' | 'kik' | null>(
    null
  );
  const [redeemDate, setRedeemDate] = useState(todayStr);
  const [redeemNote, setRedeemNote] = useState('');
  const [submittingRedeem, setSubmittingRedeem] = useState(false);
  const [reviewingRedeemId, setReviewingRedeemId] = useState('');

  // Admin 1942 OT trip editor state
  const [showOtManager, setShowOtManager] = useState(false);
  const [editingOtId, setEditingOtId] = useState('');
  const [editOtMinutes, setEditOtMinutes] = useState(60);
  const [editOtNote, setEditOtNote] = useState('');
  const [savingOtEdit, setSavingOtEdit] = useState(false);

  const loadDriverPanel = async (syncWeather = true) => {
    setLoading(true);
    setErrorMessage('');
    try {
      const [
        statusData,
        logs,
        pinData,
        assets,
        unavails,
        ots,
        redemptions,
      ] = await Promise.all([
        fetchDriverStatus(),
        fetchDriverLogs(20),
        fetchWeatherPin(),
        fetchDriverWeatherAssets(),
        fetchDriverUnavailability(),
        fetchOtLogs(150),
        fetchOtRedemptions(60),
      ]);

      const didReset = await resetStaleMidnightDriversIfNeeded(
        statusData,
        ots,
        user.pin
      );

      let finalStatus = statusData;
      let finalOts = ots;
      if (didReset) {
        [finalStatus, finalOts] = await Promise.all([
          fetchDriverStatus(),
          fetchOtLogs(150),
        ]);
      }

      setDriverStatus(finalStatus);
      setDriverLogs(logs);
      setWeatherAssets(assets);
      setUnavailRecords(unavails);
      setOtLogs(finalOts);
      setOtRedemptions(redemptions);

      const pinnedDateKey = getTimestampDateKey(pinData?.updatedAt);
      const isManualToday =
        pinData?.source === 'manual' && pinnedDateKey === getTodayDateInput();

      if (pinData && isManualToday) {
        setWeatherPin(pinData);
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
          void saveWeatherPin({
            weather: autoW.weather,
            tempC: autoW.tempC,
            source: 'auto',
            pinnedByName: 'ระบบอัตโนมัติ (อ.ถลาง)',
            updatedByPin: user.pin,
          });
        } else if (pinData) {
          setWeatherPin(pinData);
        }
      } else if (pinData) {
        setWeatherPin(pinData);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดสถานะคนขับรถได้'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDriverPanel(true);
    const handleSubErr = (err: Error) => {
      setErrorMessage(err.message || 'ไม่สามารถเชื่อมต่อข้อมูลคนขับรถแบบเรียลไทม์ได้');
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
    const unsubOt = subscribeOtLogs(
      150,
      (logs) => setOtLogs(logs),
      handleSubErr
    );
    const unsubRedeem = subscribeOtRedemptions(
      60,
      (items) => setOtRedemptions(items),
      handleSubErr
    );

    return () => {
      unsubStatus();
      unsubLogs();
      unsubWeather();
      unsubAssets();
      unsubUnavail();
      unsubOt();
      unsubRedeem();
    };
  }, []);

  const handlePinWeather = async (mood: WeatherMood) => {
    if (!canQuickUpdate) return;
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
    if (!canQuickUpdate) return;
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

  const handleQuickAction = async (nextStatus: NormalizedDriverStatus) => {
    if (!canQuickUpdate) return;
    setSaving(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      if (nextStatus === 'at_foundation') {
        await stopDriverSession({
          driverKey: targetDriver,
          note: quickNote.trim() || 'ถึงที่ทำงาน / จอดรถแล้ว',
          pin: user.pin,
        });
      } else {
        await startDriverSession({
          driverKey: targetDriver,
          mode: nextStatus,
          note: quickNote,
          pin: user.pin,
        });
      }
      setQuickNote('');
      await loadDriverPanel(false);
      setStatusMessage(
        `อัปเดตสถานะ ${
          targetDriver === 'kook' ? 'พี่กุ๊ก (KOOK)' : 'พี่กิ๊ก (KIK)'
        } เรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกสถานะคนขับรถได้'
      );
    } finally {
      setSaving(false);
    }
  };

  // Compute Live OT Star Jar Metrics per Driver
  const otStatsByDriver = useMemo(() => {
    const computeFor = (driverKey: 'kook' | 'kik') => {
      const driverOtLogs = otLogs.filter((l) => l.staffKey === driverKey);
      let completedMinutes = 0;
      let activeMinutes = 0;
      let activeTripCount = 0;

      for (const l of driverOtLogs) {
        if (l.status === 'active') {
          activeTripCount += 1;
          activeMinutes += Math.max(0, (nowMs - l.startedAtMs) / 60000);
        } else {
          completedMinutes += Math.max(0, Number(l.durationMinutes) || 0);
        }
      }

      const totalMinutes = completedMinutes + activeMinutes;
      const approvedRedeemHours = otRedemptions
        .filter((r) => r.staffKey === driverKey && r.status === 'approved')
        .reduce((sum, r) => sum + (Number(r.hoursDeducted) || 8), 0);
      const pendingRedeemHours = otRedemptions
        .filter((r) => r.staffKey === driverKey && r.status === 'pending')
        .reduce((sum, r) => sum + (Number(r.hoursDeducted) || 8), 0);

      const netRemainingMinutes = Math.max(
        0,
        totalMinutes - approvedRedeemHours * 60
      );
      const availableToRequestMinutes = Math.max(
        0,
        netRemainingMinutes - pendingRedeemHours * 60
      );

      const netRemainingHours = netRemainingMinutes / 60;
      const exchangeableDays = Math.floor(netRemainingHours / 8);
      const remainderHours = netRemainingHours % 8;
      const filledStars = Math.min(8, Math.floor(remainderHours));
      const starProgressPct = Math.min(100, (remainderHours / 8) * 100);

      return {
        totalMinutes,
        netRemainingMinutes,
        availableToRequestMinutes,
        approvedRedeemHours,
        pendingRedeemHours,
        exchangeableDays,
        remainderHours,
        filledStars,
        starProgressPct,
        hasActiveOt: activeTripCount > 0,
        tripCount: driverOtLogs.length,
      };
    };

    return {
      kik: computeFor('kik'),
      kook: computeFor('kook'),
    };
  }, [otLogs, otRedemptions, nowMs]);

  const handleRequestRedemption = async (driverKey: 'kook' | 'kik') => {
    setSubmittingRedeem(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await submitOtRedemption({
        staffKey: driverKey,
        nickname: driverKey === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก',
        targetDate: redeemDate || todayStr,
        note: redeemNote,
        requestedByPin: user.pin,
      });
      setRedeemOpenFor(null);
      setRedeemNote('');
      await loadDriverPanel(false);
      setStatusMessage(
        `ส่งคำขอแลกวันหยุดชดเชย OT (8 ชม. = 1 วัน) ของ ${
          driverKey === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก'
        } เรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถส่งคำขอแลกวันหยุดได้'
      );
    } finally {
      setSubmittingRedeem(false);
    }
  };

  const handleReviewRedemption = async (
    redemption: OtRedemptionRecord,
    status: 'approved' | 'rejected'
  ) => {
    setReviewingRedeemId(redemption.id);
    setErrorMessage('');
    setStatusMessage('');
    try {
      await reviewOtRedemption({
        redemption,
        status,
        reviewedByPin: user.pin,
      });
      await loadDriverPanel(false);
      setStatusMessage(
        status === 'approved'
          ? `อนุมัติแลกวันหยุด OT ของ ${redemption.nickname} แล้ว และลงวันหยุดสีเขียวในปฏิทินวันที่ ${redemption.targetDate} เรียบร้อย`
          : `ปฏิเสธคำขอแลกวันหยุด OT ของ ${redemption.nickname} แล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถดำเนินการอนุมัติได้'
      );
    } finally {
      setReviewingRedeemId('');
    }
  };

  const handleToggleDateUnavailability = async (dateStr: string) => {
    if (!canQuickUpdate && !canManageDrivers) return;
    const activeKey: 'kook' | 'kik' = targetDriver;
    const existing = unavailRecords.some(
      (r) => r.staffKey === activeKey && r.date === dateStr
    );
    const otherKey: 'kook' | 'kik' = activeKey === 'kook' ? 'kik' : 'kook';
    const otherExisting = unavailRecords.some(
      (r) => r.staffKey === otherKey && r.date === dateStr
    );

    if (canManageDrivers && !canQuickUpdate) {
      const targetToRemove = existing ? activeKey : otherExisting ? otherKey : null;
      if (!targetToRemove) return;
      const driverLabel = targetToRemove === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก';
      setConfirmAction({
        title: 'ยืนยันลบวันไม่ว่างคนขับรถ',
        description: `ต้องการลบสถานะ "ไม่ว่าง" วันที่ ${dateStr} ของ ${driverLabel} ออกจากปฏิทินใช่หรือไม่?`,
        confirmLabel: 'ยืนยันลบวันไม่ว่าง',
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
            setStatusMessage(`ลบวันไม่ว่างวันที่ ${dateStr} ของ ${driverLabel} เรียบร้อยแล้ว`);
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
        title: 'ยืนยันลบวันไม่ว่างคนขับรถ',
        description: `ต้องการลบสถานะ "ไม่ว่าง" วันที่ ${dateStr} ของ ${driverLabel} ออกจากปฏิทินใช่หรือไม่?`,
        confirmLabel: 'ยืนยันลบวันไม่ว่าง',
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
      await toggleDriverUnavailability({
        staffKey: activeKey,
        nickname: activeKey === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก',
        date: dateStr,
        createdByPin: user.pin,
        currentlyUnavailable: false,
      });
      await loadDriverPanel(false);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตปฏิทินคนขับรถได้'
      );
    } finally {
      setTogglingDate('');
    }
  };

  const handleSaveOtEdit = async (id: string) => {
    setSavingOtEdit(true);
    setErrorMessage('');
    try {
      await updateOtLogByAdmin({
        id,
        durationMinutes: editOtMinutes,
        note: editOtNote,
        updatedByPin: user.pin,
      });
      setEditingOtId('');
      await loadDriverPanel(false);
      setStatusMessage('แก้ไขเวลา OT เรียบร้อยแล้ว');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถแก้ไขรายการ OT ได้'
      );
    } finally {
      setSavingOtEdit(false);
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

  const handleDeleteOtLog = (log: OtLogRecord) => {
    setConfirmAction({
      title: 'ยืนยันลบรอบขับรถ OT',
      description: `ต้องการลบรายการขับรถ OT ของ ${log.nickname} วันที่ ${log.dateKey} (${
        log.status === 'active' ? 'กำลังขับอยู่' : `${log.durationMinutes} นาที`
      }) ออกจากกระปุกดาว OT ใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบรอบ OT',
      onConfirm: async () => {
        setSavingOtEdit(true);
        try {
          await deleteOtLogByAdmin(log.id);
          await loadDriverPanel(false);
          setStatusMessage('ลบรายการ OT เรียบร้อยแล้ว');
        } finally {
          setSavingOtEdit(false);
        }
      },
    });
  };

  const requestResetWeatherPin = () => {
    setConfirmAction({
      title: 'ยืนยันรีเซ็ตหมุดสภาพอากาศ',
      description: 'ต้องการรีเซ็ตหมุดสภาพอากาศกลับเป็นค่าเริ่มต้นอัตโนมัติ (แจ่มใส 30°C) ใช่หรือไม่?',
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
    setConfirmAction({
      title: 'ยืนยันรีเซ็ตสถานะคนขับรถทั้งหมด',
      description: 'ต้องการรีเซ็ตสถานะของ พี่กุ๊ก (KOOK) และ พี่กิ๊ก (KIK) กลับเป็น "อยู่ที่มูลนิธิ (พร้อมออกรถ)" ใช่หรือไม่?',
      confirmLabel: 'ยืนยันรีเซ็ตสถานะคนขับ',
      tone: 'warning',
      onConfirm: async () => {
        await resetDriverStatusToDefault(user.pin);
        await loadDriverPanel(false);
        setStatusMessage('รีเซ็ตสถานะคนขับรถกลับเป็นค่าเริ่มต้นเรียบร้อยแล้ว');
      },
    });
  };

  const requestClearAllOtLogs = () => {
    setConfirmAction({
      title: 'ยืนยันล้างกระปุกดาวและรอบ OT ทั้งหมด',
      description: `ต้องการลบประวัติรอบขับรถ OT ทั้งหมด (${otLogs.length} รายการ) เพื่อรีเซ็ตกระปุกสะสมดาว OT ของพี่กุ๊กและพี่กิ๊กใหม่ทั้งหมดใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างประวัติ OT ทั้งหมด',
      onConfirm: async () => {
        const count = await clearAllOtLogs();
        setOtLogs([]);
        await loadDriverPanel(false);
        setStatusMessage(`ล้างประวัติรอบ OT แล้ว ${count} รายการ`);
      },
    });
  };

  const requestDeleteRedemption = (item: OtRedemptionRecord) => {
    setConfirmAction({
      title: 'ยืนยันลบประวัติคำขอแลก OT',
      description: `ต้องการลบรายการขอแลกวันหยุด OT ของ ${item.nickname} วันที่ ${item.targetDate} ออกจากระบบใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบคำขอ',
      onConfirm: async () => {
        await deleteOtRedemption(item.id);
        await loadDriverPanel(false);
        setStatusMessage(`ลบรายการขอแลก OT ของ ${item.nickname} เรียบร้อยแล้ว`);
      },
    });
  };

  const requestClearAllRedemptions = () => {
    setConfirmAction({
      title: 'ยืนยันล้างคำขอแลกวันหยุด OT ทั้งหมด',
      description: `ต้องการลบประวัติคำขอแลกวันหยุด OT ทั้งหมด (${otRedemptions.length} รายการ) ออกจากระบบใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างคำขอทั้งหมด',
      onConfirm: async () => {
        const count = await clearAllOtRedemptions();
        setOtRedemptions([]);
        await loadDriverPanel(false);
        setStatusMessage(`ล้างประวัติคำขอแลก OT แล้ว ${count} รายการ`);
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

  const kookIsDriving = normalizeStatus(driverStatus.kookStatus) !== 'at_foundation';
  const kikIsDriving = normalizeStatus(driverStatus.kikStatus) !== 'at_foundation';

  const renderIdleTwinCard = () => (
    <div className="max-w-xl mx-auto rounded-3xl bg-[#EEF9F4] border-2 border-[#B6E4D4] p-4 sm:p-5 space-y-3.5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-bold text-base sm:text-lg text-[#5C3A21] font-display">
          🌻 พี่กุ๊ก (KOOK) &amp; 🦋 พี่กิ๊ก (KIK)
        </span>
        <span className="rounded-xl bg-[#D8F2E8] border border-[#62B59E] px-3 py-1 text-xs font-bold text-[#287863]">
          🟢 ยังไม่ถูกเรียกใช้งาน (อยู่ที่มูลนิธิ 2 คน)
        </span>
      </div>

      <div className="relative overflow-hidden rounded-2xl border-2 border-[#B6E4D4] bg-white aspect-square sm:aspect-[4/3]">
        <img
          src={DEFAULT_DRIVER_IMAGE}
          alt="พี่กุ๊ก KOOK และพี่กิ๊ก KIK พร้อมปฏิบัติหน้าที่"
          referrerPolicy="no-referrer"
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
      </div>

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
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-base sm:text-lg text-[#5C3A21] font-display">
            {isKook ? '🌻 ' : '🦋 '}
            {title}
          </span>
          <span className={`w-3 h-3 rounded-full ${badge.dotColor}`} />
        </div>

        {/* Seasonal Solo Photo + Rain Overlay */}
        <div className="relative overflow-hidden rounded-2xl border-2 border-[#B6E4D4] bg-white aspect-square">
          <img
            src={photoSrc}
            alt={`${title} สภาพอากาศ ${activeWeatherOpt.label}`}
            referrerPolicy="no-referrer"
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
        </div>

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
              <span>ออกรถมาแล้ว {formatDurationClock(nowMs - startedAtMs)}</span>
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

  const renderOtStarJarCard = (driver: 'kik' | 'kook') => {
    const isKik = driver === 'kik';
    const stats = otStatsByDriver[driver];
    const canRedeemThis =
      (isMasterAdmin || staffKey === driver) &&
      stats.availableToRequestMinutes >= 480;

    const cardColors = isKik
      ? 'bg-[#FDF1F5] border-[#F2C4D0]'
      : 'bg-[#FEF9E8] border-[#EFE0AC]';
    const accentBadge = isKik
      ? 'bg-white border-[#F2C4D0] text-[#9D3254]'
      : 'bg-white border-[#EFE0AC] text-[#8F6814]';
    const progressFill = isKik ? 'bg-[#D96B8D]' : 'bg-[#D99B26]';

    return (
      <div className={`rounded-3xl border-2 p-4 sm:p-5 space-y-3.5 shadow-xs ${cardColors}`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-2xl" aria-hidden="true">
              {isKik ? '🦋' : '🌻'}
            </span>
            <div>
              <h3 className="text-base sm:text-lg font-bold text-[#5C3A21] font-display">
                กระปุกดาว OT {isKik ? 'พี่กิ๊ก (KIK)' : 'พี่กุ๊ก (KOOK)'}
              </h3>
              <p className="text-[11px] text-[#7C5C4C]">
                1 ชั่วโมง = 1 ดาว · ครบ 8 ดาว = แลกวันหยุดได้ 1 วัน
              </p>
            </div>
          </div>
          {stats.hasActiveOt && (
            <span className="rounded-xl bg-[#EAE0FA] border border-[#B194E5] px-2.5 py-1 text-[11px] font-bold text-[#5B3B99]">
              กำลังสะสมเวลาสด...
            </span>
          )}
        </div>

        {/* Net Remaining & Exchangeable Days */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-white/90 border border-white p-3">
            <div className="text-[11px] font-bold text-[#7C5C4C]">
              ยอดคงเหลือสุทธิ
            </div>
            <div className="text-lg sm:text-xl font-bold text-[#5C3A21] tabular-nums">
              {formatHoursAndMinutes(stats.netRemainingMinutes)}
            </div>
          </div>

          <div className={`rounded-2xl border p-3 ${accentBadge}`}>
            <div className="text-[11px] font-bold opacity-80">
              สิทธิ์แลกวันหยุดสะสม
            </div>
            <div className="text-sm sm:text-base font-bold tabular-nums">
              แลกได้ {stats.exchangeableDays} วัน · เศษ{' '}
              {stats.remainderHours.toFixed(1)} ชม.
            </div>
          </div>
        </div>

        {/* 8-Star Progress Bar */}
        <div className="rounded-2xl bg-white/90 border border-white p-3 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-[#5C3A21]">
            <span>แถบดาวสะสมสู่ 8 ชม. (1 วัน)</span>
            <span className="tabular-nums">
              {stats.exchangeableDays > 0
                ? 'ครบ 8 ดาวพร้อมแลก!'
                : `${stats.starProgressPct.toFixed(0)}%`}
            </span>
          </div>

          <div className="flex items-center justify-between gap-1">
            {Array.from({ length: 8 }, (_, idx) => {
              const filled =
                stats.exchangeableDays > 0 || idx < stats.filledStars;
              return (
                <div
                  key={idx}
                  className={`flex-1 h-8 rounded-lg flex items-center justify-center border ${
                    filled
                      ? 'bg-[#FFF5CC] border-[#F0B429] text-[#D98200]'
                      : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#CBD5E1]'
                  }`}
                >
                  <Star
                    className={`w-4 h-4 ${filled ? 'fill-[#F59E0B]' : ''}`}
                  />
                </div>
              );
            })}
          </div>

          <div className="h-2 w-full rounded-full bg-[#F1F5F9] overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${progressFill}`}
              style={{
                width: `${
                  stats.exchangeableDays > 0 ? 100 : stats.starProgressPct
                }%`,
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs text-[#5C3A21]">
          <div className="rounded-xl bg-white/75 px-3 py-2">
            <span className="text-[#7C5C4C] block text-[11px]">สะสมทั้งหมด</span>
            <span className="font-bold tabular-nums">
              {formatHoursAndMinutes(stats.totalMinutes)} ({stats.tripCount} รอบ)
            </span>
          </div>
          <div className="rounded-xl bg-white/75 px-3 py-2">
            <span className="text-[#7C5C4C] block text-[11px]">แลกไปแล้ว</span>
            <span className="font-bold tabular-nums">
              {Math.floor(stats.approvedRedeemHours / 8)} วัน ({stats.approvedRedeemHours} ชม.)
            </span>
          </div>
        </div>

        {/* Holiday Exchange Action */}
        {(staffKey === driver || isMasterAdmin) && (
          <div>
            {redeemOpenFor === driver ? (
              <div className="rounded-2xl bg-white border-2 border-[#3B947C] p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-[#5C3A21]">
                  🎁 ขอแลกวันหยุดชดเชย (หัก 8 ชม. = หยุด 1 วัน)
                </div>
                <input
                  type="date"
                  value={redeemDate}
                  onChange={(e) => setRedeemDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#F6FCF9] border border-[#B6E4D4] px-3 py-1.5 text-xs text-[#5C3A21]"
                />
                <input
                  type="text"
                  maxLength={200}
                  value={redeemNote}
                  onChange={(e) => setRedeemNote(e.target.value)}
                  placeholder="หมายเหตุเพิ่มเติม (เช่น ขอหยุดวันเสาร์)"
                  className="w-full min-h-[42px] rounded-xl bg-[#F6FCF9] border border-[#B6E4D4] px-3 py-1.5 text-xs text-[#5C3A21]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={submittingRedeem}
                    onClick={() => void handleRequestRedemption(driver)}
                    className="flex-1 min-h-[40px] rounded-xl bg-[#3B947C] text-white text-xs font-bold hover:bg-[#287863] disabled:opacity-50"
                  >
                    {submittingRedeem
                      ? 'กำลังส่งคำขอ...'
                      : 'ยืนยันส่งคำขอแลกวันหยุด'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setRedeemOpenFor(null)}
                    className="min-h-[40px] px-3 rounded-xl bg-[#EEF9F4] text-xs font-bold text-[#5C3A21]"
                  >
                    ยกเลิก
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                disabled={!canRedeemThis}
                onClick={() => {
                  setRedeemOpenFor(driver);
                  setRedeemDate(todayStr);
                }}
                className="w-full min-h-[44px] rounded-2xl bg-white border-2 border-[#3B947C] text-[#287863] text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#D8F2E8] disabled:opacity-50 disabled:border-[#CBD5E1] disabled:text-[#7C5C4C]"
              >
                <Gift className="w-4 h-4" />
                <span>
                  {canRedeemThis
                    ? '🎁 ขอแลกวันหยุด (8 ชม. = 1 วัน)'
                    : stats.pendingRedeemHours > 0
                    ? 'มีคำขอแลกวันหยุดรออนุมัติอยู่'
                    : 'สะสมครบ 8 ชม. เพื่อปลดล็อกแลกวันหยุด'}
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  const pendingRedemptions = otRedemptions.filter(
    (r) => r.status === 'pending'
  );

  return (
    <main className="max-w-5xl mx-auto px-3.5 sm:px-6 py-5 pb-safe space-y-5">
      {/* Staff Header */}
      <div className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <BearAvatar className="w-12 h-12 shrink-0" />
          <div>
            <p className="text-sm font-bold text-[#287863]">
              สวัสดี {user.nickname}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-[#5C3A21] font-display">
              เช็คสถานะคนขับรถ (KOOK &amp; KIK)
            </h1>
            <p className="text-xs text-[#7C5C4C]">
              สถานะสด 4 ฤดู · ปฏิทินคนขับ · กระปุกสะสมดาว OT แลกวันหยุด
            </p>
          </div>
        </div>

        {!isManager && (
          <div className="flex flex-wrap items-center gap-2">
            <ChangePinButton user={user} onPinChanged={onUserUpdated} />
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#5C3A21] inline-flex items-center justify-center gap-1.5 hover:bg-[#D8F2E8] transition-colors shrink-0"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#287863]" />
              <span>ตั้งค่า &amp; รูป 4 ฤดู</span>
            </button>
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
              {weatherPin.source === 'manual' ? 'กำหนดเอง' : 'Open-Meteo อัตโนมัติ'})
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

      {/* Section 2: Live KOOK & KIK Cards + Controls */}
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
              🟢 {kookIsDriving ? 'พี่กิ๊ก (KIK)' : 'พี่กุ๊ก (KOOK)'} ยังสแตนด์บายอยู่ที่มูลนิธิ
            </div>
          </div>
        )}

        {canQuickUpdate ? (
          <div className="rounded-2xl bg-[#EEF9F4] border-2 border-[#8FD0B9] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs sm:text-sm font-bold text-[#5C3A21]">
                แผงกดอัปเดตการออกรถ (
                {targetDriver === 'kook' ? 'พี่กุ๊ก KOOK' : 'พี่กิ๊ก KIK'})
              </span>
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

            {/* Quick Destination Shortcut Chips */}
            <div className="flex flex-wrap gap-1.5">
              {QUICK_DESTINATION_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setQuickNote(chip)}
                  className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-bold transition-all ${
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
              className="w-full min-h-[44px] rounded-xl bg-white border border-[#B6E4D4] px-3.5 py-2 text-xs sm:text-sm text-[#5C3A21] placeholder:text-[#8DA79D] focus:outline-none focus:border-[#3B947C]"
            />

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleQuickAction('driving_kids')}
                className="min-h-[50px] rounded-2xl bg-[#E59E25] text-white font-bold text-xs px-3 py-2.5 flex items-center justify-center gap-1.5 hover:bg-[#CF8B18] active:scale-[0.98] transition-all disabled:opacity-50"
              >
                <Car className="w-4 h-4 shrink-0" />
                <span>ขับรถรับ-ส่งปกติ (แทนพี่แบงค์)</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleQuickAction('driving_ot')}
                className="min-h-[50px] rounded-2xl bg-[#8462C2] text-white font-bold text-xs px-3 py-2.5 flex items-center justify-center gap-1.5 hover:bg-[#6E49B3] active:scale-[0.98] transition-all disabled:opacity-50"
              >
                <Moon className="w-4 h-4 shrink-0" />
                <span>ขับรถนอกเวลา / วันหยุด (OT สะสมดาว)</span>
              </button>

              <button
                type="button"
                disabled={saving}
                onClick={() => void handleQuickAction('at_foundation')}
                className="min-h-[50px] rounded-2xl bg-[#3B947C] text-white font-bold text-xs px-3 py-2.5 flex items-center justify-center gap-1.5 hover:bg-[#2F7D68] active:scale-[0.98] transition-all disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>ถึงที่ทำงาน / จอดรถแล้ว</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl bg-[#EEF9F4] border border-[#C1E8DA] px-4 py-3 text-xs text-[#5C3A21]">
            คุณกำลังดูสถานะคนขับรถแบบเรียลไทม์ (เฉพาะพี่กุ๊กและพี่กิ๊กที่สามารถกดเปลี่ยนสถานะการขับรถได้)
          </div>
        )}
      </section>

      {/* Section 3: OT Star Jar (2 Separate Side-by-Side Cards) */}
      <section className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-[#5C3A21] font-display">
              ✨ กระปุกสะสมดาว OT (แยกบุคคล)
            </h2>
            <p className="text-xs text-[#7C5C4C]">
              กดเริ่มขับรถ OT เวลาจะนับเข้ากระปุกดาวทันทีแบบเรียลไทม์ (สะสมครบ 8 ชม. แลกวันหยุดได้ 1 วัน)
            </p>
          </div>
          {canManageDrivers && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowOtManager((v) => !v)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#5C3A21] inline-flex items-center gap-1.5"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#287863]" />
                <span>
                  {showOtManager
                    ? 'ซ่อนจัดการรอบ OT'
                    : `จัดการ/แก้/ลบรอบ OT (${otLogs.length})`}
                </span>
              </button>
              {otLogs.length > 0 && (
                <button
                  type="button"
                  onClick={requestClearAllOtLogs}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-xs font-bold text-[#8F2835] inline-flex items-center gap-1.5 hover:bg-[#FAD6DC]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>รีเซ็ตกระปุกดาว OT</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Side-by-Side P'Kik & P'Kuk OT Jar Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {renderOtStarJarCard('kik')}
          {renderOtStarJarCard('kook')}
        </div>

        {/* Pending Redemptions Queue (Manager & 1942 Approval) */}
        {otRedemptions.length > 0 && (
          <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-bold text-[#5C3A21]">
                คำขอแลกวันหยุดจากเวลา OT ({pendingRedemptions.length} รออนุมัติ)
              </div>
              {canManageDrivers && (
                <button
                  type="button"
                  onClick={requestClearAllRedemptions}
                  className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[11px] font-bold text-[#8F2835] inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ล้างคำขอ OT ทั้งหมด</span>
                </button>
              )}
            </div>
            <div className="space-y-2">
              {otRedemptions.slice(0, 8).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-white border border-[#C1E8DA] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#5C3A21]">
                      {item.nickname} · ขอหยุดวันที่ {item.targetDate} (แลก{' '}
                      {item.hoursDeducted} ชม.)
                    </div>
                    <div className="text-[#7C5C4C]">{item.note}</div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {item.status === 'pending' && canManageDrivers ? (
                      <>
                        <button
                          type="button"
                          disabled={reviewingRedeemId === item.id}
                          onClick={() =>
                            void handleReviewRedemption(item, 'approved')
                          }
                          className="min-h-[36px] px-3 py-1 rounded-xl bg-[#3B947C] text-white font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>อนุมัติแลกวันหยุด</span>
                        </button>
                        <button
                          type="button"
                          disabled={reviewingRedeemId === item.id}
                          onClick={() =>
                            void handleReviewRedemption(item, 'rejected')
                          }
                          className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] font-bold inline-flex items-center gap-1"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>ไม่อนุมัติ</span>
                        </button>
                      </>
                    ) : (
                      <span
                        className={`px-2.5 py-1 rounded-lg border font-bold ${
                          item.status === 'approved'
                            ? 'bg-[#D8F2E8] border-[#62B59E] text-[#1E6B53]'
                            : item.status === 'rejected'
                            ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                            : 'bg-[#FFF0E0] border-[#F6B26B] text-[#B85000]'
                        }`}
                      >
                        {item.status === 'approved'
                          ? '🟢 อนุมัติแล้ว'
                          : item.status === 'rejected'
                          ? '❌ ไม่อนุมัติ'
                          : '🟠 รอผู้จัดการอนุมัติ'}
                      </span>
                    )}
                    {canManageDrivers && (
                      <button
                        type="button"
                        onClick={() => requestDeleteRedemption(item)}
                        aria-label="ลบคำขอแลก OT"
                        className="p-1.5 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]"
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

        {/* Manager & 1942 OT Rounds Editor */}
        {canManageDrivers && showOtManager && (
          <div className="rounded-2xl bg-white border-2 border-[#B6E4D4] p-4 space-y-2.5">
            <div className="text-xs font-bold text-[#5C3A21]">
              รายการขับรถ OT ทั้งหมด (ผู้จัดการ/แอดมิน แก้ไขหรือลบรอบ OT ได้)
            </div>
            {otLogs.length === 0 ? (
              <p className="text-xs text-[#7C5C4C]">ยังไม่มีประวัติรอบขับรถ OT</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {otLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl bg-[#EEF9F4] border border-[#C1E8DA] p-2.5 text-xs space-y-2"
                  >
                    {editingOtId === log.id ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#5C3A21]">
                          {log.nickname} ({log.dateKey})
                        </span>
                        <input
                          type="number"
                          min={0}
                          max={1440}
                          value={editOtMinutes}
                          onChange={(e) =>
                            setEditOtMinutes(Number(e.target.value) || 0)
                          }
                          className="w-24 rounded-lg bg-white border border-[#B6E4D4] px-2 py-1"
                        />
                        <span>นาที</span>
                        <input
                          type="text"
                          value={editOtNote}
                          onChange={(e) => setEditOtNote(e.target.value)}
                          className="flex-1 min-w-[140px] rounded-lg bg-white border border-[#B6E4D4] px-2 py-1"
                        />
                        <button
                          type="button"
                          disabled={savingOtEdit}
                          onClick={() => void handleSaveOtEdit(log.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#3B947C] text-white font-bold"
                        >
                          บันทึก
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingOtId('')}
                          className="px-2.5 py-1 rounded-lg bg-white border border-[#B6E4D4]"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-[#5C3A21]">
                            {log.nickname} · {log.dateKey}
                          </span>{' '}
                          ·{' '}
                          <span className="font-bold text-[#287863] tabular-nums">
                            {log.status === 'active'
                              ? 'กำลังขับอยู่...'
                              : `${log.durationMinutes} นาที`}
                          </span>
                          <div className="text-[#7C5C4C]">{log.note}</div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          {log.status !== 'active' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingOtId(log.id);
                                setEditOtMinutes(log.durationMinutes);
                                setEditOtNote(log.note);
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white border border-[#B6E4D4] font-bold text-[#5C3A21]"
                            >
                              แก้ไข
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={savingOtEdit}
                            onClick={() => handleDeleteOtLog(log)}
                            className="p-1.5 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835]"
                            aria-label="ลบรอบ OT"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Section 4: Driver Unavailability Calendar */}
      <section className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CalendarDays className="w-5 h-5 text-[#287863]" />
            <div>
              <h2 className="text-base sm:text-lg font-bold text-[#5C3A21] font-display">
                ปฏิทินเช็กวันไม่ว่างของคนขับรถ (🚫 ไม่ว่าง)
              </h2>
              <p className="text-xs text-[#7C5C4C]">
                {canQuickUpdate
                  ? `กดที่วันที่เพื่อสลับสถานะไม่ว่างของ ${
                      targetDriver === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก'
                    }`
                  : 'แสดงวันที่พี่กุ๊กหรือพี่กิ๊กติดธุระไม่สามารถออกรถได้'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
            <button
              type="button"
              onClick={() =>
                setCalMonth((p) =>
                  p.month === 0
                    ? { year: p.year - 1, month: 11 }
                    : { year: p.year, month: p.month - 1 }
                )
              }
              aria-label="เดือนก่อนหน้า"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] flex items-center justify-center"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="text-xs sm:text-sm font-bold text-[#5C3A21] min-w-[120px] text-center">
              {THAI_MONTHS[calMonth.month]} {calMonth.year + 543}
            </span>
            <button
              type="button"
              onClick={() =>
                setCalMonth((p) =>
                  p.month === 11
                    ? { year: p.year + 1, month: 0 }
                    : { year: p.year, month: p.month + 1 }
                )
              }
              aria-label="เดือนถัดไป"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] flex items-center justify-center"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#287863]">
          {THAI_WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {monthCells.map((dateStr, idx) => {
            if (!dateStr) return <div key={`empty-${idx}`} className="min-h-[58px]" />;
            const dayNum = Number(dateStr.split('-')[2]);
            const kookBusy = unavailRecords.some(
              (r) => r.staffKey === 'kook' && r.date === dateStr
            );
            const kikBusy = unavailRecords.some(
              (r) => r.staffKey === 'kik' && r.date === dateStr
            );
            const isToday = dateStr === todayStr;

            return (
              <button
                key={dateStr}
                type="button"
                disabled={
                  togglingDate === dateStr ||
                  (!canQuickUpdate && (!canManageDrivers || (!kookBusy && !kikBusy)))
                }
                onClick={() => void handleToggleDateUnavailability(dateStr)}
                className={`min-h-[60px] rounded-xl border p-1 flex flex-col items-stretch justify-start text-left transition-all disabled:cursor-default ${
                  kookBusy || kikBusy
                    ? 'bg-[#FCE8EB] border-[#EFAFB7]'
                    : 'bg-white border-[#C1E8DA] hover:border-[#3B947C]'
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
                </div>
              </button>
            );
          })}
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
          <p className="text-xs text-[#7C5C4C]">ยังไม่มีประวัติการออกรถในระบบ</p>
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
