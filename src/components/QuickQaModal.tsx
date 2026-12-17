import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import {
  DEFAULT_DRIVER_STATUS,
  DEFAULT_ROSTER_MODE,
  fetchAllReports,
  fetchDriverStatus,
  fetchDriverUnavailability,
  fetchOtLogs,
  fetchRosterMode,
} from '../firebase';
import { RoutineLogRecord, RoutineSystemConfig } from '../types';
import {
  QUICK_QA_CHIPS,
  QuickQaDataset,
  answerQuickQuestion,
  formatQaAnswerForCopy,
} from '../utils/quickQaEngine';
import { BearAvatar } from './BearIcons';

interface QuickQaModalProps {
  routineConfig: RoutineSystemConfig;
  routineLogs: RoutineLogRecord[];
  now: Date;
  onClose: () => void;
}

interface ChatTurn {
  id: string;
  role: 'user' | 'assistant';
  question: string;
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
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      id: 'welcome-summary',
      role: 'assistant',
      question: 'สรุปยอดวันนี้',
    },
  ]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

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
    rosterMode: DEFAULT_ROSTER_MODE,
    loadedAtMs: Date.now(),
  });

  const inputRef = useRef<HTMLInputElement | null>(null);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const loadSnapshot = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [reports, driverStatus, otLogs, driverUnavailability, rosterMode] =
        await Promise.all([
          fetchAllReports(120),
          fetchDriverStatus().catch(() => DEFAULT_DRIVER_STATUS),
          fetchOtLogs(60).catch(() => []),
          fetchDriverUnavailability().catch(() => []),
          fetchRosterMode().catch(() => DEFAULT_ROSTER_MODE),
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
        rosterMode,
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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [turns.length]);

  const dataset: QuickQaDataset = useMemo(
    () => ({
      routineConfig,
      routineLogs,
      ...remoteData,
    }),
    [routineConfig, routineLogs, remoteData]
  );

  const handleSubmitQuestion = (raw?: string) => {
    const target = (raw !== undefined ? raw : queryText).trim();
    if (!target) return;
    const stamp = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setTurns((prev) => [
      ...prev,
      { id: `u-${stamp}`, role: 'user', question: target },
      { id: `a-${stamp}`, role: 'assistant', question: target },
    ]);
    if (raw === undefined) {
      setQueryText('');
    }
    setCopiedId(null);
  };

  const handleCopyTurn = async (turnId: string, question: string) => {
    const ans = answerQuickQuestion(question, dataset, now);
    const text = formatQaAnswerForCopy(question, ans);
    const ok = await copyAnswerSafely(text);
    if (ok) {
      setCopiedId(turnId);
      window.setTimeout(() => {
        setCopiedId((cur) => (cur === turnId ? null : cur));
      }, 1800);
    }
  };

  const lastUserQuestion = useMemo(() => {
    for (let i = turns.length - 1; i >= 0; i -= 1) {
      if (turns[i].role === 'user') return turns[i].question;
    }
    return '';
  }, [turns]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ระบบถามตอบอัตโนมัติ BARNHEM"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[#2C1A11]/40 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-5"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl h-[92dvh] sm:h-[min(86dvh,760px)] rounded-t-3xl sm:rounded-3xl bg-[#FFFDF9] border-2 border-b-0 sm:border-b-2 border-[#EDD8C7] shadow-xl flex flex-col overflow-hidden"
      >
        {/* Top Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 bg-[#FFF6EC] border-b border-[#EDD8C7]">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex w-10 h-10 items-center justify-center rounded-xl bg-white border border-[#EDD8C7] shrink-0 shadow-xs">
              <BearAvatar className="w-8 h-8" />
            </span>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-[#4A2E20] truncate">
                ถามตอบอัตโนมัติ
              </h2>
              <p className="text-[11px] text-[#7C5C4C] truncate">
                ถาม-ตอบสดจากฐานข้อมูล BARNHEM
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadSnapshot()}
              disabled={loading}
              title="รีเฟรชข้อมูลล่าสุดจาก Firebase"
              className="inline-flex items-center gap-1 min-h-[38px] rounded-xl bg-white hover:bg-[#FFF3E8] border border-[#EDD8C7] px-2.5 py-1.5 text-xs font-semibold text-[#4A2E20] disabled:opacity-50 transition cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">รีเฟรช</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="ปิดหน้าต่างถามตอบอัตโนมัติ"
              className="min-w-[38px] min-h-[38px] inline-flex items-center justify-center rounded-xl bg-white hover:bg-[#FCE8EB] border border-[#EDD8C7] text-[#4A2E20] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Chat Conversation Area (Gemini-style top-to-bottom thread) */}
        <div
          aria-live="polite"
          className="flex-1 overflow-y-auto px-3.5 sm:px-5 py-4 space-y-5 bg-[#FFFDF9]"
        >
          {loadError && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] px-3 py-2 text-xs">
              {loadError}
            </div>
          )}

          {loading && remoteData.wakeups.length === 0 ? (
            <div className="flex items-start gap-2.5">
              <BearAvatar className="w-8 h-8 shrink-0 mt-0.5" />
              <div className="rounded-2xl rounded-tl-sm bg-[#FFF6EC] border border-[#EDD8C7] px-4 py-3 text-xs sm:text-sm text-[#7C5C4C]">
                กำลังดึงข้อมูลล่าสุดจากฐานข้อมูล...
              </div>
            </div>
          ) : (
            turns.map((turn) => {
              if (turn.role === 'user') {
                return (
                  <div key={turn.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#4A2E20] text-white px-4 py-2.5 text-sm font-medium leading-relaxed shadow-xs">
                      {turn.question}
                    </div>
                  </div>
                );
              }

              const ans = answerQuickQuestion(turn.question, dataset, now);
              const isCopied = copiedId === turn.id;

              return (
                <div key={turn.id} className="flex items-start gap-2.5 sm:gap-3">
                  <BearAvatar className="w-8 h-8 shrink-0 mt-0.5" />

                  <div className="flex-1 min-w-0 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-[#9C5C20]">
                        น้องหมี BARNHEM · {ans.categoryLabel}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          void handleCopyTurn(turn.id, turn.question)
                        }
                        className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
                          isCopied
                            ? 'bg-[#E6F7EE] border-[#A6DFC0] text-[#1E7A4D]'
                            : 'bg-white hover:bg-[#FFF3E8] border-[#EDD8C7] text-[#4A2E20]'
                        }`}
                      >
                        {isCopied ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        <span>{isCopied ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                      </button>
                    </div>

                    <div
                      className={`rounded-2xl rounded-tl-sm border p-3.5 sm:p-4 space-y-2.5 ${
                        ans.matched
                          ? 'bg-white border-[#E8D2BF] shadow-2xs'
                          : 'bg-[#FFF8F3] border-[#F3D4BA]'
                      }`}
                    >
                      <div>
                        <h3 className="text-sm sm:text-[15px] font-bold text-[#4A2E20] leading-snug">
                          {ans.headline}
                        </h3>
                        {ans.subline && (
                          <p className="text-xs sm:text-[13px] text-[#7C5C4C] mt-1 leading-relaxed">
                            {ans.subline}
                          </p>
                        )}
                      </div>

                      <ul className="space-y-1.5 pt-0.5">
                        {ans.items.map((line, i) => (
                          <li
                            key={i}
                            className="text-xs sm:text-sm text-[#4A2E20] leading-relaxed whitespace-pre-line bg-[#FFFBF7] rounded-xl px-3 py-2 border border-[#F5E6D8]"
                          >
                            {line}
                          </li>
                        ))}
                      </ul>

                      {ans.suggestions && ans.suggestions.length > 0 && (
                        <div className="pt-1 flex flex-wrap gap-1.5">
                          {ans.suggestions.map((sug) => (
                            <button
                              key={sug}
                              type="button"
                              onClick={() => handleSubmitQuestion(sug)}
                              className="rounded-xl bg-[#FCE8EB] hover:bg-[#F8D4DA] text-[#B83E50] px-2.5 py-1.5 text-xs font-semibold cursor-pointer transition"
                            >
                              {sug}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Bottom-Pinned Gemini-Style Prompt Dock */}
        <div className="shrink-0 border-t border-[#EDD8C7] bg-[#FFF8F0] px-3 sm:px-5 pt-2.5 pb-3 sm:pb-4 pb-safe space-y-2">
          {/* Quick Prompt Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto sm:flex-wrap pb-0.5">
            {QUICK_QA_CHIPS.map((chip) => {
              const isLatest = lastUserQuestion === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => handleSubmitQuestion(chip)}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold border whitespace-nowrap shrink-0 transition cursor-pointer ${
                    isLatest
                      ? 'bg-[#4A2E20] text-white border-[#4A2E20] shadow-xs'
                      : 'bg-white text-[#5D3D2C] border-[#E6D0BE] hover:bg-[#FFF0E0]'
                  }`}
                >
                  {chip}
                </button>
              );
            })}
          </div>

          {/* Chat Input Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSubmitQuestion();
            }}
            className="flex items-center gap-2 rounded-3xl border-2 border-[#E8D2BF] bg-white px-3.5 py-1.5 shadow-xs focus-within:border-[#D98A36] transition-colors"
          >
            <input
              ref={inputRef}
              type="text"
              autoFocus
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="ถามน้องหมีได้เลย... (เช่น ชื่อคน, ตารางเวร, วันลา, กติกาใหม่, วันที่)"
              className="flex-1 min-w-0 bg-transparent py-2 text-sm text-[#4A2E20] placeholder:text-[#B09280] focus:outline-none"
            />
            {queryText && (
              <button
                type="button"
                onClick={() => {
                  setQueryText('');
                  inputRef.current?.focus();
                }}
                aria-label="ล้างข้อความคำถาม"
                className="p-1.5 rounded-full text-[#9C7B68] hover:bg-[#FFF3E8] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            )}
            <button
              type="submit"
              disabled={!queryText.trim()}
              aria-label="ส่งคำถาม"
              className="w-10 h-10 rounded-full bg-[#D98A36] hover:bg-[#C37625] disabled:bg-[#E8D2BF] disabled:text-white/80 active:scale-[0.96] text-white inline-flex items-center justify-center shadow-xs transition cursor-pointer shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
