import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Copy,
  Delete,
  Download,
  Edit3,
  Eye,
  FileText,
  History,
  KeyRound,
  Lock,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearOldRoutineLogsAndUnlocks,
  deleteRoutineLog,
  getUserByPin,
  saveRoutineConfig,
  saveRoutineWeeklySummary,
  switchRoutineModeInstant,
} from '../firebase';
import {
  BUILT_IN_KIDS,
  BarnhemUser,
  MorningCheckinRecord,
  RoutineButtonConfig,
  RoutineLogRecord,
  RoutineMode,
  RoutinePenaltyType,
  RoutineSystemConfig,
  RoutineUnlockRecord,
  RoutineVerificationMethod,
  RoutineWeeklySummaryRecord,
} from '../types';
import {
  ALL_NON_SUEA_PINS,
  BIG_ALL_PINS,
  BIG_AND_BOW_PINS,
  BIG_MOBILE_PINS,
  DEFAULT_ROUTINE_BUTTONS,
  LITTLE_KIDS_PINS,
  LITTLE_WITH_BOW_PINS,
  MOBILE_WITH_BOW_PINS,
  ROUTINE_MODE_LABELS,
  ROUTINE_PENALTY_LABELS,
  ROUTINE_VERIFICATION_LABELS,
  ROUTINE_VERIFICATION_SHORT_LABELS,
  SUEA_PIN,
  THAI_DAY_SHORT,
  computeRecommendedShowWindow,
  formatDateKeyLocal,
  generateAnonymousCode,
  getCompletedPinsForButtonToday,
  getKidEmoji,
  getWeekCycleKey,
  isButtonAllCompleted,
  isButtonScheduledDay,
  isButtonVisibleNow,
  isExcusedRoutineLeaveLog,
  isWakeupRoutineButton,
  shiftHHMM,
} from '../utils/routineEngine';
import { formatThaiDateTime } from '../utils/imageCompress';
import {
  RoutineSummaryFilter,
  buildRoutineSummarySections,
  exportRoutineSummaryA4Pdf,
  exportRoutineSummaryA4Png,
  formatDaysOfWeekThai,
  formatPenaltyThai,
  getMemberNicknamesList,
  renderRoutineSummaryA4Canvases,
} from '../utils/routineA4Export';
import {
  exportKidCheckinBadgeA4Pdf,
  exportKidCheckinBadgeA4Png,
  generateKidCheckinSingleQrPng,
  renderKidCheckinBadgeA4Canvas,
} from '../utils/qrA4Export';
import { BearAlertBox, BearPawIcon } from './BearIcons';

const KID_CHECKIN_PRIMARY_QR_URL = 'https://barnhembare-line.vercel.app/?checkin=kid';
const KID_CHECKIN_BACKUP_QR_URL =
  'https://barnhembare-line.vercel.app/?checkin=kid-backup';

interface RoutineSettingsModalProps {
  initialTab?: 'today' | 'history' | 'settings';
  routineConfig: RoutineSystemConfig;
  logs: RoutineLogRecord[];
  unlocks: RoutineUnlockRecord[];
  summaries: RoutineWeeklySummaryRecord[];
  morningCheckins?: MorningCheckinRecord[];
  onClose: () => void;
  onSelectButton: (btn: RoutineButtonConfig, staffName?: string) => void;
  onTestKidCheckin?: (cardType: 'primary' | 'backup') => void;
  onOpenDynamicQr?: () => void;
}

const KEYPAD = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function createEmptyButton(mode: RoutineMode, sortOrder: number): RoutineButtonConfig {
  return {
    id: `custom_${Date.now()}`,
    mode,
    period: 'เช้า',
    emoji: '🐾',
    title: 'ปุ่มคำสั่งใหม่',
    ruleStart: '08:00',
    ruleEnd: '08:20',
    lateStart: '08:21',
    showStart: '07:55',
    showEnd: '08:25',
    memberPins: ALL_NON_SUEA_PINS,
    selectionMode: 'custom_selectable',
    isSueaOnly: false,
    verificationMethod: 'instant_tap',
    anonymousCode: generateAnonymousCode(),
    penaltyType: 'fine',
    finePerMinute: 5,
    maxFineBaht: 20,
    enabled: true,
    sortOrder,
  };
}

