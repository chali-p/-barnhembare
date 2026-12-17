import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileImage,
  History,
  RotateCcw,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import {
  cancelOwnStaffLeaveDate,
  clearAllStaffLeaves,
  DEFAULT_ROSTER_MODE,
  deleteStaffLeaveRecord,
  fetchAllStaffLeaves,
  fetchRosterMode,
  reconcileTodayFalsePositiveAutoLate,
  recordAutoLateLeaveDeduction,
  reviewForgotAttendanceRecord,
  reviewSingleLeaveDate,
  submitStaffLeave,
  subscribeAllStaffLeaves,
  subscribeRosterMode,
  subscribeStaffAttendanceHistory,
  updateStaffLeaveStatus,
} from '../firebase';
import {
  BarnhemUser,
  CORE_STAFF_MEMBERS,
  CoreStaffKey,
  RosterModeConfig,
  StaffAttendanceRecord,
  StaffLeaveRecord,
  StaffLeaveType,
  isManagerUser,
} from '../types';
import {
  formatThaiDateTime,
  getTodayDateInput,
} from '../utils/imageCompress';
import {
  ANNUAL_LEAVE_QUOTA,
  SmartShiftLockInfo,
  computeRosterForDate,
  countLeaveDaysUsedInYear,
  evaluateLateStaffForDate,
  formatDateStrLocal,
  formatStaffList,
  getEffectiveAttendanceTimestampMs,
  getLeaveBreakdownInYear,
  getLeaveDatesList,
  getSmartShiftLockForDate,
  getStaffDisplayName,
  isAutoLateDeductionLeave,
  isDateInLeaveRange,
  isWeeklyOffDay,
  parseDateLocal,
  resolveLeaveStaffKey,
  resolveStaffKey,
} from '../utils/rosterSchedule';
import { BearAlertBox, BearAvatar, BearPawIcon } from './BearIcons';
import { ChangePinButton } from './ChangePinModal';
import { ConfirmActionModal, ConfirmActionState } from './ConfirmActionModal';

interface LeavePageProps {
  user: BarnhemUser;
  onSuccess: (message: string) => void;
  onUserUpdated?: (updated: BarnhemUser) => void;
}

