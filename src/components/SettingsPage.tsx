import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Car,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  KeyRound,
  PauseCircle,
  PlayCircle,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  SlidersHorizontal,
  TableProperties,
  Trash2,
  X,
} from 'lucide-react';
import {
  DEFAULT_DRIVER_STATUS,
  DEFAULT_ROSTER_MODE,
  clearAllHealthLogs,
  clearAllMorningCheckins,
  clearAllStaffAttendance,
  clearAllStaffLeaves,
  clearAllSupplyRequests,
  deleteHealthLog,
  deleteMorningCheckin,
  deleteStaffAttendance,
  deleteStaffLeaveRecord,
  deleteSupplyRequest,
  fetchAllMemberPinsForCreator,
  fetchAllReports,
  fetchDriverStatus,
  fetchDriverWeatherAssets,
  fetchRecentDriverAttendance,
  reviewForgotAttendanceRecord,
  rotateDailyBoardCode,
  rotatePersistentQrSessionAsCreator,
  saveAttendanceVerificationMode,
  saveDriverStatus,
  saveDriverWeatherAsset,
  saveHealthMonthlySummary,
  saveRoutineWeeklySummary,
  saveSystemConfig,
  saveSystemThemeAssets,
  setPersistentQrActiveAsCreator,
  subscribeAllHealthLogs,
  subscribeAllStaffLeaves,
  subscribeAllSupplies,
  subscribeDriverStatus,
  subscribeDriverWeatherAssets,
  subscribeHealthMonthlySummaries,
  subscribeMorningCheckins,
  subscribePersistentQrSession,
  subscribeRosterMode,
  subscribeRoutineLogs,
  subscribeRoutineWeeklySummaries,
  subscribeStaffAttendanceHistory,
  syncBuiltInUsersToFirestore,
  updateStaffAttendanceShift,
  updateStaffLeaveStatus,
  updateSupplyRequestStatus,
} from '../firebase';
import {
  AttendanceVerificationMode,
  BUILT_IN_USERS,
  BarnhemUser,
  DEFAULT_DRIVER_WEATHER_IMAGES,
  DEFAULT_MENU_GRID_IMAGE,
  DEFAULT_REGISTER_BANNER_IMAGE,
  DriverStatusConfig,
  DriverStatusValue,
  DriverWeatherAssetsMap,
  DriverWeatherSlotId,
  HealthLogRecord,
  HealthMonthlySummaryRecord,
  MemberPinDirectoryEntry,
  MorningCheckinRecord,
  PIN_VERIFIED_WAKEUP_TOKEN,
  PersistentQrSessionRecord,
  RosterModeConfig,
  RoutineLogRecord,
  RoutineWeeklySummaryRecord,
  StaffAttendanceRecord,
  StaffLeaveRecord,
  SupplyRequestRecord,
  SystemConfig,
  SystemThemeAssets,
  formatKidDisplayName,
  isManagerUser,
} from '../types';
import {
  compressImageFile,
  downloadCsv,
  formatThaiDateTime,
} from '../utils/imageCompress';
import {
  buildHealthMonthlySummaryItems,
  formatHealthCheckupDateThai,
  formatLocalMonthKey,
  formatThaiFullDateFromKey,
  formatThaiMonthYear,
  getActiveHealthCycleState,
} from '../utils/healthSchedule';
import {
  buildWeeklySummaryItems,
  formatWeekCyclePeriodLabel,
  getWeekCycleKey,
} from '../utils/routineEngine';
import {
  formatDateStrLocal,
  getEffectiveAttendanceTimestampMs,
  isAutoLateDeductionLeave,
} from '../utils/rosterSchedule';
import { buildPersistentKidCheckinUrl } from '../utils/dynamicQrToken';
import { AttendanceVerificationModeCard } from './AttendanceVerificationModeCard';
import { BearAlertBox, BearAvatar, BearPawIcon } from './BearIcons';
import { ChangePinButton } from './ChangePinModal';
import { ConfirmActionModal, ConfirmActionState } from './ConfirmActionModal';
import { RichMenuQrHub } from './RichMenuQrHub';

interface SettingsPageProps {
  user: BarnhemUser;
  systemConfig: SystemConfig;
  themeAssets: SystemThemeAssets;
  initialReportCategory?: ReportCategory;
  onConfigUpdated: (next: SystemConfig) => void;
  onThemeUpdated: (next: SystemThemeAssets) => void;
  onUserUpdated?: (updated: BarnhemUser) => void;
}

type SettingsTab = 'controls' | 'links' | 'reports' | 'pins';
export type ReportCategory =
  | 'wakeup'
  | 'shopping'
  | 'health'
  | 'health_summary'
  | 'attendance'
  | 'leave'
  | 'routine_penalties'
  | 'directory';

