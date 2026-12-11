import React, { useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import { changeStaffPersonalPin } from '../firebase';
import { BarnhemUser } from '../types';
import { BearAlertBox, BearPawIcon } from './BearIcons';

interface ChangePinButtonProps {
  user: BarnhemUser;
  onPinChanged?: (updatedUser: BarnhemUser) => void;
}

export function ChangePinButton({ user, onPinChanged }: ChangePinButtonProps) {
  const [open, setOpen] = useState(false);
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Master PIN 1942 remains hidden and never exposes PIN management
  if (user.isMasterAdmin || user.pin === '1942') {
    return null;
  }

  const handleClose = () => {
    if (saving) return;
    setOpen(false);
    setNewPin('');
    setConfirmPin('');
    setErrorMsg('');
    setSuccessMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!/^\d{4}$/.test(newPin)) {
      setErrorMsg('กรุณากรอกรหัส PIN ใหม่เป็นตัวเลข 4 หลัก');
      return;
    }
    if (newPin !== confirmPin) {
      setErrorMsg('รหัส PIN ยืนยันไม่ตรงกัน');
      return;
    }

    setSaving(true);
    try {
      const updated = await changeStaffPersonalPin({ user, newPin });
      setSuccessMsg(`เปลี่ยนรหัส PIN ของ ${user.nickname} เป็น ${updated.pin} เรียบร้อยแล้ว`);
      onPinChanged?.(updated);
      setTimeout(() => {
        setOpen(false);
        setNewPin('');
        setConfirmPin('');
        setSuccessMsg('');
      }, 1200);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถเปลี่ยนรหัส PIN ได้'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErrorMsg('');
          setSuccessMsg('');
          setOpen(true);
        }}
        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#E3F5EE] border border-[#B6E4D4] text-xs font-bold text-[#5C3A21] inline-flex items-center gap-1.5 hover:bg-[#D1EFE3] active:scale-[0.98] transition-all shrink-0"
      >
        <KeyRound className="w-3.5 h-3.5 text-[#287863]" />
        <span>เปลี่ยนรหัส PIN ของฉัน</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-[#5C3A21]/45 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={handleClose}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[#FBFEFD] border-2 border-[#B6E4D4] p-5 sm:p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2 pb-3 border-b border-[#D5EFE5]">
              <div>
                <p className="text-xs font-bold text-[#287863]">
                  บัญชีพี่เลี้ยง: {user.nickname}
                </p>
                <h2 className="text-lg font-bold text-[#5C3A21] font-display">
                  เปลี่ยนรหัส PIN ส่วนตัว
                </h2>
              </div>
              <button
                type="button"
                onClick={handleClose}
                aria-label="ปิดหน้าต่าง"
                className="w-9 h-9 rounded-xl bg-[#EEF9F4] border border-[#B6E4D4] text-[#5C3A21] flex items-center justify-center hover:bg-[#D8F2E8]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && (
              <BearAlertBox variant="error">
                <p className="text-xs font-semibold">{errorMsg}</p>
              </BearAlertBox>
            )}
            {successMsg && (
              <BearAlertBox variant="success">
                <p className="text-xs font-semibold">{successMsg}</p>
              </BearAlertBox>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <div>
                <label
                  htmlFor="new-staff-pin"
                  className="block text-xs font-bold text-[#5C3A21] mb-1"
                >
                  รหัส PIN ใหม่ (ตัวเลข 4 หลัก)
                </label>
                <input
                  id="new-staff-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  value={newPin}
                  onChange={(e) =>
                    setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="เช่น 5678"
                  className="w-full min-h-[48px] rounded-2xl bg-[#F6FCF9] border-2 border-[#C1E8DA] px-4 py-2 text-center text-lg font-bold tracking-[0.4em] text-[#5C3A21] focus:outline-none focus:border-[#3B947C]"
                  required
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-staff-pin"
                  className="block text-xs font-bold text-[#5C3A21] mb-1"
                >
                  ยืนยันรหัส PIN ใหม่อีกครั้ง
                </label>
                <input
                  id="confirm-staff-pin"
                  type="password"
                  inputMode="numeric"
                  pattern="\d{4}"
                  maxLength={4}
                  value={confirmPin}
                  onChange={(e) =>
                    setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                  }
                  placeholder="กรอกซ้ำ 4 หลัก"
                  className="w-full min-h-[48px] rounded-2xl bg-[#F6FCF9] border-2 border-[#C1E8DA] px-4 py-2 text-center text-lg font-bold tracking-[0.4em] text-[#5C3A21] focus:outline-none focus:border-[#3B947C]"
                  required
                />
              </div>

              <p className="text-[11px] text-[#7C5C4C]">
                ระบบจะตรวจสอบไม่ให้ซ้ำกับรหัสของสมาชิกคนอื่นโดยอัตโนมัติ
              </p>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleClose}
                  className="flex-1 min-h-[46px] rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] text-sm font-bold text-[#5C3A21] hover:bg-[#D8F2E8]"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving || newPin.length !== 4 || confirmPin.length !== 4}
                  className="flex-1 min-h-[46px] rounded-2xl bg-[#3B947C] text-white text-sm font-bold flex items-center justify-center gap-1.5 hover:bg-[#2F7D68] disabled:opacity-50"
                >
                  <BearPawIcon className="w-4 h-4" />
                  <span>{saving ? 'กำลังบันทึก...' : 'บันทึกรหัสใหม่'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
