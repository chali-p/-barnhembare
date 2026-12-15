import { ArrowLeft, ClipboardList, Images, Search, Star, Volume2, VolumeX } from 'lucide-react';
import { DeviceMode } from '../types';
import { BearAvatar } from './BearIcons';

interface DeviceModeBarProps {
  deviceMode: DeviceMode;
  onChangeDeviceMode: (mode: DeviceMode) => void;
  isLineDeepLink: boolean;
  isHome: boolean;
  isGallery?: boolean;
  isStarGame?: boolean;
  musicState?: 'playing' | 'waiting' | 'muted';
  onToggleMusic?: () => void;
  onBackHome: () => void;
  onOpenOverview: () => void;
  onOpenQuickQa: () => void;
  onOpenGallery: () => void;
  onOpenHouseDuties: () => void;
  onOpenStarGame: () => void;
}

export function DeviceModeBar({
  deviceMode,
  onChangeDeviceMode,
  isLineDeepLink,
  isHome,
  isGallery = false,
  isStarGame = false,
  musicState = 'muted',
  onToggleMusic,
  onBackHome,
  onOpenOverview,
  onOpenQuickQa,
  onOpenGallery,
  onOpenHouseDuties,
  onOpenStarGame,
}: DeviceModeBarProps) {
  // When opened via LINE Rich Menu (?page=...), hide top header bar for full-screen LINE experience,
  // showing only a compact corner Back button & tiny device mode toggle if needed.
  if (isLineDeepLink && !isHome) {
    return (
      <div className="pt-safe px-3 pt-2 flex items-center justify-between gap-2 max-w-4xl mx-auto w-full">
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white/90 border border-[#EDD8C7] text-xs font-semibold text-[#4A2E20] shadow-xs hover:bg-[#FFF3E8] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>หน้าหลัก</span>
          </button>
          <button
            type="button"
            onClick={onOpenStarGame}
            className={`inline-flex items-center gap-1 min-h-[40px] px-2.5 py-1.5 rounded-xl border text-xs font-bold shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isStarGame
                ? 'bg-[#FCE8EB] border-[#D65A69] text-[#C84B59]'
                : 'bg-white/90 border-[#EDD8C7] text-[#4A2E20] hover:bg-[#FFF3E8]'
            }`}
          >
            <Star className="w-3.5 h-3.5 fill-[#FFD65C] text-[#D98A36]" />
            <span>สอยดาว</span>
          </button>
          <button
            type="button"
            onClick={onOpenHouseDuties}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-1.5 rounded-xl bg-white/90 border border-[#EDD8C7] text-xs font-bold text-[#4A2E20] shadow-xs hover:bg-[#FFF3E8] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ClipboardList className="w-3.5 h-3.5 text-[#D98A36]" />
            <span>เวรบ้าน</span>
          </button>
        </div>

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
            onClick={onOpenStarGame}
            title="พี่หมีสอยดาว BARNHEM · ดูคลังสิทธิ์สะสมและเล่นสอยดาวรอบประจำเดือน (09:00 - 20:30 น.)"
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl border text-[11px] sm:text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97] ${
              isStarGame
                ? 'bg-[#D65A69] border-[#D65A69] text-white shadow-xs'
                : 'bg-[#FFFBF2] border-[#E9C488] text-[#4A2E20] hover:bg-[#FFF2D9]'
            }`}
          >
            <span aria-hidden="true">⭐</span>
            <span className="hidden md:inline">สอยดาวลุ้นโชค</span>
            <span className="md:hidden">สอยดาว</span>
          </button>
          <button
            type="button"
            onClick={onOpenHouseDuties}
            title="ตารางเวรต่างๆ ของบ้าน (เวรทิ้งขยะ · 14 โซน · ห้องครัว)"
            className="inline-flex items-center gap-1.5 min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-[#EDD8C7] bg-[#FFFDF9] hover:bg-[#FFF3E8] text-[11px] sm:text-xs font-bold text-[#4A2E20] transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.97]"
          >
            <ClipboardList className="w-3.5 h-3.5 text-[#D98A36] shrink-0" />
            <span className="hidden md:inline">ตารางเวรต่างๆ</span>
            <span className="hidden sm:inline md:hidden">ตารางเวร</span>
            <span className="sm:hidden">เวรบ้าน</span>
          </button>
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
            <span className="hidden sm:inline md:hidden">ผลงานน้องๆ</span>
            <span className="sm:hidden">ผลงาน</span>
          </button>
          <DeviceToggleSegmented
            deviceMode={deviceMode}
            onChangeDeviceMode={onChangeDeviceMode}
            onOpenQuickQa={onOpenQuickQa}
          />
          {isHome && onToggleMusic && (
            <button
              type="button"
              data-music-toggle="true"
              onClick={onToggleMusic}
              aria-label={
                musicState === 'playing'
                  ? 'ปิดเสียงเปียโน Jingle Bells'
                  : 'เปิดเสียงเปียโน Jingle Bells'
              }
              title={
                musicState === 'playing'
                  ? 'กำลังเล่นเปียโน Jingle Bells · กดเพื่อปิดเสียง'
                  : musicState === 'waiting'
                  ? 'แตะเพื่อเปิดเสียงเปียโน Jingle Bells'
                  : 'ปิดเสียงอยู่ · กดเพื่อเปิดเปียโน Jingle Bells'
              }
              className={`w-[38px] h-[38px] rounded-xl border flex items-center justify-center shrink-0 cursor-pointer active:scale-[0.95] transition-all ${
                musicState === 'playing'
                  ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#D65A69] hover:bg-[#FADCE1]'
                  : musicState === 'waiting'
                  ? 'bg-[#FFFDF9] border-[#EDD8C7] text-[#D65A69] hover:bg-[#FFF3E8]'
                  : 'bg-[#FFFDF9] border-[#EDD8C7] text-[#7C5C4C] hover:bg-[#FFF3E8]'
              }`}
            >
              {musicState === 'muted' ? (
                <VolumeX className="w-4 h-4" />
              ) : (
                <Volume2 className="w-4 h-4" />
              )}
            </button>
          )}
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
        <span className="hidden sm:inline">ถามตอบอัตโนมัติ</span>
        <span className="sm:hidden">ถามตอบ</span>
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
