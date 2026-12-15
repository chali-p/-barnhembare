import React, { useCallback, useEffect, useState } from 'react';
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  HeartPulse,
  History,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import {
  clearAllHealthLogs,
  deleteHealthLog,
  fetchAllReports,
  fetchUserHealthLogs,
  submitHealthLog,
  subscribeAllHealthLogs,
  subscribeUserHealthLogs,
} from '../firebase';
import {
  BarnhemUser,
  HEALTH_CONDITION_OPTIONS,
  HealthLogRecord,
  SHIRT_SIZES,
  SHOE_SIZES,
  SystemConfig,
  formatKidDisplayName,
  isManagerUser,
} from '../types';
import {
  compressImageFile,
  formatThaiDateTime,
} from '../utils/imageCompress';
import {
  formatHealthCheckupDateThai,
  formatThaiFullDateFromKey,
  formatThaiMonthYear,
  getActiveHealthCycleState,
} from '../utils/healthSchedule';
import { BearAlertBox, BearAvatar, BearPawIcon } from './BearIcons';
import { ConfirmActionModal, ConfirmActionState } from './ConfirmActionModal';

interface HealthPageProps {
  user: BarnhemUser;
  systemConfig: SystemConfig;
  onSuccess: (message: string) => void;
}

type HealthTab = 'form' | 'history';

