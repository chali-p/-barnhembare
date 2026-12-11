import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, FolderOpen, RefreshCw, RotateCcw } from 'lucide-react';
import { DeviceMode } from '../types';
import { compressImageFile, compressVideoFrame } from '../utils/imageCompress';
import { BearAlertBox } from './BearIcons';

interface CameraCaptureProps {
  deviceMode: DeviceMode;
  photoDataUrl: string;
  onCapture: (dataUrl: string) => void;
  label?: string;
  maxDimension?: number;
  quality?: number;
}

export function CameraCapture({
  deviceMode,
  photoDataUrl,
  onCapture,
  label = 'ถ่ายรูปยืนยันตัวตน',
  maxDimension = 800,
  quality = 0.75,
}: CameraCaptureProps) {
  // Default to rear camera as requested
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [streamActive, setStreamActive] = useState(false);
  const [cameraBlocked, setCameraBlocked] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [compressing, setCompressing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cameraFileInputRef = useRef<HTMLInputElement | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setStreamActive(false);
  }, []);

  const startLiveCamera = useCallback(
    async (targetFacing: 'environment' | 'user') => {
      stopStream();
      setCameraError('');
      setCameraBlocked(false);

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraBlocked(true);
        setCameraError(
          deviceMode === 'iphone'
            ? 'LINE บน iPhone ไม่เปิดสิทธิ์กล้องสด ใช้ปุ่ม "เปิดกล้องมือถือ / เลือกรูป" ด้านล่างแทนได้ทันที'
            : 'อุปกรณ์นี้ไม่เปิดกล้องสด กรุณาใช้ปุ่ม "เปิดกล้องมือถือ / เลือกรูป" ด้านล่าง'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: targetFacing },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
        }
        setStreamActive(true);
      } catch {
        setCameraBlocked(true);
        setCameraError(
          deviceMode === 'iphone'
            ? 'เบราว์เซอร์ iPhone/LINE บล็อกกล้องสด ใช้ปุ่ม "เปิดกล้องมือถือ / เลือกรูป" ด้านล่างแทนได้เลย'
            : 'ไม่สามารถเปิดกล้องสดได้ กรุณาใช้ปุ่ม "เปิดกล้องมือถือ / เลือกรูป" ด้านล่าง'
        );
      }
    },
    [deviceMode, stopStream]
  );

  useEffect(() => {
    if (photoDataUrl) {
      stopStream();
      return;
    }
    void startLiveCamera(facingMode);

    return () => {
      stopStream();
    };
  }, [facingMode, photoDataUrl, deviceMode, startLiveCamera, stopStream]);

  const handleFlipCamera = () => {
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  };

  const handleCaptureFromVideo = () => {
    if (!videoRef.current) return;
    try {
      const dataUrl = compressVideoFrame(videoRef.current, {
        maxDimension,
        quality,
      });
      stopStream();
      onCapture(dataUrl);
    } catch {
      setCameraError('ไม่สามารถบันทึกรูปภาพได้ กรุณาลองอีกครั้ง');
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCompressing(true);
    setCameraError('');
    try {
      const compressed = await compressImageFile(file, {
        maxDimension,
        quality,
      });
      stopStream();
      onCapture(compressed);
    } catch (err) {
      setCameraError(
        err instanceof Error ? err.message : 'ไม่สามารถประมวลผลรูปภาพได้'
      );
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-bold text-[#5C3A21]">{label}</span>
        <span className="text-xs font-medium text-[#7C5C4C]">
          {facingMode === 'environment' ? 'กล้องหลัง (ค่าเริ่มต้น)' : 'กล้องหน้า (เซลฟี่)'}
        </span>
      </div>

      {/* Captured Photo Preview */}
      {photoDataUrl ? (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-2xl border-2 border-[#388575] bg-black/5">
            <img
              src={photoDataUrl}
              alt="ภาพถ่ายยืนยันตัวตน"
              className="w-full max-h-80 object-cover block"
            />
          </div>
          <button
            type="button"
            onClick={() => onCapture('')}
            className="w-full min-h-[46px] rounded-2xl bg-[#FFF3E8] border border-[#EAD5C3] text-sm font-semibold text-[#5C3A21] flex items-center justify-center gap-2 hover:bg-[#FFE8D6] transition-colors"
          >
            <RotateCcw className="w-4 h-4" />
            <span>ถ่ายรูปใหม่อีกครั้ง</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Live WebRTC Preview */}
          {!cameraBlocked && (
            <div className="relative overflow-hidden rounded-2xl border-2 border-[#EAD5C3] bg-[#2B1D16] aspect-[4/3]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className={`w-full h-full object-cover ${
                  facingMode === 'user' ? 'scale-x-[-1]' : ''
                }`}
              />
              {!streamActive && (
                <div className="absolute inset-0 flex items-center justify-center text-white/80 text-sm">
                  กำลังเปิดกล้องสด...
                </div>
              )}
              {streamActive && (
                <button
                  type="button"
                  onClick={handleFlipCamera}
                  className="absolute top-3 right-3 min-h-[38px] px-3 py-1.5 rounded-xl bg-white/90 text-[#5C3A21] border border-[#EAD5C3] text-xs font-bold flex items-center gap-1.5 shadow-sm hover:bg-white transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>สลับกล้องหน้า/หลัง</span>
                </button>
              )}
            </div>
          )}

          {cameraError && (
            <BearAlertBox variant="warning">
              <p className="text-xs sm:text-sm font-medium">{cameraError}</p>
            </BearAlertBox>
          )}

          {/* Dual Camera Options Always Visible Side-by-Side */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Option 1: Live Camera */}
            <button
              type="button"
              disabled={!streamActive || cameraBlocked || compressing}
              onClick={handleCaptureFromVideo}
              className="min-h-[52px] rounded-2xl bg-[#D65A69] text-white px-4 py-2.5 text-sm font-bold flex items-center justify-center gap-2 shadow-xs hover:bg-[#C24A59] active:scale-[0.98] transition-all disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <Camera className="w-4 h-4 shrink-0" />
              <span>ถ่ายจากกล้องสด</span>
            </button>

            {/* Option 2: Native Mobile Camera / File Picker */}
            <button
              type="button"
              disabled={compressing}
              onClick={() => cameraFileInputRef.current?.click()}
              className="min-h-[52px] rounded-2xl bg-[#FFF3E8] border-2 border-[#EAD5C3] text-[#5C3A21] px-4 py-2.5 text-sm font-bold flex items-center justify-center gap-2 hover:bg-[#FFE8D6] active:scale-[0.98] transition-all disabled:opacity-60"
            >
              <FolderOpen className="w-4 h-4 shrink-0 text-[#D65A69]" />
              <span>
                {compressing
                  ? 'กำลังย่อขนาดรูป...'
                  : 'เปิดกล้องมือถือ / เลือกรูป'}
              </span>
            </button>
          </div>

          {!cameraBlocked && !streamActive && (
            <button
              type="button"
              onClick={handleFlipCamera}
              className="w-full min-h-[40px] rounded-xl bg-white border border-[#EAD5C3] text-xs font-semibold text-[#7C5C4C] flex items-center justify-center gap-1.5 hover:bg-[#FFF9F2]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>สลับกล้องหน้า/หลัง</span>
            </button>
          )}

          {/* Native Camera Capture Input for mobile & LINE In-App Browser compatibility */}
          <input
            ref={cameraFileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>
      )}
    </div>
  );
}
