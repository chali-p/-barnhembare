import { useEffect, useRef, useState } from 'react';
import { AttendancePage } from './components/AttendancePage';
import { HappyBearCelebration } from './components/BearIcons';
import { DeviceModeBar } from './components/DeviceModeBar';
import { DriverStatusPage } from './components/DriverStatusPage';
import { DynamicLiveQrModal } from './components/DynamicLiveQrModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { GalleryPage } from './components/GalleryPage';
import { HealthPage } from './components/HealthPage';
import { HiddenPromptVault } from './components/HiddenPromptVault';
import { HomeView } from './components/HomeView';
import { HouseDutiesModal } from './components/HouseDutiesModal';
import { KidQuickCheckinPage } from './components/KidQuickCheckinPage';
import { LeavePage } from './components/LeavePage';
import { PersistentLiveQrModal } from './components/PersistentLiveQrModal';
import { PinPadScreen } from './components/PinPadScreen';
import { QuickQaModal } from './components/QuickQaModal';
import { RegisterPage } from './components/RegisterPage';
import { RoutineCheckinModal } from './components/RoutineCheckinModal';
import { RoutineSettingsModal } from './components/RoutineSettingsModal';
import { ReportCategory, SettingsPage } from './components/SettingsPage';
import { ShoppingPage } from './components/ShoppingPage';
import { StarGamePage } from './components/StarGamePage';
import { WakeupPage } from './components/WakeupPage';
import {
  DEFAULT_SYSTEM_CONFIG,
  runHealthMonthlySummaryLifecycleCheck,
  runRoutineLifecycleCheck,
  saveRoutineConfig,
  subscribeAllHealthLogs,
  subscribeHealthMonthlySummaries,
  subscribeMorningCheckins,
  subscribeRoutineConfig,
  subscribeRoutineLogs,
  subscribeRoutineUnlocks,
  subscribeRoutineWeeklySummaries,
  subscribeSystemConfig,
  subscribeSystemThemeAssets,
} from './firebase';
import { PAGE_PASTEL_THEMES } from './pastelThemes';
import {
  AppPage,
  BarnhemUser,
  DeviceMode,
  HealthLogRecord,
  HealthMonthlySummaryRecord,
  MorningCheckinRecord,
  RoutineButtonConfig,
  RoutineLogRecord,
  RoutineSystemConfig,
  RoutineUnlockRecord,
  RoutineWeeklySummaryRecord,
  SystemConfig,
  SystemThemeAssets,
} from './types';
import {
  DEFAULT_ROUTINE_CONFIG,
  computeRecommendedShowWindow,
  isMorningSchoolRoutineButton,
} from './utils/routineEngine';
import { jingleBellsPlayer } from './utils/jingleBellsAudio';

const VALID_PAGES: AppPage[] = [
  'register',
  'wakeup',
  'shopping',
  'health',
  'attendance',
  'leave',
  'driver',
  'gallery',
  'star-game',
  'settings',
];

