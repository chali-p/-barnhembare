import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Clock,
  Copy,
  KeyRound,
  PauseCircle,
  QrCode,
  ShieldAlert,
  X,
} from 'lucide-react';
import { subscribePersistentQrSession } from '../firebase';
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="QR แช่หน้าจอเช็กอินเด็ก"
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
              <span className="truncate">QR แช่หน้าจอเช็กอินเด็ก</span>
            </h2>
            <p className="text-xs text-[#7C5C4C] truncate mt-0.5">
              เปิดแช่ทิ้งไว้ให้น้องสแกนเช็กอินได้ต่อเนื่อง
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
                    เปิดแช่หน้าจอใช้งานอยู่ (สแกนได้ต่อเนื่อง)
                  </p>
                  <p className="text-[11px] text-[#3B6B5F]">
                    อัปเดตรหัสล่าสุดเมื่อ {formatThaiDateTime(session?.rotatedAtMs || 0)} น.
                  </p>
                </div>
              </>
            ) : (
              <div className="w-full max-w-sm rounded-3xl bg-[#FFF8F2] border-2 border-dashed border-[#E6D0BE] p-6 space-y-2">
                <div className="mx-auto w-14 h-14 rounded-2xl bg-[#FFF1E0] border border-[#EAB865] flex items-center justify-center">
                  <PauseCircle className="w-7 h-7 text-[#B45309]" />
                </div>
                <p className="text-sm font-bold text-[#4A2E20]">
                  QR แช่หน้าจอยังไม่ได้เปิดใช้งานในขณะนี้
                </p>
                <p className="text-xs text-[#7C5C4C] leading-relaxed">
                  กรุณารอการเปิดใช้งาน หรือสแกนผ่าน QR สด / ป้าย QR ของพี่เลี้ยงแทนค่ะ
                </p>
              </div>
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
              <span>ป้าย QR ถาวรของพี่เลี้ยงยังใช้ควบคู่กันได้ตามปกติ</span>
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
