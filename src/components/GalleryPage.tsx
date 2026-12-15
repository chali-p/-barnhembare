import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  Check,
  Delete,
  FolderOpen,
  FolderPlus,
  Heart,
  Image as ImageIcon,
  Lock,
  LogOut,
  MessageCircleHeart,
  Pencil,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  addGalleryComment,
  createGalleryCategory,
  createGalleryItem,
  deleteGalleryCategory,
  deleteGalleryItem,
  getUserByPin,
  likeGalleryItem,
  subscribeGalleryCategories,
  subscribeGalleryItems,
  updateGalleryCategory,
  updateGalleryItem,
} from '../firebase';
import {
  BUILT_IN_KIDS,
  BarnhemUser,
  DeviceMode,
  GalleryCategory,
  GalleryItem,
  formatKidDisplayName,
} from '../types';
import {
  compressImageToJpegBlob,
  getTodayDateInput,
} from '../utils/imageCompress';
import { BearAlertBox, BearAvatar } from './BearIcons';
import { CameraCapture } from './CameraCapture';
import { ConfirmActionModal, ConfirmActionState } from './ConfirmActionModal';

interface GalleryPageProps {
  deviceMode: DeviceMode;
}

const LIKED_STORAGE_KEY = 'barnh_gallery_liked_ids';

function loadLikedItemIds(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw = window.localStorage.getItem(LIKED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // Ignore storage read errors
  }
  return new Set();
}

function saveLikedItemIds(ids: Set<string>): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      LIKED_STORAGE_KEY,
      JSON.stringify(Array.from(ids))
    );
  } catch {
    // Ignore storage quota errors
  }
}

