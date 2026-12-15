import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Delete,
  Home,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import {
  fetchPersistentQrSession,
  fetchRoutineConfig,
  getUserByPin,
  submitRoutineLog,
  subscribePersistentQrSession,
} from '../firebase';
import {
  BarnhemUser,
  MorningCheckinRecord,
  PersistentQrSessionRecord,
  RoutineButtonConfig,
  RoutineLogRecord,
  RoutineSystemConfig,
} from '../types';
import { validateDynamicQrToken } from '../utils/dynamicQrToken';
import {
  ROUTINE_MODE_LABELS,
  evaluateRoutineLateness,
  formatDateKeyLocal,
  getCompletedPinsForButtonToday,
  getKidEmoji,
  getWeekCycleKey,
  isButtonScheduledDay,
  isButtonVisibleNow,
  isWakeupRoutineButton,
  isWithinTimeWindow,
  parseHHMMToMinutes,
} from '../utils/routineEngine';
import { BearAvatar, BearPawIcon } from './BearIcons';

interface KidQuickCheckinPageProps {
  routineConfig: RoutineSystemConfig;
  routineConfigLoaded: boolean;
  logs: RoutineLogRecord[];
  morningCheckins: MorningCheckinRecord[];
  cardType?: 'primary' | 'backup';
  dynamicToken?: string | null;
  hasDynamicToken?: boolean;
  persistentToken?: string | null;
  hasPersistentToken?: boolean;
  onBackHome?: () => void;
}

type CheckinScreenResult =
  | {
      kind: 'success';
      kidName: string;
      kidEmoji: string;
      buttonEmoji: string;
      buttonTitle: string;
      timeText: string;
      penaltyLabel: string;
      isLate: boolean;
      extraCompletedCount: number;
    }
  | {
      kind: 'already_done';
      kidName: string;
      kidEmoji: string;
      buttonEmoji: string;
      buttonTitle: string;
    }
  | {
      kind: 'no_active_window';
      kidName: string;
      kidEmoji: string;
      modeLabel: string;
      nextButton?: RoutineButtonConfig;
    };

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function formatThaiClock(date: Date): string {
  return `${date.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
  })} น.`;
}

function pickBestMatchingButton(
  candidates: RoutineButtonConfig[],
  now: Date
): RoutineButtonConfig {
  if (candidates.length === 1) return candidates[0];
  const scored = [...candidates].sort((a, b) => {
    const aInRule = isWithinTimeWindow(now, a.ruleStart, a.ruleEnd) ? 0 : 1;
    const bInRule = isWithinTimeWindow(now, b.ruleStart, b.ruleEnd) ? 0 : 1;
    if (aInRule !== bInRule) return aInRule - bInRule;
    return a.sortOrder - b.sortOrder;
  });
  return scored[0];
}

function findNextUpcomingButtonForKid(
  buttons: RoutineButtonConfig[],
  activeMode: RoutineSystemConfig['activeMode'],
  kidPin: string,
  now: Date
): RoutineButtonConfig | undefined {
  const curMin = now.getHours() * 60 + now.getMinutes();
  const eligible = buttons
    .filter((b) => {
      if (!b.enabled) return false;
      if (!b.memberPins.includes(kidPin)) return false;
      const modeMatch = b.isSueaOnly ? true : b.mode === activeMode;
      if (!modeMatch) return false;
      return isButtonScheduledDay(b, now);
    })
    .sort((a, b) => parseHHMMToMinutes(a.showStart) - parseHHMMToMinutes(b.showStart));

  return (
    eligible.find((b) => parseHHMMToMinutes(b.showStart) > curMin) || eligible[0]
  );
}

