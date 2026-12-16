import React from 'react';
import { Camera, Hash, RefreshCw, ShieldCheck } from 'lucide-react';
import { AttendanceVerificationMode, RosterModeConfig } from '../types';
import {
  formatDateStrLocal,
  resolveEffectiveDailyBoardCode,
} from '../utils/rosterSchedule';

interface AttendanceVerificationModeCardProps {
  rosterMode: RosterModeConfig;
  busyMode: boolean;
  busyRotate: boolean;
  onSelectMode: (mode: AttendanceVerificationMode) => void;
  onRotateCode: () => void;
}

export function AttendanceVerificationModeCard({
  rosterMode,
  busyMode,
  busyRotate,
  onSelectMode,
  onRotateCode,
}: AttendanceVerificationModeCardProps) {
  const activeMode: AttendanceVerificationMode =
    rosterMode.attendanceVerificationMode === 'board_code'
      ? 'board_code'
      : 'photo';

  const todayStr = formatDateStrLocal(new Date());
  const todayCode = resolveEffectiveDailyBoardCode(rosterMode, todayStr);
  const thaiTodayLabel = new Date().toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <section className="rounded-3xl bg-white border-2 border-[#B6E4D4] p-4 sm:p-5 shadow-sm space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-start gap-2.5">
          <div className="w-10 h-10 rounded-2xl bg-[#E3F3EE] text-[#287863] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-[#4A2E20] font-display">
              รูปแบบการยืนยันตัวตนหลักของวันนี้
            </h2>
            <p className="text-xs text-[#7C5C4C]">
              เลือก 1 โหมดสำหรับหน้าลงเวลา เข้างาน / ออกงาน / ไนท์วอช / ลาด่วน (ปุ่ม 🆘 ลืมกดลงเวลา จะแสดงให้กดได้เสมอ)
            </p>
          </div>
        </div>
        <span
          className={`inline-flex items-center px-3 py-1 rounded-xl border text-xs font-bold shrink-0 self-start sm:self-center ${
            activeMode === 'board_code'
              ? 'bg-[#FFF3E8] border-[#EAB865] text-[#9A4300]'
              : 'bg-[#EEF9F4] border-[#B6E4D4] text-[#287863]'
          }`}
        >
          {activeMode === 'board_code'
            ? 'กำลังใช้โหมด B: รหัสกระดาน 4 หลัก'
            : 'กำลังใช้โหมด A: ถ่ายรูปประทับลายน้ำ'}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={busyMode}
          onClick={() => onSelectMode('photo')}
          className={`min-h-[56px] rounded-2xl border-2 px-4 py-3 text-left flex items-center gap-3 transition-all cursor-pointer disabled:opacity-60 ${
            activeMode === 'photo'
              ? 'bg-[#EEF9F4] border-[#388575] text-[#1F5A4F] shadow-xs'
              : 'bg-[#FFFDF9] border-[#E6D0BE] text-[#7C5C4C] hover:border-[#388575]/50'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              activeMode === 'photo'
                ? 'bg-[#388575] text-white'
                : 'bg-[#FFF3E8] text-[#7C5C4C]'
            }`}
          >
            <Camera className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold leading-snug">
              โหมด A: 📸 ถ่ายรูปประทับลายน้ำวัน-เวลาจริง
            </div>
            <div className="text-[11px] opacity-80">วิธีที่ 1 · เปิดกล้องถ่ายรูปยืนยันตัวตน</div>
          </div>
        </button>

        <button
          type="button"
          disabled={busyMode}
          onClick={() => onSelectMode('board_code')}
          className={`min-h-[56px] rounded-2xl border-2 px-4 py-3 text-left flex items-center gap-3 transition-all cursor-pointer disabled:opacity-60 ${
            activeMode === 'board_code'
              ? 'bg-[#FFF8EC] border-[#D98A36] text-[#8B4700] shadow-xs'
              : 'bg-[#FFFDF9] border-[#E6D0BE] text-[#7C5C4C] hover:border-[#D98A36]/50'
          }`}
        >
          <div
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              activeMode === 'board_code'
                ? 'bg-[#D98A36] text-white'
                : 'bg-[#FFF3E8] text-[#7C5C4C]'
            }`}
          >
            <Hash className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-xs sm:text-sm font-bold leading-snug">
              โหมด B: 🔢 กรอกรหัสสุ่ม 4 หลักประจำวันจากกระดานหน้างาน
            </div>
            <div className="text-[11px] opacity-80">วิธีที่ 2 · ใช้รหัสหน้างานแทนการถ่ายรูป</div>
          </div>
        </button>
      </div>

      {activeMode === 'board_code' && (
        <div className="rounded-2xl bg-[#FFFDF7] border-2 border-[#EAB865] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="text-xs font-bold text-[#9A4300]">
              รหัสสุ่ม 4 หลักประจำวันนี้ ({thaiTodayLabel}) — สำหรับผู้จัดการเขียนบนกระดานหน้างาน
            </div>
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center justify-center rounded-2xl bg-[#FFF3E8] border-2 border-[#D98A36] px-4 py-1.5 font-mono text-2xl sm:text-3xl font-extrabold tracking-[0.28em] text-[#4A2E20] tabular-nums">
                {todayCode}
              </span>
              <span className="text-[11px] text-[#7C5C4C]">
                เปลี่ยนรหัสอัตโนมัติทุกวันเวลา 00:00 น.
              </span>
            </div>
          </div>
          <button
            type="button"
            disabled={busyRotate || busyMode}
            onClick={onRotateCode}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D98A36] hover:bg-[#B87124] disabled:opacity-60 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${busyRotate ? 'animate-spin' : ''}`} />
            <span>{busyRotate ? 'กำลังสุ่มรหัส...' : 'สุ่มรหัสใหม่'}</span>
          </button>
        </div>
      )}
    </section>
  );
}
