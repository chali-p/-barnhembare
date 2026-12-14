import { useEffect, useState } from 'react';
import { Delete, RotateCcw, UserPlus } from 'lucide-react';
import { getUserByPin } from '../firebase';
import { PAGE_PASTEL_THEMES } from '../pastelThemes';
import {
  AppPage,
  BarnhemUser,
  KID_ONLY_PAGES,
  MENU_METADATA,
  STAFF_ONLY_PAGES,
  formatKidDisplayName,
  isManagerUser,
} from '../types';
import { AnywhereDoor } from './AnywhereDoor';
import { BearAlertBox, BearPawIcon } from './BearIcons';

interface PinPadScreenProps {
  targetPage: Exclude<AppPage, 'home' | 'register'>;
  customTitle?: string;
  customSubtitle?: string;
  onVerified: (user: BarnhemUser) => void;
  onGoRegister: () => void;
}

export function PinPadScreen({
  targetPage,
  customTitle,
  customSubtitle,
  onVerified,
  onGoRegister,
}: PinPadScreenProps) {
  const [pin, setPin] = useState('');
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [notFound, setNotFound] = useState(false);
  const [shake, setShake] = useState(false);
  const [doorOpen, setDoorOpen] = useState(false);
  const [unlockedUser, setUnlockedUser] = useState<BarnhemUser | null>(null);

  const meta = MENU_METADATA[targetPage];
  const isStaffTarget = STAFF_ONLY_PAGES.includes(targetPage);
  const isKidOnlyTarget = KID_ONLY_PAGES.includes(targetPage);
  const theme = PAGE_PASTEL_THEMES[targetPage];

  useEffect(() => {
    setPin('');
    setErrorMsg('');
    setNotFound(false);
    setChecking(false);
    setDoorOpen(false);
    setUnlockedUser(null);
  }, [targetPage]);

  const triggerError = (msg: string, isNotFoundError = false) => {
    setErrorMsg(msg);
    setNotFound(isNotFoundError);
    setShake(true);
    setTimeout(() => {
      setShake(false);
      setPin('');
    }, 450);
  };

  const verifyPin = async (fullPin: string) => {
    setChecking(true);
    setErrorMsg('');
    setNotFound(false);
    try {
      // Silent Master Admin PIN (1942): allowed into every menu without existing in users list
      if (fullPin === '1942') {
        const masterAdmin: BarnhemUser = {
          userId: '1942',
          nickname: 'ผู้ดูแลระบบ',
          role: 'staff',
          pin: '1942',
          isMasterAdmin: true,
        };
        setUnlockedUser(masterAdmin);
        setDoorOpen(true);
        setTimeout(() => {
          onVerified(masterAdmin);
        }, 750);
        return;
      }

      const user = await getUserByPin(fullPin);
      if (!user) {
        triggerError('ไม่พบรหัสนี้ กรุณากดลงทะเบียนใช้งานครั้งแรก', true);
        return;
      }
      const isManager = isManagerUser(user);
      if (targetPage === 'settings' && !isManager) {
        triggerError(
          'หน้าภาพรวมส่วนตัวนี้สำหรับผู้จัดการและผู้ดูแลระบบเท่านั้นค่ะ',
          false
        );
        return;
      }
      if (user.role === 'kid' && isStaffTarget) {
        triggerError('หน้านี้สำหรับพี่เลี้ยงเท่านั้นนะ', false);
        return;
      }
      if (user.role !== 'kid' && isKidOnlyTarget && !isManager) {
        triggerError('เมนูเบิกรายการซื้อของใช้ สำหรับน้องๆ (เด็ก) เท่านั้นนะ', false);
        return;
      }
      setUnlockedUser(user);
      setDoorOpen(true);
      setTimeout(() => {
        onVerified(user);
      }, 750);
    } catch {
      triggerError('ไม่สามารถตรวจสอบรหัส PIN ได้ กรุณาลองใหม่อีกครั้ง', false);
    } finally {
      setChecking(false);
    }
  };

  const handleDigit = (digit: string) => {
    if (checking || doorOpen || pin.length >= 4) return;
    const nextPin = pin + digit;
    setPin(nextPin);
    setErrorMsg('');
    setNotFound(false);
    if (nextPin.length === 4) {
      void verifyPin(nextPin);
    }
  };

  const handleBackspace = () => {
    if (checking || doorOpen || pin.length === 0) return;
    setPin((prev) => prev.slice(0, -1));
  };

  const handleClear = () => {
    if (checking || doorOpen) return;
    setPin('');
    setErrorMsg('');
    setNotFound(false);
  };

  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <main className="max-w-md mx-auto px-3 sm:px-4 py-4 pb-safe">
      <AnywhereDoor
        theme={theme}
        isOpen={doorOpen}
        openGreeting={
          unlockedUser
            ? `สวัสดี ${
                unlockedUser.role === 'kid'
                  ? formatKidDisplayName(unlockedUser.nickname, unlockedUser)
                  : unlockedUser.nickname
              }`
            : undefined
        }
        upperPanel={
          <div className="space-y-3.5">
            <div className="text-center">
              <p className={`text-xs font-bold ${theme.accentText}`}>
                {targetPage === 'settings'
                  ? 'สำหรับผู้จัดการ & ผู้ดูแลระบบ'
                  : isStaffTarget
                  ? 'สำหรับผู้ใหญ่ / พี่เลี้ยง'
                  : isKidOnlyTarget
                  ? 'สำหรับเด็ก (Kids) เท่านั้น'
                  : 'สำหรับเด็ก & พี่เลี้ยง'}
                {' · '}ประตูสี{theme.name}
              </p>
              <h1 className="mt-1 text-xl sm:text-2xl font-bold text-[#4A2E20] font-display">
                {customTitle || meta.title}
              </h1>
              <p className="mt-0.5 text-xs sm:text-sm text-[#7C5C4C]">
                {customSubtitle || 'กรุณากดรหัส PIN 4 หลักเพื่อเปิดประตู'}
              </p>
            </div>

            {/* 4-Digit Bear Paw Display */}
            <div
              className={`grid grid-cols-4 gap-2.5 max-w-[240px] mx-auto ${
                shake ? 'animate-pin-shake' : ''
              }`}
              aria-label={`รหัส PIN ที่กรอกแล้ว ${pin.length} จาก 4 หลัก`}
            >
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < pin.length;
                return (
                  <div
                    key={idx}
                    className={`h-14 rounded-2xl border-2 flex items-center justify-center transition-all duration-150 ${
                      filled ? `${theme.filledBox} scale-[1.03]` : theme.emptyBox
                    }`}
                  >
                    {filled ? (
                      <BearPawIcon className="w-6 h-6" />
                    ) : (
                      <span
                        className={`w-2.5 h-2.5 rounded-full ${theme.emptyDot}`}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {checking && (
              <p
                className={`text-center text-xs sm:text-sm font-semibold ${theme.accentText}`}
              >
                น้องหมีกำลังไขกุญแจประตู...
              </p>
            )}

            {errorMsg && (
              <div className="space-y-2">
                <BearAlertBox variant="error">
                  <p className="font-semibold text-xs sm:text-sm">{errorMsg}</p>
                </BearAlertBox>
                {notFound && (
                  <button
                    type="button"
                    onClick={onGoRegister}
                    className={`w-full min-h-[44px] rounded-xl font-semibold px-4 py-2.5 text-sm flex items-center justify-center gap-2 active:scale-[0.98] transition-all ${theme.primaryBtn}`}
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>ลงทะเบียนผู้ใช้ใหม่</span>
                  </button>
                )}
              </div>
            )}
          </div>
        }
        lowerPanel={
          <div className="grid grid-cols-3 gap-2.5">
            {keys.map((digit) => (
              <button
                key={digit}
                type="button"
                disabled={checking || doorOpen}
                onClick={() => handleDigit(digit)}
                className={`relative min-h-[58px] rounded-2xl border-2 text-2xl font-bold text-[#4A2E20] tabular-nums shadow-xs active:scale-95 transition-all disabled:opacity-50 ${theme.keyClass}`}
              >
                {digit}
                <BearPawIcon
                  className={`w-3 h-3 absolute bottom-1.5 right-2 ${theme.keyPawColor}`}
                />
              </button>
            ))}

            <button
              type="button"
              disabled={checking || doorOpen}
              onClick={handleClear}
              className={`min-h-[58px] rounded-2xl border-2 text-sm font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50 ${theme.actionKeyClass}`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>ล้าง</span>
            </button>

            <button
              type="button"
              disabled={checking || doorOpen}
              onClick={() => handleDigit('0')}
              className={`relative min-h-[58px] rounded-2xl border-2 text-2xl font-bold text-[#4A2E20] tabular-nums shadow-xs active:scale-95 transition-all disabled:opacity-50 ${theme.keyClass}`}
            >
              0
              <BearPawIcon
                className={`w-3 h-3 absolute bottom-1.5 right-2 ${theme.keyPawColor}`}
              />
            </button>

            <button
              type="button"
              disabled={checking || doorOpen}
              onClick={handleBackspace}
              aria-label="ลบตัวเลข"
              className={`min-h-[58px] rounded-2xl border-2 text-sm font-semibold text-[#7C5C4C] flex items-center justify-center gap-1 active:scale-95 transition-all disabled:opacity-50 ${theme.actionKeyClass}`}
            >
              <Delete className="w-5 h-5" />
              <span>ลบ</span>
            </button>
          </div>
        }
        footer={
          <div className="text-center">
            <button
              type="button"
              onClick={onGoRegister}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-[#4A2E20] hover:underline py-1.5 px-3 rounded-xl bg-white/70 border border-[#4A2E20]/15"
            >
              <UserPlus className="w-4 h-4" />
              <span>ยังไม่มีรหัส PIN? กดลงทะเบียนที่นี่</span>
            </button>
          </div>
        }
      />
    </main>
  );
}
