import { Heart } from 'lucide-react';
import {
  MorningCheckinRecord,
  RoutineButtonConfig,
  RoutineLogRecord,
  RoutineSystemConfig,
} from '../types';
import {
  formatDateKeyLocal,
  getCompletedPinsForButtonToday,
  isButtonAllCompleted,
  isButtonVisibleNow,
  isWakeupRoutineButton,
} from '../utils/routineEngine';

interface RoutineBellyDockProps {
  routineConfig: RoutineSystemConfig;
  logs: RoutineLogRecord[];
  morningCheckins?: MorningCheckinRecord[];
  now: Date;
  fallbackMode?: boolean;
  onSelectButton?: (btn: RoutineButtonConfig) => void;
  onOpenHub: (tab: 'today' | 'history' | 'settings') => void;
}

export function RoutineBellyDock({
  routineConfig,
  logs,
  morningCheckins = [],
  now,
  fallbackMode = false,
  onOpenHub,
}: RoutineBellyDockProps) {
  const dateKey = formatDateKeyLocal(now);

  const activePendingCount = routineConfig.buttons.filter((btn) => {
    if (!isButtonVisibleNow(btn, routineConfig.activeMode, now)) return false;
    const donePins = getCompletedPinsForButtonToday(btn.id, dateKey, logs, {
      isWakeupButton: isWakeupRoutineButton(btn),
      morningCheckins,
    });
    return !isButtonAllCompleted(btn, donePins);
  }).length;

  if (fallbackMode) {
    return (
      <button
        type="button"
        onClick={() => onOpenHub('today')}
        aria-label="เปิดปุ่มคำสั่งเด็กในท้องหมี"
        className={`relative inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 border border-[#EFAFB7] bg-[#FFFDF9] text-xs font-bold text-[#8F2835] shadow-xs hover:bg-[#FCE8EB] transition-all cursor-pointer ${
          activePendingCount > 0 ? 'animate-routine-blink ring-2 ring-[#D65A69]/50' : ''
        }`}
      >
        <Heart className="w-4 h-4 fill-[#F29AA6] text-[#D65A69]" />
        <span>ท้องหมีคำสั่ง</span>
        {activePendingCount > 0 && (
          <span className="ml-0.5 inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full bg-[#D65A69] text-white text-[10px] font-bold px-1 tabular-nums">
            {activePendingCount}
          </span>
        )}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onOpenHub('today')}
      aria-label="แตะที่หัวใจท้องหมีเพื่อเปิดปุ่มคำสั่งเด็กและตั้งค่า"
      title={
        activePendingCount > 0
          ? `มี ${activePendingCount} ปุ่มคำสั่งกำลังเปิดใช้งาน · แตะเพื่อเปิด`
          : 'ท้องหมี BARNHEM · แตะเพื่อดูปุ่มคำสั่งและตั้งค่า'
      }
      className={`group relative w-full h-full rounded-full transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D65A69] cursor-pointer ${
        activePendingCount > 0
          ? 'animate-routine-blink bg-[#D65A69]/12 ring-2 ring-[#D65A69]/55 hover:bg-[#D65A69]/20'
          : 'bg-transparent hover:bg-[#D65A69]/10 hover:ring-2 hover:ring-[#D65A69]/35'
      }`}
    >
      {activePendingCount > 0 && (
        <span className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#D65A69] text-white text-[10px] font-bold flex items-center justify-center shadow-sm tabular-nums">
          {activePendingCount}
        </span>
      )}
    </button>
  );
}
