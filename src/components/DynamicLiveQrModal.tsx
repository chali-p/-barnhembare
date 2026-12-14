import { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import { Check, Clock, Copy, KeyRound, QrCode, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { MorningCheckinRecord, RoutineLogRecord, RoutineSystemConfig } from '../types';
import { buildDynamicKidCheckinUrl } from '../utils/dynamicQrToken';
import {
  ROUTINE_MODE_LABELS,
  formatDateKeyLocal,
  getCompletedPinsForButtonToday,
  isButtonAllCompleted,
  isButtonVisibleNow,
  isWakeupRoutineButton,
} from '../utils/routineEngine';
import { BearPawIcon } from './BearIcons';

interface DynamicLiveQrModalProps {
  routineConfig: RoutineSystemConfig;
  logs: RoutineLogRecord[];
  morningCheckins?: MorningCheckinRecord[];
  onClose: () => void;
  onTestDynamicScan?: (token: string) => void;
}

export function DynamicLiveQrModal({
  routineConfig,
  logs,
  morningCheckins = [],
  onClose,
  onTestDynamicScan,
}: DynamicLiveQrModalProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [copied, setCopied] = useState(false);

  // Tick every 500ms so the 60-second countdown & minute boundary stay crisp
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 500);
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

  const nowDate = useMemo(() => new Date(nowMs), [nowMs]);
  const liveQr = useMemo(() => buildDynamicKidCheckinUrl(nowMs), [nowMs]);

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(liveQr.url, {
      width: 560,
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
  }, [liveQr.url]);

  const activeButtonsRightNow = useMemo(() => {
    const dateKey = formatDateKeyLocal(nowDate);
    return routineConfig.buttons
      .filter((btn) => isButtonVisibleNow(btn, routineConfig.activeMode, nowDate))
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

  const isExpiringSoon = liveQr.secondsRemaining <= 12;
  const progressRatio = Math.max(0, Math.min(1, liveQr.secondsRemaining / 60));

  const timeClockText = `${nowDate.toLocaleTimeString('th-TH', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })} น.`;

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(liveQr.url);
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
      aria-label="QR สดเช็กอินเด็ก เปลี่ยนรหัสทุก 1 นาที"
      className="fixed inset-0 z-50 bg-[#3B2618]/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl max-h-[94vh] flex flex-col rounded-3xl bg-[#FFF9F2] border-2 border-[#EDD8C7] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <header className="px-4 sm:px-6 py-3.5 bg-white border-b border-[#EAD5C3] flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold text-[#4A2E20] font-display flex items-center gap-2 truncate">
              <QrCode className="w-5 h-5 text-[#D65A69] shrink-0" />
              <span className="truncate">QR สด (เปลี่ยนรหัสทุก 1 นาที)</span>
            </h2>
            <p className="text-xs text-[#7C5C4C] truncate mt-0.5">
              สำหรับรุ่นพี่เปิดจอให้น้องสแกนเช็กอิน · ไม่ต้องใช้รหัสพี่เลี้ยง
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าจอ QR สด"
            className="min-w-[44px] min-h-[44px] rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#4A2E20] hover:bg-[#FCE8EB] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        {/* Main Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Large QR Focal Card */}
          <div className="rounded-3xl bg-white border-2 border-[#EAD5C3] p-5 sm:p-6 flex flex-col items-center text-center space-y-4">
            {/* Unboxed metadata header */}
            <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-[#7C5C4C] tabular-nums">
              <span className="font-bold text-[#287863]">
                {ROUTINE_MODE_LABELS[routineConfig.activeMode]}
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-semibold text-[#4A2E20]">
                <Clock className="w-3.5 h-3.5 text-[#D65A69]" />
                {timeClockText}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                รหัสรอบนี้{' '}
                <strong className="font-mono text-[#4A2E20] tracking-wider">
                  {liveQr.token}
                </strong>
              </span>
            </div>

            {/* Crisp Large QR Code */}
            <div className="relative p-3.5 rounded-3xl bg-[#FFFDF9] border-2 border-[#EDD8C7] shadow-xs">
              {qrImageUrl ? (
                <img
                  src={qrImageUrl}
                  alt={`QR เช็กอินสด BARNHEM รหัส ${liveQr.token}`}
                  className="w-60 h-60 sm:w-72 sm:h-72 block"
                />
              ) : (
                <div className="w-60 h-60 sm:w-72 sm:h-72 flex items-center justify-center text-xs text-[#7C5C4C]">
                  กำลังสร้าง QR Code...
                </div>
              )}
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <span className="w-11 h-11 rounded-full bg-white border-2 border-[#D65A69] flex items-center justify-center shadow-sm">
                  <BearPawIcon className="w-5 h-5 text-[#D65A69]" />
                </span>
              </div>
            </div>

            {/* 60-Second Countdown Bar */}
            <div className="w-full max-w-xs space-y-2">
              <div className="flex items-baseline justify-between text-xs font-bold">
                <span className="text-[#5C3A21] inline-flex items-center gap-1.5">
                  <RefreshCw className="w-3.5 h-3.5 text-[#388575]" />
                  <span>เปลี่ยนรหัสใหม่อัตโนมัติใน</span>
                </span>
                <span
                  className={`text-xl sm:text-2xl font-display tabular-nums ${
                    isExpiringSoon ? 'text-[#C84252]' : 'text-[#287863]'
                  }`}
                >
                  {liveQr.secondsRemaining} วินาที
                </span>
              </div>

              <div className="h-2.5 w-full rounded-full bg-[#F3E7DA] overflow-hidden">
                <div
                  className={`h-full origin-left transition-transform duration-300 ease-linear ${
                    isExpiringSoon ? 'bg-[#D65A69]' : 'bg-[#388575]'
                  }`}
                  style={{ transform: `scaleX(${progressRatio})` }}
                />
              </div>

              <p className="text-[11px] text-[#7C5C4C] leading-relaxed">
                ป้องกันการแอบถ่ายรูป QR ส่งต่อให้เพื่อนสแกนทีหลัง · หมดอายุหลังครบ 1 นาที
              </p>
            </div>
          </div>

          {/* Active Routine Windows Right Now (informational for senior proctor) */}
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

          {/* Anti-fraud notice + Quick Test / Copy Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="text-[11px] text-[#7C5C4C] flex items-center gap-1.5">
              <ShieldAlert className="w-3.5 h-3.5 text-[#D98A36] shrink-0" />
              <span>ป้าย QR ถาวรของพี่เลี้ยงยังใช้ควบคู่กันได้ตามปกติ</span>
            </div>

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
                    <span>คัดลอกลิงก์รอบนี้</span>
                  </>
                )}
              </button>

              {onTestDynamicScan && (
                <button
                  type="button"
                  onClick={() => onTestDynamicScan(liveQr.token)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-xs font-bold text-[#1F5A4F] inline-flex items-center gap-1.5 hover:bg-[#E3F3EE] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>ทดลองสแกนรอบนี้</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
