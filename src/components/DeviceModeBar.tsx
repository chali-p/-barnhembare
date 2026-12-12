import { ArrowLeft } from 'lucide-react';
import { DeviceMode } from '../types';
import { BearAvatar, BearPawIcon } from './BearIcons';

interface DeviceModeBarProps {
  deviceMode: DeviceMode;
  onChangeDeviceMode: (mode: DeviceMode) => void;
  isLineDeepLink: boolean;
  isHome: boolean;
  onBackHome: () => void;
  onOpenOverview: () => void;
}

export function DeviceModeBar({
  deviceMode,
  onChangeDeviceMode,
  isLineDeepLink,
  isHome,
  onBackHome,
  onOpenOverview,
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
        />
      </div>
    );
  }

  return (
    <header className="sticky top-0 z-30 bg-[#FFF9F2]/95 backdrop-blur-md border-b border-[#EDD8C7]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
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
          className="flex items-center gap-2.5 text-left whitespace-nowrap shrink-0 px-2 py-1 -ml-2 hover:bg-[#FFF3E8] active:scale-[0.98] transition-all focus-visible:outline-2 focus-visible:outline-[#D65A69] rounded-xl cursor-pointer"
        >
          <BearAvatar className="w-9 h-9" />
          <span className="text-xl font-bold tracking-tight text-[#4A2E20] font-display">
            BARNHEM
          </span>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {!isHome && (
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white border border-[#EDD8C7] text-xs sm:text-sm font-semibold text-[#4A2E20] hover:bg-[#FFF3E8] transition-colors whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>หน้าหลัก</span>
            </button>
          )}
          <DeviceToggleSegmented
            deviceMode={deviceMode}
            onChangeDeviceMode={onChangeDeviceMode}
          />
        </div>
      </div>
    </header>
  );
}

function DeviceToggleSegmented({
  deviceMode,
  onChangeDeviceMode,
}: {
  deviceMode: DeviceMode;
  onChangeDeviceMode: (mode: DeviceMode) => void;
}) {
  return (
    <div
      className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#F4E7DA] border border-[#E6D0BE]"
      role="group"
      aria-label="โหมดอุปกรณ์"
    >
      <span className="hidden sm:inline-flex items-center gap-1 pl-2 pr-1 text-xs font-medium text-[#7C5C4C] whitespace-nowrap">
        <BearPawIcon className="w-3.5 h-3.5 text-[#A6744E]" />
        โหมดอุปกรณ์:
      </span>
      <button
        type="button"
        onClick={() => onChangeDeviceMode('iphone')}
        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
          deviceMode === 'iphone'
            ? 'bg-white text-[#4A2E20] shadow-xs'
            : 'text-[#7C5C4C] hover:text-[#4A2E20]'
        }`}
      >
        🍎 iPhone
      </button>
      <button
        type="button"
        onClick={() => onChangeDeviceMode('android')}
        className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
          deviceMode === 'android'
            ? 'bg-white text-[#4A2E20] shadow-xs'
            : 'text-[#7C5C4C] hover:text-[#4A2E20]'
        }`}
      >
        🤖 Android
      </button>
    </div>
  );
}