export function KidQuickCheckinPage({
  routineConfig,
  routineConfigLoaded,
  logs,
  morningCheckins,
  cardType = 'primary',
  dynamicToken = null,
  hasDynamicToken = false,
  persistentToken = null,
  hasPersistentToken = false,
  onBackHome,
}: KidQuickCheckinPageProps) {
  const [pinInput, setPinInput] = useState('');
  const [pinShake, setPinShake] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [resultState, setResultState] = useState<CheckinScreenResult | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [tokenExpired, setTokenExpired] = useState(() =>
    hasDynamicToken ? !validateDynamicQrToken(dynamicToken, Date.now()).valid : false
  );
  const [persistentSession, setPersistentSession] =
    useState<PersistentQrSessionRecord | null>(null);
  const [persistentSessionLoaded, setPersistentSessionLoaded] = useState(
    () => !hasPersistentToken
  );
  const [freshConfig, setFreshConfig] = useState<RoutineSystemConfig | null>(
    null
  );
  const [cardFetchSettled, setCardFetchSettled] = useState(
    () => hasDynamicToken || hasPersistentToken || routineConfigLoaded
  );

  const optimisticDoneRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (!hasPersistentToken) {
      setPersistentSessionLoaded(true);
      return;
    }
    setPersistentSessionLoaded(false);
    const unsub = subscribePersistentQrSession(
      (s) => {
        setPersistentSession(s);
        setPersistentSessionLoaded(true);
      },
      () => {
        setPersistentSessionLoaded(true);
      }
    );
    return () => {
      unsub();
    };
  }, [hasPersistentToken]);

  useEffect(() => {
    if (hasDynamicToken || hasPersistentToken) {
      setCardFetchSettled(true);
      return;
    }
    let cancelled = false;
    void fetchRoutineConfig()
      .then((cfg) => {
        if (!cancelled) {
          setFreshConfig(cfg);
          setCardFetchSettled(true);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCardFetchSettled(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [hasDynamicToken, hasPersistentToken, cardType]);

  useEffect(() => {
    const checkNowMs = Date.now();
    setNow(new Date(checkNowMs));
    setTokenExpired(
      hasDynamicToken ? !validateDynamicQrToken(dynamicToken, checkNowMs).valid : false
    );
    const clockTimer = window.setInterval(() => {
      const tickMs = Date.now();
      setNow(new Date(tickMs));
      if (hasDynamicToken) {
        const res = validateDynamicQrToken(dynamicToken, tickMs);
        if (!res.valid) {
          setTokenExpired(true);
        }
      }
    }, 2000);
    return () => window.clearInterval(clockTimer);
  }, [hasDynamicToken, dynamicToken]);

  const clearResultNow = () => {
    setResultState(null);
    setPinInput('');
    setErrorMsg('');
  };

  const triggerShakeError = (msg: string) => {
    setErrorMsg(msg);
    setPinShake(true);
    window.setTimeout(() => {
      setPinShake(false);
      setPinInput('');
    }, 450);
  };

  const activeConfigNow = useMemo(
    () => (routineConfigLoaded ? routineConfig : freshConfig ?? routineConfig),
    [routineConfigLoaded, routineConfig, freshConfig]
  );

  const isCardStatusReady =
    hasDynamicToken || hasPersistentToken || routineConfigLoaded || cardFetchSettled;

  const isPersistentTokenInvalid = useMemo(() => {
    if (!hasPersistentToken) return false;
    if (!persistentSessionLoaded) return false;
    const cleanScanned = (persistentToken || '').trim().toUpperCase();
    if (!cleanScanned) return true;
    if (!persistentSession || !persistentSession.isActive) return true;
    return (
      String(persistentSession.manualToken || '').trim().toUpperCase() !==
      cleanScanned
    );
  }, [
    hasPersistentToken,
    persistentSessionLoaded,
    persistentToken,
    persistentSession,
  ]);

  const isScannedCardDisabled = useMemo(() => {
    if (hasDynamicToken || hasPersistentToken) return false;
    if (!isCardStatusReady) return false;
    if (cardType === 'backup') {
      return !activeConfigNow.kidQrBackupEnabled;
    }
    return activeConfigNow.kidQrPrimaryEnabled === false;
  }, [
    hasDynamicToken,
    hasPersistentToken,
    isCardStatusReady,
    cardType,
    activeConfigNow,
  ]);

  const handlePinComplete = async (fullPin: string) => {
    if (hasDynamicToken) {
      const tokenCheck = validateDynamicQrToken(dynamicToken, Date.now());
      if (!tokenCheck.valid) {
        setTokenExpired(true);
        setPinInput('');
        setErrorMsg('');
        return;
      }
    }
    if (hasPersistentToken) {
      const latestSession = await fetchPersistentQrSession().catch(
        () => persistentSession
      );
      setPersistentSession(latestSession);
      setPersistentSessionLoaded(true);
      const cleanScanned = (persistentToken || '').trim().toUpperCase();
      const validPersistent =
        Boolean(latestSession?.isActive) &&
        cleanScanned.length >= 6 &&
        String(latestSession?.manualToken || '').trim().toUpperCase() ===
          cleanScanned;
      if (!validPersistent) {
        setPinInput('');
        setErrorMsg('');
        return;
      }
    }

    setBusy(true);
    setErrorMsg('');

    try {
      let user: BarnhemUser | null = null;
      if (fullPin === '1942') {
        user = {
          userId: '1942',
          nickname: 'ผู้ดูแลระบบ',
          role: 'staff',
          pin: '1942',
          isMasterAdmin: true,
        };
      } else {
        user = await getUserByPin(fullPin);
      }

      if (!user) {
        triggerShakeError('ไม่พบรหัส PIN 4 หลักนี้ในระบบ กรุณาลองใหม่อีกครั้ง');
        return;
      }

      if (user.role !== 'kid') {
        triggerShakeError(
          `รหัสนี้เป็นของพี่เลี้ยง/ผู้ใหญ่ (${user.nickname}) กรุณาใช้รหัส PIN ของน้องๆ`
        );
        return;
      }

      // Read fresh routine_config from Firestore to verify card status & latest buttons
      let effectiveConfig = activeConfigNow;
      try {
        const latestConfig = await fetchRoutineConfig();
        setFreshConfig(latestConfig);
        effectiveConfig = latestConfig;
      } catch {
        // Fallback cleanly to current live listener state config
      }

      if (!hasDynamicToken && !hasPersistentToken) {
        const cardEnabled =
          cardType === 'backup'
            ? Boolean(effectiveConfig.kidQrBackupEnabled)
            : effectiveConfig.kidQrPrimaryEnabled !== false;
        if (!cardEnabled) {
          setPinInput('');
          setErrorMsg('');
          return;
        }
      }

      const checkNow = new Date();
      const dateKey = formatDateKeyLocal(checkNow);
      const weekCycleKey = getWeekCycleKey(checkNow);
      const kidEmoji = getKidEmoji(user.pin);

      // Find all routine buttons visible RIGHT NOW that belong to this kid
      const visibleKidButtons = effectiveConfig.buttons
        .filter(
          (btn) =>
            btn.memberPins.includes(user.pin) &&
            isButtonVisibleNow(btn, effectiveConfig.activeMode, checkNow)
        )
        .sort((a, b) => a.sortOrder - b.sortOrder);

      if (visibleKidButtons.length === 0) {
        const nextBtn = findNextUpcomingButtonForKid(
          effectiveConfig.buttons,
          effectiveConfig.activeMode,
          user.pin,
          checkNow
        );
        setPinInput('');
        setResultState({
          kind: 'no_active_window',
          kidName: user.nickname,
          kidEmoji,
          modeLabel: ROUTINE_MODE_LABELS[effectiveConfig.activeMode],
          nextButton: nextBtn,
        });
        return;
      }

      // Filter out buttons already checked in today (via routine_logs, morning_checkins, or optimistic cache)
      const pendingButtons = visibleKidButtons.filter((btn) => {
        const optKey = `${dateKey}_${btn.id}_${user.pin}`;
        if (optimisticDoneRef.current.has(optKey)) return false;
        const donePins = getCompletedPinsForButtonToday(btn.id, dateKey, logs, {
          isWakeupButton: isWakeupRoutineButton(btn),
          morningCheckins,
        });
        return !donePins.has(user.pin);
      });

      if (pendingButtons.length === 0) {
        const alreadyBtn = visibleKidButtons[0];
        setPinInput('');
        setResultState({
          kind: 'already_done',
          kidName: user.nickname,
          kidEmoji,
          buttonEmoji: alreadyBtn.emoji,
          buttonTitle: alreadyBtn.title,
        });
        return;
      }

      const targetBtn = pickBestMatchingButton(pendingButtons, checkNow);
      const lateness = evaluateRoutineLateness(targetBtn, checkNow);
      const optKey = `${dateKey}_${targetBtn.id}_${user.pin}`;
      optimisticDoneRef.current.add(optKey);

      try {
        await submitRoutineLog({
          weekCycleKey,
          dateKey,
          buttonId: targetBtn.id,
          buttonTitle: targetBtn.title,
          mode: targetBtn.mode,
          userId: user.pin,
          nickname: user.nickname,
          verifiedByMethod: 'name_then_pin',
          pressedAtMs: checkNow.getTime(),
          isLate: lateness.isLate,
          lateMinutes: lateness.lateMinutes,
          penaltyType: lateness.penaltyType,
          penaltyLabel: lateness.penaltyLabel,
          fineBaht: lateness.fineBaht,
          note: hasDynamicToken
            ? 'สแกน QR สดเปลี่ยนรหัสทุก 1 นาที (?checkin=kid)'
            : cardType === 'backup'
            ? 'สแกน QR บัตรสำรอง (?checkin=kid-backup)'
            : 'สแกน QR เช็กอินด่วน (?checkin=kid)',
        });
      } catch (err) {
        optimisticDoneRef.current.delete(optKey);
        throw err;
      }

      setPinInput('');
      setResultState({
        kind: 'success',
        kidName: user.nickname,
        kidEmoji,
        buttonEmoji: targetBtn.emoji,
        buttonTitle: targetBtn.title,
        timeText: formatThaiClock(checkNow),
        penaltyLabel: lateness.penaltyLabel,
        isLate: lateness.isLate,
        extraCompletedCount: pendingButtons.length - 1,
      });
    } catch (err) {
      triggerShakeError(
        err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ กรุณาลองใหม่อีกครั้ง'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (busy || resultState || pinInput.length >= 4) return;
    const next = pinInput + digit;
    setPinInput(next);
    setErrorMsg('');
    if (next.length === 4) {
      void handlePinComplete(next);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (resultState) {
        if (e.key === 'Escape') {
          e.preventDefault();
          clearResultNow();
        }
        return;
      }
      if (busy || tokenExpired || !isCardStatusReady || isScannedCardDisabled)
        return;
      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        handleDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setPinInput((p) => p.slice(0, -1));
      } else if (e.key === 'Escape') {
        setPinInput('');
        setErrorMsg('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Full Green Success Popup (stays visible until the kid taps the top-right X button)
  if (resultState?.kind === 'success') {
    return (
      <main className="min-h-screen bg-[#287863] text-white flex flex-col items-center justify-center p-5 sm:p-8 select-none">
        <div
          role="dialog"
          aria-modal="true"
          aria-label="สแกนเช็กอินเสร็จเรียบร้อยแล้ว"
          className="relative w-full max-w-md rounded-3xl bg-white text-[#1F4B42] p-6 pt-12 sm:p-8 sm:pt-12 shadow-2xl border-4 border-[#B6E4D4] text-center space-y-5 animate-scale-in"
        >
          <button
            type="button"
            onClick={clearResultNow}
            aria-label="ปิดหน้าต่าง"
            title="ปิด"
            className="absolute top-3.5 right-3.5 min-w-[44px] min-h-[44px] rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] text-[#1F5A4F] hover:bg-[#D8EFE7] active:scale-95 flex items-center justify-center cursor-pointer transition-all"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>

          <div className="w-20 h-20 rounded-full bg-[#E3F3EE] text-[#287863] mx-auto flex items-center justify-center shadow-inner">
            <CheckCircle2 className="w-12 h-12 stroke-[2.5]" />
          </div>

          <div className="space-y-1.5">
            <div className="inline-flex items-center gap-2 text-2xl sm:text-3xl font-bold font-display text-[#1F5A4F]">
              <span>{resultState.kidEmoji}</span>
              <span>{resultState.kidName}</span>
            </div>
            <p className="text-base sm:text-lg font-bold text-[#287863]">
              สแกนเช็กอินเสร็จแล้ว!
            </p>
          </div>

          <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] p-4 space-y-1.5">
            <div className="text-base font-bold text-[#4A2E20] flex items-center justify-center gap-2">
              <span className="text-xl">{resultState.buttonEmoji}</span>
              <span>{resultState.buttonTitle}</span>
            </div>
            <div className="text-xs font-semibold text-[#5C3A21] tabular-nums">
              เวลาบันทึก {resultState.timeText} ·{' '}
              <span
                className={
                  resultState.isLate ? 'text-[#C84252] font-bold' : 'text-[#287863] font-bold'
                }
              >
                {resultState.penaltyLabel}
              </span>
            </div>
            {resultState.extraCompletedCount > 0 && (
              <p className="text-[11px] text-[#388575] font-semibold pt-0.5">
                ยังมีปุ่มอื่นที่เปิดอยู่ตอนนี้ ปิดหน้าต่างนี้แล้วกดรหัส PIN เพื่อเช็กอินต่อได้
              </p>
            )}
          </div>

          <p className="text-xs font-semibold text-[#5C7A71]">
            กดปุ่ม × มุมขวาบนเพื่อปิดหน้าต่างนี้เมื่อดูเสร็จแล้ว
          </p>
        </div>
      </main>
    );
  }

  // Friendly Already Checked-In / No Active Window Notice Popup (stays until closed via X button)
  if (resultState) {
    const isAlready = resultState.kind === 'already_done';
    return (
      <main
        className={`min-h-screen flex flex-col items-center justify-center p-5 sm:p-8 select-none ${
          isAlready ? 'bg-[#388575] text-white' : 'bg-[#FFF3E8] text-[#4A2E20]'
        }`}
      >
        <div
          role="dialog"
          aria-modal="true"
          className="relative w-full max-w-md rounded-3xl bg-white text-[#4A2E20] p-6 pt-12 sm:p-8 sm:pt-12 shadow-xl border-2 border-[#EAD5C3] text-center space-y-4 animate-scale-in"
        >
          <button
            type="button"
            onClick={clearResultNow}
            aria-label="ปิดหน้าต่าง"
            title="ปิด"
            className="absolute top-3.5 right-3.5 min-w-[44px] min-h-[44px] rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] hover:bg-[#FCE8EB] active:scale-95 flex items-center justify-center cursor-pointer transition-all"
          >
            <X className="w-5 h-5 stroke-[2.5]" />
          </button>

          <div className="text-4xl">{resultState.kidEmoji}</div>
          <h2 className="text-xl font-bold font-display">
            สวัสดี {resultState.kidName}
          </h2>

          {isAlready ? (
            <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] p-4 space-y-1">
              <p className="text-sm font-bold text-[#287863]">
                {resultState.buttonEmoji} {resultState.buttonTitle}
              </p>
              <p className="text-xs font-semibold text-[#1F5A4F]">
                สแกนเช็กอินรอบนี้เสร็จแล้วเรียบร้อยค่ะ (ไม่ต้องกดซ้ำ)
              </p>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-4 space-y-1.5">
              <p className="text-sm font-bold text-[#C85A2B]">
                ยังไม่มีปุ่มคำสั่งที่เปิดให้เช็กอินในเวลานี้
              </p>
              <p className="text-xs text-[#7C5C4C]">
                {resultState.modeLabel} · เวลาปัจจุบัน {formatThaiClock(now)}
              </p>
              {resultState.nextButton && (
                <p className="text-xs font-semibold text-[#4A2E20] pt-1">
                  รอบถัดไป: {resultState.nextButton.emoji}{' '}
                  {resultState.nextButton.title} ({resultState.nextButton.showStart}–
                  {resultState.nextButton.showEnd} น.)
                </p>
              )}
            </div>
          )}

          <p className="text-xs text-[#7C5C4C]">
            กดปุ่ม × มุมขวาบนเพื่อปิดหน้าต่างนี้
          </p>
        </div>
      </main>
    );
  }

  // Expired Dynamic QR Alert Screen (blocks stale / forwarded screenshots)
  if (hasDynamicToken && tokenExpired && !resultState) {
    return (
      <main className="min-h-screen bg-[#FCE8EB] text-[#4A2E20] flex flex-col items-center justify-center p-5 sm:p-8 select-none">
        <div className="w-full max-w-md space-y-4">
          {onBackHome && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onBackHome}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white border border-[#EFAFB7] text-xs font-bold text-[#8F2835] inline-flex items-center gap-1.5 hover:bg-[#FFF9FA] cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>กลับหน้าหลัก</span>
              </button>
            </div>
          )}

          <div className="rounded-3xl bg-white border-2 border-[#D65A69] p-6 sm:p-8 shadow-xl text-center space-y-5 animate-scale-in">
            <div className="w-20 h-20 rounded-full bg-[#FCE8EB] text-[#C84252] mx-auto flex items-center justify-center border-2 border-[#EFAFB7]">
              <AlertTriangle className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[#8F2835] font-display text-balance">
                QR Code หมดอายุแล้ว กรุณาสแกนใหม่จากหน้าจอปัจจุบัน
              </h1>
              <p className="text-xs sm:text-sm text-[#5C3A21] leading-relaxed">
                รหัส QR สดจะเปลี่ยนใหม่ทุก 1 นาที ไม่สามารถใช้รูปถ่ายย้อนหลังหรือลิงก์เดิมซ้ำได้
              </p>
            </div>

            <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-4 text-xs text-[#7C5C4C] space-y-1">
              <p className="font-bold text-[#4A2E20]">วิธีเช็กอินที่ถูกต้อง</p>
              <p>
                เปิดกล้องมือถือหรือ LINE สแกน QR Code จากหน้าจอแท็บเล็ตของรุ่นพี่หรือป้าย QR ของพี่เลี้ยงใหม่อีกครั้ง
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // Checking Creator-Controlled Persistent QR Status in Firebase
  if (hasPersistentToken && !persistentSessionLoaded && !resultState) {
    return (
      <main className="min-h-screen bg-[#FFF9F2] text-[#4A2E20] flex flex-col items-center justify-center p-5 select-none">
        <div className="w-full max-w-sm rounded-3xl bg-white border-2 border-[#EDD8C7] p-7 shadow-lg text-center space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#FFF3E8] border border-[#EAB865] mx-auto">
            <BearAvatar className="w-11 h-11" />
          </div>
          <p className="text-sm font-bold text-[#4A2E20]">
            กำลังตรวจสอบรหัส QR แช่หน้าจอกับระบบ...
          </p>
          <p className="text-xs text-[#7C5C4C]">รอสักครู่เดียวค่ะ</p>
        </div>
      </main>
    );
  }

  // Rotated / Paused Persistent QR Alert Screen
  if (hasPersistentToken && isPersistentTokenInvalid && !resultState) {
    return (
      <main className="min-h-screen bg-[#FCE8EB] text-[#4A2E20] flex flex-col items-center justify-center p-5 sm:p-8 select-none">
        <div className="w-full max-w-md space-y-4">
          {onBackHome && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onBackHome}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white border border-[#EFAFB7] text-xs font-bold text-[#8F2835] inline-flex items-center gap-1.5 hover:bg-[#FFF9FA] cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>กลับหน้าหลัก</span>
              </button>
            </div>
          )}

          <div className="rounded-3xl bg-white border-2 border-[#D65A69] p-6 sm:p-8 shadow-xl text-center space-y-5 animate-scale-in">
            <div className="w-20 h-20 rounded-full bg-[#FCE8EB] text-[#C84252] mx-auto flex items-center justify-center border-2 border-[#EFAFB7]">
              <AlertTriangle className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[#8F2835] font-display text-balance">
                QR Code นี้ถูกเปลี่ยนหรือปิดใช้งานแล้ว
              </h1>
              <p className="text-xs sm:text-sm text-[#5C3A21] leading-relaxed">
                ผู้สร้างได้เปลี่ยนรหัส QR แช่หน้าจอชุดใหม่หรือปิดใช้งานชั่วคราวแล้ว
                ไม่สามารถใช้รูปถ่ายหรือลิงก์เดิมซ้ำได้
              </p>
            </div>

            <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-4 text-xs text-[#7C5C4C] space-y-1">
              <p className="font-bold text-[#4A2E20]">วิธีเช็กอินที่ถูกต้อง</p>
              <p>
                กรุณาสแกน QR Code ปัจจุบันจากหน้าจอใหม่หรือป้าย QR ของพี่เลี้ยงอีกครั้งค่ะ
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // Checking Lanyard Card Active Status in Firebase before showing PIN keypad
  if (!hasDynamicToken && !hasPersistentToken && !isCardStatusReady && !resultState) {
    return (
      <main className="min-h-screen bg-[#FFF9F2] text-[#4A2E20] flex flex-col items-center justify-center p-5 select-none">
        <div className="w-full max-w-sm rounded-3xl bg-white border-2 border-[#EDD8C7] p-7 shadow-lg text-center space-y-3">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#FCE8EB] border border-[#F2CFD6] mx-auto">
            <BearAvatar className="w-11 h-11" />
          </div>
          <p className="text-sm font-bold text-[#4A2E20]">
            กำลังตรวจสอบสถานะบัตรกับระบบ...
          </p>
          <p className="text-xs text-[#7C5C4C]">รอสักครู่เดียวค่ะ</p>
        </div>
      </main>
    );
  }

  // Disabled / Revoked Lanyard Card Screen
  if (!hasDynamicToken && !hasPersistentToken && isScannedCardDisabled && !resultState) {
    return (
      <main className="min-h-screen bg-[#FCE8EB] text-[#4A2E20] flex flex-col items-center justify-center p-5 sm:p-8 select-none">
        <div className="w-full max-w-md space-y-4">
          {onBackHome && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={onBackHome}
                className="min-h-[40px] px-3.5 py-1.5 rounded-xl bg-white border border-[#EFAFB7] text-xs font-bold text-[#8F2835] inline-flex items-center gap-1.5 hover:bg-[#FFF9FA] cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                <span>กลับหน้าหลัก</span>
              </button>
            </div>
          )}

          <div className="rounded-3xl bg-white border-2 border-[#D65A69] p-6 sm:p-8 shadow-xl text-center space-y-5 animate-scale-in">
            <div className="w-20 h-20 rounded-full bg-[#FCE8EB] text-[#C84252] mx-auto flex items-center justify-center border-2 border-[#EFAFB7]">
              <AlertTriangle className="w-10 h-10" />
            </div>

            <div className="space-y-2">
              <h1 className="text-xl sm:text-2xl font-bold text-[#8F2835] font-display text-balance">
                บัตรนี้ถูกยกเลิกการใช้งานแล้ว กรุณาสแกนจากบัตรปัจจุบันของพี่เลี้ยง
              </h1>
              <p className="text-xs sm:text-sm text-[#5C3A21] leading-relaxed">
                {cardType === 'backup'
                  ? 'บัตรสำรอง BACKUP (?checkin=kid-backup) ยังไม่ถูกเปิดใช้งานในระบบ'
                  : 'บัตรหลัก (?checkin=kid) ถูกปิดใช้งานโดยพี่เลี้ยงแล้ว'}
              </p>
            </div>

            <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-4 text-xs text-[#7C5C4C] space-y-1">
              <p className="font-bold text-[#4A2E20]">ต้องทำอย่างไรต่อ</p>
              <p>
                กรุณาติดต่อพี่เลี้ยงเพื่อสแกน QR Code จากบัตรที่เปิดใช้งานปัจจุบัน หรือจากหน้าจอ QR สดของรุ่นพี่
              </p>
            </div>
          </div>
        </div>
      </main>
    );
  }

  // Clean, Focused 4-Digit Kid PIN Check-in Screen
  return (
    <main className="min-h-screen bg-[#FFF9F2] text-[#4A2E20] flex flex-col items-center justify-center p-4 sm:p-6 select-none">
      <div className="w-full max-w-sm space-y-4">
        {onBackHome && (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onBackHome}
              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#EAD5C3] text-xs font-bold text-[#5C3A21] inline-flex items-center gap-1.5 hover:bg-[#FFF3E8] cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              <span>กลับหน้าหลัก</span>
            </button>
          </div>
        )}

        <div className="rounded-3xl bg-white border-2 border-[#EDD8C7] p-5 sm:p-6 shadow-lg space-y-5">
          {/* Header */}
          <div className="text-center space-y-1.5">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-[#FCE8EB] border border-[#F2CFD6] mx-auto">
              <BearAvatar className="w-11 h-11" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-[#4A2E20] font-display">
              เช็กอินกิจวัตรเด็ก BARNHEM
            </h1>
            <p className="text-xs text-[#7C5C4C] flex items-center justify-center gap-1.5 tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#D65A69]" />
              <span>{ROUTINE_MODE_LABELS[routineConfig.activeMode]}</span>
              <span>·</span>
              <span className="font-bold text-[#4A2E20]">
                {formatThaiClock(now)}
              </span>
            </p>
            {hasDynamicToken && (
              <p className="text-[11px] font-bold text-[#287863] flex items-center justify-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>QR สดรอบปัจจุบัน · ยืนยันเวลาถูกต้อง</span>
              </p>
            )}
          </div>

          {/* 4-Digit PIN Boxes */}
          <div className="space-y-2">
            <p className="text-center text-xs font-bold text-[#5C3A21] flex items-center justify-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#D65A69]" />
              <span>กดรหัส PIN 4 หลักของตัวเอง ระบบบันทึกให้อัตโนมัติ</span>
            </p>
            <div
              className={`grid grid-cols-4 gap-2.5 max-w-[232px] mx-auto ${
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
                        : 'bg-[#FFFDF9] border-[#EAD5C3]'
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
          </div>

          {errorMsg && (
            <div className="rounded-2xl bg-[#FCE8EB] border border-[#EFAFB7] px-3.5 py-2.5 text-center text-xs font-bold text-[#8F2835]">
              {errorMsg}
            </div>
          )}

          {/* Large Touch Numeric Keypad */}
          <div className="grid grid-cols-3 gap-2.5">
            {KEYPAD_DIGITS.map((d) => (
              <button
                key={d}
                type="button"
                disabled={busy}
                onClick={() => handleDigit(d)}
                className="min-h-[58px] rounded-2xl bg-[#FFFDF9] border-2 border-[#EAD5C3] text-2xl font-bold text-[#4A2E20] tabular-nums hover:bg-[#FFF6EE] hover:border-[#D65A69]/60 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
              >
                {d}
              </button>
            ))}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setPinInput('');
                setErrorMsg('');
              }}
              className="min-h-[58px] rounded-2xl bg-[#FFF6EE] border-2 border-[#EAD5C3] text-xs font-bold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>ล้าง</span>
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => handleDigit('0')}
              className="min-h-[58px] rounded-2xl bg-[#FFFDF9] border-2 border-[#EAD5C3] text-2xl font-bold text-[#4A2E20] tabular-nums hover:bg-[#FFF6EE] hover:border-[#D65A69]/60 active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
            >
              0
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setPinInput((p) => p.slice(0, -1))}
              aria-label="ลบตัวเลข"
              className="min-h-[58px] rounded-2xl bg-[#FFF6EE] border-2 border-[#EAD5C3] text-xs font-bold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all cursor-pointer"
            >
              <Delete className="w-4 h-4" />
              <span>ลบ</span>
            </button>
          </div>

          {busy && (
            <p className="text-center text-xs font-bold text-[#388575]">
              กำลังตรวจสอบเวลาและบันทึกข้อมูล...
            </p>
          )}
        </div>
      </div>
    </main>
  );
}
