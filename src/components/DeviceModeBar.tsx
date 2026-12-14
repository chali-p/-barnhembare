import { ArrowLeft, Images, Search } from 'lucide-react';
import { DeviceMode } from '../types';
import { BearAvatar } from './BearIcons';

interface DeviceModeBarProps {
  deviceMode: DeviceMode;
  onChangeDeviceMode: (mode: DeviceMode) => void;
  isLineDeepLink: boolean;
  isHome: boolean;
  isGallery?: boolean;
  onBackHome: () => void;
  onOpenOverview: () => void;
  onOpenQuickQa: () => void;
  onOpenGallery: () => void;
}

export function DeviceModeBar({
  deviceMode,
  onChangeDeviceMode,
  isLineDeepLink,
  isHome,
  isGallery = false,
  onBackHome,
  onOpenOverview,
  onOpenQuickQa,
  onOpenGallery,
}: DeviceModeBarProps) {
  // When opened via LINE Rich Menu (?page=...), hide top header bar for full-screen LINE experience,
  // showing only a compact corner Back button & tiny device mode toggle if needed.
  if (isLineDeepLink && !isHome) {
    return (
      <div className="pt-safe px-3 pt-2 flex items-center justify-between gap-2 max-w-4xl mx-auto w-full">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white/90 border border-[#EDD8C7] text-xs font-semibold text-[#4A2E20] shadow-xs hover:bg-[#FFF3E8] transition-colors whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>หน้าหลัก</span>
        </button>

        <DeviceToggleSegmented
          deviceMode={deviceMode}
          onChangeDeviceMode={onChangeDeviceMode}
          onOpenQuickQa={onOpenQuickQa}
        />
      </div>
    );
  }

  return (
    <header className="sticky top-0 z-30 bg-[#FFF9F2]/95 backdrop-blur-md border-b border-[#EDD8C7]">
      <div className="max-w-6xl mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-3">
        <button
          type="button"
          onClick={isHome ? onOpenOverview : onBackHome}
          title={
            isHome
              ? 'ใส่รหัส PIN ภาพรวมส่วนตัว (ผู้จัดการ / ผู้ดูแลระบบ)'
              : 'กลับหน้าหลัก'
          }
          aria-label={
            isHome
              ? 'BARNHEM ภาพรวมส่วนตัว สำหรับผู้จัดการและผู้ดูแลระบบ'
              : 'BARNHEM กลับหน้าหลัก'
          }
          className="flex items-center gap-1.5 sm:gap-2 text-left whitespace-nowrap shrink-0 px-1.5 sm:px-2 py-1 -ml-1.5 sm:-ml-2 hover:bg-[#FFF3E8] active:scale-[0.98] transition-all focus-visible:outline-2 focus-visible:outline-[#D65A69] rounded-xl cursor-pointer"
        >
          <BearAvatar className="w-8 h-8 sm:w-9 sm:h-9" />
          <span className="text-base sm:text-xl font-bold tracking-tight text-[#4A2E20] font-display">
            BARNHEM
          </span>
        </button>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!isHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1 min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-xl bg-white border border-[#EDD8C7] text-xs sm:text-sm font-semibold text-[#4A2E20] hover:bg-[#FFF3E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              <span className="hidden sm:inline">หน้าหลัก</span>
            </button>
          )}
          <button
            type="button"
            onClick={onOpenGallery}
            title="ผลงานและกิจกรรมน้องๆ มูลนิธิ BARNHEM"
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97] ${
              isGallery
                ? 'bg-[#D65A69] border-[#D65A69] text-white shadow-xs'
                : 'bg-[#FFFDF9] border-[#EDD8C7] text-[#4A2E20] hover:bg-[#FFF3E8]'
            }`}
          >
            <Images
              className={`w-3.5 h-3.5 shrink-0 ${
                isGallery ? 'text-white' : 'text-[#D65A69]'
              }`}
            />
            <span className="hidden md:inline">ผลงานและกิจกรรมน้องๆ</span>
            <span className="md:hidden">ผลงานน้องๆ</span>
          </button>
          <DeviceToggleSegmented
            deviceMode={deviceMode}
            onChangeDeviceMode={onChangeDeviceMode}
            onOpenQuickQa={onOpenQuickQa}
          />
        </div>
      </div>
    </header>
  );
}

function DeviceToggleSegmented({
  deviceMode,
  onChangeDeviceMode,
  onOpenQuickQa,
}: {
  deviceMode: DeviceMode;
  onChangeDeviceMode: (mode: DeviceMode) => void;
  onOpenQuickQa: () => void;
}) {
  return (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4E7DA] border border-[#E6D0BE]"
      role="group"
      aria-label="ถามตอบอัตโนมัติและโหมดอุปกรณ์"
    >
      <button
        type="button"
        onClick={onOpenQuickQa}
        title="ถามตอบอัตโนมัติ ค้นหาข้อมูลสดจากฐานข้อมูล"
        className="inline-flex items-center gap-1 min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg bg-[#FFFDF9] hover:bg-white border border-[#E6D0BE] text-[11px] sm:text-xs font-semibold text-[#4A2E20] shadow-2xs active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Search className="w-3.5 h-3.5 text-[#D98A36] shrink-0" />
        <span>ถามตอบอัตโนมัติ</span>
      </button>
      <button
        type="button"
        onClick={() => onChangeDeviceMode('iphone')}
        className={`min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
          deviceMode === 'iphone'
            ? 'bg-white text-[#4A2E20] shadow-xs'
            : 'text-[#7C5C4C] hover:text-[#4A2E20]'
        }`}
      >
        🍎 <span className="hidden sm:inline">iPhone</span>
      </button>
      <button
        type="button"
        onClick={() => onChangeDeviceMode('android')}
        className={`min-h-[34px] px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
          deviceMode === 'android'
            ? 'bg-white text-[#4A2E20] shadow-xs'
            : 'text-[#7C5C4C] hover:text-[#4A2E20]'
        }`}
      >
        🤖 <span className="hidden sm:inline">Android</span>
      </button>
    </div>
  );
}
