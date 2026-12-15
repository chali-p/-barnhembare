import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  Car,
  CheckCircle2,
  Clock,
  Edit3,
  Lock,
  LogIn,
  LogOut,
  Moon,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Unlock,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  DEFAULT_DRIVER_STATUS,
  DEFAULT_ROSTER_MODE,
  clearAllOtLogs,
  clearAllOtRedemptions,
  clearAllStaffAttendance,
  deleteOtLogByAdmin,
  deleteOtRedemption,
  deleteStaffAttendance,
  deleteStaffLeaveRecord,
  recordAutoLateLeaveDeduction,
  reviewOtRedemption,
  saveRosterMode,
  startDriverSession,
  stopDriverSession,
  submitStaffAttendance,
  subscribeAllStaffLeaves,
  subscribeDriverStatus,
  subscribeOtLogs,
  subscribeOtRedemptions,
  subscribeRosterMode,
  subscribeStaffAttendanceHistory,
  subscribeUserStaffAttendance,
  updateOtLogByAdmin,
} from '../firebase';
import {
  BarnhemUser,
  DeviceMode,
  DriverStatusConfig,
  OtLogRecord,
  OtRedemptionRecord,
  RosterModeConfig,
  StaffAttendanceRecord,
  StaffLeaveRecord,
  isManagerUser,
} from '../types';
import {
  formatThaiDateTime,
  stampDiagonalWatermark,
} from '../utils/imageCompress';
import {
  ANNUAL_LEAVE_QUOTA,
  computeRosterForDate,
  countLeaveDaysUsedInYear,
  evaluateLateStaffForDate,
  formatStaffList,
  getPersonalDutyForDate,
  getShiftDeadlineMsForDate,
  getStaffDisplayName,
  isAutoLateDeductionLeave,
  isDateInLeaveRange,
  resolveLeaveStaffKey,
  resolveStaffKey,
} from '../utils/rosterSchedule';
import { BearAlertBox, BearAvatar, BearPawIcon } from './BearIcons';
import { CameraCapture } from './CameraCapture';
import { ChangePinButton } from './ChangePinModal';
import { ConfirmActionModal, ConfirmActionState } from './ConfirmActionModal';

interface AttendancePageProps {
  user: BarnhemUser;
  deviceMode: DeviceMode;
  onSuccess: (message: string) => void;
  onUserUpdated?: (updated: BarnhemUser) => void;
}

type AttendanceAction = StaffAttendanceRecord['actionType'];

function getRecordTimestampMs(
  val?: { seconds: number; nanoseconds?: number; toMillis?: () => number } | Date | null
): number {
  if (!val) return 0;
  if (val instanceof Date) return val.getTime();
  if (typeof val.toMillis === 'function') return val.toMillis();
  if (typeof val.seconds === 'number') return val.seconds * 1000;
  return 0;
}

