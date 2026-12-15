import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  CalendarDays,
  Check,
  Clock,
  Copy,
  Crown,
  Dices,
  Download,
  FileText,
  Gift,
  Lock,
  LogOut,
  Minus,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Star,
  Ticket,
  Trash2,
  Unlock,
  Users,
  X,
} from 'lucide-react';
import {
  ensureStarGameConfigBootstrapped,
  getUserByPin,
  pickStarWithTransaction,
  redeemStarCouponAsCreator,
  resetAllStarGameBanksByCreator,
  saveStarGameBankManualAdjustment,
  saveStarGameSettings,
  subscribeAllStarGameCoupons,
  subscribeStarGameBanks,
  subscribeStarGameConfig,
  subscribeStarGameRound,
  syncStarGameMonthlyBanks,
  syncStarGameRoundQuota,
  verifyCreatorPinInFirebase,
} from '../firebase';
import {
  BUILT_IN_KIDS,
  BarnhemUser,
  MorningCheckinRecord,
  RoutineLogRecord,
  RoutineWeeklySummaryRecord,
  StarGameBankRecord,
  StarGameConfig,
  StarGameCouponRecord,
  StarGamePrize,
  StarGameRoundRecord,
  StarGameRoundStar,
} from '../types';
import {
  exportStarGameQrA4Pdf,
  exportStarGameQrA4Png,
} from '../utils/qrA4Export';
import { formatDateKeyLocal, getKidEmoji } from '../utils/routineEngine';
import {
  DEFAULT_STAR_GAME_CONFIG,
  KidMonthlyBankSummary,
  STAR_GAME_DEEP_LINK_URL,
  computeKidsMonthlyBankSummary,
  formatThaiRoundDate,
  formatThaiShortDate,
  getCycleStartDateForEvent,
  getDefaultMonthlyOpenDate,
  getStarGameMonthlyWindowStatus,
  getStarTreePositions,
  resolveEffectiveMonthlyOpenDate,
} from '../utils/starGameEngine';
import { BearPawIcon } from './BearIcons';

interface StarGamePageProps {
  routineLogs: RoutineLogRecord[];
  routineSummaries: RoutineWeeklySummaryRecord[];
  morningCheckins: MorningCheckinRecord[];
}

function playStarWinSound() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const startAt = ctx.currentTime + idx * 0.08;
      gain.gain.setValueAtTime(0.001, startAt);
      gain.gain.exponentialRampToValueAtTime(0.14, startAt + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(startAt);
      osc.stop(startAt + 0.38);
    });
  } catch {
    // Ignore audio context blocks
  }
}

