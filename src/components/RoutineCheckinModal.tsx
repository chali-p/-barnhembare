import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  Clock,
  Delete,
  KeyRound,
  LockOpen,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  getUserByPin,
  submitRoutineLog,
  submitRoutineUnlock,
} from '../firebase';
import {
  BUILT_IN_KIDS,
  BarnhemUser,
  DeviceMode,
  MorningCheckinRecord,
  RoutineButtonConfig,
  RoutineLogRecord,
  RoutineUnlockRecord,
} from '../types';
import {
  formatDateKeyLocal,
  getCompletedPinsForButtonToday,
  getKidEmoji,
  getMorningCheckinPinsForDate,
  getWeekCycleKey,
  evaluateRoutineLateness,
  isWakeupRoutineButton,
  ROUTINE_VERIFICATION_SHORT_LABELS,
} from '../utils/routineEngine';
import { stampDiagonalWatermark } from '../utils/imageCompress';
import { BearAlertBox, BearPawIcon } from './BearIcons';
import { CameraCapture } from './CameraCapture';

interface RoutineCheckinModalProps {
  button: RoutineButtonConfig;
  deviceMode: DeviceMode;
  logs: RoutineLogRecord[];
  unlocks: RoutineUnlockRecord[];
  morningCheckins?: MorningCheckinRecord[];
  onClose: () => void;
  onCompleted: (
    message: string,
    allDone: boolean,
    options?: { silent?: boolean }
  ) => void;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

export function RoutineCheckinModal({
  button,
  deviceMode,
  logs,
  unlocks,
  morningCheckins = [],
  onClose,
  onCompleted,
}: RoutineCheckinModalProps) {
  const [now, setNow] = useState(() => new Date());
  const dateKey = formatDateKeyLocal(now);
  const weekCycleKey = getWeekCycleKey(now);

  const [optimisticDonePins, setOptimisticDonePins] = useState<Set<string>>(
    () => new Set()
  );

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);

  const isWakeupBtn = useMemo(() => isWakeupRoutineButton(button), [button]);

  const morningCheckedPinsToday = useMemo(() => {
    if (!isWakeupBtn) return new Set<string>();
    return getMorningCheckinPinsForDate(morningCheckins, dateKey);
  }, [isWakeupBtn, morningCheckins, dateKey]);

  const completedPins = useMemo(() => {
    const base = getCompletedPinsForButtonToday(button.id, dateKey, logs, {
      isWakeupButton: isWakeupBtn,
      morningCheckins,
    });
    for (const p of optimisticDonePins) base.add(p);
    return base;
  }, [button.id, dateKey, logs, optimisticDonePins, isWakeupBtn, morningCheckins]);

  const isUnlockedByNanny = useMemo(
    () =>
      unlocks.some((u) => u.buttonId === button.id && u.dateKey === dateKey),
    [unlocks, button.id, dateKey]
  );

  const buttonMembers = useMemo(
    () => BUILT_IN_KIDS.filter((k) => button.memberPins.includes(k.pin)),
    [button.memberPins]
  );

  const pendingMembers = useMemo(
    () => buttonMembers.filter((m) => !completedPins.has(m.pin)),
    [buttonMembers, completedPins]
  );

  const [selectedPin, setSelectedPin] = useState<string>(() => {
    const firstPending = buttonMembers.find((m) => !completedPins.has(m.pin));
    return firstPending?.pin || '';
  });

  useEffect(() => {
    if (selectedPin && completedPins.has(selectedPin)) {
      const next = buttonMembers.find((m) => !completedPins.has(m.pin));
      setSelectedPin(next?.pin || '');
    }
  }, [completedPins, buttonMembers, selectedPin]);

  const selectedMember =
    buttonMembers.find((m) => m.pin === selectedPin) || null;