function getInitialRoute(): {
  page: AppPage;
  isDeepLink: boolean;
  openQuickQa: boolean;
  isKidQuickCheckin: boolean;
  kidCheckinCardType: 'primary' | 'backup';
  dynamicToken: string | null;
  hasDynamicToken: boolean;
  persistentToken: string | null;
  hasPersistentToken: boolean;
  settingsReportCategory?: ReportCategory;
} {
  if (typeof window === 'undefined') {
    return {
      page: 'home',
      isDeepLink: false,
      openQuickQa: false,
      isKidQuickCheckin: false,
      kidCheckinCardType: 'primary',
      dynamicToken: null,
      hasDynamicToken: false,
      persistentToken: null,
      hasPersistentToken: false,
    };
  }
  const params = new URLSearchParams(window.location.search);
  const checkinParam = params.get('checkin');
  const gameParam = params.get('game');
  const rawParam = params.get('page');
  const hasDynamicToken = params.has('token');
  const dynamicToken = params.get('token');
  const hasPersistentToken = params.has('ptoken');
  const persistentToken = params.get('ptoken');
  if (gameParam === 'star' || rawParam === 'star-game') {
    return {
      page: 'star-game',
      isDeepLink: true,
      openQuickQa: false,
      isKidQuickCheckin: false,
      kidCheckinCardType: 'primary',
      dynamicToken: null,
      hasDynamicToken: false,
      persistentToken: null,
      hasPersistentToken: false,
    };
  }
  if (checkinParam === 'kid-backup' || rawParam === 'kid-backup') {
    return {
      page: 'home',
      isDeepLink: true,
      openQuickQa: false,
      isKidQuickCheckin: true,
      kidCheckinCardType: 'backup',
      dynamicToken: null,
      hasDynamicToken: false,
      persistentToken: null,
      hasPersistentToken: false,
    };
  }
  if (checkinParam === 'kid' || rawParam === 'kid-checkin') {
    return {
      page: 'home',
      isDeepLink: true,
      openQuickQa: false,
      isKidQuickCheckin: true,
      kidCheckinCardType: 'primary',
      dynamicToken,
      hasDynamicToken,
      persistentToken,
      hasPersistentToken,
    };
  }
  if (rawParam === 'quick-qa' || rawParam === 'qa') {
    return {
      page: 'home',
      isDeepLink: true,
      openQuickQa: true,
      isKidQuickCheckin: false,
      kidCheckinCardType: 'primary',
      dynamicToken: null,
      hasDynamicToken: false,
      persistentToken: null,
      hasPersistentToken: false,
    };
  }
  if (rawParam === 'leave-approve' || rawParam === 'manager-leave') {
    return {
      page: 'settings',
      isDeepLink: true,
      openQuickQa: false,
      isKidQuickCheckin: false,
      kidCheckinCardType: 'primary',
      dynamicToken: null,
      hasDynamicToken: false,
      persistentToken: null,
      hasPersistentToken: false,
      settingsReportCategory: 'leave',
    };
  }
  if (rawParam === 'health-summary' || rawParam === 'manager-health') {
    return {
      page: 'settings',
      isDeepLink: true,
      openQuickQa: false,
      isKidQuickCheckin: false,
      kidCheckinCardType: 'primary',
      dynamicToken: null,
      hasDynamicToken: false,
      persistentToken: null,
      hasPersistentToken: false,
      settingsReportCategory: 'health_summary',
    };
  }
  const param = rawParam === 'morning-checkin' ? 'wakeup' : rawParam;
  if (param && VALID_PAGES.includes(param as AppPage)) {
    return {
      page: param as AppPage,
      isDeepLink: true,
      openQuickQa: false,
      isKidQuickCheckin: false,
      kidCheckinCardType: 'primary',
      dynamicToken: null,
      hasDynamicToken: false,
      persistentToken: null,
      hasPersistentToken: false,
    };
  }
  return {
    page: 'home',
    isDeepLink: false,
    openQuickQa: false,
    isKidQuickCheckin: false,
    kidCheckinCardType: 'primary',
    dynamicToken: null,
    hasDynamicToken: false,
    persistentToken: null,
    hasPersistentToken: false,
  };
}

function getInitialDeviceMode(): DeviceMode {
  if (typeof window === 'undefined') return 'iphone';
  const saved = window.localStorage.getItem('barnh_device_mode');
  if (saved === 'iphone' || saved === 'android') {
    return saved;
  }
  const isApple = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  return isApple ? 'iphone' : 'android';
}

