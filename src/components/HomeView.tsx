import { useState } from 'react';
import { Lock, QrCode } from 'lucide-react';
import {
  AppPage,
  DEFAULT_MENU_GRID_IMAGE,
  DEFAULT_REGISTER_BANNER_IMAGE,
  MorningCheckinRecord,
  RoutineButtonConfig,
  RoutineLogRecord,
  RoutineSystemConfig,
  SystemConfig,
  SystemThemeAssets,
} from '../types';
import { DEFAULT_ROUTINE_CONFIG } from '../utils/routineEngine';
import { getActiveHealthCycleState } from '../utils/healthSchedule';
import { isSundayWakeupWindowOpen } from '../utils/imageCompress';
import { BearAvatar } from './BearIcons';
import { RoutineBellyDock } from './RoutineBellyDock';
import { WinterSnowfall } from './WinterSnowfall';

interface HomeViewProps {
  systemConfig: SystemConfig;
  themeAssets: SystemThemeAssets;
  routineConfig?: RoutineSystemConfig;
  routineLogs?: RoutineLogRecord[];
  morningCheckins?: MorningCheckinRecord[];
  now?: Date;
  onSelectMenu: (page: Exclude<AppPage, 'home' | 'register'>) => void;
  onSelectRegister: () => void;
  onSelectRoutineButton?: (btn: RoutineButtonConfig) => void;
  onOpenRoutineHub?: (tab: 'today' | 'history' | 'settings') => void;
  onOpenDynamicQr?: () => void;
  onOpenPersistentQr?: () => void;
}

interface GridHotspot {
  id: Exclude<AppPage, 'home' | 'register'>;
  label: string;
  row: 'kid' | 'staff';
  ringClass: string;
}

const KID_HOTSPOTS: GridHotspot[] = [
  {
    id: 'wakeup',
    label: 'เช็กอินตื่นเช้า',
    row: 'kid',
    ringClass: 'hover:ring-[#D65A69]/60 focus-visible:ring-[#D65A69]',
  },
  {
    id: 'shopping',
    label: 'เบิกรายการซื้อของใช้',
    row: 'kid',
    ringClass: 'hover:ring-[#D65A69]/60 focus-visible:ring-[#D65A69]',
  },
  {
    id: 'health',
    label: 'อัปเดตข้อมูลสุขภาพประจำเดือน',
    row: 'kid',
    ringClass: 'hover:ring-[#D65A69]/60 focus-visible:ring-[#D65A69]',
  },
];

const STAFF_HOTSPOTS: GridHotspot[] = [
  {
    id: 'attendance',
    label: 'เข้า-ออกงาน',
    row: 'staff',
    ringClass: 'hover:ring-[#388575]/60 focus-visible:ring-[#388575]',
  },
  {
    id: 'leave',
    label: 'แจ้งลางาน',
    row: 'staff',
    ringClass: 'hover:ring-[#388575]/60 focus-visible:ring-[#388575]',
  },
  {
    id: 'driver',
    label: 'เช็คสถานะคนขับรถ',
    row: 'staff',
    ringClass: 'hover:ring-[#388575]/60 focus-visible:ring-[#388575]',
  },
];

