import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ClipboardList,
  FolderOpen,
  Lock,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  clearAllSupplyRequests,
  deleteSupplyRequest,
  fetchUserSupplyRequests,
  submitSupplyRequest,
  subscribeAllSupplies,
  subscribeUserSupplyRequests,
} from '../firebase';
import {
  BarnhemUser,
  SUPPLY_CATEGORIES,
  SupplyRequestRecord,
  SystemConfig,
  formatKidDisplayName,
  isManagerUser,
} from '../types';
import { compressImageFile, formatThaiDateTime } from '../utils/imageCompress';
import { BearAlertBox, BearAvatar, BearPawIcon } from './BearIcons';
import { CameraCapture } from './CameraCapture';
import { ConfirmActionModal, ConfirmActionState } from './ConfirmActionModal';

interface ShoppingPageProps {
  user: BarnhemUser;
  systemConfig: SystemConfig;
  onSuccess: (message: string) => void;
}

type ShoppingTab = 'form' | 'history';

function getSupplyStatusLabel(status: SupplyRequestRecord['status']): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'approved':
      return {
        label: 'อนุมัติแล้ว',
        className: 'bg-[#E3F3EE] text-[#1F5A4F] border-[#A7DACD]',
      };
    case 'purchased':
      return {
        label: 'ซื้อเรียบร้อย',
        className: 'bg-[#DBEEFC] text-[#2E6FA3] border-[#A9D4F5]',
      };
    default:
      return {
        label: 'รอดำเนินการ',
        className: 'bg-[#FFF3E8] text-[#8F6814] border-[#EAD5C3]',
      };
  }
}

