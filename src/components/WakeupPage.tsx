import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  ShieldCheck,
  Smartphone,
  Sun,
  Unlock,
  Users,
} from 'lucide-react';
import { submitMorningCheckin } from '../firebase';
import {
  BUILT_IN_KIDS,
  BarnhemDirectoryUser,
  BarnhemUser,
  DeviceMode,
  SystemConfig,
  UserPosition,
  formatKidDisplayName,
  hasMobilePhone,
} from '../types';
import {
  getTodayDateInput,
  isSundayWakeupWindowOpen,
  stampDiagonalWatermark,
} from '../utils/imageCompress';
import { BearAlertBox, BearAvatar, BearPawIcon } from './BearIcons';
import { CameraCapture } from './CameraCapture';

interface WakeupPageProps {
  user: BarnhemUser;
  deviceMode: DeviceMode;
  systemConfig: SystemConfig;
  onSuccess: (message: string, options?: { returnHome?: boolean }) => void;
}

const POSITION_GROUPS: UserPosition[] = ['พี่ใหญ่', 'พี่โต', 'น้องเล็ก'];

export function WakeupPage({
  user,
  deviceMode,
  systemConfig,
  onSuccess,
}: WakeupPageProps) {
  const [rawPhotoDataUrl, setRawPhotoDataUrl] = useState('');
  const [previewPhotoUrl, setPreviewPhotoUrl] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [testUnlock, setTestUnlock] = useState(false);
  const [simulateSunday, setSimulateSunday] = useState(false);
  const [now, setNow] = useState(() => new Date());

  const isMasterAdmin = Boolean(user.isMasterAdmin || user.pin === '1942');

  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 15000);
    return () => clearInterval(timer);
  }, []);

  const isRealSunday = now.getDay() === 0;
  const isSundayDisplay = isRealSunday || (isMasterAdmin && simulateSunday);
  const isWithinWindow = isSundayWakeupWindowOpen(now);
  const isUnlocked =
    isWithinWindow ||
    systemConfig.allowWakeupDaily ||
    (isMasterAdmin && (testUnlock || simulateSunday));

  const visibleKids = useMemo<BarnhemDirectoryUser[]>(() => {
    if (isSundayDisplay) {
      return BUILT_IN_KIDS;
    }
    return BUILT_IN_KIDS.filter((kid) => !kid.hasMobile);
  }, [isSundayDisplay]);

  const [selectedKidPin, setSelectedKidPin] = useState<string>(() => {
    const initialList =
      new Date().getDay() === 0
        ? BUILT_IN_KIDS
        : BUILT_IN_KIDS.filter((kid) => !kid.hasMobile);
    const matchedSelf = initialList.find((kid) => kid.pin === user.pin);
    return matchedSelf ? matchedSelf.pin : initialList[0]?.pin || '';
  });

  useEffect(() => {
    const stillVisible = visibleKids.some((k) => k.pin === selectedKidPin);
    if (!stillVisible) {
      const matchedSelf = visibleKids.find((k) => k.pin === user.pin);
      setSelectedKidPin(
        matchedSelf ? matchedSelf.pin : visibleKids[0]?.pin || ''
      );
    }
  }, [visibleKids, selectedKidPin, user.pin]);

  const selectedKid =
    visibleKids.find((k) => k.pin === selectedKidPin) || visibleKids[0] || null;
  const selectedKidDisplayName = selectedKid
    ? formatKidDisplayName(selectedKid.nickname, selectedKid)
    : user.nickname;

  const isLoggedMobileKidOnWeekday =
    user.role === 'kid' && hasMobilePhone(user) && !isSundayDisplay;

  const todayLabel = new Intl.DateTimeFormat('th-TH', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);

  const handleCapturedPhoto = async (compressedRawUrl: string) => {
    setErrorMsg('');
    if (!compressedRawUrl) {
      setRawPhotoDataUrl('');
      setPreviewPhotoUrl('');
      return;
    }
    setRawPhotoDataUrl(compressedRawUrl);
    try {
      const previewWithWatermark = await stampDiagonalWatermark(
        compressedRawUrl,
        new Date(),
        { maxDimension: 800, quality: 0.75 }
      );
      setPreviewPhotoUrl(previewWithWatermark);
    } catch {
      setPreviewPhotoUrl(compressedRawUrl);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isUnlocked) {
      setErrorMsg(
        'เช็กอินตื่นเช้าเปิดเฉพาะวันอาทิตย์ เวลา 08:00 - 08:20 น. เท่านั้น'
      );
      return;
    }
    if (!selectedKid) {
      setErrorMsg('กรุณาเลือกชื่อน้องที่ต้องการเช็กอินก่อนครับ');
      return;
    }
    if (!rawPhotoDataUrl) {
      setErrorMsg('กรุณาถ่ายรูปเช็กอินตื่นเช้าก่อนกดยืนยันส่งรูปนะครับ');
      return;
    }

    const targetUser: BarnhemUser = {
      userId: selectedKid.pin,
      pin: selectedKid.pin,
      nickname: selectedKidDisplayName,
      role: 'kid',
      position: selectedKid.position,
      hasMobile: selectedKid.hasMobile,
    };

    setSubmitting(true);
    setErrorMsg('');
    try {
      // Stamp real-time diagonal watermark at the exact second of submission
      const finalWatermarkedPhoto = await stampDiagonalWatermark(
        rawPhotoDataUrl,
        new Date(),
        { maxDimension: 800, quality: 0.75 }
      );
      await submitMorningCheckin({
        user: targetUser,
        photoDataUrl: finalWatermarkedPhoto,
        deviceMode,
        checkedInDate: getTodayDateInput(),
        note,
      });
      onSuccess(
        `บันทึกเช็กอินตื่นเช้าของ "${selectedKidDisplayName}" เรียบร้อยแล้ว!`,
        {
          returnHome: true,
        }
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองอีกครั้ง'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const greetingName =
    user.role === 'kid'
      ? formatKidDisplayName(user.nickname, user)
      : user.isMasterAdmin
      ? 'โหมดทดสอบ 1942'
      : user.nickname;

  return (
    <main className="max-w-lg mx-auto px-4 py-5 pb-safe">
      <div className="rounded-3xl bg-white border-2 border-[#F4CEB7] p-5 sm:p-6 shadow-sm space-y-5 relative">
        {/* Silent Master Admin Corner Test Toggles (Only visible when logged in with 1942) */}
        {isMasterAdmin && (
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setSimulateSunday((prev) => !prev)}
              className={`min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition-all ${
                simulateSunday
                  ? 'bg-[#FCE8EB] border-[#D65A69] text-[#8F2835]'
                  : 'bg-[#FFF3E8] border-[#EAD5C3] text-[#7C5C4C] hover:bg-[#FFE8D6]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>
                {simulateSunday
                  ? 'กำลังจำลองวันอาทิตย์ (15 คน 📱)'
                  : 'จำลองวันอาทิตย์เพื่อทดสอบหน้าจอ'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setTestUnlock((prev) => !prev)}
              className={`min-h-[34px] px-3 py-1 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 transition-all ${
                testUnlock
                  ? 'bg-[#E3F3EE] border-[#388575] text-[#1F5A4F]'
                  : 'bg-[#FFF3E8] border-[#EAD5C3] text-[#7C5C4C] hover:bg-[#FFE8D6]'
              }`}
            >
              {testUnlock ? (
                <ShieldCheck className="w-3.5 h-3.5" />
              ) : (
                <Unlock className="w-3.5 h-3.5" />
              )}
              <span>
                {testUnlock
                  ? 'ปลดล็อกกล้องอยู่ (แตะเพื่อปิด)'
                  : 'ปลดล็อกกล้องชั่วคราว'}
              </span>
            </button>
          </div>
        )}

        {/* Greeting Header */}
        <div className="flex items-center gap-3 pb-4 border-b border-[#F7DEC9]">
          <BearAvatar className="w-12 h-12 shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#C85A2B]">
              สวัสดี {greetingName}
            </p>
            <h1 className="text-xl font-bold text-[#5C3A21] font-display">
              เช็กอินตื่นเช้า
            </h1>
            <p className="text-xs text-[#7C5C4C]">{todayLabel} น.</p>
          </div>
        </div>

        {/* Day Visibility Mode Banner + Kid Name Selector */}
        <section className="rounded-2xl bg-[#FFF6EE] border-2 border-[#F4CEB7] p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-sm font-bold text-[#5C3A21]">
                <Users className="w-4 h-4 text-[#D65A69]" />
                <span>
                  {isSundayDisplay
                    ? 'รายชื่อเช็กอินเช้าวันอาทิตย์ (ครบทุกคน 15 คน)'
                    : 'รายชื่อเช็กอินวันจันทร์–เสาร์ (กลุ่มไม่มีมือถือ 7 คน)'}
                </span>
              </div>
              <p className="text-xs text-[#7C5C4C]">
                {isSundayDisplay
                  ? 'รวมกลุ่มพี่ใหญ่และพี่โตที่มีมือถือ (📱 8 คน) เข้ามาเช็กอินพร้อมกัน'
                  : 'วันจันทร์–เสาร์ ซ่อนน้องที่มีมือถือ (📱 8 คน) ชั่วคราว และจะเปิดรวมทั้งหมดในเช้าวันอาทิตย์'}
              </p>
            </div>
            <span
              className={`shrink-0 px-2.5 py-1 rounded-xl border text-[11px] font-bold ${
                isSundayDisplay
                  ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]'
                  : 'bg-white border-[#EAD5C3] text-[#7C5C4C]'
              }`}
            >
              {visibleKids.length} คน
            </span>
          </div>

          {isLoggedMobileKidOnWeekday && (
            <div className="rounded-xl bg-white border border-[#EFAFB7] px-3 py-2 text-xs text-[#8F2835] font-semibold flex items-center gap-2">
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>
                คุณอยู่ในกลุ่มที่มีมือถือ ({formatKidDisplayName(user.nickname, user)}) วันจันทร์–เสาร์รายชื่อของคุณจะถูกซ่อนชั่วคราว และจะแสดงในเช้าวันอาทิตย์ครับ
              </span>
            </div>
          )}

          {/* Grouped Name Selector Buttons */}
          <div className="space-y-2.5">
            {POSITION_GROUPS.map((pos) => {
              const groupKids = visibleKids.filter((k) => k.position === pos);
              if (groupKids.length === 0) return null;
              return (
                <div key={pos} className="space-y-1.5">
                  <div className="text-[11px] font-bold text-[#9A7A68] flex items-center justify-between">
                    <span>กลุ่ม{pos}</span>
                    <span>{groupKids.length} คน</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                    {groupKids.map((kid) => {
                      const active = selectedKid?.pin === kid.pin;
                      const label = formatKidDisplayName(kid.nickname, kid);
                      return (
                        <button
                          key={kid.pin}
                          type="button"
                          onClick={() => setSelectedKidPin(kid.pin)}
                          className={`min-h-[44px] rounded-xl border-2 px-3 py-2 text-xs sm:text-sm font-bold transition-all text-center flex items-center justify-center gap-1 active:scale-[0.97] ${
                            active
                              ? 'bg-[#D65A69] border-[#B64150] text-white shadow-xs'
                              : 'bg-white border-[#EAD5C3] text-[#5C3A21] hover:border-[#D65A69]/60'
                          }`}
                        >
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {!isUnlocked ? (
          <div className="py-4 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-[#FFF0E2] text-[#C85A2B] flex items-center justify-center border-2 border-[#F4CEB7]">
              <Clock className="w-8 h-8" />
            </div>
            <div className="rounded-2xl bg-[#FFF6EE] border-2 border-[#F4CEB7] p-4 space-y-1.5">
              <h2 className="text-base sm:text-lg font-bold text-[#5C3A21] font-display">
                ยังไม่ถึงเวลาเช็กอินตื่นเช้านะ
              </h2>
              <p className="text-sm font-semibold text-[#C85A2B]">
                เช็กอินตื่นเช้าเปิดเฉพาะวันอาทิตย์ เวลา 08:00 - 08:20 น. เท่านั้น
              </p>
            </div>
            <button
              type="button"
              disabled
              className="w-full min-h-[52px] rounded-2xl bg-[#EFE6DF] text-[#7C5C4C] font-bold text-sm px-6 py-3 cursor-not-allowed border border-[#DFCFC2]"
            >
              กล้องถ่ายรูปถูกล็อก (เปิดอาทิตย์ 08:00 - 08:20 น.)
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="rounded-2xl bg-[#FFF6EE] border border-[#F4CEB7] p-3.5 flex items-center justify-between gap-2.5 text-xs sm:text-sm text-[#5C3A21]">
              <div className="flex items-center gap-2.5 min-w-0">
                <Sun className="w-5 h-5 text-[#D98A36] shrink-0" />
                <span>
                  {isWithinWindow
                    ? 'สุขสันต์วันอาทิตย์ 08:00 - 08:20 น.! พร้อมถ่ายรูปเช็กอินตื่นเช้าแล้ว'
                    : systemConfig.allowWakeupDaily && !isMasterAdmin
                    ? 'เปิดให้เช็กอินตื่นเช้าได้ทุกวันตามการตั้งค่าพี่เลี้ยง'
                    : simulateSunday
                    ? 'โหมดจำลองวันอาทิตย์ (ทดสอบหน้าจอ & ปลดล็อกกล้อง)'
                    : 'เปิดกล้องในโหมดทดสอบชั่วคราว (ประทับลายน้ำเวลาจริงอัตโนมัติ)'}
                </span>
              </div>
              {selectedKid && (
                <span className="shrink-0 rounded-xl bg-white border border-[#F4CEB7] px-2.5 py-1 text-xs font-bold text-[#C85A2B]">
                  {selectedKidDisplayName}
                </span>
              )}
            </div>

            {errorMsg && (
              <BearAlertBox variant="error">
                <p className="font-semibold">{errorMsg}</p>
              </BearAlertBox>
            )}

            <CameraCapture
              deviceMode={deviceMode}
              photoDataUrl={previewPhotoUrl}
              onCapture={(url) => void handleCapturedPhoto(url)}
              label={`ถ่ายรูปยืนยันตอนตื่นเช้า (${selectedKidDisplayName})`}
              maxDimension={800}
              quality={0.75}
            />

            <div>
              <label
                htmlFor="wakeup-note"
                className="block text-sm font-bold text-[#5C3A21] mb-1.5"
              >
                ข้อความเพิ่มเติม (ถ้ามี)
              </label>
              <input
                id="wakeup-note"
                type="text"
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="เช่น ตื่นสดชื่นพร้อมทานอาหารเช้าครับ"
                className="w-full min-h-[48px] rounded-2xl bg-[#FFF9F4] border-2 border-[#F4CEB7] px-4 py-2.5 text-sm text-[#5C3A21] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#E58A5E]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || !rawPhotoDataUrl || !selectedKid}
              className="w-full min-h-[54px] rounded-2xl bg-[#D65A69] text-white font-bold text-base px-6 py-3.5 flex items-center justify-center gap-2 shadow-sm hover:bg-[#C24A59] active:scale-[0.98] transition-all disabled:opacity-50"
            >
              <BearPawIcon className="w-5 h-5" />
              <span>
                {submitting
                  ? 'กำลังประทับลายน้ำและส่งรูป...'
                  : `ยืนยันส่งรูปเช็กอิน (${selectedKidDisplayName})`}
              </span>
              <CheckCircle2 className="w-5 h-5" />
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