export function HomeView({
  systemConfig,
  themeAssets,
  routineConfig = DEFAULT_ROUTINE_CONFIG,
  routineLogs = [],
  morningCheckins = [],
  now = new Date(),
  onSelectMenu,
  onSelectRegister,
  onSelectRoutineButton,
  onOpenRoutineHub,
  onOpenDynamicQr,
  onOpenPersistentQr,
}: HomeViewProps) {
  const [menuImgError, setMenuImgError] = useState(false);
  const [bannerImgError, setBannerImgError] = useState(false);

  const menuSrc =
    !menuImgError && themeAssets.menuGridImage
      ? themeAssets.menuGridImage
      : DEFAULT_MENU_GRID_IMAGE;
  const bannerSrc =
    !bannerImgError && themeAssets.registerBannerImage
      ? themeAssets.registerBannerImage
      : DEFAULT_REGISTER_BANNER_IMAGE;

  const isWakeupLocked =
    !systemConfig.allowWakeupDaily && !isSundayWakeupWindowOpen();
  const isShoppingDisabled = !systemConfig.enableShopping;
  const isHealthDisabled = !systemConfig.enableHealth;
  const healthCycle = getActiveHealthCycleState(now);

  const getLockedState = (id: GridHotspot['id']) => {
    if (id === 'wakeup' && isWakeupLocked) return 'อาทิตย์ 08:00-08:20';
    if (id === 'shopping' && isShoppingDisabled) return 'ปิดใช้งานชั่วคราว';
    if (id === 'health') {
      if (isHealthDisabled) return 'ปิดใช้งานชั่วคราว';
      if (!healthCycle.isOpen) {
        return `เปิด ${healthCycle.nextWindow.shortRangeLabelTh}`;
      }
    }
    return null;
  };

  return (
    <main className="relative max-w-6xl mx-auto px-3 sm:px-6 py-4 sm:py-8 pb-safe">
      <WinterSnowfall />
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-7 items-center">
        {/* Image 1: 6-Cell Interactive Menu Grid (Kids & Adults/Staff) */}
        <section className="lg:col-span-7" aria-label="เมนูหลัก BARNHEM 6 ช่อง">
          <div className="relative w-full overflow-hidden rounded-3xl border-2 border-[#EDD8C7] bg-[#FFFDF9] shadow-sm">
            {!menuImgError ? (
              <img
                src={menuSrc}
                alt="เมนูสำหรับเด็กและผู้ใหญ่ BARNHEM 6 ช่อง"
                referrerPolicy="no-referrer"
                onError={() => setMenuImgError(true)}
                className="w-full h-auto block select-none"
              />
            ) : (
              <div className="aspect-[2500/1686] w-full bg-[#FFFDF9] p-4 flex flex-col justify-between">
                <div className="text-center font-display font-bold text-[#4A2E20]">
                  สำหรับเด็ก (Kids)
                </div>
                <div className="grid grid-cols-3 gap-3 flex-1 my-2">
                  {KID_HOTSPOTS.map((spot) => (
                    <div
                      key={spot.id}
                      className="rounded-2xl bg-[#FCE8EB] border border-[#EFAFB7] flex items-center justify-center p-2 text-center text-xs sm:text-sm font-semibold text-[#4A2E20]"
                    >
                      {spot.label}
                    </div>
                  ))}
                </div>
                <div className="text-center font-display font-bold text-[#4A2E20]">
                  สำหรับผู้ใหญ่ (Adults/Staff)
                </div>
                <div className="grid grid-cols-3 gap-3 flex-1 mt-2">
                  {STAFF_HOTSPOTS.map((spot) => (
                    <div
                      key={spot.id}
                      className="rounded-2xl bg-[#E3F3EE] border border-[#A7DACD] flex items-center justify-center p-2 text-center text-xs sm:text-sm font-semibold text-[#4A2E20]"
                    >
                      {spot.label}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Transparent Interactive Overlay: Top Row (Kids) */}
            <div className="absolute left-[1.6%] right-[1.6%] top-[9.4%] h-[42.4%] grid grid-cols-3 gap-[1.8%]">
              {KID_HOTSPOTS.map((spot) => {
                const lockedText = getLockedState(spot.id);
                return (
                  <button
                    key={spot.id}
                    type="button"
                    onClick={() => onSelectMenu(spot.id)}
                    aria-label={spot.label}
                    title={spot.label}
                    className={`group relative w-full h-full rounded-2xl sm:rounded-3xl bg-transparent transition-all duration-150 hover:scale-[1.015] active:scale-[0.97] hover:bg-white/15 hover:ring-4 ${spot.ringClass} focus-visible:outline-none focus-visible:ring-4 cursor-pointer`}
                  >
                    {lockedText && (
                      <span className="absolute top-1.5 right-1.5 sm:top-2.5 sm:right-2.5 inline-flex items-center gap-1 rounded-lg bg-[#4A2E20]/80 text-white px-1.5 py-0.5 text-[10px] sm:text-xs font-medium shadow-xs">
                        <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                        <span className="hidden sm:inline">{lockedText}</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Transparent Interactive Overlay: Bottom Row (Adults/Staff) */}
            <div className="absolute left-[1.6%] right-[1.6%] top-[57.6%] h-[40.4%] grid grid-cols-3 gap-[1.8%]">
              {STAFF_HOTSPOTS.map((spot) => (
                <button
                  key={spot.id}
                  type="button"
                  onClick={() => onSelectMenu(spot.id)}
                  aria-label={spot.label}
                  title={spot.label}
                  className={`group relative w-full h-full rounded-2xl sm:rounded-3xl bg-transparent transition-all duration-150 hover:scale-[1.015] active:scale-[0.97] hover:bg-white/15 hover:ring-4 ${spot.ringClass} focus-visible:outline-none focus-visible:ring-4 cursor-pointer`}
                />
              ))}
            </div>
          </div>
        </section>

        {/* Image 2: BARNHEM Register New User Banner */}
        <section className="lg:col-span-5" aria-label="ลงทะเบียนผู้ใช้ใหม่">
          <div className="relative w-full overflow-hidden rounded-3xl border-2 border-[#EDD8C7] bg-[#FFFDF9] shadow-sm">
            {!bannerImgError ? (
              <>
                <img
                  src={bannerSrc}
                  alt="BARNHEM ลงทะเบียนผู้ใช้ใหม่ สำหรับเด็กและผู้ใหญ่ที่ยังไม่มีรหัส 4 หลัก"
                  referrerPolicy="no-referrer"
                  onError={() => setBannerImgError(true)}
                  className="w-full h-auto block select-none"
                />

                {/* Hidden Bear Forehead Hotspot ("หน้าผากพี่หมี · QR แช่หน้าจอ เปลี่ยนโดยผู้สร้าง") */}
                {onOpenPersistentQr && (
                  <button
                    type="button"
                    onClick={onOpenPersistentQr}
                    aria-label="QR แช่หน้าจอ (เปลี่ยนรหัสโดยผู้สร้าง) แตะที่หน้าผากพี่หมีด้านบนจมูกเพื่อเปิด"
                    title="QR แช่หน้าจอ (เปลี่ยนรหัสโดยผู้สร้าง) · แตะหน้าผากพี่หมีเพื่อเปิด"
                    className="absolute left-[40%] right-[40%] top-[27.5%] bottom-[63.5%] z-10 min-w-[44px] min-h-[44px] rounded-full bg-transparent transition-all duration-150 hover:bg-[#D98A36]/15 hover:ring-2 hover:ring-[#D98A36]/55 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D98A36] cursor-pointer"
                  />
                )}

                {/* Hidden Bear Nose Hotspot ("จมูกหมี · QR สด เปลี่ยนทุก 1 นาที ไม่ต้องใช้รหัสพี่เลี้ยง") */}
                {onOpenDynamicQr && (
                  <button
                    type="button"
                    onClick={onOpenDynamicQr}
                    aria-label="QR สด (เปลี่ยนทุก 1 นาที) แตะที่จมูกหมีเพื่อเปิด"
                    title="QR สด (เปลี่ยนทุก 1 นาที) · รุ่นพี่เปิดให้น้องสแกนได้ทันที"
                    className="absolute left-[42%] right-[42%] top-[37.5%] bottom-[53.5%] z-10 min-w-[44px] min-h-[44px] rounded-full bg-transparent transition-all duration-150 hover:bg-[#388575]/15 hover:ring-2 hover:ring-[#388575]/55 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#388575] cursor-pointer"
                  />
                )}

                {/* Hidden Bear Belly Heart Hotspot ("ซ่อนไว้ในท้องหมี") */}
                <div className="absolute left-[41%] right-[41%] top-[53%] bottom-[35.5%] z-10">
                  <RoutineBellyDock
                    routineConfig={routineConfig}
                    logs={routineLogs}
                    morningCheckins={morningCheckins}
                    now={now}
                    onSelectButton={(btn) => onSelectRoutineButton?.(btn)}
                    onOpenHub={(tab) => onOpenRoutineHub?.(tab)}
                  />
                </div>

                <button
                  type="button"
                  onClick={onSelectRegister}
                  aria-label="กดที่นี่เพื่อลงทะเบียนผู้ใช้ใหม่และตั้งรหัส PIN 4 หลัก"
                  title="ลงทะเบียนผู้ใช้ใหม่"
                  className="absolute left-[16%] right-[16%] top-[67.5%] bottom-[3.8%] rounded-2xl sm:rounded-3xl bg-transparent transition-all duration-150 hover:scale-[1.015] active:scale-[0.97] hover:bg-white/15 hover:ring-4 hover:ring-[#D98A36]/55 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#D98A36] cursor-pointer"
                />
              </>
            ) : (
              <div className="aspect-square w-full bg-[#FCE8EB] p-6 flex flex-col items-center justify-between gap-3 text-center">
                <div className="flex flex-col items-center justify-center shrink-0">
                  <BearAvatar className="w-24 h-24 mb-2" />
                  <div className="text-2xl font-bold text-[#4A2E20] font-display">
                    BARNHEM
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  {onOpenPersistentQr && (
                    <button
                      type="button"
                      onClick={onOpenPersistentQr}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 border border-[#EAB865] bg-[#FFFBF2] text-xs font-bold text-[#8F560F] shadow-xs hover:bg-[#FFF2D9] transition-all cursor-pointer"
                    >
                      <QrCode className="w-4 h-4 text-[#D98A36]" />
                      <span>QR แช่หน้าจอ (ผู้สร้างเปลี่ยนได้)</span>
                    </button>
                  )}
                  {onOpenDynamicQr && (
                    <button
                      type="button"
                      onClick={onOpenDynamicQr}
                      className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 border border-[#B6E4D4] bg-[#EEF9F4] text-xs font-bold text-[#1F5A4F] shadow-xs hover:bg-[#E3F3EE] transition-all cursor-pointer"
                    >
                      <QrCode className="w-4 h-4 text-[#388575]" />
                      <span>QR สด (เปลี่ยนทุก 1 นาที)</span>
                    </button>
                  )}
                  <RoutineBellyDock
                    routineConfig={routineConfig}
                    logs={routineLogs}
                    morningCheckins={morningCheckins}
                    now={now}
                    fallbackMode
                    onSelectButton={(btn) => onSelectRoutineButton?.(btn)}
                    onOpenHub={(tab) => onOpenRoutineHub?.(tab)}
                  />
                </div>
                <button
                  type="button"
                  onClick={onSelectRegister}
                  aria-label="กดที่นี่เพื่อลงทะเบียนผู้ใช้ใหม่และตั้งรหัส PIN 4 หลัก"
                  className="w-full max-w-[82%] shrink-0 rounded-2xl bg-[#FFFDF9] border-2 border-[#EFAFB7] px-4 py-2.5 shadow-xs transition-all duration-150 hover:scale-[1.015] active:scale-[0.97] hover:ring-4 hover:ring-[#D98A36]/55 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#D98A36] cursor-pointer"
                >
                  <div className="text-base font-bold text-[#4A2E20]">
                    ลงทะเบียนผู้ใช้ใหม่
                  </div>
                  <div className="mt-0.5 text-[11px] text-[#7C5C4C]">
                    กดที่นี่เพื่อลงทะเบียนและตั้งรหัส PIN 4 หลัก
                  </div>
                </button>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
