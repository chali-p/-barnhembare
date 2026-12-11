import React from 'react';
import { PastelTheme } from '../pastelThemes';
import { BearAvatar, PeekingBearCorner } from './BearIcons';

interface AnywhereDoorProps {
  theme: PastelTheme;
  isOpen?: boolean;
  openGreeting?: string;
  upperPanel: React.ReactNode;
  lowerPanel: React.ReactNode;
  footer?: React.ReactNode;
}

/**
 * Large Doraemon-style freestanding single Anywhere Door ("ประตูโดเราม่อน 1 ใบ")
 * with thick pastel frame, upper & lower recessed door panels, big round golden doorknob,
 * wide bottom threshold step, and 3D swing-open reveal when PIN unlocks.
 */
export function AnywhereDoor({
  theme,
  isOpen = false,
  openGreeting,
  upperPanel,
  lowerPanel,
  footer,
}: AnywhereDoorProps) {
  const { doorFrameStyle } = theme;

  return (
    <div className="relative pt-16 sm:pt-[70px] w-full max-w-[430px] mx-auto select-none">
      {/* BARNHEM Santa-Hat Bear peeking over the top of the door frame */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
        <PeekingBearCorner className="w-32 h-22 sm:w-36 sm:h-24" />
      </div>

      {/* Outer Freestanding Door Frame (Original Size) */}
      <div
        className="relative rounded-t-[28px] rounded-b-xl border-[3px] border-[#4A2E20] p-2.5 sm:p-3.5 pb-2 shadow-[0_14px_30px_-10px_rgba(74,46,32,0.22)]"
        style={{ backgroundColor: doorFrameStyle.frameBg }}
      >
        {/* Inner Doorway Cavity (revealed when door swings open!) */}
        <div
          className="relative rounded-t-[18px] rounded-b-md border-[2.5px] border-[#4A2E20] overflow-hidden"
          style={{
            backgroundColor: doorFrameStyle.glowColor,
            perspective: '1300px',
          }}
        >
          {/* Magical Warm Light Behind Door when Opening */}
          <div
            className={`absolute inset-0 flex flex-col items-center justify-center p-6 text-center transition-opacity duration-300 ${
              isOpen ? 'opacity-100 z-10' : 'opacity-0 pointer-events-none'
            }`}
            style={{
              background: `radial-gradient(circle at center, #FFFFFF 0%, ${doorFrameStyle.glowColor} 70%)`,
            }}
          >
            <div className="w-24 h-24 rounded-full bg-white/90 border-2 border-[#4A2E20]/15 flex items-center justify-center shadow-sm mb-4 animate-bear-happy">
              <BearAvatar className="w-20 h-20" />
            </div>
            <p className="text-sm font-bold text-[#7C5C4C]">กำลังเปิดประตู...</p>
            <h2 className="mt-1 text-2xl font-bold text-[#4A2E20] font-display">
              {openGreeting || 'ยินดีต้อนรับ!'}
            </h2>
          </div>

          {/* The Single Swinging Door Leaf */}
          <div
            className="relative transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] origin-left"
            style={{
              backgroundColor: doorFrameStyle.leafBg,
              transform: isOpen ? 'rotateY(-82deg)' : 'rotateY(0deg)',
              transformStyle: 'preserve-3d',
            }}
          >
            {/* Hinges on left edge */}
            <div
              aria-hidden="true"
              className="absolute left-0 top-14 w-1.5 h-8 rounded-r-full bg-[#4A2E20]/80"
            />
            <div
              aria-hidden="true"
              className="absolute left-0 bottom-20 w-1.5 h-8 rounded-r-full bg-[#4A2E20]/80"
            />

            {/* BIG Iconic Doraemon-style Cartoon Doorknob / Handle on Right Edge */}
            <div
              aria-hidden="true"
              className="absolute right-1.5 sm:right-2 top-1/2 -translate-y-1/2 z-20 flex items-center"
            >
              {/* Brass Latch Plate */}
              <div className="relative w-7 h-14 rounded-full bg-[#E5A93B] border-[3px] border-[#4A2E20] flex items-center justify-center shadow-sm">
                {/* Keyhole detail at bottom of plate */}
                <div className="absolute bottom-1.5 w-1.5 h-2.5 rounded-full bg-[#4A2E20]" />
                {/* Big Round Cartoon Sphere Doorknob */}
                <div
                  className="w-11 h-11 sm:w-12 sm:h-12 -ml-4 rounded-full border-[3.5px] border-[#4A2E20] shadow-[0_4px_0_rgba(74,46,32,0.28)] relative shrink-0"
                  style={{
                    background:
                      'radial-gradient(circle at 32% 28%, #FFF7BA 0%, #F7C948 38%, #DE9B24 85%, #B87914 100%)',
                  }}
                >
                  {/* Glossy cartoon shine */}
                  <span className="absolute top-1.5 left-2 w-3.5 h-2.5 rounded-full bg-white/90 -rotate-25" />
                  <span className="absolute top-4 left-1.5 w-1.5 h-1.5 rounded-full bg-white/75" />
                </div>
              </div>
            </div>

            {/* Door Interior Content (Upper Recessed Panel + Lower Recessed Panel) */}
            <div className="p-3 sm:p-4 pr-14 sm:pr-16 space-y-3">
              {/* Upper Door Panel */}
              <div
                className="rounded-2xl border-2 p-3.5 sm:p-4 shadow-inner"
                style={{
                  backgroundColor: doorFrameStyle.panelBg,
                  borderColor: doorFrameStyle.panelBorder,
                }}
              >
                {upperPanel}
              </div>

              {/* Lower Door Panel */}
              <div
                className="rounded-2xl border-2 p-3.5 sm:p-4 shadow-inner"
                style={{
                  backgroundColor: doorFrameStyle.panelBg,
                  borderColor: doorFrameStyle.panelBorder,
                }}
              >
                {lowerPanel}
              </div>

              {footer && <div className="pt-0.5">{footer}</div>}
            </div>
          </div>
        </div>
      </div>

      {/* Iconic Doraemon Anywhere Door Bottom Step / Threshold */}
      <div
        aria-hidden="true"
        className="mx-[-8px] sm:mx-[-12px] h-4 rounded-lg border-[3px] border-[#4A2E20] shadow-sm"
        style={{ backgroundColor: doorFrameStyle.stepBg }}
      />
    </div>
  );
}