export function ShoppingPage({
  user,
  systemConfig,
  onSuccess,
}: ShoppingPageProps) {
  const isMasterAdmin = Boolean(user.isMasterAdmin || user.pin === '1942');
  const isManager = !isMasterAdmin && isManagerUser(user);
  const canManage = isMasterAdmin || isManager;
  const isAllowedKid = user.role === 'kid' || canManage;

  const [activeTab, setActiveTab] = useState<ShoppingTab>(() =>
    canManage && user.role !== 'kid' ? 'history' : 'form'
  );

  const [category, setCategory] = useState<string>(SUPPLY_CATEGORIES[0]);
  const [itemName, setItemName] = useState('');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [note, setNote] = useState('');
  const [receiptImage, setReceiptImage] = useState('');
  const [showLiveCamera, setShowLiveCamera] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

  // History tab state
  const [historyList, setHistoryList] = useState<SupplyRequestRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState('');

  const rearCameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const items = await fetchUserSupplyRequests(
        canManage ? { ...user, isMasterAdmin: true } : user
      );
      setHistoryList(items);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดประวัติรายการได้'
      );
    } finally {
      setLoadingHistory(false);
    }
  }, [canManage, user]);

  useEffect(() => {
    if (activeTab !== 'history') return;
    setLoadingHistory(true);
    const onErr = (err: Error) => {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถโหลดประวัติรายการได้'
      );
      setLoadingHistory(false);
    };
    const unsubscribe = canManage
      ? subscribeAllSupplies(
          100,
          (items) => {
            setHistoryList(items);
            setLoadingHistory(false);
          },
          onErr
        )
      : subscribeUserSupplyRequests(
          user.pin,
          (items) => {
            setHistoryList(items);
            setLoadingHistory(false);
          },
          onErr
        );
    return unsubscribe;
  }, [activeTab, canManage, user.pin]);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setErrorMsg('');
    try {
      const compressed = await compressImageFile(file, {
        maxDimension: 800,
        quality: 0.75,
      });
      setReceiptImage(compressed);
      setShowLiveCamera(false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถอัปโหลดรูปภาพได้'
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const activeRequesterLabel =
    user.role === 'kid'
      ? formatKidDisplayName(user.nickname, user)
      : user.nickname;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!isAllowedKid) {
      setErrorMsg('เมนูเบิกรายการซื้อของใช้สำหรับน้องๆ (เด็ก) เท่านั้น');
      return;
    }

    if (!itemName.trim()) {
      setErrorMsg('กรุณากรอกรายการที่ต้องการเบิกซื้อ');
      return;
    }
    const priceNum = Number(estimatedPrice || 0);
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setErrorMsg('กรุณากรอกจำนวนเงิน (บาท) ให้ถูกต้อง');
      return;
    }

    setSubmitting(true);
    try {
      await submitSupplyRequest({
        user,
        requesterNickname: activeRequesterLabel,
        category,
        itemName,
        quantity: 1,
        unit: 'รายการ',
        estimatedPrice: priceNum,
        receiptImage,
        note,
      });
      onSuccess(`ส่งรายการเบิกซื้อ "${itemName.trim()}" เรียบร้อยแล้ว!`);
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

  const runConfirmedAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    setErrorMsg('');
    try {
      await confirmAction.onConfirm();
      setConfirmAction(null);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'ไม่สามารถลบ/รีเซ็ตข้อมูลได้'
      );
    } finally {
      setConfirmBusy(false);
    }
  };

  const requestDeleteSupply = (row: SupplyRequestRecord) => {
    setConfirmAction({
      title: 'ยืนยันลบรายการเบิกของใช้',
      description: `ต้องการลบรายการ "${row.itemName}" ของ ${formatKidDisplayName(
        row.nickname,
        row.userId
      )} ออกจากระบบใช่หรือไม่?`,
      confirmLabel: 'ยืนยันลบข้อมูลจริงๆ',
      onConfirm: async () => {
        await deleteSupplyRequest(row.id);
        setHistoryList((prev) => prev.filter((item) => item.id !== row.id));
        setStatusMsg(`ลบรายการ "${row.itemName}" เรียบร้อยแล้ว`);
      },
    });
  };

  const requestClearAllSupplies = () => {
    setConfirmAction({
      title: 'ยืนยันล้างประวัติเบิกของใช้ทั้งหมด',
      description: `ต้องการลบประวัติเบิกซื้อของใช้ทั้งหมด (${historyList.length} รายการ) เพื่อรีเซ็ตใหม่ทั้งหมดใช่หรือไม่?`,
      confirmLabel: 'ยืนยันล้างข้อมูลทั้งหมด',
      onConfirm: async () => {
        const count = await clearAllSupplyRequests();
        setHistoryList([]);
        setStatusMsg(`ล้างประวัติเบิกของใช้ทั้งหมด (${count} รายการ) เรียบร้อยแล้ว`);
      },
    });
  };

  if (!isAllowedKid) {
    return (
      <main className="max-w-xl mx-auto px-3.5 sm:px-4 py-5 pb-safe text-[#5C3A21]">
        <div className="rounded-3xl bg-[#FFFDFD] border-2 border-[#F2C4D0] p-6 text-center space-y-3 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#FCE1E8] text-[#BD4665] flex items-center justify-center">
            <Lock className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-bold text-[#5C3A21] font-display">
            เมนูนี้สำหรับน้องๆ (เด็ก) เท่านั้น
          </h1>
          <p className="text-sm text-[#7C5C4C]">
            การเบิกรายการซื้อของใช้เปิดให้กรอกเฉพาะรหัส PIN ของน้องๆ ครับ
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-xl mx-auto px-3.5 sm:px-4 py-5 pb-safe text-[#5C3A21]">
      <div className="rounded-3xl bg-[#FFFDFD] border-2 border-[#F2C4D0] p-4 sm:p-6 shadow-sm space-y-5">
        {/* Header & Auto-Locked Requester */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#F6D9E1]">
          <div className="flex items-center gap-3 min-w-0">
            <BearAvatar className="w-12 h-12 shrink-0" />
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 rounded-xl bg-[#FCE1E8] border border-[#F2C4D0] px-2.5 py-0.5 text-xs font-bold text-[#5C3A21]">
                <UserCheck className="w-3.5 h-3.5 text-[#BD4665]" />
                <span>ผู้เบิก: {activeRequesterLabel}</span>
              </div>
              <h1 className="mt-1 text-xl font-bold text-[#5C3A21] font-display">
                เบิกรายการซื้อของใช้
              </h1>
            </div>
          </div>

          {/* 2-Tab Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-2xl bg-[#FCEBF0] border border-[#F2CAD4] shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('form')}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === 'form'
                  ? 'bg-white text-[#5C3A21] shadow-xs'
                  : 'text-[#8C5B69] hover:text-[#5C3A21]'
              }`}
            >
              แบบฟอร์มเบิกซื้อของ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap ${
                activeTab === 'history'
                  ? 'bg-white text-[#5C3A21] shadow-xs'
                  : 'text-[#8C5B69] hover:text-[#5C3A21]'
              }`}
            >
              ประวัติรายการที่บันทึก
            </button>
          </div>
        </div>

        {activeTab === 'form' ? (
          !systemConfig.enableShopping ? (
            <div className="py-6 text-center space-y-3">
              <div className="w-14 h-14 mx-auto rounded-full bg-[#FCE1E8] text-[#BD4665] flex items-center justify-center">
                <Lock className="w-7 h-7" />
              </div>
              <h2 className="text-lg font-bold text-[#5C3A21] font-display">
                เมนูเบิกซื้อของใช้ถูกปิดชั่วคราว
              </h2>
              <p className="text-sm text-[#7C5C4C]">
                พี่เลี้ยงได้ปิดปุ่มคำสั่งนี้ไว้ชั่วคราว สามารถเปิดใช้งานใหม่ได้ในหน้าตั้งค่าครับ
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {errorMsg && (
                <BearAlertBox variant="error">
                  <p className="font-semibold">{errorMsg}</p>
                </BearAlertBox>
              )}

              {/* 5 Category Buttons */}
              <div>
                <span className="block text-sm font-bold text-[#5C3A21] mb-2">
                  เลือกหมวดหมู่รายการ
                </span>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {SUPPLY_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`min-h-[46px] rounded-2xl border-2 px-3 py-2 text-xs sm:text-sm font-bold transition-all text-center leading-tight ${
                        category === cat
                          ? 'bg-[#FCE1E8] border-[#E27A94] text-[#5C3A21] shadow-xs'
                          : 'bg-[#FFF8FA] border-[#F2CAD4] text-[#7C5C4C] hover:border-[#E27A94]/60'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {/* Item Name */}
              <div>
                <label
                  htmlFor="supply-item"
                  className="block text-sm font-bold text-[#5C3A21] mb-1.5"
                >
                  รายการเบิกซื้อของ
                </label>
                <input
                  id="supply-item"
                  type="text"
                  maxLength={120}
                  value={itemName}
                  onChange={(e) => setItemName(e.target.value)}
                  placeholder="เช่น สมุดวาดเขียน, ยาสีฟัน, ยาแก้ปวด"
                  className="w-full min-h-[48px] rounded-2xl bg-[#FFF8FA] border-2 border-[#F2CAD4] px-4 py-2.5 text-sm text-[#5C3A21] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#E27A94]"
                  required
                />
              </div>

              {/* Amount (Baht) */}
              <div>
                <label
                  htmlFor="supply-price"
                  className="block text-sm font-bold text-[#5C3A21] mb-1.5"
                >
                  จำนวนเงิน (บาท)
                </label>
                <input
                  id="supply-price"
                  type="number"
                  min="0"
                  step="any"
                  value={estimatedPrice}
                  onChange={(e) => setEstimatedPrice(e.target.value)}
                  placeholder="เช่น 150"
                  className="w-full min-h-[48px] rounded-2xl bg-[#FFF8FA] border-2 border-[#F2CAD4] px-4 py-2.5 text-base font-bold text-[#5C3A21] tabular-nums placeholder:font-normal placeholder:text-sm placeholder:text-[#A98D7B] focus:outline-none focus:border-[#E27A94]"
                  required
                />
              </div>

              {/* Additional Details / Store */}
              <div>
                <label
                  htmlFor="supply-note"
                  className="block text-sm font-bold text-[#5C3A21] mb-1.5"
                >
                  รายละเอียดเพิ่มเติม / ร้านค้า
                </label>
                <textarea
                  id="supply-note"
                  rows={2}
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="เช่น ซื้อที่ร้านสหกรณ์โรงเรียน หรือสเปคที่ต้องการ"
                  className="w-full rounded-2xl bg-[#FFF8FA] border-2 border-[#F2CAD4] px-4 py-2.5 text-sm text-[#5C3A21] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#E27A94]"
                />
              </div>

              {/* Photo / Receipt Attachment with Dual Options */}
              <div className="space-y-2.5">
                <span className="block text-sm font-bold text-[#5C3A21]">
                  แนบภาพประกอบ / ใบเสร็จ (ย่อรูปอัตโนมัติ)
                </span>

                {receiptImage ? (
                  <div className="relative overflow-hidden rounded-2xl border-2 border-[#F2C4D0] bg-[#FFF8FA]">
                    <img
                      src={receiptImage}
                      alt="รูปภาพประกอบหรือใบเสร็จ"
                      className="w-full max-h-64 object-cover block"
                    />
                    <button
                      type="button"
                      onClick={() => setReceiptImage('')}
                      className="absolute top-2.5 right-2.5 min-h-[38px] px-3 py-1.5 rounded-xl bg-white/95 text-[#8F2835] border border-[#F2C4D0] text-xs font-bold shadow-sm flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>ลบรูป</span>
                    </button>
                  </div>
                ) : showLiveCamera ? (
                  <div className="rounded-2xl bg-[#FFF5F8] border-2 border-[#F2CAD4] p-3 space-y-2">
                    <CameraCapture
                      deviceMode="android"
                      photoDataUrl={receiptImage}
                      onCapture={(url) => {
                        setReceiptImage(url);
                        setShowLiveCamera(false);
                      }}
                      label="กล้องหลังสำหรับถ่ายใบเสร็จ / สินค้า"
                      maxDimension={800}
                      quality={0.75}
                    />
                    <button
                      type="button"
                      onClick={() => setShowLiveCamera(false)}
                      className="w-full min-h-[38px] rounded-xl bg-white border border-[#F2CAD4] text-xs font-bold text-[#7C5C4C]"
                    >
                      ปิดกล้องสด
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => rearCameraInputRef.current?.click()}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        setShowLiveCamera(true);
                      }}
                      className="min-h-[50px] rounded-2xl bg-[#FCE1E8] border-2 border-[#E27A94] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#5C3A21] flex items-center justify-center gap-2 hover:bg-[#FAD2DC] active:scale-[0.98] transition-all"
                    >
                      <Camera className="w-4 h-4 text-[#BD4665] shrink-0" />
                      <span>ถ่ายรูปด้วยกล้อง (กล้องหลัง)</span>
                    </button>

                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => galleryInputRef.current?.click()}
                      className="min-h-[50px] rounded-2xl bg-[#FFF8FA] border-2 border-[#F2CAD4] px-3.5 py-2.5 text-xs sm:text-sm font-bold text-[#5C3A21] flex items-center justify-center gap-2 hover:bg-[#FCEBF0] active:scale-[0.98] transition-all"
                    >
                      <FolderOpen className="w-4 h-4 text-[#BD4665] shrink-0" />
                      <span>
                        {uploading ? 'กำลังย่อรูป...' : 'เลือกรูปจากเครื่อง'}
                      </span>
                    </button>
                  </div>
                )}

                {!receiptImage && !showLiveCamera && (
                  <button
                    type="button"
                    onClick={() => setShowLiveCamera(true)}
                    className="w-full text-center text-xs font-semibold text-[#8C5B69] hover:text-[#5C3A21] underline underline-offset-2"
                  >
                    หรือเปิดกล้องสดในหน้าจอ (WebRTC)
                  </button>
                )}

                <input
                  ref={rearCameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
                <input
                  ref={galleryInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || uploading}
                className="w-full min-h-[54px] rounded-2xl bg-[#E27A94] text-white font-bold text-base px-6 py-3.5 flex items-center justify-center gap-2 shadow-sm hover:bg-[#CD657F] active:scale-[0.98] transition-all disabled:opacity-60"
              >
                <BearPawIcon className="w-5 h-5" />
                <span>
                  {submitting ? 'กำลังส่งคำขอ...' : 'บันทึกรายการเบิกซื้อ'}
                </span>
                <ShoppingBag className="w-5 h-5" />
              </button>
            </form>
          )
        ) : (
          /* History Tab */
          <div className="space-y-3">
            {statusMsg && (
              <BearAlertBox variant="success">
                <p className="font-semibold text-xs">{statusMsg}</p>
              </BearAlertBox>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#5C3A21]">
                <ClipboardList className="w-4 h-4 text-[#BD4665]" />
                <span>รายการที่บันทึกไว้ ({historyList.length})</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {canManage && historyList.length > 0 && (
                  <button
                    type="button"
                    onClick={requestClearAllSupplies}
                    className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-xs font-bold text-[#8F2835] inline-flex items-center gap-1.5 hover:bg-[#FAD6DC]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>ล้างประวัติทั้งหมด</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void loadHistory()}
                  disabled={loadingHistory}
                  className="min-h-[36px] px-3 py-1 rounded-xl bg-[#FCEBF0] border border-[#F2CAD4] text-xs font-bold text-[#5C3A21] inline-flex items-center gap-1.5"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${loadingHistory ? 'animate-spin' : ''}`}
                  />
                  <span>รีเฟรช</span>
                </button>
              </div>
            </div>

            {loadingHistory ? (
              <p className="py-10 text-center text-sm text-[#7C5C4C]">
                กำลังโหลดประวัติการเบิกซื้อ...
              </p>
            ) : historyList.length === 0 ? (
              <div className="rounded-2xl bg-[#FFF8FA] border border-[#F2CAD4] p-8 text-center text-sm text-[#7C5C4C]">
                ยังไม่มีประวัติการเบิกรายการซื้อของใช้
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[60vh] overflow-y-auto pr-1">
                {historyList.map((row) => {
                  const statusBadge = getSupplyStatusLabel(row.status);
                  return (
                    <div
                      key={row.id}
                      className="rounded-2xl bg-[#FFF8FA] border border-[#F2CAD4] p-3.5 flex items-start gap-3"
                    >
                      {row.receiptImage && (
                        <button
                          type="button"
                          onClick={() => setPreviewPhoto(row.receiptImage)}
                          className="w-14 h-14 rounded-xl overflow-hidden border border-[#F2C4D0] shrink-0"
                        >
                          <img
                            src={row.receiptImage}
                            alt={row.itemName}
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="font-bold text-sm text-[#5C3A21]">
                            {row.itemName}
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span
                              className={`px-2 py-0.5 rounded-lg border text-[11px] font-bold ${statusBadge.className}`}
                            >
                              {statusBadge.label}
                            </span>
                            {canManage && (
                              <button
                                type="button"
                                onClick={() => requestDeleteSupply(row)}
                                aria-label="ลบรายการเบิกของใช้"
                                className="p-1.5 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-[#8F2835] hover:bg-[#FAD6DC]"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-xs text-[#8C5B69] font-semibold">
                          {row.category || 'ค่าของใช้ส่วนตัว'} ·{' '}
                          <span className="text-[#5C3A21] font-bold tabular-nums">
                            {row.estimatedPrice.toLocaleString('th-TH')} บาท
                          </span>
                        </div>
                        {row.note && (
                          <p className="text-xs text-[#7C5C4C]">{row.note}</p>
                        )}
                        <div className="text-[11px] text-[#9A7A68]">
                          ผู้เบิก: {formatKidDisplayName(row.nickname, row.userId)}{' '}
                          · {formatThaiDateTime(row.createdAt)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Receipt Preview Modal */}
      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-[#5C3A21]/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto('')}
        >
          <div
            className="relative max-w-lg w-full bg-white rounded-3xl p-3 border-2 border-[#F2C4D0] shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewPhoto('')}
              aria-label="ปิดภาพ"
              className="absolute top-4 right-4 w-9 h-9 rounded-full bg-white/95 text-[#5C3A21] border border-[#F2CAD4] flex items-center justify-center shadow-xs"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewPhoto}
              alt="ภาพใบเสร็จขยาย"
              className="w-full max-h-[75vh] object-contain rounded-2xl"
            />
          </div>
        </div>
      )}

      <ConfirmActionModal
        action={confirmAction}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmAction(null);
        }}
        onConfirm={() => void runConfirmedAction()}
      />
    </main>
  );
}
