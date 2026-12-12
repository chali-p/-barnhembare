import { AlertTriangle, Trash2, X } from 'lucide-react';

export interface ConfirmActionState {
  title: string;
  description: string;
  confirmLabel?: string;
  tone?: 'danger' | 'warning';
  onConfirm: () => Promise<void> | void;
}

interface ConfirmActionModalProps {
  action: ConfirmActionState | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmActionModal({
  action,
  busy = false,
  onCancel,
  onConfirm,
}: ConfirmActionModalProps) {
  if (!action) return null;

  const isWarning = action.tone === 'warning';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-action-title"
      onClick={() => {
        if (!busy) onCancel();
      }}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-white border-2 border-[#EFAFB7] p-5 sm:p-6 shadow-2xl space-y-4 text-[#4A2E20]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                isWarning
                  ? 'bg-[#FEF6E0] text-[#9A4300] border border-[#F0D395]'
                  : 'bg-[#FCE8EB] text-[#8F2835] border border-[#EFAFB7]'
              }`}
            >
              <AlertTriangle className="w-5 h-5" />
            </div>
            <h2
              id="confirm-action-title"
              className="text-base sm:text-lg font-bold font-display text-[#4A2E20]"
            >
              {action.title}
            </h2>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            aria-label="ปิดหน้าต่างยืนยัน"
            className="w-9 h-9 rounded-xl bg-[#FFF3E8] text-[#7C5C4C] flex items-center justify-center hover:bg-[#FFE8D6] disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-3.5 space-y-1.5 text-xs sm:text-sm leading-relaxed text-[#5C3A21]">
          <p className="font-semibold">{action.description}</p>
          <p className="text-[11px] text-[#8F2835] font-semibold">
            * เมื่อกดยืนยันแล้ว ระบบจะลบ/เคลียร์ข้อมูลออกจากฐานข้อมูลจริงทันทีค่ะ
          </p>
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="flex-1 min-h-[46px] rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3] text-sm font-bold text-[#5C3A21] px-4 py-2.5 hover:bg-[#FFE8D6] disabled:opacity-50"
          >
            ยกเลิก
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`flex-1 min-h-[46px] rounded-2xl text-white text-sm font-bold px-4 py-2.5 flex items-center justify-center gap-1.5 shadow-xs active:scale-[0.98] transition-all disabled:opacity-60 ${
              isWarning
                ? 'bg-[#C85A2B] hover:bg-[#AD4B21]'
                : 'bg-[#C93B4D] hover:bg-[#AC2F3F]'
            }`}
          >
            <Trash2 className="w-4 h-4" />
            <span>
              {busy
                ? 'กำลังดำเนินการ...'
                : action.confirmLabel || 'ยืนยันลบข้อมูลจริงๆ'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