export function StarGamePage({
  routineLogs,
  routineSummaries,
}: StarGamePageProps) {
  const [liveNow, setLiveNow] = useState<Date>(() => new Date());
  const [starConfig, setStarConfig] = useState<StarGameConfig>(
    DEFAULT_STAR_GAME_CONFIG
  );
  const [banks, setBanks] = useState<StarGameBankRecord[]>([]);
  const [banksLoaded, setBanksLoaded] = useState(false);
  const [bankSyncing, setBankSyncing] = useState(false);
  const [roundRecord, setRoundRecord] = useState<StarGameRoundRecord | null>(
    null
  );
  const [roundLoaded, setRoundLoaded] = useState(false);
  const [coupons, setCoupons] = useState<StarGameCouponRecord[]>([]);

  // Active signed-in kid (via 4-digit PIN)
  const [activePlayer, setActivePlayer] = useState<BarnhemUser | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinLoading, setPinLoading] = useState(false);

  // Gameplay states
  const [pickingStarNum, setPickingStarNum] = useState<
    number | 'random' | null
  >(null);
  const [gameFeedbackError, setGameFeedbackError] = useState<string | null>(
    null
  );
  const [wonReveal, setWonReveal] = useState<{
    star: StarGameRoundStar;
    coupon: StarGameCouponRecord;
  } | null>(null);

  // Modals
  const [prizePoolOpen, setPrizePoolOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [walletFilterUserOnly, setWalletFilterUserOnly] = useState(true);
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrPreviewDataUrl, setQrPreviewDataUrl] = useState('');

  // Creator-only authentication & backend control modal
  const [creatorPinPromptMode, setCreatorPinPromptMode] = useState<
    null | { type: 'admin' } | { type: 'redeem'; coupon: StarGameCouponRecord }
  >(null);
  const [creatorPinInput, setCreatorPinInput] = useState('');
  const [creatorAuthError, setCreatorAuthError] = useState<string | null>(null);
  const [creatorAuthBusy, setCreatorAuthBusy] = useState(false);

  const [verifiedCreatorPin, setVerifiedCreatorPin] = useState<string | null>(
    null
  );
  const [creatorAdminOpen, setCreatorAdminOpen] = useState(false);
  const [creatorTab, setCreatorTab] = useState<
    'quotas' | 'prizes' | 'schedule' | 'coupons'
  >('quotas');

  // Creator editable draft state
  const [draftPrizes, setDraftPrizes] = useState<StarGamePrize[]>(
    DEFAULT_STAR_GAME_CONFIG.prizes
  );
  const [newPrizeEmoji, setNewPrizeEmoji] = useState('🎁');
  const [newPrizeTitle, setNewPrizeTitle] = useState('');
  const [newPrizeWeight, setNewPrizeWeight] = useState(15);
  const [draftMonthlyOpenDate, setDraftMonthlyOpenDate] = useState(
    getDefaultMonthlyOpenDate()
  );
  const [draftStartTime, setDraftStartTime] = useState('09:00');
  const [draftEndTime, setDraftEndTime] = useState('20:30');
  const [draftForceOpen, setDraftForceOpen] = useState(false);
  const [creatorSaveMsg, setCreatorSaveMsg] = useState<string | null>(null);
  const [creatorSaving, setCreatorSaving] = useState(false);
  const [qrExportBusy, setQrExportBusy] = useState<'pdf' | 'png' | null>(null);
  const [copiedDeepLink, setCopiedDeepLink] = useState(false);
  const [posterImgFailed, setPosterImgFailed] = useState(false);

  const lastRoundSyncSigRef = useRef<string>('');
  const lastBankSyncSigRef = useRef<string>('');

  // Generate crisp local scannable QR code for ?game=star
  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(STAR_GAME_DEEP_LINK_URL, {
      width: 480,
      margin: 2,
      errorCorrectionLevel: 'H',
      color: { dark: '#4A2E20', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrPreviewDataUrl(url);
      })
      .catch(() => {
        // Ignore QR generation error
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // 1-second timer for real-time countdown & event schedule transitions
  useEffect(() => {
    const id = setInterval(() => setLiveNow(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const roundKey = useMemo(
    () => resolveEffectiveMonthlyOpenDate(liveNow, starConfig),
    [liveNow, starConfig]
  );

  useEffect(() => {
    void ensureStarGameConfigBootstrapped();
    const unsubCfg = subscribeStarGameConfig(
      (cfg) => setStarConfig(cfg),
      (err) => console.error('Star game config sync error:', err)
    );
    const unsubBanks = subscribeStarGameBanks(
      (items) => {
        setBanks(items);
        setBanksLoaded(true);
      },
      (err) => console.error('Star game banks sync error:', err)
    );
    const unsubCoupons = subscribeAllStarGameCoupons(
      180,
      (items) => setCoupons(items),
      (err) => console.error('Star game coupons sync error:', err)
    );
    return () => {
      unsubCfg();
      unsubBanks();
      unsubCoupons();
    };
  }, []);

  useEffect(() => {
    setRoundLoaded(false);
    const unsubRound = subscribeStarGameRound(
      roundKey,
      (r) => {
        setRoundRecord(r);
        setRoundLoaded(true);
      },
      (err) => {
        setRoundLoaded(true);
        console.error('Star game round sync error:', err);
      }
    );
    return () => {
      unsubRound();
    };
  }, [roundKey]);

  const windowStatus = useMemo(
    () => getStarGameMonthlyWindowStatus(liveNow, starConfig),
    [liveNow, starConfig]
  );

  const todayKey = useMemo(() => formatDateKeyLocal(liveNow), [liveNow]);

  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Automatic Sunday penalty-free weekly credit + end-of-round reset to 0
  useEffect(() => {
    if (!banksLoaded) return;
    const lateCountSig = routineLogs.filter((l) => l.isLate).length;
    const sumSig = routineSummaries
      .slice(0, 8)
      .map((s) => `${s.weekKey}:${s.items.filter((i) => i.lateCount > 0).length}`)
      .join(',');
    const sig = `${todayKey}_${windowStatus.isEventFinished}_${roundKey}_${lateCountSig}_${sumSig}`;
    if (lastBankSyncSigRef.current === sig) return;
    lastBankSyncSigRef.current = sig;

    setBankSyncing(true);
    void syncStarGameMonthlyBanks({
      now: new Date(),
      config: starConfig,
      banks,
      routineLogs,
      routineSummaries,
    })
      .catch((err) => {
        console.error('Failed to sync star game monthly banks:', err);
      })
      .finally(() => {
        if (mountedRef.current) {
          setBankSyncing(false);
        }
      });
  }, [
    banksLoaded,
    todayKey,
    windowStatus.isEventFinished,
    roundKey,
    starConfig,
    banks,
    routineLogs,
    routineSummaries,
  ]);

  const bankSummary = useMemo(
    () =>
      computeKidsMonthlyBankSummary({
        kids: BUILT_IN_KIDS,
        banks,
        routineLogs,
        routineSummaries,
        roundRecord,
        now: new Date(),
        config: starConfig,
      }),
    [banks, routineLogs, routineSummaries, roundRecord, todayKey, starConfig]
  );

  // Auto-sync Exact-N stars on the tree = totalBankedAvailableDraws + alreadyClaimedInRound
  // Debounced & gated on banksLoaded + roundLoaded + !bankSyncing so rapid bank updates
  // settle into a single conflict-free Firestore transaction.
  useEffect(() => {
    if (!banksLoaded || !roundLoaded || bankSyncing) return;
    const targetN = bankSummary.totalEventQuotaStars;
    const currentCount = roundRecord?.stars?.length ?? -1;
    if (
      roundRecord &&
      roundRecord.roundKey === roundKey &&
      roundRecord.totalQuotaStars === targetN &&
      roundRecord.stars.length === targetN
    ) {
      lastRoundSyncSigRef.current = `${roundKey}_${targetN}_${currentCount}`;
      return;
    }
    const sig = `${roundKey}_${targetN}_${currentCount}`;
    if (lastRoundSyncSigRef.current === sig) return;

    const timer = window.setTimeout(() => {
      lastRoundSyncSigRef.current = sig;
      void syncStarGameRoundQuota({
        roundKey,
        totalQuotaStars: targetN,
        prizes: starConfig.prizes,
        updatedBy: 'ระบบคลังสิทธิ์สะสมอัตโนมัติ',
      }).catch((err) => {
        lastRoundSyncSigRef.current = '';
        console.error('Failed to sync star round exact-N quota:', err);
      });
    }, 900);

    return () => {
      window.clearTimeout(timer);
    };
  }, [
    banksLoaded,
    roundLoaded,
    bankSyncing,
    roundKey,
    bankSummary.totalEventQuotaStars,
    roundRecord,
    starConfig.prizes,
  ]);

  const activeKidBank: KidMonthlyBankSummary | null = useMemo(() => {
    if (!activePlayer) return null;
    return (
      bankSummary.items.find((k) => k.userId === activePlayer.userId) || null
    );
  }, [activePlayer, bankSummary.items]);

  const activeStars = useMemo(() => {
    if (roundRecord && roundRecord.roundKey === roundKey) {
      return [...roundRecord.stars].sort(
        (a, b) => a.starNumber - b.starNumber
      );
    }
    return [];
  }, [roundRecord, roundKey]);

  const starPositions = useMemo(
    () => getStarTreePositions(activeStars.length),
    [activeStars.length]
  );

  const availableStarCount = useMemo(
    () => activeStars.filter((s) => !s.claimedByPin).length,
    [activeStars]
  );

  const visibleWalletCoupons = useMemo(() => {
    if (activePlayer && walletFilterUserOnly) {
      return coupons.filter((c) => c.userId === activePlayer.userId);
    }
    return coupons;
  }, [coupons, activePlayer, walletFilterUserOnly]);

  const handlePlayerPinSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = pinInput.trim();
    if (!/^\d{4}$/.test(clean)) {
      setPinError('กรุณากรอกรหัส PIN 4 หลัก');
      return;
    }
    setPinLoading(true);
    setPinError(null);
    try {
      const user = await getUserByPin(clean);
      if (!user) {
        setPinError('ไม่พบรหัส PIN นี้ในระบบ BARNHEM');
        return;
      }
      if (user.role !== 'kid') {
        setPinError(
          `รหัสนี้เป็นบัญชีพี่เลี้ยง/ผู้ดูแล (${user.nickname}) · สอยดาวสำหรับเด็กๆ เท่านั้น`
        );
        return;
      }
      setActivePlayer(user);
      setPinInput('');
      setGameFeedbackError(null);
    } catch (err) {
      setPinError(
        err instanceof Error ? err.message : 'ไม่สามารถตรวจสอบรหัส PIN ได้'
      );
    } finally {
      setPinLoading(false);
    }
  };

  const handlePickStar = async (targetStarNumber: number | 'random') => {
    setGameFeedbackError(null);
    if (!windowStatus.isPlayable) {
      setGameFeedbackError(
        `รอบสอยดาวประจำเดือนจะเปิดในวันที่ ${windowStatus.monthlyOpenDateThai} เวลา ${starConfig.sundayStart} - ${starConfig.sundayEnd} น. เท่านั้น`
      );
      return;
    }
    if (!activePlayer || !activeKidBank) {
      setGameFeedbackError('กรุณากรอกรหัส PIN 4 หลักของหนูก่อนกดสอยดาวนะคะ');
      return;
    }
    if (activeKidBank.bankedAvailableDraws <= 0) {
      setGameFeedbackError(
        'สิทธิ์ในคลังสะสมของคุณถูกใช้ครบแล้ว (สะสมใหม่ในสัปดาห์ถัดไปนะคะ!)'
      );
      return;
    }
    setPickingStarNum(targetStarNumber);
    try {
      const res = await pickStarWithTransaction({
        roundKey,
        userId: activePlayer.userId,
        nickname: activePlayer.nickname,
        targetStarNumber,
        prizes: starConfig.prizes,
        totalQuotaStars: bankSummary.totalEventQuotaStars,
        cycleStartDate: getCycleStartDateForEvent(roundKey, liveNow),
      });
      playStarWinSound();
      setWonReveal({ star: res.star, coupon: res.coupon });
    } catch (err) {
      setGameFeedbackError(
        err instanceof Error ? err.message : 'ไม่สามารถสอยดาวได้ กรุณาลองใหม่'
      );
    } finally {
      setPickingStarNum(null);
    }
  };

  const openCreatorAuthPrompt = (
    mode: { type: 'admin' } | { type: 'redeem'; coupon: StarGameCouponRecord }
  ) => {
    setCreatorPinInput('');
    setCreatorAuthError(null);
    if (mode.type === 'admin' && verifiedCreatorPin) {
      setDraftPrizes(starConfig.prizes.map((p) => ({ ...p })));
      setDraftMonthlyOpenDate(
        resolveEffectiveMonthlyOpenDate(liveNow, starConfig)
      );
      setDraftStartTime(starConfig.sundayStart || '09:00');
      setDraftEndTime(starConfig.sundayEnd || '20:30');
      setDraftForceOpen(Boolean(starConfig.forceOpenForTest));
      setCreatorSaveMsg(null);
      setCreatorAdminOpen(true);
      return;
    }
    setCreatorPinPromptMode(mode);
  };

  const handleConfirmCreatorPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creatorPinPromptMode) return;
    setCreatorAuthBusy(true);
    setCreatorAuthError(null);
    try {
      const result = await verifyCreatorPinInFirebase(creatorPinInput);
      if (!result.ok) {
        setCreatorAuthError(
          result.error || 'รหัสผ่านไม่ถูกต้อง (เฉพาะผู้สร้างเท่านั้น)'
        );
        return;
      }

      const confirmedPin = creatorPinInput.trim();
      setVerifiedCreatorPin(confirmedPin);

      if (creatorPinPromptMode.type === 'admin') {
        setDraftPrizes(starConfig.prizes.map((p) => ({ ...p })));
        setDraftMonthlyOpenDate(
          resolveEffectiveMonthlyOpenDate(liveNow, starConfig)
        );
        setDraftStartTime(starConfig.sundayStart || '09:00');
        setDraftEndTime(starConfig.sundayEnd || '20:30');
        setDraftForceOpen(Boolean(starConfig.forceOpenForTest));
        setCreatorSaveMsg(null);
        setCreatorPinPromptMode(null);
        setCreatorAdminOpen(true);
      } else {
        await redeemStarCouponAsCreator({
          couponId: creatorPinPromptMode.coupon.id,
          creatorPin: confirmedPin,
        });
        setCreatorPinPromptMode(null);
      }
    } catch (err) {
      setCreatorAuthError(
        err instanceof Error ? err.message : 'ยืนยันรหัสผู้สร้างไม่สำเร็จ'
      );
    } finally {
      setCreatorAuthBusy(false);
    }
  };

  const handleCreatorSaveSettings = async () => {
    if (!verifiedCreatorPin) return;
    setCreatorSaving(true);
    setCreatorSaveMsg(null);
    try {
      await saveStarGameSettings({
        creatorPin: verifiedCreatorPin,
        prizes: draftPrizes,
        monthlyOpenDate: draftMonthlyOpenDate,
        sundayStart: draftStartTime,
        sundayEnd: draftEndTime,
        forceOpenForTest: draftForceOpen,
      });
      setCreatorSaveMsg(
        'บันทึกวันเปิดรอบประจำเดือนและคลังรางวัลสำเร็จแล้ว'
      );
    } catch (err) {
      setCreatorSaveMsg(
        err instanceof Error ? err.message : 'บันทึกไม่สำเร็จ'
      );
    } finally {
      setCreatorSaving(false);
    }
  };

  const handleCreatorAdjustKidBank = async (
    kid: KidMonthlyBankSummary,
    deltaStep: number
  ) => {
    if (!verifiedCreatorPin) return;
    const nextManual = Math.max(
      -10,
      Math.min(20, kid.manualBonusDraws + deltaStep)
    );
    try {
      await saveStarGameBankManualAdjustment({
        creatorPin: verifiedCreatorPin,
        userId: kid.userId,
        nickname: kid.nickname,
        nextManualBonusDraws: nextManual,
        cycleStartDate: getCycleStartDateForEvent(roundKey, liveNow),
      });
      setCreatorSaveMsg(
        `อัปเดตคลังสิทธิ์ของน้อง${kid.nickname} เรียบร้อยแล้ว`
      );
    } catch (err) {
      setCreatorSaveMsg(
        err instanceof Error ? err.message : 'ปรับสิทธิ์ในคลังไม่สำเร็จ'
      );
    }
  };

  const handleCreatorResetBanks = async () => {
    if (!verifiedCreatorPin) return;
    setCreatorSaving(true);
    setCreatorSaveMsg(null);
    try {
      await resetAllStarGameBanksByCreator({
        creatorPin: verifiedCreatorPin,
        eventDate: roundKey,
      });
      setCreatorSaveMsg(
        'รีเซ็ตสิทธิ์คงเหลือในคลังของทุกคนเป็น 0 เพื่อเริ่มนับสะสมรอบเดือนใหม่แล้ว'
      );
    } catch (err) {
      setCreatorSaveMsg(
        err instanceof Error ? err.message : 'รีเซ็ตคลังสิทธิ์ไม่สำเร็จ'
      );
    } finally {
      setCreatorSaving(false);
    }
  };

  const handleAddDraftPrize = () => {
    const cleanTitle = newPrizeTitle.trim();
    if (!cleanTitle) return;
    setDraftPrizes((prev) => [
      ...prev,
      {
        id: `prize_${Date.now().toString(36)}`,
        title: cleanTitle,
        emoji: newPrizeEmoji.trim() || '🎁',
        weight: Math.max(1, Math.min(100, Number(newPrizeWeight) || 10)),
        enabled: true,
      },
    ]);
    setNewPrizeTitle('');
  };

  const handleExportQr = async (type: 'pdf' | 'png') => {
    setQrExportBusy(type);
    try {
      const dateLabel = formatThaiRoundDate(roundKey);
      if (type === 'pdf') {
        await exportStarGameQrA4Pdf(STAR_GAME_DEEP_LINK_URL, dateLabel);
      } else {
        await exportStarGameQrA4Png(STAR_GAME_DEEP_LINK_URL, dateLabel);
      }
    } catch (err) {
      setCreatorSaveMsg(
        err instanceof Error ? err.message : 'สร้างไฟล์ป้าย QR A4 ไม่สำเร็จ'
      );
    } finally {
      setQrExportBusy(null);
    }
  };

  const handleCopyDeepLink = async () => {
    try {
      await navigator.clipboard.writeText(STAR_GAME_DEEP_LINK_URL);
      setCopiedDeepLink(true);
      setTimeout(() => setCopiedDeepLink(false), 2000);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-3 sm:px-6 py-4 sm:py-6 space-y-5">
      {/* Top Festive Header & Player Bank Box */}
      <div className="rounded-3xl bg-white border border-[#F2CFD6] shadow-xs p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-[#C84B59]">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>พี่หมีสอยดาว BARNHEM</span>
            <span className="text-[#D9B6BD]">·</span>
            <span className="text-[#287863]">
              เปิดรอบประจำเดือน {windowStatus.monthlyOpenDateThai} เวลา{' '}
              {starConfig.sundayStart}–{starConfig.sundayEnd} น.
            </span>
            {windowStatus.isForcedOpen && (
              <>
                <span className="text-[#D9B6BD]">·</span>
                <span className="text-[#B45309]">โหมดทดสอบเปิดรอบ</span>
              </>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl font-bold text-[#4A2E20] font-display">
            รอบประจำเดือน: {formatThaiRoundDate(roundKey)}
          </h1>
          <p className="text-xs sm:text-sm text-[#7C5C4C]">
            คลังสิทธิ์สะสมรวม{' '}
            <span className="font-bold text-[#C84B59] tabular-nums">
              {bankSummary.totalBankedAvailableDraws} สิทธิ์
            </span>{' '}
            · ดาวบนต้นไม้ทั้งหมด{' '}
            <span className="font-bold text-[#287863] tabular-nums">
              {bankSummary.totalEventQuotaStars} ดวง
            </span>{' '}
            (เหลือรอสอย{' '}
            <span className="font-bold text-[#B45309] tabular-nums">
              {availableStarCount} ดวง
            </span>
            )
          </p>
        </div>

        {/* Right side: Child Bank Box + PIN Quick Switch */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          {activePlayer && activeKidBank ? (
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl bg-[#FFF6EA] border-2 border-[#E9C488] shadow-2xs">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-[#FCE29E] border border-[#E0A94E] flex items-center justify-center text-xl shrink-0">
                  ⭐
                </div>
                <div>
                  <p className="text-[11px] font-semibold text-[#7C5C4C]">
                    {getKidEmoji(activePlayer.userId)} น้อง{activePlayer.nickname}
                  </p>
                  <p className="text-base font-bold text-[#4A2E20] tabular-nums">
                    คลังสิทธิ์สะสม: {activeKidBank.bankedAvailableDraws} สิทธิ์
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setActivePlayer(null);
                  setGameFeedbackError(null);
                }}
                title="สลับคน / ออกจากรหัส PIN"
                className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white border border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] hover:text-[#4A2E20] hover:bg-[#FFF3E8] flex items-center gap-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>สลับคน</span>
              </button>
            </div>
          ) : (
            <form
              onSubmit={(e) => void handlePlayerPinSubmit(e)}
              className="flex items-center gap-2 bg-[#FFF8F6] border border-[#F2CFD6] rounded-2xl p-2"
            >
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={4}
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                  setPinError(null);
                }}
                placeholder="PIN 4 หลัก"
                className="w-28 min-h-[40px] px-3 rounded-xl bg-white border border-[#E6D0BE] text-center font-bold tracking-[0.25em] text-[#4A2E20] text-sm focus:outline-none focus:border-[#D65A69]"
              />
              <button
                type="submit"
                disabled={pinLoading || pinInput.length !== 4}
                className="min-h-[40px] px-3.5 rounded-xl bg-[#D65A69] hover:bg-[#C24A59] disabled:opacity-50 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                {pinLoading ? 'กำลังตรวจ...' : 'เช็กคลังสิทธิ์'}
              </button>
            </form>
          )}
        </div>
      </div>

      {pinError && (
        <div className="rounded-2xl bg-[#FFF2F4] border border-[#F2CFD6] px-4 py-3 text-xs sm:text-sm font-semibold text-[#B93849] flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{pinError}</span>
        </div>
      )}

      {gameFeedbackError && (
        <div className="rounded-2xl bg-[#FFF2F4] border border-[#F2CFD6] px-4 py-3 text-xs sm:text-sm font-semibold text-[#B93849] flex items-center justify-between gap-2">
          <span>{gameFeedbackError}</span>
          <button
            type="button"
            onClick={() => setGameFeedbackError(null)}
            className="text-[#7C5C4C] hover:text-[#4A2E20] p-1 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Stage: Either Monthly Event Live Tree OR Bank Accumulation & Countdown */}
      {windowStatus.isPlayable ? (
        <div className="rounded-3xl bg-gradient-to-b from-[#FDE7E3] via-[#FFF4EE] to-[#FDFBF7] border-2 border-[#F2CFD6] shadow-sm overflow-hidden">
          <div className="relative w-full min-h-[470px] sm:min-h-[540px] px-3 sm:px-6 pt-5 pb-4 flex flex-col justify-between select-none">
            <div
              className="pointer-events-none absolute inset-0 opacity-50"
              aria-hidden="true"
            >
              <div className="absolute top-6 left-[8%] text-white text-2xl">
                ❄️
              </div>
              <div className="absolute top-12 right-[10%] text-white text-xl">
                ❄️
              </div>
              <div className="absolute top-40 left-[5%] text-white text-lg">
                ❄️
              </div>
              <div className="absolute top-48 right-[7%] text-white text-2xl">
                ❄️
              </div>
            </div>

            <div className="relative z-10 text-center space-y-1">
              <div className="inline-block px-6 py-2 rounded-2xl bg-[#FFFDF8] border-2 border-[#E3B788] shadow-xs">
                <p className="text-[11px] font-bold tracking-wider text-[#D98A36]">
                  ✦ MONTHLY STAR PICKING ✦
                </p>
                <h2 className="text-lg sm:text-2xl font-bold text-[#9E2E2B] font-display">
                  พี่หมีสอยดาว BARNHEM
                </h2>
              </div>
              <p className="text-xs font-semibold text-[#5E473B] tabular-nums">
                {windowStatus.countdownMode === 'until_close'
                  ? `เปิดให้สอยดาวอีก ${windowStatus.hours} ชม. ${String(
                      windowStatus.minutes
                    ).padStart(2, '0')} นาที ${String(
                      windowStatus.seconds
                    ).padStart(2, '0')} วินาที (จบวันรีเซ็ตสิทธิ์คงเหลือเป็น 0)`
                  : 'เปิดรอบสอยดาว (หลังจบวันเปิดรอบ ระบบจะรีเซ็ตสิทธิ์คงเหลือเป็น 0)'}
              </p>
            </div>

            <div className="relative w-full max-w-4xl mx-auto h-[350px] sm:h-[420px] my-1">
              <svg
                viewBox="0 0 900 480"
                className="w-full h-full object-contain pointer-events-none"
                aria-hidden="true"
              >
                <ellipse cx="450" cy="445" rx="440" ry="62" fill="#FFFFFF" />
                <ellipse
                  cx="450"
                  cy="452"
                  rx="430"
                  ry="52"
                  fill="#FFF7F4"
                  opacity="0.8"
                />

                <path
                  d="M20 58 Q180 125 350 72"
                  fill="none"
                  stroke="#5F8D59"
                  strokeWidth="22"
                  strokeLinecap="round"
                />
                <path
                  d="M880 58 Q720 125 550 72"
                  fill="none"
                  stroke="#5F8D59"
                  strokeWidth="22"
                  strokeLinecap="round"
                />
                <circle cx="110" cy="82" r="7" fill="#D65A69" />
                <circle cx="240" cy="96" r="7" fill="#D65A69" />
                <circle cx="660" cy="96" r="7" fill="#D65A69" />
                <circle cx="790" cy="82" r="7" fill="#D65A69" />

                <g transform="translate(680, 295)">
                  <rect
                    x="15"
                    y="45"
                    width="115"
                    height="72"
                    rx="6"
                    fill="#F7E6D5"
                    stroke="#8A644B"
                    strokeWidth="3"
                  />
                  <path
                    d="M2 52 L72 6 L142 52 Z"
                    fill="#FFFFFF"
                    stroke="#8A644B"
                    strokeWidth="3"
                    strokeLinejoin="round"
                  />
                  <rect
                    x="60"
                    y="75"
                    width="24"
                    height="42"
                    rx="10"
                    fill="#B97D56"
                    stroke="#754D34"
                    strokeWidth="2.5"
                  />
                  <rect
                    x="26"
                    y="72"
                    width="22"
                    height="22"
                    rx="4"
                    fill="#FBE29D"
                    stroke="#8A644B"
                    strokeWidth="2"
                  />
                  <rect
                    x="96"
                    y="72"
                    width="22"
                    height="22"
                    rx="4"
                    fill="#FBE29D"
                    stroke="#8A644B"
                    strokeWidth="2"
                  />
                </g>

                <rect
                  x="426"
                  y="376"
                  width="48"
                  height="52"
                  rx="6"
                  fill="#8B5A3C"
                />

                <polygon
                  points="450,52 350,152 550,152"
                  fill="#66935E"
                  stroke="#4E7747"
                  strokeWidth="4"
                  strokeLinejoin="round"
                />
                <polygon
                  points="450,108 312,232 588,232"
                  fill="#5A8752"
                  stroke="#446C3E"
                  strokeWidth="4"
                  strokeLinejoin="round"
                />
                <polygon
                  points="450,175 276,315 624,315"
                  fill="#4E7B48"
                  stroke="#3D6338"
                  strokeWidth="4"
                  strokeLinejoin="round"
                />
                <polygon
                  points="450,248 242,392 658,392"
                  fill="#446F40"
                  stroke="#345930"
                  strokeWidth="4"
                  strokeLinejoin="round"
                />

                <path
                  d="M372 146 Q450 178 532 146"
                  fill="none"
                  stroke="#D65A69"
                  strokeWidth="9"
                  strokeLinecap="round"
                />
                <path
                  d="M322 232 Q450 272 578 232"
                  fill="none"
                  stroke="#D65A69"
                  strokeWidth="10"
                  strokeLinecap="round"
                />
                <path
                  d="M276 322 Q450 374 624 322"
                  fill="none"
                  stroke="#D65A69"
                  strokeWidth="11"
                  strokeLinecap="round"
                />
                <circle cx="450" cy="48" r="14" fill="#F6C85F" />

                <g transform="translate(272, 368)">
                  <rect
                    x="0"
                    y="12"
                    width="54"
                    height="42"
                    rx="6"
                    fill="#E57A84"
                    stroke="#8A4B38"
                    strokeWidth="2.5"
                  />
                  <rect x="22" y="12" width="10" height="42" fill="#FBE29D" />
                  <rect x="0" y="28" width="54" height="9" fill="#FBE29D" />
                </g>
                <g transform="translate(576, 364)">
                  <rect
                    x="0"
                    y="10"
                    width="62"
                    height="48"
                    rx="6"
                    fill="#F3C776"
                    stroke="#8A4B38"
                    strokeWidth="2.5"
                  />
                  <rect x="26" y="10" width="10" height="48" fill="#D65A69" />
                  <rect x="0" y="29" width="62" height="9" fill="#D65A69" />
                </g>

                <g transform="translate(65, 228)">
                  <line
                    x1="142"
                    y1="115"
                    x2="215"
                    y2="-12"
                    stroke="#B8874A"
                    strokeWidth="6"
                    strokeLinecap="round"
                  />
                  <path
                    d="M215 -12 Q226 -18 228 -4"
                    fill="none"
                    stroke="#8A644B"
                    strokeWidth="3"
                  />
                  <circle
                    cx="44"
                    cy="34"
                    r="18"
                    fill="#B87E56"
                    stroke="#5C3A21"
                    strokeWidth="3"
                  />
                  <circle
                    cx="118"
                    cy="34"
                    r="18"
                    fill="#B87E56"
                    stroke="#5C3A21"
                    strokeWidth="3"
                  />
                  <ellipse
                    cx="82"
                    cy="148"
                    rx="52"
                    ry="58"
                    fill="#B87E56"
                    stroke="#5C3A21"
                    strokeWidth="3"
                  />
                  <ellipse cx="82" cy="154" rx="35" ry="42" fill="#F5DFC4" />
                  <path
                    d="M82 175 C64 162, 56 146, 67 137 C74 131, 80 137, 82 142 C84 137, 90 131, 97 137 C108 146, 100 162, 82 175 Z"
                    fill="#F28FA4"
                  />
                  <ellipse
                    cx="82"
                    cy="62"
                    rx="46"
                    ry="40"
                    fill="#B87E56"
                    stroke="#5C3A21"
                    strokeWidth="3"
                  />
                  <ellipse cx="52" cy="70" rx="8" ry="5" fill="#F4A4B3" />
                  <ellipse cx="112" cy="70" rx="8" ry="5" fill="#F4A4B3" />
                  <circle cx="64" cy="58" r="4.5" fill="#3B2314" />
                  <circle cx="100" cy="58" r="4.5" fill="#3B2314" />
                  <ellipse cx="82" cy="70" rx="15" ry="11" fill="#F5DFC4" />
                  <ellipse cx="82" cy="66" rx="6" ry="4.5" fill="#3B2314" />
                  <path
                    d="M75 74 Q82 80 89 74"
                    fill="none"
                    stroke="#3B2314"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />
                  <rect
                    x="46"
                    y="92"
                    width="72"
                    height="18"
                    rx="9"
                    fill="#D65A69"
                    stroke="#8E2D3A"
                    strokeWidth="2.5"
                  />
                  <path
                    d="M92 106 L114 142 L94 146 L78 108 Z"
                    fill="#D65A69"
                    stroke="#8E2D3A"
                    strokeWidth="2.5"
                  />
                  <path
                    d="M36 44 Q52 2 114 26 Q128 32 132 48 L36 44 Z"
                    fill="#D65A69"
                    stroke="#8E2D3A"
                    strokeWidth="2.5"
                  />
                  <rect
                    x="32"
                    y="38"
                    width="96"
                    height="14"
                    rx="7"
                    fill="#FFFFFF"
                    stroke="#E5D5C5"
                    strokeWidth="2"
                  />
                  <circle
                    cx="134"
                    cy="48"
                    r="10"
                    fill="#FFFFFF"
                    stroke="#E5D5C5"
                    strokeWidth="2"
                  />
                  <ellipse
                    cx="134"
                    cy="126"
                    rx="14"
                    ry="20"
                    transform="rotate(-28 134 126)"
                    fill="#B87E56"
                    stroke="#5C3A21"
                    strokeWidth="3"
                  />
                </g>
              </svg>

              {activeStars.length === 0 ? (
                <div className="absolute inset-0 flex items-center justify-center p-4">
                  <div className="max-w-sm rounded-2xl bg-white/95 border border-[#EDD8C7] shadow-md p-4 text-center space-y-2">
                    <p className="text-sm font-bold text-[#4A2E20]">
                      ยังไม่มีดาวในคลังรอบนี้ (N = 0 ดวง)
                    </p>
                    <p className="text-xs text-[#7C5C4C]">
                      น้องๆ สามารถสะสมสิทธิ์ได้สัปดาห์ละ +1 สิทธิ์เมื่อไม่ถูกลงโทษตลอดสัปดาห์
                      (จันทร์–อาทิตย์) ค่ะ
                    </p>
                  </div>
                </div>
              ) : (
                activeStars.map((star, idx) => {
                  const pos = starPositions[idx] || { xPct: 50, yPct: 50 };
                  const isClaimed = Boolean(star.claimedByPin);
                  const isPickingThis = pickingStarNum === star.starNumber;
                  const canTap =
                    !isClaimed &&
                    Boolean(activePlayer) &&
                    (activeKidBank?.bankedAvailableDraws || 0) > 0 &&
                    pickingStarNum === null;
                  return (
                    <button
                      key={star.starNumber}
                      type="button"
                      disabled={isClaimed || pickingStarNum !== null}
                      onClick={() => void handlePickStar(star.starNumber)}
                      style={{
                        left: `${pos.xPct}%`,
                        top: `${pos.yPct}%`,
                      }}
                      title={
                        isClaimed
                          ? `ดาวที่ ${star.starNumber} · น้อง${star.claimedByName} สอยไปแล้ว`
                          : `ดาวที่ ${star.starNumber} · แตะเพื่อสอยดาว!`
                      }
                      aria-label={
                        isClaimed
                          ? `ดาวที่ ${star.starNumber} ถูกสอยแล้วโดย ${star.claimedByName}`
                          : `เลือกสอยดาวหมายเลข ${star.starNumber}`
                      }
                      className={`-translate-x-1/2 -translate-y-1/2 absolute min-w-[44px] min-h-[44px] flex flex-col items-center justify-center transition-all group ${
                        isClaimed
                          ? 'opacity-55 cursor-not-allowed scale-90'
                          : canTap
                          ? 'cursor-pointer hover:scale-115 active:scale-95 animate-pulse'
                          : 'cursor-pointer hover:scale-105'
                      }`}
                    >
                      <div className="relative flex items-center justify-center">
                        <Star
                          className={`w-10 h-10 sm:w-11 sm:h-11 drop-shadow-sm transition-transform ${
                            isClaimed
                              ? 'fill-[#E2DDD6] text-[#B3AAA0]'
                              : isPickingThis
                              ? 'fill-[#FFE074] text-[#D98A36] scale-125'
                              : 'fill-[#FFD65C] text-[#C87E1A]'
                          }`}
                        />
                        <span
                          className={`absolute text-[11px] sm:text-xs font-extrabold tabular-nums ${
                            isClaimed ? 'text-[#736A61]' : 'text-[#5A3408]'
                          }`}
                        >
                          {isClaimed ? '✓' : star.starNumber}
                        </span>
                      </div>
                      {isClaimed && (
                        <span className="mt-0.5 px-1.5 py-0.5 rounded-md bg-white/95 border border-[#E6D0BE] text-[9px] font-bold text-[#4A2E20] shadow-2xs whitespace-nowrap max-w-[74px] truncate">
                          {star.claimedByName}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>

            <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-3 pt-2">
              <div className="hidden lg:block w-36" />

              <div className="flex flex-col items-center gap-2 bg-white/95 border-2 border-[#E9C488] rounded-2xl px-4 py-3 shadow-xs w-full sm:w-auto">
                <p className="text-xs sm:text-sm font-bold text-[#4A2E20] text-center">
                  {activePlayer && activeKidBank
                    ? activeKidBank.bankedAvailableDraws > 0
                      ? `หนูมีสิทธิ์ในคลัง ${activeKidBank.bankedAvailableDraws} สิทธิ์ · จิ้มเลือกดาวได้เลย! ✨`
                      : 'หนูใช้สิทธิ์ในคลังรอบนี้ครบแล้ว · เปิดดูกระเป๋าคูปองได้นะ!'
                    : 'กรอกรหัส PIN 4 หลักด้านบนก่อน แล้วจิ้มเลือกดาวบนต้นไม้ได้เลย!'}
                </p>
                <button
                  type="button"
                  disabled={
                    pickingStarNum !== null ||
                    availableStarCount === 0 ||
                    !activePlayer ||
                    (activeKidBank?.bankedAvailableDraws || 0) <= 0
                  }
                  onClick={() => void handlePickStar('random')}
                  className="min-h-[44px] w-full sm:w-auto px-6 py-2 rounded-xl bg-gradient-to-b from-[#FCE192] to-[#F2BC54] hover:from-[#FDE7A4] hover:to-[#E9AE3E] disabled:opacity-50 border border-[#C88625] text-[#4A2E20] font-bold text-sm shadow-xs flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
                >
                  <Dices className="w-4 h-4 text-[#8F560F]" />
                  <span>
                    {pickingStarNum === 'random'
                      ? 'พี่หมีกำลังเลือกดาว...'
                      : '🎲 ให้พี่หมีสุ่มเลือกให้'}
                  </span>
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-center">
                <button
                  type="button"
                  onClick={() => setQrModalOpen(true)}
                  className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FFFDF9] hover:bg-[#FFF3E8] border border-[#E3B788] text-xs sm:text-sm font-bold text-[#4A2E20] flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <QrCode className="w-4 h-4 text-[#C84B59]" />
                  <span>QR สอยดาว</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrizePoolOpen(true)}
                  className="min-h-[44px] flex-1 sm:flex-none px-4 py-2 rounded-xl bg-[#FFFDF9] hover:bg-[#FFF3E8] border border-[#E3B788] text-xs sm:text-sm font-bold text-[#4A2E20] flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Gift className="w-4 h-4 text-[#D65A69]" />
                  <span>คลังรางวัล</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWalletOpen(true)}
                  className="min-h-[44px] flex-1 sm:flex-none px-4 py-2 rounded-xl bg-[#FFFDF9] hover:bg-[#FFF3E8] border border-[#E3B788] text-xs sm:text-sm font-bold text-[#4A2E20] flex items-center justify-center gap-1.5 shadow-2xs cursor-pointer"
                >
                  <Ticket className="w-4 h-4 text-[#D98A36]" />
                  <span>
                    กระเป๋าคูปองของฉัน (
                    {activePlayer
                      ? coupons.filter(
                          (c) =>
                            c.userId === activePlayer.userId &&
                            c.status === 'available'
                        ).length
                      : coupons.filter((c) => c.status === 'available').length}
                    )
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* Between Monthly Events: Accumulation Bank & Countdown Screen */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Countdown & Artwork Showcase */}
          <div className="lg:col-span-5 rounded-3xl bg-white border border-[#F2CFD6] shadow-xs overflow-hidden">
            <div className="relative bg-[#FCE8EB] aspect-[4/3] w-full overflow-hidden">
              {!posterImgFailed ? (
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_lrg7ixlrg7ixlrg7_ecfb0469.jpeg"
                  alt="พี่หมีสอยดาว BARNHEM"
                  referrerPolicy="no-referrer"
                  onError={() => setPosterImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#FDE7E3] to-[#FFF5F2]">
                  <Star className="w-16 h-16 fill-[#FFD65C] text-[#D98A36] mb-2" />
                  <p className="text-lg font-bold text-[#9E2E2B]">
                    พี่หมีสอยดาว BARNHEM
                  </p>
                </div>
              )}
            </div>

            <div className="p-5 space-y-4">
              <div className="text-center space-y-1">
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#C84B59]">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    {windowStatus.countdownMode === 'finished'
                      ? 'จบวันเปิดรอบสอยดาวประจำเดือนแล้ว'
                      : 'นับถอยหลังวันเปิดรอบสอยดาวประจำเดือน'}
                  </span>
                </div>
                <p className="text-xs text-[#7C5C4C]">
                  {windowStatus.countdownMode === 'finished'
                    ? `จบกิจกรรมวันที่ ${windowStatus.monthlyOpenDateThai} แล้ว · ระบบรีเซ็ตสิทธิ์คงเหลือเป็น 0 เพื่อเริ่มสะสมรอบเดือนใหม่`
                    : `เปิดให้สอยดาววันที่ ${windowStatus.monthlyOpenDateThai} เวลา ${starConfig.sundayStart} – ${starConfig.sundayEnd} น.`}
                </p>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center">
                {[
                  { label: 'วัน', value: windowStatus.days },
                  { label: 'ชั่วโมง', value: windowStatus.hours },
                  { label: 'นาที', value: windowStatus.minutes },
                  { label: 'วินาที', value: windowStatus.seconds },
                ].map((unit) => (
                  <div
                    key={unit.label}
                    className="rounded-2xl bg-[#FFF6F2] border border-[#F2CFD6] py-2.5 px-1"
                  >
                    <p className="text-xl sm:text-2xl font-extrabold text-[#C84B59] tabular-nums">
                      {String(unit.value).padStart(2, '0')}
                    </p>
                    <p className="text-[11px] font-semibold text-[#7C5C4C]">
                      {unit.label}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPrizePoolOpen(true)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FFF8F6] hover:bg-[#FCE8EB] border border-[#F2CFD6] text-xs font-bold text-[#4A2E20] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Gift className="w-4 h-4 text-[#D65A69]" />
                  <span>คลังรางวัล</span>
                </button>
                <button
                  type="button"
                  onClick={() => setWalletOpen(true)}
                  className="min-h-[44px] px-3 py-2 rounded-xl bg-[#FFFBF2] hover:bg-[#FAF0C8] border border-[#F0D395] text-xs font-bold text-[#4A2E20] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Ticket className="w-4 h-4 text-[#D98A36]" />
                  <span>กระเป๋าคูปองของฉัน</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQrModalOpen(true)}
                  className="col-span-2 min-h-[44px] px-3 py-2 rounded-xl bg-white hover:bg-[#FFF3E8] border border-[#EDD8C7] text-xs font-bold text-[#4A2E20] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <QrCode className="w-4 h-4 text-[#C84B59]" />
                  <span>เปิด QR Code สอยดาว (สแกน / พิมพ์ป้าย A4)</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right: Kid's Personal Bank Card + All Kids Bank Vaults */}
          <div className="lg:col-span-7 space-y-4">
            {activeKidBank ? (
              <div className="rounded-3xl bg-white border-2 border-[#B6E4D4] p-5 space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-bold text-[#287863]">
                      คลังสิทธิ์สะสมของหนู
                    </p>
                    <h2 className="text-lg font-bold text-[#4A2E20]">
                      {getKidEmoji(activeKidBank.userId)} น้อง
                      {activeKidBank.nickname}
                    </h2>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-[11px] font-semibold text-[#7C5C4C]">
                      ยอดสะสมพร้อมใช้
                    </p>
                    <p className="text-2xl font-extrabold text-[#C84B59] tabular-nums">
                      {activeKidBank.bankedAvailableDraws} สิทธิ์
                    </p>
                  </div>
                </div>

                <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] p-3.5 text-sm font-bold text-[#287863]">
                  คลังสิทธิ์ของคุณ: สะสมได้แล้ว{' '}
                  <span className="text-base text-[#C84B59] tabular-nums">
                    {activeKidBank.bankedAvailableDraws} สิทธิ์
                  </span>{' '}
                  เตรียมใช้สอยดาวรอบประจำเดือนวันที่{' '}
                  {windowStatus.monthlyOpenDateThai} เวลา{' '}
                  {starConfig.sundayStart} - {starConfig.sundayEnd} น.
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-2xl bg-[#FFFDF9] border border-[#EDD8C7] p-2.5">
                    <p className="text-[11px] text-[#7C5C4C]">
                      สัปดาห์ไม่ถูกลงโทษ
                    </p>
                    <p className="text-base font-extrabold text-[#287863] tabular-nums">
                      +{activeKidBank.earnedWeeklyDraws} สิทธิ์
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#FFFDF9] border border-[#EDD8C7] p-2.5">
                    <p className="text-[11px] text-[#7C5C4C]">
                      ปรับสิทธิ์เพิ่มเติม
                    </p>
                    <p className="text-base font-extrabold text-[#B45309] tabular-nums">
                      {activeKidBank.manualBonusDraws >= 0
                        ? `+${activeKidBank.manualBonusDraws}`
                        : activeKidBank.manualBonusDraws}{' '}
                      สิทธิ์
                    </p>
                  </div>
                  <div className="rounded-2xl bg-[#FFFDF9] border border-[#EDD8C7] p-2.5">
                    <p className="text-[11px] text-[#7C5C4C]">ใช้สอยดาวแล้ว</p>
                    <p className="text-base font-extrabold text-[#4A2E20] tabular-nums">
                      {activeKidBank.usedDraws} ครั้ง
                    </p>
                  </div>
                </div>

                <div
                  className={`rounded-2xl border p-3 text-xs font-semibold ${
                    activeKidBank.currentWeekHasPenalty
                      ? 'bg-[#FFF2F4] border-[#F2CFD6] text-[#B93849]'
                      : 'bg-[#FFFDF9] border-[#EDD8C7] text-[#4A2E20]'
                  }`}
                >
                  <p>{activeKidBank.currentWeekStatusText}</p>
                  {activeKidBank.currentWeekPenaltyDetails.length > 0 && (
                    <p className="mt-1 text-[11px] text-[#7C5C4C]">
                      บันทึกสัปดาห์นี้:{' '}
                      {activeKidBank.currentWeekPenaltyDetails.join(' · ')}
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="rounded-3xl bg-[#FFFDF9] border border-[#EDD8C7] p-4 text-xs sm:text-sm text-[#7C5C4C]">
                กรอกรหัส PIN 4 หลักของหนูที่มุมขวาบน เพื่อเช็กยอด{' '}
                <strong className="text-[#4A2E20]">คลังสิทธิ์สะสม</strong>{' '}
                และสถานะสัปดาห์นี้ (จันทร์–อาทิตย์) ของตัวเองได้ตลอดเวลาค่ะ
              </div>
            )}

            {/* All Kids Bank Table */}
            <div className="rounded-3xl bg-white border border-[#EDD8C7] shadow-xs p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#D65A69]" />
                  <h3 className="text-sm sm:text-base font-bold text-[#4A2E20]">
                    ยอดคลังสิทธิ์สะสมของน้องๆ (รวม {bankSummary.totalBankedAvailableDraws}{' '}
                    สิทธิ์)
                  </h3>
                </div>
                <span className="text-xs font-semibold text-[#7C5C4C] tabular-nums">
                  {
                    bankSummary.items.filter((k) => k.bankedAvailableDraws > 0)
                      .length
                  }
                  /{bankSummary.items.length} คนมีสิทธิ์
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[380px] overflow-y-auto pr-1">
                {bankSummary.items.map((kid) => (
                  <div
                    key={kid.userId}
                    className={`rounded-2xl border p-3 space-y-1.5 ${
                      activePlayer?.userId === kid.userId
                        ? 'bg-[#FFF5F2] border-[#D65A69]'
                        : 'bg-[#FFFDFB] border-[#F0E2D6]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-[#4A2E20]">
                        {getKidEmoji(kid.userId)} น้อง{kid.nickname}
                      </span>
                      <span className="text-xs font-extrabold text-[#C84B59] tabular-nums">
                        สะสม {kid.bankedAvailableDraws} สิทธิ์
                      </span>
                    </div>
                    <p
                      className={`text-[11px] font-semibold ${
                        kid.currentWeekHasPenalty
                          ? 'text-[#B93849]'
                          : 'text-[#287863]'
                      }`}
                    >
                      {kid.currentWeekHasPenalty
                        ? 'สัปดาห์นี้มีบันทึกถูกลงโทษ (สิทธิ์เก่าในคลังยังอยู่ครบ)'
                        : 'สัปดาห์นี้ยังไม่ถูกลงโทษ · จบอาทิตย์ลุ้น +1'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rules Summary & Standalone Padlock Icon Trigger */}
      <div className="rounded-3xl bg-white border border-[#EDD8C7] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 text-xs sm:text-sm text-[#6B4E3D]">
          <p className="font-bold text-[#4A2E20]">
            กติกาการสอยดาว & สิ่งที่จะได้รับ:
          </p>
          <p>
            • ไม่ถูกลงโทษตลอดสัปดาห์ (จันทร์–อาทิตย์) ระบบบวก{' '}
            <strong className="text-[#287863]">+1 สิทธิ์</strong>{' '}
            เข้าคลังสิทธิ์สะสมอัตโนมัติ (สัปดาห์ไหนถูกลงโทษงดบวกเพิ่ม
            แต่สิทธิ์เดิมที่สะสมไว้ยังอยู่ครบ ไม่ถูกยึดคืน)
          </p>
          <p>
            • สิ่งที่จะได้รับ:{' '}
            {starConfig.prizes
              .filter((p) => p.enabled)
              .map((p) => `${p.emoji} ${p.title}`)
              .join(' · ')}{' '}
            (เก็บเข้ากระเป๋าคูปองเพื่อนำมาแลกรางวัลจริง)
          </p>
        </div>

        <button
          type="button"
          aria-label="ตั้งค่าระบบ"
          onClick={() => openCreatorAuthPrompt({ type: 'admin' })}
          className="w-11 h-11 min-w-[44px] min-h-[44px] rounded-2xl bg-[#4A2E20] hover:bg-[#3A2318] text-[#FBE29D] flex items-center justify-center shrink-0 self-end sm:self-center cursor-pointer shadow-xs transition-colors"
        >
          {verifiedCreatorPin ? (
            <Unlock className="w-4 h-4" />
          ) : (
            <Lock className="w-4 h-4" />
          )}
        </button>
      </div>

      {/* Prize Reveal Celebration Modal */}
      {wonReveal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-[#F2CFD6] shadow-xl p-6 text-center space-y-4">
            <div className="mx-auto w-20 h-20 rounded-full bg-[#FFF4D6] border-2 border-[#EAB865] flex items-center justify-center text-4xl shadow-xs">
              {wonReveal.coupon.prizeEmoji}
            </div>
            <div className="space-y-1">
              <p className="text-xs font-bold text-[#D98A36]">
                ⭐ สอยดาวหมายเลข {wonReveal.star.starNumber} สำเร็จ!
              </p>
              <h3 className="text-xl font-bold text-[#4A2E20]">
                ยินดีด้วย น้อง{wonReveal.coupon.nickname}!
              </h3>
              <p className="text-base font-bold text-[#C84B59]">
                ได้รับ: {wonReveal.coupon.prizeTitle}
              </p>
            </div>
            <div className="rounded-2xl bg-[#F4FBF8] border border-[#B6E4D4] p-3 text-xs text-[#287863]">
              ระบบหักสิทธิ์ในคลังสะสม 1 สิทธิ์ และเก็บคูปองเข้า
              "กระเป๋าคูปองของฉัน" เรียบร้อยแล้ว!
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setWonReveal(null);
                  setWalletOpen(true);
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#FFF3E8] border border-[#E6D0BE] text-xs font-bold text-[#4A2E20] cursor-pointer"
              >
                เปิดกระเป๋าคูปองของฉัน
              </button>
              <button
                type="button"
                onClick={() => setWonReveal(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#D65A69] hover:bg-[#C24A59] text-white text-xs font-bold cursor-pointer"
              >
                ตกลง
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Scannable Star Game QR Code Modal */}
      {qrModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setQrModalOpen(false)}
          className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white border-2 border-[#F2CFD6] shadow-xl p-5 space-y-4 text-center"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <QrCode className="w-5 h-5 text-[#D65A69]" />
                <h3 className="text-base sm:text-lg font-bold text-[#4A2E20]">
                  QR Code พี่หมีสอยดาว BARNHEM
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setQrModalOpen(false)}
                className="p-2 rounded-xl hover:bg-[#FFF3E8] text-[#7C5C4C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="mx-auto w-56 h-56 sm:w-64 sm:h-64 p-3 rounded-2xl bg-[#FFFDF9] border-2 border-[#EAB865] flex items-center justify-center shadow-2xs">
              {qrPreviewDataUrl ? (
                <img
                  src={qrPreviewDataUrl}
                  alt="QR Code พี่หมีสอยดาว BARNHEM"
                  className="w-full h-full object-contain"
                />
              ) : (
                <span className="text-xs text-[#7C5C4C]">กำลังสร้าง QR Code...</span>
              )}
            </div>

            <p className="text-xs text-[#7C5C4C]">
              สแกนเพื่อดูคลังสิทธิ์สะสม หรือเล่นสอยดาวรอบประจำเดือนวันที่{' '}
              <strong className="text-[#4A2E20]">
                {windowStatus.monthlyOpenDateThai}
              </strong>{' '}
              เวลา {starConfig.sundayStart}–{starConfig.sundayEnd} น.
            </p>

            <div className="flex items-center gap-2 bg-[#FFF9F2] border border-[#E6D0BE] rounded-xl px-3 py-2 text-left">
              <code className="flex-1 text-[11px] font-mono text-[#4A2E20] truncate">
                {STAR_GAME_DEEP_LINK_URL}
              </code>
              <button
                type="button"
                onClick={() => void handleCopyDeepLink()}
                className="min-h-[34px] px-2.5 rounded-lg bg-white border border-[#E6D0BE] text-xs font-bold text-[#4A2E20] flex items-center gap-1 cursor-pointer shrink-0"
              >
                {copiedDeepLink ? (
                  <Check className="w-3.5 h-3.5 text-[#287863]" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                <span>{copiedDeepLink ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
              </button>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={qrExportBusy !== null}
                onClick={() => void handleExportQr('pdf')}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#4A2E20] hover:bg-[#382116] text-white text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <FileText className="w-4 h-4 text-[#FBE29D]" />
                <span>
                  {qrExportBusy === 'pdf' ? 'กำลังสร้าง...' : 'ป้าย A4 (PDF)'}
                </span>
              </button>
              <button
                type="button"
                disabled={qrExportBusy !== null}
                onClick={() => void handleExportQr('png')}
                className="flex-1 min-h-[42px] px-3 rounded-xl bg-[#FFF3E8] hover:bg-[#FFE6D5] border border-[#E6D0BE] text-[#4A2E20] text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#D98A36]" />
                <span>
                  {qrExportBusy === 'png' ? 'กำลังสร้าง...' : 'ภาพ A4 (PNG)'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Prize Pool Modal (คลังรางวัล) */}
      {prizePoolOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setPrizePoolOpen(false)}
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-3xl bg-white border border-[#F2CFD6] shadow-xl p-5 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Gift className="w-5 h-5 text-[#D65A69]" />
                <h3 className="text-lg font-bold text-[#4A2E20]">
                  คลังรางวัลสอยดาว BARNHEM
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPrizePoolOpen(false)}
                className="p-2 rounded-xl hover:bg-[#FFF3E8] text-[#7C5C4C] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#7C5C4C]">
              ดาวทุกดวงที่ถูกสร้างบนต้นคริสต์มาส (N ดวง)
              จะบรรจุรางวัลสุ่มจากคลังรางวัลด้านล่างครบทุกดวง:
            </p>
            <div className="space-y-2">
              {starConfig.prizes
                .filter((p) => p.enabled)
                .map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-3 rounded-2xl bg-[#FFFDF9] border border-[#EDD8C7] px-3.5 py-2.5"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="text-2xl">{p.emoji}</span>
                      <span className="text-sm font-bold text-[#4A2E20]">
                        {p.title}
                      </span>
                    </div>
                    <span className="text-xs font-semibold text-[#7C5C4C] tabular-nums">
                      น้ำหนักสุ่ม {p.weight}
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* Coupon Wallet Modal (กระเป๋าคูปองของฉัน + Creator PIN redemption gate) */}
      {walletOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setWalletOpen(false)}
          className="fixed inset-0 z-50 bg-black/35 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl rounded-3xl bg-white border border-[#F2CFD6] shadow-xl p-5 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Ticket className="w-5 h-5 text-[#D98A36]" />
                <h3 className="text-lg font-bold text-[#4A2E20]">
                  กระเป๋าคูปองของฉัน
                </h3>
              </div>
              <div className="flex items-center gap-2">
                {activePlayer && (
                  <button
                    type="button"
                    onClick={() => setWalletFilterUserOnly((v) => !v)}
                    className="min-h-[36px] px-3 rounded-xl bg-[#FFF3E8] border border-[#E6D0BE] text-xs font-bold text-[#4A2E20] cursor-pointer"
                  >
                    {walletFilterUserOnly
                      ? `เฉพาะของ${activePlayer.nickname}`
                      : 'ดูคูปองทุกคน'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setWalletOpen(false)}
                  className="p-2 rounded-xl hover:bg-[#FFF3E8] text-[#7C5C4C] cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {visibleWalletCoupons.length === 0 ? (
              <div className="rounded-2xl bg-[#FFFDF9] border border-[#EDD8C7] p-6 text-center text-sm text-[#7C5C4C]">
                ยังไม่มีคูปองรางวัลในกระเป๋า
              </div>
            ) : (
              <div className="space-y-2.5">
                {visibleWalletCoupons.map((coupon) => {
                  const isAvailable = coupon.status === 'available';
                  return (
                    <div
                      key={coupon.id}
                      className={`rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isAvailable
                          ? 'bg-[#FFFDF9] border-[#EAB865]'
                          : 'bg-[#F8F6F4] border-[#E5DFD9] opacity-75'
                      }`}
                    >
                      <div className="flex items-start gap-3">
                        <div className="w-11 h-11 rounded-xl bg-[#FFF3D6] border border-[#EAB865] flex items-center justify-center text-2xl shrink-0">
                          {coupon.prizeEmoji}
                        </div>
                        <div className="space-y-0.5">
                          <p className="text-sm font-bold text-[#4A2E20]">
                            {coupon.prizeTitle}
                          </p>
                          <p className="text-xs text-[#7C5C4C]">
                            น้อง{coupon.nickname} · ดาวที่ {coupon.starNumber} ·
                            รอบ {formatThaiShortDate(coupon.roundKey)}
                          </p>
                          <p
                            className={`text-xs font-bold ${
                              isAvailable ? 'text-[#287863]' : 'text-[#8C7B70]'
                            }`}
                          >
                            {isAvailable
                              ? '✨ พร้อมใช้แลกรางวัล'
                              : `✓ ใช้สิทธิ์แล้วเมื่อ ${new Date(
                                  coupon.redeemedAtMs
                                ).toLocaleString('th-TH', {
                                  dateStyle: 'short',
                                  timeStyle: 'short',
                                })}`}
                          </p>
                        </div>
                      </div>

                      {isAvailable && (
                        <button
                          type="button"
                          onClick={() =>
                            openCreatorAuthPrompt({ type: 'redeem', coupon })
                          }
                          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#D65A69] hover:bg-[#C24A59] text-white text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>ใช้คูปองนี้</span>
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Creator PIN Verification Modal (Strict Firebase Check) */}
      {creatorPinPromptMode && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setCreatorPinPromptMode(null)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={(e) => void handleConfirmCreatorPin(e)}
            className="w-full max-w-sm rounded-3xl bg-white border-2 border-[#4A2E20] shadow-xl p-5 space-y-4 text-center"
          >
            <div className="mx-auto w-12 h-12 rounded-2xl bg-[#FFF3E8] border border-[#EAB865] flex items-center justify-center">
              <Crown className="w-6 h-6 text-[#B45309]" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold text-[#4A2E20]">
                {creatorPinPromptMode.type === 'admin'
                  ? 'ยืนยันรหัสผู้สร้าง (Creator)'
                  : 'ยืนยันตัดคูปองรางวัล (เฉพาะผู้สร้าง)'}
              </h3>
              <p className="text-xs text-[#7C5C4C]">
                {creatorPinPromptMode.type === 'admin'
                  ? 'กรอกรหัส PIN 4 หลักของผู้สร้างเพื่อกำหนดวันเปิดรอบประจำเดือน จัดการคลังรางวัล ปรับคลังสิทธิ์ และพิมพ์ป้าย QR A4'
                  : `กรอกรหัส PIN 4 หลักของผู้สร้างเพื่อยืนยันให้น้อง${creatorPinPromptMode.coupon.nickname} แลกคูปอง "${creatorPinPromptMode.coupon.prizeTitle}"`}
              </p>
            </div>

            <input
              type="password"
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={4}
              autoFocus
              value={creatorPinInput}
              onChange={(e) => {
                setCreatorPinInput(
                  e.target.value.replace(/\D/g, '').slice(0, 4)
                );
                setCreatorAuthError(null);
              }}
              placeholder="••••"
              className="w-36 mx-auto block min-h-[46px] text-center text-2xl font-bold tracking-[0.4em] rounded-xl bg-[#FFF9F2] border border-[#E6D0BE] text-[#4A2E20] focus:outline-none focus:border-[#D65A69]"
            />

            {creatorAuthError && (
              <p className="text-xs font-bold text-[#B93849] bg-[#FFF2F4] border border-[#F2CFD6] rounded-xl p-2.5">
                {creatorAuthError}
              </p>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setCreatorPinPromptMode(null)}
                className="flex-1 min-h-[44px] rounded-xl bg-[#F4EFEA] text-[#4A2E20] text-xs font-bold cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={creatorAuthBusy || creatorPinInput.length !== 4}
                className="flex-1 min-h-[44px] rounded-xl bg-[#4A2E20] hover:bg-[#362015] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                {creatorAuthBusy ? 'กำลังตรวจสอบ...' : 'ยืนยันรหัสผู้สร้าง'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Creator-Only Backend Control Panel */}
      {creatorAdminOpen && verifiedCreatorPin && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setCreatorAdminOpen(false)}
          className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl rounded-3xl bg-white border-2 border-[#4A2E20] shadow-xl flex flex-col max-h-[90vh] overflow-hidden"
          >
            <div className="px-5 py-4 bg-[#4A2E20] text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Crown className="w-5 h-5 text-[#FBE29D]" />
                <div>
                  <h3 className="text-base font-bold">
                    ควบคุมหลังบ้านเกมสอยดาว (เฉพาะผู้สร้าง)
                  </h3>
                  <p className="text-[11px] text-[#F2DFCE]">
                    ยืนยันสิทธิ์จากฐานข้อมูล Firebase แล้ว · รอบประจำเดือน{' '}
                    {windowStatus.monthlyOpenDateThai}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCreatorAdminOpen(false)}
                className="p-2 rounded-xl hover:bg-white/15 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-4 pt-3 pb-2 border-b border-[#EDD8C7] flex flex-wrap gap-1.5 bg-[#FFFDF9]">
              {[
                { id: 'quotas' as const, label: '⭐ ปรับคลังสิทธิ์รายคน' },
                { id: 'prizes' as const, label: '🎁 คลังรางวัล' },
                {
                  id: 'schedule' as const,
                  label: '📅 วันเปิดรอบ & ป้าย QR A4',
                },
                { id: 'coupons' as const, label: '🎟️ ตัดคูปองเด็ก' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCreatorTab(tab.id)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                    creatorTab === tab.id
                      ? 'bg-[#D65A69] text-white'
                      : 'bg-[#FFF3E8] text-[#4A2E20] hover:bg-[#FFE6D5]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
              {creatorSaveMsg && (
                <div className="rounded-2xl bg-[#EEF9F4] border border-[#B6E4D4] px-4 py-2.5 text-xs font-bold text-[#287863] flex items-center gap-2">
                  <BearPawIcon className="w-4 h-4 text-[#287863]" />
                  <span>{creatorSaveMsg}</span>
                </div>
              )}

              {creatorTab === 'quotas' && (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-[#FFF9F2] border border-[#EDD8C7] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#6B4E3D]">
                    <span>
                      รวมสิทธิ์คงเหลือในคลังทั้งหมด{' '}
                      <strong className="text-[#C84B59]">
                        {bankSummary.totalBankedAvailableDraws} สิทธิ์
                      </strong>{' '}
                      (ดาวบนต้นไม้ {bankSummary.totalEventQuotaStars} ดวง)
                    </span>
                    <button
                      type="button"
                      disabled={creatorSaving}
                      onClick={() => void handleCreatorResetBanks()}
                      className="min-h-[36px] px-3 rounded-xl bg-white hover:bg-[#FFF2F4] border border-[#F2CFD6] text-[#B93849] font-bold flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>รีเซ็ตคลังสิทธิ์เริ่มเดือนใหม่ (0)</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {bankSummary.items.map((kid) => (
                      <div
                        key={kid.userId}
                        className="rounded-2xl border border-[#EDD8C7] bg-white p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                      >
                        <div>
                          <p className="text-sm font-bold text-[#4A2E20]">
                            {getKidEmoji(kid.userId)} น้อง{kid.nickname}{' '}
                            <span className="text-xs font-normal text-[#7C5C4C]">
                              (PIN {kid.userId})
                            </span>
                          </p>
                          <p className="text-xs text-[#7C5C4C]">
                            สัปดาห์ปลอดบทลงโทษ: +{kid.earnedWeeklyDraws} ·
                            ผู้สร้างปรับ:{' '}
                            <strong className="text-[#B45309]">
                              {kid.manualBonusDraws >= 0
                                ? `+${kid.manualBonusDraws}`
                                : kid.manualBonusDraws}
                            </strong>{' '}
                            · ใช้ไปแล้ว {kid.usedDraws} ครั้ง
                          </p>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void handleCreatorAdjustKidBank(kid, -1)
                            }
                            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#FFF2F4] hover:bg-[#FCE1E8] border border-[#F2CFD6] text-[#C84B59] flex items-center justify-center cursor-pointer"
                            title="ลดสิทธิ์ในคลัง -1"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <span className="w-20 text-center text-sm font-extrabold text-[#4A2E20] tabular-nums">
                            {kid.bankedAvailableDraws} สิทธิ์
                          </span>
                          <button
                            type="button"
                            onClick={() =>
                              void handleCreatorAdjustKidBank(kid, 1)
                            }
                            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#EEF9F4] hover:bg-[#D8F2E8] border border-[#B6E4D4] text-[#287863] flex items-center justify-center cursor-pointer"
                            title="เพิ่มสิทธิ์ในคลัง +1"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {creatorTab === 'prizes' && (
                <div className="space-y-4">
                  <div className="rounded-2xl bg-[#FFF9F2] border border-[#EDD8C7] p-3 space-y-2.5">
                    <p className="text-xs font-bold text-[#4A2E20]">
                      เพิ่มของรางวัลใหม่เข้าคลัง:
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={newPrizeEmoji}
                        onChange={(e) => setNewPrizeEmoji(e.target.value)}
                        maxLength={4}
                        placeholder="🎁"
                        className="w-16 min-h-[40px] text-center rounded-xl bg-white border border-[#E6D0BE] text-lg"
                      />
                      <input
                        type="text"
                        value={newPrizeTitle}
                        onChange={(e) => setNewPrizeTitle(e.target.value)}
                        placeholder="ชื่อรางวัล เช่น คูปองไอศกรีม 1 ถ้วย"
                        className="flex-1 min-h-[40px] px-3 rounded-xl bg-white border border-[#E6D0BE] text-sm text-[#4A2E20]"
                      />
                      <input
                        type="number"
                        min={1}
                        max={100}
                        value={newPrizeWeight}
                        onChange={(e) =>
                          setNewPrizeWeight(Number(e.target.value) || 10)
                        }
                        title="น้ำหนักสุ่ม"
                        className="w-20 min-h-[40px] px-2 rounded-xl bg-white border border-[#E6D0BE] text-sm text-center tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={handleAddDraftPrize}
                        className="min-h-[40px] px-4 rounded-xl bg-[#4EA58D] hover:bg-[#3B8F78] text-white text-xs font-bold cursor-pointer"
                      >
                        + เพิ่ม
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {draftPrizes.map((prize, idx) => (
                      <div
                        key={prize.id}
                        className="rounded-2xl border border-[#EDD8C7] p-2.5 flex flex-wrap items-center gap-2"
                      >
                        <input
                          type="text"
                          value={prize.emoji}
                          onChange={(e) =>
                            setDraftPrizes((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, emoji: e.target.value } : p
                              )
                            )
                          }
                          maxLength={4}
                          className="w-12 min-h-[38px] text-center rounded-xl bg-[#FFFDF9] border border-[#E6D0BE]"
                        />
                        <input
                          type="text"
                          value={prize.title}
                          onChange={(e) =>
                            setDraftPrizes((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, title: e.target.value } : p
                              )
                            )
                          }
                          className="flex-1 min-w-[180px] min-h-[38px] px-3 rounded-xl bg-[#FFFDF9] border border-[#E6D0BE] text-sm"
                        />
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={prize.weight}
                          onChange={(e) =>
                            setDraftPrizes((prev) =>
                              prev.map((p, i) =>
                                i === idx
                                  ? {
                                      ...p,
                                      weight: Number(e.target.value) || 1,
                                    }
                                  : p
                              )
                            )
                          }
                          className="w-16 min-h-[38px] text-center rounded-xl bg-[#FFFDF9] border border-[#E6D0BE] text-xs tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraftPrizes((prev) =>
                              prev.map((p, i) =>
                                i === idx ? { ...p, enabled: !p.enabled } : p
                              )
                            )
                          }
                          className={`min-h-[38px] px-2.5 rounded-xl text-xs font-bold cursor-pointer ${
                            prize.enabled
                              ? 'bg-[#D8F2E8] text-[#287863]'
                              : 'bg-[#F2EDE8] text-[#7C5C4C]'
                          }`}
                        >
                          {prize.enabled ? 'เปิดใช้' : 'ปิดไว้'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftPrizes((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="min-h-[38px] px-2.5 rounded-xl bg-[#FFF2F4] text-[#C84B59] cursor-pointer"
                          title="ลบรางวัล"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={creatorSaving}
                    onClick={() => void handleCreatorSaveSettings()}
                    className="w-full min-h-[44px] rounded-xl bg-[#D65A69] hover:bg-[#C24A59] text-white text-sm font-bold cursor-pointer"
                  >
                    {creatorSaving ? 'กำลังบันทึก...' : 'บันทึกคลังรางวัลลง Firebase'}
                  </button>
                </div>
              )}

              {creatorTab === 'schedule' && (
                <div className="space-y-4">
                  <div className="rounded-2xl border border-[#EDD8C7] bg-[#FFFDF9] p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-[#D65A69]" />
                      <h4 className="text-sm font-bold text-[#4A2E20]">
                        กำหนดวันเปิดรอบสอยดาวประจำเดือน & เวลาเล่น
                      </h4>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="space-y-1 text-xs font-semibold text-[#7C5C4C]">
                        <span>วันที่เปิดรอบประจำเดือน</span>
                        <input
                          type="date"
                          value={draftMonthlyOpenDate}
                          onChange={(e) =>
                            setDraftMonthlyOpenDate(e.target.value)
                          }
                          className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#E6D0BE] text-sm text-[#4A2E20]"
                        />
                      </label>
                      <label className="space-y-1 text-xs font-semibold text-[#7C5C4C]">
                        <span>เวลาเปิด</span>
                        <input
                          type="time"
                          value={draftStartTime}
                          onChange={(e) => setDraftStartTime(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#E6D0BE] text-sm text-[#4A2E20]"
                        />
                      </label>
                      <label className="space-y-1 text-xs font-semibold text-[#7C5C4C]">
                        <span>เวลาปิด</span>
                        <input
                          type="time"
                          value={draftEndTime}
                          onChange={(e) => setDraftEndTime(e.target.value)}
                          className="w-full min-h-[40px] px-3 rounded-xl bg-white border border-[#E6D0BE] text-sm text-[#4A2E20]"
                        />
                      </label>
                    </div>
                    <label className="flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-[#4A2E20] cursor-pointer pt-1">
                      <input
                        type="checkbox"
                        checked={draftForceOpen}
                        onChange={(e) => setDraftForceOpen(e.target.checked)}
                        className="w-4 h-4 accent-[#D65A69]"
                      />
                      <span>
                        เปิดต้นไม้ให้สอยดาวชั่วคราว (สำหรับทดสอบนอกวันที่กำหนด)
                      </span>
                    </label>
                    <button
                      type="button"
                      disabled={creatorSaving}
                      onClick={() => void handleCreatorSaveSettings()}
                      className="min-h-[42px] px-5 rounded-xl bg-[#D65A69] hover:bg-[#C24A59] text-white text-xs font-bold cursor-pointer"
                    >
                      {creatorSaving
                        ? 'กำลังบันทึก...'
                        : 'บันทึกวันเปิดรอบประจำเดือน'}
                    </button>
                  </div>

                  <div className="rounded-2xl border-2 border-[#EAB865] bg-[#FFFBF2] p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Printer className="w-5 h-5 text-[#B45309]" />
                      <h4 className="text-sm font-bold text-[#4A2E20]">
                        พิมพ์ป้าย QR สอยดาวประจำเดือน (ขนาด A4)
                      </h4>
                    </div>
                    <p className="text-xs text-[#7C5C4C]">
                      ลิงก์ตรงสำหรับสแกนดูคลังสิทธิ์และเล่นสอยดาวในวันเปิดรอบ:
                    </p>
                    {qrPreviewDataUrl && (
                      <div className="flex justify-center py-1">
                        <div className="w-40 h-40 p-2 rounded-2xl bg-white border border-[#E6D0BE] shadow-2xs">
                          <img
                            src={qrPreviewDataUrl}
                            alt="ตัวอย่าง QR Code สอยดาว BARNHEM"
                            className="w-full h-full object-contain"
                          />
                        </div>
                      </div>
                    )}
                    <div className="flex items-center gap-2 bg-white border border-[#E6D0BE] rounded-xl px-3 py-2">
                      <code className="flex-1 text-xs font-mono text-[#4A2E20] truncate">
                        {STAR_GAME_DEEP_LINK_URL}
                      </code>
                      <button
                        type="button"
                        onClick={() => void handleCopyDeepLink()}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[#FFF3E8] text-xs font-bold text-[#4A2E20] flex items-center gap-1 cursor-pointer"
                      >
                        {copiedDeepLink ? (
                          <Check className="w-3.5 h-3.5 text-[#287863]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedDeepLink ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                      </button>
                    </div>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <button
                        type="button"
                        disabled={qrExportBusy !== null}
                        onClick={() => void handleExportQr('pdf')}
                        className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#4A2E20] hover:bg-[#382116] text-white text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-[#FBE29D]" />
                        <span>
                          {qrExportBusy === 'pdf'
                            ? 'กำลังสร้างไฟล์ PDF...'
                            : 'พิมพ์ป้าย QR สอยดาว A4 (PDF)'}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={qrExportBusy !== null}
                        onClick={() => void handleExportQr('png')}
                        className="flex-1 min-h-[44px] px-4 rounded-xl bg-white hover:bg-[#FFF3E8] border border-[#E6D0BE] text-[#4A2E20] text-xs font-bold flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Download className="w-4 h-4 text-[#D98A36]" />
                        <span>
                          {qrExportBusy === 'png'
                            ? 'กำลังสร้างภาพ PNG...'
                            : 'ดาวน์โหลดป้าย QR A4 (PNG)'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {creatorTab === 'coupons' && (
                <div className="space-y-2.5">
                  {coupons.length === 0 ? (
                    <p className="text-sm text-[#7C5C4C] text-center py-6">
                      ยังไม่มีคูปองที่เด็กสอยได้
                    </p>
                  ) : (
                    coupons.map((c) => {
                      const isAvailable = c.status === 'available';
                      return (
                        <div
                          key={c.id}
                          className="rounded-2xl border border-[#EDD8C7] p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-3">
                            <span className="text-2xl">{c.prizeEmoji}</span>
                            <div>
                              <p className="text-sm font-bold text-[#4A2E20]">
                                น้อง{c.nickname} · {c.prizeTitle}
                              </p>
                              <p className="text-xs text-[#7C5C4C]">
                                ดาวที่ {c.starNumber} · รอบ{' '}
                                {formatThaiShortDate(c.roundKey)} ·{' '}
                                {isAvailable ? 'ยังไม่ใช้' : 'ตัดสิทธิ์แล้ว'}
                              </p>
                            </div>
                          </div>
                          {isAvailable ? (
                            <button
                              type="button"
                              onClick={() =>
                                void redeemStarCouponAsCreator({
                                  couponId: c.id,
                                  creatorPin: verifiedCreatorPin,
                                })
                              }
                              className="min-h-[38px] px-3.5 rounded-xl bg-[#D65A69] hover:bg-[#C24A59] text-white text-xs font-bold cursor-pointer"
                            >
                              ยืนยันตัดคูปอง (ผู้สร้าง)
                            </button>
                          ) : (
                            <span className="text-xs font-bold text-[#287863]">
                              ✓ ตัดสิทธิ์แล้ว
                            </span>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