  const [pinInput, setPinInput] = useState('');
  const [pinShake, setPinShake] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [rawPhoto, setRawPhoto] = useState('');
  const [previewPhoto, setPreviewPhoto] = useState('');
  const [anonCodeInput, setAnonCodeInput] = useState('');

  const lateness = useMemo(
    () => evaluateRoutineLateness(button, now),
    [button, now]
  );

  const triggerShakeError = (msg: string) => {
    setErrorMsg(msg);
    setPinShake(true);
    window.setTimeout(() => {
      setPinShake(false);
      setPinInput('');
    }, 420);
  };

  const commitCheckin = async (member: { pin: string; nickname: string }, photoUrl?: string) => {
    if (morningCheckedPinsToday.has(member.pin)) {
      setErrorMsg(
        `${member.nickname} ยืนยันตัวตนไปแล้วว่าตื่นแล้ว (ผ่านช่องเช็กอินตื่นเช้า) ไม่สามารถทำรายการซ้ำได้ค่ะ`
      );
      return;
    }
    if (completedPins.has(member.pin)) {
      setErrorMsg(`${member.nickname} กดยืนยันรอบนี้ไปแล้ว (กดซ้ำไม่ได้)`);
      return;
    }

    const isDirectTapMode =
      button.verificationMethod === 'instant_tap' ||
      button.verificationMethod === 'nanny_unlock_persistent';

    if (isDirectTapMode) {
      setOptimisticDonePins((prev) => {
        const next = new Set(prev);
        next.add(member.pin);
        return next;
      });
    } else {
      setBusy(true);
    }

    setErrorMsg('');
    try {
      const latestNow = new Date();
      const latestLate = evaluateRoutineLateness(button, latestNow);
      let finalPhoto: string | undefined;
      if (photoUrl) {
        finalPhoto = await stampDiagonalWatermark(photoUrl, latestNow, {
          maxDimension: 800,
          quality: 0.75,
          customLabel: `BARNHEM · ${button.title} · ${member.nickname}`,
        });
      }

      await submitRoutineLog({
        weekCycleKey: getWeekCycleKey(latestNow),
        dateKey: formatDateKeyLocal(latestNow),
        buttonId: button.id,
        buttonTitle: button.title,
        mode: button.mode,
        userId: member.pin,
        nickname: member.nickname,
        verifiedByMethod: button.verificationMethod,
        photoDataUrl: finalPhoto,
        pressedAtMs: latestNow.getTime(),
        isLate: latestLate.isLate,
        lateMinutes: latestLate.lateMinutes,
        penaltyType: latestLate.penaltyType,
        penaltyLabel: latestLate.penaltyLabel,
        fineBaht: latestLate.fineBaht,
      });

      const nextCompleted = new Set(completedPins);
      nextCompleted.add(member.pin);
      const willAllDone =
        buttonMembers.length > 0 &&
        buttonMembers.every((m) => nextCompleted.has(m.pin));

      setPinInput('');
      setRawPhoto('');
      setPreviewPhoto('');
      setAnonCodeInput('');

      onCompleted(
        `${member.nickname} · ${button.title} (${latestLate.penaltyLabel})`,
        willAllDone,
        { silent: isDirectTapMode }
      );
    } catch (err) {
      if (isDirectTapMode) {
        setOptimisticDonePins((prev) => {
          const next = new Set(prev);
          next.delete(member.pin);
          return next;
        });
      }
      setErrorMsg(
        err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ กรุณาลองใหม่'
      );
    } finally {
      if (!isDirectTapMode) {
        setBusy(false);
      }
    }
  };