const LEAVE_TYPE_OPTIONS: {
  id: 'long_leave' | 'personal' | 'sick_cert' | 'sick_nocert';
  label: string;
  shortLabel: string;
}[] = [
  { id: 'long_leave', label: '🌴 ลาหยุดยาว', shortLabel: 'ลาหยุดยาว' },
  { id: 'personal', label: '📋 ลากิจ', shortLabel: 'ลากิจ' },
  {
    id: 'sick_cert',
    label: '🏥 ลาป่วย (มีใบรับรองแพทย์)',
    shortLabel: 'ลาป่วย (มีใบรับรองแพทย์)',
  },
  {
    id: 'sick_nocert',
    label: '🤒 ลาป่วย (ไม่มีใบรับรองแพทย์)',
    shortLabel: 'ลาป่วย (ไม่มีใบรับรองแพทย์)',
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

export function getLeaveTypeDisplayLabel(type: StaffLeaveType): string {
  switch (type) {
    case 'long_leave':
      return '🌴 ลาหยุดยาว';
    case 'personal':
      return '📋 ลากิจ';
    case 'sick_cert':
      return '🏥 ลาป่วย (มีใบรับรองแพทย์)';
    case 'sick_nocert':
      return '🤒 ลาป่วย (ไม่มีใบรับรองแพทย์)';
    case 'ot_holiday':
      return '🎁 วันหยุดชดเชย OT';
    case 'sick':
      return '🏥 ลาป่วย';
    case 'vacation':
      return '🌴 ลาพักร้อน';
    default:
      return '📋 ลากิจ';
  }
}

export function LeavePage({ user, onSuccess, onUserUpdated }: LeavePageProps) {
  const isMasterAdmin = Boolean(user.isMasterAdmin || user.pin === '1942');
  const isManager = !isMasterAdmin && isManagerUser(user);
  const canApproveLeave = isMasterAdmin || isManager;
  const myStaffKey = useMemo(() => resolveStaffKey(user), [user]);

  const [activeTab, setActiveTab] = useState<'calendar' | 'history'>('calendar');

  const [previewStaffKey, setPreviewStaffKey] = useState<CoreStaffKey>(
    myStaffKey || 'kook'
  );
  const effectiveRequesterKey: CoreStaffKey | null =
    myStaffKey || (isMasterAdmin ? previewStaffKey : null);

  const todayStr = getTodayDateInput();
  const [calMonth, setCalMonth] = useState(() => {
    const now = new Date();
    return { year: now.getFullYear(), month: now.getMonth() };
  });

  const [selectedDates, setSelectedDates] = useState<string[]>([]);
  const [focusedDate, setFocusedDate] = useState<string>(todayStr);
  const [leaveType, setLeaveType] = useState<
    'long_leave' | 'personal' | 'sick_cert' | 'sick_nocert'
  >('personal');

  const [rosterMode, setRosterMode] =
    useState<RosterModeConfig>(DEFAULT_ROSTER_MODE);
  const [leaves, setLeaves] = useState<StaffLeaveRecord[]>([]);
  const [attendanceHistory, setAttendanceHistory] = useState<
    StaffAttendanceRecord[]
  >([]);
  const [subsReady, setSubsReady] = useState(false);
  const [loadingList, setLoadingList] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [reviewingId, setReviewingId] = useState('');
  const [reviewingAttendanceId, setReviewingAttendanceId] = useState('');
  const [forgotTimeDrafts, setForgotTimeDrafts] = useState<
    Record<string, string>
  >({});
  const [cancelingKey, setCancelingKey] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');
  const [calendarNotice, setCalendarNotice] = useState<{
    variant: 'warning' | 'info' | 'error' | 'success';
    message: string;
  } | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState('');
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [lateCheckBucket, setLateCheckBucket] = useState(() =>
    Math.floor(Date.now() / 15000)
  );
  const processedLateKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLateCheckBucket(Math.floor(Date.now() / 15000));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  const loadLeaveData = async () => {
    setLoadingList(true);
    try {
      const [mode, allLeaves] = await Promise.all([
        fetchRosterMode(),
        fetchAllStaffLeaves(150),
      ]);
      setRosterMode(mode);
      setLeaves(allLeaves);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดข้อมูลการลาได้'
      );
    } finally {
      setLoadingList(false);
    }
  };

  useEffect(() => {
    setLoadingList(true);
    setSubsReady(false);
    const flags = { mode: false, leaves: false, att: false };
    const markReady = (k: 'mode' | 'leaves' | 'att') => {
      flags[k] = true;
      if (flags.mode && flags.leaves && flags.att) {
        setSubsReady(true);
      }
    };
    const handleSubErr = (err: Error) => {
      setErrorMsg(err.message || 'ไม่สามารถโหลดข้อมูลการลาได้');
      setLoadingList(false);
    };
    const unsubMode = subscribeRosterMode(
      (mode) => {
        setRosterMode(mode);
        markReady('mode');
      },
      handleSubErr
    );
    const unsubLeaves = subscribeAllStaffLeaves(
      150,
      (allLeaves) => {
        setLeaves(allLeaves);
        setLoadingList(false);
        markReady('leaves');
      },
      handleSubErr
    );
    const unsubAtt = subscribeStaffAttendanceHistory(
      500,
      (att) => {
        setAttendanceHistory(att);
        markReady('att');
      },
      handleSubErr
    );
    return () => {
      unsubMode();
      unsubLeaves();
      unsubAtt();
    };
  }, []);

  useEffect(() => {
    if (!subsReady) return;
    void reconcileTodayFalsePositiveAutoLate({
      todayStr,
      rosterMode,
      allLeaves: leaves,
      attendanceRecords: attendanceHistory,
      callerPin: user.pin,
    }).catch(() => {});

    const lateList = evaluateLateStaffForDate({
      dateStr: todayStr,
      nowMs: Date.now(),
      rosterMode,
      allLeaves: leaves,
      attendanceRecords: attendanceHistory,
    });
    for (const lateItem of lateList) {
      const dedupKey = `${lateItem.staffKey}_${todayStr}`;
      if (processedLateKeysRef.current.has(dedupKey)) continue;
      processedLateKeysRef.current.add(dedupKey);
      void recordAutoLateLeaveDeduction({
        staffKey: lateItem.staffKey,
        nickname: lateItem.nickname,
        dateStr: todayStr,
        shiftCode: lateItem.shiftCode,
        startTimeStr: lateItem.startLabel,
        deadlineTimeStr: lateItem.deadlineLabel,
      }).then((res) => {
        if (res.error) {
          setErrorMsg(
            `ไม่สามารถบันทึกตัดวันลาอัตโนมัติลง Firestore ได้: ${res.error}`
          );
        }
      });
    }
  }, [subsReady, todayStr, lateCheckBucket, rosterMode, leaves, attendanceHistory, user.pin]);

  const currentYear = calMonth.year;

  const myQuotaUsed = useMemo(() => {
    if (!effectiveRequesterKey) return 0;
    return countLeaveDaysUsedInYear(leaves, effectiveRequesterKey, currentYear);
  }, [leaves, effectiveRequesterKey, currentYear]);

  const myQuotaRemaining = Math.max(0, ANNUAL_LEAVE_QUOTA - myQuotaUsed);

  const monthCells = useMemo(() => {
    const firstDay = new Date(calMonth.year, calMonth.month, 1);
    const startWeekday = firstDay.getDay();
    const daysInMonth = new Date(
      calMonth.year,
      calMonth.month + 1,
      0
    ).getDate();

    const cells: (string | null)[] = [];
    for (let i = 0; i < startWeekday; i += 1) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateObj = new Date(calMonth.year, calMonth.month, d);
      cells.push(formatDateStrLocal(dateObj));
    }
    while (cells.length % 7 !== 0) {
      cells.push(null);
    }
    return cells;
  }, [calMonth.year, calMonth.month]);

  const activeTeamLeaves = useMemo(
    () =>
      leaves.filter(
        (lv) => lv.status === 'submitted' || lv.status === 'approved'
      ),
    [leaves]
  );

  // Own pending (Orange) leave on focusedDate for self-cancellation (excludes auto late deductions)
  const myPendingLeavesOnFocused = useMemo(() => {
    if (!effectiveRequesterKey) return [];
    return leaves.filter(
      (lv) =>
        lv.status === 'submitted' &&
        !isAutoLateDeductionLeave(lv) &&
        resolveLeaveStaffKey(lv) === effectiveRequesterKey &&
        isDateInLeaveRange(focusedDate, lv)
    );
  }, [leaves, effectiveRequesterKey, focusedDate]);

  // Auto-Substitution Summary Box for focusedDate
  const focusedRosterSummary = useMemo(() => {
    const targetDate = focusedDate || todayStr;
    const leavesOnDay = activeTeamLeaves.filter((lv) =>
      isDateInLeaveRange(targetDate, lv)
    );
    const realLeaveEntries = leavesOnDay.filter(
      (lv) =>
        !isAutoLateDeductionLeave(lv) &&
        lv.requestType !== 'swap' &&
        lv.leaveType !== 'swap'
    );

    const absentKeys: CoreStaffKey[] = [];
    for (const lv of realLeaveEntries) {
      const k = resolveLeaveStaffKey(lv);
      if (k && !absentKeys.includes(k)) {
        absentKeys.push(k);
      }
    }
    if (
      effectiveRequesterKey &&
      selectedDates.includes(targetDate) &&
      !isWeeklyOffDay(effectiveRequesterKey, targetDate) &&
      !absentKeys.includes(effectiveRequesterKey)
    ) {
      absentKeys.push(effectiveRequesterKey);
    }

    const approvedEntry = realLeaveEntries.find((lv) => lv.status === 'approved');
    const submittedEntry = realLeaveEntries.find(
      (lv) => lv.status === 'submitted'
    );
    const absentKey: CoreStaffKey | null = absentKeys[0] ?? null;

    const tomorrowObj = parseDateLocal(targetDate);
    tomorrowObj.setDate(tomorrowObj.getDate() + 1);
    const tomorrowStr = formatDateStrLocal(tomorrowObj);
    const tomorrowAbsentKeys: CoreStaffKey[] = [];
    for (const lv of activeTeamLeaves) {
      if (
        !isAutoLateDeductionLeave(lv) &&
        lv.requestType !== 'swap' &&
        lv.leaveType !== 'swap' &&
        isDateInLeaveRange(tomorrowStr, lv)
      ) {
        const k = resolveLeaveStaffKey(lv);
        if (k && !tomorrowAbsentKeys.includes(k)) {
          tomorrowAbsentKeys.push(k);
        }
      }
    }
    if (
      effectiveRequesterKey &&
      selectedDates.includes(tomorrowStr) &&
      !isWeeklyOffDay(effectiveRequesterKey, tomorrowStr) &&
      !tomorrowAbsentKeys.includes(effectiveRequesterKey)
    ) {
      tomorrowAbsentKeys.push(effectiveRequesterKey);
    }

    const baseRoster = computeRosterForDate({
      dateStr: targetDate,
      rosterMode,
      absentStaffKeys: absentKeys,
      skipNightWatchLookahead: true,
    });
    const tomorrowRoster = computeRosterForDate({
      dateStr: tomorrowStr,
      rosterMode,
      absentStaffKeys: tomorrowAbsentKeys,
      skipNightWatchLookahead: true,
    });
    const tomorrowMorningWorker =
      tomorrowRoster.shiftA[0] || tomorrowRoster.shiftB[0];
    const roster = tomorrowMorningWorker
      ? { ...baseRoster, nightWatch: tomorrowMorningWorker }
      : baseRoster;

    return {
      targetDate,
      roster,
      absentKey,
      absentKeys,
      sourceStatus: approvedEntry
        ? 'approved'
        : submittedEntry
        ? 'submitted'
        : selectedDates.includes(targetDate)
        ? 'preview'
        : 'normal',
      leavesOnDay,
    };
  }, [
    focusedDate,
    todayStr,
    activeTeamLeaves,
    effectiveRequesterKey,
    selectedDates,
    rosterMode,
  ]);

  const pendingApprovals = useMemo(
    () => leaves.filter((lv) => lv.status === 'submitted'),
    [leaves]
  );

  const pendingLeavesOnFocused = useMemo(() => {
    if (!canApproveLeave || !focusedDate) return [];
    return leaves.filter(
      (lv) =>
        lv.status === 'submitted' && isDateInLeaveRange(focusedDate, lv)
    );
  }, [canApproveLeave, focusedDate, leaves]);

  const otherLeavesOnFocused = useMemo(() => {
    if (!canApproveLeave || !focusedDate) return [];
    return leaves.filter(
      (lv) =>
        lv.status !== 'submitted' && isDateInLeaveRange(focusedDate, lv)
    );
  }, [canApproveLeave, focusedDate, leaves]);

  const handlePrevMonth = () => {
    setCalMonth((prev) =>
      prev.month === 0
        ? { year: prev.year - 1, month: 11 }
        : { year: prev.year, month: prev.month - 1 }
    );
  };

  const handleNextMonth = () => {
    setCalMonth((prev) =>
      prev.month === 11
        ? { year: prev.year + 1, month: 0 }
        : { year: prev.year, month: prev.month + 1 }
    );
  };

  const removeSelectedDateSafe = (dateStr: string) => {
    setSelectedDates((prev) => prev.filter((d) => d !== dateStr));
  };

  const handleCellClick = (dateStr: string) => {
    setFocusedDate(dateStr);
    setErrorMsg('');
    setInfoMsg('');
    setCalendarNotice(null);

    if (isManager) return;

    const weeklyOff = isWeeklyOffDay(effectiveRequesterKey, dateStr);
    if (weeklyOff) {
      return;
    }

    const smartLock = getSmartShiftLockForDate({
      dateStr,
      myStaffKey: effectiveRequesterKey,
      allLeaves: leaves,
      selectedDates,
    });

    if (smartLock && smartLock.lockReasonType !== 'night_watch') {
      const statusLabel =
        smartLock.leaveStatus === 'approved' ? 'อนุมัติแล้ว' : 'รออนุมัติ';
      const msg =
        smartLock.customMessage ||
        `⚠️ ${smartLock.absentNickname} ขอลาหยุดวันที่ ${dateStr} (${statusLabel}) แล้ว คุณต้องเข้าแทน ${smartLock.shiftLabel} ค่ะ`;
      setErrorMsg(msg);
      setCalendarNotice({ variant: 'warning', message: msg });
      return;
    }

    const hasOwnLeaveOnDay = activeTeamLeaves.some(
      (lv) =>
        !isAutoLateDeductionLeave(lv) &&
        resolveLeaveStaffKey(lv) === effectiveRequesterKey &&
        isDateInLeaveRange(dateStr, lv)
    );
    if (hasOwnLeaveOnDay) {
      const msg = `วันที่ ${dateStr} คุณได้ยื่นขอลาหยุดไว้แล้วค่ะ`;
      setInfoMsg(msg);
      setCalendarNotice({ variant: 'info', message: msg });
      return;
    }

    if (selectedDates.includes(dateStr)) {
      removeSelectedDateSafe(dateStr);
    } else {
      setSelectedDates((prev) => [...prev, dateStr].sort());
      if (smartLock && smartLock.lockReasonType === 'night_watch') {
        setCalendarNotice({
          variant: 'info',
          message:
            smartLock.customMessage ||
            `🌙 วันที่ ${dateStr} คุณมีเวรไนท์วอช กรุณาเลือกวันกะเช้าถัดไปร่วมด้วยหากต้องการลาหยุดยาว`,
        });
      }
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
        err instanceof Error ? err.message : 'ไม่สามารถดำเนินการลบ/รีเซ็ตข้อมูลได้'
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  const handleCancelOwnPendingDate = (
    leave: StaffLeaveRecord,
    targetDate: string
  ) => {
    setConfirmAction({
      title: 'ยืนยันยกเลิกคำขอลา',
      description: `ต้องการยกเลิกคำขอ "${getLeaveTypeDisplayLabel(
        leave.leaveType
      )}" วันที่ ${targetDate} และคืนโควตาวันลาใช่หรือไม่?`,
      confirmLabel: 'ยืนยันยกเลิกวันลา',
      tone: 'warning',
      onConfirm: async () => {
        setCancelingKey(`${leave.id}_${targetDate}`);
        setErrorMsg('');
        setInfoMsg('');
        try {
          await cancelOwnStaffLeaveDate({ leave, targetDate });
          await loadLeaveData();
          setInfoMsg(
            `ยกเลิกวันลา ${targetDate} เรียบร้อยแล้ว คืนโควตาวันลาและปลดล็อกตารางแทนกะแล้ว`
          );
        } finally {
          setCancelingKey('');
        }
      },
    });
  };

  const requestDeleteLeaveRecord = (row: StaffLeaveRecord) => {
    const isAutoLate = isAutoLateDeductionLeave(row);
    const dates = getLeaveDatesList(row);
    setConfirmAction({
      title: isAutoLate
        ? 'ยืนยันเคลียร์บทลงโทษเข้าสายเกิน 30 นาที'
        : 'ยืนยันลบประวัติวันลา',
      description: isAutoLate
        ? `ต้องการเคลียร์บทลงโทษ "มาสายเกิน 30 นาที" วันที่ ${row.leaveDate} ของ ${row.nickname} และคืนโควตาวันลา 1 วันใช่หรือไม่? (เหมาะสำหรับกรณีพนักงานลืมลงชื่อเข้างาน ระบบจะไม่หักซ้ำในวันนี้)`
        : `ต้องการลบรายการ "${getLeaveTypeDisplayLabel(row.leaveType)}" ของ ${row.nickname} (${dates.join(', ')}) ออกจากปฏิทินและฐานข้อมูลใช่หรือไม่?`,
      confirmLabel: isAutoLate ? 'ยืนยันเคลียร์บทลงโทษ' : 'ยืนยันลบข้อมูลจริงๆ',
      tone: isAutoLate ? 'warning' : 'danger',
      onConfirm: async () => {
        await deleteStaffLeaveRecord(row, user.pin);
        await loadLeaveData();
        const msg = isAutoLate
          ? `เคลียร์บทลงโทษเข้าสายวันที่ ${row.leaveDate} ของ ${row.nickname} และคืนโควตา 1 วันเรียบร้อยแล้ว`
          : `ลบประวัติวันลาของ ${row.nickname} เรียบร้อยแล้ว`;
        setInfoMsg(msg);
        setCalendarNotice({ variant: 'success', message: msg });
      },
    });
  };

  const requestClearAllLeaves = () => {
    setConfirmAction({
      title: 'ยืนยันล้างประวัติวันลาและบทลงโทษทั้งหมด',
      description: `ต้องการลบประวัติการแจ้งลา คำขอแลกกะ และบทลงโทษเข้าสายทั้งหมด (${leaves.length} รายการ) เพื่อรีเซ็ตโควตาวันลาและปฏิทินใหม่ทั้งหมดใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างประวัติทั้งหมด',
      onConfirm: async () => {
        const count = await clearAllStaffLeaves(leaves, user.pin);
        setLeaves([]);
        const msg = `ล้างประวัติวันลาและบทลงโทษทั้งหมด (${count} รายการ) เรียบร้อยแล้ว`;
        setInfoMsg(msg);
        setCalendarNotice({ variant: 'success', message: msg });
      },
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    setCalendarNotice(null);

    const effectiveSelectedDates = selectedDates
      .filter((d) => !isWeeklyOffDay(effectiveRequesterKey, d))
      .sort();

    if (effectiveSelectedDates.length !== selectedDates.length) {
      setSelectedDates(effectiveSelectedDates);
    }

    if (effectiveSelectedDates.length === 0) {
      setErrorMsg('กรุณาจิ้มเลือกวันที่ต้องการลาบนปฏิทินอย่างน้อย 1 วัน');
      return;
    }

    const conflictedEntries = effectiveSelectedDates
      .map((d) => ({
        dateStr: d,
        lock: getSmartShiftLockForDate({
          dateStr: d,
          myStaffKey: effectiveRequesterKey,
          allLeaves: leaves,
          selectedDates: effectiveSelectedDates,
        }),
      }))
      .filter(
        (item): item is { dateStr: string; lock: SmartShiftLockInfo } =>
          Boolean(item.lock)
      );

    if (conflictedEntries.length > 0) {
      const lockedSet = new Set(conflictedEntries.map((c) => c.dateStr));
      setSelectedDates((prev) => prev.filter((d) => !lockedSet.has(d)));
      const firstCustom = conflictedEntries.find((c) => c.lock.customMessage);
      const detail = conflictedEntries
        .map((c) => `${c.dateStr} (${c.lock.absentNickname} ขอลาแล้ว)`)
        .join(', ');
      const msg =
        conflictedEntries.length === 1 && firstCustom?.lock.customMessage
          ? firstCustom.lock.customMessage
          : `⚠️ ไม่สามารถส่งคำขอลาบางวันได้: ${detail} กรุณาเลือกวันอื่นค่ะ`;
      setErrorMsg(msg);
      setCalendarNotice({ variant: 'warning', message: msg });
      return;
    }

    if (effectiveSelectedDates.length > myQuotaRemaining) {
      setErrorMsg(
        `จำนวนวันที่เลือก (${effectiveSelectedDates.length} วัน) เกินโควตาคงเหลือ (${myQuotaRemaining} วัน)`
      );
      return;
    }

    const sortedDates = [...effectiveSelectedDates].sort();
    const autoReasonByType: Record<
      'long_leave' | 'personal' | 'sick_cert' | 'sick_nocert',
      string
    > = {
      long_leave: '🌴 ลาหยุดยาว',
      personal: '📋 ลากิจ',
      sick_cert:
        '🏥 ลาป่วย (มีใบรับรองแพทย์) · นำใบรับรองแพทย์ตัวจริงไปส่งที่ออฟฟิศภายหลัง',
      sick_nocert: '🤒 ลาป่วย (ไม่มีใบรับรองแพทย์)',
    };

    setSubmitting(true);
    try {
      const submitUser: BarnhemUser =
        isMasterAdmin && effectiveRequesterKey
          ? {
              ...user,
              nickname: getStaffDisplayName(effectiveRequesterKey),
              staffKey: effectiveRequesterKey,
            }
          : user;

      await submitStaffLeave({
        user: submitUser,
        staffKey: effectiveRequesterKey || '',
        requestType: 'leave',
        leaveType,
        leaveDate: sortedDates[0],
        endDate: sortedDates[sortedDates.length - 1],
        selectedDates: sortedDates,
        attachmentImage: '',
        reason: autoReasonByType[leaveType],
      });

      await loadLeaveData();
      setSelectedDates([]);

      const label =
        LEAVE_TYPE_OPTIONS.find((t) => t.id === leaveType)?.shortLabel ||
        'แจ้งลางาน';
      onSuccess(
        `ส่งคำขอ "${label}" (${sortedDates.length} วัน) สำเร็จ! สถานะสีส้มขึ้นบนปฏิทินแล้ว`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกคำขอได้ กรุณาลองอีกครั้ง'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminReview = async (
    id: string,
    status: 'approved' | 'rejected'
  ) => {
    setReviewingId(id);
    setErrorMsg('');
    setInfoMsg('');
    setCalendarNotice(null);
    try {
      await updateStaffLeaveStatus(id, status, user.pin);
      setLeaves((prev) =>
        prev.map((item) =>
          item.id === id
            ? { ...item, status, reviewedByPin: user.pin }
            : item
        )
      );
      const msg =
        status === 'approved'
          ? 'อนุมัติใบลาแล้ว ปฏิทินเปลี่ยนเป็นสีเขียวและอัปเดตเวรเข้า-ออกงานอัตโนมัติ'
          : 'บันทึกไม่อนุมัติคำขอลาเรียบร้อยแล้ว';
      setInfoMsg(msg);
      setCalendarNotice({
        variant: status === 'approved' ? 'success' : 'info',
        message: msg,
      });
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะได้';
      setErrorMsg(errMsg);
      setCalendarNotice({ variant: 'error', message: errMsg });
    } finally {
      setReviewingId('');
    }
  };

  const handleAdminReviewSingleDate = async (
    leave: StaffLeaveRecord,
    targetDate: string,
    status: 'approved' | 'rejected'
  ) => {
    setReviewingId(`${leave.id}_${targetDate}`);
    setErrorMsg('');
    setInfoMsg('');
    setCalendarNotice(null);
    try {
      await reviewSingleLeaveDate({
        leave,
        targetDate,
        status,
        reviewedByPin: user.pin,
      });
      await loadLeaveData();
      const msg =
        status === 'approved'
          ? `อนุมัติวันลาวันที่ ${targetDate} ของ ${leave.nickname} แล้ว (เปลี่ยนเป็นสีเขียวและอัปเดตเวรอัตโนมัติ)`
          : `บันทึกไม่อนุมัติวันลาวันที่ ${targetDate} ของ ${leave.nickname} แล้ว`;
      setInfoMsg(msg);
      setCalendarNotice({
        variant: status === 'approved' ? 'success' : 'info',
        message: msg,
      });
    } catch (err) {
      const errMsg =
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะได้';
      setErrorMsg(errMsg);
      setCalendarNotice({ variant: 'error', message: errMsg });
    } finally {
      setReviewingId('');
    }
  };

  const forgotTapRecords = useMemo(() => {
    return attendanceHistory.filter((rec) => {
      if (rec.verificationMethod !== 'forgot_tap') return false;
      if (canApproveLeave) return true;
      if (rec.userId === user.pin) return true;
      const recKey =
        rec.staffKey ||
        resolveStaffKey({
          staffKey: '',
          nickname: rec.nickname,
          pin: rec.userId,
        });
      return Boolean(effectiveRequesterKey && recKey === effectiveRequesterKey);
    });
  }, [
    attendanceHistory,
    canApproveLeave,
    user.pin,
    effectiveRequesterKey,
  ]);

  const pendingForgotTapRecords = useMemo(
    () =>
      forgotTapRecords.filter(
        (rec) => (rec.approvalStatus || 'pending') === 'pending'
      ),
    [forgotTapRecords]
  );

  const getForgotActionLabel = (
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
        return 'ลาด่วน';
      default:
        return 'ขับรถ OT';
    }
  };

  const getForgotDefaultTimeStr = (rec: StaffAttendanceRecord) => {
    if (rec.adjustedTimeStr && /^\d{2}:\d{2}$/.test(rec.adjustedTimeStr)) {
      return rec.adjustedTimeStr;
    }
    const ms = getEffectiveAttendanceTimestampMs(rec) || Date.now();
    const d = new Date(ms);
    return `${String(d.getHours()).padStart(2, '0')}:${String(
      d.getMinutes()
    ).padStart(2, '0')}`;
  };

  const handleApproveForgotTap = async (rec: StaffAttendanceRecord) => {
    if (!canApproveLeave) return;
    const draftTime = (
      forgotTimeDrafts[rec.id] ?? getForgotDefaultTimeStr(rec)
    ).trim();
    setReviewingAttendanceId(rec.id);
    setErrorMsg('');
    setInfoMsg('');
    try {
      await reviewForgotAttendanceRecord({
        record: rec,
        decision: 'approved',
        adjustedTimeStr: draftTime,
        managerPin: user.pin,
      });
      setInfoMsg(
        `อนุมัติรับรองเวลา [ลืมกดลงเวลา (ชดเชย +15 นาที)] ของ ${rec.nickname} (${getForgotActionLabel(
          rec.actionType
        )} เวลา ${draftTime} น.) เรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถอนุมัติรับรองเวลาได้'
      );
    } finally {
      setReviewingAttendanceId('');
    }
  };

  const requestRejectForgotTap = (rec: StaffAttendanceRecord) => {
    if (!canApproveLeave) return;
    setConfirmAction({
      title: 'ยืนยันไม่อนุมัติ [ลืมกดลงเวลา (ชดเชย +15 นาที)] และตัดวันลา 1 วัน',
      description: `ต้องการไม่อนุมัติรายการ [ลืมกดลงเวลา (ชดเชย +15 นาที)] (${getForgotActionLabel(
        rec.actionType
      )}) ของ ${rec.nickname} และหักโควตาวันลา 1 วันใช่หรือไม่?`,
      confirmLabel: '❌ ไม่อนุมัติ (ตัดวันลา 1 วัน)',
      tone: 'danger',
      onConfirm: async () => {
        setReviewingAttendanceId(rec.id);
        setErrorMsg('');
        setInfoMsg('');
        try {
          await reviewForgotAttendanceRecord({
            record: rec,
            decision: 'rejected',
            managerPin: user.pin,
          });
          await loadLeaveData();
          setInfoMsg(
            `บันทึกไม่อนุมัติ [ลืมกดลงเวลา (ชดเชย +15 นาที)] ของ ${rec.nickname} และตัดวันลา 1 วันเรียบร้อยแล้ว`
          );
        } finally {
          setReviewingAttendanceId('');
        }
      },
    });
  };

  const getStatusBadge = (status: StaffLeaveRecord['status']) => {
    if (status === 'approved') {
      return {
        text: '🟢 อนุมัติแล้ว',
        cls: 'bg-[#D8F2E8] text-[#1E6B53] border-[#62B59E]',
      };
    }
    if (status === 'rejected') {
      return {
        text: '❌ ไม่อนุมัติ',
        cls: 'bg-[#FCE8EB] text-[#8F2835] border-[#EFAFB7]',
      };
    }
    return {
      text: '🟠 รออนุมัติ',
      cls: 'bg-[#FFF0E0] text-[#B85000] border-[#F6B26B]',
    };
  };

  const totalPendingTabCount =
    pendingApprovals.length +
    (canApproveLeave ? pendingForgotTapRecords.length : 0);

  return (
    <main className="max-w-3xl mx-auto px-3.5 sm:px-6 py-5 pb-safe space-y-4">
      <div className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#D5EFE5]">
          <div className="flex items-center gap-3">
            <BearAvatar className="w-12 h-12 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#287863]">
                สวัสดี {user.nickname}
                {isManager ? ' · ผู้จัดการ' : ''}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-[#5C3A21] font-display">
                {isManager
                  ? 'ปฏิทินวันลาทีม & อนุมัติวันลาพนักงาน'
                  : 'แจ้งลางานล่วงหน้า & ปฏิทินทีม'}
              </h1>
              <p className="text-xs text-[#7C5C4C]">
                {isManager
                  ? 'ตรวจสอบโควตาวันลา และอนุมัติ/ไม่อนุมัติคำขอลาพนักงาน'
                  : `วันหยุดปกติล็อกสีเทาอัตโนมัติ (โควตา ${ANNUAL_LEAVE_QUOTA} วัน/ปี)`}
              </p>
            </div>
          </div>

          {!isManager && (
            <ChangePinButton user={user} onPinChanged={onUserUpdated} />
          )}
        </div>

        <div className="grid grid-cols-2 gap-1.5 p-1.5 rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4]">
          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className={`min-h-[44px] rounded-xl px-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'calendar'
                ? 'bg-white text-[#5C3A21] shadow-xs'
                : 'text-[#7C5C4C] hover:text-[#5C3A21]'
            }`}
          >
            <CalendarDays className="w-4 h-4 text-[#287863]" />
            <span>
              {isManager ? 'ปฏิทินทีม & อนุมัติวันลา' : 'ปฏิทิน & ขอลาหยุด'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('history');
              void loadLeaveData();
            }}
            className={`min-h-[44px] rounded-xl px-3 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'history'
                ? 'bg-white text-[#5C3A21] shadow-xs'
                : 'text-[#7C5C4C] hover:text-[#5C3A21]'
            }`}
          >
            <History className="w-4 h-4 text-[#287863]" />
            <span>
              ประวัติ &amp; อนุมัติ ({totalPendingTabCount > 0 ? `รอ ${totalPendingTabCount}` : leaves.length + forgotTapRecords.length})
            </span>
          </button>
        </div>

        {infoMsg && (
          <BearAlertBox variant="success">
            <p className="font-semibold">{infoMsg}</p>
          </BearAlertBox>
        )}
        {errorMsg && (
          <BearAlertBox variant="error">
            <p className="font-semibold">{errorMsg}</p>
          </BearAlertBox>
        )}

        {activeTab === 'calendar' && (
          <div className="space-y-5">
            {canApproveLeave && (
              <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#5C3A21]">
                    {isMasterAdmin
                      ? 'ผู้ดูแล 1942 — มุมมองปฏิทินของ:'
                      : `มุมมองผู้จัดการ (${user.nickname}) — โควตาวันลาพนักงาน`}
                  </span>
                  {isMasterAdmin && (
                    <select
                      value={previewStaffKey}
                      onChange={(e) => {
                        setPreviewStaffKey(e.target.value as CoreStaffKey);
                        setSelectedDates([]);
                      }}
                      className="rounded-xl bg-white border border-[#B6E4D4] px-3 py-1.5 font-bold text-[#5C3A21]"
                    >
                      {CORE_STAFF_MEMBERS.map((m) => (
                        <option key={m.staffKey} value={m.staffKey}>
                          {m.nickname}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                  {CORE_STAFF_MEMBERS.map((m) => {
                    const breakdown = getLeaveBreakdownInYear(
                      leaves,
                      m.staffKey,
                      currentYear
                    );
                    const rem = Math.max(
                      0,
                      ANNUAL_LEAVE_QUOTA - breakdown.totalUsed
                    );
                    return (
                      <div
                        key={m.staffKey}
                        className={`rounded-xl bg-white border px-2.5 py-2 space-y-0.5 ${
                          breakdown.autoLateDays > 0
                            ? 'border-[#EFAFB7]'
                            : breakdown.totalUsed > 0
                            ? 'border-[#F6B26B]'
                            : 'border-[#C1E8DA]'
                        }`}
                      >
                        <div className="font-bold text-[#5C3A21]">
                          {m.nickname}
                        </div>
                        <div
                          className={`font-bold tabular-nums ${
                            rem < ANNUAL_LEAVE_QUOTA
                              ? 'text-[#B85000]'
                              : 'text-[#287863]'
                          }`}
                        >
                          คงเหลือ {rem}/{ANNUAL_LEAVE_QUOTA} วัน
                        </div>
                        <div className="text-[10px] text-[#7C5C4C] tabular-nums">
                          ใช้ไป {breakdown.totalUsed} วัน · มาสายเกินกำหนด{' '}
                          {breakdown.autoLateDays} วัน
                          {breakdown.pendingDays > 0
                            ? ` (รออนุมัติ ${breakdown.pendingDays})`
                            : ''}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 30-Day Leave Quota Banner */}
            {effectiveRequesterKey && (
              <section className="rounded-2xl bg-[#EEF9F4] border-2 border-[#B6E4D4] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-bold text-[#5C3A21]">
                    โควตาวันลาประจำปี {currentYear + 543} ({getStaffDisplayName(effectiveRequesterKey)})
                  </span>
                  <span className="text-sm font-bold text-[#287863] tabular-nums">
                    ใช้ไป {myQuotaUsed} วัน · คงเหลือ {myQuotaRemaining} / {ANNUAL_LEAVE_QUOTA} วัน
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-white border border-[#B6E4D4] overflow-hidden">
                  <div
                    className="h-full bg-[#3B947C] transition-all duration-300"
                    style={{
                      width: `${Math.min(
                        100,
                        (myQuotaUsed / ANNUAL_LEAVE_QUOTA) * 100
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] text-[#7C5C4C]">
                  * วันหยุดปกติ (สีเทา) ไม่หักโควตา {ANNUAL_LEAVE_QUOTA} วัน/ปี
                </p>
              </section>
            )}

            {/* Team 2-Color Interactive Calendar */}
            <section className="rounded-2xl bg-white border-2 border-[#B6E4D4] p-3.5 sm:p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={handlePrevMonth}
                  aria-label="เดือนก่อนหน้า"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] flex items-center justify-center text-[#5C3A21] hover:bg-[#D8F2E8]"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <div className="text-center">
                  <div className="text-base sm:text-lg font-bold text-[#5C3A21] font-display">
                    {THAI_MONTHS[calMonth.month]} {calMonth.year + 543}
                  </div>
                  <div className="text-[11px] text-[#7C5C4C]">
                    {canApproveLeave
                      ? 'จิ้มที่ช่องที่มีตัวอักษรสีส้ม (🟠) บนปฏิทินเพื่ออนุมัติ/ไม่อนุมัติได้ทันที'
                      : 'จิ้มเลือกวันที่ต้องการลาบนปฏิทิน (เลือกได้หลายวัน)'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleNextMonth}
                  aria-label="เดือนถัดไป"
                  className="min-h-[40px] min-w-[40px] rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] flex items-center justify-center text-[#5C3A21] hover:bg-[#D8F2E8]"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              {/* 3-State Status Legend */}
              <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs font-bold text-[#5C3A21] bg-[#EEF9F4] rounded-xl px-3 py-2 border border-[#D5EFE5]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#F6B26B] border border-[#D97706] inline-block" />
                  <span>🟠 รออนุมัติ</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-3 h-3 rounded-sm bg-[#62B59E] border border-[#287863] inline-block" />
                  <span>🟢 อนุมัติแล้ว</span>
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#5E6764]">
                  <span className="w-4 h-4 rounded-sm bg-[#E2E6E4] border border-[#BFC7C4] inline-flex items-center justify-center">
                    <Ban className="w-2.5 h-2.5 text-[#6E7774]" />
                  </span>
                  <span>วันหยุดปกติ (กดไม่ได้)</span>
                </span>
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold text-[#287863]">
                {THAI_WEEKDAYS.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              {/* Days Grid */}
              <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
                {monthCells.map((dateStr, idx) => {
                  if (!dateStr) {
                    return <div key={`empty-${idx}`} className="min-h-[68px]" />;
                  }
                  const dayNum = Number(dateStr.split('-')[2]);
                  const weeklyOff = isWeeklyOffDay(
                    effectiveRequesterKey,
                    dateStr
                  );
                  const calendarDayLeaves = activeTeamLeaves.filter(
                    (lv) =>
                      !isAutoLateDeductionLeave(lv) &&
                      isDateInLeaveRange(dateStr, lv)
                  );
                  const hasPendingOnDay = calendarDayLeaves.some(
                    (lv) => lv.status === 'submitted'
                  );
                  const isSelected = selectedDates.includes(dateStr);
                  const isFocused = focusedDate === dateStr;
                  const isToday = dateStr === todayStr;
                  const isDisabledCell =
                    weeklyOff &&
                    !(canApproveLeave && calendarDayLeaves.length > 0);

                  let cellBg =
                    'bg-[#FBFEFD] border-[#C1E8DA] hover:border-[#3B947C]';
                  if (canApproveLeave && hasPendingOnDay && !weeklyOff) {
                    cellBg =
                      'bg-[#FFFDF9] border-[#F6B26B] hover:border-[#D97706]';
                  }
                  if (weeklyOff) {
                    cellBg =
                      'bg-[#E5E8E6] border-[#C8CFCC] text-[#7D8683] cursor-not-allowed';
                  }
                  if (isSelected && !weeklyOff) {
                    cellBg =
                      'bg-[#D8F2E8] border-[#287863] ring-2 ring-[#3B947C]/40';
                  }

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      disabled={isDisabledCell}
                      onClick={() => handleCellClick(dateStr)}
                      aria-label={
                        weeklyOff
                          ? `วันที่ ${dayNum} วันหยุดปกติ กดไม่ได้`
                          : `วันที่ ${dayNum}`
                      }
                      className={`min-h-[72px] sm:min-h-[82px] rounded-xl border p-1 sm:p-1.5 flex flex-col items-stretch justify-start text-left transition-all ${cellBg} ${
                        isFocused && !weeklyOff
                          ? canApproveLeave && hasPendingOnDay
                            ? 'ring-2 ring-[#F6B26B] outline-2 outline-[#B85000]/70'
                            : 'outline-2 outline-[#5C3A21]/60'
                          : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-0.5">
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            isToday
                              ? 'px-1.5 py-0.5 rounded-md bg-[#3B947C] text-white'
                              : weeklyOff
                              ? 'text-[#7D8683]'
                              : 'text-[#5C3A21]'
                          }`}
                        >
                          {dayNum}
                        </span>
                        {weeklyOff && (
                          <Ban className="w-3.5 h-3.5 text-[#7D8683] shrink-0" />
                        )}
                      </div>

                      {weeklyOff && calendarDayLeaves.length === 0 ? (
                        <div className="flex-1 flex items-center justify-center">
                          <Ban className="w-4 h-4 text-[#A4ACA9]" />
                        </div>
                      ) : (
                        <div className="mt-1 space-y-0.5 overflow-hidden">
                          {calendarDayLeaves.map((lv) => {
                            const isGreen = lv.status === 'approved';
                            return (
                              <div
                                key={lv.id}
                                className={`rounded border px-1 py-0.5 text-[9px] sm:text-[10px] font-bold leading-tight truncate ${
                                  isGreen
                                    ? 'bg-[#D8F2E8] border-[#62B59E] text-[#1E6B53]'
                                    : 'bg-[#FFF0E0] border-[#F6B26B] text-[#B85000]'
                                }`}
                              >
                                {isGreen ? '🟢' : '🟠'} {lv.nickname}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {calendarNotice && (
                <BearAlertBox variant={calendarNotice.variant}>
                  <p className="font-semibold text-xs sm:text-sm">
                    {calendarNotice.message}
                  </p>
                </BearAlertBox>
              )}

              {canApproveLeave && pendingLeavesOnFocused.length > 0 && (
                <div className="rounded-2xl bg-[#FFF0E0] border-2 border-[#F6B26B] p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-[#9A4300]">
                      🟠 อนุมัติคำขอลาวันที่ {focusedDate} (
                      {pendingLeavesOnFocused.length} รายการ)
                    </span>
                    <span className="text-[11px] font-semibold text-[#7C5C4C]">
                      จิ้มเลือกวันสีส้มบนปฏิทินแล้วกดอนุมัติได้ทันที
                    </span>
                  </div>
                  <div className="space-y-2">
                    {pendingLeavesOnFocused.map((row) => {
                      const dates = getLeaveDatesList(row);
                      const isAutoLate = isAutoLateDeductionLeave(row);
                      const isMultiDay = !isAutoLate && dates.length > 1;
                      const singleActionKey = `${row.id}_${focusedDate}`;
                      const isBusy =
                        reviewingId === row.id ||
                        reviewingId === singleActionKey;

                      return (
                        <div
                          key={row.id}
                          className="rounded-xl bg-white border border-[#F6B26B] p-3 space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-[#5C3A21]">
                              {row.nickname} ·{' '}
                              {isAutoLate
                                ? '⏱️ มาสายเกิน 30 นาที (ตัดวันลา 1 วัน)'
                                : getLeaveTypeDisplayLabel(row.leaveType)}
                            </span>
                            {isMultiDay && (
                              <span className="font-bold text-[#B85000] tabular-nums">
                                ขอลา {dates.length} วัน ({dates.join(', ')})
                              </span>
                            )}
                          </div>
                          {row.reason &&
                            row.reason !==
                              getLeaveTypeDisplayLabel(row.leaveType) && (
                              <p className="text-[#5C3A21]">{row.reason}</p>
                            )}
                          {row.attachmentImage && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewPhoto(row.attachmentImage || '')
                              }
                              className="inline-flex items-center gap-1.5 text-xs font-bold text-[#287863] hover:underline"
                            >
                              <FileImage className="w-3.5 h-3.5" />
                              <span>ดูรูปใบรับรองแพทย์ / เอกสารแนบ</span>
                            </button>
                          )}
                          <div className="flex flex-wrap items-center gap-2">
                            {isMultiDay ? (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleAdminReviewSingleDate(
                                      row,
                                      focusedDate,
                                      'approved'
                                    )
                                  }
                                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#3B947C] text-white font-bold inline-flex items-center gap-1 hover:bg-[#2F7D68] disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>อนุมัติเฉพาะวันที่ {focusedDate}</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleAdminReview(row.id, 'approved')
                                  }
                                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#D8F2E8] border border-[#62B59E] text-[#1E6B53] font-bold inline-flex items-center gap-1 hover:bg-[#C4EAD9] disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>อนุมัติทั้งหมด ({dates.length} วัน)</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleAdminReviewSingleDate(
                                      row,
                                      focusedDate,
                                      'rejected'
                                    )
                                  }
                                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC] disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>ไม่อนุมัติเฉพาะวันนี้</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleAdminReview(row.id, 'rejected')
                                  }
                                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#EFAFB7] text-[#8F2835] font-bold inline-flex items-center gap-1 hover:bg-[#FCE8EB] disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>ไม่อนุมัติทั้งหมด</span>
                                </button>
                              </>
                            ) : (
                              <>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleAdminReview(row.id, 'approved')
                                  }
                                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#3B947C] text-white font-bold inline-flex items-center gap-1 hover:bg-[#2F7D68] disabled:opacity-50"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>
                                    {isAutoLate
                                      ? 'ยืนยันหักวันลา 1 วัน'
                                      : 'อนุมัติ (เปลี่ยนเป็นสีเขียว)'}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    void handleAdminReview(row.id, 'rejected')
                                  }
                                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC] disabled:opacity-50"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>
                                    {isAutoLate
                                      ? 'ยกเว้น (คืนวันลา)'
                                      : 'ไม่อนุมัติ'}
                                  </span>
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => requestDeleteLeaveRecord(row)}
                              className={`min-h-[38px] px-3 py-1.5 rounded-xl border font-bold inline-flex items-center gap-1 disabled:opacity-50 ${
                                isAutoLate
                                  ? 'bg-[#FEF6E0] border-[#F0D395] text-[#9A4300] hover:bg-[#FCEBBF]'
                                  : 'bg-white border-[#EFAFB7] text-[#8F2835] hover:bg-[#FCE8EB]'
                              }`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>
                                {isAutoLate ? 'เคลียร์บทลงโทษเข้าสาย' : 'ลบรายการนี้'}
                              </span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {canApproveLeave && otherLeavesOnFocused.length > 0 && (
                <div className="rounded-2xl bg-[#EEF9F4] border-2 border-[#B6E4D4] p-3.5 sm:p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs sm:text-sm font-bold text-[#287863]">
                      📋 รายการวันลา / บทลงโทษในวันที่ {focusedDate} (
                      {otherLeavesOnFocused.length} รายการ)
                    </span>
                    <span className="text-[11px] font-semibold text-[#7C5C4C]">
                      ผู้จัดการสามารถลบประวัติหรือเคลียร์บทลงโทษเข้าสายได้ทันที
                    </span>
                  </div>
                  <div className="space-y-2">
                    {otherLeavesOnFocused.map((row) => {
                      const isAutoLate = isAutoLateDeductionLeave(row);
                      const badge = getStatusBadge(row.status);
                      return (
                        <div
                          key={row.id}
                          className="rounded-xl bg-white border border-[#C1E8DA] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="space-y-0.5 min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#5C3A21]">
                              <span>
                                {row.nickname} ·{' '}
                                {isAutoLate
                                  ? '⏱️ มาสายเกิน 30 นาที (ตัดวันลา 1 วัน)'
                                  : getLeaveTypeDisplayLabel(row.leaveType)}
                              </span>
                              <span
                                className={`px-2 py-0.5 rounded-lg border text-[10px] font-bold ${badge.cls}`}
                              >
                                {badge.text}
                              </span>
                            </div>
                            <p className="text-[#7C5C4C]">{row.reason}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => requestDeleteLeaveRecord(row)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl border font-bold inline-flex items-center gap-1 shrink-0 ${
                              isAutoLate
                                ? 'bg-[#FEF6E0] border-[#F0D395] text-[#9A4300] hover:bg-[#FCEBBF]'
                                : 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]'
                            }`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>
                              {isAutoLate
                                ? 'เคลียร์บทลงโทษ (คืนวันลา)'
                                : 'ลบข้อมูลวันนี้'}
                            </span>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>

            {/* Self-Cancellation Banner for Own Orange (submitted) Leave */}
            {myPendingLeavesOnFocused.length > 0 && (
              <section className="rounded-2xl bg-[#FFF0E0] border-2 border-[#F6B26B] p-4 space-y-2.5">
                <div className="text-xs sm:text-sm font-bold text-[#9A4300]">
                  คุณมีคำขอลาที่รออนุมัติ (🟠) ในวันที่ {focusedDate}
                </div>
                {myPendingLeavesOnFocused.map((lv) => {
                  const key = `${lv.id}_${focusedDate}`;
                  return (
                    <div
                      key={lv.id}
                      className="flex flex-wrap items-center justify-between gap-2 bg-white/90 rounded-xl border border-[#F6B26B] px-3 py-2 text-xs"
                    >
                      <div className="text-[#5C3A21]">
                        <span className="font-bold">
                          {getLeaveTypeDisplayLabel(lv.leaveType)}
                        </span>
                        {lv.reason &&
                          lv.reason !== getLeaveTypeDisplayLabel(lv.leaveType) &&
                          ` · ${lv.reason}`}
                      </div>
                      <button
                        type="button"
                        disabled={cancelingKey === key}
                        onClick={() =>
                          void handleCancelOwnPendingDate(lv, focusedDate)
                        }
                        className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC] disabled:opacity-50"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>
                          {cancelingKey === key
                            ? 'กำลังยกเลิก...'
                            : 'ยกเลิกคำขอลาวันนี้'}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </section>
            )}

            {/* Auto-Substitution Summary Box Below Calendar */}
            <section className="rounded-2xl bg-[#EEF9F4] border-2 border-[#B6E4D4] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-bold text-[#287863]">
                  สรุปตารางแทนกะอัตโนมัติ (วัน{focusedRosterSummary.roster.dayNameTh}ที่{' '}
                  {focusedRosterSummary.targetDate})
                </span>
                <span className="text-[11px] font-bold text-[#5C3A21]">
                  {focusedRosterSummary.absentKeys.length > 0
                    ? `กรณี ${focusedRosterSummary.absentKeys
                        .map(getStaffDisplayName)
                        .join(', ')} ลาหยุด (${
                        focusedRosterSummary.sourceStatus === 'approved'
                          ? 'อนุมัติแล้ว'
                          : focusedRosterSummary.sourceStatus === 'submitted'
                          ? 'รออนุมัติ'
                          : 'กำลังเลือกวันลา'
                      })`
                    : 'ตารางกะปกติ'}
                </span>
              </div>

              {focusedRosterSummary.roster.substitutionNote && (
                <p className="text-[11px] font-semibold text-[#1F5A4F]">
                  {focusedRosterSummary.roster.substitutionNote}
                </p>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] text-[#5C3A21]">
                {focusedRosterSummary.roster.shiftA.length > 0 && (
                  <div className="rounded-xl bg-white px-2.5 py-1.5 border border-[#C1E8DA]">
                    <div className="font-bold text-[#287863]">
                      กะ A ({focusedRosterSummary.roster.shiftTimes.A})
                    </div>
                    <div className="font-semibold">
                      {formatStaffList(focusedRosterSummary.roster.shiftA)}
                    </div>
                  </div>
                )}
                {focusedRosterSummary.roster.shiftB.length > 0 && (
                  <div className="rounded-xl bg-white px-2.5 py-1.5 border border-[#C1E8DA]">
                    <div className="font-bold text-[#287863]">
                      กะ B ({focusedRosterSummary.roster.shiftTimes.B})
                    </div>
                    <div className="font-semibold">
                      {formatStaffList(focusedRosterSummary.roster.shiftB)}
                    </div>
                  </div>
                )}
                {(focusedRosterSummary.roster.dayOfWeek === 0 ||
                  focusedRosterSummary.roster.dayOfWeek === 6 ||
                  focusedRosterSummary.roster.shiftC.length > 0) && (
                  <div className="rounded-xl bg-white px-2.5 py-1.5 border border-[#C1E8DA]">
                    <div className="font-bold text-[#287863]">
                      กะ C ({focusedRosterSummary.roster.shiftTimes.C})
                    </div>
                    <div
                      className={`font-semibold ${
                        focusedRosterSummary.roster.shiftC.length === 0
                          ? 'text-[#7C5C4C]'
                          : ''
                      }`}
                    >
                      {focusedRosterSummary.roster.shiftC.length > 0
                        ? formatStaffList(focusedRosterSummary.roster.shiftC)
                        : 'กะ C ว่าง (ไม่มีคนเข้า)'}
                    </div>
                  </div>
                )}
                <div className="rounded-xl bg-white px-2.5 py-1.5 border border-[#C1E8DA]">
                  <div className="font-bold text-[#287863]">
                    กะ D ({focusedRosterSummary.roster.shiftTimes.D})
                  </div>
                  <div className="font-semibold">
                    {formatStaffList(focusedRosterSummary.roster.shiftD)}
                  </div>
                </div>
                <div className="rounded-xl bg-white px-2.5 py-1.5 border border-[#C1E8DA]">
                  <div className="font-bold text-[#287863]">วันหยุด</div>
                  <div className="font-semibold">
                    {focusedRosterSummary.roster.weeklyOffStaff.length > 0
                      ? formatStaffList(
                          focusedRosterSummary.roster.weeklyOffStaff
                        )
                      : '-'}
                  </div>
                </div>
                {focusedRosterSummary.roster.absentStaffKeys &&
                  focusedRosterSummary.roster.absentStaffKeys.length > 0 && (
                    <div className="rounded-xl bg-[#FDF2F3] px-2.5 py-1.5 border border-[#EFAFB7]">
                      <div className="font-bold text-[#A63343]">ลาหยุด</div>
                      <div className="font-semibold text-[#8F2835]">
                        {formatStaffList(
                          focusedRosterSummary.roster.absentStaffKeys
                        )}
                      </div>
                    </div>
                  )}
                <div className="rounded-xl bg-white px-2.5 py-1.5 border border-[#C1E8DA]">
                  <div className="font-bold text-[#287863]">ไนท์วอช</div>
                  <div className="font-semibold">
                    {getStaffDisplayName(
                      focusedRosterSummary.roster.nightWatch
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Leave Submission Form (Nannies & 1942 Only — hidden for managers) */}
            {!isManager && (
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl bg-[#F6FCF9] border-2 border-[#B6E4D4] p-4 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#5C3A21]">
                  วันที่เลือกขอลา ({selectedDates.length} วัน)
                </span>
                {selectedDates.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedDates([])}
                    className="text-xs font-bold text-[#8F2835] hover:underline"
                  >
                    ล้างวันที่เลือก
                  </button>
                )}
              </div>

              {selectedDates.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {selectedDates.map((d) => {
                    const dt = parseDateLocal(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => removeSelectedDateSafe(d)}
                        className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#D8F2E8] border border-[#3B947C] text-xs font-bold text-[#1E6B53] inline-flex items-center gap-1"
                      >
                        <span className="tabular-nums">
                          {dt.getDate()}/{dt.getMonth() + 1}
                        </span>
                        <X className="w-3.5 h-3.5" />
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <span className="block text-sm font-bold text-[#5C3A21] mb-2">
                  เลือกประเภทการลา (4 ประเภท)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {LEAVE_TYPE_OPTIONS.map((opt) => {
                    const active = leaveType === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setLeaveType(opt.id)}
                        className={`min-h-[48px] rounded-2xl border-2 px-3.5 py-2 text-left text-xs sm:text-sm font-bold transition-all active:scale-[0.98] ${
                          active
                            ? 'bg-[#D8F2E8] border-[#3B947C] text-[#5C3A21]'
                            : 'bg-white border-[#C1E8DA] text-[#7C5C4C] hover:border-[#3B947C]/50'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {leaveType === 'sick_cert' && (
                <div className="rounded-2xl bg-white border border-[#8FD0B9] px-3.5 py-2.5 text-xs font-semibold text-[#287863]">
                  🏥 ไม่ต้องแนบรูปในระบบ (นำใบรับรองแพทย์ตัวจริงไปส่งที่ออฟฟิศภายหลัง)
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || selectedDates.length === 0}
                className="w-full min-h-[52px] rounded-2xl bg-[#3B947C] text-white font-bold text-base px-6 py-3 flex items-center justify-center gap-2 shadow-sm hover:bg-[#2F7D68] active:scale-[0.98] transition-all disabled:opacity-50"
              >
                <BearPawIcon className="w-5 h-5" />
                <span>
                  {submitting
                    ? 'กำลังส่งคำขอ...'
                    : `ส่งคำขอแจ้งลางาน (${selectedDates.length} วัน)`}
                </span>
                <Send className="w-4 h-4" />
              </button>
            </form>
            )}

            {/* Manager / 1942 Quick Pending Approvals Box */}
            {canApproveLeave && pendingApprovals.length > 0 && (
              <section className="rounded-2xl bg-[#FFF0E0] border-2 border-[#F6B26B] p-4 space-y-3">
                <div className="text-sm font-bold text-[#9A4300]">
                  รายการรออนุมัติ (อนุมัติวันลาพนักงาน — {pendingApprovals.length} รายการ)
                </div>
                <div className="space-y-2.5">
                  {pendingApprovals.map((row) => (
                    <div
                      key={row.id}
                      className="rounded-xl bg-white border border-[#F6B26B] p-3 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#5C3A21]">
                          {row.nickname} ·{' '}
                          {isAutoLateDeductionLeave(row)
                            ? '⏱️ มาสายเกิน 30 นาที (ตัดวันลา 1 วัน)'
                            : getLeaveTypeDisplayLabel(row.leaveType)}
                        </span>
                        <span className="font-bold text-[#B85000] tabular-nums">
                          {getLeaveDatesList(row).join(', ')}
                        </span>
                      </div>
                      {row.reason &&
                        row.reason !== getLeaveTypeDisplayLabel(row.leaveType) && (
                          <p className="text-[#5C3A21]">{row.reason}</p>
                        )}
                      {row.attachmentImage && (
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(row.attachmentImage || '')}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#287863] hover:underline"
                        >
                          <FileImage className="w-3.5 h-3.5" />
                          <span>ดูรูปใบรับรองแพทย์ / เอกสารแนบ</span>
                        </button>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={reviewingId === row.id}
                          onClick={() =>
                            void handleAdminReview(row.id, 'approved')
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#3B947C] text-white font-bold inline-flex items-center gap-1 hover:bg-[#2F7D68] disabled:opacity-50"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>
                            {isAutoLateDeductionLeave(row)
                              ? 'ยืนยันหักวันลา 1 วัน'
                              : 'อนุมัติ (เปลี่ยนเป็นสีเขียว)'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === row.id}
                          onClick={() =>
                            void handleAdminReview(row.id, 'rejected')
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC] disabled:opacity-50"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>
                            {isAutoLateDeductionLeave(row)
                              ? 'ยกเว้น (คืนวันลา)'
                              : 'ไม่อนุมัติ'}
                          </span>
                        </button>
                        <button
                          type="button"
                          disabled={reviewingId === row.id}
                          onClick={() => requestDeleteLeaveRecord(row)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl border font-bold inline-flex items-center gap-1 disabled:opacity-50 ${
                            isAutoLateDeductionLeave(row)
                              ? 'bg-[#FEF6E0] border-[#F0D395] text-[#9A4300] hover:bg-[#FCEBBF]'
                              : 'bg-white border-[#EFAFB7] text-[#8F2835] hover:bg-[#FCE8EB]'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>
                            {isAutoLateDeductionLeave(row)
                              ? 'เคลียร์บทลงโทษเข้าสาย'
                              : 'ลบรายการ'}
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
            {isManager && pendingApprovals.length === 0 && (
              <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] px-4 py-3 text-xs font-semibold text-[#287863] text-center">
                ขณะนี้ไม่มีคำขอแจ้งลางานพนักงานที่รออนุมัติ
              </div>
            )}
            {canApproveLeave && pendingForgotTapRecords.length > 0 && (
              <div className="rounded-2xl bg-[#FFF3E8] border-2 border-[#EAB865] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#9A4300]">
                  🆘 มีรายการ [ลืมกดลงเวลา (ชดเชย +15 นาที)] จากหน้าเข้า-ออกงาน รอผู้จัดการตรวจสอบ {pendingForgotTapRecords.length} รายการ
                </span>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#D98A36] hover:bg-[#B87124] text-white font-bold cursor-pointer"
                >
                  ไปตรวจรับรองเวลา ({pendingForgotTapRecords.length})
                </button>
              </div>
            )}
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-4">
            {/* Forgot-Tap Attendance Approval Queue */}
            {(canApproveLeave || forgotTapRecords.length > 0) && (
              <section className="rounded-2xl bg-[#FFFDF8] border-2 border-[#EAB865] p-3.5 sm:p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-[#5C3A21]">
                      🆘 รายการ [ลืมกดลงเวลา (ชดเชย +15 นาที)] จากหน้าเข้า-ออกงาน
                    </h2>
                    <p className="text-[11px] text-[#7C5C4C]">
                      {canApproveLeave
                        ? 'ผู้จัดการสามารถปรับเวลาจริง (ถ้าต้องการ) แล้วกด ✅ อนุมัติรับรองเวลา หรือ ❌ ไม่อนุมัติ (ตัดวันลา 1 วัน)'
                        : 'สถานะคำขอยืนยันเวลาแบบ [ลืมกดลงเวลา (ชดเชย +15 นาที)] ของคุณ'}
                    </p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-xl border text-[11px] font-bold ${
                      pendingForgotTapRecords.length > 0
                        ? 'bg-[#FFF0E0] border-[#F6B26B] text-[#B85000]'
                        : 'bg-[#EEF9F4] border-[#B6E4D4] text-[#287863]'
                    }`}
                  >
                    {pendingForgotTapRecords.length > 0
                      ? `รออนุมัติ ${pendingForgotTapRecords.length} รายการ`
                      : `ทั้งหมด ${forgotTapRecords.length} รายการ`}
                  </span>
                </div>

                {forgotTapRecords.length === 0 ? (
                  <p className="text-xs text-[#7C5C4C] py-2 text-center">
                    ยังไม่มีรายการ [ลืมกดลงเวลา (ชดเชย +15 นาที)]
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {forgotTapRecords.map((rec) => {
                      const st = rec.approvalStatus || 'pending';
                      const isPending = st === 'pending';
                      const isBusy = reviewingAttendanceId === rec.id;
                      const timeValue =
                        forgotTimeDrafts[rec.id] ??
                        getForgotDefaultTimeStr(rec);

                      return (
                        <div
                          key={rec.id}
                          className={`rounded-2xl border p-3.5 space-y-2.5 text-xs ${
                            isPending
                              ? 'bg-white border-[#F6B26B] shadow-xs'
                              : st === 'approved'
                              ? 'bg-[#F8FEFB] border-[#B6E4D4]'
                              : 'bg-[#FFF8F9] border-[#EFAFB7]'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5 font-bold text-[#5C3A21]">
                              <span className="text-sm">{rec.nickname}</span>
                              <span className="px-2 py-0.5 rounded-lg bg-[#E3F3EE] border border-[#B6E4D4] text-[#1F5A4F]">
                                {getForgotActionLabel(rec.actionType)}
                              </span>
                              <span className="px-2 py-0.5 rounded-lg bg-[#FFF0E0] border border-[#F6B26B] text-[#B85000]">
                                [ลืมกดลงเวลา (ชดเชย +15 นาที)]
                              </span>
                            </div>
                            <span
                              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${
                                st === 'approved'
                                  ? 'bg-[#D8F2E8] border-[#62B59E] text-[#1E6B53]'
                                  : st === 'rejected'
                                  ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                                  : 'bg-[#FFF0E0] border-[#F6B26B] text-[#B85000]'
                              }`}
                            >
                              {st === 'approved'
                                ? '✅ อนุมัติรับรองเวลาแล้ว'
                                : st === 'rejected'
                                ? '❌ ไม่อนุมัติ (ตัดวันลา 1 วัน)'
                                : '⏳ รออนุมัติ'}
                            </span>
                          </div>

                          <div className="text-[#7C5C4C] space-y-0.5 tabular-nums">
                            <div>
                              เวลาที่กดจริง (เซิร์ฟเวอร์):{' '}
                              <span className="font-semibold text-[#5C3A21]">
                                {formatThaiDateTime(rec.createdAt)}
                              </span>
                            </div>
                            {rec.shiftLabel && (
                              <div>กะงาน: {rec.shiftLabel}</div>
                            )}
                            {rec.adjustedTimeStr && (
                              <div className="font-bold text-[#1E6B53]">
                                🕒 เวลาที่ผู้จัดการปรับรับรอง: {rec.adjustedTimeStr} น.
                              </div>
                            )}
                          </div>

                          {canApproveLeave && isPending && (
                            <div className="pt-2 border-t border-[#F2E4D8] flex flex-wrap items-center gap-2">
                              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-[#5C3A21] bg-[#FFF9F2] border border-[#EAD5C3] rounded-xl px-2.5 py-1.5">
                                <Clock className="w-3.5 h-3.5 text-[#D98A36]" />
                                <span>ปรับเวลาจริง:</span>
                                <input
                                  type="time"
                                  value={timeValue}
                                  onChange={(e) =>
                                    setForgotTimeDrafts((prev) => ({
                                      ...prev,
                                      [rec.id]: e.target.value,
                                    }))
                                  }
                                  className="rounded-lg border border-[#D8BFA9] bg-white px-2 py-0.5 text-xs font-bold text-[#4A2E20] tabular-nums"
                                />
                              </label>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleApproveForgotTap(rec)}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#3B947C] text-white font-bold inline-flex items-center gap-1 hover:bg-[#2F7D68] disabled:opacity-50 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>
                                  {isBusy ? 'กำลังบันทึก...' : '✅ อนุมัติรับรองเวลา'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => requestRejectForgotTap(rec)}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC] disabled:opacity-50 cursor-pointer"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>❌ ไม่อนุมัติ (ตัดวันลา)</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {canApproveLeave && leaves.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-3">
                <span className="text-xs font-bold text-[#5C3A21]">
                  จัดการประวัติวันลาและบทลงโทษ ({leaves.length} รายการ)
                </span>
                <button
                  type="button"
                  onClick={requestClearAllLeaves}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1.5 hover:bg-[#FAD6DC]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>ล้างประวัติวันลาและบทลงโทษทั้งหมด</span>
                </button>
              </div>
            )}
            {loadingList ? (
              <p className="py-8 text-center text-xs text-[#7C5C4C]">
                กำลังโหลดประวัติคำขอลา...
              </p>
            ) : leaves.length === 0 ? (
              <p className="py-8 text-center text-xs text-[#7C5C4C]">
                ยังไม่มีประวัติการแจ้งลางาน
              </p>
            ) : (
              leaves.map((row) => {
                const badge = getStatusBadge(row.status);
                const dates = getLeaveDatesList(row);
                const isAutoLate = isAutoLateDeductionLeave(row);
                const isOwnPending =
                  row.status === 'submitted' &&
                  !isAutoLate &&
                  effectiveRequesterKey &&
                  resolveLeaveStaffKey(row) === effectiveRequesterKey;

                return (
                  <div
                    key={row.id}
                    className={`rounded-2xl bg-white border p-4 space-y-2.5 ${
                      isAutoLate ? 'border-[#EFAFB7]' : 'border-[#C1E8DA]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-bold text-sm text-[#5C3A21]">
                        {row.nickname} ·{' '}
                        <span
                          className={
                            isAutoLate ? 'text-[#8F2835]' : 'text-[#287863]'
                          }
                        >
                          {isAutoLate
                            ? '⏱️ มาสายเกิน 30 นาที (ตัดวันลาอัตโนมัติ 1 วัน)'
                            : getLeaveTypeDisplayLabel(row.leaveType)}
                        </span>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${badge.cls}`}
                      >
                        {badge.text}
                      </span>
                    </div>

                    <div className="text-xs text-[#7C5C4C] tabular-nums">
                      วันที่ ({dates.length} วัน): {dates.join(', ')} · ส่งเมื่อ{' '}
                      {formatThaiDateTime(row.createdAt)}
                    </div>

                    {row.reason &&
                      row.reason !== getLeaveTypeDisplayLabel(row.leaveType) && (
                        <p className="text-xs sm:text-sm text-[#5C3A21] bg-[#EEF9F4] rounded-xl px-3 py-2 border border-[#D5EFE5]">
                          {row.reason}
                        </p>
                      )}

                    {row.attachmentImage && (
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(row.attachmentImage || '')}
                        className="inline-flex items-center gap-2 text-xs font-bold text-[#287863] hover:underline"
                      >
                        <FileImage className="w-4 h-4" />
                        <span>ดูรูปใบรับรองแพทย์ / เอกสารแนบ</span>
                      </button>
                    )}

                    {isOwnPending && (
                      <div className="pt-1">
                        <button
                          type="button"
                          disabled={cancelingKey === `${row.id}_all`}
                          onClick={() =>
                            setConfirmAction({
                              title: 'ยืนยันยกเลิกคำขอลาของฉัน',
                              description: `ต้องการยกเลิกคำขอ "${getLeaveTypeDisplayLabel(
                                row.leaveType
                              )}" วันที่ ${dates.join(', ')} และคืนโควตาวันลาใช่หรือไม่?`,
                              confirmLabel: 'ยืนยันยกเลิกวันลา',
                              tone: 'warning',
                              onConfirm: async () => {
                                setCancelingKey(`${row.id}_all`);
                                try {
                                  await cancelOwnStaffLeaveDate({ leave: row });
                                  await loadLeaveData();
                                  setInfoMsg('ยกเลิกคำขอลาและคืนโควตาแล้ว');
                                } finally {
                                  setCancelingKey('');
                                }
                              },
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ยกเลิกคำขอลาของฉัน</span>
                        </button>
                      </div>
                    )}

                    {canApproveLeave && (
                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#D5EFE5]">
                        {row.status === 'submitted' && (
                          <>
                            <button
                              type="button"
                              disabled={reviewingId === row.id}
                              onClick={() =>
                                void handleAdminReview(row.id, 'approved')
                              }
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#3B947C] text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-[#2F7D68] disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>อนุมัติ (ปรับเวรอัตโนมัติ)</span>
                            </button>
                            <button
                              type="button"
                              disabled={reviewingId === row.id}
                              onClick={() =>
                                void handleAdminReview(row.id, 'rejected')
                              }
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC] disabled:opacity-50"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>ไม่อนุมัติ</span>
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => requestDeleteLeaveRecord(row)}
                          className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1 ${
                            isAutoLate
                              ? 'bg-[#FEF6E0] border-[#F0D395] text-[#9A4300] hover:bg-[#FCEBBF]'
                              : 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]'
                          }`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>
                            {isAutoLate
                              ? 'เคลียร์บทลงโทษเข้าสาย (คืนวันลา)'
                              : 'ลบรายการนี้'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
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
            className="relative max-w-lg w-full bg-white rounded-3xl p-3 border-2 border-[#B6E4D4] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPhoto('')}
              aria-label="ปิดภาพ"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/90 text-[#5C3A21] border border-[#B6E4D4] flex items-center justify-center shadow-xs"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewPhoto}
              alt="เอกสารประกอบการลา"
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
