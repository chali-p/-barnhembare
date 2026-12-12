import { useEffect, useRef, useState } from 'react';
import { AttendancePage } from './components/AttendancePage';
import { HappyBearCelebration } from './components/BearIcons';
import { DeviceModeBar } from './components/DeviceModeBar';
import { DriverStatusPage } from './components/DriverStatusPage';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HealthPage } from './components/HealthPage';
import { HomeView } from './components/HomeView';
import { LeavePage } from './components/LeavePage';
import { PinPadScreen } from './components/PinPadScreen';
import { RegisterPage } from './components/RegisterPage';
import { RoutineCheckinModal } from './components/RoutineCheckinModal';
import { RoutineSettingsModal } from './components/RoutineSettingsModal';
import { SettingsPage } from './components/SettingsPage';
import { ShoppingPage } from './components/ShoppingPage';
import { WakeupPage } from './components/WakeupPage';
import {
  DEFAULT_SYSTEM_CONFIG,
  runRoutineLifecycleCheck,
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
  RoutineButtonConfig,
  RoutineLogRecord,
  RoutineSystemConfig,
  RoutineUnlockRecord,
  RoutineWeeklySummaryRecord,
  SystemConfig,
  SystemThemeAssets,
} from './types';
import { DEFAULT_ROUTINE_CONFIG } from './utils/routineEngine';

const VALID_PAGES: AppPage[] = [
  'register',
  'wakeup',
  'shopping',
  'health',
  'attendance',
  'leave',
  'driver',
  'settings',
];

function getInitialRoute(): { page: AppPage; isDeepLink: boolean } {
  if (typeof window === 'undefined') {
    return { page: 'home', isDeepLink: false };
  }
  const rawParam = new URLSearchParams(window.location.search).get('page');
  const param = rawParam === 'morning-checkin' ? 'wakeup' : rawParam;
  if (param && VALID_PAGES.includes(param as AppPage)) {
    return { page: param as AppPage, isDeepLink: true };
  }
  return { page: 'home', isDeepLink: false };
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
  const [routineHubTab, setRoutineHubTab] = useState<
    'today' | 'history' | 'settings' | null
  >(null);
  const lastLifecycleSigRef = useRef<string>('');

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
      (cfg) => setRoutineConfig(cfg),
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
    return () => {
      unsubConfig();
      unsubTheme();
      unsubRoutineCfg();
      unsubRoutineLogs();
      unsubRoutineUnlocks();
      unsubRoutineSummaries();
    };
  }, []);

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
    const handlePopState = () => {
      const next = getInitialRoute();
      setCurrentPage(next.page);
      setIsLineDeepLink(next.isDeepLink);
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
    setVerifiedUser(null);
    try {
      const url = new URL(window.location.href);
      if (page === 'home') {
        url.searchParams.delete('page');
      } else {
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
          now={now}
          onSelectMenu={(menuPage) => navigateTo(menuPage, isLineDeepLink)}
          onSelectRegister={() => navigateTo('register', isLineDeepLink)}
          onSelectRoutineButton={(btn) => setActiveRoutineButton(btn)}
          onOpenRoutineHub={(tab) => setRoutineHubTab(tab)}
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

    if (currentPage === 'wakeup') {
      return (
        <WakeupPage
          user={verifiedUser}
          deviceMode={deviceMode}
          systemConfig={systemConfig}
          onSuccess={handleFormSuccess}
          onUserUpdated={(updated) => setVerifiedUser(updated)}
          onLogout={() => setVerifiedUser(null)}
          onGoRegister={() => navigateTo('register', isLineDeepLink)}
        />
      );
    }

    // All other functional menus require 4-digit PIN verification first
    if (!verifiedUser) {
      return (
        <PinPadScreen
          targetPage={currentPage}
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
      : !verifiedUser ||
        currentPage === 'register' ||
        currentPage === 'shopping' ||
        currentPage === 'health'
      ? PAGE_PASTEL_THEMES[currentPage].pageBg
      : currentPage === 'attendance' || currentPage === 'leave'
      ? 'bg-[#EEF9F4]'
      : 'bg-[#FFF9F2]';

  return (
    <ErrorBoundary>
      <div
        className={`min-h-screen ${activePageBg} text-[#4A2E20] flex flex-col transition-colors duration-200`}
      >
        <DeviceModeBar
          deviceMode={deviceMode}
          onChangeDeviceMode={handleChangeDeviceMode}
          isLineDeepLink={isLineDeepLink}
          isHome={currentPage === 'home'}
          onBackHome={() => navigateTo('home', false)}
          onOpenOverview={() => navigateTo('settings', false)}
        />

        <div className="flex-1">{renderPage()}</div>

        {activeRoutineButton && (
          <RoutineCheckinModal
            button={activeRoutineButton}
            deviceMode={deviceMode}
            logs={routineLogs}
            unlocks={routineUnlocks}
            onClose={() => setActiveRoutineButton(null)}
            onCompleted={(msg, allDone) => {
              setCelebrationMsg(msg);
              setTimeout(() => setCelebrationMsg(null), 1800);
              if (allDone) {
                setActiveRoutineButton(null);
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
            onClose={() => setRoutineHubTab(null)}
            onSelectButton={(btn) => {
              setRoutineHubTab(null);
              setActiveRoutineButton(btn);
            }}
          />
        )}

        {celebrationMsg && (
          <HappyBearCelebration
            title="บันทึกสำเร็จ!"
            subtitle={celebrationMsg}
          />
        )}
      </div>
    </ErrorBoundary>
  );
}