export default function App() {
  const initialRoute = getInitialRoute();
  const [currentPage, setCurrentPage] = useState<AppPage>(initialRoute.page);
  const [isLineDeepLink, setIsLineDeepLink] = useState<boolean>(
    initialRoute.isDeepLink
  );
  const [verifiedUser, setVerifiedUser] = useState<BarnhemUser | null>(null);
  const [deviceMode, setDeviceMode] = useState<DeviceMode>(
    getInitialDeviceMode
  );

  const [systemConfig, setSystemConfig] = useState<SystemConfig>(
    DEFAULT_SYSTEM_CONFIG
  );
  const [themeAssets, setThemeAssets] = useState<SystemThemeAssets>({
    menuGridImage: '',
    registerBannerImage: '',
    themeLabel: 'ค่าเริ่มต้น',
  });

  const [celebrationMsg, setCelebrationMsg] = useState<string | null>(null);

  // Routine & Weekly Penalty System state
  const [routineConfig, setRoutineConfig] = useState<RoutineSystemConfig>(
    DEFAULT_ROUTINE_CONFIG
  );
  const [routineLogs, setRoutineLogs] = useState<RoutineLogRecord[]>([]);
  const [morningCheckins, setMorningCheckins] = useState<
    MorningCheckinRecord[]
  >([]);
  const [routineUnlocks, setRoutineUnlocks] = useState<RoutineUnlockRecord[]>(
    []
  );
  const [routineSummaries, setRoutineSummaries] = useState<
    RoutineWeeklySummaryRecord[]
  >([]);
  const [routineDataReady, setRoutineDataReady] = useState({
    logs: false,
    summaries: false,
  });
  const [now, setNow] = useState<Date>(() => new Date());
  const [activeRoutineButton, setActiveRoutineButton] =
    useState<RoutineButtonConfig | null>(null);
  const [activeRoutineStaffName, setActiveRoutineStaffName] =
    useState<string>('');
  const [routineHubTab, setRoutineHubTab] = useState<
    'today' | 'history' | 'settings' | null
  >(null);
  const [routineConfigLoaded, setRoutineConfigLoaded] = useState(false);
  const migratedInstantTapRef = useRef(false);
  const lastLifecycleSigRef = useRef<string>('');

  // Monthly Health Checkup Summary (2nd of month) state
  const [healthLogs, setHealthLogs] = useState<HealthLogRecord[]>([]);
  const [healthMonthlySummaries, setHealthMonthlySummaries] = useState<
    HealthMonthlySummaryRecord[]
  >([]);
  const [healthDataReady, setHealthDataReady] = useState({
    logs: false,
    summaries: false,
  });
  const lastHealthLifecycleSigRef = useRef<string>('');

  // Hidden Prompt Vault trigger & view state (invisible until 4 empty-space taps within 2s)
  const [vaultPinOpen, setVaultPinOpen] = useState(false);
  const [vaultPinInput, setVaultPinInput] = useState('');
  const [vaultOpen, setVaultOpen] = useState(false);
  const emptyTapTimestampsRef = useRef<number[]>([]);

  // Quick Q&A & Instant Data Search modal
  const [quickQaOpen, setQuickQaOpen] = useState<boolean>(
    initialRoute.openQuickQa
  );
  const [houseDutiesOpen, setHouseDutiesOpen] = useState(false);
  const [settingsReportCategory, setSettingsReportCategory] = useState<
    ReportCategory | undefined
  >(initialRoute.settingsReportCategory);
  const [kidCheckinMode, setKidCheckinMode] = useState<'qr' | 'test' | false>(
    initialRoute.isKidQuickCheckin ? 'qr' : false
  );
  const [kidCheckinCardType, setKidCheckinCardType] = useState<
    'primary' | 'backup'
  >(initialRoute.kidCheckinCardType);
  const [kidCheckinToken, setKidCheckinToken] = useState<string | null>(
    initialRoute.dynamicToken
  );
  const [kidCheckinHasToken, setKidCheckinHasToken] = useState<boolean>(
    initialRoute.hasDynamicToken
  );
  const [kidCheckinPersistentToken, setKidCheckinPersistentToken] = useState<
    string | null
  >(initialRoute.persistentToken);
  const [kidCheckinHasPersistentToken, setKidCheckinHasPersistentToken] =
    useState<boolean>(initialRoute.hasPersistentToken);
  const [dynamicQrOpen, setDynamicQrOpen] = useState(false);
  const [persistentQrOpen, setPersistentQrOpen] = useState(false);

  const [musicEnabled, setMusicEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return window.localStorage.getItem('barnh_jingle_music') !== 'off';
  });
  const [musicState, setMusicState] = useState<'playing' | 'waiting' | 'muted'>(
    () => (musicEnabled ? 'waiting' : 'muted')
  );

  const isHomeAudioActive =
    currentPage === 'home' && !kidCheckinMode && !vaultOpen;

  useEffect(() => {
    if (!isHomeAudioActive || !musicEnabled) {
      jingleBellsPlayer.stop();
      setMusicState(musicEnabled ? 'waiting' : 'muted');
      return;
    }

    let cancelled = false;
    let detachUnlock: (() => void) | null = null;

    const tryStart = async () => {
      const res = await jingleBellsPlayer.start();
      if (cancelled) return;
      if (res === 'playing') {
        setMusicState('playing');
        if (detachUnlock) {
          detachUnlock();
          detachUnlock = null;
        }
      } else if (res === 'needs_interaction') {
        setMusicState('waiting');
      } else {
        setMusicState('muted');
      }
    };

    const handleFirstGesture = (ev: Event) => {
      const target = ev.target;
      if (
        target instanceof Element &&
        target.closest('[data-music-toggle="true"]')
      ) {
        return;
      }
      void tryStart();
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture, { passive: true });
    detachUnlock = () => {
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
    };

    void tryStart();

    return () => {
      cancelled = true;
      if (detachUnlock) detachUnlock();
      jingleBellsPlayer.stop();
    };
  }, [isHomeAudioActive, musicEnabled]);

  const handleToggleMusic = async () => {
    if (!musicEnabled || musicState === 'waiting') {
      try {
        window.localStorage.setItem('barnh_jingle_music', 'on');
      } catch {
        // Ignore storage error
      }
      setMusicEnabled(true);
      const res = await jingleBellsPlayer.start();
      setMusicState(res === 'playing' ? 'playing' : 'waiting');
      return;
    }

    try {
      window.localStorage.setItem('barnh_jingle_music', 'off');
    } catch {
      // Ignore storage error
    }
    setMusicEnabled(false);
    jingleBellsPlayer.stop();
    setMusicState('muted');
  };

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 20000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const unsubConfig = subscribeSystemConfig(
      (cfg) => setSystemConfig(cfg),
      (err) => console.error('Failed to sync BARNHEM config:', err)
    );
    const unsubTheme = subscribeSystemThemeAssets(
      (theme) => setThemeAssets(theme),
      (err) => console.error('Failed to sync BARNHEM theme:', err)
    );
    const unsubRoutineCfg = subscribeRoutineConfig(
      (cfg) => {
        setRoutineConfig(cfg);
        setRoutineConfigLoaded(true);
      },
      (err) => console.error('Failed to sync routine config:', err)
    );
    const unsubRoutineLogs = subscribeRoutineLogs(
      400,
      (items) => {
        setRoutineLogs(items);
        setRoutineDataReady((prev) => (prev.logs ? prev : { ...prev, logs: true }));
      },
      (err) => console.error('Failed to sync routine logs:', err)
    );
    const unsubRoutineUnlocks = subscribeRoutineUnlocks(
      (items) => setRoutineUnlocks(items),
      (err) => console.error('Failed to sync routine unlocks:', err)
    );
    const unsubRoutineSummaries = subscribeRoutineWeeklySummaries(
      24,
      (items) => {
        setRoutineSummaries(items);
        setRoutineDataReady((prev) =>
          prev.summaries ? prev : { ...prev, summaries: true }
        );
      },
      (err) => console.error('Failed to sync routine summaries:', err)
    );
    const unsubMorningCheckins = subscribeMorningCheckins(
      120,
      (items) => setMorningCheckins(items),
      (err) => console.error('Failed to sync morning check-ins:', err)
    );
    const unsubHealthLogs = subscribeAllHealthLogs(
      250,
      (items) => {
        setHealthLogs(items);
        setHealthDataReady((prev) => (prev.logs ? prev : { ...prev, logs: true }));
      },
      (err) => console.error('Failed to sync health logs:', err)
    );
    const unsubHealthSummaries = subscribeHealthMonthlySummaries(
      24,
      (items) => {
        setHealthMonthlySummaries(items);
        setHealthDataReady((prev) =>
          prev.summaries ? prev : { ...prev, summaries: true }
        );
      },
      (err) => console.error('Failed to sync health monthly summaries:', err)
    );
    return () => {
      unsubConfig();
      unsubTheme();
      unsubRoutineCfg();
      unsubRoutineLogs();
      unsubRoutineUnlocks();
      unsubRoutineSummaries();
      unsubMorningCheckins();
      unsubHealthLogs();
      unsubHealthSummaries();
    };
  }, []);

  useEffect(() => {
    if (!routineConfigLoaded) return;
    const needsInstantTap = !routineConfig.instantTapDefaultApplied;
    const needsShowWindow5Min = !routineConfig.showWindow5MinApplied;
    if (!needsInstantTap && !needsShowWindow5Min) return;
    if (migratedInstantTapRef.current) return;
    migratedInstantTapRef.current = true;

    const nextButtons = routineConfig.buttons.map((b) => {
      let updated = b;
      if (needsInstantTap) {
        updated = { ...updated, verificationMethod: 'instant_tap' };
      }
      if (needsShowWindow5Min && !isMorningSchoolRoutineButton(updated)) {
        const win = computeRecommendedShowWindow(updated);
        updated = {
          ...updated,
          showStart: win.showStart,
          showEnd: win.showEnd,
        };
      }
      return updated;
    });

    void saveRoutineConfig(
      {
        ...routineConfig,
        buttons: nextButtons,
        instantTapDefaultApplied: true,
        showWindow5MinApplied: true,
      },
      '1942'
    ).catch((err) => {
      console.error('Failed to migrate routine config defaults:', err);
    });
  }, [routineConfigLoaded, routineConfig]);

  useEffect(() => {
    if (!routineDataReady.logs || !routineDataReady.summaries) return;
    const sig = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${Math.floor(
      now.getMinutes() / 5
    )}_${routineLogs.length}_${routineSummaries.length}`;
    if (lastLifecycleSigRef.current === sig) return;
    lastLifecycleSigRef.current = sig;

    void runRoutineLifecycleCheck({
      now,
      logs: routineLogs,
      summaries: routineSummaries,
    }).catch((err) => {
      console.error('Routine lifecycle check error:', err);
    });
  }, [routineDataReady, now, routineLogs, routineSummaries]);

  useEffect(() => {
    if (!healthDataReady.logs || !healthDataReady.summaries) return;
    const logsSig = healthLogs
      .slice(0, 30)
      .map((l) => `${l.id}:${l.monthKey}:${l.checkupDate || ''}`)
      .join(',');
    const summariesSig = healthMonthlySummaries
      .slice(0, 6)
      .map((s) => `${s.monthKey}:${s.submittedCount}`)
      .join(',');
    const sig = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}_${healthLogs.length}_${logsSig}_${summariesSig}`;
    if (lastHealthLifecycleSigRef.current === sig) return;
    lastHealthLifecycleSigRef.current = sig;

    void runHealthMonthlySummaryLifecycleCheck({
      now,
      healthLogs,
      summaries: healthMonthlySummaries,
    }).catch((err) => {
      console.error('Health monthly summary lifecycle check error:', err);
    });
  }, [healthDataReady, now, healthLogs, healthMonthlySummaries]);

  useEffect(() => {
    const handlePopState = () => {
      const next = getInitialRoute();
      setCurrentPage(next.page);
      setIsLineDeepLink(next.isDeepLink);
      setQuickQaOpen(next.openQuickQa);
      setSettingsReportCategory(next.settingsReportCategory);
      setKidCheckinMode(next.isKidQuickCheckin ? 'qr' : false);
      setKidCheckinCardType(next.kidCheckinCardType);
      setKidCheckinToken(next.dynamicToken);
      setKidCheckinHasToken(next.hasDynamicToken);
      setVerifiedUser(null);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleChangeDeviceMode = (mode: DeviceMode) => {
    setDeviceMode(mode);
    try {
      window.localStorage.setItem('barnh_device_mode', mode);
    } catch {
      // Ignore storage quota issues
    }
  };

  const navigateTo = (page: AppPage, deepLink = false) => {
    setCurrentPage(page);
    setIsLineDeepLink(deepLink);
    setSettingsReportCategory(undefined);
    setVerifiedUser(null);
    try {
      const url = new URL(window.location.href);
      if (page === 'home') {
        url.searchParams.delete('page');
        url.searchParams.delete('game');
      } else if (page === 'star-game') {
        url.searchParams.delete('page');
        url.searchParams.set('game', 'star');
      } else {
        url.searchParams.delete('game');
        url.searchParams.set('page', page);
      }
      window.history.pushState({}, '', url.toString());
    } catch {
      // Ignore history errors in sandboxed iframes
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleFormSuccess = (
    message: string,
    options?: { returnHome?: boolean; keepUser?: boolean }
  ) => {
    setCelebrationMsg(message);
    if (options?.returnHome) {
      navigateTo('home', false);
      setTimeout(() => {
        setCelebrationMsg(null);
      }, 2000);
      return;
    }
    // Show happy bear animation for 2 seconds, then optionally keep current session (for shared tablet)
    setTimeout(() => {
      setCelebrationMsg(null);
      if (!options?.keepUser) {
        setVerifiedUser(null);
      }
    }, 2000);
  };

  const renderPage = () => {
    if (currentPage === 'home') {
      return (
        <HomeView
          systemConfig={systemConfig}
          themeAssets={themeAssets}
          routineConfig={routineConfig}
          routineLogs={routineLogs}
          morningCheckins={morningCheckins}
          now={now}
          onSelectMenu={(menuPage) => navigateTo(menuPage, isLineDeepLink)}
          onSelectRegister={() => navigateTo('register', isLineDeepLink)}
          onSelectRoutineButton={(btn) => setActiveRoutineButton(btn)}
          onOpenRoutineHub={(tab) => setRoutineHubTab(tab)}
          onOpenDynamicQr={() => setDynamicQrOpen(true)}
          onOpenPersistentQr={() => setPersistentQrOpen(true)}
        />
      );
    }

    if (currentPage === 'register') {
      return <RegisterPage onBackHome={() => navigateTo('home', false)} />;
    }

    if (currentPage === 'driver') {
      return (
        <DriverStatusPage
          user={verifiedUser}
          onOpenSettings={() => setCurrentPage('settings')}
          onUserUpdated={(updated) => setVerifiedUser(updated)}
          onLogoutDriver={() => setVerifiedUser(null)}
        />
      );
    }

    if (currentPage === 'gallery') {
      return <GalleryPage deviceMode={deviceMode} />;
    }

    if (currentPage === 'star-game') {
      return (
        <StarGamePage
          routineLogs={routineLogs}
          routineSummaries={routineSummaries}
          morningCheckins={morningCheckins}
        />
      );
    }

    if (currentPage === 'wakeup') {
      return (
        <WakeupPage
          user={verifiedUser}
          deviceMode={deviceMode}
          systemConfig={systemConfig}
          routineConfig={routineConfig}
          routineLogs={routineLogs}
          morningCheckins={morningCheckins}
          onSuccess={handleFormSuccess}
          onUserUpdated={(updated) => setVerifiedUser(updated)}
          onLogout={() => setVerifiedUser(null)}
          onGoRegister={() => navigateTo('register', isLineDeepLink)}
        />
      );
    }

    // All other functional menus require 4-digit PIN verification first
    if (!verifiedUser) {
      const isLeaveApproveFlow =
        currentPage === 'settings' && settingsReportCategory === 'leave';
      return (
        <PinPadScreen
          targetPage={currentPage}
          customTitle={
            isLeaveApproveFlow ? 'ดูแจ้งลางาน & อนุมัติวันลา' : undefined
          }
          customSubtitle={
            isLeaveApproveFlow
              ? 'กรอกรหัส PIN ผู้จัดการ 4 หลัก เพื่อดูคำขอลางานและกดอนุมัติได้ทันที'
              : undefined
          }
          onVerified={(user) => setVerifiedUser(user)}
          onGoRegister={() => navigateTo('register', isLineDeepLink)}
        />
      );
    }

    switch (currentPage) {
      case 'shopping':
        return (
          <ShoppingPage
            user={verifiedUser}
            systemConfig={systemConfig}
            onSuccess={handleFormSuccess}
          />
        );
      case 'health':
        return (
          <HealthPage
            user={verifiedUser}
            systemConfig={systemConfig}
            onSuccess={handleFormSuccess}
          />
        );
      case 'attendance':
        return (
          <AttendancePage
            user={verifiedUser}
            deviceMode={deviceMode}
            onSuccess={handleFormSuccess}
            onUserUpdated={(updated) => setVerifiedUser(updated)}
          />
        );
      case 'leave':
        return (
          <LeavePage
            user={verifiedUser}
            onSuccess={handleFormSuccess}
            onUserUpdated={(updated) => setVerifiedUser(updated)}
          />
        );
      case 'settings':
        return (
          <SettingsPage
            user={verifiedUser}
            systemConfig={systemConfig}
            themeAssets={themeAssets}
            initialReportCategory={settingsReportCategory}
            onConfigUpdated={(next) => setSystemConfig(next)}
            onThemeUpdated={(next) => setThemeAssets(next)}
            onUserUpdated={(updated) => setVerifiedUser(updated)}
          />
        );
      default:
        return null;
    }
  };

  const activePageBg =
    currentPage === 'home'
      ? 'bg-[#FFF9F2]'
      : currentPage === 'driver'
      ? 'bg-[#EEF9F4]'
      : currentPage === 'gallery'
      ? PAGE_PASTEL_THEMES.gallery.pageBg
      : !verifiedUser ||
        currentPage === 'register' ||
        currentPage === 'shopping' ||
        currentPage === 'health'
      ? PAGE_PASTEL_THEMES[currentPage].pageBg
      : currentPage === 'attendance' || currentPage === 'leave'
      ? 'bg-[#EEF9F4]'
      : 'bg-[#FFF9F2]';

  const handleEmptySpaceTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (vaultOpen || vaultPinOpen) return;
    const target = e.target;
    if (
      target instanceof Element &&
      target.closest(
        'button, a, input, textarea, select, option, label, summary, [role="button"], [role="dialog"], [contenteditable="true"]'
      )
    ) {
      emptyTapTimestampsRef.current = [];
      return;
    }
    const nowMs = Date.now();
    const recent = emptyTapTimestampsRef.current.filter(
      (ts) => nowMs - ts <= 2000
    );
    recent.push(nowMs);
    if (recent.length >= 4) {
      emptyTapTimestampsRef.current = [];
      setVaultPinInput('');
      setVaultPinOpen(true);
    } else {
      emptyTapTimestampsRef.current = recent;
    }
  };

  const verifyVaultPin = (rawVal: string) => {
    const clean = rawVal.replace(/\D/g, '').slice(0, 2);
    setVaultPinInput(clean);
    if (clean.length === 2) {
      setVaultPinOpen(false);
      setVaultPinInput('');
      if (clean === '92') {
        setVaultOpen(true);
      }
    }
  };

  if (vaultOpen) {
    return (
      <ErrorBoundary>
        <HiddenPromptVault onExit={() => setVaultOpen(false)} />
      </ErrorBoundary>
    );
  }

  if (kidCheckinMode) {
    return (
      <ErrorBoundary>
        <KidQuickCheckinPage
          routineConfig={routineConfig}
          routineConfigLoaded={routineConfigLoaded}
          logs={routineLogs}
          morningCheckins={morningCheckins}
          cardType={kidCheckinCardType}
          dynamicToken={kidCheckinToken}
          hasDynamicToken={kidCheckinHasToken}
          persistentToken={kidCheckinPersistentToken}
          hasPersistentToken={kidCheckinHasPersistentToken}
          onBackHome={
            kidCheckinMode === 'test'
              ? () => {
                  setKidCheckinMode(false);
                  setKidCheckinCardType('primary');
                  setKidCheckinToken(null);
                  setKidCheckinHasToken(false);
                  setKidCheckinPersistentToken(null);
                  setKidCheckinHasPersistentToken(false);
                }
              : undefined
          }
        />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div
        onClick={handleEmptySpaceTap}
        className={`min-h-screen ${activePageBg} text-[#4A2E20] flex flex-col transition-colors duration-200`}
      >
        {!(isLineDeepLink && currentPage === 'gallery') && (
          <DeviceModeBar
            deviceMode={deviceMode}
            onChangeDeviceMode={handleChangeDeviceMode}
            isLineDeepLink={isLineDeepLink}
            isHome={currentPage === 'home'}
            isGallery={currentPage === 'gallery'}
            isStarGame={currentPage === 'star-game'}
            musicState={musicState}
            onToggleMusic={() => void handleToggleMusic()}
            onBackHome={() => navigateTo('home', false)}
            onOpenOverview={() => navigateTo('settings', false)}
            onOpenQuickQa={() => setQuickQaOpen(true)}
            onOpenGallery={() => navigateTo('gallery', false)}
            onOpenHouseDuties={() => setHouseDutiesOpen(true)}
            onOpenStarGame={() => navigateTo('star-game', false)}
          />
        )}

        <div className="flex-1">{renderPage()}</div>

        {activeRoutineButton && (
          <RoutineCheckinModal
            button={activeRoutineButton}
            deviceMode={deviceMode}
            logs={routineLogs}
            unlocks={routineUnlocks}
            morningCheckins={morningCheckins}
            excusedByName={
              activeRoutineStaffName ||
              (verifiedUser?.role === 'staff' ? verifiedUser.nickname : undefined)
            }
            onClose={() => {
              setActiveRoutineButton(null);
              setActiveRoutineStaffName('');
            }}
            onCompleted={(msg, allDone, opts) => {
              if (!opts?.silent) {
                setCelebrationMsg(msg);
                setTimeout(() => setCelebrationMsg(null), 1800);
              }
              if (allDone) {
                if (opts?.silent) {
                  setTimeout(() => {
                    setActiveRoutineButton(null);
                    setActiveRoutineStaffName('');
                  }, 550);
                } else {
                  setActiveRoutineButton(null);
                  setActiveRoutineStaffName('');
                }
              }
            }}
          />
        )}

        {routineHubTab && (
          <RoutineSettingsModal
            initialTab={routineHubTab}
            routineConfig={routineConfig}
            logs={routineLogs}
            unlocks={routineUnlocks}
            summaries={routineSummaries}
            morningCheckins={morningCheckins}
            onClose={() => setRoutineHubTab(null)}
            onSelectButton={(btn, staffName) => {
              setRoutineHubTab(null);
              setActiveRoutineStaffName(staffName || '');
              setActiveRoutineButton(btn);
            }}
            onTestKidCheckin={(cardType) => {
              setRoutineHubTab(null);
              setKidCheckinCardType(cardType);
              setKidCheckinToken(null);
              setKidCheckinHasToken(false);
              setKidCheckinPersistentToken(null);
              setKidCheckinHasPersistentToken(false);
              setKidCheckinMode('test');
            }}
            onOpenDynamicQr={() => {
              setRoutineHubTab(null);
              setDynamicQrOpen(true);
            }}
          />
        )}

        {dynamicQrOpen && (
          <DynamicLiveQrModal
            routineConfig={routineConfig}
            logs={routineLogs}
            morningCheckins={morningCheckins}
            onClose={() => setDynamicQrOpen(false)}
            onTestDynamicScan={(token) => {
              setDynamicQrOpen(false);
              setKidCheckinCardType('primary');
              setKidCheckinToken(token);
              setKidCheckinHasToken(true);
              setKidCheckinPersistentToken(null);
              setKidCheckinHasPersistentToken(false);
              setKidCheckinMode('test');
            }}
          />
        )}

        {persistentQrOpen && (
          <PersistentLiveQrModal
            routineConfig={routineConfig}
            logs={routineLogs}
            morningCheckins={morningCheckins}
            onClose={() => setPersistentQrOpen(false)}
            onTestPersistentScan={(ptoken) => {
              setPersistentQrOpen(false);
              setKidCheckinCardType('primary');
              setKidCheckinToken(null);
              setKidCheckinHasToken(false);
              setKidCheckinPersistentToken(ptoken);
              setKidCheckinHasPersistentToken(true);
              setKidCheckinMode('test');
            }}
          />
        )}

        {celebrationMsg && (
          <HappyBearCelebration
            title="บันทึกสำเร็จ!"
            subtitle={celebrationMsg}
          />
        )}

        {houseDutiesOpen && (
          <HouseDutiesModal
            initialTab="trash"
            onClose={() => setHouseDutiesOpen(false)}
          />
        )}

        {quickQaOpen && (
          <QuickQaModal
            routineConfig={routineConfig}
            routineLogs={routineLogs}
            now={now}
            onClose={() => {
              setQuickQaOpen(false);
              try {
                const url = new URL(window.location.href);
                const pageParam = url.searchParams.get('page');
                if (pageParam === 'quick-qa' || pageParam === 'qa') {
                  setIsLineDeepLink(false);
                  url.searchParams.delete('page');
                  window.history.replaceState({}, '', url.toString());
                }
              } catch {
                // Ignore history errors in sandboxed iframes
              }
            }}
          />
        )}

        {vaultPinOpen && (
          <div
            role="dialog"
            aria-modal="true"
            onClick={() => {
              setVaultPinOpen(false);
              setVaultPinInput('');
            }}
            className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[2px] flex items-center justify-center p-4"
          >
            <form
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                if (vaultPinInput === '92') {
                  setVaultPinOpen(false);
                  setVaultPinInput('');
                  setVaultOpen(true);
                } else {
                  setVaultPinOpen(false);
                  setVaultPinInput('');
                }
              }}
              className="w-full max-w-[260px] rounded-2xl bg-white border border-[#F2CFD6] shadow-lg p-5 space-y-3 text-center"
            >
              <p className="text-sm font-bold text-[#3A2429]">
                กรอกรหัสผ่าน 2 หลัก
              </p>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                autoFocus
                maxLength={2}
                value={vaultPinInput}
                onChange={(e) => verifyVaultPin(e.target.value)}
                placeholder="••"
                className="w-28 mx-auto block text-center text-2xl tracking-[0.4em] font-bold rounded-xl border border-[#F2CFD6] bg-[#FFF9FA] py-2 text-[#3A2429] focus:outline-none focus:ring-2 focus:ring-[#E58A98]"
              />
              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setVaultPinOpen(false);
                    setVaultPinInput('');
                  }}
                  className="flex-1 rounded-xl bg-[#FFF2F4] text-[#7A4D56] text-xs font-semibold py-2 cursor-pointer"
                >
                  ปิด
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-[#D65A69] text-white text-xs font-bold py-2 cursor-pointer"
                >
                  ตกลง
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
