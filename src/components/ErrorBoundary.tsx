import React from 'react';
import { BearAvatar } from './BearIcons';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  State
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
    };
  }

  componentDidCatch(error: Error) {
    console.error('BARNHEM ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#FFF9F2] flex items-center justify-center p-6">
          <div className="w-full max-w-md rounded-3xl bg-white border border-[#EDD8C7] p-8 text-center shadow-sm">
            <BearAvatar className="w-20 h-20 mx-auto mb-4" />
            <h1 className="text-xl font-bold text-[#4A2E20] font-display">
              อุ๊ย! น้องหมีสะดุดนิดหน่อย
            </h1>
            <p className="mt-2 text-sm text-[#7C5C4C] break-words">
              ระบบขัดข้องชั่วคราว กรุณาลองโหลดหน้าใหม่อีกครั้ง
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 w-full min-h-[48px] rounded-2xl bg-[#4A2E20] text-white font-semibold px-6 py-3 hover:bg-[#3A2318] transition-colors"
            >
              โหลดหน้าใหม่
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