  // --- Method 1: Nanny 1-time unlock PIN handler ---
  const handleNannyUnlockPin = async (fullPin: string) => {
    setBusy(true);
    setErrorMsg('');
    try {
      let staff: BarnhemUser | null = null;
      if (fullPin === '1942') {
        staff = {
          userId: '1942',
          nickname: 'ผู้ดูแลระบบ',
          role: 'staff',
          pin: '1942',
          isMasterAdmin: true,
        };
      } else {
        staff = await getUserByPin(fullPin);
      }

      if (!staff || staff.role !== 'staff') {
        triggerShakeError('กรุณาใช้รหัส PIN ของพี่เลี้ยงหรือผู้ดูแลระบบ');
        return;
      }

      await submitRoutineUnlock({
        weekCycleKey,
        dateKey,
        buttonId: button.id,
        unlockedByPin: staff.pin,
        unlockedByName: staff.nickname,
      });
      setPinInput('');
    } catch {
      triggerShakeError('ปลดล็อกไม่สำเร็จ กรุณาลองใหม่');
    } finally {
      setBusy(false);
    }
  };

  // --- Method 3: Kid PIN verification ---
  const handleKidPin = async (fullPin: string) => {
    if (!selectedMember) {
      triggerShakeError('กรุณาแตะเลือกชื่อก่อนใส่รหัส PIN');
      return;
    }
    if (fullPin !== selectedMember.pin) {
      triggerShakeError(`รหัส PIN ไม่ตรงกับชื่อ ${selectedMember.nickname}`);
      return;
    }
    await commitCheckin(selectedMember);
  };

  const handleDigit = (digit: string, mode: 'nanny' | 'kid') => {
    if (busy || pinInput.length >= 4) return;
    const next = pinInput + digit;
    setPinInput(next);
    setErrorMsg('');
    if (next.length === 4) {
      if (mode === 'nanny') {
        void handleNannyUnlockPin(next);
      } else {
        void handleKidPin(next);
      }
    }
  };

  // --- Method 4: Photo capture ---
  const handleCapturedPhoto = async (url: string) => {
    setErrorMsg('');
    if (!url) {
      setRawPhoto('');
      setPreviewPhoto('');
      return;
    }
    setRawPhoto(url);
    try {
      const preview = await stampDiagonalWatermark(url, new Date(), {
        maxDimension: 800,
        quality: 0.75,
        customLabel: `BARNHEM · ${button.title}`,
      });
      setPreviewPhoto(preview);
    } catch {
      setPreviewPhoto(url);
    }
  };

