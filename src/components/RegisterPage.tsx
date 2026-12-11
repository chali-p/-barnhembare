import React, { useState } from 'react';
import { CheckCircle2, HeartHandshake, ShieldCheck, Smile } from 'lucide-react';
import { registerUserWithPin } from '../firebase';
import { PAGE_PASTEL_THEMES } from '../pastelThemes';
import { BarnhemUser, UserRole } from '../types';
import { AnywhereDoor } from './AnywhereDoor';
import {
  BearAlertBox,
  BearAvatar,
  BearPawIcon,
  PeekingBearCorner,
} from './BearIcons';

interface RegisterPageProps {
  onBackHome: () => void;
}

export function RegisterPage({ onBackHome }: RegisterPageProps) {
  const [nickname, setNickname] = useState('');
  const [role, setRole] = useState<UserRole>('kid');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [registeredUser, setRegisteredUser] = useState<BarnhemUser | null>(null);
  const theme = PAGE_PASTEL_THEMES.register;

  const handlePinChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 4);
    setPin(digitsOnly);
    setErrorMsg('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanNick = nickname.trim();
    if (!cleanNick) {
      setErrorMsg('กรุณากรอกชื่อเล่นก่อนนะครับ');
      return;
    }
    if (!/^\d{4}$/.test(pin)) {
      setErrorMsg('กรุณาตั้งรหัส PIN เป็นตัวเลข 4 หลักให้ครบถ้วน');
      return;
    }
    if (pin === '1942') {
      setErrorMsg('รหัส PIN 4 หลักนี้มีผู้ใช้งานแล้ว กรุณาเปลี่ยนเป็นตัวเลขอื่น');
      return;
    }

    setSubmitting(true);
    try {
      const created = await registerUserWithPin({
        nickname: cleanNick,
        role,
        pin,
      });
      setRegisteredUser(created);
    } catch (err) {
      if (err instanceof Error && err.message === 'PIN_DUPLICATE') {
        setErrorMsg('รหัส PIN 4 หลักนี้มีผู้ใช้งานแล้ว กรุณาเปลี่ยนเป็นตัวเลขอื่น');
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'เกิดข้อผิดพลาดในการลงทะเบียน กรุณาลองใหม่อีกครั้ง'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (registeredUser) {
    return (
      <main className="max-w-lg mx-auto px-4 py-6 pb-safe">
        <div className="relative pt-7">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 z-10">
            <PeekingBearCorner className="w-24 h-14" />
          </div>
          <div
            className={`rounded-3xl border-2 p-6 sm:p-8 text-center shadow-sm ${theme.cardClass}`}
          >
            <div className="w-16 h-16 mx-auto rounded-full bg-[#E3F3EE] text-[#388575] flex items-center justify-center mb-4">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h1 className="text-2xl font-bold text-[#4A2E20] font-display">
              ลงทะเบียนสำเร็จแล้ว!
            </h1>
            <p className="mt-1 text-sm text-[#7C5C4C]">
              กรุณาจำรหัส PIN 4 หลักนี้ไว้ใช้เข้าสู่เมนูต่างๆ ของ BARNHEM
            </p>

            {/* Confirmation Badge */}
            <div
              className={`mt-6 rounded-3xl border-2 p-6 ${theme.softSurface} border-[#F4C7BC]`}
            >
              <BearAvatar className="w-16 h-16 mx-auto mb-3" />
              <div className="text-xs font-semibold text-[#7C5C4C]">
                {registeredUser.role === 'kid'
                  ? 'สถานะ: น้อง (Kid)'
                  : 'สถานะ: ผู้ใหญ่ / พี่เลี้ยง (Staff)'}
              </div>
              <div className="mt-1 text-2xl font-bold text-[#4A2E20] font-display">
                {registeredUser.nickname}
              </div>

              <div className={`mt-4 pt-4 border-t ${theme.dividerClass}`}>
                <div className="text-xs font-semibold text-[#7C5C4C]">
                  รหัส PIN ประจำตัวของคุณ
                </div>
                <div className="mt-2 flex items-center justify-center gap-2.5">
                  {registeredUser.pin.split('').map((digit, idx) => (
                    <span
                      key={idx}
                      className="w-12 h-14 rounded-2xl bg-white border-2 border-[#E88C7E]/60 flex items-center justify-center text-2xl font-extrabold text-[#4A2E20] tabular-nums"
                    >
                      {digit}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={onBackHome}
                className="flex-1 min-h-[50px] rounded-2xl bg-[#4A2E20] text-white font-semibold px-6 py-3 hover:bg-[#3A2318] active:scale-[0.98] transition-all"
              >
                กลับสู่หน้าหลัก
              </button>
              <button
                type="button"
                onClick={() => {
                  setRegisteredUser(null);
                  setNickname('');
                  setPin('');
                  setRole('kid');
                }}
                className={`flex-1 min-h-[50px] rounded-2xl border text-[#4A2E20] font-semibold px-6 py-3 transition-all ${theme.actionKeyClass}`}
              >
                ลงทะเบียนเพิ่มอีกคน
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-md mx-auto px-3 sm:px-4 py-4 pb-safe">
      <form onSubmit={handleSubmit}>
        <AnywhereDoor
          theme={theme}
          upperPanel={
            <div className="space-y-4">
              <div className="text-center">
                <p className={`text-xs font-bold ${theme.accentText}`}>
                  ประตูสี{theme.name}
                </p>
                <h1 className="mt-1 text-xl sm:text-2xl font-bold text-[#4A2E20] font-display">
                  ลงทะเบียนผู้ใช้ใหม่
                </h1>
                <p className="mt-0.5 text-xs sm:text-sm text-[#7C5C4C]">
                  ตั้งรหัส PIN 4 หลักครั้งเดียว ใช้ได้ทุกเมนู
                </p>
              </div>

              {errorMsg && (
                <BearAlertBox variant="error">
                  <p className="font-semibold text-xs sm:text-sm">{errorMsg}</p>
                </BearAlertBox>
              )}

              <div>
                <label
                  htmlFor="reg-nickname"
                  className="block text-sm font-bold text-[#4A2E20] mb-1.5"
                >
                  1. ชื่อเล่น (Nickname)
                </label>
                <input
                  id="reg-nickname"
                  type="text"
                  value={nickname}
                  onChange={(e) => {
                    setNickname(e.target.value);
                    setErrorMsg('');
                  }}
                  maxLength={60}
                  placeholder="เช่น น้องต้นกล้า หรือ พี่เมย์"
                  className={`w-full min-h-[46px] rounded-2xl border-2 px-3.5 py-2.5 text-sm sm:text-base text-[#4A2E20] placeholder:text-[#A98D7B] focus:outline-none ${theme.inputClass}`}
                  required
                />
              </div>
            </div>
          }
          lowerPanel={
            <div className="space-y-4">
              <div>
                <span className="block text-sm font-bold text-[#4A2E20] mb-1.5">
                  2. เลือกสถานะของคุณ
                </span>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setRole('kid')}
                    className={`min-h-[76px] rounded-2xl border-2 p-3 flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
                      role === 'kid'
                        ? 'bg-[#FCE8EB] border-[#D65A69] text-[#4A2E20] shadow-xs'
                        : 'bg-white border-[#E6D0BE] text-[#7C5C4C] hover:border-[#D65A69]/50'
                    }`}
                  >
                    <Smile
                      className={`w-6 h-6 ${
                        role === 'kid' ? 'text-[#D65A69]' : 'text-[#A6744E]'
                      }`}
                    />
                    <span className="font-bold text-sm">น้อง (Kid)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setRole('staff')}
                    className={`min-h-[76px] rounded-2xl border-2 p-3 flex flex-col items-center justify-center gap-1.5 transition-all active:scale-[0.98] ${
                      role === 'staff'
                        ? 'bg-[#E3F3EE] border-[#388575] text-[#4A2E20] shadow-xs'
                        : 'bg-white border-[#E6D0BE] text-[#7C5C4C] hover:border-[#388575]/50'
                    }`}
                  >
                    <HeartHandshake
                      className={`w-6 h-6 ${
                        role === 'staff' ? 'text-[#388575]' : 'text-[#A6744E]'
                      }`}
                    />
                    <span className="font-bold text-sm text-center leading-tight">
                      พี่เลี้ยง (Staff)
                    </span>
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-pin"
                  className="block text-sm font-bold text-[#4A2E20] mb-1.5"
                >
                  3. ตั้งรหัส PIN 4 หลัก
                </label>
                <input
                  id="reg-pin"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]{4}"
                  maxLength={4}
                  value={pin}
                  onChange={handlePinChange}
                  placeholder="กรอกตัวเลข 4 หลัก เช่น 1234"
                  className={`w-full min-h-[52px] rounded-2xl border-2 px-4 py-2.5 text-center text-2xl font-extrabold tracking-[0.6em] text-[#4A2E20] tabular-nums placeholder:text-sm placeholder:tracking-normal placeholder:font-normal placeholder:text-[#A98D7B] focus:outline-none ${theme.inputClass}`}
                  required
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`w-full min-h-[50px] rounded-2xl font-bold text-base px-5 py-3 flex items-center justify-center gap-2 shadow-sm active:scale-[0.98] transition-all disabled:opacity-60 ${theme.primaryBtn}`}
              >
                <BearPawIcon className="w-5 h-5" />
                <span>
                  {submitting ? 'กำลังบันทึกข้อมูล...' : 'ยืนยันการลงทะเบียน'}
                </span>
                <ShieldCheck className="w-5 h-5" />
              </button>
            </div>
          }
        />
      </form>
    </main>
  );
}