function getLocalDateKey(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatCountdown(remainingMs: number): string {
  const totalSec = Math.max(0, Math.ceil(remainingMs / 1000));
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

function formatHHmm(d: Date): string {
  return `${String(d.getHours()).padStart(2, '0')}:${String(
    d.getMinutes()
  ).padStart(2, '0')}`;
}

function formatDDMMYYYY(d: Date): string {
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function buildAttendanceWatermarkLabel(
  now: Date,
  actionType: AttendanceAction,
  activeClockInMs: number | null
): string {
  const dateStr = formatDDMMYYYY(now);
  const nowHHmm = formatHHmm(now);

  if (actionType === 'clock_in') {
    const outDate = new Date(now.getTime() + 8 * 3600 * 1000);
    const sameDay =
      outDate.getFullYear() === now.getFullYear() &&
      outDate.getMonth() === now.getMonth() &&
      outDate.getDate() === now.getDate();
    const outText = sameDay
      ? formatHHmm(outDate)
      : `${String(outDate.getDate()).padStart(2, '0')}/${String(
          outDate.getMonth() + 1
        ).padStart(2, '0')} ${formatHHmm(outDate)}`;
    return `BARNHEM • ${dateStr}\nเข้างาน ${nowHHmm} น.\nออกงาน ${outText} น.`;
  }

  if (actionType === 'clock_out') {
    if (activeClockInMs) {
      const inDate = new Date(activeClockInMs);
      return `BARNHEM • ${dateStr}\nเข้างาน ${formatHHmm(inDate)} น.\nออกงาน ${nowHHmm} น.`;
    }
    return `BARNHEM • ${dateStr}\nออกงาน ${nowHHmm} น.`;
  }

  return `BARNHEM • ${dateStr}\n${nowHHmm} น.`;
}

export function AttendancePage({
  user,
  deviceMode,
  onSuccess,
  onUserUpdated,
}: AttendancePageProps) {
  const staffKey = useMemo(() => resolveStaffKey(user), [user]);
  const isMasterAdmin = Boolean(user.isMasterAdmin || user.pin === '1942');
  const isManager = !isMasterAdmin && isManagerUser(user);
  const canManage = isMasterAdmin || isManager;
  const isKookOrKik = staffKey === 'kook' || staffKey === 'kik';

  const [actionType, setActionType] = useState<AttendanceAction>('clock_in');
  const [rawPhotoDataUrl, setRawPhotoDataUrl] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState('');
  const [stampingPhoto, setStampingPhoto] = useState(false);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [manageStatusMsg, setManageStatusMsg] = useState('');
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  const [rosterMode, setRosterMode] =
    useState<RosterModeConfig>(DEFAULT_ROSTER_MODE);
  const [savingMode, setSavingMode] = useState(false);
  const [allLeaves, setAllLeaves] = useState<StaffLeaveRecord[]>([]);
  const [history, setHistory] = useState<StaffAttendanceRecord[]>([]);
  const [myUserHistory, setMyUserHistory] = useState<StaffAttendanceRecord[]>(
    []
  );
  const [justSubmittedActions, setJustSubmittedActions] = useState<
    Set<AttendanceAction>
  >(() => new Set());
  const [optimisticClockInMs, setOptimisticClockInMs] = useState<number | null>(
    null
  );
  const submittingRef = useRef(false);
  const [driverStatus, setDriverStatus] = useState<DriverStatusConfig>(
    DEFAULT_DRIVER_STATUS
  );
  const [driverPanelMsg, setDriverPanelMsg] = useState('');
  const [driverPanelErr, setDriverPanelErr] = useState('');
  const [otLogs, setOtLogs] = useState<OtLogRecord[]>([]);
  const [otRedemptions, setOtRedemptions] = useState<OtRedemptionRecord[]>([]);
  const [otDriverTarget, setOtDriverTarget] = useState<'kook' | 'kik'>(
    staffKey === 'kik' ? 'kik' : 'kook'
  );
  const [otStepMode, setOtStepMode] = useState<'start' | 'stop'>('start');

  // Manager OT Redemption Approval & OT Edit state
  const [reviewingRedeemId, setReviewingRedeemId] = useState('');
  const [showOtManager, setShowOtManager] = useState(false);
  const [editingOtId, setEditingOtId] = useState('');
  const [editOtMinutes, setEditOtMinutes] = useState('0');
  const [editOtNote, setEditOtNote] = useState('');
  const [savingOtEdit, setSavingOtEdit] = useState(false);

  const [loadingRoster, setLoadingRoster] = useState(true);
  const [subscriptionsReady, setSubscriptionsReady] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [adminTestUnlock, setAdminTestUnlock] = useState(false);
  const [autoLateSyncError, setAutoLateSyncError] = useState('');
  const processedLateKeysRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (staffKey === 'kook' || staffKey === 'kik') {
      setOtDriverTarget(staffKey);
    }
  }, [staffKey]);

  useEffect(() => {
    setJustSubmittedActions(new Set());
    setOptimisticClockInMs(null);
  }, [user.userId]);

  useEffect(() => {
    setLoadingRoster(true);
    setSubscriptionsReady(false);
    const readyFlags = {
      mode: false,
      leaves: false,
      att: false,
      myAtt: false,
    };
    const markReady = (key: 'mode' | 'leaves' | 'att' | 'myAtt') => {
      readyFlags[key] = true;
      if (
        readyFlags.mode &&
        readyFlags.leaves &&
        readyFlags.att &&
        readyFlags.myAtt
      ) {
        setLoadingRoster(false);
        setSubscriptionsReady(true);
      }
    };
    const handleSubErr = (err: Error) => {
      setErrorMsg(err.message || 'ไม่สามารถโหลดข้อมูลตารางเวรได้');
      setLoadingRoster(false);
    };

    const unsubMode = subscribeRosterMode((mode) => {
      setRosterMode(mode);
      markReady('mode');
    }, handleSubErr);
    const unsubLeaves = subscribeAllStaffLeaves(
      100,
      (leaves) => {
        setAllLeaves(leaves);
        markReady('leaves');
      },
      handleSubErr
    );
    const unsubAtt = subscribeStaffAttendanceHistory(
      120,
      (att) => {
        setHistory(att);
        markReady('att');
      },
      handleSubErr,
      !isMasterAdmin
    );
    const unsubMyAtt = subscribeUserStaffAttendance(
      user.userId,
      120,
      (att) => {
        setMyUserHistory(att);
        markReady('myAtt');
      },
      handleSubErr
    );
    const unsubDriver = subscribeDriverStatus(
      (dStatus) => setDriverStatus(dStatus),
      handleSubErr
    );
    const unsubOt = subscribeOtLogs(
      150,
      (ots) => setOtLogs(ots),
      handleSubErr
    );
    const unsubRedeem = subscribeOtRedemptions(
      60,
      (items) => setOtRedemptions(items),
      handleSubErr
    );
    return () => {
      unsubMode();
      unsubLeaves();
      unsubAtt();
      unsubMyAtt();
      unsubDriver();
      unsubOt();
      unsubRedeem();
    };
  }, [user.userId, isMasterAdmin]);

  const todayStr = getLocalDateKey(nowMs);
  const currentYear = new Date(nowMs).getFullYear();

  const normalRoster = useMemo(
    () =>
      computeRosterForDate({
        dateStr: todayStr,
        rosterMode,
        absentStaffKey: null,
      }),
    [todayStr, rosterMode]
  );

  const effectiveRoster = useMemo(
    () =>
      computeRosterForDate({
        dateStr: todayStr,
        rosterMode,
        approvedLeaves: allLeaves,
      }),
    [todayStr, rosterMode, allLeaves]
  );

  const personalDuty = useMemo(() => {
    if (!staffKey) return null;
    return getPersonalDutyForDate(staffKey, effectiveRoster, normalRoster);
  }, [staffKey, effectiveRoster, normalRoster]);

  const myRecords = useMemo(() => {
    const map = new Map<string, StaffAttendanceRecord>();
    for (const rec of myUserHistory) {
      map.set(rec.id, rec);
    }
    for (const rec of history) {
      if (
        (staffKey && rec.staffKey === staffKey) ||
        rec.userId === user.userId ||
        rec.nickname === user.nickname
      ) {
        if (!map.has(rec.id)) {
          map.set(rec.id, rec);
        }
      }
    }
    return Array.from(map.values()).sort(
      (a, b) =>
        (b.createdAt === null ? nowMs : getRecordTimestampMs(b.createdAt)) -
        (a.createdAt === null ? nowMs : getRecordTimestampMs(a.createdAt))
    );
  }, [myUserHistory, history, staffKey, user.userId, user.nickname, nowMs]);

  const emergencyUsedThisYear = useMemo(() => {
    return myRecords.filter((rec) => {
      if (rec.actionType !== 'emergency_leave') return false;
      const ms = getRecordTimestampMs(rec.createdAt);
      if (!ms) return false;
      return new Date(ms).getFullYear() === currentYear;
    }).length;
  }, [myRecords, currentYear]);

  const emergencyRemaining = Math.max(0, 3 - emergencyUsedThisYear);

  const activeClockInMs = useMemo(() => {
    const todayBoundaries = myRecords
      .map((r) => ({
        r,
        ms:
          r.createdAt === null
            ? r.actionType === 'clock_in' && optimisticClockInMs !== null
              ? optimisticClockInMs
              : nowMs
            : getRecordTimestampMs(r.createdAt),
      }))
      .filter(
        (x) =>
          x.ms > 0 &&
          getLocalDateKey(x.ms) === todayStr &&
          (x.r.actionType === 'clock_in' ||
            x.r.actionType === 'clock_out' ||
            x.r.actionType === 'emergency_leave')
      )
      .sort((a, b) => a.ms - b.ms);

    if (todayBoundaries.length === 0) {
      return optimisticClockInMs;
    }

    let lastExitIdx = -1;
    for (let i = todayBoundaries.length - 1; i >= 0; i -= 1) {
      const act = todayBoundaries[i].r.actionType;
      if (act === 'clock_out' || act === 'emergency_leave') {
        lastExitIdx = i;
        break;
      }
    }

    // Use the earliest clock_in for the active shift so any duplicate morning check-in stays anchored to the first check-in time
    const firstClockIn = todayBoundaries
      .slice(lastExitIdx + 1)
      .find((x) => x.r.actionType === 'clock_in');

    if (firstClockIn) {
      return firstClockIn.ms;
    }
    if (lastExitIdx === -1 && optimisticClockInMs !== null) {
      return optimisticClockInMs;
    }
    return null;
  }, [myRecords, todayStr, nowMs, optimisticClockInMs]);

  const hasClockedInToday = useMemo(() => {
    if (justSubmittedActions.has('clock_in')) return true;
    return myRecords.some((r) => {
      if (r.actionType !== 'clock_in') return false;
      const ms =
        r.createdAt === null ? nowMs : getRecordTimestampMs(r.createdAt);
      if (!ms) return false;
      return getLocalDateKey(ms) === todayStr;
    });
  }, [myRecords, todayStr, nowMs, justSubmittedActions]);

  const hasClockedOutToday = useMemo(() => {
    if (
      justSubmittedActions.has('clock_out') ||
      justSubmittedActions.has('emergency_leave')
    ) {
      return true;
    }
    return myRecords.some((r) => {
      if (r.actionType !== 'clock_out' && r.actionType !== 'emergency_leave') {
        return false;
      }
      const ms =
        r.createdAt === null ? nowMs : getRecordTimestampMs(r.createdAt);
      if (!ms) return false;
      return getLocalDateKey(ms) === todayStr;
    });
  }, [myRecords, todayStr, nowMs, justSubmittedActions]);

  const hasClockedInAnyToday = hasClockedInToday || hasClockedOutToday;

  const lateCheckBucket = Math.floor(nowMs / 15000);

  useEffect(() => {
    if (!subscriptionsReady) return;
    const currentNow = Date.now();
    const lateList = evaluateLateStaffForDate({
      dateStr: todayStr,
      nowMs: currentNow,
      rosterMode,
      allLeaves,
      attendanceRecords: history,
    });
    if (lateList.length === 0) return;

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
          setAutoLateSyncError(res.error);
        } else {
          setAutoLateSyncError('');
        }
      });
    }
  }, [
    subscriptionsReady,
    todayStr,
    lateCheckBucket,
    rosterMode,
    allLeaves,
    history,
  ]);

  const ownShiftTiming = useMemo(() => {
    if (!personalDuty || personalDuty.shiftCode === 'OFF') return null;
    return getShiftDeadlineMsForDate(todayStr, personalDuty.shiftCode, rosterMode);
  }, [personalDuty, todayStr, rosterMode]);

  const ownAutoLateTodayDoc = useMemo(() => {
    if (!staffKey) return undefined;
    return allLeaves.find(
      (lv) => lv.id === `late_${staffKey}_${todayStr}` && lv.status !== 'rejected'
    );
  }, [allLeaves, staffKey, todayStr]);

  const hasOwnPlannedLeaveToday = useMemo(() => {
    if (!staffKey) return false;
    return allLeaves.some(
      (lv) =>
        (lv.status === 'submitted' || lv.status === 'approved') &&
        !isAutoLateDeductionLeave(lv) &&
        resolveLeaveStaffKey(lv) === staffKey &&
        isDateInLeaveRange(todayStr, lv)
    );
  }, [allLeaves, staffKey, todayStr]);

  const isConfirmedAutoLateToday = Boolean(ownAutoLateTodayDoc);

  const isPast30MinDeadlineNoCheckin = useMemo(() => {
    if (isConfirmedAutoLateToday) return false;
    if (!subscriptionsReady || !ownShiftTiming) return false;
    if (hasClockedInAnyToday || hasOwnPlannedLeaveToday) return false;
    return nowMs > ownShiftTiming.deadlineMs;
  }, [
    isConfirmedAutoLateToday,
    subscriptionsReady,
    ownShiftTiming,
    hasClockedInAnyToday,
    hasOwnPlannedLeaveToday,
    nowMs,
  ]);

  const myQuotaUsed = useMemo(() => {
    if (!staffKey) return 0;
    return countLeaveDaysUsedInYear(allLeaves, staffKey, currentYear);
  }, [allLeaves, staffKey, currentYear]);

  const myQuotaRemaining = Math.max(0, ANNUAL_LEAVE_QUOTA - myQuotaUsed);

  const todayAutoLateList = useMemo(() => {
    return allLeaves.filter(
      (lv) =>
        lv.leaveDate === todayStr &&
        lv.status !== 'rejected' &&
        isAutoLateDeductionLeave(lv)
    );
  }, [allLeaves, todayStr]);

  const elapsedSinceClockInMs = activeClockInMs
    ? Math.max(0, nowMs - activeClockInMs)
    : 0;
  const eightHoursMs = 8 * 3600 * 1000;
  const twoHoursMs = 2 * 3600 * 1000;
  const clockOutUnlockMs =
    activeClockInMs !== null ? activeClockInMs + eightHoursMs : null;

  const isClockOutLockedBy8Hrs =
    !adminTestUnlock &&
    activeClockInMs !== null &&
    elapsedSinceClockInMs < eightHoursMs;

  const remaining8HrMs = activeClockInMs
    ? Math.max(0, eightHoursMs - elapsedSinceClockInMs)
    : 0;

  const hasNightWatchDutyToday = Boolean(
    staffKey && effectiveRoster.nightWatch === staffKey
  );

  const canUseEmergencyLeave =
    emergencyRemaining > 0 &&
    (adminTestUnlock ||
      (!hasNightWatchDutyToday &&
        activeClockInMs !== null &&
        elapsedSinceClockInMs >= twoHoursMs));

  const remaining2HrForEmergencyMs =
    activeClockInMs !== null
      ? Math.max(0, twoHoursMs - elapsedSinceClockInMs)
      : twoHoursMs;

  const nowDate = new Date(nowMs);
  const currentTotalMinutes = nowDate.getHours() * 60 + nowDate.getMinutes();
  const inNightWatchWindow =
    currentTotalMinutes >= 0 && currentTotalMinutes <= 240;

  const hasNightWatchTonight = useMemo(() => {
    if (justSubmittedActions.has('night_watch')) return true;
    return myRecords.some((rec) => {
      if (rec.actionType !== 'night_watch') return false;
      const ms =
        rec.createdAt === null ? nowMs : getRecordTimestampMs(rec.createdAt);
      if (!ms) return false;
      return getLocalDateKey(ms) === todayStr;
    });
  }, [myRecords, todayStr, nowMs, justSubmittedActions]);

  const morningWorkersToday =
    effectiveRoster.shiftA.length > 0
      ? effectiveRoster.shiftA
      : effectiveRoster.shiftB;
  const isNightWatchDutyWindowPerson = Boolean(
    !staffKey || morningWorkersToday.includes(staffKey)
  );

  const canUseNightWatch =
    adminTestUnlock ||
    (subscriptionsReady &&
      inNightWatchWindow &&
      !hasNightWatchTonight &&
      isNightWatchDutyWindowPerson);

  const showDrivingOtButton = isKookOrKik || isMasterAdmin;
  const isClockInLockedToday = hasClockedInToday && !adminTestUnlock;
  const isClockInDisabled =
    (!subscriptionsReady && !adminTestUnlock) || isClockInLockedToday;
  const isClockOutLockedToday = hasClockedOutToday && !adminTestUnlock;
  const isClockOutLockedBeforeClockIn = !hasClockedInToday && !adminTestUnlock;
  const isClockOutDisabled =
    (!subscriptionsReady && !adminTestUnlock) ||
    isClockOutLockedToday ||
    isClockOutLockedBeforeClockIn ||
    isClockOutLockedBy8Hrs;

  useEffect(() => {
    if (!subscriptionsReady || adminTestUnlock) return;
    if (actionType === 'clock_in' && isClockInLockedToday) {
      if (!isClockOutDisabled) {
        setActionType('clock_out');
      } else if (showDrivingOtButton) {
        setActionType('driving_ot');
      }
    } else if (actionType === 'clock_out' && isClockOutDisabled) {
      if (!isClockInLockedToday) {
        setActionType('clock_in');
      } else if (showDrivingOtButton) {
        setActionType('driving_ot');
      }
    } else if (actionType === 'night_watch' && !canUseNightWatch) {
      if (!isClockInLockedToday) {
        setActionType('clock_in');
      } else if (!isClockOutDisabled) {
        setActionType('clock_out');
      } else if (showDrivingOtButton) {
        setActionType('driving_ot');
      }
    }
  }, [
    subscriptionsReady,
    adminTestUnlock,
    actionType,
    isClockInLockedToday,
    isClockOutDisabled,
    canUseNightWatch,
    showDrivingOtButton,
  ]);

  const activeOtForTarget = useMemo(() => {
    return otLogs.find(
      (l) => l.staffKey === otDriverTarget && l.status === 'active'
    );
  }, [otLogs, otDriverTarget]);

  const isTargetDrivingOt =
    Boolean(activeOtForTarget) ||
    (otDriverTarget === 'kook'
      ? driverStatus.kookStatus === 'driving_ot'
      : driverStatus.kikStatus === 'driving_ot');

  useEffect(() => {
    setOtStepMode(isTargetDrivingOt ? 'stop' : 'start');
  }, [isTargetDrivingOt, otDriverTarget]);

  // --- Manager OT Redemption Approval & OT Log Management ---

  const handleReviewRedemption = async (
    redemption: OtRedemptionRecord,
    status: 'approved' | 'rejected'
  ) => {
    if (!canManage) return;
    setReviewingRedeemId(redemption.id);
    setDriverPanelErr('');
    setDriverPanelMsg('');
    try {
      await reviewOtRedemption({
        redemption,
        status,
        reviewedByPin: user.pin,
      });
      setDriverPanelMsg(
        status === 'approved'
          ? `อนุมัติแลกวันหยุด OT วันที่ ${redemption.targetDate} ของ ${redemption.nickname} และหักเวลา 8 ชม. แล้ว`
          : `ปฏิเสธคำขอแลกวันหยุด OT ของ ${redemption.nickname} แล้ว`
      );
    } catch (err) {
      setDriverPanelErr(
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะคำขอแลก OT ได้'
      );
    } finally {
      setReviewingRedeemId('');
    }
  };

  const handleSaveOtEdit = async (id: string) => {
    if (!canManage) return;
    const mins = Math.max(0, Math.round(Number(editOtMinutes) || 0));
    setSavingOtEdit(true);
    setDriverPanelErr('');
    setDriverPanelMsg('');
    try {
      await updateOtLogByAdmin({
        id,
        durationMinutes: mins,
        note: editOtNote,
        updatedByPin: user.pin,
      });
      setEditingOtId('');
      setDriverPanelMsg('บันทึกการแก้ไขเวลา OT เรียบร้อยแล้ว');
    } catch (err) {
      setDriverPanelErr(
        err instanceof Error ? err.message : 'ไม่สามารถแก้ไขเวลา OT ได้'
      );
    } finally {
      setSavingOtEdit(false);
    }
  };

  const handleDeleteOtLog = (log: OtLogRecord) => {
    if (!canManage) return;
    setConfirmAction({
      title: 'ยืนยันลบรอบขับรถ OT',
      description: `ต้องการลบรอบ OT ของ ${log.nickname} (${formatHoursAndMinutes(
        log.durationMinutes
      )}) ออกจากกระปุกดาว OT ใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบรอบ OT',
      onConfirm: async () => {
        await deleteOtLogByAdmin(log.id);
        setOtLogs((prev) => prev.filter((item) => item.id !== log.id));
        setDriverPanelMsg(`ลบรอบ OT ของ ${log.nickname} เรียบร้อยแล้ว`);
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
        setDriverPanelMsg(`รีเซ็ตกระปุกดาว OT แล้ว (${count} รายการ)`);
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
        setDriverPanelMsg(`ลบคำขอแลกวันหยุด OT ของ ${req.nickname} แล้ว`);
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
        setDriverPanelMsg(`ล้างประวัติขอแลกวันหยุด OT แล้ว ${count} รายการ`);
      },
    });
  };

  const handleToggleSchoolMode = async (next: RosterModeConfig) => {
    setRosterMode(next);
    setSavingMode(true);
    setErrorMsg('');
    try {
      await saveRosterMode(next, user.pin);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถบันทึกโหมดตารางเวรได้'
      );
    } finally {
      setSavingMode(false);
    }
  };

  const lastStampedKeyRef = useRef<string>('');
  const activeClockInMinute = activeClockInMs
    ? Math.floor(activeClockInMs / 60000)
    : 0;

  useEffect(() => {
    if (!rawPhotoDataUrl) {
      lastStampedKeyRef.current = '';
      return;
    }
    const stampKey = `${actionType}_${activeClockInMinute}`;
    if (lastStampedKeyRef.current === stampKey) return;
    lastStampedKeyRef.current = stampKey;

    let cancelled = false;
    const now = new Date();
    const customLabel = buildAttendanceWatermarkLabel(
      now,
      actionType,
      activeClockInMs
    );
    void stampDiagonalWatermark(rawPhotoDataUrl, now, {
      maxDimension: 800,
      quality: 0.75,
      customLabel,
    })
      .then((watermarked) => {
        if (!cancelled) {
          setPhotoDataUrl(watermarked);
        }
      })
      .catch(() => {
        // Keep existing preview if re-stamp fails
      });
    return () => {
      cancelled = true;
    };
  }, [actionType, activeClockInMinute, activeClockInMs, rawPhotoDataUrl]);

  const handleCapturePhoto = async (rawDataUrl: string) => {
    setErrorMsg('');
    if (!rawDataUrl) {
      lastStampedKeyRef.current = '';
      setRawPhotoDataUrl('');
      setPhotoDataUrl('');
      return;
    }
    lastStampedKeyRef.current = `${actionType}_${activeClockInMinute}`;
    setRawPhotoDataUrl(rawDataUrl);
    setStampingPhoto(true);
    try {
      const now = new Date();
      const watermarked = await stampDiagonalWatermark(rawDataUrl, now, {
        maxDimension: 800,
        quality: 0.75,
        customLabel: buildAttendanceWatermarkLabel(
          now,
          actionType,
          activeClockInMs
        ),
      });
      setPhotoDataUrl(watermarked);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถประทับลายน้ำบนรูปภาพได้'
      );
    } finally {
      setStampingPhoto(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    setErrorMsg('');

    if (!subscriptionsReady && !adminTestUnlock) {
      setErrorMsg('กำลังตรวจสอบประวัติลงเวลาวันนี้ กรุณารอสักครู่...');
      return;
    }

    if (actionType === 'clock_in' && isClockInLockedToday) {
      setErrorMsg(
        'คุณได้ลงเวลาเข้างานวันนี้แล้ว (เข้า-ออกงานลงได้ 1 ครั้งต่อวันตารางงาน)'
      );
      return;
    }

    if (actionType === 'clock_out' && isClockOutLockedToday) {
      setErrorMsg(
        'คุณได้ลงเวลาออกงานวันนี้แล้ว (เข้า-ออกงานลงได้ 1 ครั้งต่อวันตารางงาน)'
      );
      return;
    }

    if (actionType === 'clock_out' && isClockOutLockedBeforeClockIn) {
      setErrorMsg('กรุณากดลงเวลา "เข้างาน" ก่อนจึงจะสามารถกดออกงานได้');
      return;
    }

    if (actionType === 'clock_out' && isClockOutLockedBy8Hrs) {
      const unlockStr = clockOutUnlockMs
        ? ` (กดออกงานได้ตั้งแต่ ${formatHHmm(new Date(clockOutUnlockMs))} น.)`
        : '';
      setErrorMsg(
        `ยังไม่ครบกำหนดกะงาน 8 ชั่วโมง${unlockStr} · เหลืออีก ${formatCountdown(
          remaining8HrMs
        )}`
      );
      return;
    }

    if (actionType === 'night_watch') {
      if (!inNightWatchWindow && !adminTestUnlock) {
        setErrorMsg('ปุ่มไนท์วอชกดได้เฉพาะช่วงเวลา 00:00 – 04:00 น. เท่านั้น');
        return;
      }
      if (!isNightWatchDutyWindowPerson && !adminTestUnlock) {
        setErrorMsg(
          `ไม่ใช่เวรไนท์วอชของคุณในช่วงเช้าวันนี้ (เวรนี้คือ ${formatStaffList(
            morningWorkersToday
          )})`
        );
        return;
      }
      if (hasNightWatchTonight && !adminTestUnlock) {
        setErrorMsg('คุณได้ลงเวลาไนท์วอชของคืนนี้แล้ว (1 ครั้ง/คืน)');
        return;
      }
    }

    if (actionType === 'emergency_leave') {
      if (emergencyRemaining <= 0) {
        setErrorMsg('คุณใช้สิทธิ์ลาด่วนครบ 3 ครั้งต่อปีแล้ว');
        return;
      }
      if (hasNightWatchDutyToday && !adminTestUnlock) {
        setErrorMsg(
          'วันนี้คุณมีเวรไนท์วอชและต้องเข้ากะเช้าวันถัดไป จึงไม่สามารถลาด่วนได้ (แจ้งลาได้เฉพาะตรงวันกะเช้าของตัวเอง)'
        );
        return;
      }
      if (!canUseEmergencyLeave) {
        setErrorMsg(
          'ลาด่วนสามารถกดได้หลังจากเข้างานแล้วอย่างน้อย 2 ชั่วโมง'
        );
        return;
      }
      if (!note.trim()) {
        setErrorMsg('กรุณาระบุเหตุผลการลาด่วนในช่องหมายเหตุก่อนบันทึก');
        return;
      }
    }

    if (!rawPhotoDataUrl && !photoDataUrl) {
      setErrorMsg('กรุณาถ่ายรูปยืนยันตัวตนก่อนบันทึกเวลา');
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    try {
      const submitNow = new Date();
      const freshWatermarked = await stampDiagonalWatermark(
        rawPhotoDataUrl || photoDataUrl,
        submitNow,
        {
          maxDimension: 800,
          quality: 0.75,
          customLabel: buildAttendanceWatermarkLabel(
            submitNow,
            actionType,
            activeClockInMs
          ),
        }
      );

      const finalNote =
        actionType === 'driving_ot'
          ? `${
              otStepMode === 'start'
                ? 'เริ่มขับรถ OT (สะสมดาว)'
                : 'จอดรถ / จบรอบ OT'
            }${note.trim() ? ` · ${note.trim()}` : ''}`
          : note.trim();

      const submitTodayStr = getLocalDateKey(submitNow.getTime());
      const submitNormalRoster = computeRosterForDate({
        dateStr: submitTodayStr,
        rosterMode,
        absentStaffKey: null,
      });
      const submitEffectiveRoster = computeRosterForDate({
        dateStr: submitTodayStr,
        rosterMode,
        approvedLeaves: allLeaves,
      });
      const submitPersonalDuty = staffKey
        ? getPersonalDutyForDate(
            staffKey,
            submitEffectiveRoster,
            submitNormalRoster
          )
        : null;

      await submitStaffAttendance({
        user,
        staffKey: staffKey || '',
        actionType,
        shiftLabel:
          submitPersonalDuty?.shiftLabel || personalDuty?.shiftLabel || '',
        photoDataUrl: freshWatermarked,
        deviceMode,
        note: finalNote,
        allowDuplicateForTest: adminTestUnlock,
      });

      if (actionType === 'driving_ot') {
        if (otStepMode === 'start') {
          await startDriverSession({
            driverKey: otDriverTarget,
            mode: 'driving_ot',
            note: note.trim() || 'ขับรถนอกเวลา / วันหยุด (OT)',
            pin: user.pin,
          });
        } else {
          await stopDriverSession({
            driverKey: otDriverTarget,
            note: note.trim() || 'จอดรถ / จบภารกิจ OT',
            pin: user.pin,
          });
        }
      }

      if (!adminTestUnlock) {
        setJustSubmittedActions((prev) => {
          const next = new Set(prev);
          next.add(actionType);
          return next;
        });
        if (actionType === 'clock_in' && optimisticClockInMs === null) {
          setOptimisticClockInMs(submitNow.getTime());
        }
      }
      setRawPhotoDataUrl('');
      setPhotoDataUrl('');
      setNote('');

      const actionNames: Record<AttendanceAction, string> = {
        clock_in: 'เข้างาน',
        clock_out: 'ออกงาน',
        night_watch: 'ไนท์วอช',
        driving_ot:
          otStepMode === 'start'
            ? 'เริ่มขับรถ OT (กำลังนับเวลาเข้ากระปุกดาว)'
            : 'จบรอบขับรถ OT (บันทึกเวลากระปุกดาวแล้ว)',
        emergency_leave: 'ลาด่วน (ไม่หักวันลา)',
      };
      onSuccess(
        `บันทึก "${actionNames[actionType]}" ของ ${user.nickname} สำเร็จ!`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกเวลาได้ กรุณาลองอีกครั้ง'
      );
    } finally {
      submittingRef.current = false;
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

  const autoLatePenaltyRecords = useMemo(
    () => allLeaves.filter((lv) => isAutoLateDeductionLeave(lv)),
    [allLeaves]
  );

  const requestClearAutoLatePenalty = (lv: StaffLeaveRecord) => {
    setConfirmAction({
      title: 'ยืนยันเคลียร์บทลงโทษเข้าสายเกิน 30 นาที',
      description: `ต้องการเคลียร์บทลงโทษ "มาสายเกิน 30 นาที" วันที่ ${lv.leaveDate} ของ ${lv.nickname} และคืนโควตาวันลา 1 วันใช่หรือไม่? (เหมาะสำหรับกรณีพนักงานลืมลงชื่อเข้างาน ระบบจะไม่หักซ้ำในวันนี้)`,
      confirmLabel: 'ยืนยันเคลียร์บทลงโทษ',
      tone: 'warning',
      onConfirm: async () => {
        await deleteStaffLeaveRecord(lv, user.pin);
        setAllLeaves((prev) => prev.filter((item) => item.id !== lv.id));
        setManageStatusMsg(
          `เคลียร์บทลงโทษเข้าสายวันที่ ${lv.leaveDate} ของ ${lv.nickname} และคืนวันลา 1 วันแล้ว`
        );
      },
    });
  };

  const requestDeleteAttendanceRecord = (rec: StaffAttendanceRecord) => {
    setConfirmAction({
      title: 'ยืนยันลบประวัติเข้า-ออกงาน',
      description: `ต้องการลบรายการลงเวลาของ ${rec.nickname} (${formatThaiDateTime(
        rec.createdAt
      )}) ออกจากฐานข้อมูลใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบข้อมูลจริงๆ',
      onConfirm: async () => {
        await deleteStaffAttendance(rec.id);
        setHistory((prev) => prev.filter((item) => item.id !== rec.id));
        setMyUserHistory((prev) => prev.filter((item) => item.id !== rec.id));
        setJustSubmittedActions((prev) => {
          const next = new Set(prev);
          next.delete(rec.actionType);
          return next;
        });
        if (rec.actionType === 'clock_in') {
          setOptimisticClockInMs(null);
        }
        setManageStatusMsg(`ลบรายการลงเวลาของ ${rec.nickname} เรียบร้อยแล้ว`);
      },
    });
  };

  const requestClearAllAttendance = () => {
    setConfirmAction({
      title: 'ยืนยันล้างประวัติเข้า-ออกงานทั้งหมด',
      description: `ต้องการลบประวัติการลงเวลาเข้า-ออกงานทั้งหมด (${history.length} รายการ) เพื่อรีเซ็ตใหม่ทั้งหมดใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างประวัติทั้งหมด',
      onConfirm: async () => {
        const count = await clearAllStaffAttendance();
        setHistory([]);
        setMyUserHistory([]);
        setJustSubmittedActions(new Set());
        setOptimisticClockInMs(null);
        setManageStatusMsg(`ล้างประวัติเข้า-ออกงานแล้ว ${count} รายการ`);
      },
    });
  };

  const availableActions: {
    id: AttendanceAction;
    label: string;
    sublabel: string;
    Icon: React.ComponentType<{ className?: string }>;
    disabled?: boolean;
  }[] = [
    {
      id: 'clock_in',
      label: isClockInLockedToday
        ? '✅ เข้างานแล้ว'
        : !subscriptionsReady && !adminTestUnlock
        ? '⏳ กำลังตรวจสอบ...'
        : '🟢 เข้างาน',
      sublabel: isClockInLockedToday
        ? 'ลงแล้ววันนี้ (1 ครั้ง/วัน)'
        : !subscriptionsReady && !adminTestUnlock
        ? 'กำลังเช็คสถานะวันนี้'
        : 'Check-in เริ่มกะ (1 ครั้ง/วัน)',
      Icon: isClockInDisabled ? Lock : LogIn,
      disabled: isClockInDisabled,
    },
    {
      id: 'clock_out',
      label: isClockOutLockedToday
        ? '✅ ออกงานแล้ว'
        : isClockOutLockedBeforeClockIn
        ? '🔒 ออกงาน'
        : isClockOutLockedBy8Hrs
        ? `🔒 ออกงาน (${formatCountdown(remaining8HrMs)})`
        : '🔴 ออกงาน',
      sublabel: isClockOutLockedToday
        ? 'ลงแล้ววันนี้ (1 ครั้ง/วัน)'
        : !subscriptionsReady && !adminTestUnlock
        ? 'กำลังเช็คสถานะวันนี้'
        : isClockOutLockedBeforeClockIn
        ? 'ต้องกดเข้างานก่อน'
        : isClockOutLockedBy8Hrs && clockOutUnlockMs
        ? `กดได้หลัง ${formatHHmm(new Date(clockOutUnlockMs))} น. (ครบ 8 ชม.)`
        : 'ครบ 8 ชม. แล้ว กดออกกะได้ (1 ครั้ง/วัน)',
      Icon: isClockOutDisabled ? Lock : LogOut,
      disabled: isClockOutDisabled,
    },
    {
      id: 'night_watch',
      label: canUseNightWatch ? '🌙 ไนท์วอช' : '🔒 ไนท์วอช',
      sublabel: hasNightWatchTonight
        ? 'ลงแล้วคืนนี้ (1 ครั้ง/คืน)'
        : !subscriptionsReady && !adminTestUnlock
        ? 'กำลังเช็คสถานะวันนี้'
        : !inNightWatchWindow
        ? 'เปิดเฉพาะ 00:00–04:00 น.'
        : !isNightWatchDutyWindowPerson
        ? `เวรเช้านี้: ${formatStaffList(morningWorkersToday)}`
        : 'เปิดอยู่ (00:00–04:00 น.)',
      Icon: canUseNightWatch ? Moon : Lock,
      disabled: !canUseNightWatch,
    },
    ...(showDrivingOtButton
      ? [
          {
            id: 'driving_ot' as const,
            label: '🚗 ขับรถ OT',
            sublabel: 'นอกเวลา/วันหยุด (เริ่ม-หยุดจอดได้ไม่จำกัด)',
            Icon: Car,
          },
        ]
      : []),
    ...(canUseEmergencyLeave
      ? [
          {
            id: 'emergency_leave' as const,
            label: `⚡ ลาด่วน (${emergencyRemaining}/3)`,
            sublabel: 'จบกะฉุกเฉิน ไม่หักวันลา',
            Icon: Zap,
          },
        ]
      : []),
  ];

  const activeOtStartMs =
    activeOtForTarget?.startedAtMs ||
    (otDriverTarget === 'kook'
      ? driverStatus.kookStartedAtMs || 0
      : driverStatus.kikStartedAtMs || 0);

  return (
    <main className="max-w-2xl mx-auto px-3.5 sm:px-6 py-5 pb-safe space-y-4">
      <div className="rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-4 sm:p-6 shadow-sm space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#D5EFE5]">
          <div className="flex items-center gap-3">
            <BearAvatar className="w-12 h-12 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-[#287863]">
                สวัสดี {user.nickname}
              </p>
              <h1 className="text-xl sm:text-2xl font-bold text-[#5C3A21] font-display">
                เข้า-ออกงานพี่เลี้ยง
              </h1>
              <p className="text-xs text-[#7C5C4C]">
                ระบบตารางเวรอัตโนมัติ &amp; ลงเวลาพร้อมลายน้ำวันเวลาจริง
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ChangePinButton user={user} onPinChanged={onUserUpdated} />
            {isMasterAdmin && (
              <button
                type="button"
                onClick={() => setAdminTestUnlock((v) => !v)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                  adminTestUnlock
                    ? 'bg-[#D8F2E8] border-[#3B947C] text-[#287863]'
                    : 'bg-[#EEF9F4] border-[#B6E4D4] text-[#5C3A21]'
                }`}
              >
                {adminTestUnlock ? (
                  <Unlock className="w-3.5 h-3.5" />
                ) : (
                  <Lock className="w-3.5 h-3.5" />
                )}
                <span>
                  {adminTestUnlock
                    ? 'โหมดทดสอบ: ปลดล็อกทุกปุ่ม'
                    : 'โหมดทดสอบ: ปลดล็อกเงื่อนไข'}
                </span>
              </button>
            )}
          </div>
        </div>

        <section className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CalendarClock className="w-4 h-4 text-[#287863]" />
              <span className="text-xs sm:text-sm font-bold text-[#5C3A21]">
                สวิตช์ปรับเวลาตารางเวรประจำวัน
              </span>
            </div>
            {savingMode && (
              <span className="text-[11px] font-semibold text-[#287863]">
                กำลังบันทึก...
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white border border-[#C1E8DA]">
              <button
                type="button"
                onClick={() =>
                  void handleToggleSchoolMode({
                    ...rosterMode,
                    schoolMode: 'normal',
                  })
                }
                className={`min-h-[40px] rounded-lg px-2 text-xs font-bold transition-all ${
                  rosterMode.schoolMode === 'normal'
                    ? 'bg-[#3B947C] text-white shadow-xs'
                    : 'text-[#5C3A21] hover:bg-[#EEF9F4]'
                }`}
              >
                เปิดเทอมปกติ
              </button>
              <button
                type="button"
                onClick={() =>
                  void handleToggleSchoolMode({
                    ...rosterMode,
                    schoolMode: 'school_holiday',
                  })
                }
                className={`min-h-[40px] rounded-lg px-2 text-xs font-bold transition-all ${
                  rosterMode.schoolMode === 'school_holiday'
                    ? 'bg-[#3B947C] text-white shadow-xs'
                    : 'text-[#5C3A21] hover:bg-[#EEF9F4]'
                }`}
              >
                ปิดเทอม / วันหยุด
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                void handleToggleSchoolMode({
                  ...rosterMode,
                  weekendSchool: !rosterMode.weekendSchool,
                })
              }
              className={`min-h-[48px] rounded-xl border px-3 py-2 text-xs font-bold flex items-center justify-between gap-2 transition-all ${
                rosterMode.weekendSchool
                  ? 'bg-[#D8F2E8] border-[#3B947C] text-[#287863]'
                  : 'bg-white border-[#C1E8DA] text-[#5C3A21]'
              }`}
            >
              <span>เด็กไปโรงเรียนเสาร์-อาทิตย์</span>
              <span className="px-2 py-0.5 rounded-lg bg-white/80 border border-[#B6E4D4] text-[11px]">
                {rosterMode.weekendSchool ? 'เปิด (กะ B→A)' : 'ปกติ'}
              </span>
            </button>
          </div>
          <p className="text-[11px] text-[#7C5C4C]">
            * ปิดเทอม/วันหยุด: กะ A ใช้เวลา 07:00-15:00 น. · เด็กไป รร.เสาร์-อาทิตย์: กะ B ใช้เวลา 05:30-13:30 น.
          </p>
        </section>

        <section
          className={`rounded-2xl border-2 p-4 space-y-2.5 ${
            personalDuty?.isSubstituting
              ? 'bg-[#FEF6E0] border-[#E8C067]'
              : 'bg-[#E3F5EE] border-[#8FD0B9]'
          }`}
        >
          {loadingRoster ? (
            <p className="text-xs font-semibold text-[#5C3A21]">
              กำลังคำนวณตารางเวรวันนี้...
            </p>
          ) : (
            <>
              <div className="flex items-start gap-2.5">
                <Sparkles className="w-5 h-5 text-[#287863] shrink-0 mt-0.5" />
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="text-xs font-bold text-[#287863]">
                    วัน{effectiveRoster.dayNameTh}ที่ {todayStr}
                    {effectiveRoster.absentStaffKey
                      ? ` · มีตารางแทนกะ (${getStaffDisplayName(
                          effectiveRoster.absentStaffKey
                        )} ลาหยุด)`
                      : ''}
                    {effectiveRoster.swapSummary
                      ? ` · ${effectiveRoster.swapSummary}`
                      : ''}
                  </div>
                  <div className="text-base sm:text-lg font-bold text-[#5C3A21] font-display">
                    {personalDuty
                      ? personalDuty.headline
                      : 'มุมมองผู้ดูแล: ตารางเวรประจำวันทั้งหมด'}
                  </div>
                  {personalDuty && (
                    <div className="text-xs text-[#5C3A21] space-y-0.5">
                      <p>• {personalDuty.nightWatchText}</p>
                      {ownShiftTiming && !hasOwnPlannedLeaveToday && (
                        <p>
                          • เข้ากะเวลา {ownShiftTiming.startLabel} น. (เช็คอินได้ไม่เกิน{' '}
                          <span className="font-bold text-[#287863]">
                            {ownShiftTiming.deadlineLabel} น.
                          </span>
                          )
                        </p>
                      )}
                      {staffKey && (
                        <p className="tabular-nums">
                          • วันลาคงเหลือปีนี้:{' '}
                          <span className="font-bold text-[#287863]">
                            {myQuotaRemaining}/{ANNUAL_LEAVE_QUOTA} วัน
                          </span>{' '}
                          (ใช้ไป {myQuotaUsed} วัน)
                        </p>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {isConfirmedAutoLateToday && (
                <div className="rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] px-3 py-2.5 flex items-start gap-2 text-xs text-[#8F2835]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      มาสายเกิน 30 นาทีแล้วยังไม่ได้เช็คอินเข้างาน
                      {ownShiftTiming
                        ? ` (เกิน ${ownShiftTiming.deadlineLabel} น.)`
                        : ''}
                    </p>
                    <p className="mt-0.5">
                      ระบบได้บันทึกตัดวันลาทันที 1 วันอัตโนมัติลงฐานข้อมูลเรียบร้อยแล้ว (ผู้จัดการสามารถตรวจดูได้ในหน้าวันลา)
                    </p>
                  </div>
                </div>
              )}

              {isPast30MinDeadlineNoCheckin && ownShiftTiming && (
                <div className="rounded-xl bg-[#FFF0E0] border border-[#F6B26B] px-3 py-2.5 flex items-start gap-2 text-xs text-[#9A4300]">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">
                      เลยกำหนดเช็คอิน 30 นาทีแล้ว (เกิน {ownShiftTiming.deadlineLabel} น.)
                    </p>
                    <p className="mt-0.5">
                      {autoLateSyncError
                        ? `ไม่สามารถบันทึกตัดวันลาอัตโนมัติลง Firestore ได้: ${autoLateSyncError}`
                        : 'กำลังบันทึกตัดวันลาอัตโนมัติ 1 วันลงฐานข้อมูล...'}
                    </p>
                  </div>
                </div>
              )}

              {!isConfirmedAutoLateToday &&
                !isPast30MinDeadlineNoCheckin &&
                ownShiftTiming &&
                !hasClockedInAnyToday &&
                !hasOwnPlannedLeaveToday && (
                  <div className="rounded-xl bg-[#FFF6E5] border border-[#EFC780] px-3 py-2 text-[11px] font-semibold text-[#8A5300]">
                    ⏱️ สำหรับใครที่มาสายเกิน 30 นาที (หลัง {ownShiftTiming.deadlineLabel} น.) แล้วยังไม่ได้เช็คอินเข้างาน ระบบจะตัดวันลาทันที 1 วันอัตโนมัติ
                    {nowMs <= ownShiftTiming.deadlineMs && (
                      <span className="ml-1.5 font-bold tabular-nums text-[#B85000]">
                        (เหลือเวลา {formatCountdown(ownShiftTiming.deadlineMs - nowMs)})
                      </span>
                    )}
                  </div>
                )}

              {todayAutoLateList.length > 0 && (
                <div className="rounded-xl bg-[#FFF0E0] border border-[#F6B26B] px-3 py-2 text-[11px] text-[#9A4300]">
                  <span className="font-bold">รายการตัดวันลาอัตโนมัติวันนี้ (มาสายเกิน 30 นาที): </span>
                  {todayAutoLateList.map((lv) => lv.nickname).join(', ')}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2 border-t border-[#B6E4D4]/70 text-[11px] text-[#5C3A21]">
                {effectiveRoster.shiftA.length > 0 && (
                  <div className="rounded-xl bg-white/80 px-2.5 py-1.5 border border-[#C1E8DA]">
                    <div className="font-bold text-[#287863]">
                      กะ A ({effectiveRoster.shiftTimes.A})
                    </div>
                    <div className="font-semibold">
                      {formatStaffList(effectiveRoster.shiftA)}
                    </div>
                  </div>
                )}
                {effectiveRoster.shiftB.length > 0 && (
                  <div className="rounded-xl bg-white/80 px-2.5 py-1.5 border border-[#C1E8DA]">
                    <div className="font-bold text-[#287863]">
                      กะ B ({effectiveRoster.shiftTimes.B})
                    </div>
                    <div className="font-semibold">
                      {formatStaffList(effectiveRoster.shiftB)}
                    </div>
                  </div>
                )}
                {effectiveRoster.shiftC.length > 0 && (
                  <div className="rounded-xl bg-white/80 px-2.5 py-1.5 border border-[#C1E8DA]">
                    <div className="font-bold text-[#287863]">
                      กะ C ({effectiveRoster.shiftTimes.C})
                    </div>
                    <div className="font-semibold">
                      {formatStaffList(effectiveRoster.shiftC)}
                    </div>
                  </div>
                )}
                <div className="rounded-xl bg-white/80 px-2.5 py-1.5 border border-[#C1E8DA]">
                  <div className="font-bold text-[#287863]">
                    กะ D ({effectiveRoster.shiftTimes.D})
                  </div>
                  <div className="font-semibold">
                    {formatStaffList(effectiveRoster.shiftD)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/80 px-2.5 py-1.5 border border-[#C1E8DA]">
                  <div className="font-bold text-[#287863]">วันหยุด</div>
                  <div className="font-semibold">
                    {formatStaffList(effectiveRoster.off)}
                  </div>
                </div>
                <div className="rounded-xl bg-white/80 px-2.5 py-1.5 border border-[#C1E8DA]">
                  <div className="font-bold text-[#287863]">ไนท์วอช</div>
                  <div className="font-semibold">
                    {getStaffDisplayName(effectiveRoster.nightWatch)}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[#7C5C4C]">
                * กฎการเข้างาน: สำหรับใครที่มาสายเกิน 30 นาที แล้วยังไม่ได้เช็คอินเข้างาน ระบบจะตัดวันลาทันที 1 วันอัตโนมัติ
              </p>
            </>
          )}
        </section>

        {activeClockInMs !== null && (
          <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C3A21]">
            <div className="flex items-center gap-2 font-bold">
              <Clock className="w-4 h-4 text-[#287863]" />
              <span>
                เข้างานวันนี้แล้วเวลา{' '}
                {new Date(activeClockInMs).toLocaleTimeString('th-TH', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                น.
                {clockOutUnlockMs && !hasClockedOutToday && (
                  <span className="ml-1.5 text-[#287863]">
                    (ออกงานได้ตั้งแต่ {formatHHmm(new Date(clockOutUnlockMs))} น.)
                  </span>
                )}
              </span>
            </div>
            {isClockOutLockedBy8Hrs && (
              <span className="font-bold text-[#C85A2B] tabular-nums">
                ล็อกออกงาน 8 ชม. (เหลือ {formatCountdown(remaining8HrMs)})
              </span>
            )}
            {hasNightWatchDutyToday && !adminTestUnlock && emergencyRemaining > 0 && (
              <span className="font-bold text-[#9A4300]">
                🌙 วันนี้คุณมีเวรไนท์วอช (ต้องเข้ากะเช้าวันถัดไป) จึงไม่สามารถกดลาด่วนได้
              </span>
            )}
            {!hasNightWatchDutyToday && !canUseEmergencyLeave && emergencyRemaining > 0 && (
              <span className="text-[#7C5C4C] tabular-nums">
                ปุ่มลาด่วนจะแสดงหลังเข้างาน 2 ชม. (อีก{' '}
                {formatCountdown(remaining2HrForEmergencyMs)})
              </span>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {errorMsg && (
            <BearAlertBox variant="error">
              <p className="font-semibold">{errorMsg}</p>
            </BearAlertBox>
          )}

          {isClockInLockedToday && isClockOutLockedToday && (
            <div className="rounded-2xl bg-[#EEF9F4] border border-[#8FD0B9] px-3.5 py-2.5 text-xs font-semibold text-[#287863]">
              ✅ คุณลงเวลาเข้า-ออกงานครบ 1 ครั้งสำหรับวันตารางงานนี้แล้ว (ไม่สามารถกดซ้ำได้
              {showDrivingOtButton
                ? ' ยกเว้นการขับรถนอกเวลา OT สามารถเลือก "ขับรถ OT" หรือไปกดอัปเดตและดูดาว OT ได้ที่หน้า เช็คสถานะคนขับรถ'
                : ''}
              )
            </div>
          )}

          <div>
            <span className="block text-sm font-bold text-[#5C3A21] mb-2">
              เลือกประเภทการลงเวลา
            </span>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {availableActions.map(({ id, label, sublabel, Icon, disabled }) => {
                const active = actionType === id;
                return (
                  <button
                    key={id}
                    type="button"
                    disabled={disabled}
                    onClick={() => {
                      setActionType(id);
                      setErrorMsg('');
                    }}
                    className={`min-h-[84px] rounded-2xl border-2 p-3 flex flex-col items-center justify-center gap-1 text-center transition-all active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed ${
                      active
                        ? id === 'emergency_leave'
                          ? 'bg-[#FEF6E0] border-[#D99B26] text-[#5C3A21] shadow-xs'
                          : 'bg-[#D8F2E8] border-[#3B947C] text-[#5C3A21] shadow-xs'
                        : 'bg-white border-[#C1E8DA] text-[#5C3A21] hover:border-[#3B947C]/60'
                    }`}
                  >
                    <Icon className="w-5 h-5 text-[#287863]" />
                    <span className="text-xs sm:text-sm font-bold leading-tight">
                      {label}
                    </span>
                    <span className="text-[11px] text-[#7C5C4C] leading-tight">
                      {sublabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {actionType === 'driving_ot' && showDrivingOtButton && (
            <div className="rounded-2xl bg-[#EEF9F4] border-2 border-[#B6E4D4] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs sm:text-sm font-bold text-[#5C3A21]">
                  โหมดขับรถ OT สะสมเวลากระปุกดาว ({otDriverTarget === 'kook' ? 'พี่กุ๊ก' : 'พี่กิ๊ก'})
                </div>
                {isMasterAdmin && (
                  <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white border border-[#B6E4D4]">
                    <button
                      type="button"
                      onClick={() => setOtDriverTarget('kook')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                        otDriverTarget === 'kook'
                          ? 'bg-[#3B947C] text-white'
                          : 'text-[#5C3A21]'
                      }`}
                    >
                      พี่กุ๊ก
                    </button>
                    <button
                      type="button"
                      onClick={() => setOtDriverTarget('kik')}
                      className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
                        otDriverTarget === 'kik'
                          ? 'bg-[#3B947C] text-white'
                          : 'text-[#5C3A21]'
                      }`}
                    >
                      พี่กิ๊ก
                    </button>
                  </div>
                )}
              </div>

              {isTargetDrivingOt && activeOtStartMs > 0 && (
                <div className="rounded-xl bg-[#EAE0FA] border border-[#B194E5] px-3 py-2 text-xs font-bold text-[#5B3B99] flex items-center justify-between gap-2">
                  <span>กำลังจับเวลาขับรถ OT รอบปัจจุบัน</span>
                  <span className="tabular-nums">
                    {formatCountdown(Math.max(0, nowMs - activeOtStartMs))}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOtStepMode('start')}
                  className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-xs font-bold transition-all ${
                    otStepMode === 'start'
                      ? 'bg-[#8462C2] border-[#6E49B3] text-white'
                      : 'bg-white border-[#C1E8DA] text-[#5C3A21]'
                  }`}
                >
                  เริ่มขับรถ OT (เริ่มนับดาว)
                </button>
                <button
                  type="button"
                  onClick={() => setOtStepMode('stop')}
                  className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-xs font-bold transition-all ${
                    otStepMode === 'stop'
                      ? 'bg-[#3B947C] border-[#287863] text-white'
                      : 'bg-white border-[#C1E8DA] text-[#5C3A21]'
                  }`}
                >
                  จอดรถ / จบรอบ OT
                </button>
              </div>
              <p className="text-[11px] text-[#7C5C4C]">
                * กดเริ่มและจบรอบได้ไม่จำกัดครั้งต่อวัน ระบบจะสะสมเวลานาทีจริงเข้ากระปุกดาว OT ให้อัตโนมัติ
              </p>
            </div>
          )}

          {actionType === 'emergency_leave' && (
            <BearAlertBox variant="warning">
              <div className="flex items-start gap-2 text-xs">
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#C85A2B]" />
                <div>
                  <p className="font-bold">
                    เงื่อนไขลาด่วนฉุกเฉิน (สิทธิ์คงเหลือ {emergencyRemaining}/3 ครั้งในปี {currentYear})
                  </p>
                  <p className="mt-0.5">
                    ใช้สำหรับผู้ที่ไม่มีเวรไนท์วอช หลังเข้างานไปแล้วอย่างน้อย 2 ชั่วโมง เพื่อจบกะฉุกเฉินทันทีโดยไม่ต้องมีคนแทนและไม่หักวันลา (กรุณาระบุเหตุผลด้านล่าง)
                  </p>
                </div>
              </div>
            </BearAlertBox>
          )}

          <CameraCapture
            deviceMode={deviceMode}
            photoDataUrl={photoDataUrl}
            onCapture={(url) => void handleCapturePhoto(url)}
            label={
              stampingPhoto
                ? 'กำลังประทับลายน้ำเวลา BARNHEM...'
                : 'ถ่ายรูปยืนยันตัวตน (ประทับลายน้ำวัน-เวลาจริงอัตโนมัติ)'
            }
            maxDimension={800}
            quality={0.75}
          />

          <div>
            <label
              htmlFor="att-note"
              className="block text-sm font-bold text-[#5C3A21] mb-1.5"
            >
              {actionType === 'emergency_leave'
                ? 'เหตุผลการลาด่วนฉุกเฉิน (บังคับกรอก) *'
                : 'หมายเหตุ รายละเอียดกะ'}
            </label>
            <input
              id="att-note"
              type="text"
              maxLength={300}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              required={actionType === 'emergency_leave'}
              placeholder={
                actionType === 'emergency_leave'
                  ? 'ระบุเหตุผลจำเป็นเร่งด่วน...'
                  : 'ระบุรายละเอียดกะหรือหมายเหตุ (ถ้ามี)'
              }
              className="w-full min-h-[48px] rounded-2xl bg-[#F6FCF9] border-2 border-[#C1E8DA] px-4 py-2.5 text-sm text-[#5C3A21] placeholder:text-[#8DA79D] focus:outline-none focus:border-[#3B947C]"
            />
          </div>

          <button
            type="submit"
            disabled={
              (!subscriptionsReady && !adminTestUnlock) ||
              submitting ||
              stampingPhoto ||
              !photoDataUrl ||
              Boolean(availableActions.find((a) => a.id === actionType)?.disabled)
            }
            className="w-full min-h-[54px] rounded-2xl bg-[#3B947C] text-white font-bold text-base px-6 py-3.5 flex items-center justify-center gap-2 shadow-sm hover:bg-[#2F7D68] active:scale-[0.98] transition-all disabled:opacity-50"
          >
            <BearPawIcon className="w-5 h-5" />
            <span>
              {!subscriptionsReady && !adminTestUnlock
                ? 'กำลังตรวจสอบข้อมูลวันนี้...'
                : submitting
                ? 'กำลังบันทึกเวลา...'
                : 'ยืนยันและบันทึกเวลา'}
            </span>
          </button>
        </form>

        {myRecords.length > 0 && (
          <div className="pt-4 border-t border-[#D5EFE5] space-y-2">
            <h2 className="text-xs font-bold text-[#5C3A21]">
              ประวัติลงเวลาล่าสุดของ {user.nickname}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {myRecords.slice(0, 4).map((rec) => (
                <div
                  key={rec.id}
                  className="flex items-center gap-2.5 rounded-xl bg-[#EEF9F4] border border-[#C1E8DA] p-2.5 text-xs"
                >
                  {rec.photoDataUrl && (
                    <img
                      src={rec.photoDataUrl}
                      alt={rec.nickname}
                      className="w-10 h-10 rounded-lg object-cover border border-[#B6E4D4] shrink-0"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-[#5C3A21] truncate">
                      {rec.actionType === 'clock_in'
                        ? '🟢 เข้างาน'
                        : rec.actionType === 'clock_out'
                        ? '🔴 ออกงาน'
                        : rec.actionType === 'night_watch'
                        ? '🌙 ไนท์วอช'
                        : rec.actionType === 'emergency_leave'
                        ? '⚡ ลาด่วน'
                        : '🚗 ขับรถ OT'}
                    </div>
                    <div className="text-[11px] text-[#7C5C4C] truncate">
                      {formatThaiDateTime(rec.createdAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {canManage && (
          <section className="pt-5 border-t-2 border-[#D5EFE5] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[#5C3A21]">
                  🛡️ จัดการประวัติเข้า-ออกงาน &amp; เคลียร์บทลงโทษเข้าสาย
                </h2>
                <p className="text-[11px] text-[#7C5C4C]">
                  ผู้จัดการสามารถลบประวัติลงเวลาหรือเคลียร์บทลงโทษเข้าสายเกิน 30 นาทีให้พนักงานได้
                </p>
              </div>
              {history.length > 0 && (
                <button
                  type="button"
                  onClick={requestClearAllAttendance}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-xs font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>ล้างประวัติเข้า-ออกงานทั้งหมด</span>
                </button>
              )}
            </div>

            {manageStatusMsg && (
              <BearAlertBox variant="success">
                <p className="font-semibold text-xs">{manageStatusMsg}</p>
              </BearAlertBox>
            )}

            {autoLatePenaltyRecords.length > 0 && (
              <div className="rounded-2xl bg-[#FEF6E0] border border-[#F0D395] p-3.5 space-y-2">
                <div className="text-xs font-bold text-[#9A4300]">
                  ⏱️ บทลงโทษเข้าสายเกิน 30 นาทีในระบบ ({autoLatePenaltyRecords.length} รายการ)
                </div>
                <div className="space-y-1.5">
                  {autoLatePenaltyRecords.slice(0, 10).map((lv) => (
                    <div
                      key={lv.id}
                      className="rounded-xl bg-white border border-[#F0D395] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <span className="font-bold text-[#5C3A21]">
                          {lv.nickname} · วันที่ {lv.leaveDate}
                        </span>
                        <p className="text-[11px] text-[#7C5C4C]">{lv.reason}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => requestClearAutoLatePenalty(lv)}
                        className="min-h-[34px] px-2.5 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>เคลียร์บทลงโทษ (คืนวันลา)</span>
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {history.length === 0 ? (
              <p className="text-xs text-[#7C5C4C] text-center py-3 bg-[#EEF9F4] rounded-2xl border border-[#C1E8DA]">
                ยังไม่มีประวัติการลงเวลาเข้า-ออกงานในระบบ
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-72 overflow-y-auto pr-1">
                {history.slice(0, 20).map((rec) => (
                  <div
                    key={rec.id}
                    className="flex items-center gap-2.5 rounded-xl bg-[#EEF9F4] border border-[#C1E8DA] p-2.5 text-xs"
                  >
                    {rec.photoDataUrl && (
                      <img
                        src={rec.photoDataUrl}
                        alt={rec.nickname}
                        className="w-10 h-10 rounded-lg object-cover border border-[#B6E4D4] shrink-0"
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="font-bold text-[#5C3A21] truncate">
                        {rec.nickname} ·{' '}
                        {rec.actionType === 'clock_in'
                          ? 'เข้างาน'
                          : rec.actionType === 'clock_out'
                          ? 'ออกงาน'
                          : rec.actionType === 'night_watch'
                          ? 'ไนท์วอช'
                          : rec.actionType === 'emergency_leave'
                          ? 'ลาด่วน'
                          : 'ขับรถ OT'}
                      </div>
                      <div className="text-[11px] text-[#7C5C4C] truncate">
                        {formatThaiDateTime(rec.createdAt)}
                        {rec.note ? ` · ${rec.note}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => requestDeleteAttendanceRecord(rec)}
                      aria-label="ลบประวัติเข้า-ออกงาน"
                      className="px-2 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-[11px] font-bold inline-flex items-center gap-1 shrink-0 hover:bg-[#FAD6DC]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบ</span>
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Manager-only OT Holiday Redemption Approval & OT Log Editor */}
            <div className="pt-4 border-t border-[#D5EFE5] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs sm:text-sm font-bold text-[#5C3A21]">
                    🎁 อนุมัติคำขอแลกวันหยุด OT &amp; จัดการรอบ OT (สำหรับผู้จัดการ)
                  </h3>
                  <p className="text-[11px] text-[#7C5C4C]">
                    ตรวจสอบคำขอแลกวันหยุดจากกระปุกดาว OT และแก้ไข/ลบบันทึกรอบ OT ได้ที่นี่
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOtManager((v) => !v)}
                  className="min-h-[34px] px-3 py-1 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-[11px] font-bold text-[#287863] inline-flex items-center gap-1.5 hover:bg-[#D8F2E8]"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>จัดการ/แก้/ลบรอบ OT ({otLogs.length})</span>
                </button>
              </div>

              {driverPanelMsg && (
                <BearAlertBox variant="success">
                  <p className="text-xs font-semibold">{driverPanelMsg}</p>
                </BearAlertBox>
              )}
              {driverPanelErr && (
                <BearAlertBox variant="error">
                  <p className="text-xs font-semibold">{driverPanelErr}</p>
                </BearAlertBox>
              )}

              {otRedemptions.length > 0 && (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#5C3A21]">
                      คำขอแลกวันหยุด OT จากกระปุกดาว ({otRedemptions.length})
                    </span>
                    <button
                      type="button"
                      onClick={requestClearAllRedemptions}
                      className="min-h-[30px] px-2.5 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#FAD6DC]"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>ล้างประวัติแลกวันหยุด OT</span>
                    </button>
                  </div>
                  <div className="space-y-2">
                    {otRedemptions.slice(0, 8).map((req) => (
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
                          <p className="text-[11px] text-[#7C5C4C] mt-0.5">{req.note}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {req.status === 'pending' ? (
                            <>
                              <button
                                type="button"
                                disabled={reviewingRedeemId === req.id}
                                onClick={() => void handleReviewRedemption(req, 'approved')}
                                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#3B947C] text-white font-bold inline-flex items-center gap-1 hover:bg-[#2F7D68]"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>อนุมัติแลกวันหยุด</span>
                              </button>
                              <button
                                type="button"
                                disabled={reviewingRedeemId === req.id}
                                onClick={() => void handleReviewRedemption(req, 'rejected')}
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
                                  : 'bg-[#FCE8EB] text-[#8F2835]'
                              }`}
                            >
                              {req.status === 'approved' ? '✅ อนุมัติแล้ว' : '❌ ไม่อนุมัติ'}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => requestDeleteRedemption(req)}
                            aria-label="ลบคำขอแลกวันหยุด OT"
                            className="p-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {showOtManager && (
                <div className="pt-2 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-[#287863]">
                      แก้ไข/ลบบันทึกเวลา OT รายรอบ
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
                                <p className="text-[11px] text-[#7C5C4C]">{log.note}</p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEditingOtId(log.id);
                                    setEditOtMinutes(String(log.durationMinutes || 0));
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
            </div>
          </section>
        )}
      </div>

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