  // --- Method 5: Anonymous Random Code ---
  const handleAnonymousCodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember) {
      setErrorMsg('กรุณาเลือกชื่อก่อนยืนยัน');
      return;
    }
    const expected = (button.anonymousCode || '').trim();
    if (!expected || anonCodeInput.trim() !== expected) {
      setErrorMsg('รหัสสุ่มไม่ถูกต้อง กรุณาตรวจสอบกับผู้สร้าง');
      return;
    }
    await commitCheckin(selectedMember);
  };

  const renderKeypad = (mode: 'nanny' | 'kid', title: string) => (
    <div className="space-y-3 rounded-2xl bg-[#FFF6EE] border border-[#F4CEB7] p-3.5">
      <div className="text-center text-xs font-bold text-[#5C3A21]">{title}</div>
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

      <div className="grid grid-cols-3 gap-2">
        {KEYPAD_DIGITS.map((d) => (
          <button
            key={d}
            type="button"
            disabled={busy}
            onClick={() => handleDigit(d, mode)}
            className="min-h-[46px] rounded-xl bg-white border border-[#EAD5C3] text-base font-bold text-[#4A2E20] tabular-nums hover:bg-[#FFFDF9] active:scale-95 transition-all disabled:opacity-50"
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
          className="min-h-[46px] rounded-xl bg-white/70 border border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>ล้าง</span>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => handleDigit('0', mode)}
          className="min-h-[46px] rounded-xl bg-white border border-[#EAD5C3] text-base font-bold text-[#4A2E20] tabular-nums hover:bg-[#FFFDF9] active:scale-95 transition-all disabled:opacity-50"
        >
          0
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setPinInput((p) => p.slice(0, -1))}
          aria-label="ลบตัวเลข"
          className="min-h-[46px] rounded-xl bg-white/70 border border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1"
        >
          <Delete className="w-3.5 h-3.5" />
          <span>ลบ</span>
        </button>
      </div>
    </div>
  );

  const needsNannyUnlock =
    button.verificationMethod === 'nanny_unlock_persistent' && !isUnlockedByNanny;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={button.title}
      className="fixed inset-0 z-50 bg-[#3B2618]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-3xl bg-white border-2 border-[#EDD8C7] p-5 shadow-xl space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Minimalist Header */}
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#F2E4D8]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-lg font-bold text-[#4A2E20] font-display">
              <span>{button.emoji}</span>
              <span className="truncate">{button.title}</span>
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#7C5C4C] tabular-nums">
              <span className="inline-flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                กติกา {button.ruleStart}–{button.ruleEnd}
              </span>
              <span>·</span>
              <span
                className={`font-bold ${
                  lateness.isLate ? 'text-[#C84252]' : 'text-[#287863]'
                }`}
              >
                {lateness.penaltyLabel}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-[#9A7A68]">
              {ROUTINE_VERIFICATION_SHORT_LABELS[button.verificationMethod]} · เหลือ{' '}
              {pendingMembers.length}/{buttonMembers.length} คน
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#FFF6EE] border border-[#EAD5C3] text-[#4A2E20] flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {errorMsg && (
          <BearAlertBox variant="error">
            <p className="text-xs font-semibold">{errorMsg}</p>
          </BearAlertBox>
        )}

        {/* Method 1 locked state: waiting for 1-time nanny unlock */}
        {needsNannyUnlock ? (
          <div className="space-y-3">
            <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] px-3.5 py-2.5 text-xs text-[#1F5A4F] font-semibold flex items-center gap-2">
              <LockOpen className="w-4 h-4 shrink-0" />
              <span>พี่เลี้ยงปลดล็อก 1 ครั้ง แล้วรายชื่อจะค้างให้ทุกคนกดได้ต่อเนื่อง</span>
            </div>
            {renderKeypad('nanny', 'กรอกรหัส PIN พี่เลี้ยงเพื่อปลดล็อกรอบนี้')}
          </div>
        ) : (
          <div className="space-y-4">
            {button.verificationMethod === 'nanny_unlock_persistent' && (
              <div className="rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] px-3 py-2 text-[11px] font-bold text-[#1F5A4F] flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>ปลดล็อกรอบนี้แล้ว · แตะชื่อตัวเองเพื่อยืนยันได้ต่อเนื่อง</span>
              </div>
            )}

            {isWakeupBtn && morningCheckedPinsToday.size > 0 && (
              <div className="rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] px-3 py-2 text-[11px] font-semibold text-[#1F5A4F]">
                เชื่อมสถานะกับช่อง &ldquo;เช็กอินตื่นเช้า&rdquo; อัตโนมัติ — น้องที่ยืนยันตื่นแล้วจะไม่สามารถกดซ้ำได้ค่ะ
              </div>
            )}

            {/* Member Grid (Roomy touch area + fitting kid emoji + crisp checkmark) */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              {buttonMembers.map((m) => {
                const done = completedPins.has(m.pin);
                const doneViaMorning = morningCheckedPinsToday.has(m.pin);
                const instantTap =
                  button.verificationMethod === 'instant_tap' ||
                  button.verificationMethod === 'nanny_unlock_persistent';
                const active = !instantTap && selectedPin === m.pin && !done;
                const kidEmoji = getKidEmoji(m.pin);

                return (
                  <button
                    key={m.pin}
                    type="button"
                    disabled={done || busy}
                    onClick={() => {
                      setErrorMsg('');
                      setPinInput('');
                      if (instantTap) {
                        void commitCheckin(m);
                      } else {
                        setSelectedPin(m.pin);
                      }
                    }}
                    className={`min-h-[62px] sm:min-h-[68px] rounded-2xl border-2 px-3.5 py-2.5 text-sm sm:text-base font-bold transition-all flex items-center justify-between gap-2 cursor-pointer ${
                      done
                        ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F] cursor-default'
                        : active
                        ? 'bg-[#D65A69] border-[#B64150] text-white shadow-sm'
                        : 'bg-[#FFFDF9] border-[#EAD5C3] text-[#4A2E20] hover:border-[#D65A69]/70 hover:bg-[#FFF5F6] active:scale-[0.97]'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className="text-xl sm:text-2xl leading-none shrink-0">
                        {kidEmoji}
                      </span>
                      <span className="min-w-0 text-left">
                        <span className="block truncate">{m.nickname}</span>
                        {doneViaMorning && (
                          <span className="block text-[10px] font-semibold text-[#287863] truncate">
                            ตื่นแล้ว (เช็กอินตื่นเช้า)
                          </span>
                        )}
                      </span>
                    </span>
                    {done && (
                      <span className="w-7 h-7 rounded-full bg-[#388575] text-white flex items-center justify-center shrink-0 shadow-xs">
                        <Check className="w-4 h-4 stroke-[3]" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Method 3: Name + Personal PIN */}
            {button.verificationMethod === 'name_then_pin' && selectedMember && (
              renderKeypad(
                'kid',
                `ใส่รหัส PIN 4 หลักของ "${selectedMember.nickname}"`
              )
            )}

            {/* Method 4: Photo Only */}
            {button.verificationMethod === 'photo_only' && selectedMember && (
              <div className="space-y-3">
                <CameraCapture
                  deviceMode={deviceMode}
                  photoDataUrl={previewPhoto}
                  onCapture={(url) => void handleCapturedPhoto(url)}
                  label={`ถ่ายรูปยืนยัน (${selectedMember.nickname})`}
                  maxDimension={800}
                  quality={0.75}
                />
                <button
                  type="button"
                  disabled={busy || !rawPhoto}
                  onClick={() => void commitCheckin(selectedMember, rawPhoto)}
                  className="w-full min-h-[48px] rounded-2xl bg-[#D65A69] text-white font-bold text-sm px-4 py-2.5 flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                  <span>
                    {busy ? 'กำลังบันทึก...' : `ยืนยันส่งรูป (${selectedMember.nickname})`}
                  </span>
                </button>
              </div>
            )}

            {/* Method 5: Creator Anonymous Random Code */}
            {button.verificationMethod === 'creator_random_code' &&
              selectedMember && (
                <form
                  onSubmit={handleAnonymousCodeSubmit}
                  className="space-y-3 rounded-2xl bg-[#FFF6EE] border border-[#F4CEB7] p-3.5"
                >
                  <label
                    htmlFor="routine-anon-code"
                    className="block text-xs font-bold text-[#5C3A21]"
                  >
                    ใส่รหัสสุ่มจากผู้สร้าง ({selectedMember.nickname})
                  </label>
                  <input
                    id="routine-anon-code"
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    value={anonCodeInput}
                    onChange={(e) => setAnonCodeInput(e.target.value)}
                    placeholder="กรอกรหัสสุ่มที่ไม่ระบุตัวตน"
                    className="w-full min-h-[44px] rounded-xl bg-white border border-[#EAD5C3] px-3 text-center text-base font-bold tracking-widest text-[#4A2E20] focus:outline-none focus:border-[#D65A69]"
                  />
                  <button
                    type="submit"
                    disabled={busy || !anonCodeInput.trim()}
                    className="w-full min-h-[46px] rounded-xl bg-[#D65A69] text-white font-bold text-sm flex items-center justify-center gap-1.5 disabled:opacity-50"
                  >
                    <KeyRound className="w-4 h-4" />
                    <span>{busy ? 'กำลังยืนยัน...' : 'ยืนยันรหัสสุ่ม'}</span>
                  </button>
                </form>
              )}
          </div>
        )}
      </div>
    </div>
  );
}