export function HealthPage({
  user,
  systemConfig,
  onSuccess,
}: HealthPageProps) {
  const isMasterAdmin = Boolean(user.isMasterAdmin || user.pin === '1942');
  const isManager = !isMasterAdmin && isManagerUser(user);
  const canManage = isMasterAdmin || isManager;

  const [activeTab, setActiveTab] = useState<HealthTab>(() =>
    canManage && user.role !== 'kid' ? 'history' : 'form'
  );
  const [now, setNow] = useState<Date>(() => new Date());
  const cycleState = getActiveHealthCycleState(now);
  const targetMonthKey = cycleState.activeWindow.monthKey;
  const [adminTestUnlock, setAdminTestUnlock] = useState(false);

  const [checkupDate, setCheckupDate] = useState<string>(
    () => getActiveHealthCycleState(new Date()).todayDateKey
  );
  const [weightKg, setWeightKg] = useState('');
  const [heightCm, setHeightCm] = useState('');
  const [shirtSize, setShirtSize] = useState<string>('M');
  const [shoeSize, setShoeSize] = useState<number>(37);
  const [selectedConditions, setSelectedConditions] = useState<string[]>([
    HEALTH_CONDITION_OPTIONS[0],
  ]);
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const [previousLog, setPreviousLog] = useState<HealthLogRecord | null>(null);
  const [historyLogs, setHistoryLogs] = useState<HealthLogRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState('');
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const displayChildName =
    user.role === 'kid'
      ? formatKidDisplayName(user.nickname, user)
      : user.nickname;

  const loadHealthLogs = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const logs = canManage
        ? (await fetchAllReports(100)).healths
        : await fetchUserHealthLogs(user.pin);
      setHistoryLogs(logs);

      if (!canManage && logs.length > 0) {
        const priorMonthLog =
          logs.find((item) => item.monthKey !== targetMonthKey) || logs[0];
        setPreviousLog(priorMonthLog);

        // Smart Pre-fill shirtSize and shoeSize from previous record
        if (priorMonthLog.shirtSize) {
          setShirtSize(priorMonthLog.shirtSize);
        }
        if (priorMonthLog.shoeSize && priorMonthLog.shoeSize >= 30) {
          setShoeSize(priorMonthLog.shoeSize);
        }
        setWeightKg((prev) =>
          prev === '' && priorMonthLog.weightKg
            ? String(priorMonthLog.weightKg)
            : prev
        );
        setHeightCm((prev) =>
          prev === '' && priorMonthLog.heightCm
            ? String(priorMonthLog.heightCm)
            : prev
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลสุขภาพย้อนหลังได้'
      );
    } finally {
      setLoadingHistory(false);
    }
  }, [canManage, targetMonthKey, user.pin]);

  useEffect(() => {
    setLoadingHistory(true);
    const onErr = (err: Error) => {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลสุขภาพย้อนหลังได้'
      );
      setLoadingHistory(false);
    };

    if (canManage) {
      const unsubscribe = subscribeAllHealthLogs(
        100,
        (logs) => {
          setHistoryLogs(logs);
          setLoadingHistory(false);
        },
        onErr
      );
      return unsubscribe;
    }

    const unsubscribe = subscribeUserHealthLogs(
      user.pin,
      (logs) => {
        setHistoryLogs(logs);
        setLoadingHistory(false);

        if (logs.length > 0) {
          const priorMonthLog =
            logs.find((item) => item.monthKey !== targetMonthKey) || logs[0];
          setPreviousLog(priorMonthLog);

          if (priorMonthLog.shirtSize) {
            setShirtSize(priorMonthLog.shirtSize);
          }
          if (priorMonthLog.shoeSize && priorMonthLog.shoeSize >= 30) {
            setShoeSize(priorMonthLog.shoeSize);
          }
          setWeightKg((prev) =>
            prev === '' && priorMonthLog.weightKg
              ? String(priorMonthLog.weightKg)
              : prev
          );
          setHeightCm((prev) =>
            prev === '' && priorMonthLog.heightCm
              ? String(priorMonthLog.heightCm)
              : prev
          );
        }
      },
      onErr
    );
    return unsubscribe;
  }, [canManage, targetMonthKey, user.pin]);

  const adjustMetric = (
    setter: React.Dispatch<React.SetStateAction<string>>,
    currentValue: string,
    delta: number,
    fallbackBase: number,
    min: number,
    max: number
  ) => {
    const parsed = Number(currentValue);
    const base = Number.isFinite(parsed) && parsed > 0 ? parsed : fallbackBase;
    const next = Math.min(max, Math.max(min, Math.round((base + delta) * 10) / 10));
    setter(String(next));
  };

  const toggleCondition = (option: string) => {
    const normalOption = HEALTH_CONDITION_OPTIONS[0];
    if (option === normalOption) {
      setSelectedConditions([normalOption]);
      return;
    }
    setSelectedConditions((prev) => {
      const withoutNormal = prev.filter((item) => item !== normalOption);
      const exists = withoutNormal.includes(option);
      const next = exists
        ? withoutNormal.filter((item) => item !== option)
        : [...withoutNormal, option];
      return next.length > 0 ? next : [normalOption];
    });
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    setErrorMsg('');
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 800,
        quality: 0.75,
      });
      setPhotoDataUrl(compressed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้'
      );
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const w = Number(weightKg);
  const h = Number(heightCm);
  const bmi =
    w > 0 && h > 0 ? (w / Math.pow(h / 100, 2)).toFixed(1) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!cycleState.isOpen && !adminTestUnlock) {
      setErrorMsg(
        `ยังไม่ถึงช่วงเปิดลงทะเบียนสุขภาพ (เปิด ${cycleState.nextWindow.windowStartLabelTh} – ${cycleState.nextWindow.dueDateLabelTh})`
      );
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(checkupDate)) {
      setErrorMsg('กรุณาระบุวันเดือนปีที่ตรวจสุขภาพให้ถูกต้อง');
      return;
    }
    if (!Number.isFinite(w) || w <= 0 || w > 300) {
      setErrorMsg('กรุณากรอกน้ำหนัก (กก.) ให้ถูกต้อง');
      return;
    }
    if (!Number.isFinite(h) || h <= 0 || h > 250) {
      setErrorMsg('กรุณากรอกส่วนสูง (ซม.) ให้ถูกต้อง');
      return;
    }

    setSubmitting(true);
    try {
      await submitHealthLog({
        user,
        weightKg: w,
        heightCm: h,
        shirtSize,
        shoeSize,
        conditions: selectedConditions,
        photoDataUrl,
        note,
        monthKey: targetMonthKey,
        checkupDate,
      });
      onSuccess(
        `บันทึกข้อมูลสุขภาพของ "${displayChildName}" วันที่ตรวจ ${formatThaiFullDateFromKey(
          checkupDate
        )} เรียบร้อยแล้ว!`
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

  const requestDeleteHealthLog = (row: HealthLogRecord) => {
    const label =
      row.role === 'kid'
        ? formatKidDisplayName(row.nickname, row.userId)
        : row.nickname;
    setConfirmAction({
      title: 'ยืนยันลบข้อมูลสุขภาพ',
      description: `ต้องการลบข้อมูลสุขภาพเดือน ${row.monthKey} ของ "${label}" ออกจากระบบใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบข้อมูลจริงๆ',
      onConfirm: async () => {
        await deleteHealthLog(row.id);
        setHistoryLogs((prev) => prev.filter((item) => item.id !== row.id));
        setStatusMsg(`ลบข้อมูลสุขภาพของ ${label} เรียบร้อยแล้ว`);
      },
    });
  };

  const requestClearAllHealthLogs = () => {
    setConfirmAction({
      title: 'ยืนยันล้างประวัติข้อมูลสุขภาพทั้งหมด',
      description: `ต้องการลบประวัติข้อมูลสุขภาพรายเดือนทั้งหมด (${historyLogs.length} รายการ) เพื่อรีเซ็ตใหม่ทั้งหมดใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างข้อมูลทั้งหมด',
      onConfirm: async () => {
        const count = await clearAllHealthLogs();
        setHistoryLogs([]);
        setStatusMsg(`ล้างประวัติข้อมูลสุขภาพทั้งหมด (${count} รายการ) เรียบร้อยแล้ว`);
      },
    });
  };

  return (
    <main className="max-w-xl mx-auto px-3.5 sm:px-4 py-5 pb-safe text-[#5C3A21]">
      <div className="rounded-3xl bg-[#FFFDFC] border-2 border-[#F3C5BD] p-4 sm:p-6 shadow-sm space-y-5">
        {/* Header & Tab Switcher */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F8DFDA]">
          <div className="flex items-center gap-3 min-w-0">
            <BearAvatar className="w-12 h-12 shrink-0" />
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#FCE3DF] border border-[#F3C5BD] px-2.5 py-0.5 text-xs font-bold text-[#5C3A21]">
                <UserCheck className="w-3.5 h-3.5 text-[#C8544D]" />
                <span>น้อง: {displayChildName}</span>
              </div>
              <h1 className="mt-1 text-xl font-bold text-[#5C3A21] font-display">
                อัปเดตข้อมูลสุขภาพประจำเดือน
              </h1>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#FDECE9] border border-[#F3C5BD] shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('form')}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === 'form'
                  ? 'bg-white text-[#5C3A21] shadow-xs'
                  : 'text-[#96635B] hover:text-[#5C3A21]'
              }`}
            >
              แบบฟอร์มอัปเดตสุขภาพ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === 'history'
                  ? 'bg-white text-[#5C3A21] shadow-xs'
                  : 'text-[#96635B] hover:text-[#5C3A21]'
              }`}
            >
              ประวัติสุขภาพย้อนหลัง
            </button>
          </div>
        </div>

        {activeTab === 'form' ? (
          !systemConfig.enableHealth ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#FCE3DF] text-[#C8544D] flex items-center justify-center">
                <Lock className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-[#5C3A21] font-display">
                เมนูอัปเดตสุขภาพถูกปิดชั่วคราว
              </h2>
              <p className="text-sm text-[#7C5C4C]">
                พี่เลี้ยงได้ปิดปุ่มคำสั่งนี้ไว้ชั่วคราว สามารถเปิดใช้งานใหม่ได้ในหน้าตั้งค่าครับ
              </p>
            </div>
          ) : !cycleState.isOpen && !adminTestUnlock ? (
            <div className="space-y-4">
              <div className="rounded-2xl bg-[#FFF6F3] border-2 border-[#F5CFC8] p-5 text-center space-y-3">
                <div className="w-14 h-14 mx-auto rounded-full bg-[#FCE3DF] text-[#C8544D] flex items-center justify-center">
                  <Lock className="w-7 h-7" />
                </div>
                <h2 className="text-lg font-bold text-[#5C3A21] font-display">
                  ยังไม่ถึงรอบลงทะเบียนตรวจสุขภาพประจำเดือน
                </h2>
                <p className="text-xs sm:text-sm text-[#7C5C4C] leading-relaxed">
                  เด็กๆ ต้องส่งข้อมูลตรวจสุขภาพประจำเดือน{' '}
                  <strong className="text-[#5C3A21]">ทุกวันที่ 1 ของทุกเดือน</strong>{' '}
                  โดยระบบจะเปิดให้ลงทะเบียนล่วงหน้า{' '}
                  <strong className="text-[#C8544D]">
                    3 วันทำการ ก่อนวันที่ 1 ถึงวันที่ 1
                  </strong>
                </p>

                <div className="rounded-2xl bg-white border border-[#F3C5BD] p-3.5 text-left space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8C645D]">รอบตรวจสุขภาพถัดไป:</span>
                    <span className="font-bold text-[#5C3A21]">
                      เดือน {cycleState.nextWindow.monthLabelTh}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8C645D]">ช่วงเวลาเปิดรับข้อมูล:</span>
                    <span className="font-bold text-[#C8544D]">
                      {cycleState.nextWindow.windowStartLabelTh} –{' '}
                      {cycleState.nextWindow.dueDateLabelTh}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[#8C645D]">วันสรุปส่งให้ผู้จัดการ:</span>
                    <span className="font-bold text-[#287863]">
                      {cycleState.nextWindow.summaryDateLabelTh} (ทุกวันที่ 2 ประจำเดือน)
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('history')}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#FCE3DF] border border-[#F3C5BD] text-xs font-bold text-[#5C3A21] inline-flex items-center gap-1.5 hover:bg-[#FAD6D0] cursor-pointer"
                  >
                    <History className="w-4 h-4 text-[#C8544D]" />
                    <span>ดูประวัติสุขภาพย้อนหลัง</span>
                  </button>
                  {canManage && (
                    <button
                      type="button"
                      onClick={() => setAdminTestUnlock(true)}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#1F5A4F] inline-flex items-center gap-1.5 hover:bg-[#DCF3E9] cursor-pointer"
                    >
                      <Unlock className="w-4 h-4" />
                      <span>พี่เลี้ยง/ผู้สร้าง: ปลดล็อกบันทึกนอกรอบ</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              {/* Monthly Checkup Window & Manager Summary Schedule Banner */}
              <div
                className={`rounded-2xl border-2 p-3.5 space-y-1.5 text-xs ${
                  cycleState.isOpen
                    ? 'bg-[#EEF9F4] border-[#B6E4D4] text-[#1F5A4F]'
                    : 'bg-[#FFF7E8] border-[#F2D399] text-[#7A5311]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>
                      {cycleState.isOpen
                        ? `เปิดรับข้อมูลสุขภาพรอบเดือน ${cycleState.activeWindow.monthLabelTh}`
                        : `โหมดปลดล็อกนอกรอบ · บันทึกลงรอบเดือน ${cycleState.activeWindow.monthLabelTh}`}
                    </span>
                  </span>
                  {adminTestUnlock && !cycleState.isOpen && (
                    <button
                      type="button"
                      onClick={() => setAdminTestUnlock(false)}
                      className="px-2 py-0.5 rounded-lg bg-white/90 border border-[#E6C27A] text-[11px] font-bold text-[#7A5311]"
                    >
                      ล็อกกลับตามรอบ
                    </button>
                  )}
                </div>
                <div className="text-[11px] opacity-90">
                  เปิดลงทะเบียน: {cycleState.activeWindow.windowStartLabelTh} –{' '}
                  {cycleState.activeWindow.dueDateLabelTh} (ก่อน 3 วันทำการ ถึงวันที่ 1) ·
                  สรุปส่งผู้จัดการทุกวันที่ 2 ({cycleState.activeWindow.summaryDateLabelTh})
                </div>
              </div>

              {/* Explicit Health Checkup Date Picker (วันเดือนปีที่น้องตรวจสุขภาพ) */}
              <div className="rounded-2xl bg-[#FFF8F6] border-2 border-[#F5CFC8] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="health-checkup-date"
                    className="text-sm font-bold text-[#5C3A21] inline-flex items-center gap-1.5"
                  >
                    <CalendarDays className="w-4 h-4 text-[#C8544D]" />
                    <span>วันเดือนปีที่น้องตรวจสุขภาพ</span>
                  </label>
                  <span className="rounded-lg bg-[#FCE3DF] border border-[#F3C5BD] px-2.5 py-0.5 text-[11px] font-bold text-[#9C332D]">
                    รอบเดือน {formatThaiMonthYear(targetMonthKey)}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-center">
                  <input
                    id="health-checkup-date"
                    type="date"
                    value={checkupDate}
                    onChange={(e) => setCheckupDate(e.target.value)}
                    className="w-full min-h-[46px] rounded-xl bg-white border-2 border-[#F3C5BD] px-3 py-2 text-sm font-bold text-[#5C3A21] focus:outline-none focus:border-[#DF6D62]"
                    required
                  />
                  <div className="min-h-[46px] rounded-xl bg-white border border-[#F5CFC8] px-3 py-2 flex items-center justify-between text-xs">
                    <span className="text-[#8C645D]">วันที่ตรวจ:</span>
                    <span className="font-extrabold text-[#5C3A21]">
                      {formatThaiFullDateFromKey(checkupDate)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Smart Pre-fill Summary Card from Previous Month */}
              {previousLog && (
                <div className="rounded-2xl bg-[#FFF3F0] border-2 border-[#F5CFC8] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[#B94D46]">
                    <span>
                      ข้อมูลล่าสุดเดือนก่อน ({formatThaiMonthYear(previousLog.monthKey)})
                    </span>
                    <span>ดึงไซส์เสื้อและรองเท้ามาให้แล้ว</span>
                  </div>
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-xl bg-white/90 border border-[#F5CFC8] p-2">
                      <div className="text-[11px] text-[#8C645D]">น้ำหนัก</div>
                      <div className="text-sm font-bold text-[#5C3A21] tabular-nums">
                        {previousLog.weightKg} กก.
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/90 border border-[#F5CFC8] p-2">
                      <div className="text-[11px] text-[#8C645D]">ส่วนสูง</div>
                      <div className="text-sm font-bold text-[#5C3A21] tabular-nums">
                        {previousLog.heightCm} ซม.
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/90 border border-[#F5CFC8] p-2">
                      <div className="text-[11px] text-[#8C645D]">ไซส์เสื้อ</div>
                      <div className="text-sm font-bold text-[#5C3A21]">
                        {previousLog.shirtSize || '-'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/90 border border-[#F5CFC8] p-2">
                      <div className="text-[11px] text-[#8C645D]">รองเท้า</div>
                      <div className="text-sm font-bold text-[#5C3A21] tabular-nums">
                        {previousLog.shoeSize ? `เบอร์ ${previousLog.shoeSize}` : '-'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {errorMsg && (
                <BearAlertBox variant="error">
                  <p className="font-semibold">{errorMsg}</p>
                </BearAlertBox>
              )}

              {/* 1. Weight & Height with +0.5 / -0.5 steppers */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="rounded-2xl bg-[#FFF8F6] border-2 border-[#F5CFC8] p-3.5 space-y-2">
                  <label
                    htmlFor="health-weight"
                    className="block text-sm font-bold text-[#5C3A21]"
                  >
                    1. น้ำหนัก (กก.)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        adjustMetric(setWeightKg, weightKg, -0.5, 30, 1, 300)
                      }
                      aria-label="ลดน้ำหนัก 0.5 กิโลกรัม"
                      className="min-h-[48px] min-w-[48px] rounded-xl bg-white border-2 border-[#F3C5BD] text-[#5C3A21] flex items-center justify-center hover:bg-[#FCE3DF] active:scale-95 transition-all"
                    >
                      <Minus className="w-5 h-5" />
                    </button>
                    <input
                      id="health-weight"
                      type="number"
                      min="1"
                      max="300"
                      step="0.1"
                      value={weightKg}
                      onChange={(e) => setWeightKg(e.target.value)}
                      placeholder="32.5"
                      className="flex-1 min-w-0 min-h-[48px] rounded-xl bg-white border-2 border-[#F3C5BD] px-3 py-2 text-center text-lg font-extrabold text-[#5C3A21] tabular-nums focus:outline-none focus:border-[#DF6D62]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() =>
                        adjustMetric(setWeightKg, weightKg, 0.5, 30, 1, 300)
                      }
                      aria-label="เพิ่มน้ำหนัก 0.5 กิโลกรัม"
                      className="min-h-[48px] min-w-[48px] rounded-xl bg-white border-2 border-[#F3C5BD] text-[#5C3A21] flex items-center justify-center hover:bg-[#FCE3DF] active:scale-95 transition-all"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#FFF8F6] border-2 border-[#F5CFC8] p-3.5 space-y-2">
                  <label
                    htmlFor="health-height"
                    className="block text-sm font-bold text-[#5C3A21]"
                  >
                    2. ส่วนสูง (ซม.)
                  </label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        adjustMetric(setHeightCm, heightCm, -0.5, 130, 30, 250)
                      }
                      aria-label="ลดส่วนสูง 0.5 เซนติเมตร"
                      className="min-h-[48px] min-w-[48px] rounded-xl bg-white border-2 border-[#F3C5BD] text-[#5C3A21] flex items-center justify-center hover:bg-[#FCE3DF] active:scale-95 transition-all"
                    >
                      <Minus className="w-5 h-5" />
                    </button>
                    <input
                      id="health-height"
                      type="number"
                      min="30"
                      max="250"
                      step="0.1"
                      value={heightCm}
                      onChange={(e) => setHeightCm(e.target.value)}
                      placeholder="138"
                      className="flex-1 min-w-0 min-h-[48px] rounded-xl bg-white border-2 border-[#F3C5BD] px-3 py-2 text-center text-lg font-extrabold text-[#5C3A21] tabular-nums focus:outline-none focus:border-[#DF6D62]"
                      required
                    />
                    <button
                      type="button"
                      onClick={() =>
                        adjustMetric(setHeightCm, heightCm, 0.5, 130, 30, 250)
                      }
                      aria-label="เพิ่มส่วนสูง 0.5 เซนติเมตร"
                      className="min-h-[48px] min-w-[48px] rounded-xl bg-white border-2 border-[#F3C5BD] text-[#5C3A21] flex items-center justify-center hover:bg-[#FCE3DF] active:scale-95 transition-all"
                    >
                      <Plus className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              </div>

              {bmi && (
                <div className="rounded-2xl bg-[#FFF3F0] border border-[#F5CFC8] px-4 py-2.5 flex items-center justify-between text-sm">
                  <span className="text-[#7C5C4C] font-semibold">
                    ค่าดัชนีมวลกาย (BMI)
                  </span>
                  <span className="font-extrabold text-[#5C3A21] tabular-nums">
                    {bmi}
                  </span>
                </div>
              )}

              {/* 3. Shirt Size Selector */}
              <div>
                <span className="block text-sm font-bold text-[#5C3A21] mb-2">
                  3. ขนาดเสื้อผ้า (ไซส์เสื้อ)
                </span>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {SHIRT_SIZES.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setShirtSize(size)}
                      className={`min-h-[48px] rounded-2xl border-2 text-sm font-extrabold transition-all active:scale-95 ${
                        shirtSize === size
                          ? 'bg-[#FCE3DF] border-[#DF6D62] text-[#5C3A21] shadow-xs'
                          : 'bg-[#FFF8F6] border-[#F5CFC8] text-[#7C5C4C] hover:border-[#DF6D62]/50'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              {/* 4. Shoe Size Selector (30 - 45) */}
              <div>
                <span className="block text-sm font-bold text-[#5C3A21] mb-2">
                  4. ขนาดรองเท้า (เบอร์รองเท้า 30 - 45)
                </span>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {SHOE_SIZES.map((size) => (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setShoeSize(size)}
                      className={`min-h-[44px] rounded-xl border-2 text-sm font-bold tabular-nums transition-all active:scale-95 ${
                        shoeSize === size
                          ? 'bg-[#FCE3DF] border-[#DF6D62] text-[#5C3A21] shadow-xs'
                          : 'bg-[#FFF8F6] border-[#F5CFC8] text-[#7C5C4C] hover:border-[#DF6D62]/50'
                      }`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>

              {/* 5. Multi-select Health Conditions */}
              <div>
                <span className="block text-sm font-bold text-[#5C3A21] mb-1">
                  5. สถานะสุขภาพ (จิ้มเลือกได้หลายข้อ)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2">
                  {HEALTH_CONDITION_OPTIONS.map((item) => {
                    const active = selectedConditions.includes(item);
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => toggleCondition(item)}
                        className={`min-h-[48px] rounded-2xl border-2 px-3.5 py-2.5 text-left text-xs sm:text-sm font-bold transition-all ${
                          active
                            ? 'bg-[#FCE3DF] border-[#DF6D62] text-[#5C3A21] shadow-xs'
                            : 'bg-[#FFF8F6] border-[#F5CFC8] text-[#7C5C4C] hover:border-[#DF6D62]/50'
                        }`}
                      >
                        {item}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 6. Note & Optional Photo */}
              <div>
                <label
                  htmlFor="health-note"
                  className="block text-sm font-bold text-[#5C3A21] mb-1.5"
                >
                  6. หมายเหตุ / ยาที่ทานอยู่
                </label>
                <textarea
                  id="health-note"
                  rows={2}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เช่น ทานวิตามินซีหลังอาหาร หรืออาการแพ้"
                  className="w-full rounded-2xl bg-[#FFF8F6] border-2 border-[#F5CFC8] px-4 py-2.5 text-sm text-[#5C3A21] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#DF6D62]"
                />
              </div>

              <div>
                <span className="block text-sm font-bold text-[#5C3A21] mb-1.5">
                  แนบรูปถ่ายเพิ่มเติม (ย่อรูปอัตโนมัติ ถ้ามี)
                </span>
                {photoDataUrl ? (
                  <div className="relative overflow-hidden rounded-2xl border-2 border-[#F3C5BD]">
                    <img
                      src={photoDataUrl}
                      alt="รูปภาพสุขภาพ"
                      className="w-full max-h-56 object-cover block"
                    />
                    <button
                      type="button"
                      onClick={() => setPhotoDataUrl('')}
                      className="absolute top-2.5 right-2.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-white/95 text-[#8F2835] border border-[#F3C5BD] text-xs font-bold shadow-sm flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบรูป</span>
                    </button>
                  </div>
                ) : (
                  <label className="min-h-[50px] rounded-2xl bg-[#FFF8F6] border-2 border-dashed border-[#EAB8B0] px-4 py-3 flex items-center justify-center gap-2 text-xs sm:text-sm font-bold text-[#7C5C4C] cursor-pointer hover:bg-[#FCE3DF]/50 transition-colors">
                    <Camera className="w-4 h-4 text-[#DF6D62]" />
                    <span>
                      {uploadingPhoto
                        ? 'กำลังย่อขนาดรูป...'
                        : 'แตะเพื่อถ่ายรูปหรือแนบรูปถ่าย'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || uploadingPhoto}
                className="w-full min-h-[54px] rounded-2xl bg-[#DF6D62] text-white font-bold text-base px-6 py-3.5 flex items-center justify-center gap-2 shadow-sm hover:bg-[#CA584D] active:scale-[0.98] transition-all disabled:opacity-60"
              >
                <BearPawIcon className="w-5 h-5" />
                <span>
                  {submitting ? 'กำลังบันทึกข้อมูล...' : 'บันทึกข้อมูลสุขภาพ'}
                </span>
                <HeartPulse className="w-5 h-5" />
              </button>
            </form>
          )
        ) : (
          /* Monthly Health History Tab */
          <div className="space-y-3">
            {statusMsg && (
              <BearAlertBox variant="success">
                <p className="font-semibold text-xs">{statusMsg}</p>
              </BearAlertBox>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#5C3A21]">
                <History className="w-4 h-4 text-[#C8544D]" />
                <span>ประวัติสุขภาพรายเดือน ({historyLogs.length})</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canManage && historyLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={requestClearAllHealthLogs}
                    className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-xs font-bold text-[#8F2835] inline-flex items-center gap-1.5 hover:bg-[#FAD6DC]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>ล้างประวัติทั้งหมด</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadHealthLogs()}
                  disabled={loadingHistory}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FCE3DF] border border-[#F3C5BD] text-xs font-bold text-[#5C3A21] inline-flex items-center gap-1.5"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`}
                  />
                  <span>รีเฟรช</span>
                </button>
              </div>
            </div>

            {loadingHistory ? (
              <p className="py-10 text-center text-sm text-[#7C5C4C]">
                กำลังโหลดประวัติสุขภาพ...
              </p>
            ) : historyLogs.length === 0 ? (
              <div className="rounded-2xl bg-[#FFF8F6] border border-[#F5CFC8] p-8 text-center text-sm text-[#7C5C4C]">
                ยังไม่มีประวัติการบันทึกสุขภาพย้อนหลัง
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
                {historyLogs.map((row) => {
                  const rowBmi =
                    row.heightCm > 0
                      ? (
                          row.weightKg / Math.pow(row.heightCm / 100, 2)
                        ).toFixed(1)
                      : '-';
                  const rowOwner =
                    row.role === 'kid'
                      ? formatKidDisplayName(row.nickname, row.userId)
                      : row.nickname;
                  return (
                    <div
                      key={row.id}
                      className="rounded-2xl bg-[#FFF8F6] border border-[#F5CFC8] p-3.5 flex items-start gap-3"
                    >
                      {row.photoDataUrl && (
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(row.photoDataUrl || '')}
                          className="w-14 h-14 rounded-xl overflow-hidden border border-[#F3C5BD] shrink-0"
                        >
                          <img
                            src={row.photoDataUrl}
                            alt={row.monthKey}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-sm text-[#5C3A21]">
                            {canManage ? `${rowOwner} · ` : ''}รอบ{' '}
                            {formatThaiMonthYear(row.monthKey)}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[11px] text-[#8C645D]">
                              บันทึกเมื่อ {formatThaiDateTime(row.createdAt)}
                            </span>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => requestDeleteHealthLog(row)}
                                aria-label="ลบข้อมูลสุขภาพ"
                                className="p-1.5 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="inline-flex items-center gap-1 rounded-lg bg-[#FCE3DF] border border-[#F3C5BD] px-2 py-0.5 text-[11px] font-bold text-[#9C332D]">
                          <CalendarDays className="w-3 h-3" />
                          <span>
                            วันเดือนปีที่ตรวจสุขภาพ:{' '}
                            {formatHealthCheckupDateThai(row)}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-[#5C3A21] tabular-nums">
                          หนัก {row.weightKg} กก. · สูง {row.heightCm} ซม. · BMI{' '}
                          {rowBmi}
                        </div>
                        <div className="text-xs text-[#8C645D]">
                          เสื้อ: {row.shirtSize || '-'} · รองเท้า:{' '}
                          {row.shoeSize ? `เบอร์ ${row.shoeSize}` : '-'}
                        </div>
                        <div className="text-xs font-semibold text-[#B94D46]">
                          {row.condition}
                        </div>
                        {row.note && (
                          <p className="text-xs text-[#7C5C4C]">{row.note}</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#5C3A21]/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto('')}
        >
          <div
            className="relative max-w-lg w-full bg-white rounded-3xl p-3 border-2 border-[#F3C5BD] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPhoto('')}
              aria-label="ปิดภาพ"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/95 text-[#5C3A21] border border-[#F3C5BD] flex items-center justify-center shadow-xs"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewPhoto}
              alt="ภาพถ่ายสุขภาพขยาย"
              className="w-full max-h-[75vh] object-contain rounded-2xl"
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