export function RoutineSettingsModal({
  initialTab = 'today',
  routineConfig,
  logs,
  unlocks,
  summaries,
  morningCheckins = [],
  onClose,
  onSelectButton,
  onTestKidCheckin,
  onOpenDynamicQr,
}: RoutineSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<
    'today' | 'qr_checkin' | 'summary' | 'history' | 'settings'
  >(initialTab);
  const [staffUser, setStaffUser] = useState<BarnhemUser | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinShake, setPinShake] = useState(false);
  const [pinBusy, setPinBusy] = useState(false);

  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // History filters
  const [filterMemberPin, setFilterMemberPin] = useState<string>('all');
  const [filterDateKey, setFilterDateKey] = useState<string>('all');
  const [previewPhoto, setPreviewPhoto] = useState('');

  // Routine Summary & A4 Export state
  const [summaryFilter, setSummaryFilter] =
    useState<RoutineSummaryFilter>('all');
  const [summaryIncludeKids, setSummaryIncludeKids] = useState(true);
  const [a4Busy, setA4Busy] = useState(false);
  const [a4ExportNotice, setA4ExportNotice] = useState('');
  const [a4PreviewOpen, setA4PreviewOpen] = useState(false);
  const [a4PreviewKind, setA4PreviewKind] = useState<'summary' | 'qr_badges'>(
    'summary'
  );
  const [a4PreviewUrls, setA4PreviewUrls] = useState<string[]>([]);
  const [a4PreviewPage, setA4PreviewPage] = useState(0);

  // QR Check-in state
  const [qrBadgeVariant, setQrBadgeVariant] = useState<'primary' | 'backup'>(
    'primary'
  );
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [qrCopied, setQrCopied] = useState(false);
  const [qrBusy, setQrBusy] = useState(false);
  const [qrNotice, setQrNotice] = useState('');

  const activeQrUrl =
    qrBadgeVariant === 'backup'
      ? KID_CHECKIN_BACKUP_QR_URL
      : KID_CHECKIN_PRIMARY_QR_URL;
  const isPrimaryCardEnabled = routineConfig.kidQrPrimaryEnabled !== false;
  const isBackupCardEnabled = Boolean(routineConfig.kidQrBackupEnabled);
  const isSelectedCardEnabled =
    qrBadgeVariant === 'backup' ? isBackupCardEnabled : isPrimaryCardEnabled;

  // Button Editor state
  const [editingButton, setEditingButton] =
    useState<RoutineButtonConfig | null>(null);
  const [settingsModeFilter, setSettingsModeFilter] = useState<
    RoutineMode | 'suea_special'
  >(routineConfig.activeMode);
  const [showAllTodayOverride, setShowAllTodayOverride] = useState(false);
  const [copiedCodeId, setCopiedCodeId] = useState('');

  const now = new Date();
  const dateKey = formatDateKeyLocal(now);
  const weekCycleKey = getWeekCycleKey(now);

  const handleStaffDigit = async (digit: string) => {
    if (pinBusy || pinInput.length >= 4) return;
    const next = pinInput + digit;
    setPinInput(next);
    setErrorMsg('');
    if (next.length < 4) return;

    setPinBusy(true);
    try {
      let found: BarnhemUser | null = null;
      if (next === '1942') {
        found = {
          userId: '1942',
          nickname: 'ผู้ดูแลระบบ',
          role: 'staff',
          pin: '1942',
          isMasterAdmin: true,
        };
      } else {
        found = await getUserByPin(next);
      }

      if (!found || found.role !== 'staff') {
        setErrorMsg('กรุณาใส่รหัส PIN ของพี่เลี้ยง ผู้จัดการ หรือผู้สร้าง');
        setPinShake(true);
        window.setTimeout(() => {
          setPinShake(false);
          setPinInput('');
        }, 420);
        return;
      }
      setStaffUser(found);
      setPinInput('');
      setErrorMsg('');
    } catch {
      setErrorMsg('ตรวจสอบรหัส PIN ไม่สำเร็จ');
    } finally {
      setPinBusy(false);
    }
  };

  useEffect(() => {
    if (staffUser) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (pinBusy) return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        void handleStaffDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setPinInput((p) => p.slice(0, -1));
      } else if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(activeQrUrl, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#4A2E20', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrImageUrl(url);
      })
      .catch(() => {
        // Ignore QR generation error
      });
    return () => {
      cancelled = true;
    };
  }, [activeQrUrl]);

  const handleLockScreen = () => {
    setStaffUser(null);
    setPinInput('');
    setEditingButton(null);
    setShowAllTodayOverride(false);
    setStatusMsg('');
    setErrorMsg('');
    setA4PreviewOpen(false);
    setQrNotice('');
    setA4ExportNotice('');
  };

  const activeModeButtons = useMemo(
    () =>
      routineConfig.buttons
        .filter((b) => !b.isSueaOnly && b.mode === routineConfig.activeMode)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [routineConfig.buttons, routineConfig.activeMode]
  );

  const sueaButtons = useMemo(
    () =>
      routineConfig.buttons
        .filter((b) => b.isSueaOnly)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [routineConfig.buttons]
  );

  const uniqueDatesInLogs = useMemo(
    () => Array.from(new Set(logs.map((l) => l.dateKey))).sort().reverse(),
    [logs]
  );

  const filteredLogs = useMemo(
    () =>
      logs.filter((l) => {
        if (filterMemberPin !== 'all' && l.userId !== filterMemberPin) {
          return false;
        }
        if (filterDateKey !== 'all' && l.dateKey !== filterDateKey) {
          return false;
        }
        return true;
      }),
    [logs, filterMemberPin, filterDateKey]
  );

  const summarySections = useMemo(
    () => buildRoutineSummarySections(routineConfig.buttons, summaryFilter),
    [routineConfig.buttons, summaryFilter]
  );

  const summaryTotalButtons = useMemo(
    () => summarySections.reduce((sum, s) => sum + s.buttons.length, 0),
    [summarySections]
  );

  const handleExportSummaryA4Pdf = () => {
    setA4Busy(true);
    setA4ExportNotice('');
    setErrorMsg('');
    try {
      const pageCount = exportRoutineSummaryA4Pdf({
        buttons: routineConfig.buttons,
        filter: summaryFilter,
        includeKids: summaryIncludeKids,
      });
      if (pageCount === 0) {
        setA4ExportNotice('ไม่มีรายการปุ่มคำสั่งในหมวดที่เลือก');
      } else {
        setA4ExportNotice(
          `ส่งออกไฟล์ PDF ขนาด A4 พร้อมปริ้น (${pageCount} หน้า) เรียบร้อยแล้ว`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ส่งออกไฟล์ PDF ขนาด A4 ไม่สำเร็จ'
      );
    } finally {
      setA4Busy(false);
    }
  };

  const handleExportSummaryA4Png = async () => {
    setA4Busy(true);
    setA4ExportNotice('');
    setErrorMsg('');
    try {
      const pageCount = await exportRoutineSummaryA4Png({
        buttons: routineConfig.buttons,
        filter: summaryFilter,
        includeKids: summaryIncludeKids,
      });
      if (pageCount === 0) {
        setA4ExportNotice('ไม่มีรายการปุ่มคำสั่งในหมวดที่เลือก');
      } else {
        setA4ExportNotice(
          `ดาวน์โหลดภาพขนาด A4 (${pageCount} หน้า) เรียบร้อยแล้ว`
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ดาวน์โหลดภาพขนาด A4 ไม่สำเร็จ'
      );
    } finally {
      setA4Busy(false);
    }
  };

  const handleOpenA4Preview = () => {
    setA4Busy(true);
    setA4ExportNotice('');
    setErrorMsg('');
    try {
      const canvases = renderRoutineSummaryA4Canvases({
        buttons: routineConfig.buttons,
        filter: summaryFilter,
        includeKids: summaryIncludeKids,
      });
      if (canvases.length === 0) {
        setA4ExportNotice('ไม่มีรายการปุ่มคำสั่งในหมวดที่เลือก');
        return;
      }
      const urls = canvases.map((c) => c.toDataURL('image/png'));
      setA4PreviewKind('summary');
      setA4PreviewUrls(urls);
      setA4PreviewPage(0);
      setA4PreviewOpen(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'สร้างตัวอย่างหน้า A4 ไม่สำเร็จ'
      );
    } finally {
      setA4Busy(false);
    }
  };

  const handleCopyQrLink = async () => {
    try {
      await navigator.clipboard.writeText(activeQrUrl);
      setQrCopied(true);
      window.setTimeout(() => setQrCopied(false), 2000);
    } catch {
      setQrNotice('คัดลอกลิงก์อัตโนมัติไม่สำเร็จ กรุณาคัดลอกจากช่องด้านบน');
    }
  };

  const handleExportQrBadgeA4Pdf = async () => {
    setQrBusy(true);
    setQrNotice('');
    setErrorMsg('');
    try {
      await exportKidCheckinBadgeA4Pdf(activeQrUrl, {
        variant: qrBadgeVariant,
      });
      setQrNotice(
        qrBadgeVariant === 'backup'
          ? 'ส่งออกชุดบัตรสำรอง BACKUP ขนาด A4 (4 ใบ/แผ่น · PDF) แล้ว'
          : 'ส่งออกบัตรห้อยคอ / ป้าย QR ขนาด A4 (4 ใบ/แผ่น · PDF) แล้ว'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ส่งออกบัตร A4 (PDF) ไม่สำเร็จ'
      );
    } finally {
      setQrBusy(false);
    }
  };

  const handleExportQrBadgeA4Png = async () => {
    setQrBusy(true);
    setQrNotice('');
    setErrorMsg('');
    try {
      await exportKidCheckinBadgeA4Png(activeQrUrl, {
        variant: qrBadgeVariant,
      });
      setQrNotice(
        qrBadgeVariant === 'backup'
          ? 'ดาวน์โหลดภาพชุดบัตรสำรอง BACKUP ขนาด A4 (4 ใบ/แผ่น · PNG) แล้ว'
          : 'ดาวน์โหลดภาพป้าย A4 (4 ใบ/แผ่น · PNG) แล้ว'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ดาวน์โหลดภาพ A4 (PNG) ไม่สำเร็จ'
      );
    } finally {
      setQrBusy(false);
    }
  };

  const handleDownloadSingleQrPng = async () => {
    setQrBusy(true);
    setQrNotice('');
    setErrorMsg('');
    try {
      const pngUrl = await generateKidCheckinSingleQrPng(activeQrUrl, {
        variant: qrBadgeVariant,
      });
      const link = document.createElement('a');
      link.href = pngUrl;
      link.download =
        qrBadgeVariant === 'backup'
          ? 'barnhem-kid-checkin-backup-qr.png'
          : 'barnhem-kid-checkin-qr.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setQrNotice(
        qrBadgeVariant === 'backup'
          ? 'ดาวน์โหลดภาพ QR บัตรสำรอง BACKUP เรียบร้อยแล้ว'
          : 'ดาวน์โหลดภาพ QR เดี่ยวเรียบร้อยแล้ว'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ดาวน์โหลดภาพ QR ไม่สำเร็จ'
      );
    } finally {
      setQrBusy(false);
    }
  };

  const handleOpenQrBadgeA4Preview = async () => {
    setQrBusy(true);
    setQrNotice('');
    setErrorMsg('');
    try {
      const canvas = await renderKidCheckinBadgeA4Canvas(activeQrUrl, {
        variant: qrBadgeVariant,
      });
      setA4PreviewKind('qr_badges');
      setA4PreviewUrls([canvas.toDataURL('image/png')]);
      setA4PreviewPage(0);
      setA4PreviewOpen(true);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'สร้างตัวอย่างบัตร A4 ไม่สำเร็จ'
      );
    } finally {
      setQrBusy(false);
    }
  };

  const handleSwitchMode = async (nextMode: RoutineMode) => {
    setActiveTab('today');
    setSettingsModeFilter(nextMode);
    if (nextMode === routineConfig.activeMode) return;
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await switchRoutineModeInstant(nextMode, routineConfig);
      setStatusMsg(`เปลี่ยนเป็น "${ROUTINE_MODE_LABELS[nextMode]}" แล้ว`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'เปลี่ยนโหมดไม่สำเร็จ'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEditedButton = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!staffUser || !editingButton) return;
    if (!editingButton.title.trim()) {
      setErrorMsg('กรุณาระบุชื่อปุ่มคำสั่ง');
      return;
    }
    if (editingButton.memberPins.length === 0) {
      setErrorMsg('กรุณาเลือกสมาชิกอย่างน้อย 1 คน');
      return;
    }

    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const normalizedBtn: RoutineButtonConfig = {
        ...editingButton,
        title: editingButton.title.trim(),
        isSueaOnly: editingButton.mode === 'suea_special',
        memberPins:
          editingButton.mode === 'suea_special'
            ? [SUEA_PIN]
            : editingButton.memberPins.filter((p) => p !== SUEA_PIN),
      };
      const exists = routineConfig.buttons.some(
        (b) => b.id === normalizedBtn.id
      );
      const nextButtons = exists
        ? routineConfig.buttons.map((b) =>
            b.id === normalizedBtn.id ? normalizedBtn : b
          )
        : [...routineConfig.buttons, normalizedBtn];

      await saveRoutineConfig(
        {
          ...routineConfig,
          buttons: nextButtons,
        },
        staffUser.pin
      );
      setEditingButton(null);
      setStatusMsg(`บันทึกปุ่ม "${normalizedBtn.title}" เรียบร้อยแล้ว`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'บันทึกปุ่มคำสั่งไม่สำเร็จ'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteButton = async (btn: RoutineButtonConfig) => {
    if (!staffUser) return;
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      const nextButtons = routineConfig.buttons.filter((b) => b.id !== btn.id);
      await saveRoutineConfig(
        {
          ...routineConfig,
          buttons: nextButtons,
        },
        staffUser.pin
      );
      setStatusMsg(`ลบปุ่ม "${btn.title}" แล้ว`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ลบปุ่มไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleButtonEnabled = async (btn: RoutineButtonConfig) => {
    if (!staffUser) return;
    setSaving(true);
    try {
      const nextButtons = routineConfig.buttons.map((b) =>
        b.id === btn.id ? { ...b, enabled: !b.enabled } : b
      );
      await saveRoutineConfig(
        {
          ...routineConfig,
          buttons: nextButtons,
        },
        staffUser.pin
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'อัปเดตไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleKidQrCard = async (card: 'primary' | 'backup') => {
    if (!staffUser) return;
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    const nextPrimary =
      card === 'primary' ? !isPrimaryCardEnabled : isPrimaryCardEnabled;
    const nextBackup =
      card === 'backup' ? !isBackupCardEnabled : isBackupCardEnabled;
    try {
      await saveRoutineConfig(
        {
          ...routineConfig,
          kidQrPrimaryEnabled: nextPrimary,
          kidQrBackupEnabled: nextBackup,
        },
        staffUser.pin
      );
      if (card === 'primary') {
        setStatusMsg(
          nextPrimary
            ? 'เปิดใช้งาน "บัตรหลัก (?checkin=kid)" แล้ว'
            : 'ปิดใช้งาน "บัตรหลัก (?checkin=kid)" แล้ว — หากน้องสแกนบัตรเก่าจะขึ้นแจ้งเตือนถูกยกเลิกทันที'
        );
      } else {
        setStatusMsg(
          nextBackup
            ? 'เปิดใช้งาน "บัตรสำรอง (?checkin=kid-backup)" แล้ว'
            : 'ปิดใช้งาน "บัตรสำรอง (?checkin=kid-backup)" แล้ว'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'อัปเดตสถานะบัตร QR ไม่สำเร็จ'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaultButtons = async () => {
    if (!staffUser) return;
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await saveRoutineConfig(
        {
          ...routineConfig,
          buttons: DEFAULT_ROUTINE_BUTTONS,
          instantTapDefaultApplied: true,
          showWindow5MinApplied: true,
        },
        staffUser.pin
      );
      setStatusMsg('คืนค่าปุ่มคำสั่งเริ่มต้นทั้งหมด (15 ปุ่ม) แล้ว');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'คืนค่าไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const handleTriggerFridaySummaryNow = async () => {
    if (!staffUser) return;
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await saveRoutineWeeklySummary({
        weekKey: weekCycleKey,
        generatedBy: staffUser.nickname,
        logs,
      });
      setStatusMsg(
        `สรุปสิทธิ์ลงโทษประจำสัปดาห์ (${weekCycleKey}) ส่งเข้าหน้าผู้จัดการเรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'สรุปผลส่งหน้าผู้จัดการไม่สำเร็จ'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleCleanupLogsNow = async () => {
    if (!staffUser) return;
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await saveRoutineWeeklySummary({
        weekKey: weekCycleKey,
        generatedBy: `${staffUser.nickname} (สรุปก่อนล้างประวัติ)`,
        logs,
      });
      const res = await clearOldRoutineLogsAndUnlocks();
      setStatusMsg(
        `บันทึกผลสรุปที่หน้าผู้จัดการ และล้างประวัติชั่วคราวแล้ว ${res.logsDeleted} รายการ`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'ล้างประวัติไม่สำเร็จ');
    } finally {
      setSaving(false);
    }
  };

  const renderPinGate = () => (
    <div className="py-4 space-y-4 max-w-xs mx-auto">
      <div className="rounded-2xl bg-[#FFF6EE] border border-[#F4CEB7] p-4 text-center space-y-3">
        <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C3A21]">
          <Lock className="w-4 h-4 text-[#C85A2B]" />
          <span>ใส่รหัส PIN พี่เลี้ยง / ผู้จัดการเพื่อเปิดหน้าคำสั่ง</span>
        </div>
        <div
          className={`grid grid-cols-4 gap-2 max-w-[200px] mx-auto ${
            pinShake ? 'animate-pin-shake' : ''
          }`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pinInput.length;
            return (
              <div
                key={idx}
                className={`h-11 rounded-xl border-2 flex items-center justify-center transition-all ${
                  filled
                    ? 'bg-[#FCE8EB] border-[#D65A69] text-[#B64150]'
                    : 'bg-white border-[#EAD5C3]'
                }`}
              >
                {filled ? (
                  <BearPawIcon className="w-4 h-4" />
                ) : (
                  <span className="w-2 h-2 rounded-full bg-[#DFC4AE]" />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {KEYPAD.map((d) => (
          <button
            key={d}
            type="button"
            disabled={pinBusy}
            onClick={() => void handleStaffDigit(d)}
            className="min-h-[46px] rounded-xl bg-white border border-[#EAD5C3] text-base font-bold text-[#4A2E20] tabular-nums hover:bg-[#FFF6EE] active:scale-95 transition-all"
          >
            {d}
          </button>
        ))}
        <button
          type="button"
          disabled={pinBusy}
          onClick={() => {
            setPinInput('');
            setErrorMsg('');
          }}
          className="min-h-[46px] rounded-xl bg-[#FFF6EE] border border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>ล้าง</span>
        </button>
        <button
          type="button"
          disabled={pinBusy}
          onClick={() => void handleStaffDigit('0')}
          className="min-h-[46px] rounded-xl bg-white border border-[#EAD5C3] text-base font-bold text-[#4A2E20] tabular-nums hover:bg-[#FFF6EE] active:scale-95 transition-all"
        >
          0
        </button>
        <button
          type="button"
          disabled={pinBusy}
          onClick={() => setPinInput((p) => p.slice(0, -1))}
          aria-label="ลบตัวเลข"
          className="min-h-[46px] rounded-xl bg-[#FFF6EE] border border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1"
        >
          <Delete className="w-4 h-4" />
          <span>ลบ</span>
        </button>
      </div>
    </div>
  );

  const renderTodayCard = (btn: RoutineButtonConfig) => {
    const completed = getCompletedPinsForButtonToday(btn.id, dateKey, logs, {
      isWakeupButton: isWakeupRoutineButton(btn),
      morningCheckins,
    });
    const allDone = isButtonAllCompleted(btn, completed);
    const visibleNow = isButtonVisibleNow(btn, routineConfig.activeMode, now);
    const scheduledToday = isButtonScheduledDay(btn, now);
    const isUnlocked = unlocks.some(
      (u) => u.buttonId === btn.id && u.dateKey === dateKey
    );

    const canClick =
      btn.enabled &&
      !allDone &&
      (visibleNow || (Boolean(staffUser) && showAllTodayOverride));

    return (
      <div
        key={btn.id}
        className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 transition-all ${
          allDone
            ? 'bg-[#EEF9F4] border-[#B6E4D4] opacity-75'
            : visibleNow && btn.enabled
            ? 'bg-white border-[#D65A69] animate-routine-blink'
            : 'bg-[#FFFDF9] border-[#EAD5C3]'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-sm font-bold text-[#4A2E20]">
            <span>{btn.emoji}</span>
            <span className="truncate">{btn.title}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#7C5C4C] tabular-nums">
            <span>{btn.period}</span>
            <span> · กติกา {btn.ruleStart}–{btn.ruleEnd}</span>
            <span> · โชว์ {btn.showStart}–{btn.showEnd}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#9A7A68]">
            <span>{ROUTINE_VERIFICATION_SHORT_LABELS[btn.verificationMethod]}</span>
            <span> · กดแล้ว {completed.size}/{btn.memberPins.length} คน</span>
            {btn.verificationMethod === 'nanny_unlock_persistent' && isUnlocked && (
              <span className="text-[#287863] font-bold"> · ปลดล็อกแล้ว</span>
            )}
          </div>
        </div>

        {allDone ? (
          <span className="shrink-0 inline-flex items-center gap-1 text-xs font-bold text-[#287863]">
            <Check className="w-4 h-4" />
            ครบแล้ว
          </span>
        ) : (
          <button
            type="button"
            disabled={!canClick}
            onClick={() => onSelectButton(btn, staffUser?.nickname)}
            className={`shrink-0 min-h-[40px] px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all ${
              canClick
                ? 'bg-[#D65A69] text-white hover:bg-[#B64150] active:scale-95'
                : 'bg-[#F5EFEA] text-[#9A7A68] cursor-not-allowed'
            }`}
          >
            {!scheduledToday
              ? 'ไม่ใช่รอบวันนี้'
              : visibleNow || showAllTodayOverride
              ? 'กดเช็กอิน'
              : 'นอกเวลา'}
          </button>
        )}
      </div>
    );
  };

  const settingsModeButtons = useMemo(
    () =>
      routineConfig.buttons
        .filter((b) =>
          settingsModeFilter === 'suea_special'
            ? b.isSueaOnly
            : !b.isSueaOnly && b.mode === settingsModeFilter
        )
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [routineConfig.buttons, settingsModeFilter]
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ศูนย์ควบคุมปุ่มคำสั่งเด็กและบทลงโทษ"
      className="fixed inset-0 z-50 bg-[#3B2618]/45 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-3xl bg-[#FFF9F2] border-2 border-[#EDD8C7] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Minimal locked state when !staffUser, full control bar when unlocked */}
        <header className="px-4 sm:px-6 py-3.5 bg-white border-b border-[#EAD5C3] flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="min-w-0 flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex items-center gap-2.5">
              <BearPawIcon className="w-5 h-5 text-[#D65A69] shrink-0" />
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#4A2E20] font-display truncate">
                  กิจวัตรเด็ก BARNHEM
                </h2>
                <p className="text-[11px] text-[#7C5C4C] truncate">
                  {staffUser
                    ? `${ROUTINE_MODE_LABELS[routineConfig.activeMode]} · รอบสัปดาห์ ${weekCycleKey}`
                    : 'หน้าจอล็อกอยู่ · กรุณาใส่รหัส PIN พี่เลี้ยงก่อนเปิดใช้งาน'}
                </p>
              </div>
            </div>

            {!staffUser && (
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิดหน้าต่าง"
                title="ปิด"
                className="min-w-[36px] min-h-[36px] rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] hover:bg-[#FCE8EB] flex items-center justify-center cursor-pointer transition-colors shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {staffUser && (
            <div className="flex flex-wrap items-center justify-between lg:justify-end gap-1.5 shrink-0">
              {/* 4-Mode Instant Switcher */}
              <div
                className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4]"
                role="group"
                aria-label="สลับโหมดทันที"
              >
                {(
                  ['school', 'holiday', 'weekend', 'wakeup'] as RoutineMode[]
                ).map((mode) => {
                  const active = routineConfig.activeMode === mode;
                  const shortLabel =
                    mode === 'school'
                      ? 'ไปโรงเรียน'
                      : mode === 'holiday'
                      ? 'วันหยุด'
                      : mode === 'weekend'
                      ? 'วันหยุดสุดสัปดาห์'
                      : 'เช็คอินตื่นนอน';
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSwitchMode(mode)}
                      className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                        active
                          ? activeTab === 'today'
                            ? 'bg-[#388575] text-white shadow-xs'
                            : 'bg-[#388575]/80 text-white'
                          : 'bg-white/80 text-[#1F5A4F] hover:bg-white'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab((prev) =>
                      prev === 'qr_checkin' ? 'today' : 'qr_checkin'
                    );
                    setQrNotice('');
                  }}
                  className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    activeTab === 'qr_checkin'
                      ? 'bg-[#388575] border-[#388575] text-white shadow-xs'
                      : 'bg-white border-[#EAD5C3] text-[#1F5A4F] hover:bg-[#EEF9F4]'
                  }`}
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>QR เช็กอิน</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab((prev) =>
                      prev === 'summary' ? 'today' : 'summary'
                    );
                    setA4ExportNotice('');
                  }}
                  className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    activeTab === 'summary'
                      ? 'bg-[#D65A69] border-[#D65A69] text-white shadow-xs'
                      : 'bg-white border-[#EAD5C3] text-[#7C5C4C] hover:text-[#4A2E20] hover:bg-[#FFF9F2]'
                  }`}
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>สรุป &amp; A4</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors ${
                    activeTab === 'history'
                      ? 'bg-[#FFF3E8] border-[#D9B89C] text-[#4A2E20] shadow-xs'
                      : 'bg-white border-[#EAD5C3] text-[#7C5C4C] hover:text-[#4A2E20] hover:bg-[#FFF9F2]'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>ประวัติ</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  aria-label="ตั้งค่า"
                  title="ตั้งค่า"
                  className={`min-w-[36px] min-h-[36px] rounded-xl border flex items-center justify-center cursor-pointer transition-colors ${
                    activeTab === 'settings'
                      ? 'bg-[#4A2E20] border-[#4A2E20] text-white shadow-xs'
                      : 'bg-[#FFF3E8] border-[#EAD5C3] text-[#4A2E20] hover:bg-[#FFEAD6]'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleLockScreen}
                  aria-label="ล็อกหน้าจอ"
                  title="ล็อกหน้าจอ (กลับไปหน้ากรอกรหัสพี่เลี้ยง)"
                  className="min-h-[36px] px-2.5 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC] text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>ล็อกหน้าจอ</span>
                </button>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="ปิดหน้าต่าง"
                  title="ปิด"
                  className="min-w-[36px] min-h-[36px] rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] hover:bg-[#FCE8EB] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {statusMsg && (
            <BearAlertBox variant="success">
              <p className="text-xs font-semibold">{statusMsg}</p>
            </BearAlertBox>
          )}
          {errorMsg && (
            <BearAlertBox variant="error">
              <p className="text-xs font-semibold">{errorMsg}</p>
            </BearAlertBox>
          )}

          {/* STAFF PIN GATE (Required before accessing any routine buttons) */}
          {!staffUser ? (
            renderPinGate()
          ) : (
            <>
              {/* TAB 1: TODAY'S BUTTONS */}
              {activeTab === 'today' && (
            <div className="space-y-5">
              {staffUser && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white border border-[#EAD5C3] px-4 py-2.5">
                  <span className="text-xs font-bold text-[#287863]">
                    โหมดผู้ดูแล ({staffUser.nickname})
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowAllTodayOverride((v) => !v)}
                    className={`min-h-[34px] px-3 py-1 rounded-xl border text-xs font-bold ${
                      showAllTodayOverride
                        ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                        : 'bg-[#FFF3E8] border-[#EAD5C3] text-[#7C5C4C]'
                    }`}
                  >
                    {showAllTodayOverride
                      ? 'กำลังปลดล็อกทดสอบทุกช่วงเวลา'
                      : 'ปลดล็อกกดทดสอบทุกปุ่ม'}
                  </button>
                </div>
              )}

              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#7C5C4C]">
                  <span>{ROUTINE_MODE_LABELS[routineConfig.activeMode]}</span>
                  <span>
                    {activeModeButtons.filter((b) => b.enabled).length} ปุ่ม
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {activeModeButtons.map(renderTodayCard)}
                </div>
              </div>

              {/* Suea Dedicated 2-Button Section */}
              <div className="pt-3 border-t border-[#EAD5C3] space-y-2.5">
                <div className="flex items-center justify-between text-xs font-bold text-[#5B3A8C]">
                  <span>กติกาเฉพาะของ "เสือ" (ไปฝึกงาน · แยก 2 ปุ่ม)</span>
                  <span>ไม่ปนกับกลุ่มอื่น</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                  {sueaButtons.map(renderTodayCard)}
                </div>
              </div>
            </div>
          )}

          {/* TAB 1.2: QR CHECK-IN SHOWCASE & A4 LANYARD BADGE PRINT */}
          {activeTab === 'qr_checkin' && (
            <div className="rounded-2xl bg-white border border-[#EAD5C3] p-4 sm:p-6 space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                {/* Left: Live Branded QR Badge Card */}
                <div className="md:col-span-5 flex justify-center">
                  <div
                    className={`w-full max-w-[290px] rounded-3xl border-2 bg-white overflow-hidden shadow-sm transition-colors ${
                      qrBadgeVariant === 'backup'
                        ? 'border-[#287863]'
                        : 'border-[#D65A69]'
                    }`}
                  >
                    <div
                      className={`relative px-4 py-3 text-center text-white space-y-0.5 transition-colors ${
                        qrBadgeVariant === 'backup'
                          ? 'bg-[#287863]'
                          : 'bg-[#D65A69]'
                      }`}
                    >
                      {qrBadgeVariant === 'backup' && (
                        <span className="absolute top-2.5 right-3 text-[10px] font-mono font-bold tracking-wider text-[#E6F7F1]">
                          BACKUP
                        </span>
                      )}
                      <div className="w-4 h-4 rounded-full bg-white border border-[#EAD5C3] mx-auto mb-1" />
                      <div className="text-[11px] font-bold tracking-wide text-[#FFF9F2]">
                        {qrBadgeVariant === 'backup'
                          ? 'BARNHEM · บัตรสำรองเช็กอินเด็ก'
                          : 'BARNHEM · จุดเช็กอินกิจวัตรเด็ก'}
                      </div>
                      <div className="text-base font-bold font-display">
                        สแกนเช็กอินกด PIN 4 หลัก
                      </div>
                    </div>

                    <div className="p-4 flex flex-col items-center gap-3">
                      <div className="relative p-2.5 rounded-2xl bg-[#FFFDF9] border border-[#EAD5C3]">
                        {qrImageUrl ? (
                          <img
                            src={qrImageUrl}
                            alt={
                              qrBadgeVariant === 'backup'
                                ? 'QR Code บัตรสำรองเช็กอินกิจวัตรเด็ก BARNHEM'
                                : 'QR Code เช็กอินกิจวัตรเด็ก BARNHEM'
                            }
                            className="w-48 h-48 block"
                          />
                        ) : (
                          <div className="w-48 h-48 flex items-center justify-center text-xs text-[#7C5C4C]">
                            กำลังสร้าง QR...
                          </div>
                        )}
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                          <span
                            className={`w-9 h-9 rounded-full bg-white border-2 flex items-center justify-center shadow-xs ${
                              qrBadgeVariant === 'backup'
                                ? 'border-[#287863]'
                                : 'border-[#D65A69]'
                            }`}
                          >
                            <BearPawIcon
                              className={`w-4 h-4 ${
                                qrBadgeVariant === 'backup'
                                  ? 'text-[#287863]'
                                  : 'text-[#D65A69]'
                              }`}
                            />
                          </span>
                        </div>
                      </div>

                      <div className="text-center space-y-0.5 text-xs">
                        <p className="font-bold text-[#4A2E20]">
                          1. สแกน QR ด้วยกล้องมือถือหรือ LINE
                        </p>
                        <p className="font-bold text-[#287863]">
                          2. กดรหัส PIN 4 หลัก ระบบบันทึกทันที
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: Card Type Selector + Instructions + A4 4-up Print Controls */}
                <div className="md:col-span-7 space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-base font-bold text-[#4A2E20] font-display flex items-center gap-2">
                      <QrCode className="w-5 h-5 text-[#D65A69]" />
                      <span>QR เช็กอินกิจวัตรเด็กด่วน (สำหรับสแกนกด PIN)</span>
                    </h3>
                    <p className="text-xs text-[#5C3A21] leading-relaxed">
                      เลือกพิมพ์ชุดบัตรหลักหรือ{' '}
                      <strong className="text-[#4A2E20]">
                        ชุดบัตรสำรอง BACKUP (4 ใบต่อแผ่น A4)
                      </strong>{' '}
                      เก็บไว้ล่วงหน้า เผื่อกรณีบัตรหลักหายหรือถูกก๊อปปี้ พี่เลี้ยงสามารถสลับเปิด-ปิดสถานะบัตรในหน้าตั้งค่าได้ทันที
                    </p>
                  </div>

                  {/* Primary vs Backup Print Set Selector */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setQrBadgeVariant('primary');
                        setQrCopied(false);
                        setQrNotice('');
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                        qrBadgeVariant === 'primary'
                          ? 'bg-[#D65A69] border-[#B64150] text-white shadow-xs'
                          : 'bg-[#FFF9F2] border-[#EAD5C3] text-[#4A2E20] hover:bg-[#FFF3E8]'
                      }`}
                    >
                      <div className="text-xs font-bold">
                        พิมพ์ชุดบัตรหลัก (?checkin=kid)
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          qrBadgeVariant === 'primary'
                            ? 'text-[#FFE8EB]'
                            : isPrimaryCardEnabled
                            ? 'text-[#287863]'
                            : 'text-[#C84252]'
                        }`}
                      >
                        สถานะตอนนี้:{' '}
                        {isPrimaryCardEnabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setQrBadgeVariant('backup');
                        setQrCopied(false);
                        setQrNotice('');
                      }}
                      className={`min-h-[44px] px-3.5 py-2 rounded-xl border text-left transition-all cursor-pointer ${
                        qrBadgeVariant === 'backup'
                          ? 'bg-[#287863] border-[#1F5A4F] text-white shadow-xs'
                          : 'bg-[#FFF9F2] border-[#EAD5C3] text-[#4A2E20] hover:bg-[#EEF9F4]'
                      }`}
                    >
                      <div className="text-xs font-bold">
                        พิมพ์ชุดบัตรสำรอง (?checkin=kid-backup)
                      </div>
                      <div
                        className={`text-[11px] font-semibold ${
                          qrBadgeVariant === 'backup'
                            ? 'text-[#D6F5EB]'
                            : isBackupCardEnabled
                            ? 'text-[#287863]'
                            : 'text-[#7C5C4C]'
                        }`}
                      >
                        สถานะตอนนี้:{' '}
                        {isBackupCardEnabled ? 'เปิดใช้งาน' : 'ปิดใช้งาน'} · มุมบัตรมี BACKUP
                      </div>
                    </button>
                  </div>

                  {/* Current Firebase Status Notice + Shortcut to Settings */}
                  <div
                    className={`rounded-2xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      isSelectedCardEnabled
                        ? 'bg-[#EEF9F4] border-[#B6E4D4] text-[#1F5A4F]'
                        : 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                    }`}
                  >
                    <span className="font-semibold">
                      {qrBadgeVariant === 'backup'
                        ? isBackupCardEnabled
                          ? 'บัตรสำรองเปิดใช้งานอยู่ พร้อมให้น้องสแกนเช็กอิน'
                          : 'บัตรสำรองยังปิดใช้งานอยู่ (เหมาะสำหรับปริ้นเก็บไว้ล่วงหน้า ยังสแกนไม่ได้จนกว่าจะเปิดในหน้าตั้งค่า)'
                        : isPrimaryCardEnabled
                        ? 'บัตรหลักเปิดใช้งานอยู่ตามปกติ'
                        : 'บัตรหลักถูกปิดใช้งานอยู่ หากน้องสแกนบัตรหลักจะขึ้นแจ้งเตือนถูกยกเลิกการใช้งานแล้ว'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setActiveTab('settings')}
                      className="min-h-[34px] px-2.5 py-1 rounded-lg bg-white border border-[#EAD5C3] text-[11px] font-bold text-[#4A2E20] inline-flex items-center gap-1 hover:bg-[#FFF9F2] cursor-pointer"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>ตั้งค่าเปิด-ปิดบัตร</span>
                    </button>
                  </div>

                  {/* Link Copy Row */}
                  <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-3 flex items-center justify-between gap-2">
                    <code className="text-xs font-mono text-[#5C3A21] truncate select-all">
                      {activeQrUrl}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyQrLink()}
                      className="shrink-0 min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#EAD5C3] text-xs font-bold text-[#4A2E20] inline-flex items-center gap-1 hover:bg-[#FFF3E8] cursor-pointer"
                    >
                      {qrCopied ? (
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
                  </div>

                  {/* Print / Download Actions */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={qrBusy}
                        onClick={() => void handleExportQrBadgeA4Pdf()}
                        className={`min-h-[42px] px-4 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer transition-colors ${
                          qrBadgeVariant === 'backup'
                            ? 'bg-[#287863] hover:bg-[#1F5A4F]'
                            : 'bg-[#D65A69] hover:bg-[#B64150]'
                        }`}
                      >
                        <FileText className="w-4 h-4" />
                        <span>
                          {qrBadgeVariant === 'backup'
                            ? 'ส่งออกบัตรสำรอง A4 (4 ใบ/แผ่น · PDF)'
                            : 'ส่งออกบัตรห้อยคอ A4 (4 ใบ/แผ่น · PDF)'}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={qrBusy}
                        onClick={() => void handleExportQrBadgeA4Png()}
                        className="min-h-[42px] px-3.5 py-2 rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FFEAD6] disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        <Download className="w-4 h-4" />
                        <span>ภาพ A4 (4 ใบ/แผ่น · PNG)</span>
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={qrBusy}
                        onClick={() => void handleOpenQrBadgeA4Preview()}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#EAD5C3] text-[#5C3A21] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FFF9F2] disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>ดูตัวอย่างบัตร A4 (4 ใบ/แผ่น)</span>
                      </button>

                      <button
                        type="button"
                        disabled={qrBusy}
                        onClick={() => void handleDownloadSingleQrPng()}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-[#EAD5C3] text-[#5C3A21] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FFF9F2] disabled:opacity-50 cursor-pointer transition-colors"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>ดาวน์โหลด QR เดี่ยว (PNG)</span>
                      </button>

                      {onTestKidCheckin && (
                        <button
                          type="button"
                          onClick={() => onTestKidCheckin(qrBadgeVariant)}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-[#1F5A4F] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#E3F3EE] cursor-pointer transition-colors"
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>
                            {qrBadgeVariant === 'backup'
                              ? 'ทดลองสแกนบัตรสำรอง'
                              : 'ทดลองเปิดหน้าเช็กอินเด็ก'}
                          </span>
                        </button>
                      )}

                      {onOpenDynamicQr && (
                        <button
                          type="button"
                          onClick={onOpenDynamicQr}
                          className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FAD6DC] cursor-pointer transition-colors"
                        >
                          <QrCode className="w-3.5 h-3.5" />
                          <span>เปิด QR สด (เปลี่ยนทุก 1 นาที)</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {qrNotice && (
                    <BearAlertBox variant="success">
                      <p className="text-xs font-semibold">{qrNotice}</p>
                    </BearAlertBox>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 1.5: SUMMARY OF ALL COMMAND BUTTONS & A4 PRINT EXPORT */}
          {activeTab === 'summary' && (
            <div className="space-y-4">
              {/* Top A4 Export Control Card */}
              <div className="rounded-2xl bg-white border border-[#EAD5C3] p-4 space-y-3.5">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-bold text-[#4A2E20] flex items-center gap-1.5">
                      <Printer className="w-4 h-4 text-[#D65A69]" />
                      <span>สรุปปุ่มคำสั่งเด็กทั้งหมด &amp; ส่งออกขนาดกระดาษ A4</span>
                    </h3>
                    <p className="text-[11px] text-[#7C5C4C] mt-0.5">
                      จัดหน้า A4 อัตโนมัติ: หน้า 1 โหมดไปโรงเรียน + โหมดเสือ · หน้า 2 โหมดอื่นๆ + โหมดเสือ ({summaryTotalButtons} ปุ่ม)
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={a4Busy || summaryTotalButtons === 0}
                      onClick={handleExportSummaryA4Pdf}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#388575] text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#2E6F62] disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>ส่งออก PDF ขนาด A4</span>
                    </button>

                    <button
                      type="button"
                      disabled={a4Busy || summaryTotalButtons === 0}
                      onClick={() => void handleExportSummaryA4Png()}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FFEAD6] disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>ภาพ A4 (PNG)</span>
                    </button>

                    <button
                      type="button"
                      disabled={a4Busy || summaryTotalButtons === 0}
                      onClick={handleOpenA4Preview}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#EAD5C3] text-[#7C5C4C] text-xs font-bold inline-flex items-center gap-1.5 hover:text-[#4A2E20] hover:bg-[#FFF9F2] disabled:opacity-50 cursor-pointer transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>ดูตัวอย่าง A4</span>
                    </button>
                  </div>
                </div>

                {/* Filter bar + kids visibility checkbox */}
                <div className="pt-3 border-t border-[#F2E4D8] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all', label: 'ทั้งหมด' },
                        { id: 'school', label: 'ไปโรงเรียน' },
                        { id: 'holiday', label: 'วันหยุด' },
                        { id: 'weekend', label: 'วันหยุดสุดสัปดาห์' },
                        { id: 'wakeup', label: 'เช็คอินตื่นนอน' },
                        { id: 'suea_special', label: 'เฉพาะ "เสือ"' },
                      ] as Array<{ id: RoutineSummaryFilter; label: string }>
                    ).map((item) => {
                      const active = summaryFilter === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setSummaryFilter(item.id)}
                          className={`min-h-[32px] px-3 py-1 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#4A2E20] border-[#4A2E20] text-white'
                              : 'bg-[#FFF9F2] border-[#EAD5C3] text-[#7C5C4C] hover:text-[#4A2E20]'
                          }`}
                        >
                          {item.label}
                        </button>
                      );
                    })}
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-[#5C3A21] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={summaryIncludeKids}
                      onChange={(e) => setSummaryIncludeKids(e.target.checked)}
                      className="w-4 h-4 accent-[#388575] rounded"
                    />
                    <span>แสดงรายชื่อน้องๆ ในตาราง &amp; A4</span>
                  </label>
                </div>

                {a4ExportNotice && (
                  <BearAlertBox variant="success">
                    <p className="text-xs font-semibold">{a4ExportNotice}</p>
                  </BearAlertBox>
                )}
              </div>

              {/* Categorized Command Summary Lists */}
              {summarySections.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#EAD5C3] p-8 text-center text-xs text-[#7C5C4C]">
                  ไม่มีปุ่มคำสั่งในหมวดนี้
                </div>
              ) : (
                <div className="space-y-4">
                  {summarySections.map((section) => (
                    <section
                      key={section.id}
                      className="rounded-2xl bg-white border border-[#EAD5C3] overflow-hidden"
                    >
                      <header
                        className="px-4 py-2.5 border-b border-[#EAD5C3] flex items-center justify-between gap-2"
                        style={{ backgroundColor: section.softHex }}
                      >
                        <h4 className="text-xs sm:text-sm font-bold text-[#4A2E20] flex items-center gap-2">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: section.accentHex }}
                          />
                          <span>{section.title}</span>
                        </h4>
                        <span
                          className="text-xs font-bold tabular-nums shrink-0"
                          style={{ color: section.accentHex }}
                        >
                          {section.buttons.length} ปุ่ม
                        </span>
                      </header>

                      <div className="divide-y divide-[#F4E6D8]">
                        {section.buttons.map((btn, idx) => {
                          const kidNames = getMemberNicknamesList(btn.memberPins);
                          const daysText = formatDaysOfWeekThai(btn.daysOfWeek);
                          const penaltyText = formatPenaltyThai(btn);
                          const verifyText =
                            ROUTINE_VERIFICATION_SHORT_LABELS[
                              btn.verificationMethod
                            ];
                          return (
                            <div
                              key={btn.id}
                              className={`p-3.5 sm:px-4 transition-colors ${
                                btn.enabled ? 'bg-white' : 'bg-[#FAF6F2] opacity-75'
                              }`}
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="text-xs font-bold tabular-nums shrink-0"
                                    style={{ color: section.accentHex }}
                                  >
                                    {idx + 1}.
                                  </span>
                                  <span className="text-base shrink-0">
                                    {btn.emoji}
                                  </span>
                                  <span className="text-sm font-bold text-[#4A2E20] truncate">
                                    {btn.title}
                                  </span>
                                </div>

                                <div className="text-[11px] font-bold shrink-0 flex items-center gap-2">
                                  <span className="text-[#7C5C4C]">
                                    ช่วง{btn.period}
                                  </span>
                                  <span className="text-[#DFC4AE]">·</span>
                                  <span
                                    className={
                                      btn.enabled
                                        ? 'text-[#287863]'
                                        : 'text-[#9A7A68]'
                                    }
                                  >
                                    {btn.enabled ? 'เปิดใช้งาน' : 'ปิดชั่วคราว'}
                                  </span>
                                </div>
                              </div>

                              <div className="mt-1.5 text-xs text-[#5C3A21] tabular-nums flex flex-wrap gap-x-3 gap-y-0.5">
                                <span>
                                  กติกาตรงเวลา:{' '}
                                  <strong className="text-[#4A2E20]">
                                    {btn.ruleStart}–{btn.ruleEnd} น.
                                  </strong>
                                  {btn.lateStart ? ` (สายตั้งแต่ ${btn.lateStart})` : ''}
                                </span>
                                <span className="text-[#7C5C4C]">
                                  โชว์ปุ่ม: {btn.showStart}–{btn.showEnd} น.
                                </span>
                                <span className="text-[#7C5C4C]">
                                  รอบวัน: {daysText}
                                </span>
                              </div>

                              <div className="mt-1 text-[11px] text-[#7C5C4C] flex flex-wrap gap-x-3 gap-y-0.5">
                                <span>วิธียืนยัน: {verifyText}</span>
                                <span>· บทลงโทษเมื่อสาย: {penaltyText}</span>
                              </div>

                              {summaryIncludeKids && (
                                <div className="mt-1.5 text-[11px] font-semibold text-[#287863] leading-relaxed">
                                  น้องๆ ({kidNames.length} คน): {kidNames.join(', ')}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: BUTTON PRESS HISTORY */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-white border border-[#EAD5C3] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-bold text-[#4A2E20] flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-[#388575]" />
                    <span>
                      รอบนับโทษ: อาทิตย์ → ศุกร์ 22:45 น. (ส่งหน้าผู้จัดการอัตโนมัติ)
                    </span>
                  </div>
                  <p className="text-[11px] text-[#7C5C4C]">
                    ล้างประวัติที่ไม่ใช่ผลสรุปลงโทษอัตโนมัติทุกเช้าวันเสาร์ก่อน 12:00 น. ·
                    ผลสรุปสะสมในหน้าผู้จัดการ: {summaries.length} สัปดาห์
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={filterDateKey}
                    onChange={(e) => setFilterDateKey(e.target.value)}
                    className="min-h-[36px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-2.5 text-xs font-semibold text-[#4A2E20]"
                  >
                    <option value="all">ทุกวันในรอบ</option>
                    {uniqueDatesInLogs.map((dk) => (
                      <option key={dk} value={dk}>
                        {dk}
                      </option>
                    ))}
                  </select>
                  <select
                    value={filterMemberPin}
                    onChange={(e) => setFilterMemberPin(e.target.value)}
                    className="min-h-[36px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-2.5 text-xs font-semibold text-[#4A2E20]"
                  >
                    <option value="all">ทุกคน (15 คน)</option>
                    {BUILT_IN_KIDS.map((k) => (
                      <option key={k.pin} value={k.pin}>
                        {k.nickname}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {filteredLogs.length === 0 ? (
                <div className="rounded-2xl bg-white border border-[#EAD5C3] p-8 text-center text-xs text-[#7C5C4C]">
                  ยังไม่มีประวัติการกดปุ่มในรอบสัปดาห์นี้
                </div>
              ) : (
                <div className="rounded-2xl bg-white border border-[#EAD5C3] overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FFF3E8] text-[#4A2E20]">
                        <tr>
                          <th className="p-3 font-bold">ชื่อ</th>
                          <th className="p-3 font-bold">ปุ่มคำสั่ง</th>
                          <th className="p-3 font-bold">ผล / บทลงโทษ</th>
                          <th className="p-3 font-bold">เวลา</th>
                          {staffUser && <th className="p-3 font-bold text-right">ลบ</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F2E4D8]">
                        {filteredLogs.map((row) => {
                          const isLeaveRow = isExcusedRoutineLeaveLog(row);
                          return (
                          <tr key={row.id} className="hover:bg-[#FFFDF9]">
                            <td className="p-3 font-bold text-[#4A2E20] whitespace-nowrap">
                              {row.nickname}
                            </td>
                            <td className="p-3 text-[#4A2E20]">
                              <div>{row.buttonTitle}</div>
                              <div className="text-[10px] text-[#9A7A68]">
                                {isLeaveRow
                                  ? `พี่เลี้ยงกดลา (${row.excusedByName || 'พี่เลี้ยง'})`
                                  : ROUTINE_VERIFICATION_SHORT_LABELS[row.verifiedByMethod]}
                                {row.photoDataUrl && (
                                  <>
                                    {' · '}
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPreviewPhoto(row.photoDataUrl || '')
                                      }
                                      className="underline font-bold text-[#287863]"
                                    >
                                      ดูรูป
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                            <td
                              className={`p-3 font-semibold ${
                                isLeaveRow
                                  ? 'text-[#9B610D]'
                                  : row.isLate
                                  ? 'text-[#C84252]'
                                  : 'text-[#287863]'
                              }`}
                            >
                              {isLeaveRow ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-lg bg-[#FFF4D9] border border-[#EAB865] text-[#7A4D09] text-[11px] font-bold">
                                  {row.penaltyLabel || 'ลา (ไม่ไปโรงเรียน · ไม่มีบทลงโทษ)'}
                                </span>
                              ) : (
                                row.penaltyLabel
                              )}
                            </td>
                            <td className="p-3 tabular-nums text-[#7C5C4C] whitespace-nowrap">
                              {row.dateKey} ·{' '}
                              {row.pressedAtMs
                                ? new Date(row.pressedAtMs).toLocaleTimeString(
                                    'th-TH',
                                    { hour: '2-digit', minute: '2-digit' }
                                  )
                                : formatThaiDateTime(row.createdAt)}
                            </td>
                            {staffUser && (
                              <td className="p-3 text-right">
                                <button
                                  type="button"
                                  onClick={() => void deleteRoutineLog(row.id)}
                                  className="px-2 py-1 rounded-lg bg-[#FCE8EB] text-[#8F2835] text-[11px] font-bold"
                                >
                                  ลบ
                                </button>
                              </td>
                            )}
                          </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: UNIFIED SETTINGS (⚙️) */}
          {activeTab === 'settings' && (
            <>
              {!staffUser ? (
                renderPinGate()
              ) : editingButton ? (
                /* BUTTON CREATE / EDIT FORM */
                <form
                  onSubmit={handleSaveEditedButton}
                  className="rounded-2xl bg-white border border-[#EAD5C3] p-4 sm:p-5 space-y-4"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#F2E4D8]">
                    <h3 className="text-sm font-bold text-[#4A2E20]">
                      แก้ไข / สร้างปุ่มคำสั่ง
                    </h3>
                    <button
                      type="button"
                      onClick={() => setEditingButton(null)}
                      className="px-3 py-1 rounded-lg bg-[#FFF3E8] text-xs font-bold text-[#7C5C4C]"
                    >
                      ยกเลิก
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#4A2E20] mb-1">
                        โหมดปุ่มคำสั่ง
                      </label>
                      <select
                        value={editingButton.mode}
                        onChange={(e) => {
                          const m = e.target.value as RoutineButtonConfig['mode'];
                          setEditingButton({
                            ...editingButton,
                            mode: m,
                            isSueaOnly: m === 'suea_special',
                            memberPins:
                              m === 'suea_special'
                                ? [SUEA_PIN]
                                : editingButton.memberPins.filter(
                                    (p) => p !== SUEA_PIN
                                  ),
                          });
                        }}
                        className="w-full min-h-[42px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 text-xs font-semibold"
                      >
                        <option value="school">โหมดไปโรงเรียน</option>
                        <option value="holiday">โหมดวันหยุด</option>
                        <option value="weekend">โหมดวันหยุดสุดสัปดาห์</option>
                        <option value="wakeup">โหมดเช็คอินตื่นนอน</option>
                        <option value="suea_special">
                          เฉพาะเสือ (ไปฝึกงาน)
                        </option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#4A2E20] mb-1">
                        ช่วงเวลา (เช่น เช้า / เย็น / ค่ำ)
                      </label>
                      <input
                        type="text"
                        value={editingButton.period}
                        onChange={(e) =>
                          setEditingButton({
                            ...editingButton,
                            period: e.target.value,
                          })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-[#4A2E20] mb-1">
                        ไอคอน (Emoji)
                      </label>
                      <input
                        type="text"
                        maxLength={8}
                        value={editingButton.emoji}
                        onChange={(e) =>
                          setEditingButton({
                            ...editingButton,
                            emoji: e.target.value,
                          })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 text-xs font-semibold"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#4A2E20] mb-1">
                      ชื่อปุ่มคำสั่ง
                    </label>
                    <input
                      type="text"
                      value={editingButton.title}
                      onChange={(e) =>
                        setEditingButton({
                          ...editingButton,
                          title: e.target.value,
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 text-xs font-semibold"
                    />
                  </div>

                  {/* Times */}
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-bold text-[#7C5C4C] mb-1">
                          เริ่มกติกา
                        </label>
                        <input
                          type="time"
                          value={editingButton.ruleStart}
                          onChange={(e) => {
                            const nextRuleStart = e.target.value;
                            const prevAuto = computeRecommendedShowWindow(editingButton);
                            const nextShowStart =
                              editingButton.showStart === prevAuto.showStart
                                ? computeRecommendedShowWindow({
                                    ...editingButton,
                                    ruleStart: nextRuleStart,
                                  }).showStart
                                : editingButton.showStart;
                            setEditingButton({
                              ...editingButton,
                              ruleStart: nextRuleStart,
                              showStart: nextShowStart,
                            });
                          }}
                          className="w-full min-h-[40px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-2 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#7C5C4C] mb-1">
                          สิ้นสุดกติกา
                        </label>
                        <input
                          type="time"
                          value={editingButton.ruleEnd}
                          onChange={(e) => {
                            const nextRuleEnd = e.target.value;
                            const prevAuto = computeRecommendedShowWindow(editingButton);
                            const nextShowEnd =
                              editingButton.showEnd === prevAuto.showEnd
                                ? computeRecommendedShowWindow({
                                    ...editingButton,
                                    ruleEnd: nextRuleEnd,
                                  }).showEnd
                                : editingButton.showEnd;
                            setEditingButton({
                              ...editingButton,
                              ruleEnd: nextRuleEnd,
                              showEnd: nextShowEnd,
                            });
                          }}
                          className="w-full min-h-[40px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-2 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#C84252] mb-1">
                          เริ่มนับสาย
                        </label>
                        <input
                          type="time"
                          value={editingButton.lateStart || ''}
                          onChange={(e) =>
                            setEditingButton({
                              ...editingButton,
                              lateStart: e.target.value,
                            })
                          }
                          className="w-full min-h-[40px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-2 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#287863] mb-1">
                          โชว์ปุ่มเวลา
                        </label>
                        <input
                          type="time"
                          value={editingButton.showStart}
                          onChange={(e) =>
                            setEditingButton({
                              ...editingButton,
                              showStart: e.target.value,
                            })
                          }
                          className="w-full min-h-[40px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-2 text-xs tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-[#287863] mb-1">
                          ปิดปุ่มเวลา
                        </label>
                        <input
                          type="time"
                          value={editingButton.showEnd}
                          onChange={(e) =>
                            setEditingButton({
                              ...editingButton,
                              showEnd: e.target.value,
                            })
                          }
                          className="w-full min-h-[40px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-2 text-xs tabular-nums"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-[11px]">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingButton({
                            ...editingButton,
                            showStart: shiftHHMM(editingButton.ruleStart, -5),
                            showEnd: shiftHHMM(editingButton.ruleEnd, 5),
                          })
                        }
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#EEF9F4] border border-[#B6E4D4] text-[#1F5A4F] font-bold hover:bg-[#E3F3EE] cursor-pointer"
                      >
                        ตั้งโชว์ ±5 นาทีจากกติกา
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingButton({
                            ...editingButton,
                            showStart: shiftHHMM(editingButton.ruleStart, -30),
                            showEnd: shiftHHMM(editingButton.ruleEnd, 30),
                          })
                        }
                        className="min-h-[30px] px-2.5 py-1 rounded-lg bg-[#FFF3E8] border border-[#EAD5C3] text-[#7C5C4C] font-semibold hover:text-[#4A2E20] cursor-pointer"
                      >
                        ตั้งโชว์ ±30 นาที (ช่วงเช้าไป รร.)
                      </button>
                    </div>
                  </div>

                  {/* Days of Week */}
                  <div className="space-y-1.5">
                    <div className="text-xs font-bold text-[#4A2E20]">
                      วันที่แสดง (ไม่เลือก = ทุกวันในโหมดนี้)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {THAI_DAY_SHORT.map((dayName, dayIdx) => {
                        const selected =
                          editingButton.daysOfWeek?.includes(dayIdx) || false;
                        return (
                          <button
                            key={dayName}
                            type="button"
                            onClick={() => {
                              const prev = editingButton.daysOfWeek || [];
                              const next = selected
                                ? prev.filter((d) => d !== dayIdx)
                                : [...prev, dayIdx].sort();
                              setEditingButton({
                                ...editingButton,
                                daysOfWeek: next.length > 0 ? next : undefined,
                              });
                            }}
                            className={`min-h-[34px] px-3 rounded-lg border text-xs font-bold ${
                              selected
                                ? 'bg-[#D65A69] border-[#B64150] text-white'
                                : 'bg-[#FFF9F2] border-[#EAD5C3] text-[#7C5C4C]'
                            }`}
                          >
                            {dayName}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Members Picker (Team Presets + Individual) */}
                  {editingButton.mode !== 'suea_special' && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold text-[#4A2E20]">
                        รายชื่อผู้กด ({editingButton.memberPins.length} คน)
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'น้องเล็ก (5)', pins: LITTLE_KIDS_PINS },
                          {
                            label: 'น้องเล็ก+โบว์ (6)',
                            pins: LITTLE_WITH_BOW_PINS,
                          },
                          { label: 'พี่โตมีมือถือ (6)', pins: BIG_MOBILE_PINS },
                          {
                            label: 'พี่โต+โบว์ มีมือถือ (7)',
                            pins: MOBILE_WITH_BOW_PINS,
                          },
                          { label: 'พี่โตทั้งหมด (8)', pins: BIG_ALL_PINS },
                          { label: 'พี่โต+โบว์ (9)', pins: BIG_AND_BOW_PINS },
                          { label: 'ทุกคนไม่รวมเสือ (14)', pins: ALL_NON_SUEA_PINS },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() =>
                              setEditingButton({
                                ...editingButton,
                                memberPins: preset.pins,
                              })
                            }
                            className="px-2.5 py-1 rounded-lg bg-[#FFF3E8] border border-[#EAD5C3] text-[11px] font-semibold text-[#5C3A21] hover:bg-[#FFE8D6]"
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                        {BUILT_IN_KIDS.filter((k) => k.pin !== SUEA_PIN).map(
                          (kid) => {
                            const checked = editingButton.memberPins.includes(
                              kid.pin
                            );
                            return (
                              <button
                                key={kid.pin}
                                type="button"
                                onClick={() => {
                                  const next = checked
                                    ? editingButton.memberPins.filter(
                                        (p) => p !== kid.pin
                                      )
                                    : [...editingButton.memberPins, kid.pin];
                                  setEditingButton({
                                    ...editingButton,
                                    memberPins: next,
                                  });
                                }}
                                className={`min-h-[42px] rounded-xl border px-2 text-xs font-bold flex items-center justify-center gap-1 ${
                                  checked
                                    ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                                    : 'bg-white border-[#EAD5C3] text-[#7C5C4C]'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3 shrink-0" />}
                                <span>{getKidEmoji(kid.pin)}</span>
                                <span>{kid.nickname}</span>
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )}

                  {/* 5 Verification Methods */}
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-[#4A2E20]">
                      วิธีรับรองตัวตน (5 วิธี)
                    </label>
                    <select
                      value={editingButton.verificationMethod}
                      onChange={(e) =>
                        setEditingButton({
                          ...editingButton,
                          verificationMethod: e.target
                            .value as RoutineVerificationMethod,
                        })
                      }
                      className="w-full min-h-[42px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 text-xs font-semibold"
                    >
                      {(
                        Object.keys(
                          ROUTINE_VERIFICATION_LABELS
                        ) as RoutineVerificationMethod[]
                      ).map((m) => (
                        <option key={m} value={m}>
                          {ROUTINE_VERIFICATION_LABELS[m]}
                        </option>
                      ))}
                    </select>

                    {editingButton.verificationMethod ===
                      'creator_random_code' && (
                      <div className="flex items-center gap-2 rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] p-2.5">
                        <span className="text-xs font-bold text-[#5C3A21] shrink-0">
                          รหัสสุ่มไม่ระบุตัวตน:
                        </span>
                        <input
                          type="text"
                          maxLength={12}
                          value={editingButton.anonymousCode || ''}
                          onChange={(e) =>
                            setEditingButton({
                              ...editingButton,
                              anonymousCode: e.target.value,
                            })
                          }
                          className="w-28 min-h-[34px] rounded-lg bg-white border border-[#EAD5C3] px-2 text-center text-xs font-bold tracking-widest"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setEditingButton({
                              ...editingButton,
                              anonymousCode: generateAnonymousCode(),
                            })
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-white border border-[#EAD5C3] text-[11px] font-bold text-[#4A2E20] inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>สุ่มใหม่</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* 3 Penalty Types */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold text-[#4A2E20] mb-1">
                        รูปแบบบทลงโทษ
                      </label>
                      <select
                        value={editingButton.penaltyType}
                        onChange={(e) =>
                          setEditingButton({
                            ...editingButton,
                            penaltyType: e.target.value as RoutinePenaltyType,
                          })
                        }
                        className="w-full min-h-[42px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 text-xs font-semibold"
                      >
                        {(
                          Object.keys(
                            ROUTINE_PENALTY_LABELS
                          ) as RoutinePenaltyType[]
                        ).map((p) => (
                          <option key={p} value={p}>
                            {ROUTINE_PENALTY_LABELS[p]}
                          </option>
                        ))}
                      </select>
                    </div>

                    {editingButton.penaltyType === 'fine' && (
                      <>
                        <div>
                          <label className="block text-xs font-bold text-[#4A2E20] mb-1">
                            ปรับ (บาท/นาที)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={1000}
                            value={editingButton.finePerMinute}
                            onChange={(e) =>
                              setEditingButton({
                                ...editingButton,
                                finePerMinute: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full min-h-[42px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 text-xs tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-[#4A2E20] mb-1">
                            ปรับสูงสุด (บาท)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={5000}
                            value={editingButton.maxFineBaht}
                            onChange={(e) =>
                              setEditingButton({
                                ...editingButton,
                                maxFineBaht: Number(e.target.value) || 0,
                              })
                            }
                            className="w-full min-h-[42px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 text-xs tabular-nums"
                          />
                        </div>
                      </>
                    )}
                  </div>

                  <button
                    type="submit"
                    disabled={saving}
                    className="w-full min-h-[48px] rounded-2xl bg-[#388575] text-white font-bold text-sm flex items-center justify-center gap-2 hover:bg-[#2E7062] disabled:opacity-50"
                  >
                    <Save className="w-4 h-4" />
                    <span>{saving ? 'กำลังบันทึก...' : 'บันทึกปุ่มคำสั่งนี้'}</span>
                  </button>
                </form>
              ) : (
                /* SETTINGS OVERVIEW: QR CARD SWITCHES + BUTTON LIST + WEEKLY CONTROLS */
                <div className="space-y-5">
                  {/* 1. Lanyard QR Card Status Switches (Primary vs Backup) */}
                  <div className="rounded-2xl bg-white border border-[#EAD5C3] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-[#4A2E20] flex items-center gap-1.5">
                          <QrCode className="w-4 h-4 text-[#D65A69]" />
                          <span>สถานะบัตร QR ห้อยคอเช็กอินเด็ก (เก็บใน Firebase)</span>
                        </div>
                        <p className="text-[11px] text-[#7C5C4C] mt-0.5">
                          หากป้ายหลักหายหรือถูกก๊อปปี้ ให้ปิดบัตรหลักแล้วเปิดใช้บัตรสำรองแทนได้ทันที
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setQrBadgeVariant('backup');
                          setActiveTab('qr_checkin');
                        }}
                        className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-[11px] font-bold text-[#1F5A4F] inline-flex items-center gap-1.5 hover:bg-[#E3F3EE] cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        <span>พิมพ์ชุดบัตรสำรอง</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {/* Primary Card Switch */}
                      <div
                        className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                          isPrimaryCardEnabled
                            ? 'bg-[#EEF9F4] border-[#A7DACD]'
                            : 'bg-[#FFF5F6] border-[#EFAFB7]'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-bold text-[#4A2E20]">
                            บัตรหลัก (ค่าเริ่มต้น: เปิดใช้งาน)
                          </div>
                          <code className="block text-[11px] font-mono text-[#7C5C4C] truncate">
                            ?checkin=kid
                          </code>
                          <div
                            className={`text-[11px] font-bold ${
                              isPrimaryCardEnabled
                                ? 'text-[#287863]'
                                : 'text-[#C84252]'
                            }`}
                          >
                            {isPrimaryCardEnabled
                              ? 'สถานะ: เปิดใช้งาน'
                              : 'สถานะ: ปิดใช้งาน (ยกเลิกแล้ว)'}
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={isPrimaryCardEnabled}
                          aria-label="เปิดหรือปิดใช้งานบัตรหลัก"
                          disabled={saving}
                          onClick={() => void handleToggleKidQrCard('primary')}
                          className="shrink-0 min-h-[44px] inline-flex items-center gap-2 px-2 rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          <span
                            className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors ${
                              isPrimaryCardEnabled
                                ? 'bg-[#287863] border-[#1F5A4F]'
                                : 'bg-[#DFC4AE] border-[#C7A991]'
                            }`}
                          >
                            <span
                              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                                isPrimaryCardEnabled
                                  ? 'translate-x-6'
                                  : 'translate-x-1'
                              }`}
                            />
                          </span>
                          <span className="text-xs font-bold text-[#4A2E20]">
                            {isPrimaryCardEnabled ? 'เปิด' : 'ปิด'}
                          </span>
                        </button>
                      </div>

                      {/* Backup Card Switch */}
                      <div
                        className={`rounded-xl border p-3.5 flex items-center justify-between gap-3 transition-colors ${
                          isBackupCardEnabled
                            ? 'bg-[#EEF9F4] border-[#A7DACD]'
                            : 'bg-[#FFFDF9] border-[#EAD5C3]'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-xs font-bold text-[#4A2E20]">
                            บัตรสำรอง BACKUP (ค่าเริ่มต้น: ปิดใช้งาน)
                          </div>
                          <code className="block text-[11px] font-mono text-[#7C5C4C] truncate">
                            ?checkin=kid-backup
                          </code>
                          <div
                            className={`text-[11px] font-bold ${
                              isBackupCardEnabled
                                ? 'text-[#287863]'
                                : 'text-[#7C5C4C]'
                            }`}
                          >
                            {isBackupCardEnabled
                              ? 'สถานะ: เปิดใช้งาน'
                              : 'สถานะ: ปิดใช้งาน'}
                          </div>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={isBackupCardEnabled}
                          aria-label="เปิดหรือปิดใช้งานบัตรสำรอง"
                          disabled={saving}
                          onClick={() => void handleToggleKidQrCard('backup')}
                          className="shrink-0 min-h-[44px] inline-flex items-center gap-2 px-2 rounded-xl cursor-pointer disabled:opacity-50"
                        >
                          <span
                            className={`relative inline-flex h-7 w-12 items-center rounded-full border transition-colors ${
                              isBackupCardEnabled
                                ? 'bg-[#287863] border-[#1F5A4F]'
                                : 'bg-[#DFC4AE] border-[#C7A991]'
                            }`}
                          >
                            <span
                              className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                                isBackupCardEnabled
                                  ? 'translate-x-6'
                                  : 'translate-x-1'
                              }`}
                            />
                          </span>
                          <span className="text-xs font-bold text-[#4A2E20]">
                            {isBackupCardEnabled ? 'เปิด' : 'ปิด'}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* 2. Button List & Creator CRUD */}
                  <div className="rounded-2xl bg-white border border-[#EAD5C3] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'school', label: 'ไปโรงเรียน' },
                            { id: 'holiday', label: 'วันหยุด' },
                            { id: 'weekend', label: 'วันหยุดสุดสัปดาห์' },
                            { id: 'wakeup', label: 'เช็คอินตื่นนอน' },
                            { id: 'suea_special', label: 'เฉพาะเสือ (2 ปุ่ม)' },
                          ] as const
                        ).map((tab) => (
                          <button
                            key={tab.id}
                            type="button"
                            onClick={() => setSettingsModeFilter(tab.id)}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                              settingsModeFilter === tab.id
                                ? 'bg-[#D65A69] border-[#B64150] text-white'
                                : 'bg-[#FFF9F2] border-[#EAD5C3] text-[#7C5C4C]'
                            }`}
                          >
                            {tab.label}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setEditingButton(
                            createEmptyButton(
                              settingsModeFilter === 'suea_special'
                                ? 'school'
                                : settingsModeFilter,
                              routineConfig.buttons.length + 1
                            )
                          )
                        }
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#388575] text-white text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Plus className="w-4 h-4" />
                        <span>เพิ่มปุ่มใหม่</span>
                      </button>
                    </div>

                    <div className="space-y-2">
                      {settingsModeButtons.map((btn) => (
                        <div
                          key={btn.id}
                          className="rounded-xl bg-[#FFFDF9] border border-[#EAD5C3] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#4A2E20]">
                              <span>{btn.emoji}</span>
                              <span className="truncate">{btn.title}</span>
                              {!btn.enabled && (
                                <span className="text-[10px] text-[#C84252]">
                                  (ปิดอยู่)
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#7C5C4C] tabular-nums">
                              {btn.period} · กติกา {btn.ruleStart}–{btn.ruleEnd} · โชว์{' '}
                              {btn.showStart}–{btn.showEnd} · {btn.memberPins.length} คน
                            </div>
                            <div className="text-[11px] text-[#9A7A68] flex flex-wrap items-center gap-x-2">
                              <span>
                                {ROUTINE_VERIFICATION_SHORT_LABELS[btn.verificationMethod]}
                              </span>
                              <span>·</span>
                              <span>
                                โทษ:{' '}
                                {btn.penaltyType === 'fine'
                                  ? `${btn.finePerMinute} บ./นาที (สูงสุด ${btn.maxFineBaht} บ.)`
                                  : ROUTINE_PENALTY_LABELS[btn.penaltyType]}
                              </span>
                              {btn.verificationMethod === 'creator_random_code' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    void navigator.clipboard?.writeText(
                                      btn.anonymousCode || ''
                                    );
                                    setCopiedCodeId(btn.id);
                                    setTimeout(() => setCopiedCodeId(''), 1500);
                                  }}
                                  className="inline-flex items-center gap-1 font-bold text-[#287863] underline"
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>
                                    รหัสสุ่ม: {btn.anonymousCode}
                                    {copiedCodeId === btn.id ? ' (คัดลอกแล้ว)' : ''}
                                  </span>
                                </button>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleToggleButtonEnabled(btn)}
                              className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-bold ${
                                btn.enabled
                                  ? 'bg-[#E3F3EE] border-[#A7DACD] text-[#1F5A4F]'
                                  : 'bg-[#F5EFEA] border-[#DFC4AE] text-[#7C5C4C]'
                              }`}
                            >
                              {btn.enabled ? 'เปิด' : 'ปิด'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingButton({ ...btn })}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FFF3E8] border border-[#EAD5C3] text-[11px] font-bold text-[#4A2E20] inline-flex items-center gap-1"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>แก้ไข</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteButton(btn)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[11px] font-bold text-[#8F2835] inline-flex items-center gap-1"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>ลบ</span>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3. Weekly Penalty Cycle & Auto-Reset Tools */}
                  <div className="rounded-2xl bg-white border border-[#EAD5C3] p-4 space-y-3">
                    <div className="text-xs font-bold text-[#4A2E20] flex items-center gap-1.5">
                      <ShieldCheck className="w-4 h-4 text-[#388575]" />
                      <span>
                        รอบสรุปผลคืนวันศุกร์ 22:45 น. &amp; ล้างประวัติเช้าวันเสาร์ก่อน 12:00 น.
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleTriggerFridaySummaryNow()}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#388575] text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>สรุปผลลงโทษส่งหน้าผู้จัดการตอนนี้</span>
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleCleanupLogsNow()}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5 text-[#C84252]" />
                        <span>ล้างประวัติชั่วคราว (เก็บผลสรุปผู้จัดการ)</span>
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => void handleResetDefaultButtons()}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>คืนค่าปุ่มเริ่มต้น 15 ปุ่ม</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}
          </>
          )}
        </div>
      </div>

      {previewPhoto && (
        <div
          className="fixed inset-0 z-60 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto('')}
        >
          <img
            src={previewPhoto}
            alt="ภาพถ่ายยืนยัน"
            className="max-w-md w-full max-h-[80vh] object-contain rounded-2xl bg-white p-2"
          />
        </div>
      )}

      {/* A4 Page Preview Modal */}
      {a4PreviewOpen && a4PreviewUrls.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ตัวอย่างเอกสารสรุปปุ่มคำสั่งขนาด A4"
          className="fixed inset-0 z-60 bg-[#3B2618]/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
          onClick={() => setA4PreviewOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-3xl bg-[#FFF9F2] border-2 border-[#EDD8C7] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="px-4 sm:px-5 py-3 bg-white border-b border-[#EAD5C3] flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-[#4A2E20]">
                  {a4PreviewKind === 'qr_badges'
                    ? qrBadgeVariant === 'backup'
                      ? 'ตัวอย่างชุดบัตรสำรอง BACKUP ขนาด A4 (4 ใบ/แผ่น)'
                      : 'ตัวอย่างบัตรห้อยคอ / ป้าย QR เช็กอินขนาด A4 (4 ใบ/แผ่น)'
                    : `ตัวอย่างกระดาษ A4 (หน้า ${a4PreviewPage + 1} / ${a4PreviewUrls.length})`}
                </h3>
                <p className="text-[11px] text-[#7C5C4C]">
                  210 × 297 มม. · พร้อมสั่งปริ้นได้ทันที
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    if (a4PreviewKind === 'qr_badges') {
                      void handleExportQrBadgeA4Pdf();
                    } else {
                      handleExportSummaryA4Pdf();
                    }
                  }}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#388575] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>ดาวน์โหลด PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setA4PreviewOpen(false)}
                  aria-label="ปิดตัวอย่าง A4"
                  className="min-w-[34px] min-h-[34px] rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </header>

            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-[#EFE4D8] flex flex-col items-center gap-3">
              <div className="w-full max-w-[480px] aspect-[210/297] bg-white rounded-xl shadow-lg border border-[#DFC4AE] overflow-hidden">
                <img
                  src={a4PreviewUrls[a4PreviewPage]}
                  alt={`ตัวอย่างเอกสาร A4 หน้า ${a4PreviewPage + 1}`}
                  className="w-full h-full object-contain"
                />
              </div>

              {a4PreviewUrls.length > 1 && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={a4PreviewPage === 0}
                    onClick={() => setA4PreviewPage((p) => Math.max(0, p - 1))}
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#EAD5C3] text-xs font-bold text-[#4A2E20] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                    <span>ก่อนหน้า</span>
                  </button>
                  <span className="text-xs font-bold text-[#4A2E20] tabular-nums px-2">
                    หน้า {a4PreviewPage + 1} / {a4PreviewUrls.length}
                  </span>
                  <button
                    type="button"
                    disabled={a4PreviewPage >= a4PreviewUrls.length - 1}
                    onClick={() =>
                      setA4PreviewPage((p) =>
                        Math.min(a4PreviewUrls.length - 1, p + 1)
                      )
                    }
                    className="min-h-[34px] px-3 py-1 rounded-xl bg-white border border-[#EAD5C3] text-xs font-bold text-[#4A2E20] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                  >
                    <span>ถัดไป</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
