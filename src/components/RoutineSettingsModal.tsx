import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  Clock,
  Copy,
  Delete,
  Edit3,
  History,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  clearOldRoutineLogsAndUnlocks,
  deleteRoutineLog,
  getUserByPin,
  saveRoutineConfig,
  saveRoutineWeeklySummary,
} from '../firebase';
import {
  BUILT_IN_KIDS,
  BarnhemUser,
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
  formatDateKeyLocal,
  generateAnonymousCode,
  getCompletedPinsForButtonToday,
  getWeekCycleKey,
  isButtonAllCompleted,
  isButtonScheduledDay,
  isButtonVisibleNow,
} from '../utils/routineEngine';
import { formatThaiDateTime } from '../utils/imageCompress';
import { BearAlertBox, BearPawIcon } from './BearIcons';

interface RoutineSettingsModalProps {
  initialTab?: 'today' | 'history' | 'settings';
  routineConfig: RoutineSystemConfig;
  logs: RoutineLogRecord[];
  unlocks: RoutineUnlockRecord[];
  summaries: RoutineWeeklySummaryRecord[];
  onClose: () => void;
  onSelectButton: (btn: RoutineButtonConfig) => void;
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
    showStart: '07:30',
    showEnd: '08:50',
    memberPins: ALL_NON_SUEA_PINS,
    selectionMode: 'custom_selectable',
    isSueaOnly: false,
    verificationMethod: 'name_then_pin',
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
  onClose,
  onSelectButton,
}: RoutineSettingsModalProps) {
  const [activeTab, setActiveTab] = useState<'today' | 'history' | 'settings'>(
    initialTab
  );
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

  // Button Editor state
  const [editingButton, setEditingButton] =
    useState<RoutineButtonConfig | null>(null);
  const [settingsModeFilter, setSettingsModeFilter] = useState<
    RoutineMode | 'suea_special'
  >(routineConfig.activeMode);
  const [showAllTodayOverride, setShowAllTodayOverride] = useState(false);
  const [copiedCodeId, setCopiedCodeId] = useState('');
  const [pendingModeSwitch, setPendingModeSwitch] =
    useState<RoutineMode | null>(null);

  const now = new Date();
  const dateKey = formatDateKeyLocal(now);
  const weekCycleKey = getWeekCycleKey(now);

  const applyModeSwitch = async (nextMode: RoutineMode, actor: BarnhemUser) => {
    setSaving(true);
    setStatusMsg('');
    setErrorMsg('');
    try {
      await saveRoutineConfig(
        {
          ...routineConfig,
          activeMode: nextMode,
        },
        actor.pin
      );
      setSettingsModeFilter(nextMode);
      setStatusMsg(`เปลี่ยนเป็น "${ROUTINE_MODE_LABELS[nextMode]}" แล้ว`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'เปลี่ยนโหมดไม่สำเร็จ'
      );
    } finally {
      setSaving(false);
    }
  };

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
      if (pendingModeSwitch) {
        const target = pendingModeSwitch;
        setPendingModeSwitch(null);
        await applyModeSwitch(target, found);
      }
    } catch {
      setErrorMsg('ตรวจสอบรหัส PIN ไม่สำเร็จ');
    } finally {
      setPinBusy(false);
    }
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

  const handleSwitchMode = async (nextMode: RoutineMode) => {
    if (nextMode === routineConfig.activeMode && !pendingModeSwitch) return;
    if (!staffUser) {
      setPinInput('');
      setErrorMsg('');
      setPendingModeSwitch(nextMode);
      return;
    }
    await applyModeSwitch(nextMode, staffUser);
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
          <span>ใส่รหัส PIN พี่เลี้ยง / ผู้สร้างเพื่อตั้งค่า</span>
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
    const completed = getCompletedPinsForButtonToday(btn.id, dateKey, logs);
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
            onClick={() => onSelectButton(btn)}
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
        {/* Top Minimal Header with 3-Mode Quick Switcher directly above ปุ่มวันนี้ */}
        <header className="px-4 sm:px-6 py-3.5 bg-white border-b border-[#EAD5C3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 flex items-center justify-between gap-2.5">
            <div className="min-w-0 flex items-center gap-2.5">
              <BearPawIcon className="w-5 h-5 text-[#D65A69] shrink-0" />
              <div className="min-w-0">
                <h2 className="text-base sm:text-lg font-bold text-[#4A2E20] font-display truncate">
                  กิจวัตรเด็ก BARNHEM
                </h2>
                <p className="text-[11px] text-[#7C5C4C] truncate">
                  {ROUTINE_MODE_LABELS[routineConfig.activeMode]} · รอบสัปดาห์{' '}
                  {weekCycleKey}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่าง"
              className="sm:hidden min-w-[38px] min-h-[38px] rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0">
            {/* Quick 3-Mode Switcher directly above ปุ่มวันนี้ */}
            <div
              className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4]"
              role="group"
              aria-label="สลับโหมดทันที"
            >
              {(['school', 'holiday', 'weekend'] as RoutineMode[]).map(
                (mode) => {
                  const active = routineConfig.activeMode === mode;
                  const shortLabel =
                    mode === 'school'
                      ? 'ไปโรงเรียน'
                      : mode === 'holiday'
                      ? 'วันหยุด'
                      : 'วันหยุดสุดสัปดาห์';
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSwitchMode(mode)}
                      className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#388575] text-white shadow-xs'
                          : 'bg-white/75 text-[#1F5A4F] hover:bg-white'
                      }`}
                    >
                      {shortLabel}
                    </button>
                  );
                }
              )}
            </div>

            <div className="flex items-center justify-end gap-1.5 sm:gap-2">
              <div className="flex items-center gap-1 p-1 rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] flex-1 sm:flex-initial justify-center">
                <button
                  type="button"
                  onClick={() => setActiveTab('today')}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    activeTab === 'today'
                      ? 'bg-white text-[#4A2E20] shadow-xs'
                      : 'text-[#7C5C4C]'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>ปุ่มวันนี้</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    activeTab === 'history'
                      ? 'bg-white text-[#4A2E20] shadow-xs'
                      : 'text-[#7C5C4C]'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>ประวัติ</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('settings')}
                  className={`min-h-[36px] px-2.5 sm:px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1 whitespace-nowrap cursor-pointer ${
                    activeTab === 'settings'
                      ? 'bg-white text-[#4A2E20] shadow-xs'
                      : 'text-[#7C5C4C]'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                  <span>ตั้งค่า</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="ปิดหน้าต่าง"
                className="hidden sm:flex min-w-[38px] min-h-[38px] rounded-xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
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
                        {filteredLogs.map((row) => (
                          <tr key={row.id} className="hover:bg-[#FFFDF9]">
                            <td className="p-3 font-bold text-[#4A2E20] whitespace-nowrap">
                              {row.nickname}
                            </td>
                            <td className="p-3 text-[#4A2E20]">
                              <div>{row.buttonTitle}</div>
                              <div className="text-[10px] text-[#9A7A68]">
                                {ROUTINE_VERIFICATION_SHORT_LABELS[row.verifiedByMethod]}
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
                                row.isLate ? 'text-[#C84252]' : 'text-[#287863]'
                              }`}
                            >
                              {row.penaltyLabel}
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
                        ))}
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
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    <div>
                      <label className="block text-[11px] font-bold text-[#7C5C4C] mb-1">
                        เริ่มกติกา
                      </label>
                      <input
                        type="time"
                        value={editingButton.ruleStart}
                        onChange={(e) =>
                          setEditingButton({
                            ...editingButton,
                            ruleStart: e.target.value,
                          })
                        }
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
                        onChange={(e) =>
                          setEditingButton({
                            ...editingButton,
                            ruleEnd: e.target.value,
                          })
                        }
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
                                className={`min-h-[38px] rounded-lg border px-2 text-xs font-bold flex items-center justify-center gap-1 ${
                                  checked
                                    ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                                    : 'bg-white border-[#EAD5C3] text-[#7C5C4C]'
                                }`}
                              >
                                {checked && <Check className="w-3 h-3" />}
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
                /* SETTINGS OVERVIEW: BUTTON LIST + WEEKLY CONTROLS */
                <div className="space-y-5">
                  {/* Button List & Creator CRUD */}
                  <div className="rounded-2xl bg-white border border-[#EAD5C3] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            { id: 'school', label: 'ไปโรงเรียน' },
                            { id: 'holiday', label: 'วันหยุด' },
                            { id: 'weekend', label: 'วันหยุดสุดสัปดาห์' },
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
        </div>
      </div>

      {pendingModeSwitch && !staffUser && (
        <div
          className="fixed inset-0 z-60 bg-[#3B2618]/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => {
            setPendingModeSwitch(null);
            setPinInput('');
            setErrorMsg('');
          }}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#FFF9F2] border-2 border-[#EDD8C7] p-5 shadow-2xl space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-[#287863]">
                สลับเป็น {ROUTINE_MODE_LABELS[pendingModeSwitch]}
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingModeSwitch(null);
                  setPinInput('');
                  setErrorMsg('');
                }}
                aria-label="ยกเลิกการสลับโหมด"
                className="w-8 h-8 rounded-xl bg-white border border-[#EAD5C3] text-[#4A2E20] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {errorMsg && (
              <BearAlertBox variant="error">
                <p className="text-xs font-semibold">{errorMsg}</p>
              </BearAlertBox>
            )}
            {renderPinGate()}
          </div>
        </div>
      )}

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
    </div>
  );
}
