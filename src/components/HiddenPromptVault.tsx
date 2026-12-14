import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardPaste,
  Code2,
  Copy,
  FileText,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  createSecretPromptVaultEntry,
  deleteSecretPromptVaultEntry,
  subscribeSecretPromptVault,
  updateSecretPromptVaultEntry,
} from '../firebase';
import { SecretPromptVaultRecord, VaultBlock, VaultBlockType } from '../types';

interface HiddenPromptVaultProps {
  onExit: () => void;
}

const DEFAULT_TAGS = [
  '#ระบบองค์กร',
  '#Firebase',
  '#แก้บั๊ก',
  '#ไอเดียใหม่',
  '#UI/ดีไซน์',
];

const GEMINI_BUNDLE_PREFIX =
  'ช่วยรวบรวม วิเคราะห์ และสรุปพอร์มรวมถึงโค้ดทั้งหมดด้านล่างนี้ ให้กลายเป็นชุดคำสั่งหรือระบบที่สมบูรณ์และพร้อมใช้งานมากที่สุด:';

function makeBlockId(): string {
  return `blk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyBlock(type: VaultBlockType, indexHint = 1): VaultBlock {
  return {
    id: makeBlockId(),
    type,
    label: type === 'prompt' ? `Prompt #${indexHint}` : `Code #${indexHint}`,
    content: '',
  };
}

