import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  KeyRound,
  Lock,
  PauseCircle,
  PlayCircle,
  QrCode,
  RefreshCw,
  ShieldAlert,
  Unlock,
  X,
} from 'lucide-react';
import {
  rotatePersistentQrSessionAsCreator,
  setPersistentQrActiveAsCreator,
  subscribePersistentQrSession,
  verifyCreatorPinInFirebase,
} from '../firebase';
import {
  MorningCheckinRecord,
  PersistentQrSessionRecord,
  RoutineLogRecord,
  RoutineSystemConfig,
} from '../types';
import { buildPersistentKidCheckinUrl } from '../utils/dynamicQrToken';
import {
  ROUTINE_MODE_LABELS,
  formatDateKeyLocal,
  getCompletedPinsForButtonToday,
  isButtonAllCompleted,
  isButtonVisibleNow,
  isWakeupRoutineButton,
} from '../utils/routineEngine';
import { BearPawIcon } from './BearIcons';

interface PersistentLiveQrModalProps {
  routineConfig: RoutineSystemConfig;
  logs: RoutineLogRecord[];
  morningCheckins?: MorningCheckinRecord[];
  onClose: () => void;
  onTestPersistentScan?: (manualToken: string) => void;
}

function formatThaiDateTime(ms: number): string {
  if (!ms) return '-';
  return new Date(ms).toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function PersistentLiveQrModal({
  routineConfig,
  logs,
  morningCheckins = [],
  onClose,
  onTestPersistentScan,
}: PersistentLiveQrModalProps) {
  const [session, setSession] = useState<PersistentQrSessionRecord | null>(null);
  const [sessionLoaded, setSessionLoaded] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [copied, setCopied] = useState(false);

  // Creator-only authentication state (verified against Firebase star_game_config/settings)
  const [creatorPinInput, setCreatorPinInput] = useState('');
  const [verifiedCreatorPin, setVerifiedCreatorPin] = useState<string | null>(
    null
  );
  const [authBusy, setAuthBusy] = useState(false);
  const [actionBusy, setActionBusy] = useState<'rotate' | 'toggle' | null>(null);
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);

  useEffect(() => {
    const unsub = subscribePersistentQrSession(
      (data) => {
        setSession(data);
        setSessionLoaded(true);
      },
      (err) => {
        setSessionLoaded(true);
        console.error('Persistent QR session sync error:', err);
      }
    );
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isSessionActive = Boolean(
    session?.isActive && session.manualToken && session.manualToken.length >= 6
  );
  const activeToken = isSessionActive ? session!.manualToken : '';
  const persistentUrl = useMemo(
    () => (activeToken ? buildPersistentKidCheckinUrl(activeToken) : ''),
    [activeToken]
  );

  useEffect(() => {
    if (!persistentUrl) {
      setQrImageUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(persistentUrl, {
      width: 600,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#3A2117', light: '#FFFFFF' },
    })
      .then((dataUrl) => {
        if (!cancelled) setQrImageUrl(dataUrl);
      })
      .catch(() => {
        // Ignore QR encode error
      });
    return () => {
      cancelled = true;
    };
  }, [persistentUrl]);

  const nowDate = useMemo(() => new Date(nowMs), [nowMs]);

  const activeButtonsRightNow = useMemo(() => {
    const dateKey = formatDateKeyLocal(nowDate);
    return routineConfig.buttons
      .filter((btn) =>
        isButtonVisibleNow(btn, routineConfig.activeMode, nowDate)
      )
      .map((btn) => {
        const donePins = getCompletedPinsForButtonToday(btn.id, dateKey, logs, {
          isWakeupButton: isWakeupRoutineButton(btn),
          morningCheckins,
        });
        const doneCount = btn.memberPins.filter((p) => donePins.has(p)).length;
        const allDone = isButtonAllCompleted(btn, donePins);
        return { btn, doneCount, allDone };
      });
  }, [routineConfig, nowDate, logs, morningCheckins]);

  const timeClockText = `${nowDate.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })} น.`;

  const handleVerifyCreator = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = creatorPinInput.trim();
    if (!/^\d{4}$/.test(clean)) {
      setFeedbackError('กรุณากรอกรหัส PIN 4 หลักของผู้สร้าง');
      return;
    }
    setAuthBusy(true);
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      const check = await verifyCreatorPinInFirebase(clean);
      if (!check.ok) {
        setFeedbackError(
          check.error || 'รหัสผ่านไม่ถูกต้อง (เฉพาะผู้สร้างเท่านั้น)'
        );
        return;
      }
      setVerifiedCreatorPin(clean);
      setCreatorPinInput('');
      setFeedbackSuccess('ยืนยันสิทธิ์ผู้สร้างแล้ว · กดเปลี่ยนหรือเปิด/ปิด QR ได้ทันที');
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'ไม่สามารถตรวจสอบรหัสผู้สร้างได้'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRotateQr = async () => {
    if (!verifiedCreatorPin) return;
    setActionBusy('rotate');
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      const updated = await rotatePersistentQrSessionAsCreator({
        creatorPin: verifiedCreatorPin,
      });
      setFeedbackSuccess(
        `เปลี่ยน QR Code ใหม่เรียบร้อยแล้ว (รหัส ${updated.manualToken}) · QR เก่าถูกยกเลิกทันที`
      );
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยน QR Code ได้'
      );
    } finally {
      setActionBusy(null);
    }
  };

  const handleToggleActive = async (nextActive: boolean) => {
    if (!verifiedCreatorPin) return;
    setActionBusy('toggle');
    setFeedbackError(null);
    setFeedbackSuccess(null);
    try {
      await setPersistentQrActiveAsCreator({
        creatorPin: verifiedCreatorPin,
        isActive: nextActive,
      });
      setFeedbackSuccess(
        nextActive
          ? 'เปิดใช้งาน QR แช่หน้าจอเรียบร้อยแล้ว'
          : 'ปิดใช้งาน QR ชั่วคราวแล้ว (ไม่สามารถสแกนได้จนกว่าผู้สร้างจะเปิดใหม่)'
      );
    } catch (err) {
      setFeedbackError(
        err instanceof Error ? err.message : 'ไม่สามารถอัปเดตสถานะ QR ได้'
      );
    } finally {
      setActionBusy(null);
    }
  };

  const handleCopyUrl = async () => {
    if (!persistentUrl) return;
    try {
      await navigator.clipboard.writeText(persistentUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard rejection in restricted contexts
    }
  };

  const handleDownloadPng = () => {
    if (!qrImageUrl || !activeToken) return;
    const link = document.createElement('a');
    link.href = qrImageUrl;
    link.download = `barnhem-persistent-qr-${activeToken}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QR แช่หน้าจอ ควบคุมการเปลี่ยนรหัสโดยผู้สร้าง"
      className="fixed inset-0 z-50 bg-[#3B2618]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[94vh] flex flex-col rounded-3xl bg-[#FFF9F2] border-2 border-[#EAB865] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="px-4 sm:px-6 py-3.5 bg-white border-b border-[#EAD5C3] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#4A2E20] font-display flex items-center gap-2 truncate">
              <QrCode className="w-5 h-5 text-[#D98A36] shrink-0" />
              <span className="truncate">
                QR แช่หน้าจอ (เปลี่ยนโดยผู้สร้าง)
              </span>
            </h2>
            <p className="text-xs text-[#7C5C4C] truncate mt-0.5">
              แช่ทิ้งไว้ให้น้องสแกนได้ต่อเนื่อง · เปลี่ยนหรือปิดรหัสได้ตามคำสั่งผู้สร้าง
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าจอ QR แช่หน้าจอ"
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] hover:bg-[#FCE8EB] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Large Persistent QR Focal Card */}
          <div className="rounded-3xl bg-white border-2 border-[#EAD5C3] p-5 sm:p-6 flex flex-col items-center text-center space-y-4">
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#7C5C4C] tabular-nums">
              <span className="font-bold text-[#287863]">
                {ROUTINE_MODE_LABELS[routineConfig.activeMode]}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#4A2E20]">
                <Clock className="w-3.5 h-3.5 text-[#D98A36]" />
                {timeClockText}
              </span>
              {activeToken && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    รหัสชุดนี้{' '}
                    <strong className="font-mono text-[#4A2E20] tracking-wider">
                      {activeToken}
                    </strong>
                  </span>
                </>
              )}
            </div>

            {!sessionLoaded ? (
              <div className="w-60 h-60 sm:w-72 sm:h-72 rounded-3xl bg-[#FFFDF9] border-2 border-[#EDD8C7] flex items-center justify-center text-xs text-[#7C5C4C]">
                กำลังโหลดสถานะ QR จากฐานข้อมูล...
              </div>
            ) : isSessionActive ? (
              <>
                <div className="relative p-3.5 rounded-3xl bg-[#FFFDF9] border-2 border-[#EAB865] shadow-xs">
                  {qrImageUrl ? (
                    <img
                      src={qrImageUrl}
                      alt={`QR แช่หน้าจอ BARNHEM รหัส ${activeToken}`}
                      className="w-60 h-60 sm:w-72 sm:h-72 block"
                    />
                  ) : (
                    <div className="w-60 h-60 sm:w-72 sm:h-72 flex items-center justify-center text-xs text-[#7C5C4C]">
                      กำลังสร้าง QR Code...
                    </div>
                  )}
                  <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                    <span className="w-11 h-11 rounded-full bg-white border-2 border-[#D98A36] flex items-center justify-center shadow-sm">
                      <BearPawIcon className="w-5 h-5 text-[#D98A36]" />
                    </span>
                  </div>
                </div>

                <div className="w-full max-w-sm rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] px-4 py-2.5 space-y-0.5">
                  <p className="text-xs font-bold text-[#287863]">
                    เปิดแช่หน้าจอใช้งานอยู่ (ไม่หมดอายุอัตโนมัติ)
                  </p>
                  <p className="text-[11px] text-[#3B6B5F]">
                    อัปเดตรหัสล่าสุดเมื่อ {formatThaiDateTime(session?.rotatedAtMs || 0)} น.
                    · ใช้งานได้จนกว่าผู้สร้างจะกดเปลี่ยน QR ใหม่
                  </p>
                </div>
              </>
            ) : (
              <div className="w-full max-w-sm rounded-3xl bg-[#FFF8F2] border-2 border-dashed border-[#E6D0BE] p-6 space-y-2">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FFF1E0] border border-[#EAB865] flex items-center justify-center">
                  <PauseCircle className="w-7 h-7 text-[#B45309]" />
                </div>
                <p className="text-sm font-bold text-[#4A2E20]">
                  {session
                    ? 'QR แช่หน้าจอถูกปิดใช้งานชั่วคราว'
                    : 'ยังไม่ได้สร้าง QR แช่หน้าจอ'}
                </p>
                <p className="text-xs text-[#7C5C4C] leading-relaxed">
                  กรอกรหัส PIN ของผู้สร้างด้านล่างเพื่อเปิดใช้งานและสร้าง QR
                  สำหรับแช่ทิ้งไว้ให้น้องๆ สแกนค่ะ
                </p>
              </div>
            )}
          </div>

          {/* Creator-Only Control Box */}
          <div className="rounded-2xl bg-white border-2 border-[#4A2E20]/20 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Crown className="w-4 h-4 text-[#B45309] shrink-0" />
                <span className="text-xs sm:text-sm font-bold text-[#4A2E20]">
                  คำสั่งควบคุม QR (เฉพาะผู้สร้าง)
                </span>
              </div>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#7C5C4C]">
                {verifiedCreatorPin ? (
                  <>
                    <Unlock className="w-3.5 h-3.5 text-[#287863]" />
                    <span className="text-[#287863]">ปลดล็อกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Lock className="w-3.5 h-3.5 text-[#B45309]" />
                    <span>ล็อกอยู่</span>
                  </>
                )}
              </span>
            </div>

            {!verifiedCreatorPin ? (
              <form
                onSubmit={(e) => void handleVerifyCreator(e)}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <input
                  type="password"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  maxLength={4}
                  value={creatorPinInput}
                  onChange={(e) => {
                    setCreatorPinInput(
                      e.target.value.replace(/\D/g, '').slice(0, 4)
                    );
                    setFeedbackError(null);
                  }}
                  placeholder="กรอก PIN 4 หลักของผู้สร้าง"
                  className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#FFF9F2] border border-[#E6D0BE] text-center font-bold tracking-[0.25em] text-[#4A2E20] text-sm focus:outline-none focus:border-[#D98A36]"
                />
                <button
                  type="submit"
                  disabled={authBusy || creatorPinInput.length !== 4}
                  className="min-h-[42px] px-4 rounded-xl bg-[#4A2E20] hover:bg-[#362015] disabled:opacity-50 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                >
                  {authBusy ? 'กำลังตรวจสอบ...' : 'ยืนยันสิทธิ์ผู้สร้าง'}
                </button>
              </form>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    disabled={actionBusy !== null}
                    onClick={() => void handleRotateQr()}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#D65A69] hover:bg-[#C24A59] disabled:opacity-50 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
                  >
                    <RefreshCw
                      className={`w-4 h-4 ${
                        actionBusy === 'rotate' ? 'animate-spin' : ''
                      }`}
                    />
                    <span>
                      {actionBusy === 'rotate'
                        ? 'กำลังสร้าง QR ใหม่...'
                        : isSessionActive
                        ? 'เปลี่ยน QR Code ใหม่ทันที'
                        : 'สร้างและเปิดใช้งาน QR ใหม่'}
                    </span>
                  </button>

                  {session && (
                    <button
                      type="button"
                      disabled={actionBusy !== null}
                      onClick={() => void handleToggleActive(!isSessionActive)}
                      className={`min-h-[44px] px-4 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        isSessionActive
                          ? 'bg-[#FFF3E8] hover:bg-[#FCE8EB] border-[#E6D0BE] text-[#9E2E2B]'
                          : 'bg-[#EEF9F4] hover:bg-[#D8F2E8] border-[#B6E4D4] text-[#287863]'
                      }`}
                    >
                      {isSessionActive ? (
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
                </div>

                {isSessionActive && qrImageUrl && (
                  <button
                    type="button"
                    onClick={handleDownloadPng}
                    className="w-full min-h-[40px] px-4 rounded-xl bg-[#FFFDF9] hover:bg-[#FFF3E8] border border-[#E6D0BE] text-xs font-bold text-[#4A2E20] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4 text-[#D98A36]" />
                    <span>ดาวน์โหลดภาพ QR แช่หน้าจอนี้ (PNG)</span>
                  </button>
                )}
              </div>
            )}

            {feedbackError && (
              <p className="text-xs font-bold text-[#B93849] bg-[#FFF2F4] border border-[#F2CFD6] rounded-xl px-3 py-2">
                {feedbackError}
              </p>
            )}
            {feedbackSuccess && (
              <p className="text-xs font-bold text-[#287863] bg-[#EEF9F4] border border-[#B6E4D4] rounded-xl px-3 py-2">
                {feedbackSuccess}
              </p>
            )}
          </div>

          {/* Active Routine Windows Right Now */}
          <div className="rounded-2xl bg-white border border-[#EAD5C3] p-4 space-y-2">
            <div className="text-xs font-bold text-[#4A2E20]">
              ปุ่มคำสั่งที่เปิดรับเช็กอินในเวลานี้
            </div>
            {activeButtonsRightNow.length === 0 ? (
              <p className="text-xs text-[#7C5C4C]">
                ยังไม่มีปุ่มคำสั่งที่เปิดในเวลานี้ (ดูเวลาเปิดปุ่มได้ที่รายการกิจวัตร)
              </p>
            ) : (
              <div className="space-y-1.5">
                {activeButtonsRightNow.map(({ btn, doneCount, allDone }) => (
                  <div
                    key={btn.id}
                    className="flex items-center justify-between gap-2 text-xs py-1 border-b border-[#F4EAE0] last:border-b-0"
                  >
                    <span className="font-bold text-[#4A2E20] truncate">
                      {btn.emoji} {btn.title}
                    </span>
                    <span
                      className={`shrink-0 tabular-nums font-semibold ${
                        allDone ? 'text-[#287863]' : 'text-[#C85A2B]'
                      }`}
                    >
                      {allDone
                        ? `ครบแล้ว (${doneCount}/${btn.memberPins.length})`
                        : `กดแล้ว ${doneCount}/${btn.memberPins.length} คน · ปิด ${btn.showEnd} น.`}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Bottom utility bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="text-[11px] text-[#7C5C4C] flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-[#D98A36] shrink-0" />
              <span>เมื่อผู้สร้างกดเปลี่ยน QR ใหม่ รูปถ่ายหรือลิงก์เก่าจะใช้ไม่ได้ทันที</span>
            </div>

            {isSessionActive && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleCopyUrl()}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white border border-[#EAD5C3] text-xs font-bold text-[#5C3A21] inline-flex items-center gap-1.5 hover:bg-[#FFF3E8] cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#287863]" />
                      <span className="text-[#287863]">คัดลอกลิงก์แล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>คัดลอกลิงก์</span>
                    </>
                  )}
                </button>

                {onTestPersistentScan && (
                  <button
                    type="button"
                    onClick={() => onTestPersistentScan(activeToken)}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#1F5A4F] inline-flex items-center gap-1.5 hover:bg-[#E3F3EE] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>ทดลองสแกน</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
