import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  DEFAULT_DRIVER_STATUS,
  fetchAllReports,
  fetchDriverStatus,
  fetchDriverUnavailability,
  fetchOtLogs,
} from '../firebase';
import { RoutineLogRecord, RoutineSystemConfig } from '../types';
import {
  QUICK_QA_CHIPS,
  QuickQaDataset,
  answerQuickQuestion,
  formatQaAnswerForCopy,
} from '../utils/quickQaEngine';

interface QuickQaModalProps {
  routineConfig: RoutineSystemConfig;
  routineLogs: RoutineLogRecord[];
  now: Date;
  onClose: () => void;
}

async function copyAnswerSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.focus();
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function QuickQaModal({
  routineConfig,
  routineLogs,
  now,
  onClose,
}: QuickQaModalProps) {
  const [queryText, setQueryText] = useState('');
  const [activeQuestion, setActiveQuestion] = useState('สรุปยอดวันนี้');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [copied, setCopied] = useState(false);

  const [remoteData, setRemoteData] = useState<
    Omit<QuickQaDataset, 'routineConfig' | 'routineLogs'>
  >({
    wakeups: [],
    supplies: [],
    healths: [],
    attendances: [],
    leaves: [],
    driverStatus: DEFAULT_DRIVER_STATUS,
    otLogs: [],
    driverUnavailability: [],
    loadedAtMs: Date.now(),
  });

  const inputRef = useRef<HTMLInputElement | null>(null);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [reports, driverStatus, otLogs, driverUnavailability] =
        await Promise.all([
          fetchAllReports(120),
          fetchDriverStatus().catch(() => DEFAULT_DRIVER_STATUS),
          fetchOtLogs(60).catch(() => []),
          fetchDriverUnavailability().catch(() => []),
        ]);
      setRemoteData({
        wakeups: reports.wakeups,
        supplies: reports.supplies,
        healths: reports.healths,
        attendances: reports.attendances,
        leaves: reports.leaves,
        driverStatus,
        otLogs,
        driverUnavailability,
        loadedAtMs: Date.now(),
      });
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถดึงข้อมูลบางส่วนจาก Firebase ได้'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSnapshot();
  }, [loadSnapshot]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const dataset: QuickQaDataset = useMemo(
    () => ({
      routineConfig,
      routineLogs,
      ...remoteData,
    }),
    [routineConfig, routineLogs, remoteData]
  );

  const answer = useMemo(
    () => answerQuickQuestion(activeQuestion, dataset, now),
    [activeQuestion, dataset, now]
  );

  const handleSubmitQuestion = (raw?: string) => {
    const target = (raw !== undefined ? raw : queryText).trim();
    if (!target) {
      setActiveQuestion('สรุปยอดวันนี้');
      return;
    }
    setActiveQuestion(target);
    if (raw !== undefined) {
      setQueryText(raw);
    }
    setCopied(false);
  };

  const handleCopy = async () => {
    const text = formatQaAnswerForCopy(activeQuestion, answer);
    const ok = await copyAnswerSafely(text);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ระบบถามไวตอบไว BARNHEM"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#2C1A11]/40 backdrop-blur-[2px] flex items-start justify-center p-2.5 sm:p-5 overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl mt-2 sm:mt-8 rounded-3xl bg-[#FFFDF9] border-2 border-[#EDD8C7] shadow-xl overflow-hidden"
      >
        {/* Top Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-[#FFF6EC] border-b border-[#EDD8C7]">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex w-8 h-8 items-center justify-center rounded-xl bg-[#D98A36] text-white shrink-0 shadow-xs">
              <Sparkles className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#4A2E20] truncate">
                ถามไวตอบไว · ค้นหาข้อมูลสด
              </h2>
              <p className="text-[11px] text-[#7C5C4C] truncate">
                ดึงข้อมูลจริงจากฐานข้อมูล BARNHEM ทันที
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadSnapshot()}
              disabled={loading}
              title="รีเฟรชข้อมูลล่าสุดจาก Firebase"
              className="inline-flex items-center gap-1 rounded-xl bg-white hover:bg-[#FFF3E8] border border-[#EDD8C7] px-2.5 py-1.5 text-xs font-semibold text-[#4A2E20] disabled:opacity-50 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">รีเฟรช</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างถามไวตอบไว"
              className="p-2 rounded-xl bg-white hover:bg-[#FCE8EB] border border-[#EDD8C7] text-[#4A2E20] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          {/* Quick Ask Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmitQuestion();
            }}
            className="flex gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#9C7B68] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                autoFocus
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder="พิมพ์ชื่อคน, วันที่, หมวดหมู่ หรือคำถาม..."
                className="w-full rounded-2xl border-2 border-[#E8D2BF] bg-white pl-10 pr-8 py-2.5 text-sm text-[#4A2E20] placeholder:text-[#B09280] focus:outline-none focus:border-[#D98A36]"
              />
              {queryText && (
                <button
                  type="button"
                  onClick={() => {
                    setQueryText('');
                    inputRef.current?.focus();
                  }}
                  aria-label="ล้างข้อความค้นหา"
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#9C7B68] hover:bg-[#FFF3E8] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#D98A36] hover:bg-[#C37625] active:scale-[0.98] text-white font-bold text-sm px-4 py-2.5 shadow-xs transition cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>ถาม</span>
            </button>
          </form>

          {/* Quick Chips */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold text-[#7C5C4C]">
              คำถามยอดฮิต (กดดูคำตอบทันที)
            </div>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_QA_CHIPS.map((chip) => {
                const isActive = activeQuestion === chip;
                return (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleSubmitQuestion(chip)}
                    className={`rounded-xl px-3 py-1.5 text-xs font-semibold border transition cursor-pointer ${
                      isActive
                        ? 'bg-[#4A2E20] text-white border-[#4A2E20] shadow-xs'
                        : 'bg-[#FFF6EC] text-[#5D3D2C] border-[#EDD8C7] hover:bg-[#FDECD8]'
                    }`}
                  >
                    {chip}
                  </button>
                );
              })}
            </div>
          </div>

          {loadError && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] px-3 py-2 text-xs">
              {loadError}
            </div>
          )}

          {/* Instant Answer Card */}
          <section
            aria-live="polite"
            className={`rounded-2xl border-2 p-4 space-y-2.5 transition ${
              answer.matched
                ? 'bg-white border-[#E8D2BF] shadow-xs'
                : 'bg-[#FFF9F5] border-[#F3D9C3]'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <span className="inline-flex items-center rounded-lg bg-[#FFF3E8] border border-[#EDD8C7] px-2.5 py-0.5 text-[11px] font-bold text-[#9C5C20]">
                {answer.categoryLabel}
              </span>

              <button
                type="button"
                onClick={() => void handleCopy()}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold border transition cursor-pointer shrink-0 ${
                  copied
                    ? 'bg-[#E6F7EE] border-[#A6DFC0] text-[#1E7A4D]'
                    : 'bg-[#FFFDF9] hover:bg-[#FFF3E8] border-[#EDD8C7] text-[#4A2E20]'
                }`}
              >
                {copied ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copied ? 'คัดลอกแล้ว' : 'คัดลอกคำตอบ'}</span>
              </button>
            </div>

            {loading && remoteData.wakeups.length === 0 ? (
              <div className="py-3 text-xs text-[#7C5C4C]">
                กำลังดึงข้อมูลล่าสุดจากฐานข้อมูล...
              </div>
            ) : (
              <>
                <div>
                  <h3 className="text-sm sm:text-base font-bold text-[#4A2E20] leading-snug">
                    {answer.headline}
                  </h3>
                  {answer.subline && (
                    <p className="text-xs text-[#7C5C4C] mt-0.5">
                      {answer.subline}
                    </p>
                  )}
                </div>

                <ul className="space-y-1.5 pt-1">
                  {answer.items.map((line, i) => (
                    <li
                      key={i}
                      className="text-xs sm:text-sm text-[#4A2E20] leading-relaxed whitespace-pre-line bg-[#FFFBF7] rounded-xl px-3 py-2 border border-[#F5E6D8]"
                    >
                      {line}
                    </li>
                  ))}
                </ul>

                {answer.suggestions && answer.suggestions.length > 0 && (
                  <div className="pt-1 flex flex-wrap gap-1.5">
                    {answer.suggestions.map((sug) => (
                      <button
                        key={sug}
                        type="button"
                        onClick={() => handleSubmitQuestion(sug)}
                        className="rounded-lg bg-[#FCE8EB] hover:bg-[#F8D4DA] text-[#B83E50] px-2.5 py-1 text-xs font-semibold cursor-pointer"
                      >
                        ลองถาม: {sug}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
