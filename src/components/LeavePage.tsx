import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  FileImage,
  History,
  Lock,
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
  recordAutoLateLeaveDeduction,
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
  compressImageFile,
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
  const [reason, setReason] = useState('');
  const [attachmentImage, setAttachmentImage] = useState('');
  const [willSubmitCertAtOffice, setWillSubmitCertAtOffice] = useState(true);
  const [compressingImg, setCompressingImg] = useState(false);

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
      120,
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
  }, [subsReady, todayStr, lateCheckBucket, rosterMode, leaves, attendanceHistory]);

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

    const roster = computeRosterForDate({
      dateStr: targetDate,
      rosterMode,
      absentStaffKeys: absentKeys,
    });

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

  const lockedMorningDatesInMonth = useMemo(() => {
    if (isManager || !effectiveRequesterKey) return [];
    const items: {
      dateStr: string;
      dayNum: number;
      weeklyOff: boolean;
      lockInfo: SmartShiftLockInfo;
    }[] = [];
    for (const dateStr of monthCells) {
      if (!dateStr) continue;
      const lockInfo = getSmartShiftLockForDate({
        dateStr,
        myStaffKey: effectiveRequesterKey,
        allLeaves: leaves,
        selectedDates,
      });
      if (!lockInfo || lockInfo.lockReasonType === 'night_watch') continue;
      items.push({
        dateStr,
        dayNum: Number(dateStr.split('-')[2]),
        weeklyOff: isWeeklyOffDay(effectiveRequesterKey, dateStr),
        lockInfo,
      });
    }
    return items;
  }, [isManager, effectiveRequesterKey, monthCells, leaves, selectedDates]);

  const removeSelectedDateSafe = (dateStr: string) => {
    setSelectedDates((prev) => {
      const next = prev.filter((d) => d !== dateStr);
      return next.filter(
        (d) =>
          !getSmartShiftLockForDate({
            dateStr: d,
            myStaffKey: effectiveRequesterKey,
            allLeaves: leaves,
            selectedDates: next,
          })
      );
    });
  };

  const handleCellClick = (dateStr: string) => {
    setFocusedDate(dateStr);
    setErrorMsg('');
    setInfoMsg('');
    setCalendarNotice(null);

    if (isManager) return;

    const smartLock = getSmartShiftLockForDate({
      dateStr,
      myStaffKey: effectiveRequesterKey,
      allLeaves: leaves,
      selectedDates,
    });
    const weeklyOff = isWeeklyOffDay(effectiveRequesterKey, dateStr);

    if (weeklyOff) {
      if (smartLock) {
        const statusLabel =
          smartLock.leaveStatus === 'approved' ? 'อนุมัติแล้ว' : 'รออนุมัติ';
        const msg =
          smartLock.customMessage ||
          `⚠️ แจ้งเตือนติดแทนกะเช้า: ${smartLock.absentNickname} ได้ระบุขอลาหยุดในวันที่ ${dateStr} (${statusLabel}) โดยตารางแทนกะกำหนดให้คุณเข้าแทน ${smartLock.shiftLabel} ค่ะ (และวันดังกล่าวตรงกับวันหยุดประจำสัปดาห์ของคุณอยู่แล้ว)`;
        setErrorMsg(msg);
        setCalendarNotice({ variant: 'warning', message: msg });
      } else {
        const msg = `วันที่ ${dateStr} เป็นวันหยุดประจำสัปดาห์ของคุณอยู่แล้ว ไม่ต้องขอลาค่ะ (วันอื่นที่ยังไม่มีผู้ขอลาสามารถเลือกได้ตามปกติ)`;
        setInfoMsg(msg);
        setCalendarNotice({ variant: 'info', message: msg });
      }
      return;
    }

    if (smartLock) {
      const statusLabel =
        smartLock.leaveStatus === 'approved' ? 'อนุมัติแล้ว' : 'รออนุมัติ';
      const msg =
        smartLock.customMessage ||
        `⚠️ แจ้งเตือน: ${smartLock.absentNickname} ได้ระบุขอลาหยุดในวันที่ ${dateStr} (${statusLabel}) แล้ว คุณต้องเข้าแทน ${smartLock.shiftLabel} จึงไม่สามารถขอลาตรงกันได้ค่ะ (วันที่ยังไม่มีผู้ขอลาสามารถเลือกได้ตามปกติ)`;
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
    }
  };

  const handleAttachmentChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingImg(true);
    setErrorMsg('');
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 800,
        quality: 0.75,
      });
      setAttachmentImage(compressed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปเอกสารได้'
      );
    } finally {
      setCompressingImg(false);
      e.target.value = '';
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

    if (selectedDates.length === 0) {
      setErrorMsg('กรุณาจิ้มเลือกวันที่ต้องการลาบนปฏิทินอย่างน้อย 1 วัน');
      return;
    }

    const conflictedEntries = selectedDates
      .map((d) => ({
        dateStr: d,
        lock: getSmartShiftLockForDate({
          dateStr: d,
          myStaffKey: effectiveRequesterKey,
          allLeaves: leaves,
          selectedDates,
        }),
      }))
      .filter(
        (item): item is { dateStr: string; lock: SmartShiftLockInfo } =>
          Boolean(item.lock)
      );

    if (conflictedEntries.length > 0) {
      const lockedSet = new Set(conflictedEntries.map((c) => c.dateStr));
      setSelectedDates((prev) => prev.filter((d) => !lockedSet.has(d)));
      const detail = conflictedEntries
        .map((c) => `${c.dateStr} (${c.lock.absentNickname} ขอลาแล้ว)`)
        .join(', ');
      const msg = `⚠️ ไม่สามารถส่งคำขอลาได้ เนื่องจากมีผู้ขอลาตรงกับวันแทนกะเช้าของคุณแล้ว: ${detail} กรุณาเลือกวันอื่นที่ยังไม่มีผู้ขอลาค่ะ`;
      setErrorMsg(msg);
      setCalendarNotice({ variant: 'warning', message: msg });
      return;
    }

    if (selectedDates.length > myQuotaRemaining) {
      setErrorMsg(
        `จำนวนวันที่เลือก (${selectedDates.length} วัน) เกินโควตาคงเหลือ (${myQuotaRemaining} วัน)`
      );
      return;
    }

    if (
      leaveType === 'sick_cert' &&
      !willSubmitCertAtOffice &&
      !attachmentImage
    ) {
      setErrorMsg(
        'กรุณาติ๊กยืนยันว่าจะนำใบรับรองแพทย์ส่งที่ออฟฟิศภายหลัง หรือแนบรูปใบรับรองแพทย์ค่ะ'
      );
      return;
    }

    if (!reason.trim()) {
      setErrorMsg('กรุณาระบุเหตุผลการลา');
      return;
    }

    const sortedDates = [...selectedDates].sort();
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

      const trimmedReason = reason.trim();
      const finalReason =
        leaveType === 'sick_cert' &&
        !attachmentImage &&
        willSubmitCertAtOffice &&
        !trimmedReason.includes('ออฟฟิศ') &&
        !trimmedReason.includes('ออฟฟิต')
          ? `${trimmedReason} [นำใบรับรองแพทย์ส่งที่ออฟฟิศภายหลัง]`
          : trimmedReason;

      await submitStaffLeave({
        user: submitUser,
        staffKey: effectiveRequesterKey || '',
        requestType: 'leave',
        leaveType,
        leaveDate: sortedDates[0],
        endDate: sortedDates[sortedDates.length - 1],
        selectedDates: sortedDates,
        attachmentImage: leaveType === 'sick_cert' ? attachmentImage : '',
        reason: finalReason,
      });

      await loadLeaveData();
      setSelectedDates([]);
      setReason('');
      setAttachmentImage('');
      setWillSubmitCertAtOffice(true);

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
                  ? 'ตรวจสอบโควตาวันลา ตารางแทนกะอัตโนมัติ และอนุมัติ/ไม่อนุมัติคำขอลาพนักงาน'
                  : `ล็อกวันหยุดประจำสัปดาห์ + ล็อกกะเช้าแทนกะอัตโนมัติ (โควตา ${ANNUAL_LEAVE_QUOTA} วัน/ปี)`}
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
              ประวัติ &amp; อนุมัติ ({pendingApprovals.length > 0 ? `รอ ${pendingApprovals.length}` : leaves.length})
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
                          เหลือ {rem}/{ANNUAL_LEAVE_QUOTA} วัน
                        </div>
                        <div className="text-[10px] text-[#7C5C4C] tabular-nums">
                          ใช้ไป {breakdown.totalUsed} วัน
                          {breakdown.autoLateDays > 0
                            ? ` (สาย>30น. ${breakdown.autoLateDays})`
                            : breakdown.pendingDays > 0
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
                  * วันหยุดประจำสัปดาห์ (🔒 หยุด) และวันหยุดชดเชย OT ไม่หักโควตา {ANNUAL_LEAVE_QUOTA} วัน/ปี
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

              {/* 2-Color Status Legend */}
              <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[#5C3A21] bg-[#EEF9F4] rounded-xl px-3 py-2 border border-[#D5EFE5]">
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-3 rounded-sm bg-[#F6B26B] border border-[#D97706] inline-block" />
                  🟠 รออนุมัติ
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-3 rounded-sm bg-[#62B59E] border border-[#287863] inline-block" />
                  🟢 อนุมัติแล้ว
                </span>
                <span className="inline-flex items-center gap-1">
                  <span className="w-3 h-3 rounded-sm bg-[#D5DCD9] border border-[#9AA6A1] inline-block" />
                  🔒 วันหยุด/ติดแทนกะเช้า
                </span>
              </div>

              {!isManager && lockedMorningDatesInMonth.length > 0 && (
                <div className="rounded-2xl bg-[#FEF6E0] border-2 border-[#F0D395] px-3.5 py-3 text-xs text-[#6B4416] space-y-1">
                  <div className="flex items-center gap-1.5 font-bold text-[#9A4300]">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      แจ้งเตือนติดแทนกะเช้า ({THAI_MONTHS[calMonth.month]}{' '}
                      {calMonth.year + 543})
                    </span>
                  </div>
                  <p className="leading-relaxed">
                    มีเพื่อนร่วมงานระบุขอลาหยุดแล้วในวันที่{' '}
                    <span className="font-bold">
                      {lockedMorningDatesInMonth
                        .map(
                          (item) =>
                            `${item.dayNum} (${item.lockInfo.absentNickname}${
                              item.weeklyOff ? ' · ตรงวันหยุดคุณ' : ''
                            })`
                        )
                        .join(', ')}
                    </span>{' '}
                    คุณต้องเข้าแทนกะเช้าจึงไม่สามารถเลือกวันลาตรงกันได้
                    (วันอื่นที่ยังไม่มีผู้ขอลาสามารถเลือกวันลาได้ตามปกติค่ะ)
                  </p>
                </div>
              )}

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
                  const smartLock = getSmartShiftLockForDate({
                    dateStr,
                    myStaffKey: effectiveRequesterKey,
                    allLeaves: leaves,
                    selectedDates,
                  });
                  const dayLeaves = activeTeamLeaves.filter((lv) =>
                    isDateInLeaveRange(dateStr, lv)
                  );
                  const hasPendingOnDay = dayLeaves.some(
                    (lv) => lv.status === 'submitted'
                  );
                  const isSelected = selectedDates.includes(dateStr);
                  const isFocused = focusedDate === dateStr;
                  const isToday = dateStr === todayStr;

                  let cellBg = 'bg-[#FBFEFD] border-[#C1E8DA] hover:border-[#3B947C]';
                  if (canApproveLeave && hasPendingOnDay) {
                    cellBg =
                      'bg-[#FFFDF9] border-[#F6B26B] hover:border-[#D97706]';
                  }
                  if (weeklyOff || smartLock) {
                    cellBg = 'bg-[#ECEFED] border-[#CFD6D3] text-[#6E7774]';
                  }
                  if (isSelected) {
                    cellBg = 'bg-[#D8F2E8] border-[#287863] ring-2 ring-[#3B947C]/40';
                  }

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => handleCellClick(dateStr)}
                      className={`min-h-[72px] sm:min-h-[82px] rounded-xl border p-1 sm:p-1.5 flex flex-col items-stretch justify-start text-left transition-all ${cellBg} ${
                        isFocused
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
                              : 'text-[#5C3A21]'
                          }`}
                        >
                          {dayNum}
                        </span>
                        {(weeklyOff || smartLock) && (
                          <Lock className="w-3 h-3 text-[#6E7774] shrink-0" />
                        )}
                      </div>

                      <div className="mt-1 space-y-0.5 overflow-hidden">
                        {weeklyOff && (
                          <div className="rounded px-1 py-0.5 bg-[#DCE2DF] text-[#535C58] text-[9px] sm:text-[10px] font-bold leading-tight truncate">
                            🔒 หยุด
                          </div>
                        )}
                        {weeklyOff && smartLock && (
                          <div className="rounded px-1 py-0.5 bg-[#FEF6E0] border border-[#F0D395] text-[#8A4600] text-[9px] font-bold leading-tight">
                            ⚠️ แทนกะเช้า ({smartLock.absentNickname})
                          </div>
                        )}
                        {!weeklyOff && smartLock && (
                          <div className="rounded px-1 py-0.5 bg-[#FEF6E0] border border-[#F0D395] text-[#8A4600] text-[9px] font-bold leading-tight">
                            {smartLock.lockReasonType === 'night_watch'
                              ? '🌙 มีเวรไนท์วอช'
                              : smartLock.lockReasonType === 'thursday_d'
                              ? '🔒 กะ D (คนเดียว)'
                              : `🔒 ติดแทนกะเช้า (${smartLock.absentNickname})`}
                          </div>
                        )}
                        {dayLeaves.map((lv) => {
                          const isGreen = lv.status === 'approved';
                          const isAutoLate = isAutoLateDeductionLeave(lv);
                          return (
                            <div
                              key={lv.id}
                              className={`rounded border px-1 py-0.5 text-[9px] sm:text-[10px] font-bold leading-tight truncate ${
                                isGreen
                                  ? 'bg-[#D8F2E8] border-[#62B59E] text-[#1E6B53]'
                                  : isAutoLate
                                  ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                                  : 'bg-[#FFF0E0] border-[#F6B26B] text-[#B85000]'
                              }`}
                            >
                              {isAutoLate ? '⏱️' : isGreen ? '🟢' : '🟠'} {lv.nickname}
                              {isAutoLate
                                ? ' (สาย>30น.)'
                                : lv.leaveType === 'ot_holiday'
                                ? ' (OT)'
                                : ''}
                            </div>
                          );
                        })}
                      </div>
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
                          <p className="text-[#5C3A21]">{row.reason}</p>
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
                        </span>{' '}
                        · {lv.reason}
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
                {focusedRosterSummary.roster.shiftC.length > 0 && (
                  <div className="rounded-xl bg-white px-2.5 py-1.5 border border-[#C1E8DA]">
                    <div className="font-bold text-[#287863]">
                      กะ C ({focusedRosterSummary.roster.shiftTimes.C})
                    </div>
                    <div className="font-semibold">
                      {formatStaffList(focusedRosterSummary.roster.shiftC)}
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
                    {formatStaffList(focusedRosterSummary.roster.off)}
                  </div>
                </div>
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

              {selectedDates.length === 0 ? (
                <div className="rounded-xl bg-white border border-dashed border-[#8FD0B9] px-3 py-2.5 text-xs text-[#7C5C4C]">
                  ยังไม่ได้เลือกวัน — กรุณาจิ้มเลือกวันบนปฏิทินด้านบน (เลือกได้ทุกวันยกเว้นวันหยุดประจำสัปดาห์ หรือวันที่มีเพื่อนขอลาแล้วและคุณติดแทนกะเช้า)
                </div>
              ) : (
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
                <div className="space-y-2.5">
                  <span className="block text-sm font-bold text-[#5C3A21]">
                    หลักฐานใบรับรองแพทย์ (ติ๊กยืนยันเพื่อส่งภายหลังได้เลย)
                  </span>

                  <label className="flex items-start gap-2.5 rounded-2xl bg-white border-2 border-[#8FD0B9] px-3.5 py-3 cursor-pointer hover:bg-[#EEF9F4] transition-colors">
                    <input
                      type="checkbox"
                      checked={willSubmitCertAtOffice}
                      onChange={(e) => setWillSubmitCertAtOffice(e.target.checked)}
                      className="mt-0.5 w-4 h-4 rounded accent-[#3B947C] shrink-0"
                    />
                    <span className="text-xs sm:text-sm font-bold text-[#287863] leading-snug">
                      จะนำใบรับรองแพทย์ตัวจริงไปส่งที่ออฟฟิศภายหลัง (ไม่ต้องแนบรูปตอนนี้)
                    </span>
                  </label>

                  {attachmentImage ? (
                    <div className="flex items-center gap-3 rounded-2xl bg-white border border-[#B6E4D4] p-3">
                      <button
                        type="button"
                        onClick={() => setPreviewPhoto(attachmentImage)}
                        className="w-16 h-16 rounded-xl overflow-hidden border border-[#B6E4D4] shrink-0"
                      >
                        <img
                          src={attachmentImage}
                          alt="ใบรับรองแพทย์"
                          className="w-full h-full object-cover"
                        />
                      </button>
                      <div className="min-w-0 flex-1 text-xs text-[#5C3A21]">
                        <div className="font-bold">แนบรูปใบรับรองแพทย์แล้ว</div>
                        <div className="text-[#7C5C4C]">กดที่รูปเพื่อดูภาพขยาย</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAttachmentImage('')}
                        className="min-h-[38px] px-3 rounded-xl bg-white border border-[#EFAFB7] text-xs font-bold text-[#8F2835] flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>ลบ</span>
                      </button>
                    </div>
                  ) : (
                    <label className="min-h-[44px] rounded-2xl bg-white border border-dashed border-[#B6E4D4] px-4 py-2 flex items-center justify-center gap-2 text-xs font-bold text-[#7C5C4C] cursor-pointer hover:bg-[#D8F2E8] hover:text-[#287863] transition-colors">
                      <FileImage className="w-4 h-4" />
                      <span>
                        {compressingImg
                          ? 'กำลังย่อขนาดรูปภาพ...'
                          : 'แนบรูปใบรับรองแพทย์เพิ่มเติม (ไม่บังคับ)'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleAttachmentChange}
                        className="hidden"
                      />
                    </label>
                  )}
                </div>
              )}

              <div>
                <label
                  htmlFor="leave-reason"
                  className="block text-sm font-bold text-[#5C3A21] mb-1.5"
                >
                  เหตุผลการลา *
                </label>
                <textarea
                  id="leave-reason"
                  rows={2}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="ระบุเหตุผลการลาให้หัวหน้าและทีมรับทราบ..."
                  className="w-full rounded-2xl bg-white border-2 border-[#C1E8DA] px-4 py-2.5 text-sm text-[#5C3A21] placeholder:text-[#8DA79D] focus:outline-none focus:border-[#3B947C]"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting || compressingImg || selectedDates.length === 0}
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
                      <p className="text-[#5C3A21]">{row.reason}</p>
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
          </div>
        )}

        {activeTab === 'history' && (
          <div className="space-y-3">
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

                    <p className="text-xs sm:text-sm text-[#5C3A21] bg-[#EEF9F4] rounded-xl px-3 py-2 border border-[#D5EFE5]">
                      {row.reason}
                    </p>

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
