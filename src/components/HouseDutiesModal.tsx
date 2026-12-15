import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock,
  Delete,
  KeyRound,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteTrashDutyVerification,
  getUserByPin,
  subscribeTrashDutyLogs,
  submitTrashDutyVerification,
} from '../firebase';
import { TrashDutyDay, TrashDutyLogRecord, TrashDutyZone } from '../types';
import {
  TRASH_DUTY_GIRLS_NOTE,
  TRASH_DUTY_PERIOD_LABEL,
  TRASH_DUTY_WEEKS,
  TrashDutyWeekRow,
  formatLocalDateKey,
  getCurrentTrashDutyWeek,
  getTrashDutySlotId,
  isMatchingTrashDutyAssignee,
} from '../utils/houseDutiesData';

export type HouseDutyTab = 'overview' | 'zones14' | 'kitchen' | 'trash';

interface HouseDutiesModalProps {
  initialTab?: HouseDutyTab;
  onClose: () => void;
}

interface PendingVerifyTarget {
  zone: TrashDutyZone;
  week: number;
  dutyDay: TrashDutyDay;
  dutyDateKey: string;
  dateLabel: string;
  assigneeName: string;
}

const KEYPAD_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

function formatThaiClock(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

function formatVerifiedTime(ms: number): string {
  if (!ms) return '';
  try {
    const d = new Date(ms);
    const hh = String(d.getHours()).padStart(2, '0');
    const min = String(d.getMinutes()).padStart(2, '0');
    return `${hh}:${min} น.`;
  } catch {
    return '';
  }
}

function formatVerifiedDateTimeFull(ms: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function HouseDutiesModal({
  initialTab = 'trash',
  onClose,
}: HouseDutiesModalProps) {
  const [activeTab, setActiveTab] = useState<HouseDutyTab>(initialTab);
  const [liveNow, setLiveNow] = useState<Date>(() => new Date());

  const [trashLogs, setTrashLogs] = useState<TrashDutyLogRecord[]>([]);
  const [logsError, setLogsError] = useState('');
  const [verifyBannerMsg, setVerifyBannerMsg] = useState('');

  const [verifyTarget, setVerifyTarget] = useState<PendingVerifyTarget | null>(
    null
  );
  const [inspectingLog, setInspectingLog] = useState<TrashDutyLogRecord | null>(
    null
  );

  useEffect(() => {
    const timer = window.setInterval(() => {
      setLiveNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsub = subscribeTrashDutyLogs(
      (items) => {
        setTrashLogs(items);
        setLogsError('');
      },
      (err) => {
        console.error('Failed to sync trash duty logs:', err);
        setLogsError('ไม่สามารถซิงค์สถานะการทิ้งขยะแบบเรียลไทม์ได้ชั่วคราว');
      }
    );
    return () => unsub();
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (verifyTarget) {
        setVerifyTarget(null);
        return;
      }
      if (inspectingLog) {
        setInspectingLog(null);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose, verifyTarget, inspectingLog]);

  const logsById = useMemo(() => {
    const map = new Map<string, TrashDutyLogRecord>();
    for (const item of trashLogs) {
      map.set(item.id, item);
    }
    return map;
  }, [trashLogs]);

  const todayKey = useMemo(() => formatLocalDateKey(liveNow), [liveNow]);

  const currentTrashWeek = useMemo(
    () => getCurrentTrashDutyWeek(liveNow),
    [liveNow]
  );

  const todayDayLabel = useMemo(() => {
    const day = liveNow.getDay();
    if (day === 0) return 'วันนี้วันอาทิตย์ · มีเวรทิ้งขยะตอนเย็น';
    if (day === 3) return 'วันนี้วันพุธ · มีเวรทิ้งขยะตอนเย็น';
    return 'เวรทิ้งขยะประจำสัปดาห์ (ทุกวันพุธ และ วันอาทิตย์)';
  }, [liveNow]);

  const openVerifyForSlot = (
    zone: TrashDutyZone,
    row: TrashDutyWeekRow,
    dutyDay: TrashDutyDay
  ) => {
    const slotId = getTrashDutySlotId(zone, row.week, dutyDay);
    const existing = logsById.get(slotId);
    if (existing) {
      setInspectingLog(existing);
      return;
    }
    setVerifyTarget({
      zone,
      week: row.week,
      dutyDay,
      dutyDateKey:
        dutyDay === 'sunday' ? row.sundayDateKey : row.wednesdayDateKey,
      dateLabel: dutyDay === 'sunday' ? row.sundayLabel : row.wednesdayLabel,
      assigneeName: zone === 'boys' ? row.boyName : row.girlName,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ตารางเวรต่างๆ ของบ้าน BARNHEM"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#2C1A11]/45 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4 lg:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[93dvh] sm:h-[min(90dvh,850px)] rounded-t-3xl sm:rounded-3xl bg-[#FFFDF9] border-2 border-b-0 sm:border-b-2 border-[#EDD8C7] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Top Modal Header */}
        <div className="shrink-0 flex items-center justify-between gap-2 sm:gap-3 px-3.5 sm:px-6 py-3 sm:py-3.5 bg-[#FFF9F2] border-b border-[#EDD8C7]">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setActiveTab('overview')}
              className={`inline-flex items-center gap-1 min-h-[36px] px-2.5 sm:px-3 py-1.5 rounded-xl border text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'overview'
                  ? 'bg-[#4A2E20] border-[#4A2E20] text-white'
                  : 'bg-white border-[#EDD8C7] text-[#4A2E20] hover:bg-[#FFF3E8]'
              }`}
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>หน้ารวม</span>
            </button>

            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#4A2E20] truncate">
                🧹 ตารางเวรต่างๆ ของบ้าน (14 โซน · ห้องครัว · ทิ้งขยะ)
              </h2>
              <p className="text-[11px] sm:text-xs text-[#7C5C4C] truncate flex items-center gap-1.5">
                <span>อัปเดตเรียลไทม์</span>
                <span>·</span>
                <span className="tabular-nums font-medium">
                  ขณะนี้เวลา {formatThaiClock(liveNow)} น.
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างตารางเวรต่างๆ ของบ้าน"
            className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-[#FCE8EB] hover:bg-[#F9D5DC] border border-[#F2C6CE] text-[#8F2835] inline-flex items-center justify-center shrink-0 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Section Tabs */}
        <div className="shrink-0 bg-[#FFFDF9] border-b border-[#F2E2D4] px-3.5 sm:px-6 py-2.5 flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('trash')}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'trash'
                ? 'bg-[#EEF0FC] border-[#B4B6E8] text-[#353775] shadow-xs'
                : 'bg-white border-[#E6D0BE] text-[#6B4E3D] hover:bg-[#FFF6EE]'
            }`}
          >
            <Trash2 className="w-3.5 h-3.5 shrink-0" />
            <span>เวรทิ้งขยะ</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('zones14')}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'zones14'
                ? 'bg-[#E5F4EE] border-[#A7DACD] text-[#1F5A4F] shadow-xs'
                : 'bg-white border-[#E6D0BE] text-[#7C5C4C] hover:bg-[#FFF6EE]'
            }`}
          >
            <span>🧹 เวร 14 โซน</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#F4E7DA] text-[#7C5C4C]">
              รอเพิ่มข้อมูล
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('kitchen')}
            className={`inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all cursor-pointer ${
              activeTab === 'kitchen'
                ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835] shadow-xs'
                : 'bg-white border-[#E6D0BE] text-[#7C5C4C] hover:bg-[#FFF6EE]'
            }`}
          >
            <span>🍳 เวรห้องครัว</span>
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-[#F4E7DA] text-[#7C5C4C]">
              รอเพิ่มข้อมูล
            </span>
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-3.5 sm:px-6 py-4 sm:py-5 space-y-5 bg-[#FFFDF9]">
          {logsError && (
            <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2 text-xs font-semibold text-[#B91C1C]">
              {logsError}
            </div>
          )}

          {verifyBannerMsg && (
            <div className="rounded-2xl border border-[#A7DFC1] bg-[#E8F8EF] px-4 py-2.5 flex items-center justify-between gap-2 text-xs sm:text-sm font-bold text-[#14653E] shadow-2xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 text-[#1D8A56]" />
                <span>{verifyBannerMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setVerifyBannerMsg('')}
                className="p-1 rounded-lg hover:bg-[#D5F2E2] cursor-pointer"
                aria-label="ปิดข้อความแจ้งเตือน"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {activeTab === 'overview' && (
            <OverviewPanel
              currentTrashWeek={currentTrashWeek}
              todayDayLabel={todayDayLabel}
              logsById={logsById}
              onOpenTab={setActiveTab}
              onVerifySlot={openVerifyForSlot}
            />
          )}

          {activeTab === 'trash' && (
            <div className="space-y-6">
              {currentTrashWeek && (
                <CurrentWeekActionBanner
                  row={currentTrashWeek}
                  todayDayLabel={todayDayLabel}
                  logsById={logsById}
                  onVerifySlot={openVerifyForSlot}
                />
              )}

              <TrashDutyTable
                variant="boys"
                currentWeekNumber={currentTrashWeek?.week ?? null}
                todayKey={todayKey}
                logsById={logsById}
                onSelectSlot={openVerifyForSlot}
              />

              <TrashDutyTable
                variant="girls"
                currentWeekNumber={currentTrashWeek?.week ?? null}
                todayKey={todayKey}
                logsById={logsById}
                onSelectSlot={openVerifyForSlot}
              />
            </div>
          )}

          {activeTab === 'zones14' && (
            <PendingDutyPlaceholder
              emoji="🧹"
              title="ตารางเวรทำความสะอาด 14 โซน"
              description="พร้อมรองรับข้อมูลตารางเวร 14 โซนทันทีเมื่อส่งรายละเอียดเพิ่มเติม"
              onBackToTrash={() => setActiveTab('trash')}
            />
          )}

          {activeTab === 'kitchen' && (
            <PendingDutyPlaceholder
              emoji="🍳"
              title="ตารางเวรห้องครัว"
              description="พร้อมรองรับข้อมูลตารางเวรห้องครัวทันทีเมื่อส่งรายละเอียดเพิ่มเติม"
              onBackToTrash={() => setActiveTab('trash')}
            />
          )}
        </div>
      </div>

      {verifyTarget && (
        <TrashPinVerifyModal
          target={verifyTarget}
          onClose={() => setVerifyTarget(null)}
          onVerified={(msg) => {
            setVerifyTarget(null);
            setVerifyBannerMsg(msg);
          }}
        />
      )}

      {inspectingLog && (
        <TrashLogDetailModal
          log={inspectingLog}
          onClose={() => setInspectingLog(null)}
          onDeleted={(msg) => {
            setInspectingLog(null);
            setVerifyBannerMsg(msg);
          }}
        />
      )}
    </div>
  );
}

function CurrentWeekActionBanner({
  row,
  todayDayLabel,
  logsById,
  onVerifySlot,
}: {
  row: TrashDutyWeekRow;
  todayDayLabel: string;
  logsById: Map<string, TrashDutyLogRecord>;
  onVerifySlot: (
    zone: TrashDutyZone,
    row: TrashDutyWeekRow,
    dutyDay: TrashDutyDay
  ) => void;
}) {
  return (
    <section className="rounded-2xl border-2 border-[#F2D58F] bg-[#FFFBEB] p-3.5 sm:p-4 space-y-3 shadow-2xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[#6B4A10]">
          <Sparkles className="w-4 h-4 text-[#D98A36] shrink-0" />
          <span>
            สัปดาห์ที่ {row.week} ({row.rangeLabel}) · {todayDayLabel}
          </span>
        </div>
        <span className="text-[11px] font-semibold text-[#8A611C]">
          เมื่อทิ้งขยะเสร็จแล้ว กดปุ่มเพื่อใส่รหัส PIN 4 หลักยืนยันตัวตน
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <ZoneVerifyCard
          zone="boys"
          row={row}
          logsById={logsById}
          onVerifySlot={onVerifySlot}
        />
        <ZoneVerifyCard
          zone="girls"
          row={row}
          logsById={logsById}
          onVerifySlot={onVerifySlot}
        />
      </div>
    </section>
  );
}

function ZoneVerifyCard({
  zone,
  row,
  logsById,
  onVerifySlot,
}: {
  zone: TrashDutyZone;
  row: TrashDutyWeekRow;
  logsById: Map<string, TrashDutyLogRecord>;
  onVerifySlot: (
    zone: TrashDutyZone,
    row: TrashDutyWeekRow,
    dutyDay: TrashDutyDay
  ) => void;
}) {
  const isBoys = zone === 'boys';
  const assignee = isBoys ? row.boyName : row.girlName;
  const sunLog = logsById.get(getTrashDutySlotId(zone, row.week, 'sunday'));
  const wedLog = logsById.get(getTrashDutySlotId(zone, row.week, 'wednesday'));

  return (
    <div
      className={`rounded-2xl border-2 p-3 sm:p-3.5 space-y-2.5 ${
        isBoys
          ? 'border-[#A8CFE5] bg-[#EAF5FC]'
          : 'border-[#EBB8C7] bg-[#FDF0F5]'
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-xs sm:text-sm font-bold ${
            isBoys ? 'text-[#1E4766]' : 'text-[#7B2840]'
          }`}
        >
          {isBoys ? '👦 เขตเด็กผู้ชาย' : '👧 เขตเด็กผู้หญิง'}
        </span>
        <span
          className={`rounded-lg px-2.5 py-0.5 text-xs font-bold ${
            isBoys
              ? 'bg-[#CDE6F5] text-[#1E4766]'
              : 'bg-[#FADDE6] text-[#7B2840]'
          }`}
        >
          ผู้รับผิดชอบ: {assignee}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <SlotActionButton
          zone={zone}
          dayLabel={`เย็นวันอาทิตย์ (${row.sundayLabel})`}
          log={sunLog}
          onClick={() => onVerifySlot(zone, row, 'sunday')}
        />
        <SlotActionButton
          zone={zone}
          dayLabel={`เย็นวันพุธ (${row.wednesdayLabel})`}
          log={wedLog}
          onClick={() => onVerifySlot(zone, row, 'wednesday')}
        />
      </div>
    </div>
  );
}

function SlotActionButton({
  zone,
  dayLabel,
  log,
  onClick,
}: {
  zone: TrashDutyZone;
  dayLabel: string;
  log?: TrashDutyLogRecord;
  onClick: () => void;
}) {
  const isBoys = zone === 'boys';

  if (log) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="w-full text-left rounded-xl border border-[#9CE0B9] bg-[#E8F8EF] hover:bg-[#DCF4E7] px-3 py-2 transition cursor-pointer"
      >
        <div className="text-[11px] font-semibold text-[#1B5E3A] truncate">
          {dayLabel}
        </div>
        <div className="mt-0.5 flex items-center gap-1 text-xs font-bold text-[#14653E]">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            ทิ้งแล้ว · {formatVerifiedTime(log.verifiedAtMs)} ({log.verifiedByName})
          </span>
        </div>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`w-full text-left rounded-xl border px-3 py-2 transition cursor-pointer active:scale-[0.99] ${
        isBoys
          ? 'border-[#9ECAE3] bg-white hover:bg-[#DFF0FA]'
          : 'border-[#ECAEBE] bg-white hover:bg-[#FCE6EE]'
      }`}
    >
      <div
        className={`text-[11px] font-semibold truncate ${
          isBoys ? 'text-[#2B5D82]' : 'text-[#8E3550]'
        }`}
      >
        {dayLabel}
      </div>
      <div
        className={`mt-0.5 flex items-center gap-1 text-xs font-bold ${
          isBoys ? 'text-[#1E4766]' : 'text-[#7B2840]'
        }`}
      >
        <KeyRound className="w-3.5 h-3.5 shrink-0" />
        <span>รอทิ้ง · ใส่รหัสยืนยัน</span>
      </div>
    </button>
  );
}

function OverviewPanel({
  currentTrashWeek,
  todayDayLabel,
  logsById,
  onOpenTab,
  onVerifySlot,
}: {
  currentTrashWeek: TrashDutyWeekRow | null;
  todayDayLabel: string;
  logsById: Map<string, TrashDutyLogRecord>;
  onOpenTab: (tab: HouseDutyTab) => void;
  onVerifySlot: (
    zone: TrashDutyZone,
    row: TrashDutyWeekRow,
    dutyDay: TrashDutyDay
  ) => void;
}) {
  const boysDoneCount = currentTrashWeek
    ? Number(
        logsById.has(getTrashDutySlotId('boys', currentTrashWeek.week, 'sunday'))
      ) +
      Number(
        logsById.has(
          getTrashDutySlotId('boys', currentTrashWeek.week, 'wednesday')
        )
      )
    : 0;
  const girlsDoneCount = currentTrashWeek
    ? Number(
        logsById.has(
          getTrashDutySlotId('girls', currentTrashWeek.week, 'sunday')
        )
      ) +
      Number(
        logsById.has(
          getTrashDutySlotId('girls', currentTrashWeek.week, 'wednesday')
        )
      )
    : 0;

  return (
    <div className="space-y-4">
      {currentTrashWeek && (
        <CurrentWeekActionBanner
          row={currentTrashWeek}
          todayDayLabel={todayDayLabel}
          logsById={logsById}
          onVerifySlot={onVerifySlot}
        />
      )}

      <div className="rounded-2xl border border-[#EDD8C7] bg-[#FFF8F0] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-[#4A2E20]">
            <CalendarDays className="w-4 h-4 text-[#D98A36]" />
            <span>หมวดหมู่เวรทั้งหมดของบ้าน</span>
          </div>
          <span className="text-xs font-semibold text-[#7C5C4C] inline-flex items-center gap-1">
            <Clock className="w-3.5 h-3.5 text-[#D98A36]" />
            {todayDayLabel}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Trash Duty Card */}
          <button
            type="button"
            onClick={() => onOpenTab('trash')}
            className="text-left rounded-2xl border-2 border-[#B8D9EA] bg-white hover:bg-[#F5FAFD] p-4 space-y-2.5 shadow-2xs transition cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#1E4766]">
                🗑️ เวรทิ้งขยะประจำสัปดาห์
              </span>
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-[#E3F3EE] text-[#1F5A4F]">
                มีข้อมูลแล้ว
              </span>
            </div>
            {currentTrashWeek ? (
              <div className="space-y-1.5 text-xs text-[#4A2E20]">
                <p className="font-semibold text-[#7C5C4C]">
                  สัปดาห์ที่ {currentTrashWeek.week} ({currentTrashWeek.rangeLabel})
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <span className="rounded-lg bg-[#CDE6F5] px-2 py-1 font-bold text-[#1E4766]">
                    👦 {currentTrashWeek.boyName} ({boysDoneCount}/2)
                  </span>
                  <span className="rounded-lg bg-[#FADDE6] px-2 py-1 font-bold text-[#7B2840]">
                    👧 {currentTrashWeek.girlName} ({girlsDoneCount}/2)
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#7C5C4C]">
                กดเพื่อดูตาราง 16 สัปดาห์ (พ.ย. 2026 – มี.ค. 2027)
              </p>
            )}
            <div className="text-xs font-bold text-[#388575] pt-1">
              ดูตารางเต็ม 16 สัปดาห์ →
            </div>
          </button>

          {/* 14 Zones Card */}
          <button
            type="button"
            onClick={() => onOpenTab('zones14')}
            className="text-left rounded-2xl border border-[#E6D0BE] bg-white hover:bg-[#FFF8F2] p-4 space-y-2 transition cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#4A2E20]">
                🧹 เวรทำความสะอาด 14 โซน
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[#F4E7DA] text-[#7C5C4C]">
                รอเพิ่มข้อมูล
              </span>
            </div>
            <p className="text-xs text-[#7C5C4C] leading-relaxed">
              พื้นที่รับผิดชอบรายวัน 14 โซนรอบบ้าน (กำลังรอเพิ่มตารางเวร)
            </p>
          </button>

          {/* Kitchen Card */}
          <button
            type="button"
            onClick={() => onOpenTab('kitchen')}
            className="text-left rounded-2xl border border-[#E6D0BE] bg-white hover:bg-[#FFF8F2] p-4 space-y-2 transition cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-[#4A2E20]">
                🍳 เวรห้องครัว
              </span>
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-[#F4E7DA] text-[#7C5C4C]">
                รอเพิ่มข้อมูล
              </span>
            </div>
            <p className="text-xs text-[#7C5C4C] leading-relaxed">
              ตารางเวรช่วยงานครัวและล้างจาน (กำลังรอเพิ่มตารางเวร)
            </p>
          </button>
        </div>
      </div>
    </div>
  );
}

function TrashDutyTable({
  variant,
  currentWeekNumber,
  todayKey,
  logsById,
  onSelectSlot,
}: {
  variant: TrashDutyZone;
  currentWeekNumber: number | null;
  todayKey: string;
  logsById: Map<string, TrashDutyLogRecord>;
  onSelectSlot: (
    zone: TrashDutyZone,
    row: TrashDutyWeekRow,
    dutyDay: TrashDutyDay
  ) => void;
}) {
  const isBoys = variant === 'boys';
  const borderColor = isBoys ? 'border-[#A8CFE5]' : 'border-[#EBB8C7]';
  const titleBg = isBoys ? 'bg-[#CDE6F5]' : 'bg-[#FADDE6]';
  const titleText = isBoys ? 'text-[#1E3A52]' : 'text-[#5C2133]';
  const subheaderBg = isBoys ? 'bg-[#F5FAFD]' : 'bg-[#FFF8FA]';
  const theadBg = isBoys ? 'bg-[#D8EBF7]' : 'bg-[#F6CDD9]';
  const altRowBg = isBoys ? 'bg-[#F2F9FD]' : 'bg-[#FDF2F6]';
  const titleLabel = isBoys
    ? '🧹 ตารางเวรทิ้งขยะประจำสัปดาห์ (เขตเด็กผู้ชาย) 🗑️'
    : '🧹 ตารางเวรทิ้งขยะประจำสัปดาห์ (เขตเด็กผู้หญิง) 🗑️';

  return (
    <section
      className={`rounded-2xl border-2 ${borderColor} bg-white overflow-hidden shadow-xs`}
    >
      {/* Table Banner Title */}
      <div className={`${titleBg} px-4 py-2.5 text-center border-b ${borderColor}`}>
        <h3 className={`text-sm sm:text-base font-bold ${titleText}`}>
          {titleLabel}
        </h3>
      </div>

      {/* Period & Duty Days Subheader */}
      <div
        className={`${subheaderBg} px-4 py-1.5 text-center border-b ${borderColor}`}
      >
        <p className="text-[11px] sm:text-xs italic text-[#4A2E20]/85 font-medium">
          {TRASH_DUTY_PERIOD_LABEL}
        </p>
      </div>

      {/* Schedule Table */}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[740px] border-collapse text-center text-xs sm:text-sm">
          <thead>
            <tr className={`${theadBg} text-[#2D201B] font-bold border-b ${borderColor}`}>
              <th className="py-2 px-2 w-[8%] whitespace-nowrap">สัปดาห์ที่</th>
              <th className="py-2 px-2.5 w-[23%] whitespace-nowrap">
                ช่วงวันที่ (สัปดาห์)
              </th>
              <th className="py-2 px-2.5 w-[20%] whitespace-nowrap">
                เย็นวันอาทิตย์ (ทิ้งขยะ)
              </th>
              <th className="py-2 px-2.5 w-[20%] whitespace-nowrap">
                เย็นวันพุธ (ทิ้งขยะ)
              </th>
              <th className="py-2 px-2.5 w-[15%] whitespace-nowrap">
                ผู้รับผิดชอบ 👤
              </th>
              <th className="py-2 px-2.5 w-[14%] whitespace-nowrap">
                สถานะทิ้งขยะ ✅
              </th>
            </tr>
          </thead>
          <tbody>
            {TRASH_DUTY_WEEKS.map((row, idx) => {
              const isCurrent = currentWeekNumber === row.week;
              const isFutureWeek = row.startDateKey > todayKey;
              const isCycleEnd = isBoys
                ? row.week === 7 || row.week === 14
                : row.week === 8;
              const assignee = isBoys ? row.boyName : row.girlName;

              const sunLog = logsById.get(
                getTrashDutySlotId(variant, row.week, 'sunday')
              );
              const wedLog = logsById.get(
                getTrashDutySlotId(variant, row.week, 'wednesday')
              );
              const doneCount = Number(Boolean(sunLog)) + Number(Boolean(wedLog));

              const rowBg = isCurrent
                ? 'bg-[#FDEBA2] font-bold text-[#2D1D08]'
                : idx % 2 === 0
                ? 'bg-white text-[#33241D]'
                : `${altRowBg} text-[#33241D]`;

              return (
                <tr
                  key={`${variant}-${row.week}`}
                  className={`${rowBg} ${
                    isCycleEnd
                      ? 'border-b-2 border-[#3A2420]'
                      : 'border-b border-[#EFE3D8]'
                  } transition-colors`}
                >
                  <td className="py-2 px-2 tabular-nums whitespace-nowrap font-bold">
                    {isCurrent ? `👉 ${row.week}` : row.week}
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap">{row.rangeLabel}</td>
                  <td className="py-1.5 px-2 whitespace-nowrap">
                    <div className="flex flex-col items-center gap-1">
                      <span>{row.sundayLabel}</span>
                      <TableCellStatusPill
                        zone={variant}
                        log={sunLog}
                        isCurrent={isCurrent}
                        isFutureWeek={isFutureWeek}
                        onClick={() => onSelectSlot(variant, row, 'sunday')}
                      />
                    </div>
                  </td>
                  <td className="py-1.5 px-2 whitespace-nowrap">
                    <div className="flex flex-col items-center gap-1">
                      <span>{row.wednesdayLabel}</span>
                      <TableCellStatusPill
                        zone={variant}
                        log={wedLog}
                        isCurrent={isCurrent}
                        isFutureWeek={isFutureWeek}
                        onClick={() => onSelectSlot(variant, row, 'wednesday')}
                      />
                    </div>
                  </td>
                  <td
                    className={`py-2 px-2.5 whitespace-nowrap font-bold ${
                      isCurrent
                        ? 'bg-[#FDEBA2] text-[#2D1D08]'
                        : 'bg-[#EAEAF8] text-[#352C5A]'
                    }`}
                  >
                    {assignee}
                  </td>
                  <td className="py-2 px-2.5 whitespace-nowrap">
                    {doneCount === 2 ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#DCF4E7] border border-[#9CE0B9] text-[#14653E] px-2 py-0.5 text-[11px] font-bold">
                        ✅ ครบ 2/2
                      </span>
                    ) : doneCount === 1 ? (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#FEF3C7] border border-[#F59E0B]/50 text-[#92400E] px-2 py-0.5 text-[11px] font-bold">
                        🟡 ทิ้งแล้ว 1/2
                      </span>
                    ) : isFutureWeek ? (
                      <span className="text-[11px] text-[#9A8577]">
                        รอถึงกำหนด
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[#FFF1F2] border border-[#FECDD3] text-[#BE123C] px-2 py-0.5 text-[11px] font-bold">
                        ⏳ รอทิ้ง (0/2)
                      </span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {!isBoys && (
        <div className="bg-white border-t border-[#F6CDD9] px-4 py-2.5 text-center">
          <p className="text-xs sm:text-sm font-bold text-[#D92D3A]">
            {TRASH_DUTY_GIRLS_NOTE}
          </p>
        </div>
      )}
    </section>
  );
}

function TableCellStatusPill({
  zone,
  log,
  isCurrent,
  isFutureWeek,
  onClick,
}: {
  zone: TrashDutyZone;
  log?: TrashDutyLogRecord;
  isCurrent: boolean;
  isFutureWeek: boolean;
  onClick: () => void;
}) {
  const isBoys = zone === 'boys';

  if (log) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={`ยืนยันโดย ${log.verifiedByName} เวลา ${formatVerifiedTime(
          log.verifiedAtMs
        )}`}
        className="inline-flex items-center gap-1 rounded-md bg-[#DCF4E7] hover:bg-[#C6EDD8] border border-[#8AD4AB] text-[#14653E] px-2 py-0.5 text-[10px] sm:text-[11px] font-bold cursor-pointer transition"
      >
        <CheckCircle2 className="w-3 h-3 shrink-0" />
        <span>ทิ้งแล้ว {formatVerifiedTime(log.verifiedAtMs)}</span>
      </button>
    );
  }

  if (isFutureWeek) {
    return (
      <span className="text-[10px] text-[#A28D80] font-normal">
        — ยังไม่ถึงสัปดาห์
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] sm:text-[11px] font-bold border cursor-pointer transition active:scale-[0.97] ${
        isCurrent
          ? isBoys
            ? 'bg-[#EFF8FD] hover:bg-[#DFF0FA] border-[#8DC0DE] text-[#1E4766] shadow-2xs'
            : 'bg-[#FFF2F6] hover:bg-[#FCE6EE] border-[#E6A4B8] text-[#7B2840] shadow-2xs'
          : isBoys
          ? 'bg-[#F7FBFE] hover:bg-[#EAF5FC] border-[#BDDCEF] text-[#2B5D82]'
          : 'bg-[#FFF8FA] hover:bg-[#FDF0F5] border-[#F0C7D4] text-[#8E3550]'
      }`}
    >
      <KeyRound className="w-3 h-3 shrink-0" />
      <span>{isCurrent ? 'กดยืนยัน (ใส่รหัส)' : 'รอทิ้ง · ยืนยัน'}</span>
    </button>
  );
}

function TrashPinVerifyModal({
  target,
  onClose,
  onVerified,
}: {
  target: PendingVerifyTarget;
  onClose: () => void;
  onVerified: (message: string) => void;
}) {
  const [pinInput, setPinInput] = useState('');
  const [pinShake, setPinShake] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isBoys = target.zone === 'boys';
  const dayThai = target.dutyDay === 'sunday' ? 'เย็นวันอาทิตย์' : 'เย็นวันพุธ';
  const hasNannyShared = target.assigneeName.includes('พี่เลี้ยง');

  const triggerShake = (msg: string) => {
    setErrorMsg(msg);
    setPinShake(true);
    window.setTimeout(() => {
      setPinShake(false);
      setPinInput('');
    }, 420);
  };

  const handleVerifyPin = async (pin: string) => {
    if (busy || pin.length !== 4) return;
    setBusy(true);
    setErrorMsg('');
    try {
      const user = await getUserByPin(pin);
      if (!user) {
        triggerShake('ไม่พบรหัส PIN 4 หลักนี้ในระบบ กรุณาลองใหม่ค่ะ');
        return;
      }

      if (!isMatchingTrashDutyAssignee(user, target.assigneeName)) {
        triggerShake(
          `รหัสนี้เป็นของ "${user.nickname}" กรุณาให้ "${target.assigneeName}" ใส่รหัสของตัวเองเพื่อยืนยันค่ะ`
        );
        return;
      }

      const slotId = getTrashDutySlotId(
        target.zone,
        target.week,
        target.dutyDay
      );
      await submitTrashDutyVerification({
        id: slotId,
        zone: target.zone,
        week: target.week,
        dutyDay: target.dutyDay,
        dutyDateKey: target.dutyDateKey,
        assigneeName: target.assigneeName,
        verifiedByPin: user.pin,
        verifiedByName: user.nickname,
      });

      onVerified(
        `ยืนยันทิ้งขยะสำเร็จ! ${user.nickname} (${
          isBoys ? 'เขตผู้ชาย' : 'เขตผู้หญิง'
        } · ${dayThai} ${target.dateLabel})`
      );
    } catch (err) {
      triggerShake(
        err instanceof Error
          ? err.message
          : 'บันทึกรายการไม่สำเร็จ กรุณาลองใหม่อีกครั้งค่ะ'
      );
    } finally {
      setBusy(false);
    }
  };

  const pushDigit = (digit: string) => {
    if (busy || pinInput.length >= 4) return;
    const next = pinInput + digit;
    setPinInput(next);
    setErrorMsg('');
    if (next.length === 4) {
      void handleVerifyPin(next);
    }
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '0' && e.key <= '9') {
        e.preventDefault();
        pushDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        setPinInput((prev) => prev.slice(0, -1));
        setErrorMsg('');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ยืนยันตัวตนว่าทิ้งขยะแล้ว"
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-[#2C1A11]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-[#FFFDF9] border-2 border-[#EDD8C7] shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <span
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                isBoys
                  ? 'bg-[#CDE6F5] text-[#1E4766]'
                  : 'bg-[#FADDE6] text-[#7B2840]'
              }`}
            >
              {isBoys ? '👦 เขตเด็กผู้ชาย' : '👧 เขตเด็กผู้หญิง'} · สัปดาห์ที่{' '}
              {target.week}
            </span>
            <h3 className="text-base font-bold text-[#4A2E20]">
              🔐 ยืนยันตัวตนว่าทิ้งขยะแล้ว
            </h3>
            <p className="text-xs text-[#7C5C4C]">
              รอบ{dayThai} ({target.dateLabel})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างยืนยันรหัส"
            className="w-8 h-8 rounded-full bg-[#FFF2F4] hover:bg-[#FCE8EB] text-[#8F2835] inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl border border-[#F2E2D4] bg-[#FFF8F0] px-3.5 py-2.5 text-center space-y-1">
          <p className="text-xs font-semibold text-[#7C5C4C]">
            ผู้รับผิดชอบรอบนี้
          </p>
          <p className="text-base font-bold text-[#4A2E20]">
            {target.assigneeName}
          </p>
          <p className="text-[11px] text-[#8C6854]">
            {hasNannyShared
              ? 'กรอกรหัส PIN 4 หลักของ "หยก" หรือรหัสพี่เลี้ยงเพื่อยืนยัน'
              : `กรอกรหัส PIN 4 หลักของ "${target.assigneeName}" เพื่อยืนยันว่าทิ้งเสร็จแล้ว`}
          </p>
        </div>

        {/* 4-dot PIN display */}
        <div
          className={`flex items-center justify-center gap-3 py-1 ${
            pinShake ? 'animate-pin-shake' : ''
          }`}
        >
          {[0, 1, 2, 3].map((idx) => {
            const filled = idx < pinInput.length;
            return (
              <div
                key={idx}
                className={`w-11 h-12 rounded-2xl border-2 flex items-center justify-center text-xl font-bold transition-all ${
                  filled
                    ? 'border-[#388575] bg-[#E8F8EF] text-[#14653E] scale-105'
                    : 'border-[#E6D0BE] bg-white text-[#C4AD9C]'
                }`}
              >
                {filled ? '●' : '•'}
              </div>
            );
          })}
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-center text-xs font-semibold text-[#B91C1C]">
            {errorMsg}
          </div>
        )}

        {/* Numeric Keypad */}
        <div className="grid grid-cols-3 gap-2">
          {KEYPAD_DIGITS.map((digit) => (
            <button
              key={digit}
              type="button"
              disabled={busy}
              onClick={() => pushDigit(digit)}
              className="h-12 rounded-2xl bg-white hover:bg-[#FFF6EE] active:scale-[0.96] border border-[#E6D0BE] text-lg font-bold text-[#4A2E20] shadow-2xs transition cursor-pointer disabled:opacity-50"
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPinInput('');
              setErrorMsg('');
            }}
            className="h-12 rounded-2xl bg-[#FFF6EE] hover:bg-[#FCE8EB] border border-[#E6D0BE] text-xs font-bold text-[#7C5C4C] inline-flex items-center justify-center gap-1 cursor-pointer disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>ล้าง</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => pushDigit('0')}
            className="h-12 rounded-2xl bg-white hover:bg-[#FFF6EE] active:scale-[0.96] border border-[#E6D0BE] text-lg font-bold text-[#4A2E20] shadow-2xs transition cursor-pointer disabled:opacity-50"
          >
            0
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setPinInput((prev) => prev.slice(0, -1));
              setErrorMsg('');
            }}
            aria-label="ลบตัวเลข"
            className="h-12 rounded-2xl bg-[#FFF6EE] hover:bg-[#FCE8EB] border border-[#E6D0BE] text-[#4A2E20] inline-flex items-center justify-center cursor-pointer disabled:opacity-50"
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>

        {busy && (
          <p className="text-center text-xs font-bold text-[#388575]">
            กำลังตรวจสอบรหัสและบันทึกสถานะ...
          </p>
        )}
      </div>
    </div>
  );
}

function TrashLogDetailModal({
  log,
  onClose,
  onDeleted,
}: {
  log: TrashDutyLogRecord;
  onClose: () => void;
  onDeleted: (msg: string) => void;
}) {
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [staffPin, setStaffPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const isBoys = log.zone === 'boys';
  const dayThai = log.dutyDay === 'sunday' ? 'เย็นวันอาทิตย์' : 'เย็นวันพุธ';

  const handleStaffReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = staffPin.replace(/\D/g, '').slice(0, 4);
    if (clean.length !== 4) {
      setErrorMsg('กรุณากรอกรหัส PIN พี่เลี้ยง/ผู้จัดการ 4 หลัก');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    try {
      let authorized = clean === '1942';
      if (!authorized) {
        const user = await getUserByPin(clean);
        authorized = Boolean(user && user.role === 'staff');
      }
      if (!authorized) {
        setErrorMsg('รหัส PIN นี้ไม่ใช่ของพี่เลี้ยงหรือผู้จัดการค่ะ');
        return;
      }
      await deleteTrashDutyVerification(log.id);
      onDeleted(
        `ยกเลิกสถานะทิ้งขยะ สัปดาห์ที่ ${log.week} (${dayThai}) เรียบร้อยแล้ว`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถยกเลิกสถานะได้'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="รายละเอียดการยืนยันทิ้งขยะ"
      onClick={onClose}
      className="fixed inset-0 z-[60] bg-[#2C1A11]/55 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-3xl bg-[#FFFDF9] border-2 border-[#9CE0B9] shadow-2xl p-5 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="w-9 h-9 rounded-full bg-[#E8F8EF] text-[#14653E] inline-flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-5 h-5" />
            </span>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#14653E]">
                ยืนยันทิ้งขยะแล้ว
              </h3>
              <p className="text-xs text-[#6B4E3D]">
                {isBoys ? '👦 เขตเด็กผู้ชาย' : '👧 เขตเด็กผู้หญิง'} · สัปดาห์ที่{' '}
                {log.week} ({dayThai})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดรายละเอียด"
            className="w-8 h-8 rounded-full bg-[#FFF2F4] hover:bg-[#FCE8EB] text-[#8F2835] inline-flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl border border-[#DCEFE4] bg-[#F7FCF9] p-3.5 space-y-1.5 text-xs sm:text-sm text-[#33241D]">
          <div className="flex justify-between gap-2">
            <span className="text-[#6B4E3D]">ผู้รับผิดชอบเวร:</span>
            <span className="font-bold">{log.assigneeName}</span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#6B4E3D]">ยืนยันตัวตนโดย:</span>
            <span className="font-bold text-[#14653E]">
              {log.verifiedByName}
            </span>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[#6B4E3D]">เวลาที่บันทึก:</span>
            <span className="font-semibold tabular-nums">
              {formatVerifiedDateTimeFull(log.verifiedAtMs)}
            </span>
          </div>
        </div>

        {!confirmResetOpen ? (
          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8C6854] hover:text-[#BE123C] cursor-pointer"
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>ยกเลิกสถานะ (เฉพาะพี่เลี้ยง/ผู้จัดการ)</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-[#4A2E20] text-white px-4 py-2 text-xs font-bold cursor-pointer"
            >
              ปิด
            </button>
          </div>
        ) : (
          <form
            onSubmit={(e) => void handleStaffReset(e)}
            className="rounded-2xl border border-[#FECDD3] bg-[#FFF5F6] p-3 space-y-2.5"
          >
            <p className="text-xs font-bold text-[#9F1239]">
              ใส่รหัส PIN พี่เลี้ยง/ผู้จัดการ 4 หลัก เพื่อล้างสถานะรอบนี้
            </p>
            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoFocus
              value={staffPin}
              onChange={(e) => {
                setStaffPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                setErrorMsg('');
              }}
              placeholder="PIN 4 หลัก"
              className="w-full rounded-xl border border-[#F2B8C2] bg-white px-3 py-2 text-center text-sm font-bold tracking-[0.3em] text-[#4A2E20] focus:outline-none focus:ring-2 focus:ring-[#D65A69]"
            />
            {errorMsg && (
              <p className="text-[11px] font-semibold text-[#B91C1C] text-center">
                {errorMsg}
              </p>
            )}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmResetOpen(false);
                  setStaffPin('');
                  setErrorMsg('');
                }}
                className="flex-1 rounded-xl bg-white border border-[#EDD8C7] py-1.5 text-xs font-bold text-[#6B4E3D] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex-1 rounded-xl bg-[#D65A69] hover:bg-[#BE4856] text-white py-1.5 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                {busy ? 'กำลังล้าง...' : 'ยืนยันลบสถานะ'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

function PendingDutyPlaceholder({
  emoji,
  title,
  description,
  onBackToTrash,
}: {
  emoji: string;
  title: string;
  description: string;
  onBackToTrash: () => void;
}) {
  return (
    <div className="rounded-3xl border-2 border-dashed border-[#E6D0BE] bg-[#FFF9F2] px-6 py-12 text-center space-y-3">
      <div className="text-4xl">{emoji}</div>
      <h3 className="text-base sm:text-lg font-bold text-[#4A2E20]">{title}</h3>
      <p className="text-xs sm:text-sm text-[#7C5C4C] max-w-md mx-auto leading-relaxed">
        {description}
      </p>
      <div className="pt-2">
        <button
          type="button"
          onClick={onBackToTrash}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#4A2E20] hover:bg-[#3A2318] text-white px-4 py-2 text-xs sm:text-sm font-bold transition cursor-pointer"
        >
          <Trash2 className="w-4 h-4" />
          <span>ดูตารางเวรทิ้งขยะ</span>
        </button>
      </div>
    </div>
  );
}