async function copyTextSafely(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback below
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.top = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function formatGeminiBundle(entry: SecretPromptVaultRecord): string {
  const lines: string[] = [
    GEMINI_BUNDLE_PREFIX,
    '',
    `หัวข้อโปรเจกต์: ${entry.title}`,
  ];
  if (entry.tags.length > 0) {
    lines.push(`แท็กหมวดหมู่: ${entry.tags.join(' ')}`);
  }
  lines.push('');

  entry.blocks.forEach((blk, index) => {
    const kindLabel = blk.type === 'code' ? 'Code' : 'Prompt';
    const boxTitle = blk.label.trim() || `${kindLabel} #${index + 1}`;
    lines.push(`--- [${index + 1}. ${kindLabel}: ${boxTitle}] ---`);
    if (blk.type === 'code') {
      lines.push('```');
      lines.push(blk.content.trimEnd());
      lines.push('```');
    } else {
      lines.push(blk.content.trim());
    }
    lines.push('');
  });

  return lines.join('\n').trim();
}

function formatThaiTimestamp(ms?: number): string {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleString('th-TH', {
      day: '2-digit',
      month: 'short',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export function HiddenPromptVault({ onExit }: HiddenPromptVaultProps) {
  const [entries, setEntries] = useState<SecretPromptVaultRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState('');

  // Composer state (ready immediately upon entering vault)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [selectedTags, setSelectedTags] = useState<string[]>(['#ไอเดียใหม่']);
  const [customTagInput, setCustomTagInput] = useState('');
  const [blocks, setBlocks] = useState<VaultBlock[]>([
    createEmptyBlock('prompt', 1),
  ]);
  const [saving, setSaving] = useState(false);
  const [composerNotice, setComposerNotice] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [pasteHintBlockId, setPasteHintBlockId] = useState<string | null>(null);

  // Saved list state
  const [searchText, setSearchText] = useState('');
  const [filterTag, setFilterTag] = useState<string>('ALL');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const textareaRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const topComposerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const unsub = subscribeSecretPromptVault(
      100,
      (items) => {
        setEntries(items);
        setLoading(false);
        setSyncError('');
      },
      (err) => {
        setLoading(false);
        setSyncError(err.message || 'ไม่สามารถเชื่อมต่อฐานข้อมูลคลังลับได้');
      }
    );
    return () => unsub();
  }, []);

  const allAvailableTags = useMemo(() => {
    const set = new Set<string>(DEFAULT_TAGS);
    for (const e of entries) {
      for (const t of e.tags || []) {
        if (t.trim()) set.add(t.trim());
      }
    }
    for (const t of selectedTags) {
      if (t.trim()) set.add(t.trim());
    }
    return Array.from(set);
  }, [entries, selectedTags]);

  const filteredEntries = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return entries.filter((item) => {
      if (filterTag !== 'ALL' && !(item.tags || []).includes(filterTag)) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item.title,
        ...(item.tags || []),
        ...(item.blocks || []).flatMap((b) => [b.label, b.content]),
      ]
        .join('\n')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [entries, filterTag, searchText]);

  const showCopyFeedback = (key: string) => {
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1800);
  };

  const toggleComposerTag = (tag: string) => {
    setSelectedTags((prev) =>
      prev.includes(tag)
        ? prev.filter((t) => t !== tag)
        : prev.length < 10
        ? [...prev, tag]
        : prev
    );
  };

  const handleAddCustomTag = () => {
    const raw = customTagInput.trim();
    if (!raw) return;
    const normalized = raw.startsWith('#') ? raw : `#${raw}`;
    if (!selectedTags.includes(normalized) && selectedTags.length < 10) {
      setSelectedTags((prev) => [...prev, normalized.slice(0, 40)]);
    }
    setCustomTagInput('');
  };

  const handleAddBlock = (type: VaultBlockType) => {
    setBlocks((prev) => {
      if (prev.length >= 40) return prev;
      const sameTypeCount = prev.filter((b) => b.type === type).length + 1;
      return [...prev, createEmptyBlock(type, sameTypeCount)];
    });
  };

  const handleUpdateBlock = (
    id: string,
    patch: Partial<Pick<VaultBlock, 'label' | 'content'>>
  ) => {
    setBlocks((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...patch } : b))
    );
  };

  const handleRemoveBlock = (id: string) => {
    setBlocks((prev) => {
      if (prev.length <= 1) {
        return [createEmptyBlock(prev[0]?.type || 'prompt', 1)];
      }
      return prev.filter((b) => b.id !== id);
    });
  };

  const handleMoveBlock = (index: number, delta: -1 | 1) => {
    setBlocks((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handlePasteIntoBlock = async (blockId: string) => {
    setPasteHintBlockId(null);
    try {
      if (!navigator.clipboard?.readText) {
        throw new Error('Clipboard read unavailable');
      }
      const clipText = await navigator.clipboard.readText();
      if (clipText) {
        setBlocks((prev) =>
          prev.map((b) =>
            b.id === blockId
              ? {
                  ...b,
                  content: b.content ? `${b.content}\n${clipText}` : clipText,
                }
              : b
          )
        );
        return;
      }
    } catch {
      // Clipboard read blocked in iframe or denied
    }
    setPasteHintBlockId(blockId);
    textareaRefs.current[blockId]?.focus();
  };

  const resetComposer = () => {
    setEditingId(null);
    setTitle('');
    setSelectedTags(['#ไอเดียใหม่']);
    setCustomTagInput('');
    setBlocks([createEmptyBlock('prompt', 1)]);
    setPasteHintBlockId(null);
  };

  const handleSaveEntry = async () => {
    const cleanTitle = title.trim();
    if (!cleanTitle) {
      setComposerNotice({
        type: 'err',
        text: 'กรุณาใส่ชื่อหัวข้อโปรเจกต์ก่อนบันทึก',
      });
      return;
    }
    const nonEmptyBlocks = blocks.filter(
      (b) => b.content.trim().length > 0 || b.label.trim().length > 0
    );
    if (nonEmptyBlocks.length === 0) {
      setComposerNotice({
        type: 'err',
        text: 'กรุณาวาง Prompt หรือ Code อย่างน้อย 1 กล่อง',
      });
      return;
    }

    setSaving(true);
    setComposerNotice(null);
    try {
      if (editingId) {
        await updateSecretPromptVaultEntry({
          id: editingId,
          title: cleanTitle,
          tags: selectedTags,
          blocks: nonEmptyBlocks,
        });
        setComposerNotice({ type: 'ok', text: 'อัปเดตหัวข้อเรียบร้อยแล้ว' });
      } else {
        const newId = await createSecretPromptVaultEntry({
          title: cleanTitle,
          tags: selectedTags,
          blocks: nonEmptyBlocks,
        });
        setExpandedIds((prev) => ({ ...prev, [newId]: true }));
        setComposerNotice({ type: 'ok', text: 'บันทึกหัวข้อเข้าคลังเรียบร้อยแล้ว' });
      }
      resetComposer();
    } catch (err) {
      setComposerNotice({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'เกิดข้อผิดพลาดในการบันทึก กรุณาลองใหม่',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleStartEdit = (entry: SecretPromptVaultRecord) => {
    setEditingId(entry.id);
    setTitle(entry.title);
    setSelectedTags(entry.tags || []);
    setBlocks(
      entry.blocks && entry.blocks.length > 0
        ? entry.blocks.map((b) => ({ ...b }))
        : [createEmptyBlock('prompt', 1)]
    );
    setComposerNotice(null);
    topComposerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleDeleteEntry = async (id: string) => {
    try {
      await deleteSecretPromptVaultEntry(id);
      if (editingId === id) resetComposer();
      setConfirmDeleteId(null);
    } catch (err) {
      setSyncError(
        err instanceof Error ? err.message : 'ไม่สามารถลบหัวข้อได้'
      );
    }
  };

  const handleCopyBlock = async (blockKey: string, content: string) => {
    const ok = await copyTextSafely(content);
    if (ok) showCopyFeedback(blockKey);
  };

  const handleCopyGeminiBundle = async (entry: SecretPromptVaultRecord) => {
    const bundled = formatGeminiBundle(entry);
    const ok = await copyTextSafely(bundled);
    if (ok) showCopyFeedback(`gemini_${entry.id}`);
  };

  return (
    <div className="min-h-screen bg-[#FFF9FA] text-[#3A2429] pb-16">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-[#F6DCE1] px-4 py-3 shadow-xs">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onExit}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#FCE8EB] hover:bg-[#F8D4DA] active:scale-[0.98] text-[#B83E50] font-semibold text-sm px-3.5 py-2 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>กลับสู่หน้าเว็บหลัก</span>
          </button>

          <div className="text-right">
            <h1 className="text-sm sm:text-base font-bold text-[#3A2429] leading-tight">
              คลังเก็บพอร์มส่วนตัว
            </h1>
            <p className="text-[11px] text-[#9A6B74]">
              ทั้งหมด {entries.length} หัวข้อ
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-3.5 sm:px-5 pt-4 space-y-5">
        {/* Composer Card */}
        <section
          ref={topComposerRef}
          className="bg-white rounded-2xl border border-[#F6DCE1] shadow-sm p-4 sm:p-5 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-[#3A2429] flex items-center gap-2">
              <span className="inline-flex w-7 h-7 items-center justify-center rounded-xl bg-[#FCE8EB] text-[#D65A69]">
                <Plus className="w-4 h-4" />
              </span>
              <span>
                {editingId ? 'แก้ไขหัวข้อที่บันทึกไว้' : 'เพิ่มหัวข้อ / วางงานทันที'}
              </span>
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetComposer}
                className="text-xs font-medium text-[#8C5B65] hover:text-[#3A2429] px-2.5 py-1 rounded-lg bg-[#FFF2F4] cursor-pointer"
              >
                ยกเลิกแก้ไข
              </button>
            )}
          </div>

          {/* Title Input */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold text-[#7A4D56]">
              ชื่อหัวข้อโปรเจกต์
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={160}
              placeholder="เช่น ระบบจัดการกิจวัตร / แก้บั๊ก Firebase / ไอเดียหน้าใหม่"
              className="w-full rounded-xl border border-[#F2CFD6] bg-[#FFFDFD] px-3.5 py-2.5 text-sm text-[#3A2429] placeholder:text-[#BA949B] focus:outline-none focus:ring-2 focus:ring-[#E58A98]"
            />
          </div>

          {/* Category Tags */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-[#7A4D56] flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#D65A69]" />
                <span>หมวดหมู่ / แท็ก (เลือกได้หลายแท็ก)</span>
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {allAvailableTags.map((tag) => {
                const active = selectedTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => toggleComposerTag(tag)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer border ${
                      active
                        ? 'bg-[#D65A69] text-white border-[#D65A69] shadow-xs'
                        : 'bg-[#FFF5F7] text-[#8E5762] border-[#F6DCE1] hover:bg-[#FCE8EB]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={customTagInput}
                onChange={(e) => setCustomTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomTag();
                  }
                }}
                maxLength={35}
                placeholder="เพิ่มแท็กเอง เช่น #สำคัญมาก"
                className="flex-1 rounded-xl border border-[#F2CFD6] bg-[#FFFDFD] px-3 py-1.5 text-xs text-[#3A2429] placeholder:text-[#BA949B] focus:outline-none focus:ring-2 focus:ring-[#E58A98]"
              />
              <button
                type="button"
                onClick={handleAddCustomTag}
                className="rounded-xl bg-[#FCE8EB] hover:bg-[#F8D4DA] text-[#B83E50] text-xs font-semibold px-3 py-1.5 cursor-pointer"
              >
                + แท็ก
              </button>
            </div>
          </div>

          {/* Dynamic Sub-Boxes */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#7A4D56]">
                กล่องข้อความย่อย ({blocks.length} กล่อง)
              </span>
            </div>

            {blocks.map((block, index) => {
              const isCode = block.type === 'code';
              return (
                <div
                  key={block.id}
                  className={`rounded-2xl border p-3 sm:p-3.5 space-y-2.5 transition ${
                    isCode
                      ? 'bg-[#F4F7FB] border-[#CFD9E8]'
                      : 'bg-[#FFF5F7] border-[#F4C4CD]'
                  }`}
                >
                  {/* Box Header Row */}
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold tracking-wide ${
                        isCode
                          ? 'bg-[#1E293B] text-[#E2E8F0]'
                          : 'bg-[#D65A69] text-white'
                      }`}
                    >
                      {isCode ? (
                        <Code2 className="w-3 h-3" />
                      ) : (
                        <FileText className="w-3 h-3" />
                      )}
                      {isCode ? 'CODE' : 'PROMPT'} #{index + 1}
                    </span>

                    <input
                      type="text"
                      value={block.label}
                      onChange={(e) =>
                        handleUpdateBlock(block.id, { label: e.target.value })
                      }
                      maxLength={120}
                      placeholder={
                        isCode
                          ? 'ชื่อกำกับกล่องโค้ด (เช่น App.tsx / Rules)'
                          : 'ชื่อกำกับกล่อง Prompt (เช่น คำสั่งหลัก / เงื่อนไข)'
                      }
                      className={`flex-1 min-w-[140px] rounded-lg border px-2.5 py-1 text-xs font-medium focus:outline-none focus:ring-2 ${
                        isCode
                          ? 'bg-white border-[#CBD5E1] text-[#1E293B] focus:ring-[#64748B]'
                          : 'bg-white border-[#F2CFD6] text-[#3A2429] focus:ring-[#E58A98]'
                      }`}
                    />

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => void handlePasteIntoBlock(block.id)}
                        className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                          isCode
                            ? 'bg-[#E2E8F0] hover:bg-[#CBD5E1] text-[#1E293B]'
                            : 'bg-[#FCE8EB] hover:bg-[#F8D4DA] text-[#B83E50]'
                        }`}
                        title="วางข้อความจากคลิปบอร์ด"
                      >
                        <ClipboardPaste className="w-3.5 h-3.5" />
                        <span>กดวาง (Paste)</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMoveBlock(index, -1)}
                        disabled={index === 0}
                        className="p-1.5 rounded-lg bg-white/80 text-[#7A4D56] hover:bg-white disabled:opacity-35 cursor-pointer"
                        title="เลื่อนขึ้น"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveBlock(index, 1)}
                        disabled={index === blocks.length - 1}
                        className="p-1.5 rounded-lg bg-white/80 text-[#7A4D56] hover:bg-white disabled:opacity-35 cursor-pointer"
                        title="เลื่อนลง"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveBlock(block.id)}
                        className="p-1.5 rounded-lg bg-white/80 text-[#B83E50] hover:bg-[#FCE8EB] cursor-pointer"
                        title="ลบกล่องนี้"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {pasteHintBlockId === block.id && (
                    <p className="text-[11px] text-[#B83E50] bg-white/90 rounded-lg px-2.5 py-1 border border-[#F4C4CD]">
                      เบราว์เซอร์บล็อกสิทธิ์วางอัตโนมัติ กด Ctrl+V หรือแตะค้างที่ช่องด้านล่างเพื่อวางได้เลย
                    </p>
                  )}

                  <textarea
                    ref={(el) => {
                      textareaRefs.current[block.id] = el;
                    }}
                    value={block.content}
                    onChange={(e) =>
                      handleUpdateBlock(block.id, { content: e.target.value })
                    }
                    rows={isCode ? 5 : 4}
                    placeholder={
                      isCode
                        ? '// วางโค้ดที่นี่...'
                        : 'วางพอร์มหรือรายละเอียดที่ต้องการบันทึกที่นี่...'
                    }
                    className={`w-full rounded-xl border p-3 text-xs sm:text-sm leading-relaxed focus:outline-none focus:ring-2 ${
                      isCode
                        ? 'bg-[#1E2433] border-[#334155] text-[#F1F5F9] placeholder:text-[#64748B] font-mono focus:ring-[#64748B]'
                        : 'bg-white border-[#F2CFD6] text-[#3A2429] placeholder:text-[#BA949B] focus:ring-[#E58A98]'
                    }`}
                  />
                </div>
              );
            })}

            {/* Add Block Buttons */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleAddBlock('prompt')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#E58A98] bg-[#FFF5F7] hover:bg-[#FCE8EB] text-[#B83E50] text-xs sm:text-sm font-semibold py-2.5 px-3 transition cursor-pointer"
              >
                <Plus className="w-4 h-4 shrink-0" />
                <span>+ เพิ่มกล่อง Prompt</span>
              </button>
              <button
                type="button"
                onClick={() => handleAddBlock('code')}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-dashed border-[#94A3B8] bg-[#F4F7FB] hover:bg-[#E2E8F0] text-[#1E293B] text-xs sm:text-sm font-semibold py-2.5 px-3 transition cursor-pointer"
              >
                <Code2 className="w-4 h-4 shrink-0" />
                <span>+ เพิ่มกล่อง Code</span>
              </button>
            </div>
          </div>

          {composerNotice && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
                composerNotice.type === 'ok'
                  ? 'bg-[#F0FDF4] text-[#166534] border-[#BBF7D0]'
                  : 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
              }`}
            >
              {composerNotice.text}
            </div>
          )}

          {/* Save Button */}
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveEntry()}
            className="w-full rounded-xl bg-[#D65A69] hover:bg-[#C24958] active:scale-[0.99] disabled:opacity-60 text-white font-bold text-sm sm:text-base py-3 shadow-sm transition cursor-pointer"
          >
            {saving
              ? 'กำลังบันทึก...'
              : editingId
              ? 'บันทึกการแก้ไขหัวข้อ'
              : 'บันทึกหัวข้อ'}
          </button>
        </section>

        {/* Search & Tag Filter */}
        <section className="space-y-3">
          <div className="bg-white rounded-2xl border border-[#F6DCE1] p-3.5 space-y-3 shadow-xs">
            <div className="relative">
              <Search className="w-4 h-4 text-[#BA8A93] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                placeholder="ค้นหาชื่อหัวข้อ แท็ก หรือข้อความในพอร์ม / โค้ด..."
                className="w-full rounded-xl border border-[#F2CFD6] bg-[#FFFDFD] pl-9 pr-3 py-2 text-sm text-[#3A2429] placeholder:text-[#BA949B] focus:outline-none focus:ring-2 focus:ring-[#E58A98]"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setFilterTag('ALL')}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition cursor-pointer ${
                  filterTag === 'ALL'
                    ? 'bg-[#3A2429] text-white'
                    : 'bg-[#FFF5F7] text-[#8E5762] hover:bg-[#FCE8EB]'
                }`}
              >
                ทั้งหมด ({entries.length})
              </button>
              {allAvailableTags.map((tag) => {
                const active = filterTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setFilterTag(active ? 'ALL' : tag)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'bg-[#D65A69] text-white'
                        : 'bg-[#FFF5F7] text-[#8E5762] hover:bg-[#FCE8EB]'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          {syncError && (
            <div className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] px-4 py-3 text-xs">
              {syncError}
            </div>
          )}

          {/* Accordion List */}
          {loading ? (
            <div className="bg-white rounded-2xl border border-[#F6DCE1] p-6 text-center text-sm text-[#9A6B74]">
              กำลังโหลดคลังเก็บพอร์ม...
            </div>
          ) : filteredEntries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#F6DCE1] p-8 text-center space-y-1">
              <p className="text-sm font-semibold text-[#7A4D56]">
                {entries.length === 0
                  ? 'ยังไม่มีหัวข้อในคลังส่วนตัว'
                  : 'ไม่พบหัวข้อที่ตรงกับการค้นหา'}
              </p>
              <p className="text-xs text-[#A57B83]">
                วาง Prompt หรือ Code ที่กล่องด้านบนแล้วกดบันทึกได้เลย
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredEntries.map((entry) => {
                const isOpen = Boolean(expandedIds[entry.id]);
                const promptCount = (entry.blocks || []).filter(
                  (b) => b.type === 'prompt'
                ).length;
                const codeCount = (entry.blocks || []).filter(
                  (b) => b.type === 'code'
                ).length;
                const geminiCopied = copiedKey === `gemini_${entry.id}`;

                return (
                  <article
                    key={entry.id}
                    className="bg-white rounded-2xl border border-[#F6DCE1] shadow-xs overflow-hidden"
                  >
                    {/* Accordion Header */}
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedIds((prev) => ({
                          ...prev,
                          [entry.id]: !prev[entry.id],
                        }))
                      }
                      className="w-full text-left px-4 py-3.5 flex items-start justify-between gap-3 hover:bg-[#FFF9FA] transition cursor-pointer"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <h3 className="text-sm sm:text-base font-bold text-[#3A2429] break-words">
                          {entry.title}
                        </h3>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {(entry.tags || []).map((t) => (
                            <span
                              key={t}
                              className="rounded-md bg-[#FCE8EB] text-[#B83E50] px-2 py-0.5 text-[11px] font-medium"
                            >
                              {t}
                            </span>
                          ))}
                          <span className="text-[11px] text-[#8E5762] font-medium">
                            · {promptCount} Prompt
                            {codeCount > 0 ? ` · ${codeCount} Code` : ''}
                          </span>
                          {entry.updatedAtMs ? (
                            <span className="text-[11px] text-[#B38890]">
                              · {formatThaiTimestamp(entry.updatedAtMs)}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <span className="mt-0.5 shrink-0 p-1.5 rounded-lg bg-[#FFF5F7] text-[#B83E50]">
                        {isOpen ? (
                          <ChevronUp className="w-4 h-4" />
                        ) : (
                          <ChevronDown className="w-4 h-4" />
                        )}
                      </span>
                    </button>

                    {/* Expanded Content */}
                    {isOpen && (
                      <div className="border-t border-[#F6DCE1] px-4 py-4 space-y-3 bg-[#FFFCFD]">
                        {/* Gemini Bundle Action */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
                          <button
                            type="button"
                            onClick={() => void handleCopyGeminiBundle(entry)}
                            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-bold shadow-xs transition cursor-pointer ${
                              geminiCopied
                                ? 'bg-[#16A34A] text-white'
                                : 'bg-linear-to-r from-[#D65A69] to-[#E27483] hover:opacity-95 text-white'
                            }`}
                          >
                            {geminiCopied ? (
                              <Check className="w-4 h-4 shrink-0" />
                            ) : (
                              <Sparkles className="w-4 h-4 shrink-0" />
                            )}
                            <span>
                              {geminiCopied
                                ? 'คัดลอกชุดคำสั่งส่ง Gemini แล้ว ✓'
                                : 'รวบรวมทั้งหมดส่งให้ Gemini'}
                            </span>
                          </button>

                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleStartEdit(entry)}
                              className="inline-flex items-center gap-1 rounded-xl bg-[#FFF2F4] hover:bg-[#FCE8EB] text-[#7A4D56] px-3 py-2 text-xs font-semibold cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>แก้ไข</span>
                            </button>

                            {confirmDeleteId === entry.id ? (
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteEntry(entry.id)}
                                  className="rounded-xl bg-[#DC2626] text-white px-3 py-2 text-xs font-bold cursor-pointer"
                                >
                                  ยืนยันลบ
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-xl bg-[#F3F4F6] text-[#4B5563] px-2.5 py-2 text-xs cursor-pointer"
                                >
                                  ยกเลิก
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(entry.id)}
                                className="inline-flex items-center gap-1 rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#B91C1C] px-3 py-2 text-xs font-semibold cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>ลบ</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Ordered Sub-Boxes */}
                        <div className="space-y-3">
                          {(entry.blocks || []).map((blk, idx) => {
                            const isCode = blk.type === 'code';
                            const copyId = `${entry.id}_${blk.id || idx}`;
                            const isCopied = copiedKey === copyId;

                            return (
                              <div
                                key={blk.id || idx}
                                className={`rounded-2xl border overflow-hidden ${
                                  isCode
                                    ? 'border-[#CBD5E1] bg-[#161B26]'
                                    : 'border-[#F4C4CD] bg-[#FFF5F7]'
                                }`}
                              >
                                <div
                                  className={`flex items-center justify-between gap-2 px-3.5 py-2 border-b ${
                                    isCode
                                      ? 'bg-[#EEF2F8] border-[#CBD5E1] text-[#1E293B]'
                                      : 'bg-[#FCE8EB] border-[#F4C4CD] text-[#7A3542]'
                                  }`}
                                >
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0 ${
                                        isCode
                                          ? 'bg-[#1E293B] text-white'
                                          : 'bg-[#D65A69] text-white'
                                      }`}
                                    >
                                      {isCode ? (
                                        <Code2 className="w-3 h-3" />
                                      ) : (
                                        <FileText className="w-3 h-3" />
                                      )}
                                      {isCode ? 'CODE' : 'PROMPT'}
                                    </span>
                                    <span className="text-xs font-bold truncate">
                                      {blk.label ||
                                        `${isCode ? 'Code' : 'Prompt'} #${idx + 1}`}
                                    </span>
                                  </div>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleCopyBlock(copyId, blk.content)
                                    }
                                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold shrink-0 transition cursor-pointer ${
                                      isCopied
                                        ? 'bg-[#16A34A] text-white'
                                        : isCode
                                        ? 'bg-white hover:bg-[#E2E8F0] text-[#1E293B] border border-[#CBD5E1]'
                                        : 'bg-white hover:bg-[#FFF9FA] text-[#B83E50] border border-[#F2CFD6]'
                                    }`}
                                  >
                                    {isCopied ? (
                                      <Check className="w-3.5 h-3.5" />
                                    ) : (
                                      <Copy className="w-3.5 h-3.5" />
                                    )}
                                    <span>{isCopied ? 'คัดลอกแล้ว' : 'Copy'}</span>
                                  </button>
                                </div>

                                <pre
                                  className={`p-3.5 text-xs sm:text-sm whitespace-pre-wrap break-words leading-relaxed overflow-x-auto ${
                                    isCode
                                      ? 'font-mono text-[#E2E8F0]'
                                      : 'font-sans text-[#3A2429]'
                                  }`}
                                >
                                  {blk.content}
                                </pre>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