function formatDateDDMMYYYY(rawDate?: string): string {
  if (!rawDate) return '-';
  const match = rawDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return rawDate;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

export function GalleryPage({ deviceMode }: GalleryPageProps) {
  const [categories, setCategories] = useState<GalleryCategory[]>([]);
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');

  // Visitor interaction state
  const [likedIds, setLikedIds] = useState<Set<string>>(loadLikedItemIds);
  const [likingId, setLikingId] = useState<string>('');
  const [commentAuthor, setCommentAuthor] = useState<Record<string, string>>({});
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [submittingCommentId, setSubmittingCommentId] = useState<string>('');
  const [expandedCommentIds, setExpandedCommentIds] = useState<Set<string>>(
    () => new Set()
  );
  const [commentErrorMap, setCommentErrorMap] = useState<Record<string, string>>(
    {}
  );

  // Lightbox
  const [lightboxItem, setLightboxItem] = useState<GalleryItem | null>(null);

  // Admin PIN state
  const [adminUser, setAdminUser] = useState<BarnhemUser | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinChecking, setPinChecking] = useState(false);
  const [pinError, setPinError] = useState('');

  // Admin: Add / Edit Item modal
  const [itemModalOpen, setItemModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<GalleryItem | null>(null);
  const [formCategoryId, setFormCategoryId] = useState('');
  const [formTitle, setFormTitle] = useState('');
  const [formKidsNames, setFormKidsNames] = useState('');
  const [formActivityDate, setFormActivityDate] = useState(getTodayDateInput);
  const [formDescription, setFormDescription] = useState('');
  const [uploadMethod, setUploadMethod] = useState<'file' | 'camera'>('file');
  const [compressedBlob, setCompressedBlob] = useState<Blob | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState('');
  const [compressedSizeKb, setCompressedSizeKb] = useState<number>(0);
  const [compressingImage, setCompressingImage] = useState(false);
  const [savingItem, setSavingItem] = useState(false);
  const [itemFormError, setItemFormError] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Admin: Manage Categories modal
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');
  const [savingCategory, setSavingCategory] = useState(false);
  const [categoryFormError, setCategoryFormError] = useState('');

  // Shared Delete Confirm Modal
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(
    null
  );
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [adminToast, setAdminToast] = useState('');

  useEffect(() => {
    let catsLoaded = false;
    let itemsLoaded = false;
    const checkDone = () => {
      if (catsLoaded && itemsLoaded) {
        setLoading(false);
      }
    };

    const unsubCats = subscribeGalleryCategories(
      (list) => {
        setCategories(list);
        catsLoaded = true;
        checkDone();
      },
      (err) => {
        setSyncError(err.message || 'ไม่สามารถโหลดหัวข้อกิจกรรมได้');
        catsLoaded = true;
        checkDone();
      }
    );

    const unsubItems = subscribeGalleryItems(
      (list) => {
        setItems(list);
        itemsLoaded = true;
        checkDone();
      },
      (err) => {
        setSyncError(err.message || 'ไม่สามารถโหลดรายการผลงานและกิจกรรมได้');
        itemsLoaded = true;
        checkDone();
      }
    );

    return () => {
      unsubCats();
      unsubItems();
    };
  }, []);

  useEffect(() => {
    if (!adminToast) return;
    const timer = setTimeout(() => setAdminToast(''), 3200);
    return () => clearTimeout(timer);
  }, [adminToast]);

  useEffect(() => {
    if (
      selectedCategoryId !== 'all' &&
      categories.length > 0 &&
      !categories.some((c) => c.id === selectedCategoryId)
    ) {
      setSelectedCategoryId('all');
    }
  }, [categories, selectedCategoryId]);

  const filteredItems = useMemo(() => {
    if (selectedCategoryId === 'all') return items;
    return items.filter((item) => item.categoryId === selectedCategoryId);
  }, [items, selectedCategoryId]);

  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const it of items) {
      map[it.categoryId] = (map[it.categoryId] || 0) + 1;
    }
    return map;
  }, [items]);

  // --- Visitor Actions ---
  const handleLikeItem = async (item: GalleryItem) => {
    if (likedIds.has(item.id) || likingId === item.id) return;
    setLikingId(item.id);
    const nextLiked = new Set(likedIds);
    nextLiked.add(item.id);
    setLikedIds(nextLiked);
    saveLikedItemIds(nextLiked);

    try {
      await likeGalleryItem(item.id);
    } catch {
      // Revert optimistic like on failure
      const reverted = new Set(likedIds);
      reverted.delete(item.id);
      setLikedIds(reverted);
      saveLikedItemIds(reverted);
    } finally {
      setLikingId('');
    }
  };

  const handleSubmitComment = async (
    e: React.FormEvent,
    itemId: string
  ) => {
    e.preventDefault();
    const text = (commentDrafts[itemId] || '').trim();
    if (!text) {
      setCommentErrorMap((prev) => ({
        ...prev,
        [itemId]: 'กรุณาพิมพ์คำชื่นชมก่อนส่งค่ะ',
      }));
      return;
    }
    setSubmittingCommentId(itemId);
    setCommentErrorMap((prev) => ({ ...prev, [itemId]: '' }));
    try {
      await addGalleryComment({
        itemId,
        text,
        authorName: commentAuthor[itemId] || '',
      });
      setCommentDrafts((prev) => ({ ...prev, [itemId]: '' }));
      setExpandedCommentIds((prev) => new Set(prev).add(itemId));
    } catch (err) {
      setCommentErrorMap((prev) => ({
        ...prev,
        [itemId]:
          err instanceof Error
            ? err.message
            : 'ส่งคำชื่นชมไม่สำเร็จ กรุณาลองอีกครั้ง',
      }));
    } finally {
      setSubmittingCommentId('');
    }
  };

  const toggleExpandComments = (itemId: string) => {
    setExpandedCommentIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return next;
    });
  };

  // --- Admin PIN Unlock ---
  const verifyAdminPin = async (pinToVerify: string) => {
    if (pinChecking) return;
    setPinChecking(true);
    setPinError('');
    try {
      if (pinToVerify === '1942') {
        setAdminUser({
          userId: '1942',
          nickname: 'ผู้ดูแลระบบ',
          role: 'staff',
          pin: '1942',
          isMasterAdmin: true,
        });
        setPinModalOpen(false);
        setPinInput('');
        setAdminToast('เข้าสู่โหมดผู้ดูแลเรียบร้อยแล้ว');
        return;
      }
      const found = await getUserByPin(pinToVerify);
      if (!found || found.role !== 'staff') {
        setPinError('รหัส PIN ไม่ถูกต้อง หรือไม่ใช่รหัสทีมงานผู้ดูแลค่ะ');
        setPinInput('');
        return;
      }
      setAdminUser(found);
      setPinModalOpen(false);
      setPinInput('');
      setAdminToast(`เข้าสู่โหมดผู้ดูแลโดย ${found.nickname}`);
    } catch {
      setPinError('ไม่สามารถตรวจสอบรหัส PIN ได้ กรุณาลองอีกครั้ง');
      setPinInput('');
    } finally {
      setPinChecking(false);
    }
  };

  const handlePinDigit = (digit: string) => {
    if (pinChecking) return;
    const next = `${pinInput}${digit}`.slice(0, 4);
    setPinInput(next);
    setPinError('');
    if (next.length === 4) {
      void verifyAdminPin(next);
    }
  };

  const handlePinBackspace = () => {
    if (pinChecking) return;
    setPinInput((prev) => prev.slice(0, -1));
    setPinError('');
  };

  // --- Admin Item Modal Helpers ---
  const openAddItemModal = () => {
    setEditingItem(null);
    const defaultCat =
      selectedCategoryId !== 'all'
        ? selectedCategoryId
        : categories[0]?.id || 'cat_foundation';
    setFormCategoryId(defaultCat);
    setFormTitle('');
    setFormKidsNames('');
    setFormActivityDate(getTodayDateInput());
    setFormDescription('');
    setUploadMethod('file');
    setCompressedBlob(null);
    setImagePreviewUrl('');
    setCompressedSizeKb(0);
    setItemFormError('');
    setItemModalOpen(true);
  };

  const openEditItemModal = (item: GalleryItem) => {
    setEditingItem(item);
    setFormCategoryId(item.categoryId);
    setFormTitle(item.title);
    setFormKidsNames(item.kidsNames);
    setFormActivityDate(item.activityDate || getTodayDateInput());
    setFormDescription(item.description || '');
    setUploadMethod('file');
    setCompressedBlob(null);
    setImagePreviewUrl(item.imageUrl);
    setCompressedSizeKb(0);
    setItemFormError('');
    setItemModalOpen(true);
  };

  const handleToggleKidChip = (kidDisplayName: string) => {
    const existingTokens = formKidsNames
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (existingTokens.includes(kidDisplayName)) {
      setFormKidsNames(
        existingTokens.filter((t) => t !== kidDisplayName).join(', ')
      );
    } else {
      setFormKidsNames([...existingTokens, kidDisplayName].join(', '));
    }
  };

  const handleSelectImageFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressingImage(true);
    setItemFormError('');
    try {
      const { blob, previewDataUrl } = await compressImageToJpegBlob(file, {
        maxDimension: 1280,
        quality: 0.78,
        maxBytes: 350000,
      });
      setCompressedBlob(blob);
      setImagePreviewUrl(previewDataUrl);
      setCompressedSizeKb(Math.max(1, Math.round(blob.size / 1024)));
    } catch (err) {
      setItemFormError(
        err instanceof Error ? err.message : 'ไม่สามารถบีบอัดรูปภาพได้'
      );
    } finally {
      setCompressingImage(false);
      e.target.value = '';
    }
  };

  const handleCameraCaptured = async (dataUrl: string) => {
    if (!dataUrl) {
      setCompressedBlob(null);
      setImagePreviewUrl(editingItem ? editingItem.imageUrl : '');
      setCompressedSizeKb(0);
      return;
    }
    setCompressingImage(true);
    setItemFormError('');
    try {
      const { blob, previewDataUrl } = await compressImageToJpegBlob(dataUrl, {
        maxDimension: 1280,
        quality: 0.78,
        maxBytes: 350000,
      });
      setCompressedBlob(blob);
      setImagePreviewUrl(previewDataUrl);
      setCompressedSizeKb(Math.max(1, Math.round(blob.size / 1024)));
    } catch (err) {
      setItemFormError(
        err instanceof Error ? err.message : 'ไม่สามารถบีบอัดภาพจากกล้องได้'
      );
    } finally {
      setCompressingImage(false);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminUser) return;
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) {
      setItemFormError('กรุณากรอกชื่อกิจกรรมหรือเกียรติบัตร');
      return;
    }
    const matchedCat = categories.find((c) => c.id === formCategoryId);
    if (!matchedCat) {
      setItemFormError('กรุณาเลือกหัวข้อ/หมวดหมู่');
      return;
    }
    if (!editingItem && !compressedBlob) {
      setItemFormError('กรุณาอัปโหลดหรือถ่ายภาพกิจกรรม/ผลงานก่อนบันทึก');
      return;
    }

    setSavingItem(true);
    setItemFormError('');
    try {
      if (editingItem) {
        await updateGalleryItem({
          id: editingItem.id,
          categoryId: matchedCat.id,
          categoryName: matchedCat.name,
          title: cleanTitle,
          kidsNames: formKidsNames.trim(),
          activityDate: formActivityDate || getTodayDateInput(),
          description: formDescription.trim(),
          currentImageUrl: editingItem.imageUrl,
          currentStoragePath: editingItem.storagePath,
          newImageBlob: compressedBlob,
        });
        setAdminToast('อัปเดตผลงานและกิจกรรมเรียบร้อยแล้ว');
      } else if (compressedBlob) {
        await createGalleryItem({
          categoryId: matchedCat.id,
          categoryName: matchedCat.name,
          title: cleanTitle,
          kidsNames: formKidsNames.trim(),
          activityDate: formActivityDate || getTodayDateInput(),
          description: formDescription.trim(),
          imageBlob: compressedBlob,
        });
        setAdminToast('เพิ่มผลงานและกิจกรรมใหม่เรียบร้อยแล้ว');
      }
      setItemModalOpen(false);
    } catch (err) {
      setItemFormError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกข้อมูลได้ กรุณาลองอีกครั้ง'
      );
    } finally {
      setSavingItem(false);
    }
  };

  const requestDeleteItem = (item: GalleryItem) => {
    setConfirmAction({
      title: 'ลบผลงาน/กิจกรรมนี้?',
      description: `ต้องการลบ "${item.title}" ออกจากหน้าผลงานและลบรูปภาพออกจากคลัง Storage ถาวรใช่หรือไม่?`,
      confirmLabel: 'ลบรายการนี้',
      tone: 'danger',
      onConfirm: async () => {
        await deleteGalleryItem({
          id: item.id,
          storagePath: item.storagePath,
        });
        setAdminToast('ลบรายการและรูปภาพเรียบร้อยแล้ว');
      },
    });
  };

  // --- Admin Category Manager ---
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newCategoryName.trim();
    if (!clean) {
      setCategoryFormError('กรุณากรอกชื่อหัวข้อใหม่');
      return;
    }
    setSavingCategory(true);
    setCategoryFormError('');
    try {
      const nextOrder =
        categories.reduce((max, c) => Math.max(max, c.order || 0), 0) + 1;
      await createGalleryCategory({ name: clean, order: nextOrder });
      setNewCategoryName('');
      setAdminToast(`เพิ่มหัวข้อ "${clean}" แล้ว`);
    } catch (err) {
      setCategoryFormError(
        err instanceof Error ? err.message : 'ไม่สามารถเพิ่มหัวข้อได้'
      );
    } finally {
      setSavingCategory(false);
    }
  };

  const handleSaveCategoryRename = async (cat: GalleryCategory) => {
    const clean = editingCatName.trim();
    if (!clean) {
      setCategoryFormError('กรุณากรอกชื่อหัวข้อ');
      return;
    }
    setSavingCategory(true);
    setCategoryFormError('');
    try {
      await updateGalleryCategory({ id: cat.id, name: clean });
      setEditingCatId(null);
      setEditingCatName('');
      setAdminToast(`เปลี่ยนชื่อหัวข้อเป็น "${clean}" แล้ว`);
    } catch (err) {
      setCategoryFormError(
        err instanceof Error ? err.message : 'ไม่สามารถแก้ไขหัวข้อได้'
      );
    } finally {
      setSavingCategory(false);
    }
  };

  const requestDeleteCategory = (cat: GalleryCategory) => {
    const usedCount = categoryCounts[cat.id] || 0;
    setConfirmAction({
      title: 'ลบหัวข้อหมวดหมู่นี้?',
      description:
        usedCount > 0
          ? `หัวข้อ "${cat.name}" มีผลงานอยู่ ${usedCount} รายการ หากลบหัวข้อ รายการเหล่านั้นจะยังคงแสดงในแท็บ "ทั้งหมด"`
          : `ต้องการลบหัวข้อ "${cat.name}" ใช่หรือไม่?`,
      confirmLabel: 'ลบหัวข้อ',
      tone: 'warning',
      onConfirm: async () => {
        await deleteGalleryCategory(cat.id);
        setAdminToast(`ลบหัวข้อ "${cat.name}" แล้ว`);
      },
    });
  };

  const executeConfirmAction = async () => {
    if (!confirmAction) return;
    setConfirmBusy(true);
    try {
      await confirmAction.onConfirm();
      setConfirmAction(null);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'ไม่สามารถดำเนินการได้'
      );
      setConfirmAction(null);
    } finally {
      setConfirmBusy(false);
    }
  };

  return (
    <main className="max-w-5xl mx-auto px-3 sm:px-6 py-5 pb-safe space-y-5">
      {/* Warm Pastel Header */}
      <header className="rounded-3xl bg-white border-2 border-[#EDD8C7] p-4 sm:p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <BearAvatar className="w-12 h-12 shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-bold text-[#388575] tracking-wide">
              BARNHEM GALLERY · สำหรับผู้เยี่ยมชม &amp; ผู้สนับสนุน
            </p>
            <h1 className="text-lg sm:text-2xl font-bold text-[#4A2E20] font-display leading-snug">
              ผลงานและกิจกรรมน้องๆ มูลนิธิ BARNHEM
            </h1>
            <p className="text-xs text-[#7C5C4C] mt-0.5">
              ภาพแห่งความภูมิใจ รอยยิ้ม และก้าวสำคัญของน้องๆ ทั้งในมูลนิธิ ที่โรงเรียน และกิจกรรมนอกสถานที่
            </p>
          </div>
        </div>

        <div className="shrink-0 self-end sm:self-center">
          {!adminUser ? (
            <button
              type="button"
              onClick={() => {
                setPinInput('');
                setPinError('');
                setPinModalOpen(true);
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] hover:text-[#4A2E20] hover:bg-[#FFF3E8] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5 text-[#D98A36]" />
              <span>สำหรับผู้ดูแล</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setAdminUser(null);
                setAdminToast('ออกจากโหมดผู้ดูแลแล้ว');
              }}
              className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#FCE8EB] border border-[#EFAFB7] text-xs font-bold text-[#8F2835] hover:bg-[#FAD6DC] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>ออกจากโหมดผู้ดูแล</span>
            </button>
          )}
        </div>
      </header>

      {/* Admin Controls Toolbar (Only visible when PIN unlocked) */}
      {adminUser && (
        <section className="rounded-2xl bg-[#EEF9F4] border-2 border-[#B6E4D4] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-white border border-[#B6E4D4] text-[#287863] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-[#1F5A4F]">
                โหมดผู้ดูแล ({adminUser.nickname})
              </div>
              <div className="text-xs text-[#287863]">
                เพิ่ม แก้ไข หรือลบผลงานและจัดการหัวข้อหมวดหมู่ได้ทันที
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddItemModal}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#388575] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[#2E7062] active:scale-[0.98] transition-all cursor-pointer shadow-xs"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มผลงาน/กิจกรรมใหม่</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCategoryFormError('');
                setEditingCatId(null);
                setCategoryModalOpen(true);
              }}
              className="min-h-[42px] px-3.5 py-2 rounded-xl bg-white border border-[#B6E4D4] text-[#1F5A4F] text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 hover:bg-[#E3F3EE] transition-colors cursor-pointer"
            >
              <FolderPlus className="w-4 h-4" />
              <span>จัดการหัวข้อ</span>
            </button>
          </div>
        </section>
      )}

      {adminToast && (
        <BearAlertBox variant="success">
          <p className="font-semibold">{adminToast}</p>
        </BearAlertBox>
      )}

      {syncError && (
        <BearAlertBox variant="error">
          <p className="font-semibold">{syncError}</p>
        </BearAlertBox>
      )}

      {/* Category Filter Tabs */}
      <nav
        aria-label="หมวดหมู่ผลงานและกิจกรรม"
        className="flex flex-wrap items-center gap-2"
      >
        <button
          type="button"
          onClick={() => setSelectedCategoryId('all')}
          className={`min-h-[42px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold border-2 transition-all cursor-pointer ${
            selectedCategoryId === 'all'
              ? 'bg-[#4A2E20] border-[#4A2E20] text-white shadow-xs'
              : 'bg-white border-[#EDD8C7] text-[#5C3A21] hover:bg-[#FFF3E8]'
          }`}
        >
          ทั้งหมด ({items.length})
        </button>

        {categories.map((cat) => {
          const isSelected = selectedCategoryId === cat.id;
          const count = categoryCounts[cat.id] || 0;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategoryId(cat.id)}
              className={`min-h-[42px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold border-2 transition-all cursor-pointer ${
                isSelected
                  ? 'bg-[#D65A69] border-[#D65A69] text-white shadow-xs'
                  : 'bg-white border-[#EDD8C7] text-[#5C3A21] hover:bg-[#FFF3E8]'
              }`}
            >
              {cat.name} ({count})
            </button>
          );
        })}
      </nav>

      {/* Gallery Feed */}
      {loading ? (
        <div className="rounded-3xl bg-white border-2 border-[#EDD8C7] p-12 text-center space-y-2">
          <BearAvatar className="w-12 h-12 mx-auto animate-bounce" />
          <p className="text-sm font-semibold text-[#7C5C4C]">
            กำลังเปิดอัลบั้มผลงานและกิจกรรมน้องๆ...
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="rounded-3xl bg-white border-2 border-[#EDD8C7] p-10 text-center space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#D98A36] flex items-center justify-center mx-auto">
            <Sparkles className="w-7 h-7" />
          </div>
          <div className="space-y-1">
            <h2 className="text-base sm:text-lg font-bold text-[#4A2E20] font-display">
              ยังไม่มีผลงานหรือกิจกรรมในหมวดนี้
            </h2>
            <p className="text-xs sm:text-sm text-[#7C5C4C]">
              {adminUser
                ? 'กดปุ่ม "เพิ่มผลงาน/กิจกรรมใหม่" ด้านบนเพื่ออัปโหลดภาพความประทับใจแรกได้เลยค่ะ'
                : 'เรื่องราวความสำเร็จและภาพกิจกรรมของน้องๆ จะมาอัปเดตเร็วๆ นี้ค่ะ'}
            </p>
          </div>
          {adminUser && (
            <button
              type="button"
              onClick={openAddItemModal}
              className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#388575] text-white text-sm font-bold inline-flex items-center gap-2 hover:bg-[#2E7062] cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มผลงาน/กิจกรรมใหม่</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-5 items-start">
          {filteredItems.map((item) => {
            const isLiked = likedIds.has(item.id);
            const comments = item.comments || [];
            const isExpanded = expandedCommentIds.has(item.id);
            const visibleComments = isExpanded ? comments : comments.slice(-2);
            const hiddenCount = Math.max(0, comments.length - visibleComments.length);

            return (
              <article
                key={item.id}
                className="rounded-3xl bg-white border-2 border-[#EDD8C7] overflow-hidden shadow-sm flex flex-col"
              >
                {/* Clickable Photo -> Lightbox */}
                <button
                  type="button"
                  onClick={() => setLightboxItem(item)}
                  aria-label={`ดูรูปขนาดใหญ่: ${item.title}`}
                  className="group relative w-full aspect-[4/3] bg-[#FFF3E8] overflow-hidden block cursor-zoom-in focus:outline-none focus:ring-2 focus:ring-[#D65A69]"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.title}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </button>

                {/* Card Body */}
                <div className="p-4 space-y-3 flex-1 flex flex-col">
                  {/* Unboxed Category + Date Line */}
                  <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#388575]">
                    <span className="truncate">{item.categoryName}</span>
                    <span className="shrink-0 inline-flex items-center gap-1 text-[#8C6D5D] font-semibold">
                      <Calendar className="w-3.5 h-3.5" />
                      {formatDateDDMMYYYY(item.activityDate)}
                    </span>
                  </div>

                  {/* Title & Kids */}
                  <div className="space-y-1">
                    <h2 className="text-base sm:text-lg font-bold text-[#4A2E20] font-display leading-snug">
                      {item.title}
                    </h2>
                    {item.kidsNames && (
                      <p className="text-xs font-semibold text-[#C85A2B]">
                        น้องๆ: {item.kidsNames}
                      </p>
                    )}
                    {item.description && (
                      <p className="text-xs sm:text-sm text-[#5C3A21] leading-relaxed whitespace-pre-line pt-0.5">
                        {item.description}
                      </p>
                    )}
                  </div>

                  {/* Visitor Heart & Comment Counter + Admin Edit/Delete */}
                  <div className="pt-2 border-t border-[#F4E6D8] flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        disabled={isLiked || likingId === item.id}
                        onClick={() => void handleLikeItem(item)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 transition-all ${
                          isLiked
                            ? 'bg-[#FCE8EB] border-[#EFAFB7] text-[#D65A69]'
                            : 'bg-[#FFF9F2] border-[#EAD5C3] text-[#5C3A21] hover:bg-[#FCE8EB] hover:border-[#EFAFB7] hover:text-[#D65A69] active:scale-95 cursor-pointer'
                        }`}
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            isLiked ? 'fill-[#D65A69] text-[#D65A69]' : ''
                          }`}
                        />
                        <span>{item.likes}</span>
                        <span className="font-semibold">
                          {isLiked ? 'ส่งใจแล้ว' : 'ส่งหัวใจ'}
                        </span>
                      </button>

                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#7C5C4C]">
                        <MessageCircleHeart className="w-4 h-4 text-[#D98A36]" />
                        <span>{comments.length}</span>
                      </span>
                    </div>

                    {adminUser && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEditItemModal(item)}
                          aria-label={`แก้ไข ${item.title}`}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FFF3E8] border border-[#EAD5C3] text-xs font-bold text-[#4A2E20] hover:bg-[#FFE8D6] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>แก้ไข</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => requestDeleteItem(item)}
                          aria-label={`ลบ ${item.title}`}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-xs font-bold text-[#8F2835] hover:bg-[#FAD6DC] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>ลบ</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Visitor Comments & Encouragement Box */}
                  <div className="pt-2 border-t border-[#F4E6D8] space-y-2.5 mt-auto">
                    {comments.length > 0 && (
                      <div className="space-y-1.5">
                        {hiddenCount > 0 && (
                          <button
                            type="button"
                            onClick={() => toggleExpandComments(item.id)}
                            className="text-xs font-bold text-[#388575] hover:underline cursor-pointer"
                          >
                            ดูคำชื่นชมทั้งหมด ({comments.length} ข้อความ)
                          </button>
                        )}
                        {isExpanded && comments.length > 2 && (
                          <button
                            type="button"
                            onClick={() => toggleExpandComments(item.id)}
                            className="text-xs font-bold text-[#7C5C4C] hover:underline cursor-pointer"
                          >
                            ย่อคำชื่นชม
                          </button>
                        )}
                        <ul className="space-y-1.5 max-h-48 overflow-y-auto pr-0.5">
                          {visibleComments.map((c) => (
                            <li
                              key={c.id}
                              className="rounded-xl bg-[#FFF9F2] border border-[#F0DEC9] px-3 py-2 text-xs text-[#4A2E20]"
                            >
                              {c.authorName && (
                                <span className="font-bold text-[#388575] mr-1.5">
                                  {c.authorName}:
                                </span>
                              )}
                              <span className="leading-relaxed">{c.text}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <form
                      onSubmit={(e) => void handleSubmitComment(e, item.id)}
                      className="space-y-1.5"
                    >
                      <input
                        type="text"
                        maxLength={60}
                        value={commentAuthor[item.id] || ''}
                        onChange={(e) =>
                          setCommentAuthor((prev) => ({
                            ...prev,
                            [item.id]: e.target.value,
                          }))
                        }
                        placeholder="ชื่อคุณ (ไม่บังคับ)"
                        className="w-full min-h-[36px] rounded-xl bg-[#FFFDF9] border border-[#EAD5C3] px-3 py-1 text-xs text-[#4A2E20] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#388575]"
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          maxLength={400}
                          value={commentDrafts[item.id] || ''}
                          onChange={(e) => {
                            setCommentDrafts((prev) => ({
                              ...prev,
                              [item.id]: e.target.value,
                            }));
                            if (commentErrorMap[item.id]) {
                              setCommentErrorMap((prev) => ({
                                ...prev,
                                [item.id]: '',
                              }));
                            }
                          }}
                          placeholder="เขียนคำชื่นชมให้น้องๆ..."
                          className="flex-1 min-w-0 min-h-[38px] rounded-xl bg-[#FFF9F2] border border-[#EAD5C3] px-3 py-1.5 text-xs text-[#4A2E20] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#D65A69]"
                        />
                        <button
                          type="submit"
                          disabled={submittingCommentId === item.id}
                          aria-label="ส่งคำชื่นชมให้น้องๆ"
                          className="shrink-0 min-h-[38px] px-3 rounded-xl bg-[#D65A69] text-white text-xs font-bold inline-flex items-center gap-1 hover:bg-[#C24A59] active:scale-95 disabled:opacity-50 cursor-pointer"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>ส่ง</span>
                        </button>
                      </div>
                      {commentErrorMap[item.id] && (
                        <p className="text-[11px] font-semibold text-[#C93B4D]">
                          {commentErrorMap[item.id]}
                        </p>
                      )}
                    </form>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal (Fullscreen Image View) */}
      {lightboxItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lightboxItem.title}
          onClick={() => setLightboxItem(null)}
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative w-full max-w-3xl max-h-[92vh] rounded-3xl bg-[#FFFDF9] border-2 border-[#EDD8C7] overflow-hidden shadow-2xl flex flex-col"
          >
            <button
              type="button"
              onClick={() => setLightboxItem(null)}
              aria-label="ปิดภาพขนาดใหญ่"
              className="absolute top-3 right-3 z-10 w-10 h-10 rounded-full bg-white text-[#4A2E20] border border-[#EAD5C3] shadow-md flex items-center justify-center hover:bg-[#FFF3E8] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="bg-black/95 flex items-center justify-center max-h-[65vh] overflow-hidden">
              <img
                src={lightboxItem.imageUrl}
                alt={lightboxItem.title}
                className="max-h-[65vh] w-auto max-w-full object-contain block"
              />
            </div>

            <div className="p-4 sm:p-5 space-y-2 overflow-y-auto">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[#388575]">
                <span>{lightboxItem.categoryName}</span>
                <span className="text-[#7C5C4C]">
                  วันที่ {formatDateDDMMYYYY(lightboxItem.activityDate)}
                </span>
              </div>
              <h2 className="text-lg sm:text-xl font-bold text-[#4A2E20] font-display">
                {lightboxItem.title}
              </h2>
              {lightboxItem.kidsNames && (
                <p className="text-xs sm:text-sm font-semibold text-[#C85A2B]">
                  น้องๆ: {lightboxItem.kidsNames}
                </p>
              )}
              {lightboxItem.description && (
                <p className="text-xs sm:text-sm text-[#5C3A21] leading-relaxed whitespace-pre-line">
                  {lightboxItem.description}
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Admin PIN Modal */}
      {pinModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gallery-pin-title"
          onClick={() => {
            if (!pinChecking) setPinModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-3xl bg-white border-2 border-[#EDD8C7] p-5 sm:p-6 shadow-2xl space-y-4 text-center"
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BearAvatar className="w-9 h-9" />
                <div className="text-left">
                  <h2
                    id="gallery-pin-title"
                    className="text-base font-bold text-[#4A2E20] font-display"
                  >
                    เข้าสู่โหมดผู้ดูแล
                  </h2>
                  <p className="text-xs text-[#7C5C4C]">
                    กรอกรหัส PIN ทีมงาน 4 หลัก
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={pinChecking}
                onClick={() => setPinModalOpen(false)}
                aria-label="ปิดหน้าต่างกรอกรหัส PIN"
                className="w-9 h-9 rounded-xl bg-[#FFF3E8] text-[#7C5C4C] flex items-center justify-center hover:bg-[#FFE8D6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-3 py-1">
              {[0, 1, 2, 3].map((idx) => {
                const filled = idx < pinInput.length;
                return (
                  <div
                    key={idx}
                    className={`w-11 h-12 rounded-2xl border-2 flex items-center justify-center text-xl font-bold ${
                      filled
                        ? 'bg-[#EEF9F4] border-[#388575] text-[#1F5A4F]'
                        : 'bg-[#FFF9F2] border-[#EAD5C3] text-[#C8B2A2]'
                    }`}
                  >
                    {filled ? '●' : ''}
                  </div>
                );
              })}
            </div>

            {pinError && (
              <p className="text-xs font-bold text-[#C93B4D]">{pinError}</p>
            )}

            <div className="grid grid-cols-3 gap-2">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  disabled={pinChecking}
                  onClick={() => handlePinDigit(digit)}
                  className="min-h-[48px] rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] text-lg font-bold text-[#4A2E20] hover:bg-[#FFF3E8] active:scale-95 transition-all cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                disabled={pinChecking}
                onClick={() => setPinInput('')}
                className="min-h-[48px] rounded-2xl bg-[#FCE8EB] border border-[#EFAFB7] text-xs font-bold text-[#8F2835] hover:bg-[#FAD6DC] cursor-pointer"
              >
                ล้าง
              </button>
              <button
                type="button"
                disabled={pinChecking}
                onClick={() => handlePinDigit('0')}
                className="min-h-[48px] rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] text-lg font-bold text-[#4A2E20] hover:bg-[#FFF3E8] active:scale-95 transition-all cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                disabled={pinChecking}
                onClick={handlePinBackspace}
                aria-label="ลบตัวเลข"
                className="min-h-[48px] rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3] text-[#5C3A21] flex items-center justify-center hover:bg-[#FFE8D6] cursor-pointer"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Add / Edit Item Modal */}
      {itemModalOpen && adminUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gallery-item-modal-title"
          onClick={() => {
            if (!savingItem) setItemModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveItem}
            className="w-full max-w-xl my-auto rounded-3xl bg-white border-2 border-[#EDD8C7] p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-[#EEF9F4] text-[#388575] flex items-center justify-center">
                  <ImageIcon className="w-5 h-5" />
                </div>
                <h2
                  id="gallery-item-modal-title"
                  className="text-lg font-bold text-[#4A2E20] font-display"
                >
                  {editingItem
                    ? 'แก้ไขผลงาน / กิจกรรม'
                    : 'เพิ่มผลงาน / กิจกรรมใหม่'}
                </h2>
              </div>
              <button
                type="button"
                disabled={savingItem}
                onClick={() => setItemModalOpen(false)}
                aria-label="ปิดหน้าต่าง"
                className="w-9 h-9 rounded-xl bg-[#FFF3E8] text-[#7C5C4C] flex items-center justify-center hover:bg-[#FFE8D6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {itemFormError && (
              <BearAlertBox variant="error">
                <p className="text-xs font-semibold">{itemFormError}</p>
              </BearAlertBox>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="gallery-category"
                  className="block text-xs font-bold text-[#4A2E20] mb-1"
                >
                  หัวข้อ / หมวดหมู่
                </label>
                <select
                  id="gallery-category"
                  value={formCategoryId}
                  onChange={(e) => setFormCategoryId(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#FFF9F2] border-2 border-[#EAD5C3] px-3 py-2 text-sm text-[#4A2E20] focus:outline-none focus:border-[#388575]"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="gallery-date"
                  className="block text-xs font-bold text-[#4A2E20] mb-1"
                >
                  วันที่กิจกรรม
                </label>
                <input
                  id="gallery-date"
                  type="date"
                  required
                  value={formActivityDate}
                  onChange={(e) => setFormActivityDate(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl bg-[#FFF9F2] border-2 border-[#EAD5C3] px-3 py-2 text-sm text-[#4A2E20] focus:outline-none focus:border-[#388575]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="gallery-title"
                className="block text-xs font-bold text-[#4A2E20] mb-1"
              >
                ชื่อกิจกรรมหรือเกียรติบัตร
              </label>
              <input
                id="gallery-title"
                type="text"
                required
                maxLength={160}
                value={formTitle}
                onChange={(e) => setFormTitle(e.target.value)}
                placeholder="เช่น รางวัลชนะเลิศวาดภาพวันแม่, ทัศนศึกษาสวนสัตว์, กิจกรรมทำคุกกี้วันอาทิตย์"
                className="w-full min-h-[44px] rounded-xl bg-[#FFF9F2] border-2 border-[#EAD5C3] px-3.5 py-2 text-sm text-[#4A2E20] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#388575]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="gallery-kids"
                className="block text-xs font-bold text-[#4A2E20]"
              >
                รายชื่อน้องๆ ที่เข้าร่วม / ได้รับรางวัล
              </label>
              <input
                id="gallery-kids"
                type="text"
                maxLength={200}
                value={formKidsNames}
                onChange={(e) => setFormKidsNames(e.target.value)}
                placeholder="พิมพ์ชื่อน้องๆ หรือแตะเลือกชื่อด้านล่าง"
                className="w-full min-h-[44px] rounded-xl bg-[#FFF9F2] border-2 border-[#EAD5C3] px-3.5 py-2 text-sm text-[#4A2E20] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#388575]"
              />
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {BUILT_IN_KIDS.map((kid) => {
                  const display = formatKidDisplayName(kid.nickname, kid);
                  const selected = formKidsNames
                    .split(',')
                    .map((s) => s.trim())
                    .includes(display);
                  return (
                    <button
                      key={kid.pin}
                      type="button"
                      onClick={() => handleToggleKidChip(display)}
                      className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#388575] border-[#388575] text-white'
                          : 'bg-[#FFF9F2] border-[#EAD5C3] text-[#5C3A21] hover:bg-[#FFF3E8]'
                      }`}
                    >
                      {display}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="gallery-desc"
                className="block text-xs font-bold text-[#4A2E20] mb-1"
              >
                คำอธิบายสั้นๆ
              </label>
              <textarea
                id="gallery-desc"
                rows={3}
                maxLength={1000}
                value={formDescription}
                onChange={(e) => setFormDescription(e.target.value)}
                placeholder="เล่าบรรยากาศหรือความภูมิใจสั้นๆ เพื่อให้ผู้เยี่ยมชมได้อ่าน..."
                className="w-full rounded-xl bg-[#FFF9F2] border-2 border-[#EAD5C3] px-3.5 py-2 text-sm text-[#4A2E20] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#388575]"
              />
            </div>

            {/* Image Upload (File Picker + Live Mobile Camera) */}
            <div className="rounded-2xl bg-[#FFF9F2] border-2 border-[#EAD5C3] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#4A2E20]">
                  รูปภาพกิจกรรม/ผลงาน (บีบอัดอัตโนมัติก่อนอัปโหลด)
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setUploadMethod('file')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                      uploadMethod === 'file'
                        ? 'bg-[#4A2E20] text-white'
                        : 'bg-white border border-[#EAD5C3] text-[#5C3A21]'
                    }`}
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>เลือกรูป</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setUploadMethod('camera')}
                    className={`min-h-[34px] px-2.5 py-1 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer ${
                      uploadMethod === 'camera'
                        ? 'bg-[#D65A69] text-white'
                        : 'bg-white border border-[#EAD5C3] text-[#5C3A21]'
                    }`}
                  >
                    <Camera className="w-3.5 h-3.5" />
                    <span>ถ่ายรูป</span>
                  </button>
                </div>
              </div>

              {uploadMethod === 'file' ? (
                <div className="space-y-2.5">
                  {imagePreviewUrl && (
                    <div className="relative overflow-hidden rounded-xl border border-[#EAD5C3] bg-white">
                      <img
                        src={imagePreviewUrl}
                        alt="ตัวอย่างรูปภาพ"
                        className="w-full max-h-60 object-cover block"
                      />
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={compressingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[44px] rounded-xl bg-white border-2 border-dashed border-[#D98A36] text-xs sm:text-sm font-bold text-[#5C3A21] flex items-center justify-center gap-2 hover:bg-[#FFF3E8] cursor-pointer"
                  >
                    <FolderOpen className="w-4 h-4 text-[#D98A36]" />
                    <span>
                      {compressingImage
                        ? 'กำลังย่อขนาดและบีบอัดรูป...'
                        : imagePreviewUrl
                        ? 'เปลี่ยนรูปภาพใหม่'
                        : 'เลือกรูปจากมือถือหรือคอมพิวเตอร์'}
                    </span>
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleSelectImageFile}
                    className="hidden"
                  />
                </div>
              ) : (
                <CameraCapture
                  deviceMode={deviceMode}
                  photoDataUrl={compressedBlob ? imagePreviewUrl : ''}
                  onCapture={(dataUrl) => void handleCameraCaptured(dataUrl)}
                  label="ถ่ายรูปผลงาน / กิจกรรมน้องๆ"
                  maxDimension={1280}
                  quality={0.78}
                />
              )}

              {compressedSizeKb > 0 && (
                <p className="text-[11px] font-semibold text-[#287863]">
                  ย่อขนาดและบีบอัดอัตโนมัติแล้ว (~{compressedSizeKb} KB) พร้อมอัปโหลดไปที่ barnhem_gallery/
                </p>
              )}
            </div>

            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                disabled={savingItem}
                onClick={() => setItemModalOpen(false)}
                className="flex-1 min-h-[46px] rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3] text-sm font-bold text-[#5C3A21] hover:bg-[#FFE8D6] cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={savingItem || compressingImage}
                className="flex-1 min-h-[46px] rounded-2xl bg-[#388575] text-white text-sm font-bold hover:bg-[#2E7062] active:scale-[0.98] transition-all disabled:opacity-60 cursor-pointer"
              >
                {savingItem
                  ? 'กำลังอัปโหลดและบันทึก...'
                  : editingItem
                  ? 'บันทึกการแก้ไข'
                  : 'โพสต์ผลงาน/กิจกรรม'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin Category Manager Modal */}
      {categoryModalOpen && adminUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="gallery-category-modal-title"
          onClick={() => {
            if (!savingCategory) setCategoryModalOpen(false);
          }}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-white border-2 border-[#EDD8C7] p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h2
                id="gallery-category-modal-title"
                className="text-lg font-bold text-[#4A2E20] font-display"
              >
                จัดการหัวข้อ / หมวดหมู่
              </h2>
              <button
                type="button"
                disabled={savingCategory}
                onClick={() => setCategoryModalOpen(false)}
                aria-label="ปิดหน้าต่างจัดการหัวข้อ"
                className="w-9 h-9 rounded-xl bg-[#FFF3E8] text-[#7C5C4C] flex items-center justify-center hover:bg-[#FFE8D6] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {categoryFormError && (
              <BearAlertBox variant="error">
                <p className="text-xs font-semibold">{categoryFormError}</p>
              </BearAlertBox>
            )}

            <form onSubmit={handleAddCategory} className="flex gap-2">
              <input
                type="text"
                maxLength={80}
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="ชื่อหัวข้อใหม่ เช่น เกียรติบัตร/รางวัล"
                className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-[#FFF9F2] border-2 border-[#EAD5C3] px-3 py-1.5 text-sm text-[#4A2E20] placeholder:text-[#A98D7B] focus:outline-none focus:border-[#388575]"
              />
              <button
                type="submit"
                disabled={savingCategory}
                className="shrink-0 min-h-[42px] px-4 rounded-xl bg-[#388575] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-1 hover:bg-[#2E7062] disabled:opacity-60 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>เพิ่ม</span>
              </button>
            </form>

            <div className="space-y-2">
              {categories.map((cat) => {
                const isEditing = editingCatId === cat.id;
                return (
                  <div
                    key={cat.id}
                    className="rounded-2xl bg-[#FFF9F2] border border-[#EAD5C3] p-3 flex items-center justify-between gap-2"
                  >
                    {isEditing ? (
                      <div className="flex-1 flex items-center gap-1.5">
                        <input
                          type="text"
                          maxLength={80}
                          value={editingCatName}
                          onChange={(e) => setEditingCatName(e.target.value)}
                          className="flex-1 min-w-0 min-h-[36px] rounded-xl bg-white border border-[#388575] px-2.5 text-sm text-[#4A2E20] focus:outline-none"
                        />
                        <button
                          type="button"
                          disabled={savingCategory}
                          onClick={() => void handleSaveCategoryRename(cat)}
                          className="min-h-[36px] px-2.5 rounded-xl bg-[#388575] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>บันทึก</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingCatId(null);
                            setEditingCatName('');
                          }}
                          className="min-h-[36px] px-2.5 rounded-xl bg-white border border-[#EAD5C3] text-xs font-bold text-[#7C5C4C] cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#4A2E20] truncate">
                            {cat.name}
                          </div>
                          <div className="text-[11px] text-[#7C5C4C]">
                            {categoryCounts[cat.id] || 0} รายการ
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCatId(cat.id);
                              setEditingCatName(cat.name);
                              setCategoryFormError('');
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg bg-white border border-[#EAD5C3] text-xs font-bold text-[#4A2E20] hover:bg-[#FFF3E8] inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>แก้ไข</span>
                          </button>
                          <button
                            type="button"
                            disabled={categories.length <= 1}
                            onClick={() => requestDeleteCategory(cat)}
                            className="min-h-[34px] px-2.5 rounded-lg bg-[#FCE8EB] border border-[#EFAFB7] text-xs font-bold text-[#8F2835] hover:bg-[#FAD6DC] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>ลบ</span>
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <ConfirmActionModal
        action={confirmAction}
        busy={confirmBusy}
        onCancel={() => {
          if (!confirmBusy) setConfirmAction(null);
        }}
        onConfirm={() => void executeConfirmAction()}
      />
    </main>
  );
}