function formatDateDMY(dateStr: string): string {
  const m = (dateStr || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : dateStr;
}

export function SettingsPage({
  user,
  systemConfig,
  themeAssets,
  initialReportCategory,
  onConfigUpdated,
  onThemeUpdated,
  onUserUpdated,
}: SettingsPageProps) {
  const isMasterAdmin = Boolean(user.isMasterAdmin || user.pin === '1942');
  const isManager = !isMasterAdmin && isManagerUser(user);

  const [activeTab, setActiveTab] = useState<SettingsTab>(() =>
    initialReportCategory
      ? 'reports'
      : !Boolean(user.isMasterAdmin || user.pin === '1942') && isManagerUser(user)
      ? 'reports'
      : 'controls'
  );

  // Tab 1: Controls & Theme state
  const [allowWakeupDaily, setAllowWakeupDaily] = useState(
    systemConfig.allowWakeupDaily
  );
  const [wakeupAllowPhoto, setWakeupAllowPhoto] = useState(
    systemConfig.wakeupAllowPhoto !== false
  );
  const [wakeupAllowPin, setWakeupAllowPin] = useState(
    systemConfig.wakeupAllowPin !== false
  );
  const [enableShopping, setEnableShopping] = useState(
    systemConfig.enableShopping
  );
  const [enableHealth, setEnableHealth] = useState(systemConfig.enableHealth);
  const [savingConfig, setSavingConfig] = useState(false);

  useEffect(() => {
    setAllowWakeupDaily(systemConfig.allowWakeupDaily);
    setWakeupAllowPhoto(systemConfig.wakeupAllowPhoto !== false);
    setWakeupAllowPin(systemConfig.wakeupAllowPin !== false);
    setEnableShopping(systemConfig.enableShopping);
    setEnableHealth(systemConfig.enableHealth);
  }, [systemConfig]);

  const [themeLabel, setThemeLabel] = useState(
    themeAssets.themeLabel || 'ค่าเริ่มต้น'
  );
  const [menuGridImage, setMenuGridImage] = useState(themeAssets.menuGridImage);
  const [registerBannerImage, setRegisterBannerImage] = useState(
    themeAssets.registerBannerImage
  );
  const [savingTheme, setSavingTheme] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  // Driver Status (KOOK & KIK) & 4-Season Cartoons state
  const [driverStatus, setDriverStatus] = useState<DriverStatusConfig>(
    DEFAULT_DRIVER_STATUS
  );
  const [driverWeatherAssets, setDriverWeatherAssets] =
    useState<DriverWeatherAssetsMap>({});
  const [savingWeatherSlot, setSavingWeatherSlot] = useState<string>('');
  const [savingDriverStatus, setSavingDriverStatus] = useState(false);
  const [recentDriverLogs, setRecentDriverLogs] = useState<
    StaffAttendanceRecord[]
  >([]);
  const [loadingDrivers, setLoadingDrivers] = useState(false);

  // Tab 2: Reports state
  const [reportCategory, setReportCategory] = useState<ReportCategory>(
    initialReportCategory || 'wakeup'
  );
  const [leaveStatusFilter, setLeaveStatusFilter] = useState<
    'all' | 'submitted' | 'approved' | 'rejected'
  >('all');
  const [loadingReports, setLoadingReports] = useState(false);
  const [reviewingLeaveId, setReviewingLeaveId] = useState('');
  const [syncingUsers, setSyncingUsers] = useState(false);
  const [wakeups, setWakeups] = useState<MorningCheckinRecord[]>([]);
  const [supplies, setSupplies] = useState<SupplyRequestRecord[]>([]);
  const [healths, setHealths] = useState<HealthLogRecord[]>([]);
  const [attendances, setAttendances] = useState<StaffAttendanceRecord[]>([]);
  const [leaves, setLeaves] = useState<StaffLeaveRecord[]>([]);
  const [routineSummaries, setRoutineSummaries] = useState<
    RoutineWeeklySummaryRecord[]
  >([]);
  const [routineLogs, setRoutineLogs] = useState<RoutineLogRecord[]>([]);
  const [selectedSummaryWeekKey, setSelectedSummaryWeekKey] =
    useState<string>('');
  const [savingRoutineSummary, setSavingRoutineSummary] = useState(false);
  const [healthMonthlySummaries, setHealthMonthlySummaries] = useState<
    HealthMonthlySummaryRecord[]
  >([]);
  const [selectedHealthSummaryMonthKey, setSelectedHealthSummaryMonthKey] =
    useState<string>('');
  const [savingHealthSummary, setSavingHealthSummary] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<string>('');
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [editingAttendanceId, setEditingAttendanceId] = useState('');
  const [editingAttendanceShift, setEditingAttendanceShift] = useState('');
  const [savingAttendanceShift, setSavingAttendanceShift] = useState(false);
  const [rosterMode, setRosterMode] =
    useState<RosterModeConfig>(DEFAULT_ROSTER_MODE);
  const [savingVerificationMode, setSavingVerificationMode] = useState(false);
  const [rotatingBoardCode, setRotatingBoardCode] = useState(false);
  const [reviewingAttendanceId, setReviewingAttendanceId] = useState('');
  const [forgotTimeDrafts, setForgotTimeDrafts] = useState<
    Record<string, string>
  >({});

  // Creator-only (1942) live Member PIN Directory state
  const [memberPins, setMemberPins] = useState<MemberPinDirectoryEntry[]>(() =>
    BUILT_IN_USERS.map((u) => ({
      pin: u.pin,
      defaultPin: u.pin,
      nickname: u.nickname,
      role: u.role,
      position: u.position,
      hasMobile: u.hasMobile,
      staffKey: u.staffKey || '',
      source: 'built_in',
      isPinChanged: false,
    }))
  );
  const [loadingPins, setLoadingPins] = useState(false);
  const [pinSearch, setPinSearch] = useState('');
  const [pinGroupFilter, setPinGroupFilter] = useState<
    'all' | 'staff' | 'kids' | 'registered'
  >('all');
  const [maskAllPins, setMaskAllPins] = useState(false);
  const [copiedPinKey, setCopiedPinKey] = useState('');

  // Creator-only (1942) Persistent Stay-Put Forehead QR controls
  const [persistentQrSession, setPersistentQrSession] =
    useState<PersistentQrSessionRecord | null>(null);
  const [persistentQrImageUrl, setPersistentQrImageUrl] = useState('');
  const [persistentQrBusy, setPersistentQrBusy] = useState<
    'rotate' | 'toggle' | null
  >(null);
  const [copiedPersistentQrLink, setCopiedPersistentQrLink] = useState(false);

  useEffect(() => {
    if (!isMasterAdmin) return;
    const unsub = subscribePersistentQrSession(
      (data) => setPersistentQrSession(data),
      (err) => console.error('Persistent QR settings sync error:', err)
    );
    return () => {
      unsub();
    };
  }, [isMasterAdmin]);

  const isPersistentQrActive = Boolean(
    persistentQrSession?.isActive &&
      persistentQrSession.manualToken &&
      persistentQrSession.manualToken.length >= 6
  );
  const persistentQrUrl = useMemo(
    () =>
      isPersistentQrActive && persistentQrSession?.manualToken
        ? buildPersistentKidCheckinUrl(persistentQrSession.manualToken)
        : '',
    [isPersistentQrActive, persistentQrSession?.manualToken]
  );

  useEffect(() => {
    if (!persistentQrUrl) {
      setPersistentQrImageUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(persistentQrUrl, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#3A2117', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setPersistentQrImageUrl(url);
      })
      .catch(() => {
        // Ignore QR preview failure
      });
    return () => {
      cancelled = true;
    };
  }, [persistentQrUrl]);

  const handleCreatorRotatePersistentQr = async () => {
    if (!isMasterAdmin) return;
    setPersistentQrBusy('rotate');
    setErrorMessage('');
    setStatusMessage('');
    try {
      const updated = await rotatePersistentQrSessionAsCreator({
        creatorPin: user.pin,
      });
      setStatusMessage(
        `เปลี่ยน QR แช่หน้าจอ (หน้าผากพี่หมี) ชุดใหม่เรียบร้อยแล้ว (รหัส ${updated.manualToken}) · QR เก่าถูกยกเลิกทันที`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยน QR แช่หน้าจอได้'
      );
    } finally {
      setPersistentQrBusy(null);
    }
  };

  const handleCreatorTogglePersistentQr = async (nextActive: boolean) => {
    if (!isMasterAdmin) return;
    setPersistentQrBusy('toggle');
    setErrorMessage('');
    setStatusMessage('');
    try {
      await setPersistentQrActiveAsCreator({
        creatorPin: user.pin,
        isActive: nextActive,
      });
      setStatusMessage(
        nextActive
          ? 'เปิดใช้งาน QR แช่หน้าจอ (หน้าผากพี่หมี) เรียบร้อยแล้ว'
          : 'ปิดใช้งาน QR แช่หน้าจอชั่วคราวแล้ว (ไม่สามารถสแกนได้จนกว่าจะเปิดใหม่)'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะ QR ได้'
      );
    } finally {
      setPersistentQrBusy(null);
    }
  };

  const handleCopyPersistentQrUrl = async () => {
    if (!persistentQrUrl) return;
    try {
      await navigator.clipboard.writeText(persistentQrUrl);
      setCopiedPersistentQrLink(true);
      window.setTimeout(() => setCopiedPersistentQrLink(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadPersistentQrPng = () => {
    if (!persistentQrImageUrl || !persistentQrSession?.manualToken) return;
    const link = document.createElement('a');
    link.href = persistentQrImageUrl;
    link.download = `barnhem-persistent-qr-${persistentQrSession.manualToken}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const loadDriverPanel = async () => {
    setLoadingDrivers(true);
    try {
      const [statusData, logs, weatherImgs] = await Promise.all([
        fetchDriverStatus(),
        fetchRecentDriverAttendance(10),
        fetchDriverWeatherAssets(),
      ]);
      setDriverStatus(statusData);
      setRecentDriverLogs(logs);
      setDriverWeatherAssets(weatherImgs);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดสถานะคนขับรถได้'
      );
    } finally {
      setLoadingDrivers(false);
    }
  };

  useEffect(() => {
    if (isManager && activeTab !== 'reports') {
      setActiveTab('reports');
    }
  }, [isManager, activeTab]);

  useEffect(() => {
    if (initialReportCategory) {
      setActiveTab('reports');
      setReportCategory(initialReportCategory);
    }
  }, [initialReportCategory]);

  useEffect(() => {
    const unsub = subscribeRosterMode(
      (mode) => setRosterMode(mode),
      (err) =>
        setErrorMessage(
          err.message || 'ไม่สามารถเชื่อมต่อการตั้งค่าการยืนยันตัวตนได้'
        )
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    if (isManager || activeTab !== 'controls') return;
    const handleSubErr = (err: Error) => {
      setErrorMessage(err.message || 'ไม่สามารถเชื่อมต่อข้อมูลคนขับรถแบบเรียลไทม์ได้');
    };
    const unsubStatus = subscribeDriverStatus(
      (data) => setDriverStatus(data),
      handleSubErr
    );
    const unsubAtt = subscribeStaffAttendanceHistory(
      10,
      (logs) => setRecentDriverLogs(logs),
      handleSubErr,
      true
    );
    const unsubAssets = subscribeDriverWeatherAssets(
      (imgs) => setDriverWeatherAssets(imgs),
      handleSubErr
    );
    return () => {
      unsubStatus();
      unsubAtt();
      unsubAssets();
    };
  }, [isManager, activeTab]);

  const handleSaveDriverStatus = async () => {
    setSavingDriverStatus(true);
    setStatusMessage('');
    setErrorMessage('');
    const now = new Date();
    const nowTime = now.toLocaleTimeString('th-TH', {
      hour: '2-digit',
      minute: '2-digit',
    });
    const todayKey = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    try {
      await saveDriverStatus(
        {
          kookStatus: driverStatus.kookStatus,
          kookNote: driverStatus.kookNote,
          kookStartedAt: driverStatus.kookStartedAt || `${nowTime} น.`,
          kookStartedAtMs: driverStatus.kookStartedAtMs || 0,
          kookDateKey: driverStatus.kookDateKey || todayKey,
          kikStatus: driverStatus.kikStatus,
          kikNote: driverStatus.kikNote,
          kikStartedAt: driverStatus.kikStartedAt || `${nowTime} น.`,
          kikStartedAtMs: driverStatus.kikStartedAtMs || 0,
          kikDateKey: driverStatus.kikDateKey || todayKey,
        },
        user.pin
      );
      await loadDriverPanel();
      setStatusMessage('บันทึกสถานะคนขับรถ KOOK & KIK เรียบร้อยแล้ว');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกสถานะคนขับรถได้'
      );
    } finally {
      setSavingDriverStatus(false);
    }
  };

  const handleUploadDriverSeasonSlot = async (
    slotId: DriverWeatherSlotId,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSavingWeatherSlot(slotId);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 600,
        quality: 0.72,
        maxChars: 180000,
      });
      await saveDriverWeatherAsset(slotId, compressed, user.pin);
      setDriverWeatherAssets((prev) => ({ ...prev, [slotId]: compressed }));
      setStatusMessage('บันทึกรูปการ์ตูนคนขับรถตามสภาพอากาศเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้'
      );
    } finally {
      setSavingWeatherSlot('');
      e.target.value = '';
    }
  };

  const executeResetDriverSeasonSlot = async (slotId: DriverWeatherSlotId) => {
    setSavingWeatherSlot(slotId);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await saveDriverWeatherAsset(slotId, '', user.pin);
      setDriverWeatherAssets((prev) => {
        const next = { ...prev };
        delete next[slotId];
        return next;
      });
      setStatusMessage('ลบรูปเฉพาะฤดูออกแล้ว (ใช้รูปหลักเริ่มต้นแทน)');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถรีเซ็ตรูปภาพได้'
      );
    } finally {
      setSavingWeatherSlot('');
    }
  };

  const handleResetDriverSeasonSlot = (slotId: DriverWeatherSlotId) => {
    setConfirmAction({
      title: 'ยืนยันลบรูปการ์ตูนคนขับรถเฉพาะฤดู',
      description: `ต้องการลบรูปการ์ตูนช่อง "${slotId}" เพื่อกลับไปใช้รูปหลักเริ่มต้นใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบรูป',
      tone: 'warning',
      onConfirm: () => executeResetDriverSeasonSlot(slotId),
    });
  };

  const loadReports = async () => {
    setLoadingReports(true);
    setErrorMessage('');
    try {
      const data = await fetchAllReports(100);
      setWakeups(data.wakeups);
      setSupplies(data.supplies);
      setHealths(data.healths);
      setAttendances(data.attendances);
      setLeaves(data.leaves);
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถโหลดข้อมูลรายงานได้'
      );
    } finally {
      setLoadingReports(false);
    }
  };

  useEffect(() => {
    if (!isManager && activeTab !== 'reports') return;
    setLoadingReports(true);
    let readyCount = 0;
    const markReady = () => {
      readyCount += 1;
      if (readyCount >= 5) setLoadingReports(false);
    };
    const handleSubErr = (err: Error) => {
      setErrorMessage(err.message || 'ไม่สามารถเชื่อมต่อข้อมูลรายงานแบบเรียลไทม์ได้');
      setLoadingReports(false);
    };

    const unsubWakeups = subscribeMorningCheckins(
      100,
      (items) => {
        setWakeups(items);
        markReady();
      },
      handleSubErr
    );
    const unsubSupplies = subscribeAllSupplies(
      100,
      (items) => {
        setSupplies(items);
        markReady();
      },
      handleSubErr
    );
    const unsubHealths = subscribeAllHealthLogs(
      100,
      (items) => {
        setHealths(items);
        markReady();
      },
      handleSubErr
    );
    const unsubAtt = subscribeStaffAttendanceHistory(
      100,
      (items) => {
        setAttendances(items);
        markReady();
      },
      handleSubErr,
      true
    );
    const unsubLeaves = subscribeAllStaffLeaves(
      100,
      (items) => {
        setLeaves(items);
        markReady();
      },
      handleSubErr
    );
    const unsubRoutineSummaries = subscribeRoutineWeeklySummaries(
      24,
      (items) => {
        setRoutineSummaries(items);
        setSelectedSummaryWeekKey((prev) =>
          prev && items.some((s) => s.weekKey === prev)
            ? prev
            : items[0]?.weekKey || ''
        );
      },
      handleSubErr
    );
    const unsubRoutineLogs = subscribeRoutineLogs(
      300,
      (items) => setRoutineLogs(items),
      handleSubErr
    );
    const unsubHealthSummaries = subscribeHealthMonthlySummaries(
      24,
      (items) => {
        setHealthMonthlySummaries(items);
        setSelectedHealthSummaryMonthKey((prev) =>
          prev && items.some((s) => s.monthKey === prev)
            ? prev
            : items[0]?.monthKey || formatLocalMonthKey(new Date())
        );
      },
      handleSubErr
    );

    return () => {
      unsubWakeups();
      unsubSupplies();
      unsubHealths();
      unsubAtt();
      unsubLeaves();
      unsubRoutineSummaries();
      unsubRoutineLogs();
      unsubHealthSummaries();
    };
  }, [activeTab, isManager]);

  const loadCreatorPins = async () => {
    if (!isMasterAdmin) return;
    setLoadingPins(true);
    try {
      const list = await fetchAllMemberPinsForCreator();
      setMemberPins(list);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดรายการรหัส PIN ล่าสุดได้'
      );
    } finally {
      setLoadingPins(false);
    }
  };

  useEffect(() => {
    if (!isMasterAdmin) return;
    if (
      activeTab === 'pins' ||
      (activeTab === 'reports' && reportCategory === 'directory')
    ) {
      void loadCreatorPins();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isMasterAdmin, activeTab, reportCategory]);

  const filteredMemberPins = useMemo(() => {
    const q = pinSearch.trim().toLowerCase();
    return memberPins.filter((m) => {
      if (pinGroupFilter === 'staff' && m.role !== 'staff') return false;
      if (pinGroupFilter === 'kids' && m.role !== 'kid') return false;
      if (pinGroupFilter === 'registered' && m.source !== 'registered') return false;
      if (!q) return true;
      return (
        m.nickname.toLowerCase().includes(q) ||
        m.position.toLowerCase().includes(q) ||
        m.pin.includes(q) ||
        (m.defaultPin && m.defaultPin.includes(q))
      );
    });
  }, [memberPins, pinGroupFilter, pinSearch]);

  const handleCopyMemberPin = async (pin: string) => {
    try {
      await navigator.clipboard.writeText(pin);
      setCopiedPinKey(pin);
      window.setTimeout(() => {
        setCopiedPinKey((cur) => (cur === pin ? '' : cur));
      }, 1600);
    } catch {
      // Fallback copy
      try {
        const el = document.createElement('textarea');
        el.value = pin;
        el.style.position = 'fixed';
        el.style.left = '-9999px';
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
        setCopiedPinKey(pin);
        window.setTimeout(() => {
          setCopiedPinKey((cur) => (cur === pin ? '' : cur));
        }, 1600);
      } catch {
        // Ignore
      }
    }
  };

  const handleSyncBuiltInUsers = async () => {
    setSyncingUsers(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const count = await syncBuiltInUsersToFirestore();
      setStatusMessage(
        count > 0
          ? `ซิงค์รายชื่อผู้ใช้ใหม่เข้า Firestore จำนวน ${count} คนเรียบร้อยแล้ว`
          : 'รายชื่อผู้ใช้ทั้งหมด 21 คนซิงค์อยู่ใน Firestore ครบถ้วนแล้ว'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถซิงค์รายชื่อเข้า Firestore ได้'
      );
    } finally {
      setSyncingUsers(false);
    }
  };

  const handleSaveControls = async () => {
    setSavingConfig(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const next: SystemConfig = {
        allowWakeupDaily,
        wakeupAllowPhoto,
        wakeupAllowPin,
        enableShopping,
        enableHealth,
      };
      await saveSystemConfig(next, user.pin);
      onConfigUpdated(next);
      setStatusMessage('บันทึกการตั้งค่าปุ่มคำสั่งเด็กเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกการตั้งค่าได้'
      );
    } finally {
      setSavingConfig(false);
    }
  };

  const handleThemeImageUpload = async (
    target: 'menu' | 'register',
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMessage('');
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 1200,
        quality: 0.78,
        maxChars: 420000,
      });
      if (target === 'menu') {
        setMenuGridImage(compressed);
      } else {
        setRegisterBannerImage(compressed);
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleSaveTheme = async () => {
    setSavingTheme(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const next: SystemThemeAssets = {
        menuGridImage,
        registerBannerImage,
        themeLabel: themeLabel.trim() || 'ธีมพิเศษ',
      };
      await saveSystemThemeAssets(next, user.pin);
      onThemeUpdated(next);
      setStatusMessage('อัปเดตรูปภาพธีมหน้าหลักเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกรูปภาพธีมได้'
      );
    } finally {
      setSavingTheme(false);
    }
  };

  const executeResetTheme = async () => {
    setSavingTheme(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const next: SystemThemeAssets = {
        menuGridImage: '',
        registerBannerImage: '',
        themeLabel: 'ค่าเริ่มต้น',
      };
      await saveSystemThemeAssets(next, user.pin);
      setMenuGridImage('');
      setRegisterBannerImage('');
      setThemeLabel('ค่าเริ่มต้น');
      onThemeUpdated(next);
      setStatusMessage('รีเซ็ตเป็นรูปภาพเริ่มต้นเรียบร้อยแล้ว');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถรีเซ็ตรูปภาพได้'
      );
    } finally {
      setSavingTheme(false);
    }
  };

  const handleResetTheme = () => {
    setConfirmAction({
      title: 'ยืนยันรีเซ็ตธีมหน้าหลัก',
      description: 'ต้องการลบรูปภาพธีมเทศกาลที่ตั้งค่าไว้ และรีเซ็ตกลับเป็นภาพเริ่มต้นของ BARNHEM ใช่หรือไม่?',
      confirmLabel: 'ยืนยันรีเซ็ตธีม',
      tone: 'warning',
      onConfirm: executeResetTheme,
    });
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

  const requestDeleteWakeupRow = (row: MorningCheckinRecord) => {
    const name =
      row.role === 'kid'
        ? formatKidDisplayName(row.nickname, row.userId)
        : row.nickname;
    setConfirmAction({
      title: 'ยืนยันลบประวัติเช็กอินตื่นเช้า',
      description: `ต้องการลบรายการเช็กอินตื่นเช้าของ "${name}" วันที่ ${row.checkedInDate} ออกจากฐานข้อมูลจริงหรือไม่?`,
      confirmLabel: 'ยืนยันลบข้อมูลจริงๆ',
      onConfirm: async () => {
        await deleteMorningCheckin(row.id);
        setWakeups((prev) => prev.filter((item) => item.id !== row.id));
        setStatusMessage(`ลบข้อมูลเช็กอินตื่นเช้าของ ${name} เรียบร้อยแล้ว`);
      },
    });
  };

  const requestDeleteSupplyRow = (row: SupplyRequestRecord) => {
    const name =
      row.role === 'kid'
        ? formatKidDisplayName(row.nickname, row.userId)
        : row.nickname;
    setConfirmAction({
      title: 'ยืนยันลบรายการเบิกของใช้',
      description: `ต้องการลบรายการ "${row.itemName}" ของ ${name} ออกจากประวัติการเบิกใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบข้อมูลจริงๆ',
      onConfirm: async () => {
        await deleteSupplyRequest(row.id);
        setSupplies((prev) => prev.filter((item) => item.id !== row.id));
        setStatusMessage(`ลบรายการเบิกของใช้ "${row.itemName}" เรียบร้อยแล้ว`);
      },
    });
  };

  const requestDeleteHealthRow = (row: HealthLogRecord) => {
    const name =
      row.role === 'kid'
        ? formatKidDisplayName(row.nickname, row.userId)
        : row.nickname;
    setConfirmAction({
      title: 'ยืนยันลบข้อมูลสุขภาพ',
      description: `ต้องการลบข้อมูลสุขภาพเดือน ${row.monthKey} ของ "${name}" ออกจากระบบใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบข้อมูลจริงๆ',
      onConfirm: async () => {
        await deleteHealthLog(row.id);
        setHealths((prev) => prev.filter((item) => item.id !== row.id));
        setStatusMessage(`ลบข้อมูลสุขภาพของ ${name} เรียบร้อยแล้ว`);
      },
    });
  };

  const handleSaveAttendanceShift = async (row: StaffAttendanceRecord) => {
    const cleanShift = editingAttendanceShift.trim().slice(0, 160);
    if (!cleanShift) {
      setErrorMessage('กรุณาระบุชื่อกะงานก่อนบันทึก');
      return;
    }
    setSavingAttendanceShift(true);
    setErrorMessage('');
    try {
      await updateStaffAttendanceShift(row.id, cleanShift);
      setAttendances((prev) =>
        prev.map((item) =>
          item.id === row.id ? { ...item, shiftLabel: cleanShift } : item
        )
      );
      setEditingAttendanceId('');
      setEditingAttendanceShift('');
      setStatusMessage(
        `แก้ไขกะงานของ ${row.nickname} เป็น "${cleanShift}" เรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถแก้ไขกะงานได้'
      );
    } finally {
      setSavingAttendanceShift(false);
    }
  };

  const requestDeleteAttendanceRow = (row: StaffAttendanceRecord) => {
    setConfirmAction({
      title: 'ยืนยันลบประวัติเข้า-ออกงาน',
      description: `ต้องการลบรายการลงเวลา "${getAttendanceActionLabel(row.actionType)}" ของ ${row.nickname} (${formatThaiDateTime(row.createdAt)}) ใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบข้อมูลจริงๆ',
      onConfirm: async () => {
        await deleteStaffAttendance(row.id);
        setAttendances((prev) => prev.filter((item) => item.id !== row.id));
        setStatusMessage(`ลบประวัติลงเวลาของ ${row.nickname} เรียบร้อยแล้ว`);
      },
    });
  };

  const requestDeleteLeaveRow = (row: StaffLeaveRecord) => {
    const isAutoLate = isAutoLateDeductionLeave(row);
    setConfirmAction({
      title: isAutoLate
        ? 'ยืนยันเคลียร์บทลงโทษเข้าสายเกิน 30 นาที'
        : 'ยืนยันลบประวัติวันลา / แลกกะ',
      description: isAutoLate
        ? `ต้องการเคลียร์บทลงโทษ "มาสายเกิน 30 นาที" วันที่ ${row.leaveDate} ของ ${row.nickname} และคืนโควตาวันลา 1 วันใช่หรือไม่? (ระบบจะไม่หักวันลาซ้ำในวันนี้)`
        : `ต้องการลบประวัติ "${getLeaveTypeLabel(row)}" วันที่ ${row.leaveDate} ของ ${row.nickname} ออกจากระบบใช่หรือไม่?`,
      confirmLabel: isAutoLate ? 'ยืนยันเคลียร์บทลงโทษ' : 'ยืนยันลบข้อมูลจริงๆ',
      tone: isAutoLate ? 'warning' : 'danger',
      onConfirm: async () => {
        await deleteStaffLeaveRecord(row, user.pin);
        setLeaves((prev) => prev.filter((item) => item.id !== row.id));
        setStatusMessage(
          isAutoLate
            ? `เคลียร์บทลงโทษเข้าสายวันที่ ${row.leaveDate} ของ ${row.nickname} และคืนโควตา 1 วันเรียบร้อยแล้ว`
            : `ลบประวัติวันลาของ ${row.nickname} เรียบร้อยแล้ว`
        );
      },
    });
  };

  const requestResetCurrentCategory = () => {
    if (reportCategory === 'wakeup') {
      setConfirmAction({
        title: 'ยืนยันล้างประวัติเช็กอินตื่นเช้าทั้งหมด',
        description: `ต้องการลบประวัติเช็กอินตื่นเช้าทั้งหมด (${wakeups.length} รายการ) เพื่อรีเซ็ตใหม่ทั้งหมดใช่หรือไม่?`,
        confirmLabel: 'ยืนยันล้างข้อมูลทั้งหมด',
        onConfirm: async () => {
          const count = await clearAllMorningCheckins();
          setWakeups([]);
          setStatusMessage(`ล้างประวัติเช็กอินตื่นเช้าแล้ว ${count} รายการ`);
        },
      });
    } else if (reportCategory === 'shopping') {
      setConfirmAction({
        title: 'ยืนยันล้างประวัติเบิกของใช้ทั้งหมด',
        description: `ต้องการลบประวัติเบิกรายการซื้อของใช้ทั้งหมด (${supplies.length} รายการ) เพื่อรีเซ็ตใหม่ใช่หรือไม่?`,
        confirmLabel: 'ยืนยันล้างข้อมูลทั้งหมด',
        onConfirm: async () => {
          const count = await clearAllSupplyRequests();
          setSupplies([]);
          setStatusMessage(`ล้างประวัติเบิกของใช้แล้ว ${count} รายการ`);
        },
      });
    } else if (reportCategory === 'health') {
      setConfirmAction({
        title: 'ยืนยันล้างประวัติข้อมูลสุขภาพทั้งหมด',
        description: `ต้องการลบประวัติข้อมูลสุขภาพประจำเดือนทั้งหมด (${healths.length} รายการ) เพื่อรีเซ็ตใหม่ใช่หรือไม่?`,
        confirmLabel: 'ยืนยันล้างข้อมูลทั้งหมด',
        onConfirm: async () => {
          const count = await clearAllHealthLogs();
          setHealths([]);
          setStatusMessage(`ล้างข้อมูลสุขภาพแล้ว ${count} รายการ`);
        },
      });
    } else if (reportCategory === 'attendance') {
      setConfirmAction({
        title: 'ยืนยันล้างประวัติเข้า-ออกงานทั้งหมด',
        description: `ต้องการลบประวัติการลงเวลาเข้า-ออกงานทั้งหมด (${attendances.length} รายการ) เพื่อรีเซ็ตใหม่ใช่หรือไม่?`,
        confirmLabel: 'ยืนยันล้างข้อมูลทั้งหมด',
        onConfirm: async () => {
          const count = await clearAllStaffAttendance();
          setAttendances([]);
          setStatusMessage(`ล้างประวัติเข้า-ออกงานแล้ว ${count} รายการ`);
        },
      });
    } else if (reportCategory === 'leave') {
      setConfirmAction({
        title: 'ยืนยันล้างประวัติวันลาและบทลงโทษทั้งหมด',
        description: `ต้องการลบประวัติแจ้งลางาน แลกกะ และบทลงโทษเข้าสายทั้งหมด (${leaves.length} รายการ) เพื่อรีเซ็ตโควตาวันลาใหม่ใช่หรือไม่?`,
        confirmLabel: 'ยืนยันล้างข้อมูลทั้งหมด',
        onConfirm: async () => {
          const count = await clearAllStaffLeaves(leaves, user.pin);
          setLeaves([]);
          setStatusMessage(`ล้างประวัติวันลาและบทลงโทษแล้ว ${count} รายการ`);
        },
      });
    }
  };

  const requestResetAllModulesData = () => {
    setConfirmAction({
      title: 'ยืนยันรีเซ็ตข้อมูลประวัติทุกหมวดทั้งหมด',
      description:
        'คำเตือน: ระบบจะลบข้อมูลประวัติจากทั้ง 5 หมวด (เช็กอินตื่นเช้า, เบิกของใช้, สุขภาพ, เข้า-ออกงาน, แจ้งลางานและบทลงโทษเข้าสาย) ออกจากฐานข้อมูลเพื่อเริ่มต้นใหม่ทั้งหมด ยืนยันดำเนินการต่อหรือไม่?',
      confirmLabel: 'ยืนยันรีเซ็ตข้อมูลทุกหมวด',
      onConfirm: async () => {
        await Promise.all([
          clearAllMorningCheckins(),
          clearAllSupplyRequests(),
          clearAllHealthLogs(),
          clearAllStaffAttendance(),
          clearAllStaffLeaves(leaves, user.pin),
        ]);
        setWakeups([]);
        setSupplies([]);
        setHealths([]);
        setAttendances([]);
        setLeaves([]);
        setStatusMessage('รีเซ็ตประวัติข้อมูลทุกหมวดทั้ง 5 ระบบเรียบร้อยแล้ว');
      },
    });
  };

  const handleSupplyStatus = async (
    id: string,
    status: 'pending' | 'approved' | 'purchased'
  ) => {
    try {
      await updateSupplyRequestStatus(id, status);
      setSupplies((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status } : item))
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ'
      );
    }
  };

  const handleLeaveStatus = async (
    id: string,
    status: StaffLeaveRecord['status']
  ) => {
    setReviewingLeaveId(id);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await updateStaffLeaveStatus(id, status, user.pin);
      setLeaves((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, status, reviewedByPin: user.pin } : item
        )
      );
      if (status === 'approved') {
        setStatusMessage('อนุมัติวันลาพนักงานเรียบร้อยแล้ว');
      } else if (status === 'rejected') {
        setStatusMessage('บันทึกไม่อนุมัติคำขอลาเรียบร้อยแล้ว');
      }
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'อัปเดตสถานะไม่สำเร็จ'
      );
    } finally {
      setReviewingLeaveId('');
    }
  };

  const handleSelectAttendanceVerificationMode = async (
    nextMode: AttendanceVerificationMode
  ) => {
    setSavingVerificationMode(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await saveAttendanceVerificationMode(nextMode, user.pin);
      setStatusMessage(
        nextMode === 'board_code'
          ? 'สลับเป็นโหมด B (กรอกรหัสสุ่ม 4 หลักประจำวันจากกระดานหน้างาน) เรียบร้อยแล้ว'
          : 'สลับเป็นโหมด A (ถ่ายรูปประทับลายน้ำวัน-เวลาจริง) เรียบร้อยแล้ว'
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถเปลี่ยนรูปแบบการยืนยันตัวตนได้'
      );
    } finally {
      setSavingVerificationMode(false);
    }
  };

  const handleRotateDailyBoardCode = async () => {
    setRotatingBoardCode(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const todayKey = formatDateStrLocal(new Date());
      const nextCode = await rotateDailyBoardCode(todayKey, user.pin);
      setStatusMessage(
        `สุ่มรหัสกระดานหน้างานประจำวันนี้ชุดใหม่เป็น "${nextCode}" เรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถสุ่มรหัสใหม่ได้'
      );
    } finally {
      setRotatingBoardCode(false);
    }
  };

  const getForgotDefaultTimeStr = (row: StaffAttendanceRecord) => {
    if (row.adjustedTimeStr && /^\d{2}:\d{2}$/.test(row.adjustedTimeStr)) {
      return row.adjustedTimeStr;
    }
    const ms = getEffectiveAttendanceTimestampMs(row) || Date.now();
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(
      d.getMinutes()
    ).padStart(2, '0')}`;
  };

  const handleApproveForgotAttendance = async (row: StaffAttendanceRecord) => {
    const draftTime = (
      forgotTimeDrafts[row.id] ?? getForgotDefaultTimeStr(row)
    ).trim();
    setReviewingAttendanceId(row.id);
    setStatusMessage('');
    setErrorMessage('');
    try {
      await reviewForgotAttendanceRecord({
        record: row,
        decision: 'approved',
        adjustedTimeStr: draftTime,
        managerPin: user.pin,
      });
      setStatusMessage(
        `อนุมัติรับรองเวลา [ลืมกดลงเวลา] ของ ${row.nickname} (เวลา ${draftTime} น.) เรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'ไม่สามารถอนุมัติรับรองเวลาได้'
      );
    } finally {
      setReviewingAttendanceId('');
    }
  };

  const requestRejectForgotAttendance = (row: StaffAttendanceRecord) => {
    setConfirmAction({
      title: 'ยืนยันไม่อนุมัติ [ลืมกดลงเวลา] และตัดวันลา 1 วัน',
      description: `ต้องการไม่อนุมัติรายการ [ลืมกดลงเวลา] (${getAttendanceActionLabel(
        row.actionType
      )}) ของ ${row.nickname} และหักวันลา 1 วันใช่หรือไม่?`,
      confirmLabel: '❌ ไม่อนุมัติ (ตัดวันลา 1 วัน)',
      tone: 'danger',
      onConfirm: async () => {
        setReviewingAttendanceId(row.id);
        try {
          await reviewForgotAttendanceRecord({
            record: row,
            decision: 'rejected',
            managerPin: user.pin,
          });
          setStatusMessage(
            `บันทึกไม่อนุมัติ [ลืมกดลงเวลา] ของ ${row.nickname} และตัดวันลา 1 วันเรียบร้อยแล้ว`
          );
        } finally {
          setReviewingAttendanceId('');
        }
      },
    });
  };

  const getAttendanceActionLabel = (
    actionType: StaffAttendanceRecord['actionType']
  ) => {
    switch (actionType) {
      case 'clock_in':
        return 'เข้างาน';
      case 'clock_out':
        return 'ออกงาน';
      case 'night_watch':
        return 'ไนท์วอช';
      case 'emergency_leave':
        return 'ลาด่วนฉุกเฉิน';
      default:
        return 'ขับรถนอกเวลา (OT)';
    }
  };

  const getLeaveTypeLabel = (row: StaffLeaveRecord) => {
    if (isAutoLateDeductionLeave(row)) {
      return 'มาสายเกิน 30 นาที (ตัดวันลา 1 วัน)';
    }
    if (row.requestType === 'swap' || row.leaveType === 'swap') {
      return `แลกกะ (${row.swapWithName || '-'})`;
    }
    if (row.leaveType === 'long_leave') return 'ลาหยุดยาว';
    if (row.leaveType === 'sick_cert') return 'ลาป่วย (มีใบรับรองแพทย์)';
    if (row.leaveType === 'sick_nocert') return 'ลาป่วย (ไม่มีใบรับรองแพทย์)';
    if (row.leaveType === 'ot_holiday') return 'วันหยุดชดเชย OT';
    if (row.leaveType === 'sick') return 'ลาป่วย';
    if (row.leaveType === 'vacation') return 'ลาพักร้อน';
    return 'ลากิจ';
  };

  const getLeaveStatusLabel = (status: StaffLeaveRecord['status']) => {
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
  };

  const handleExportCsv = () => {
    const todayTag = new Date().toISOString().slice(0, 10);
    if (reportCategory === 'wakeup') {
      downloadCsv(
        `barnhem-wakeup-${todayTag}.csv`,
        ['ชื่อเล่น', 'PIN', 'สถานะ', 'วิธีเช็กอิน', 'วันที่เช็กอิน', 'โหมดอุปกรณ์', 'หมายเหตุ', 'เวลาบันทึก'],
        wakeups.map((r) => [
          r.role === 'kid'
            ? formatKidDisplayName(r.nickname, r.userId)
            : r.nickname,
          r.userId,
          r.role === 'kid' ? 'น้อง' : 'พี่เลี้ยง',
          r.photoDataUrl?.startsWith('data:image/') ? 'ถ่ายรูป' : 'รหัส PIN',
          r.checkedInDate,
          r.deviceMode,
          r.note || '-',
          formatThaiDateTime(r.createdAt),
        ])
      );
    } else if (reportCategory === 'shopping') {
      downloadCsv(
        `barnhem-shopping-${todayTag}.csv`,
        ['ผู้เบิก', 'หมวดหมู่', 'รายการ', 'จำนวน', 'หน่วย', 'ราคา(บาท)', 'สถานะ', 'รายละเอียด/ร้านค้า', 'เวลาบันทึก'],
        supplies.map((r) => [
          r.role === 'kid'
            ? formatKidDisplayName(r.nickname, r.userId)
            : r.nickname,
          r.category || 'ค่าของใช้ส่วนตัว',
          r.itemName,
          r.quantity,
          r.unit,
          r.estimatedPrice,
          r.status,
          r.note || '-',
          formatThaiDateTime(r.createdAt),
        ])
      );
    } else if (reportCategory === 'health') {
      downloadCsv(
        `barnhem-health-${todayTag}.csv`,
        ['ชื่อเล่น', 'รอบเดือน', 'วันเดือนปีที่ตรวจสุขภาพ', 'น้ำหนัก(กก.)', 'ส่วนสูง(ซม.)', 'ไซส์เสื้อ', 'เบอร์รองเท้า', 'อาการ/สุขภาพ', 'หมายเหตุ', 'เวลาบันทึก'],
        healths.map((r) => [
          r.role === 'kid'
            ? formatKidDisplayName(r.nickname, r.userId)
            : r.nickname,
          formatThaiMonthYear(r.monthKey),
          formatHealthCheckupDateThai(r),
          r.weightKg,
          r.heightCm,
          r.shirtSize || '-',
          r.shoeSize || '-',
          r.condition,
          r.note || '-',
          formatThaiDateTime(r.createdAt),
        ])
      );
    } else if (reportCategory === 'health_summary') {
      const fallbackMonthKey = formatLocalMonthKey(new Date());
      const targetMonth =
        selectedHealthSummaryMonthKey ||
        healthMonthlySummaries[0]?.monthKey ||
        fallbackMonthKey;
      const targetSummary = healthMonthlySummaries.find(
        (s) => s.monthKey === targetMonth
      );
      const items = targetSummary
        ? targetSummary.items
        : buildHealthMonthlySummaryItems(healths, targetMonth).items;
      const summaryDateLabel = formatThaiFullDateFromKey(`${targetMonth}-02`);
      const monthLabel = formatThaiMonthYear(targetMonth);
      downloadCsv(
        `barnhem-health-summary-${targetMonth}.csv`,
        [
          'รอบเดือน',
          'วันที่สรุปส่งผู้จัดการ',
          'ชื่อเล่น',
          'PIN',
          'สถานะการส่ง',
          'วันเดือนปีที่ตรวจสุขภาพ',
          'น้ำหนัก(กก.)',
          'ส่วนสูง(ซม.)',
          'BMI',
          'ไซส์เสื้อ',
          'เบอร์รองเท้า',
          'สถานะสุขภาพ',
          'หมายเหตุ',
        ],
        items.map((item) => [
          monthLabel,
          summaryDateLabel,
          item.nickname,
          item.userId,
          item.submitted ? 'ส่งข้อมูลแล้ว' : 'ยังไม่ส่ง',
          item.submitted ? item.checkupDateLabel : 'ยังไม่ส่งข้อมูล',
          item.submitted ? item.weightKg : '-',
          item.submitted ? item.heightCm : '-',
          item.submitted ? item.bmi : '-',
          item.submitted ? item.shirtSize : '-',
          item.submitted && item.shoeSize ? item.shoeSize : '-',
          item.submitted ? item.condition : '-',
          item.note || '-',
        ])
      );
    } else if (reportCategory === 'attendance') {
      downloadCsv(
        `barnhem-attendance-${todayTag}.csv`,
        ['พี่เลี้ยง', 'PIN', 'ประเภท', 'วิธีลงเวลา', 'สถานะอนุมัติ', 'เวลาที่ปรับรับรอง', 'กะงาน', 'โหมดอุปกรณ์', 'หมายเหตุ', 'เวลาบันทึก'],
        attendances.map((r) => [
          r.nickname,
          r.userId,
          getAttendanceActionLabel(r.actionType),
          r.verificationMethod === 'forgot_tap'
            ? '[ลืมกดลงเวลา (ชดเชย +15 นาที)]'
            : r.verificationMethod === 'board_code'
            ? `รหัสกระดาน (${r.boardCodeUsed || '-'})`
            : 'ถ่ายรูปประทับลายน้ำ',
          r.approvalStatus === 'pending'
            ? 'รออนุมัติ'
            : r.approvalStatus === 'rejected'
            ? 'ไม่อนุมัติ (ตัดวันลา)'
            : 'อนุมัติแล้ว',
          r.adjustedTimeStr ? `${r.adjustedTimeStr} น.` : '-',
          r.shiftLabel || '-',
          r.deviceMode,
          r.note || '-',
          formatThaiDateTime(r.createdAt),
        ])
      );
    } else if (reportCategory === 'routine_penalties') {
      const targetSummary =
        routineSummaries.find((s) => s.weekKey === selectedSummaryWeekKey) ||
        routineSummaries[0];
      const currentWeekKey = getWeekCycleKey(new Date());
      const rows = targetSummary
        ? targetSummary.items
        : buildWeeklySummaryItems(routineLogs, currentWeekKey);
      const label = targetSummary
        ? targetSummary.weekKey
        : currentWeekKey;
      downloadCsv(
        `barnhem-routine-penalties-${label}.csv`,
        [
          'รอบสัปดาห์',
          'ชื่อเล่น',
          'PIN',
          'เช็กอินรวม',
          'ตรงเวลา',
          'สาย/ผิดกติกา',
          'ค่าปรับรวม(บาท)',
          'หักวันฟรีเดย์(วัน)',
          'ทำความสะอาดครัว(ครั้ง)',
          'รายละเอียด',
        ],
        rows.map((r) => [
          targetSummary?.periodLabel || formatWeekCyclePeriodLabel(currentWeekKey),
          r.nickname,
          r.userId,
          r.totalCheckins,
          r.onTimeCount,
          r.lateCount,
          r.totalFineBaht,
          r.freeDayDeductions,
          r.kitchenCleanings,
          r.details,
        ])
      );
    } else if (reportCategory === 'directory') {
      const directoryRows = isMasterAdmin
        ? memberPins
        : BUILT_IN_USERS.map((u) => ({
            pin: u.pin,
            nickname: u.nickname,
            role: u.role,
            position: u.position,
            hasMobile: u.hasMobile,
          }));
      downloadCsv(
        `barnhem-members-${todayTag}.csv`,
        ['ชื่อ', 'ตำแหน่ง', 'ประเภทบัญชี', 'สถานะมือถือ', 'เช็กอินเช้า', 'PIN'],
        directoryRows.map((u) => [
          u.role === 'kid' ? formatKidDisplayName(u.nickname, u) : u.nickname,
          u.position,
          u.role === 'staff' ? 'ผู้ใหญ่/พี่เลี้ยง' : 'เด็ก',
          u.hasMobile ? 'มีมือถือ 📱' : 'ไม่มีมือถือ',
          u.role === 'kid'
            ? u.hasMobile
              ? 'อาทิตย์ (📱 PIN / ถ่ายรูป)'
              : 'อาทิตย์ (แท็บเล็ต · PIN เท่านั้น)'
            : '-',
          isMasterAdmin ? u.pin : '••••',
        ])
      );
    } else {
      downloadCsv(
        `barnhem-leaves-${todayTag}.csv`,
        ['พี่เลี้ยง', 'ประเภทคำขอ', 'วันที่เริ่ม', 'ถึงวันที่', 'เหตุผล', 'สถานะ', 'เวลาบันทึก'],
        leaves.map((r) => [
          r.nickname,
          getLeaveTypeLabel(r),
          r.leaveDate,
          r.endDate || r.leaveDate,
          r.reason,
          getLeaveStatusLabel(r.status),
          formatThaiDateTime(r.createdAt),
        ])
      );
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-3 sm:px-6 py-5 pb-safe space-y-5">
      {/* Staff Greeting Card */}
      <div className="rounded-3xl bg-white border-2 border-[#EDD8C7] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="flex items-center gap-3">
          <BearAvatar className="w-12 h-12 shrink-0" />
          <div>
            <p className="text-sm font-bold text-[#388575]">
              สวัสดี {user.isMasterAdmin ? 'ทีมงาน BARNHEM' : user.nickname}
              {isManager ? ' · ผู้จัดการ' : ''}
            </p>
            <h1 className="text-xl sm:text-2xl font-bold text-[#4A2E20] font-display">
              {isManager
                ? 'สรุปข้อมูลทั้งหมด & อนุมัติวันลา'
                : 'ตั้งค่าปุ่มคำสั่งเด็ก & สรุปข้อมูล'}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isManager && <ChangePinButton user={user} onPinChanged={onUserUpdated} />}
          <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3]">
            {!isManager && (
              <button
                type="button"
                onClick={() => setActiveTab('controls')}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'controls'
                    ? 'bg-white text-[#4A2E20] shadow-xs'
                    : 'text-[#7C5C4C] hover:text-[#4A2E20]'
                }`}
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>ตั้งค่า &amp; รูปธีม</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('links')}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'links'
                  ? 'bg-white text-[#D65A69] shadow-xs'
                  : 'text-[#7C5C4C] hover:text-[#4A2E20]'
              }`}
            >
              <QrCode className="w-4 h-4" />
              <span>ลิงก์ Rich Menu &amp; QR</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('reports')}
              className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                activeTab === 'reports'
                  ? 'bg-white text-[#4A2E20] shadow-xs'
                  : 'text-[#7C5C4C] hover:text-[#4A2E20]'
              }`}
            >
              <TableProperties className="w-4 h-4" />
              <span>{isManager ? 'อนุมัติลา & สรุปข้อมูล' : 'ดูสรุปข้อมูลทั้งหมด'}</span>
            </button>
            {isMasterAdmin && (
              <button
                type="button"
                onClick={() => setActiveTab('pins')}
                className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap cursor-pointer ${
                  activeTab === 'pins'
                    ? 'bg-[#4A2E20] text-white shadow-xs'
                    : 'text-[#7C5C4C] hover:text-[#4A2E20]'
                }`}
              >
                <KeyRound className="w-4 h-4" />
                <span>รหัสผ่านทุกคน</span>
              </button>
            )}
          </div>
        </div>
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

      {/* Primary Attendance Verification Mode Switch for Managers & Master Admin */}
      {((!isManager && activeTab === 'controls') || activeTab === 'reports') && (
        <AttendanceVerificationModeCard
          rosterMode={rosterMode}
          busyMode={savingVerificationMode}
          busyRotate={rotatingBoardCode}
          onSelectMode={(nextMode) =>
            void handleSelectAttendanceVerificationMode(nextMode)
          }
          onRotateCode={() => void handleRotateDailyBoardCode()}
        />
      )}

      {/* TAB 1: Controls, Driver Status & Seasonal Theme Uploader */}
      {!isManager && activeTab === 'controls' && (
        <div className="space-y-5">
          {/* Creator-Only Persistent Forehead QR Control Card */}
          {isMasterAdmin && (
            <section className="rounded-3xl bg-white border-2 border-[#EAB865] p-5 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#FFF3E8] border border-[#EAB865] text-[#B45309] flex items-center justify-center shrink-0">
                    <QrCode className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-[#4A2E20] font-display">
                      QR แช่หน้าจอเช็กอินเด็ก (จุดลับหน้าผากพี่หมี · เฉพาะผู้สร้าง)
                    </h2>
                    <p className="text-xs text-[#7C5C4C] mt-0.5">
                      เปิดแช่ทิ้งไว้ให้น้องสแกนได้นานตามต้องการ ไม่หมดอายุทุก 1 นาที · เปลี่ยนรหัสหรือปิดชั่วคราวได้จากที่นี่เท่านั้น
                    </p>
                  </div>
                </div>
                <span
                  className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold shrink-0 self-start sm:self-center ${
                    isPersistentQrActive
                      ? 'bg-[#EEF9F4] border border-[#B6E4D4] text-[#287863]'
                      : 'bg-[#FFF2F4] border border-[#F2CFD6] text-[#B93849]'
                  }`}
                >
                  {isPersistentQrActive
                    ? `เปิดใช้งานอยู่ · รหัส ${persistentQrSession?.manualToken}`
                    : persistentQrSession
                    ? 'ปิดใช้งานชั่วคราว'
                    : 'ยังไม่เปิดใช้งาน'}
                </span>
              </div>

              <div className="flex flex-col md:flex-row items-center gap-4 rounded-2xl bg-[#FFFDF9] border border-[#EAD5C3] p-4">
                {isPersistentQrActive && persistentQrImageUrl ? (
                  <div className="w-36 h-36 p-2 rounded-2xl bg-white border-2 border-[#EAB865] shrink-0">
                    <img
                      src={persistentQrImageUrl}
                      alt="ตัวอย่าง QR แช่หน้าจอ BARNHEM"
                      className="w-full h-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-36 h-36 rounded-2xl bg-[#FFF6EC] border-2 border-dashed border-[#E6D0BE] flex flex-col items-center justify-center text-center p-3 shrink-0">
                    <PauseCircle className="w-7 h-7 text-[#B45309] mb-1" />
                    <span className="text-[11px] font-bold text-[#7C5C4C]">
                      ยังไม่มี QR ที่เปิดอยู่
                    </span>
                  </div>
                )}

                <div className="flex-1 w-full space-y-3">
                  <div className="text-xs text-[#5C3A21] space-y-1">
                    {isPersistentQrActive ? (
                      <>
                        <p className="font-bold text-[#287863]">
                          อัปเดตรหัสล่าสุด:{' '}
                          {persistentQrSession?.rotatedAtMs
                            ? new Date(
                                persistentQrSession.rotatedAtMs
                              ).toLocaleString('th-TH', {
                                dateStyle: 'medium',
                                timeStyle: 'short',
                              })
                            : '-'}
                        </p>
                        <p className="text-[#7C5C4C]">
                          แตะที่ <strong>หน้าผากพี่หมี (ด้านบนจมูก)</strong> บนหน้าแรกเพื่อเปิดหน้าจอ QR แช่ทิ้งไว้ให้เด็กสแกนได้เลย · เมื่อกดเปลี่ยน QR ใหม่ รูปถ่ายหรือลิงก์เก่าจะใช้งานไม่ได้ทันที
                        </p>
                      </>
                    ) : (
                      <p className="text-[#7C5C4C]">
                        กดปุ่มด้านล่างเพื่อสร้างและเปิดใช้งาน QR แช่หน้าจอชุดใหม่ จากนั้นสามารถแตะที่หน้าผากพี่หมีบนหน้าแรกเพื่อเปิดจอแช่ไว้ได้ทันทีค่ะ
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={persistentQrBusy !== null}
                      onClick={() => void handleCreatorRotatePersistentQr()}
                      className="min-h-[42px] px-4 rounded-xl bg-[#D65A69] hover:bg-[#C24A59] disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-4 h-4 ${
                          persistentQrBusy === 'rotate' ? 'animate-spin' : ''
                        }`}
                      />
                      <span>
                        {persistentQrBusy === 'rotate'
                          ? 'กำลังสร้าง QR ใหม่...'
                          : isPersistentQrActive
                          ? 'เปลี่ยน QR Code ใหม่ทันที'
                          : 'สร้างและเปิดใช้งาน QR ใหม่'}
                      </span>
                    </button>

                    {persistentQrSession && (
                      <button
                        type="button"
                        disabled={persistentQrBusy !== null}
                        onClick={() =>
                          void handleCreatorTogglePersistentQr(
                            !isPersistentQrActive
                          )
                        }
                        className={`min-h-[42px] px-4 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                          isPersistentQrActive
                            ? 'bg-[#FFF3E8] hover:bg-[#FCE8EB] border-[#E6D0BE] text-[#9E2E2B]'
                            : 'bg-[#EEF9F4] hover:bg-[#D8F2E8] border-[#B6E4D4] text-[#287863]'
                        }`}
                      >
                        {isPersistentQrActive ? (
                          <>
                            <PauseCircle className="w-4 h-4" />
                            <span>ปิดใช้งานชั่วคราว</span>
                          </>
                        ) : (
                          <>
                            <PlayCircle className="w-4 h-4" />
                            <span>เปิดใช้ QR เดิมต่อ</span>
                          </>
                        )}
                      </button>
                    )}

                    {isPersistentQrActive && (
                      <>
                        <button
                          type="button"
                          onClick={() => void handleCopyPersistentQrUrl()}
                          className="min-h-[42px] px-3.5 rounded-xl bg-white hover:bg-[#FFF3E8] border border-[#E6D0BE] text-xs font-bold text-[#4A2E20] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {copiedPersistentQrLink ? (
                            <>
                              <Check className="w-3.5 h-3.5 text-[#287863]" />
                              <span className="text-[#287863]">คัดลอกแล้ว</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>คัดลอกลิงก์</span>
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={handleDownloadPersistentQrPng}
                          className="min-h-[42px] px-3.5 rounded-xl bg-white hover:bg-[#FFF3E8] border border-[#E6D0BE] text-xs font-bold text-[#4A2E20] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5 text-[#D98A36]" />
                          <span>โหลดภาพ QR</span>
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* Driver Status Card (KOOK & KIK) inside ตั้งค่าปุ่มคำสั่งเด็ก */}
          <section className="rounded-3xl bg-white border-2 border-[#B6E4D4] p-5 sm:p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#E3F3EE] text-[#287863] flex items-center justify-center shrink-0">
                  <Car className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg font-bold text-[#4A2E20] font-display">
                    เช็คสถานะคนขับรถ (KOOK &amp; KIK)
                  </h2>
                  <p className="text-xs text-[#7C5C4C]">
                    ตรวจสอบและอัปเดตสถานะการขับรถของพี่กุ๊กและพี่กิ๊ก พร้อมประวัติเข้า-ออกงานล่าสุด
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadDriverPanel()}
                disabled={loadingDrivers}
                className="self-start sm:self-auto min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#287863] inline-flex items-center gap-1.5 hover:bg-[#D8F2E8]"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingDrivers ? 'animate-spin' : ''}`}
                />
                <span>อัปเดตสถานะล่าสุด</span>
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* KOOK & KIK Illustration */}
              <div className="lg:col-span-4 overflow-hidden rounded-2xl border-2 border-[#B6E4D4] bg-[#EEF9F4]">
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_ftudq8ftudq8ftud_405e9f35.jpeg"
                  alt="KOOK และ KIK คนขับรถประจำ BARNHEM"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto block"
                />
              </div>

              {/* KOOK & KIK Status Controls */}
              <div className="lg:col-span-8 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* KOOK Card */}
                  <div className="rounded-2xl bg-[#FFFDF9] border border-[#EAD5C3] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-base text-[#4A2E20] font-display">
                        คนขับรถ: KOOK (กุ๊ก)
                      </span>
                      <span className="text-xs font-bold text-[#287863]">
                        {driverStatus.kookStatus === 'driving_kids' ||
                        driverStatus.kookStatus === 'driving'
                          ? 'กำลังขับรถรับ-ส่งน้อง'
                          : driverStatus.kookStatus === 'driving_ot'
                          ? 'ขับรถนอกเวลา (OT)'
                          : 'ว่าง / อยู่ที่มูลนิธิ'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'at_foundation', label: 'อยู่ที่มูลนิธิ' },
                          { id: 'driving_kids', label: 'รับ-ส่งน้อง' },
                          { id: 'driving_ot', label: 'ขับนอกเวลา' },
                        ] as { id: DriverStatusValue; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDriverStatus((prev) => ({
                              ...prev,
                              kookStatus: opt.id,
                            }))
                          }
                          className={`min-h-[38px] px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-all ${
                            driverStatus.kookStatus === opt.id
                              ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                              : 'bg-white border-[#EAD5C3] text-[#7C5C4C] hover:border-[#388575]/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      maxLength={200}
                      value={driverStatus.kookNote}
                      onChange={(e) =>
                        setDriverStatus((prev) => ({
                          ...prev,
                          kookNote: e.target.value,
                        }))
                      }
                      placeholder="เส้นทาง / หมายเหตุของ KOOK"
                      className="w-full min-h-[40px] rounded-xl bg-[#FFF9F2] border border-[#E6D0BE] px-3 py-1.5 text-xs text-[#4A2E20] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#388575]"
                    />
                  </div>

                  {/* KIK Card */}
                  <div className="rounded-2xl bg-[#FFFDF9] border border-[#EAD5C3] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-base text-[#4A2E20] font-display">
                        คนขับรถ: KIK (กิ๊ก)
                      </span>
                      <span className="text-xs font-bold text-[#287863]">
                        {driverStatus.kikStatus === 'driving_kids' ||
                        driverStatus.kikStatus === 'driving'
                          ? 'กำลังขับรถรับ-ส่งน้อง'
                          : driverStatus.kikStatus === 'driving_ot'
                          ? 'ขับรถนอกเวลา (OT)'
                          : 'ว่าง / อยู่ที่มูลนิธิ'}
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'at_foundation', label: 'อยู่ที่มูลนิธิ' },
                          { id: 'driving_kids', label: 'รับ-ส่งน้อง' },
                          { id: 'driving_ot', label: 'ขับนอกเวลา' },
                        ] as { id: DriverStatusValue; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setDriverStatus((prev) => ({
                              ...prev,
                              kikStatus: opt.id,
                            }))
                          }
                          className={`min-h-[38px] px-2 py-1.5 rounded-xl border text-[11px] font-bold transition-all ${
                            driverStatus.kikStatus === opt.id
                              ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                              : 'bg-white border-[#EAD5C3] text-[#7C5C4C] hover:border-[#388575]/40'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      maxLength={200}
                      value={driverStatus.kikNote}
                      onChange={(e) =>
                        setDriverStatus((prev) => ({
                          ...prev,
                          kikNote: e.target.value,
                        }))
                      }
                      placeholder="เส้นทาง / หมายเหตุของ KIK"
                      className="w-full min-h-[40px] rounded-xl bg-[#FFF9F2] border border-[#E6D0BE] px-3 py-1.5 text-xs text-[#4A2E20] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#388575]"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <span className="text-xs text-[#7C5C4C]">
                    {driverStatus.updatedAt
                      ? `อัปเดตล่าสุด: ${formatThaiDateTime(driverStatus.updatedAt)}`
                      : 'ยังไม่ได้บันทึกการอัปเดตสถานะล่าสุด'}
                  </span>
                  <button
                    type="button"
                    disabled={savingDriverStatus}
                    onClick={handleSaveDriverStatus}
                    className="min-h-[44px] rounded-2xl bg-[#388575] text-white font-bold text-xs sm:text-sm px-5 py-2.5 flex items-center justify-center gap-2 hover:bg-[#2E7062] active:scale-[0.98] transition-all disabled:opacity-60"
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {savingDriverStatus
                        ? 'กำลังบันทึกสถานะ...'
                        : 'บันทึกสถานะคนขับรถ'}
                    </span>
                  </button>
                </div>

                {/* Recent Staff Driving & Attendance Check-ins */}
                <div className="pt-3 border-t border-[#E6EFEA]">
                  <div className="text-xs font-bold text-[#4A2E20] mb-2">
                    บันทึกเวลาคนขับรถ / พี่เลี้ยงล่าสุด ({recentDriverLogs.length})
                  </div>
                  {recentDriverLogs.length === 0 ? (
                    <p className="text-xs text-[#7C5C4C]">
                      ยังไม่มีประวัติการลงเวลาขับรถหรือเข้า-ออกงาน
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                      {recentDriverLogs.map((log) => (
                        <div
                          key={log.id}
                          className="flex items-center gap-2.5 rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] p-2 text-xs"
                        >
                          {log.photoDataUrl &&
                            log.photoDataUrl.startsWith('data:image/') && (
                              <button
                                type="button"
                                onClick={() => setPreviewPhoto(log.photoDataUrl)}
                                className="w-10 h-10 rounded-lg overflow-hidden border border-[#EAD5C3] shrink-0"
                              >
                                <img
                                  src={log.photoDataUrl}
                                  alt={log.nickname}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            )}
                          <div className="min-w-0 flex-1">
                            <div className="font-bold text-[#4A2E20] truncate">
                              {log.nickname} ·{' '}
                              <span className="text-[#287863]">
                                {getAttendanceActionLabel(log.actionType)}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#7C5C4C] truncate">
                              {log.note ? `${log.note} · ` : ''}
                              {formatThaiDateTime(log.createdAt)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Kid Command Toggles */}
            <section className="rounded-3xl bg-white border-2 border-[#EDD8C7] p-5 sm:p-6 shadow-sm space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#4A2E20] font-display">
                ตั้งค่าปุ่มคำสั่งเด็ก
              </h2>
              <p className="text-xs text-[#7C5C4C] mt-0.5">
                กำหนดวันและสิทธิ์การกดปุ่มต่างๆ ในหน้าแรกสำหรับน้องๆ
              </p>
            </div>

            <div className="space-y-3">
              {/* Wakeup Schedule Toggle */}
              <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm text-[#4A2E20]">
                    วันเปิดเช็กอินตื่นเช้า
                  </div>
                  <div className="text-xs text-[#7C5C4C] mt-0.5">
                    {allowWakeupDaily
                      ? 'โหมดทดสอบ: เปิดให้กดเช็กอินได้ทุกวัน'
                      : 'ค่าปกติ: จันทร์–เสาร์ ไม่มีเช็กอิน · เปิดเฉพาะวันอาทิตย์ 08:00–08:20 น.'}
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={allowWakeupDaily}
                  onClick={() => setAllowWakeupDaily((v) => !v)}
                  className={`shrink-0 min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${
                    allowWakeupDaily
                      ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                      : 'bg-white border-[#DFC4AE] text-[#7C5C4C]'
                  }`}
                >
                  {allowWakeupDaily ? 'เปิดทุกวัน (ทดสอบ)' : 'เฉพาะวันอาทิตย์'}
                </button>
              </div>

              {/* Wakeup Photo Mode Toggle (Mobile Kids) */}
              <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm text-[#4A2E20]">
                    โหมดถ่ายรูปเช็กอินตื่นเช้า (กลุ่มมีมือถือ 📱)
                  </div>
                  <div className="text-xs text-[#7C5C4C] mt-0.5">
                    เปิด/ปิดการถ่ายรูปเช็กอินสำหรับน้องที่มีมือถือ (น้องที่ไม่มีมือถือใช้รหัส PIN อย่างเดียว)
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={wakeupAllowPhoto}
                  onClick={() => {
                    const nextPhoto = !wakeupAllowPhoto;
                    setWakeupAllowPhoto(nextPhoto);
                    if (!nextPhoto && !wakeupAllowPin) {
                      setWakeupAllowPin(true);
                    }
                  }}
                  className={`shrink-0 min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${
                    wakeupAllowPhoto
                      ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                      : 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                  }`}
                >
                  {wakeupAllowPhoto ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                </button>
              </div>

              {/* Wakeup PIN Check-in Mode Toggle (Mobile Kids) */}
              <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm text-[#4A2E20]">
                    โหมดใส่รหัส PIN เช็กอินตื่นเช้า (กลุ่มมีมือถือ 📱)
                  </div>
                  <div className="text-xs text-[#7C5C4C] mt-0.5">
                    เปิด/ปิดการใส่รหัส PIN 4 หลักสำหรับน้องที่มีมือถือ (แท็บเล็ตกลุ่มไม่มีมือถือใช้ PIN เสมอ)
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={wakeupAllowPin}
                  onClick={() => {
                    const nextPin = !wakeupAllowPin;
                    setWakeupAllowPin(nextPin);
                    if (!nextPin && !wakeupAllowPhoto) {
                      setWakeupAllowPhoto(true);
                    }
                  }}
                  className={`shrink-0 min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${
                    wakeupAllowPin
                      ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                      : 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                  }`}
                >
                  {wakeupAllowPin ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                </button>
              </div>

              {/* Shopping Toggle */}
              <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm text-[#4A2E20]">
                    ปุ่มเบิกรายการซื้อของใช้
                  </div>
                  <div className="text-xs text-[#7C5C4C] mt-0.5">
                    เปิดหรือปิดการส่งคำขอเบิกซื้อของใช้
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enableShopping}
                  onClick={() => setEnableShopping((v) => !v)}
                  className={`shrink-0 min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${
                    enableShopping
                      ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                      : 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                  }`}
                >
                  {enableShopping ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                </button>
              </div>

              {/* Health Toggle */}
              <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-sm text-[#4A2E20]">
                    ปุ่มอัปเดตข้อมูลสุขภาพประจำเดือน
                  </div>
                  <div className="text-xs text-[#7C5C4C] mt-0.5">
                    เปิดหรือปิดการบันทึกน้ำหนัก ส่วนสูง และสุขภาพ
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={enableHealth}
                  onClick={() => setEnableHealth((v) => !v)}
                  className={`shrink-0 min-h-[40px] px-4 py-1.5 rounded-xl text-xs font-bold border-2 transition-all ${
                    enableHealth
                      ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                      : 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                  }`}
                >
                  {enableHealth ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                </button>
              </div>
            </div>

            <button
              type="button"
              disabled={savingConfig}
              onClick={handleSaveControls}
              className="w-full min-h-[50px] rounded-2xl bg-[#388575] text-white font-bold text-sm px-5 py-3 flex items-center justify-center gap-2 hover:bg-[#2E7062] active:scale-[0.98] transition-all disabled:opacity-60"
            >
              <Save className="w-4 h-4" />
              <span>
                {savingConfig ? 'กำลังบันทึก...' : 'บันทึกการตั้งค่าปุ่มคำสั่ง'}
              </span>
            </button>

            {/* LINE Rich Menu & QR Code Quick Jump */}
            <div className="pt-4 border-t border-[#F2E4D8] space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-3.5">
                <div className="space-y-0.5">
                  <div className="text-xs sm:text-sm font-bold text-[#4A2E20] flex items-center gap-1.5">
                    <QrCode className="w-4 h-4 text-[#D65A69]" />
                    <span>รวมลิงก์ LINE Rich Menu &amp; คิวอาร์โค้ดทั้งหมด</span>
                  </div>
                  <p className="text-[11px] text-[#7C5C4C] font-mono">
                    https://barnhembare-line.vercel.app/
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('links')}
                  className="shrink-0 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#D65A69] text-white text-xs font-bold hover:bg-[#C24A59] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>ดู &amp; โหลด QR ทั้งหมด</span>
                </button>
              </div>
            </div>
          </section>

          {/* Seasonal Theme Images Uploader */}
          <section className="rounded-3xl bg-white border-2 border-[#EDD8C7] p-5 sm:p-6 shadow-sm space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#4A2E20] font-display">
                เปลี่ยนรูปภาพหน้าหลักตามเทศกาล
              </h2>
              <p className="text-xs text-[#7C5C4C] mt-0.5">
                อัปโหลดภาพธีมใหม่ (เช่น สงกรานต์, เปิดเทอม, ปิดเทอม) ระบบจะย่อขนาดให้อัตโนมัติ
              </p>
            </div>

            <div>
              <label
                htmlFor="theme-label"
                className="block text-sm font-bold text-[#4A2E20] mb-1.5"
              >
                ชื่อธีมเทศกาล
              </label>
              <input
                id="theme-label"
                type="text"
                maxLength={80}
                value={themeLabel}
                onChange={(e) => setThemeLabel(e.target.value)}
                placeholder="เช่น ธีมสงกรานต์ 2026"
                className="w-full min-h-[46px] rounded-2xl bg-[#FFF9F2] border-2 border-[#E6D0BE] px-4 py-2 text-sm text-[#4A2E20] focus:outline-none focus:border-[#388575]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Image 1: Menu Grid */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#4A2E20]">
                  รูปภาพที่ 1: ภาพเมนู 6 ช่อง
                </span>
                <div className="overflow-hidden rounded-2xl border border-[#EAD5C3] bg-[#FFF9F2] aspect-[2500/1686]">
                  <img
                    src={menuGridImage || DEFAULT_MENU_GRID_IMAGE}
                    alt="ตัวอย่างภาพเมนู 6 ช่อง"
                    className="w-full h-full object-cover block"
                  />
                </div>
                <label className="min-h-[42px] rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] px-3 py-2 flex items-center justify-center gap-1.5 text-xs font-bold text-[#4A2E20] cursor-pointer hover:bg-[#FFE8D6]">
                  <ImagePlus className="w-4 h-4 text-[#D65A69]" />
                  <span>เปลี่ยนภาพเมนู 6 ช่อง</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleThemeImageUpload('menu', e)}
                    className="hidden"
                  />
                </label>
              </div>

              {/* Image 2: Register Banner */}
              <div className="space-y-2">
                <span className="block text-xs font-bold text-[#4A2E20]">
                  รูปภาพที่ 2: ภาพลงทะเบียนผู้ใช้ใหม่
                </span>
                <div className="overflow-hidden rounded-2xl border border-[#EAD5C3] bg-[#FFF9F2] aspect-square max-h-44 mx-auto">
                  <img
                    src={registerBannerImage || DEFAULT_REGISTER_BANNER_IMAGE}
                    alt="ตัวอย่างภาพลงทะเบียน"
                    className="w-full h-full object-cover block"
                  />
                </div>
                <label className="min-h-[42px] rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] px-3 py-2 flex items-center justify-center gap-1.5 text-xs font-bold text-[#4A2E20] cursor-pointer hover:bg-[#FFE8D6]">
                  <ImagePlus className="w-4 h-4 text-[#D65A69]" />
                  <span>เปลี่ยนภาพลงทะเบียน</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleThemeImageUpload('register', e)}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
              <button
                type="button"
                disabled={savingTheme}
                onClick={handleSaveTheme}
                className="flex-1 min-h-[50px] rounded-2xl bg-[#4A2E20] text-white font-bold text-sm px-5 py-3 flex items-center justify-center gap-2 hover:bg-[#3A2318] active:scale-[0.98] transition-all disabled:opacity-60"
              >
                <BearPawIcon className="w-4 h-4" />
                <span>{savingTheme ? 'กำลังบันทึก...' : 'บันทึกรูปภาพธีม'}</span>
              </button>
              <button
                type="button"
                disabled={savingTheme}
                onClick={handleResetTheme}
                className="min-h-[50px] rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] font-bold text-sm px-4 py-3 flex items-center justify-center gap-1.5 hover:bg-[#FFE8D6]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>รีเซ็ตค่าเริ่มต้น</span>
              </button>
            </div>
          </section>
          </div>

          {/* 8 Seasonal Driver Cartoon Upload Slots (Master Admin 1942 Only) */}
          {isMasterAdmin && (
            <section className="rounded-3xl bg-white border-2 border-[#B6E4D4] p-5 sm:p-6 shadow-sm space-y-5">
              <div>
                <h2 className="text-lg font-bold text-[#4A2E20] font-display">
                  อัปโหลดรูปการ์ตูนคนขับรถ 4 ฤดู (8 ช่อง — เฉพาะผู้ดูแล 1942)
                </h2>
                <p className="text-xs text-[#7C5C4C] mt-0.5">
                  รูปภาพบนการ์ด KOOK &amp; KIK จะเปลี่ยนตามหมุดสภาพอากาศของอำเภอถลางโดยอัตโนมัติ (ย่อขนาดไม่เกิน 600px)
                </p>
              </div>

              {(
                [
                  { driver: 'kook', title: '🌻 พี่กุ๊ก (KOOK) — 4 สภาพอากาศ' },
                  { driver: 'kik', title: '🦋 พี่กิ๊ก (KIK) — 4 สภาพอากาศ' },
                ] as const
              ).map(({ driver, title }) => (
                <div key={driver} className="space-y-3">
                  <div className="text-sm font-bold text-[#287863]">{title}</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    {(
                      [
                        { mood: 'rain', label: '🌧️ ฝนตก' },
                        { mood: 'hot', label: '☀️ แดดจัด' },
                        { mood: 'clear', label: '⛅ แจ่มใส' },
                        { mood: 'cold', label: '❄️ อากาศหนาว' },
                      ] as const
                    ).map(({ mood, label }) => {
                      const slotId = `${driver}_${mood}` as DriverWeatherSlotId;
                      const currentImg = driverWeatherAssets[slotId];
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
                              src={
                                currentImg ||
                                DEFAULT_DRIVER_WEATHER_IMAGES[slotId]
                              }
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
                                onClick={() =>
                                  void handleResetDriverSeasonSlot(slotId)
                                }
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
                </div>
              ))}
            </section>
          )}

          {/* Unified Rich Menu Links & Custom Branded QR Code Hub inside Admin/Creator view */}
          <RichMenuQrHub />
        </div>
      )}

      {/* TAB 2: Dedicated LINE Rich Menu Links & QR Code Designer */}
      {activeTab === 'links' && (
        <div className="space-y-5">
          {isMasterAdmin && (
            <section className="rounded-3xl bg-white border-2 border-[#EAB865] p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <h3 className="text-sm sm:text-base font-bold text-[#4A2E20] flex items-center gap-2">
                  <QrCode className="w-4 h-4 text-[#D98A36]" />
                  <span>
                    QR แช่หน้าจอ (จุดลับหน้าผากพี่หมี):{' '}
                    {isPersistentQrActive
                      ? `เปิดอยู่ (${persistentQrSession?.manualToken})`
                      : 'ยังไม่เปิดใช้งาน'}
                  </span>
                </h3>
                <p className="text-xs text-[#7C5C4C]">
                  เปลี่ยนรหัส QR ชุดใหม่หรือเปิด/ปิดได้ทันทีเฉพาะผู้สร้าง
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  disabled={persistentQrBusy !== null}
                  onClick={() => void handleCreatorRotatePersistentQr()}
                  className="min-h-[40px] px-4 rounded-xl bg-[#D65A69] hover:bg-[#C24A59] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      persistentQrBusy === 'rotate' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    {isPersistentQrActive
                      ? 'เปลี่ยน QR ใหม่ทันที'
                      : 'สร้างและเปิด QR ใหม่'}
                  </span>
                </button>
                {persistentQrSession && (
                  <button
                    type="button"
                    disabled={persistentQrBusy !== null}
                    onClick={() =>
                      void handleCreatorTogglePersistentQr(
                        !isPersistentQrActive
                      )
                    }
                    className="min-h-[40px] px-3.5 rounded-xl bg-[#FFF3E8] hover:bg-[#FCE8EB] border border-[#E6D0BE] text-xs font-bold text-[#4A2E20] cursor-pointer"
                  >
                    {isPersistentQrActive ? 'ปิดชั่วคราว' : 'เปิดใช้ต่อ'}
                  </button>
                )}
              </div>
            </section>
          )}
          <RichMenuQrHub />
        </div>
      )}

      {/* TAB 4: Creator-Only Live PIN Directory for Everyone */}
      {isMasterAdmin && activeTab === 'pins' && (
        <section className="rounded-3xl bg-white border-2 border-[#EDD8C7] p-4 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F2E4D8]">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] flex items-center justify-center shrink-0">
                <KeyRound className="w-5 h-5 text-[#D98A36]" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#4A2E20] font-display">
                  สมุดรหัสผ่าน (PIN 4 หลัก) ของทุกคนในบ้าน
                </h2>
                <p className="text-xs text-[#7C5C4C] mt-0.5">
                  แสดงรหัสล่าสุดแบบเรียลไทม์ทั้งสมาชิกหลัก, พี่เลี้ยงที่เปลี่ยนรหัสแล้ว และสมาชิกที่ลงทะเบียนใหม่ (ดูได้เฉพาะผู้สร้าง 1942)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setMaskAllPins((prev) => !prev)}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-xs font-bold text-[#4A2E20] inline-flex items-center gap-1.5 hover:bg-[#FFE8D6] cursor-pointer"
              >
                {maskAllPins ? (
                  <>
                    <Eye className="w-3.5 h-3.5 text-[#388575]" />
                    <span>แสดงรหัสทั้งหมด</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5 text-[#7C5C4C]" />
                    <span>ซ่อนรหัสชั่วคราว</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => void loadCreatorPins()}
                disabled={loadingPins}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#287863] inline-flex items-center gap-1.5 hover:bg-[#D8F2E8] disabled:opacity-60 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loadingPins ? 'animate-spin' : ''}`}
                />
                <span>รีเฟรชรหัสล่าสุด</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const todayTag = new Date().toISOString().slice(0, 10);
                  downloadCsv(
                    `barnhem-all-pins-${todayTag}.csv`,
                    ['ชื่อ', 'ตำแหน่ง', 'ประเภทบัญชี', 'สถานะ', 'รหัส PIN ปัจจุบัน', 'รหัสเดิม'],
                    memberPins.map((m) => [
                      m.role === 'kid'
                        ? formatKidDisplayName(m.nickname, m)
                        : m.nickname,
                      m.position,
                      m.role === 'staff' ? 'ผู้ใหญ่/พี่เลี้ยง' : 'เด็ก',
                      m.source === 'registered' ? 'ลงทะเบียนใหม่' : 'รายชื่อหลัก',
                      m.pin,
                      m.isPinChanged && m.defaultPin ? m.defaultPin : '-',
                    ])
                  );
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#388575] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#2E7062] cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ดาวน์โหลด CSV</span>
              </button>
            </div>
          </div>

          {/* Search & Group Filter */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `ทั้งหมด (${memberPins.length})` },
                  {
                    id: 'staff',
                    label: `ผู้จัดการ / พี่เลี้ยง (${
                      memberPins.filter((m) => m.role === 'staff').length
                    })`,
                  },
                  {
                    id: 'kids',
                    label: `น้องๆ (${
                      memberPins.filter((m) => m.role === 'kid').length
                    })`,
                  },
                  {
                    id: 'registered',
                    label: `ลงทะเบียนใหม่ (${
                      memberPins.filter((m) => m.source === 'registered').length
                    })`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPinGroupFilter(tab.id)}
                  className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                    pinGroupFilter === tab.id
                      ? 'bg-[#4A2E20] text-white shadow-xs'
                      : 'bg-[#FFF3E8] text-[#7C5C4C] hover:text-[#4A2E20]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-72">
              <Search className="w-4 h-4 text-[#9C7B68] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={pinSearch}
                onChange={(e) => setPinSearch(e.target.value)}
                placeholder="ค้นหาชื่อเล่น หรือ รหัส 4 หลัก..."
                className="w-full min-h-[38px] rounded-xl border border-[#E6D0BE] bg-[#FFFDF9] pl-9 pr-8 py-1.5 text-xs sm:text-sm text-[#4A2E20] placeholder:text-[#B09280] focus:outline-none focus:border-[#D98A36]"
              />
              {pinSearch && (
                <button
                  type="button"
                  onClick={() => setPinSearch('')}
                  aria-label="ล้างคำค้นหา"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9C7B68] hover:text-[#4A2E20] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Member PIN Cards / Table */}
          {filteredMemberPins.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#EAD5C3] bg-[#FFFDF9] py-10 text-center text-xs sm:text-sm text-[#7C5C4C]">
              ไม่พบรายชื่อที่ตรงกับเงื่อนไขการค้นหา
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#F2E4D8]">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#FFF3E8] text-[#4A2E20]">
                  <tr>
                    <th className="p-3 font-bold">ชื่อเล่น</th>
                    <th className="p-3 font-bold">ตำแหน่ง / กลุ่ม</th>
                    <th className="p-3 font-bold">มือถือ</th>
                    <th className="p-3 font-bold">รหัสผ่าน (PIN 4 หลัก)</th>
                    <th className="p-3 font-bold text-right">คัดลอก</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2E4D8] bg-white">
                  {filteredMemberPins.map((m) => {
                    const isCopied = copiedPinKey === m.pin;
                    return (
                      <tr key={`${m.pin}-${m.nickname}`} className="hover:bg-[#FFFDF9]">
                        <td className="p-3 font-bold text-[#4A2E20]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>
                              {m.role === 'kid'
                                ? formatKidDisplayName(m.nickname, m)
                                : m.nickname}
                            </span>
                            {m.source === 'registered' && (
                              <span className="rounded-md bg-[#EEF0FC] border border-[#C6C8F0] text-[#353775] px-1.5 py-0.5 text-[10px] font-bold">
                                ลงทะเบียนใหม่
                              </span>
                            )}
                            {m.isPinChanged && (
                              <span className="rounded-md bg-[#FEF3C7] border border-[#F59E0B]/40 text-[#92400E] px-1.5 py-0.5 text-[10px] font-bold">
                                เปลี่ยนรหัสแล้ว
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-lg border text-[11px] font-bold ${
                              m.role === 'staff'
                                ? 'bg-[#E3F3EE] border-[#A7DACD] text-[#1F5A4F]'
                                : m.position === 'พี่ใหญ่'
                                ? 'bg-[#F3EAFF] border-[#D7C3F6] text-[#5B3A8C]'
                                : m.position === 'พี่โต'
                                ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                                : 'bg-[#FFF3E8] border-[#EAD5C3] text-[#8F6814]'
                            }`}
                          >
                            {m.position}
                          </span>
                        </td>
                        <td className="p-3">
                          {m.hasMobile ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#DBEEFC] border border-[#A9D4F5] text-[#2E6FA3] text-[11px] font-bold">
                              📱 มีมือถือ
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#F5EFEA] border border-[#E2D4C8] text-[#7C5C4C] text-[11px] font-semibold">
                              ไม่มีมือถือ
                            </span>
                          )}
                        </td>
                        <td className="p-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center justify-center rounded-xl bg-[#FFF6EC] border border-[#EAD5C3] px-3 py-1 font-mono text-sm sm:text-base font-extrabold tracking-[0.25em] text-[#4A2E20] tabular-nums">
                              {maskAllPins ? '••••' : m.pin}
                            </span>
                            {!maskAllPins && m.isPinChanged && m.defaultPin && (
                              <span className="text-[11px] text-[#8C6854]">
                                (รหัสเดิม: {m.defaultPin})
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="p-3 text-right">
                          <button
                            type="button"
                            onClick={() => void handleCopyMemberPin(m.pin)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold border transition cursor-pointer ${
                              isCopied
                                ? 'bg-[#E6F7EE] border-[#A6DFC0] text-[#1E7A4D]'
                                : 'bg-white hover:bg-[#FFF3E8] border-[#EAD5C3] text-[#4A2E20]'
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5" />
                                <span>คัดลอกแล้ว</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5" />
                                <span>คัดลอก</span>
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* TAB 3: All Reports Summary & CSV Export */}
      {activeTab === 'reports' && (
        <section className="rounded-3xl bg-white border-2 border-[#EDD8C7] p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex flex-col gap-3">
            {/* แถวแรก: ปุ่มจัดการหลักและพื้นที่สำหรับปุ่มเพิ่มเติมในอนาคต */}
            <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-[#F2E4D8]">
              <button
                type="button"
                onClick={handleExportCsv}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-[#388575] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#2E7062]"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ดาวน์โหลด CSV / Excel</span>
              </button>
              {reportCategory !== 'directory' &&
                reportCategory !== 'routine_penalties' &&
                reportCategory !== 'health_summary' && (
                <button
                  type="button"
                  onClick={requestResetCurrentCategory}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold flex items-center gap-1.5 hover:bg-[#FAD6DC]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>ล้างข้อมูลหมวดนี้</span>
                </button>
              )}
              <button
                type="button"
                onClick={requestResetAllModulesData}
                className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#C93B4D] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#AC2F3F]"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>รีเซ็ตข้อมูลทุกหมวด</span>
              </button>
            </div>

            {/* แถวที่ 2: หมวดหมู่รายงานและปุ่มรีเฟรช */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(() => {
                  const pendingLeavesCount = leaves.filter(
                    (l) => l.status === 'submitted'
                  ).length;
                  const pendingForgotCount = attendances.filter(
                    (a) =>
                      a.verificationMethod === 'forgot_tap' &&
                      (a.approvalStatus || 'pending') === 'pending'
                  ).length;
                  return (
                    [
                      { id: 'wakeup', label: `เช็กอินตื่นเช้า (${wakeups.length})` },
                      { id: 'shopping', label: `เบิกของใช้ (${supplies.length})` },
                      { id: 'health', label: `สุขภาพ (${healths.length})` },
                      {
                        id: 'health_summary',
                        label: `สรุปสุขภาพวันที่ 2 (${healthMonthlySummaries.length})`,
                      },
                      {
                        id: 'attendance',
                        label: `เข้า-ออกงาน (${attendances.length})`,
                        pendingCount: pendingForgotCount,
                      },
                      {
                        id: 'leave',
                        label: `แจ้งลางาน (${leaves.length})`,
                        pendingCount: pendingLeavesCount,
                      },
                      {
                        id: 'routine_penalties',
                        label: `สรุปบทลงโทษศุกร์ 22:45 (${routineSummaries.length})`,
                      },
                      { id: 'directory', label: `รายชื่อ & มือถือ (${BUILT_IN_USERS.length})` },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setReportCategory(cat.id)}
                      className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap inline-flex items-center gap-1.5 ${
                        reportCategory === cat.id
                          ? 'bg-[#4A2E20] text-white'
                          : 'bg-[#FFF3E8] text-[#7C5C4C] hover:text-[#4A2E20]'
                      }`}
                    >
                      <span>{cat.label}</span>
                      {'pendingCount' in cat && cat.pendingCount > 0 && (
                        <span className="rounded-md bg-[#D65A69] text-white px-1.5 py-0.5 text-[10px] font-bold">
                          รอ {cat.pendingCount}
                        </span>
                      )}
                    </button>
                  ));
                })()}
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {isMasterAdmin && reportCategory === 'directory' && (
                  <button
                    type="button"
                    onClick={() => void handleSyncBuiltInUsers()}
                    disabled={syncingUsers}
                    className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#287863] flex items-center gap-1.5 hover:bg-[#D8F2E8] disabled:opacity-60"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${syncingUsers ? 'animate-spin' : ''}`}
                    />
                    <span>
                      {syncingUsers ? 'กำลังซิงค์รายชื่อ...' : 'ซิงค์รายชื่อเข้า Firestore'}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadReports()}
                  disabled={loadingReports}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-xs font-bold text-[#4A2E20] flex items-center gap-1.5 hover:bg-[#FFE8D6]"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingReports ? 'animate-spin' : ''}`}
                  />
                  <span>รีเฟรช</span>
                </button>
              </div>
            </div>
          </div>

          {isManager &&
            healthMonthlySummaries.length > 0 &&
            reportCategory !== 'health_summary' && (() => {
              const latest = healthMonthlySummaries[0];
              return (
                <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#1F5A4F]">
                  <div>
                    <span className="font-bold">
                      📋 มีสรุปตรวจสุขภาพประจำเดือน {latest.monthLabel} (วันที่สรุป{' '}
                      {formatThaiFullDateFromKey(latest.summaryDateKey)})
                    </span>{' '}
                    <span>
                      · ส่งแล้ว {latest.submittedCount}/{latest.totalKids} คน
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedHealthSummaryMonthKey(latest.monthKey);
                      setReportCategory('health_summary');
                    }}
                    className="px-3 py-1 rounded-xl bg-[#388575] text-white font-bold hover:bg-[#2E7062] cursor-pointer"
                  >
                    ดูสรุปสุขภาพวันที่ 2
                  </button>
                </div>
              );
            })()}

          {loadingReports ? (
            <div className="py-12 text-center text-sm text-[#7C5C4C]">
              น้องหมีกำลังรวบรวมข้อมูลจาก Firestore...
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-[#EAD5C3]">
              {/* 1. Wakeup Check-ins */}
              {reportCategory === 'wakeup' && (
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#FFF3E8] text-[#4A2E20]">
                    <tr>
                      <th className="p-3 font-bold">รูป</th>
                      <th className="p-3 font-bold">ชื่อเล่น</th>
                      <th className="p-3 font-bold">วันที่เช็กอิน</th>
                      <th className="p-3 font-bold">เวลาบันทึก</th>
                      <th className="p-3 font-bold">หมายเหตุ</th>
                      <th className="p-3 font-bold text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2E4D8]">
                    {wakeups.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-[#7C5C4C]">
                          ยังไม่มีข้อมูลเช็กอินตื่นเช้า
                        </td>
                      </tr>
                    ) : (
                      wakeups.map((row) => (
                        <tr key={row.id} className="hover:bg-[#FFFDF9]">
                          <td className="p-3">
                            {row.photoDataUrl &&
                            row.photoDataUrl.startsWith('data:image/') ? (
                              <button
                                type="button"
                                onClick={() => setPreviewPhoto(row.photoDataUrl)}
                                className="w-12 h-12 rounded-xl overflow-hidden border border-[#EAD5C3] block"
                              >
                                <img
                                  src={row.photoDataUrl}
                                  alt={row.nickname}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : row.photoDataUrl === PIN_VERIFIED_WAKEUP_TOKEN ? (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-[#FFF3E8] border border-[#F4CEB7] px-2 py-1 text-[11px] font-bold text-[#C85A2B]">
                                🔑 PIN
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="p-3 font-bold text-[#4A2E20]">
                            {row.role === 'kid'
                              ? formatKidDisplayName(row.nickname, row.userId)
                              : row.nickname}
                          </td>
                          <td className="p-3 tabular-nums text-[#7C5C4C]">
                            {row.checkedInDate}
                          </td>
                          <td className="p-3 tabular-nums text-[#7C5C4C]">
                            {formatThaiDateTime(row.createdAt)}
                          </td>
                          <td className="p-3 text-[#7C5C4C]">{row.note || '-'}</td>
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => requestDeleteWakeupRow(row)}
                              className="px-2.5 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>ลบ</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {/* 2. Supply Requests */}
              {reportCategory === 'shopping' && (
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#FFF3E8] text-[#4A2E20]">
                    <tr>
                      <th className="p-3 font-bold">ผู้ขอเบิก</th>
                      <th className="p-3 font-bold">รายการของใช้</th>
                      <th className="p-3 font-bold">จำนวน</th>
                      <th className="p-3 font-bold">ราคาประมาณ</th>
                      <th className="p-3 font-bold">รูป/ใบเสร็จ</th>
                      <th className="p-3 font-bold">สถานะ</th>
                      <th className="p-3 font-bold">เวลา</th>
                      <th className="p-3 font-bold text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2E4D8]">
                    {supplies.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="p-6 text-center text-[#7C5C4C]">
                          ยังไม่มีรายการเบิกซื้อของใช้
                        </td>
                      </tr>
                    ) : (
                      supplies.map((row) => (
                        <tr key={row.id} className="hover:bg-[#FFFDF9]">
                          <td className="p-3 font-bold text-[#4A2E20]">
                            {row.role === 'kid'
                              ? formatKidDisplayName(row.nickname, row.userId)
                              : row.nickname}
                          </td>
                          <td className="p-3">
                            <div className="font-semibold text-[#4A2E20]">
                              {row.itemName}
                            </div>
                            {row.category && (
                              <div className="text-[11px] font-semibold text-[#BD4665]">
                                {row.category}
                              </div>
                            )}
                            {row.note && (
                              <div className="text-xs text-[#7C5C4C]">
                                {row.note}
                              </div>
                            )}
                          </td>
                          <td className="p-3 tabular-nums">
                            {row.quantity} {row.unit}
                          </td>
                          <td className="p-3 tabular-nums font-semibold">
                            {row.estimatedPrice.toLocaleString('th-TH')} ฿
                          </td>
                          <td className="p-3">
                            {row.receiptImage ? (
                              <button
                                type="button"
                                onClick={() => setPreviewPhoto(row.receiptImage)}
                                className="w-11 h-11 rounded-xl overflow-hidden border border-[#EAD5C3] block"
                              >
                                <img
                                  src={row.receiptImage}
                                  alt="ใบเสร็จ"
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="p-3">
                            <select
                              value={row.status}
                              onChange={(e) =>
                                handleSupplyStatus(
                                  row.id,
                                  e.target.value as
                                    | 'pending'
                                    | 'approved'
                                    | 'purchased'
                                )
                              }
                              className="rounded-xl border border-[#DFC4AE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#4A2E20]"
                            >
                              <option value="pending">รอดำเนินการ</option>
                              <option value="approved">อนุมัติแล้ว</option>
                              <option value="purchased">ซื้อเรียบร้อย</option>
                            </select>
                          </td>
                          <td className="p-3 tabular-nums text-[#7C5C4C]">
                            {formatThaiDateTime(row.createdAt)}
                          </td>
                          <td className="p-3 text-right">
                            <button
                              type="button"
                              onClick={() => requestDeleteSupplyRow(row)}
                              className="px-2.5 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>ลบ</span>
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {/* 3. Health Logs */}
              {reportCategory === 'health' && (
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#FFF3E8] text-[#4A2E20]">
                    <tr>
                      <th className="p-3 font-bold">ชื่อเล่น</th>
                      <th className="p-3 font-bold">รอบเดือน</th>
                      <th className="p-3 font-bold">วันเดือนปีที่ตรวจสุขภาพ</th>
                      <th className="p-3 font-bold">น้ำหนัก</th>
                      <th className="p-3 font-bold">ส่วนสูง</th>
                      <th className="p-3 font-bold">เสื้อ/รองเท้า</th>
                      <th className="p-3 font-bold">BMI</th>
                      <th className="p-3 font-bold">สุขภาพ/อาการ</th>
                      <th className="p-3 font-bold">รูป</th>
                      <th className="p-3 font-bold">หมายเหตุ</th>
                      <th className="p-3 font-bold text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2E4D8]">
                    {healths.length === 0 ? (
                      <tr>
                        <td colSpan={11} className="p-6 text-center text-[#7C5C4C]">
                          ยังไม่มีข้อมูลสุขภาพประจำเดือน
                        </td>
                      </tr>
                    ) : (
                      healths.map((row) => {
                        const bmi =
                          row.heightCm > 0
                            ? (
                                row.weightKg /
                                Math.pow(row.heightCm / 100, 2)
                              ).toFixed(1)
                            : '-';
                        return (
                          <tr key={row.id} className="hover:bg-[#FFFDF9]">
                            <td className="p-3 font-bold text-[#4A2E20]">
                              {row.role === 'kid'
                                ? formatKidDisplayName(row.nickname, row.userId)
                                : row.nickname}
                            </td>
                            <td className="p-3 whitespace-nowrap text-[#7C5C4C]">
                              {formatThaiMonthYear(row.monthKey)}
                            </td>
                            <td className="p-3 whitespace-nowrap font-bold text-[#9C332D]">
                              {formatHealthCheckupDateThai(row)}
                            </td>
                            <td className="p-3 tabular-nums">
                              {row.weightKg} กก.
                            </td>
                            <td className="p-3 tabular-nums">
                              {row.heightCm} ซม.
                            </td>
                            <td className="p-3 text-xs text-[#7C5C4C] whitespace-nowrap">
                              {row.shirtSize || '-'} /{' '}
                              {row.shoeSize ? `เบอร์ ${row.shoeSize}` : '-'}
                            </td>
                            <td className="p-3 tabular-nums font-semibold">
                              {bmi}
                            </td>
                            <td className="p-3">{row.condition}</td>
                            <td className="p-3">
                              {row.photoDataUrl ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewPhoto(row.photoDataUrl || '')
                                  }
                                  className="w-11 h-11 rounded-xl overflow-hidden border border-[#EAD5C3] block"
                                >
                                  <img
                                    src={row.photoDataUrl}
                                    alt={row.nickname}
                                    className="w-full h-full object-cover"
                                  />
                                </button>
                              ) : (
                                '-'
                              )}
                            </td>
                            <td className="p-3 text-[#7C5C4C]">
                              {row.note || '-'}
                            </td>
                            <td className="p-3 text-right">
                              <button
                                type="button"
                                onClick={() => requestDeleteHealthRow(row)}
                                className="px-2.5 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>ลบ</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}

              {/* 3B. Health Monthly Summary (Archived on the 2nd of every month for Managers) */}
              {reportCategory === 'health_summary' && (() => {
                const nowDate = new Date();
                const currentCalendarMonthKey = formatLocalMonthKey(nowDate);
                const activeTargetCycle = getActiveHealthCycleState(nowDate).activeWindow;
                const availableMonthKeys = Array.from(
                  new Set([
                    ...healthMonthlySummaries.map((s) => s.monthKey),
                    ...healths
                      .map((h) => h.monthKey)
                      .filter((mk) => /^\d{4}-\d{2}$/.test(mk)),
                    currentCalendarMonthKey,
                    activeTargetCycle.monthKey,
                  ])
                ).sort((a, b) => b.localeCompare(a));

                const targetMonthKey =
                  selectedHealthSummaryMonthKey &&
                  availableMonthKeys.includes(selectedHealthSummaryMonthKey)
                    ? selectedHealthSummaryMonthKey
                    : availableMonthKeys[0] || currentCalendarMonthKey;

                const archivedSummary = healthMonthlySummaries.find(
                  (s) => s.monthKey === targetMonthKey
                );
                const liveBuilt = buildHealthMonthlySummaryItems(
                  healths,
                  targetMonthKey
                );
                const displayItems = archivedSummary
                  ? archivedSummary.items
                  : liveBuilt.items;
                const submittedCount = archivedSummary
                  ? archivedSummary.submittedCount
                  : liveBuilt.submittedCount;
                const missingCount = archivedSummary
                  ? archivedSummary.missingCount
                  : liveBuilt.missingCount;
                const totalKids = archivedSummary
                  ? archivedSummary.totalKids
                  : liveBuilt.totalKids;
                const targetMonthLabel = formatThaiMonthYear(targetMonthKey);
                const summaryDateLabel = formatThaiFullDateFromKey(
                  `${targetMonthKey}-02`
                );

                const handleArchiveHealthSummaryNow = async () => {
                  setSavingHealthSummary(true);
                  setStatusMessage('');
                  setErrorMessage('');
                  try {
                    await saveHealthMonthlySummary({
                      monthKey: targetMonthKey,
                      generatedBy: `${user.nickname} (สรุปส่งผู้จัดการ)`,
                      logs: healths,
                    });
                    setSelectedHealthSummaryMonthKey(targetMonthKey);
                    setStatusMessage(
                      `บันทึกสรุปตรวจสุขภาพประจำเดือน ${targetMonthLabel} (วันที่สรุป ${summaryDateLabel}) ส่งผู้จัดการเรียบร้อยแล้ว`
                    );
                  } catch (err) {
                    setErrorMessage(
                      err instanceof Error
                        ? err.message
                        : 'สรุปข้อมูลสุขภาพประจำเดือนไม่สำเร็จ'
                    );
                  } finally {
                    setSavingHealthSummary(false);
                  }
                };

                return (
                  <div className="p-3 sm:p-4 space-y-4 bg-[#FFFDF9]">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F2E4D8]">
                      <div>
                        <div className="text-sm font-bold text-[#4A2E20]">
                          สรุปข้อมูลตรวจสุขภาพประจำเดือน (จัดเก็บส่งผู้จัดการทุกวันที่ 2 ประจำเดือน)
                        </div>
                        <div className="text-xs text-[#7C5C4C] mt-0.5">
                          เปิดให้เด็กลงทะเบียนล่วงหน้า 3 วันทำการ ก่อนวันที่ 1 ถึงวันที่ 1 · ระบบรวบรวมสรุปส่งให้ผู้จัดการทุกวันที่ 2 ของเดือนพร้อมวันเดือนปีที่ตรวจสุขภาพ
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={savingHealthSummary}
                        onClick={() => void handleArchiveHealthSummaryNow()}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#388575] text-white text-xs font-bold hover:bg-[#2E7062] disabled:opacity-60 cursor-pointer"
                      >
                        {savingHealthSummary
                          ? 'กำลังสรุปส่งผู้จัดการ...'
                          : `สรุปส่งผู้จัดการเดี๋ยวนี้ (${targetMonthLabel})`}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {availableMonthKeys.map((mk) => {
                        const isSaved = healthMonthlySummaries.some(
                          (s) => s.monthKey === mk
                        );
                        return (
                          <button
                            key={mk}
                            type="button"
                            onClick={() => setSelectedHealthSummaryMonthKey(mk)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                              targetMonthKey === mk
                                ? 'bg-[#FCE8EB] border-[#D65A69] text-[#8F2835]'
                                : 'bg-white border-[#EAD5C3] text-[#7C5C4C] hover:text-[#4A2E20]'
                            }`}
                          >
                            <span>{formatThaiMonthYear(mk)}</span>
                            {isSaved && (
                              <span className="rounded-md bg-[#E3F3EE] text-[#1F5A4F] px-1.5 py-0.5 text-[10px] font-bold">
                                สรุปแล้ว
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      <div className="rounded-2xl bg-white border border-[#EAD5C3] p-3">
                        <div className="text-[11px] text-[#7C5C4C]">รอบเดือน / วันสรุป</div>
                        <div className="text-sm font-bold text-[#4A2E20] mt-0.5">
                          {summaryDateLabel}
                        </div>
                      </div>
                      <div className="rounded-2xl bg-white border border-[#EAD5C3] p-3">
                        <div className="text-[11px] text-[#7C5C4C]">จำนวนน้องทั้งหมด</div>
                        <div className="text-base font-extrabold text-[#4A2E20] tabular-nums mt-0.5">
                          {totalKids} คน
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] p-3">
                        <div className="text-[11px] text-[#1F5A4F]">ส่งตรวจสุขภาพแล้ว</div>
                        <div className="text-base font-extrabold text-[#1F5A4F] tabular-nums mt-0.5">
                          {submittedCount} คน
                        </div>
                      </div>
                      <div className="rounded-2xl bg-[#FCE8EB] border border-[#EFAFB7] p-3">
                        <div className="text-[11px] text-[#8F2835]">ยังไม่ส่งข้อมูล</div>
                        <div className="text-base font-extrabold text-[#8F2835] tabular-nums mt-0.5">
                          {missingCount} คน
                        </div>
                      </div>
                    </div>

                    <div className="text-xs font-semibold text-[#7C5C4C]">
                      {archivedSummary
                        ? `สถานะ: จัดเก็บสรุปส่งผู้จัดการแล้ว · วันที่สรุป ${summaryDateLabel} · โดย ${archivedSummary.generatedBy}`
                        : `สถานะ: พรีวิวข้อมูลรอบเดือน ${targetMonthLabel} (ระบบจะจัดเก็บอัตโนมัติในวันที่ ${summaryDateLabel})`}
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-[#EAD5C3] bg-white">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="bg-[#FFF3E8] text-[#4A2E20]">
                          <tr>
                            <th className="p-2.5 font-bold">ชื่อเล่น</th>
                            <th className="p-2.5 font-bold">สถานะ</th>
                            <th className="p-2.5 font-bold">วันเดือนปีที่ตรวจสุขภาพ</th>
                            <th className="p-2.5 font-bold">น้ำหนัก / ส่วนสูง</th>
                            <th className="p-2.5 font-bold">BMI</th>
                            <th className="p-2.5 font-bold">เสื้อ / รองเท้า</th>
                            <th className="p-2.5 font-bold">สถานะสุขภาพ</th>
                            <th className="p-2.5 font-bold">หมายเหตุ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F2E4D8]">
                          {displayItems.map((item) => (
                            <tr key={item.userId} className="hover:bg-[#FFFDF9]">
                              <td className="p-2.5 font-bold text-[#4A2E20] whitespace-nowrap">
                                {item.nickname}
                              </td>
                              <td className="p-2.5 whitespace-nowrap">
                                {item.submitted ? (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#E3F3EE] border border-[#A7DACD] text-[#1F5A4F] text-[11px] font-bold">
                                    ส่งแล้ว
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-[11px] font-bold">
                                    ยังไม่ส่ง
                                  </span>
                                )}
                              </td>
                              <td className="p-2.5 whitespace-nowrap font-bold text-[#9C332D]">
                                {item.submitted ? item.checkupDateLabel : 'ยังไม่ส่งข้อมูล'}
                              </td>
                              <td className="p-2.5 tabular-nums whitespace-nowrap">
                                {item.submitted
                                  ? `${item.weightKg} กก. / ${item.heightCm} ซม.`
                                  : '-'}
                              </td>
                              <td className="p-2.5 tabular-nums font-semibold">
                                {item.submitted ? item.bmi : '-'}
                              </td>
                              <td className="p-2.5 whitespace-nowrap text-xs text-[#7C5C4C]">
                                {item.submitted
                                  ? `${item.shirtSize} / ${
                                      item.shoeSize ? `เบอร์ ${item.shoeSize}` : '-'
                                    }`
                                  : '-'}
                              </td>
                              <td className="p-2.5 text-xs">
                                {item.submitted ? item.condition : '-'}
                              </td>
                              <td className="p-2.5 text-xs text-[#7C5C4C]">
                                {item.note || '-'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* 4. Staff Attendance */}
              {reportCategory === 'attendance' && (
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#FFF3E8] text-[#4A2E20]">
                    <tr>
                      <th className="p-3 font-bold">รูป</th>
                      <th className="p-3 font-bold">พี่เลี้ยง</th>
                      <th className="p-3 font-bold">ประเภท</th>
                      <th className="p-3 font-bold">หมายเหตุ</th>
                      <th className="p-3 font-bold">เวลาบันทึก</th>
                      <th className="p-3 font-bold text-right">จัดการ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2E4D8]">
                    {attendances.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="p-6 text-center text-[#7C5C4C]">
                          ยังไม่มีข้อมูลเข้า-ออกงาน
                        </td>
                      </tr>
                    ) : (
                      attendances.map((row) => {
                        const isForgotTap =
                          row.verificationMethod === 'forgot_tap';
                        const isBoardCode =
                          row.verificationMethod === 'board_code';
                        const forgotStatus = row.approvalStatus || 'approved';
                        const isForgotPending =
                          isForgotTap && forgotStatus === 'pending';
                        const isForgotBusy = reviewingAttendanceId === row.id;
                        const timeDraft =
                          forgotTimeDrafts[row.id] ??
                          getForgotDefaultTimeStr(row);

                        return (
                        <tr key={row.id} className="hover:bg-[#FFFDF9]">
                          <td className="p-3">
                            {row.photoDataUrl &&
                            row.photoDataUrl.startsWith('data:image/') ? (
                              <button
                                type="button"
                                onClick={() => setPreviewPhoto(row.photoDataUrl)}
                                className="w-12 h-12 rounded-xl overflow-hidden border border-[#EAD5C3] block"
                              >
                                <img
                                  src={row.photoDataUrl}
                                  alt={row.nickname}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            ) : isBoardCode ? (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-[#FFF3E8] border border-[#EAB865] px-2 py-1 text-[11px] font-bold text-[#9A4300] whitespace-nowrap">
                                🔢 {row.boardCodeUsed || 'กระดาน'}
                              </span>
                            ) : isForgotTap ? (
                              <span className="inline-flex items-center gap-1 rounded-xl bg-[#FFF0E0] border border-[#F6B26B] px-2 py-1 text-[11px] font-bold text-[#B85000] whitespace-nowrap">
                                🆘 ลืมกด
                              </span>
                            ) : (
                              '-'
                            )}
                          </td>
                          <td className="p-3 font-bold text-[#4A2E20]">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span>{row.nickname}</span>
                              {isForgotTap && (
                                <span className="px-1.5 py-0.5 rounded-md bg-[#FFF0E0] border border-[#F6B26B] text-[#B85000] text-[10px] font-bold">
                                  [ลืมกดลงเวลา (ชดเชย +15 นาที)]
                                </span>
                              )}
                            </div>
                            {editingAttendanceId === row.id ? (
                              <div className="mt-1.5 space-y-1.5 font-normal">
                                <div className="flex flex-wrap gap-1">
                                  {[
                                    'กะ A (05:30-13:30)',
                                    'กะ B (07:00-15:00)',
                                    'กะ C (09:00-17:00)',
                                    'กะ D (15:00-23:00)',
                                  ].map((preset) => (
                                    <button
                                      key={preset}
                                      type="button"
                                      onClick={() =>
                                        setEditingAttendanceShift(preset)
                                      }
                                      className={`px-2 py-0.5 rounded-lg text-[11px] font-bold border transition-all ${
                                        editingAttendanceShift === preset
                                          ? 'bg-[#388575] border-[#287863] text-white'
                                          : 'bg-[#FFFDF9] border-[#E8D5C4] text-[#5C3A21] hover:bg-[#FFF3E8]'
                                      }`}
                                    >
                                      {preset.split(' ')[0]} {preset.split(' ')[1]}
                                    </button>
                                  ))}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <input
                                    type="text"
                                    value={editingAttendanceShift}
                                    onChange={(e) =>
                                      setEditingAttendanceShift(e.target.value)
                                    }
                                    maxLength={160}
                                    placeholder="ระบุกะงาน..."
                                    className="min-w-[170px] flex-1 rounded-lg border border-[#D8BFA9] bg-white px-2.5 py-1 text-xs text-[#4A2E20] focus:outline-none focus:border-[#388575]"
                                  />
                                  <button
                                    type="button"
                                    disabled={savingAttendanceShift}
                                    onClick={() =>
                                      void handleSaveAttendanceShift(row)
                                    }
                                    className="px-2.5 py-1 rounded-lg bg-[#388575] text-white text-[11px] font-bold hover:bg-[#2C6B5E] disabled:opacity-50"
                                  >
                                    {savingAttendanceShift
                                      ? 'กำลังบันทึก...'
                                      : 'บันทึก'}
                                  </button>
                                  <button
                                    type="button"
                                    disabled={savingAttendanceShift}
                                    onClick={() => {
                                      setEditingAttendanceId('');
                                      setEditingAttendanceShift('');
                                    }}
                                    className="px-2 py-1 rounded-lg bg-white border border-[#E2CBB8] text-[#7C5C4C] text-[11px] font-bold hover:bg-[#FFF8F1]"
                                  >
                                    ยกเลิก
                                  </button>
                                </div>
                              </div>
                            ) : (
                              row.shiftLabel && (
                                <div className="text-[11px] font-normal text-[#7C5C4C]">
                                  {row.shiftLabel}
                                </div>
                              )
                            )}
                          </td>
                          <td className="p-3 font-semibold text-[#388575]">
                            <div>{getAttendanceActionLabel(row.actionType)}</div>
                            {isForgotTap && (
                              <div className="mt-1">
                                <span
                                  className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-bold ${
                                    forgotStatus === 'approved'
                                      ? 'bg-[#D8F2E8] border-[#62B59E] text-[#1E6B53]'
                                      : forgotStatus === 'rejected'
                                      ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                                      : 'bg-[#FFF0E0] border-[#F6B26B] text-[#B85000]'
                                  }`}
                                >
                                  {forgotStatus === 'approved'
                                    ? '✅ อนุมัติรับรองเวลาแล้ว'
                                    : forgotStatus === 'rejected'
                                    ? '❌ ไม่อนุมัติ (ตัดวันลา)'
                                    : '⏳ รออนุมัติ'}
                                </span>
                              </div>
                            )}
                          </td>
                          <td className="p-3 text-[#7C5C4C]">
                            <div>{row.note || '-'}</div>
                            {row.adjustedTimeStr && (
                              <div className="text-[11px] font-bold text-[#1E6B53] mt-0.5">
                                ปรับเวลาเป็น {row.adjustedTimeStr} น.
                              </div>
                            )}
                          </td>
                          <td className="p-3 tabular-nums text-[#7C5C4C]">
                            {formatThaiDateTime(row.createdAt)}
                          </td>
                          <td className="p-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              {isForgotPending && (
                                <>
                                  <input
                                    type="time"
                                    value={timeDraft}
                                    onChange={(e) =>
                                      setForgotTimeDrafts((prev) => ({
                                        ...prev,
                                        [row.id]: e.target.value,
                                      }))
                                    }
                                    aria-label="ปรับเวลาจริง"
                                    className="rounded-lg border border-[#D8BFA9] bg-white px-2 py-1 text-xs font-bold text-[#4A2E20] tabular-nums"
                                  />
                                  <button
                                    type="button"
                                    disabled={isForgotBusy}
                                    onClick={() =>
                                      void handleApproveForgotAttendance(row)
                                    }
                                    className="px-2.5 py-1.5 rounded-xl bg-[#388575] text-white text-xs font-bold hover:bg-[#2E7062] disabled:opacity-50"
                                  >
                                    ✅ อนุมัติรับรองเวลา
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isForgotBusy}
                                    onClick={() =>
                                      requestRejectForgotAttendance(row)
                                    }
                                    className="px-2.5 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold hover:bg-[#FAD6DC] disabled:opacity-50"
                                  >
                                    ❌ ไม่อนุมัติ (ตัดวันลา)
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingAttendanceId(row.id);
                                  setEditingAttendanceShift(
                                    row.shiftLabel || 'กะ A (05:30-13:30)'
                                  );
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-[#287863] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#D8F2E8]"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>แก้ไขกะ</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => requestDeleteAttendanceRow(row)}
                                className="px-2.5 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>ลบ</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              )}

              {/* 5. Staff Leaves — Mobile Cards + Desktop Table for 1-Tap Manager Approval */}
              {reportCategory === 'leave' && (() => {
                const pendingCount = leaves.filter(
                  (l) => l.status === 'submitted'
                ).length;
                const approvedCount = leaves.filter(
                  (l) => l.status === 'approved'
                ).length;
                const rejectedCount = leaves.filter(
                  (l) => l.status === 'rejected'
                ).length;

                const filteredLeaves = leaves
                  .filter((l) =>
                    leaveStatusFilter === 'all'
                      ? true
                      : l.status === leaveStatusFilter
                  )
                  .slice()
                  .sort((a, b) => {
                    if (leaveStatusFilter === 'all') {
                      const aPending = a.status === 'submitted' ? 0 : 1;
                      const bPending = b.status === 'submitted' ? 0 : 1;
                      if (aPending !== bPending) return aPending - bPending;
                    }
                    return 0;
                  });

                return (
                  <div className="space-y-3">
                    {/* Quick Leave Filter Chips */}
                    <div className="flex flex-wrap items-center justify-between gap-2 p-3 bg-[#FFF9F2] border-b border-[#F2E4D8]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'all', label: `ทั้งหมด (${leaves.length})` },
                            {
                              id: 'submitted',
                              label: `รออนุมัติ (${pendingCount})`,
                            },
                            {
                              id: 'approved',
                              label: `อนุมัติแล้ว (${approvedCount})`,
                            },
                            {
                              id: 'rejected',
                              label: `ไม่อนุมัติ (${rejectedCount})`,
                            },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setLeaveStatusFilter(f.id)}
                            className={`min-h-[36px] px-3 py-1 rounded-xl text-xs font-bold transition-all ${
                              leaveStatusFilter === f.id
                                ? f.id === 'submitted'
                                  ? 'bg-[#D65A69] text-white'
                                  : 'bg-[#4A2E20] text-white'
                                : f.id === 'submitted' && pendingCount > 0
                                ? 'bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835]'
                                : 'bg-white border border-[#E6D0BE] text-[#7C5C4C] hover:text-[#4A2E20]'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                      <span className="text-[11px] font-semibold text-[#7C5C4C]">
                        {pendingCount > 0
                          ? `มีคำขอลารอผู้จัดการอนุมัติ ${pendingCount} รายการ`
                          : 'ตรวจสอบคำขอลางานครบแล้ว'}
                      </span>
                    </div>

                    {/* Mobile Cards (for LINE Rich Menu / Phone Approval) */}
                    <div className="md:hidden space-y-2.5 p-3">
                      {filteredLeaves.length === 0 ? (
                        <div className="p-6 text-center text-xs text-[#7C5C4C]">
                          ไม่มีรายการแจ้งลางานในหมวดนี้
                        </div>
                      ) : (
                        filteredLeaves.map((row) => {
                          const isAutoLate = isAutoLateDeductionLeave(row);
                          const isPending = row.status === 'submitted';
                          return (
                            <div
                              key={row.id}
                              className={`rounded-2xl border p-3.5 space-y-2.5 ${
                                isPending
                                  ? 'bg-[#FFFDF5] border-[#E8C58E] shadow-xs'
                                  : 'bg-white border-[#EAD5C3]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="text-sm font-bold text-[#4A2E20]">
                                    {row.nickname}
                                  </div>
                                  <div
                                    className={`text-xs font-semibold ${
                                      isAutoLate
                                        ? 'text-[#8F2835]'
                                        : 'text-[#287863]'
                                    }`}
                                  >
                                    {isAutoLate ? '⏱️ ' : ''}
                                    {getLeaveTypeLabel(row)}
                                  </div>
                                </div>
                                <span
                                  className={`rounded-lg px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                                    row.status === 'approved'
                                      ? 'bg-[#E6F7EE] text-[#1E7A4D]'
                                      : row.status === 'rejected'
                                      ? 'bg-[#FCE8EB] text-[#8F2835]'
                                      : row.status === 'acknowledged'
                                      ? 'bg-[#DBEEFC] text-[#2E6FA3]'
                                      : 'bg-[#FEF3C7] text-[#92400E]'
                                  }`}
                                >
                                  {row.status === 'approved'
                                    ? 'อนุมัติแล้ว'
                                    : row.status === 'rejected'
                                    ? 'ไม่อนุมัติ'
                                    : row.status === 'acknowledged'
                                    ? 'รับทราบแล้ว'
                                    : 'รออนุมัติ'}
                                </span>
                              </div>

                              <div className="text-xs text-[#7C5C4C] tabular-nums">
                                วันที่:{' '}
                                <span className="font-semibold text-[#4A2E20]">
                                  {formatDateDMY(row.leaveDate)}
                                  {row.endDate && row.endDate !== row.leaveDate
                                    ? ` - ${formatDateDMY(row.endDate)}`
                                    : ''}
                                </span>
                                <span className="ml-2 text-[11px]">
                                  · ส่ง {formatThaiDateTime(row.createdAt)}
                                </span>
                              </div>

                              <div className="text-xs text-[#4A2E20] bg-[#FFF9F2] rounded-xl px-3 py-2 border border-[#F2E4D8]">
                                {row.reason}
                                {row.attachmentImage && (
                                  <div className="mt-1">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewPhoto(
                                          row.attachmentImage || ''
                                        )
                                      }
                                      className="text-[11px] font-bold text-[#287863] underline"
                                    >
                                      ดูใบรับรองแพทย์/เอกสาร
                                    </button>
                                  </div>
                                )}
                              </div>

                              {isPending && (
                                <div className="grid grid-cols-2 gap-2 pt-0.5">
                                  <button
                                    type="button"
                                    disabled={reviewingLeaveId === row.id}
                                    onClick={() =>
                                      void handleLeaveStatus(row.id, 'approved')
                                    }
                                    className="min-h-[42px] rounded-xl bg-[#388575] text-white text-xs font-bold hover:bg-[#2E7062] disabled:opacity-50"
                                  >
                                    ✓ อนุมัติ
                                  </button>
                                  <button
                                    type="button"
                                    disabled={reviewingLeaveId === row.id}
                                    onClick={() =>
                                      void handleLeaveStatus(row.id, 'rejected')
                                    }
                                    className="min-h-[42px] rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold hover:bg-[#FAD6DC] disabled:opacity-50"
                                  >
                                    ✕ ไม่อนุมัติ
                                  </button>
                                </div>
                              )}

                              <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#F2E4D8]">
                                <select
                                  value={row.status}
                                  disabled={reviewingLeaveId === row.id}
                                  onChange={(e) =>
                                    handleLeaveStatus(
                                      row.id,
                                      e.target
                                        .value as StaffLeaveRecord['status']
                                    )
                                  }
                                  className="min-h-[36px] rounded-xl border border-[#DFC4AE] bg-white px-2.5 py-1 text-xs font-semibold text-[#4A2E20] disabled:opacity-50"
                                >
                                  <option value="submitted">รออนุมัติ</option>
                                  <option value="acknowledged">รับทราบแล้ว</option>
                                  <option value="approved">อนุมัติแล้ว</option>
                                  <option value="rejected">ไม่อนุมัติ</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => requestDeleteLeaveRow(row)}
                                  className={`min-h-[36px] px-2.5 py-1 rounded-xl border text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap ${
                                    isAutoLate
                                      ? 'bg-[#FEF6E0] border-[#F0D395] text-[#9A4300] hover:bg-[#FCEBBF]'
                                      : 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]'
                                  }`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>
                                    {isAutoLate ? 'เคลียร์สาย' : 'ลบ'}
                                  </span>
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    {/* Desktop Table */}
                    <table className="hidden md:table w-full text-left text-xs sm:text-sm">
                      <thead className="bg-[#FFF3E8] text-[#4A2E20]">
                        <tr>
                          <th className="p-3 font-bold">พี่เลี้ยง</th>
                          <th className="p-3 font-bold">ประเภท</th>
                          <th className="p-3 font-bold">วันที่</th>
                          <th className="p-3 font-bold">เหตุผล / เอกสาร</th>
                          <th className="p-3 font-bold">สถานะ</th>
                          <th className="p-3 font-bold">เวลาส่ง</th>
                          <th className="p-3 font-bold text-right">
                            จัดการ / ลบบทลงโทษ
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2E4D8]">
                        {filteredLeaves.length === 0 ? (
                          <tr>
                            <td
                              colSpan={7}
                              className="p-6 text-center text-[#7C5C4C]"
                            >
                              ไม่มีรายการแจ้งลางานในหมวดนี้
                            </td>
                          </tr>
                        ) : (
                          filteredLeaves.map((row) => {
                            const isAutoLate = isAutoLateDeductionLeave(row);
                            const isPending = row.status === 'submitted';
                            return (
                              <tr
                                key={row.id}
                                className={
                                  isPending
                                    ? 'bg-[#FFFDF3] hover:bg-[#FFF9E6]'
                                    : 'hover:bg-[#FFFDF9]'
                                }
                              >
                                <td className="p-3 font-bold text-[#4A2E20]">
                                  {row.nickname}
                                </td>
                                <td
                                  className={`p-3 font-semibold ${
                                    isAutoLate
                                      ? 'text-[#8F2835]'
                                      : 'text-[#287863]'
                                  }`}
                                >
                                  {isAutoLate ? '⏱️ ' : ''}
                                  {getLeaveTypeLabel(row)}
                                </td>
                                <td className="p-3 tabular-nums text-[#7C5C4C]">
                                  {formatDateDMY(row.leaveDate)}
                                  {row.endDate && row.endDate !== row.leaveDate
                                    ? ` - ${formatDateDMY(row.endDate)}`
                                    : ''}
                                </td>
                                <td className="p-3 text-[#4A2E20] space-y-1">
                                  <div>{row.reason}</div>
                                  {row.attachmentImage && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewPhoto(
                                          row.attachmentImage || ''
                                        )
                                      }
                                      className="text-[11px] font-bold text-[#287863] underline"
                                    >
                                      ดูใบรับรองแพทย์/เอกสาร
                                    </button>
                                  )}
                                </td>
                                <td className="p-3 space-y-1.5">
                                  <select
                                    value={row.status}
                                    disabled={reviewingLeaveId === row.id}
                                    onChange={(e) =>
                                      handleLeaveStatus(
                                        row.id,
                                        e.target
                                          .value as StaffLeaveRecord['status']
                                      )
                                    }
                                    className="rounded-xl border border-[#DFC4AE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#4A2E20] disabled:opacity-50"
                                  >
                                    <option value="submitted">รออนุมัติ</option>
                                    <option value="acknowledged">
                                      รับทราบแล้ว
                                    </option>
                                    <option value="approved">
                                      อนุมัติแล้ว
                                    </option>
                                    <option value="rejected">ไม่อนุมัติ</option>
                                  </select>
                                  {isPending && (
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={reviewingLeaveId === row.id}
                                        onClick={() =>
                                          void handleLeaveStatus(
                                            row.id,
                                            'approved'
                                          )
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-[#388575] text-white text-[11px] font-bold hover:bg-[#2E7062] disabled:opacity-50"
                                      >
                                        ✓ อนุมัติ
                                      </button>
                                      <button
                                        type="button"
                                        disabled={reviewingLeaveId === row.id}
                                        onClick={() =>
                                          void handleLeaveStatus(
                                            row.id,
                                            'rejected'
                                          )
                                        }
                                        className="px-2.5 py-1 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-[11px] font-bold hover:bg-[#FAD6DC] disabled:opacity-50"
                                      >
                                        ✕ ไม่อนุมัติ
                                      </button>
                                    </div>
                                  )}
                                </td>
                                <td className="p-3 tabular-nums text-[#7C5C4C]">
                                  {formatThaiDateTime(row.createdAt)}
                                </td>
                                <td className="p-3 text-right">
                                  <button
                                    type="button"
                                    onClick={() => requestDeleteLeaveRow(row)}
                                    className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 whitespace-nowrap ${
                                      isAutoLate
                                        ? 'bg-[#FEF6E0] border-[#F0D395] text-[#9A4300] hover:bg-[#FCEBBF]'
                                        : 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]'
                                    }`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    <span>
                                      {isAutoLate ? 'เคลียร์สาย' : 'ลบ'}
                                    </span>
                                  </button>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                );
              })()}

              {/* 6. Routine Weekly Penalty Summaries (Friday 22:45 Manager Archive) */}
              {reportCategory === 'routine_penalties' && (() => {
                const currentWeekKey = getWeekCycleKey(new Date());
                const activeSummary =
                  routineSummaries.find(
                    (s) => s.weekKey === selectedSummaryWeekKey
                  ) || routineSummaries[0];
                const displayItems = activeSummary
                  ? activeSummary.items
                  : buildWeeklySummaryItems(routineLogs, currentWeekKey);

                const handleArchiveNow = async () => {
                  setSavingRoutineSummary(true);
                  setStatusMessage('');
                  setErrorMessage('');
                  try {
                    await saveRoutineWeeklySummary({
                      weekKey: currentWeekKey,
                      generatedBy: `${user.nickname} (สรุปด้วยตนเอง)`,
                      logs: routineLogs,
                    });
                    setSelectedSummaryWeekKey(currentWeekKey);
                    setStatusMessage(
                      `สรุปยอดบทลงโทษรอบ ${formatWeekCyclePeriodLabel(
                        currentWeekKey
                      )} ลงหน้าผู้จัดการเรียบร้อยแล้ว`
                    );
                  } catch (err) {
                    setErrorMessage(
                      err instanceof Error
                        ? err.message
                        : 'สรุปยอดรายสัปดาห์ไม่สำเร็จ'
                    );
                  } finally {
                    setSavingRoutineSummary(false);
                  }
                };

                return (
                  <div className="p-3 sm:p-4 space-y-3 bg-[#FFFDF9]">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F2E4D8]">
                      <div>
                        <div className="text-sm font-bold text-[#4A2E20]">
                          สรุปบทลงโทษกิจวัตรประจำสัปดาห์ (รอบ อาทิตย์ – ศุกร์ 22:45 น.)
                        </div>
                        <div className="text-xs text-[#7C5C4C] mt-0.5">
                          ระบบเก็บประวัติสรุปหน้านี้ไว้อย่างถาวร ไม่ถูกล้างเมื่อรีเซ็ตประวัติกดปุ่มเช้าวันเสาร์ก่อน 12:00 น.
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={savingRoutineSummary}
                        onClick={() => void handleArchiveNow()}
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#D65A69] text-white text-xs font-bold hover:bg-[#B84553] disabled:opacity-60 cursor-pointer"
                      >
                        {savingRoutineSummary
                          ? 'กำลังบันทึกสรุป...'
                          : 'สรุปสัปดาห์ปัจจุบันเดี๋ยวนี้'}
                      </button>
                    </div>

                    {routineSummaries.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {routineSummaries.map((s) => (
                          <button
                            key={s.weekKey}
                            type="button"
                            onClick={() => setSelectedSummaryWeekKey(s.weekKey)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                              (activeSummary?.weekKey || '') === s.weekKey
                                ? 'bg-[#FCE8EB] border-[#D65A69] text-[#8F2835]'
                                : 'bg-white border-[#EAD5C3] text-[#7C5C4C] hover:text-[#4A2E20]'
                            }`}
                          >
                            {s.periodLabel}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="text-xs font-semibold text-[#7C5C4C]">
                      {activeSummary
                        ? `รอบที่แสดง: ${activeSummary.periodLabel} · บันทึกโดย: ${activeSummary.generatedBy}`
                        : `พรีวิวสัปดาห์ปัจจุบัน: ${formatWeekCyclePeriodLabel(
                            currentWeekKey
                          )} (จะบันทึกอัตโนมัติศุกร์ 22:45 น.)`}
                    </div>

                    <div className="overflow-x-auto rounded-xl border border-[#EAD5C3] bg-white">
                      <table className="w-full text-left text-xs sm:text-sm">
                        <thead className="bg-[#FFF3E8] text-[#4A2E20]">
                          <tr>
                            <th className="p-2.5 font-bold">ชื่อเล่น</th>
                            <th className="p-2.5 font-bold text-center">เช็กอิน</th>
                            <th className="p-2.5 font-bold text-center">ตรงเวลา</th>
                            <th className="p-2.5 font-bold text-center">สาย</th>
                            <th className="p-2.5 font-bold text-center">ค่าปรับ</th>
                            <th className="p-2.5 font-bold text-center">หักฟรีเดย์</th>
                            <th className="p-2.5 font-bold text-center">ล้างครัว</th>
                            <th className="p-2.5 font-bold">รายละเอียด</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F2E4D8]">
                          {displayItems.map((item) => (
                            <tr key={item.userId} className="hover:bg-[#FFFDF9]">
                              <td className="p-2.5 font-bold text-[#4A2E20] whitespace-nowrap">
                                {item.nickname}
                              </td>
                              <td className="p-2.5 text-center tabular-nums">
                                {item.totalCheckins}
                              </td>
                              <td className="p-2.5 text-center tabular-nums text-[#287863] font-bold">
                                {item.onTimeCount}
                              </td>
                              <td className="p-2.5 text-center tabular-nums text-[#C93B4D] font-bold">
                                {item.lateCount}
                              </td>
                              <td className="p-2.5 text-center tabular-nums font-bold text-[#8F2835]">
                                {item.totalFineBaht > 0
                                  ? `${item.totalFineBaht} บ.`
                                  : '-'}
                              </td>
                              <td className="p-2.5 text-center tabular-nums font-bold text-[#8F6814]">
                                {item.freeDayDeductions > 0
                                  ? `${item.freeDayDeductions} วัน`
                                  : '-'}
                              </td>
                              <td className="p-2.5 text-center tabular-nums font-bold text-[#2E6FA3]">
                                {item.kitchenCleanings > 0
                                  ? `${item.kitchenCleanings} ครั้ง`
                                  : '-'}
                              </td>
                              <td className="p-2.5 text-xs text-[#7C5C4C] min-w-[200px]">
                                {item.details}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })()}

              {/* 7. Member Directory & Mobile Ownership Table (Excludes 1942) */}
              {reportCategory === 'directory' && (
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="bg-[#FFF3E8] text-[#4A2E20]">
                    <tr>
                      <th className="p-3 font-bold">ชื่อ</th>
                      <th className="p-3 font-bold">ตำแหน่ง</th>
                      <th className="p-3 font-bold">สถานะมือถือ</th>
                      <th className="p-3 font-bold">เช็กอินตื่นเช้า</th>
                      <th className="p-3 font-bold">PIN</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F2E4D8]">
                    {(isMasterAdmin ? memberPins : BUILT_IN_USERS).map((u) => (
                      <tr key={`${u.pin}-${u.nickname}`} className="hover:bg-[#FFFDF9]">
                        <td className="p-3 font-bold text-[#4A2E20]">
                          {u.role === 'kid'
                            ? formatKidDisplayName(u.nickname, u)
                            : u.nickname}
                        </td>
                        <td className="p-3">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-lg border text-[11px] font-bold ${
                              u.role === 'staff'
                                ? 'bg-[#E3F3EE] border-[#A7DACD] text-[#1F5A4F]'
                                : u.position === 'พี่ใหญ่'
                                ? 'bg-[#F3EAFF] border-[#D7C3F6] text-[#5B3A8C]'
                                : u.position === 'พี่โต'
                                ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                                : 'bg-[#FFF3E8] border-[#EAD5C3] text-[#8F6814]'
                            }`}
                          >
                            {u.position}
                          </span>
                        </td>
                        <td className="p-3">
                          {u.hasMobile ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#DBEEFC] border border-[#A9D4F5] text-[#2E6FA3] text-[11px] font-bold">
                              📱 มีมือถือ
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#F5EFEA] border border-[#E2D4C8] text-[#7C5C4C] text-[11px] font-semibold">
                              ไม่มีมือถือ
                            </span>
                          )}
                        </td>
                        <td className="p-3 text-xs text-[#7C5C4C]">
                          {u.role === 'kid'
                            ? u.hasMobile
                              ? 'อาทิตย์ (📱 PIN / ถ่ายรูป)'
                              : 'อาทิตย์ (แท็บเล็ต · PIN เท่านั้น)'
                            : '-'}
                        </td>
                        <td className="p-3 tabular-nums font-mono font-bold text-[#4A2E20]">
                          {isMasterAdmin ? u.pin : '••••'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </section>
      )}

      {/* Photo Lightbox Modal */}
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
              alt="ภาพถ่ายขนาดเต็ม"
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
