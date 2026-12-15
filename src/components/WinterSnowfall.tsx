import React from 'react';

type ParticleKind = 'flake' | 'crystal' | 'star' | 'tree';

interface SnowParticle {
  id: number;
  kind: ParticleKind;
  leftClass: string;
  sizeClass: string;
  fallDurationClass: string;
  delayClass: string;
  swayClass: string;
  opacityClass: string;
  hideOnMobile?: boolean;
}

const SNOW_PARTICLES: SnowParticle[] = [
  {
    id: 1,
    kind: 'crystal',
    leftClass: 'left-[3%]',
    sizeClass: 'w-5 h-5 sm:w-6 sm:h-6',
    fallDurationClass: '[animation-duration:13s]',
    delayClass: '[animation-delay:-2s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-90',
  },
  {
    id: 2,
    kind: 'flake',
    leftClass: 'left-[7%]',
    sizeClass: 'w-2.5 h-2.5',
    fallDurationClass: '[animation-duration:9.5s]',
    delayClass: '[animation-delay:-6.5s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-85',
  },
  {
    id: 3,
    kind: 'star',
    leftClass: 'left-[11%]',
    sizeClass: 'w-4 h-4 sm:w-5 sm:h-5',
    fallDurationClass: '[animation-duration:11.5s]',
    delayClass: '[animation-delay:-4s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-95',
  },
  {
    id: 4,
    kind: 'flake',
    leftClass: 'left-[15%]',
    sizeClass: 'w-3 h-3',
    fallDurationClass: '[animation-duration:10.5s]',
    delayClass: '[animation-delay:-9s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-80',
    hideOnMobile: true,
  },
  {
    id: 5,
    kind: 'crystal',
    leftClass: 'left-[19%]',
    sizeClass: 'w-4 h-4 sm:w-5 sm:h-5',
    fallDurationClass: '[animation-duration:14.5s]',
    delayClass: '[animation-delay:-1s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-90',
  },
  {
    id: 6,
    kind: 'flake',
    leftClass: 'left-[23%]',
    sizeClass: 'w-2 h-2',
    fallDurationClass: '[animation-duration:8.8s]',
    delayClass: '[animation-delay:-5.2s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-90',
  },
  {
    id: 7,
    kind: 'star',
    leftClass: 'left-[27%]',
    sizeClass: 'w-3.5 h-3.5 sm:w-4 sm:h-4',
    fallDurationClass: '[animation-duration:12s]',
    delayClass: '[animation-delay:-7.8s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-90',
  },
  {
    id: 8,
    kind: 'crystal',
    leftClass: 'left-[31%]',
    sizeClass: 'w-5 h-5 sm:w-7 sm:h-7',
    fallDurationClass: '[animation-duration:15.5s]',
    delayClass: '[animation-delay:-11s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-85',
    hideOnMobile: true,
  },
  {
    id: 9,
    kind: 'flake',
    leftClass: 'left-[35%]',
    sizeClass: 'w-2.5 h-2.5',
    fallDurationClass: '[animation-duration:9.2s]',
    delayClass: '[animation-delay:-3.4s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-95',
  },
  {
    id: 10,
    kind: 'star',
    leftClass: 'left-[39%]',
    sizeClass: 'w-4 h-4 sm:w-5 sm:h-5',
    fallDurationClass: '[animation-duration:11s]',
    delayClass: '[animation-delay:-8.5s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-90',
  },
  {
    id: 11,
    kind: 'flake',
    leftClass: 'left-[43%]',
    sizeClass: 'w-3 h-3',
    fallDurationClass: '[animation-duration:10.8s]',
    delayClass: '[animation-delay:-0.8s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-85',
    hideOnMobile: true,
  },
  {
    id: 12,
    kind: 'crystal',
    leftClass: 'left-[47%]',
    sizeClass: 'w-4 h-4 sm:w-6 sm:h-6',
    fallDurationClass: '[animation-duration:13.8s]',
    delayClass: '[animation-delay:-5.7s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-90',
  },
  {
    id: 13,
    kind: 'flake',
    leftClass: 'left-[51%]',
    sizeClass: 'w-2 h-2',
    fallDurationClass: '[animation-duration:8.5s]',
    delayClass: '[animation-delay:-4.5s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-85',
  },
  {
    id: 14,
    kind: 'star',
    leftClass: 'left-[55%]',
    sizeClass: 'w-4 h-4 sm:w-5 sm:h-5',
    fallDurationClass: '[animation-duration:12.6s]',
    delayClass: '[animation-delay:-10.2s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-95',
  },
  {
    id: 15,
    kind: 'flake',
    leftClass: 'left-[59%]',
    sizeClass: 'w-2.5 h-2.5',
    fallDurationClass: '[animation-duration:9.8s]',
    delayClass: '[animation-delay:-2.9s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-85',
    hideOnMobile: true,
  },
  {
    id: 16,
    kind: 'crystal',
    leftClass: 'left-[63%]',
    sizeClass: 'w-5 h-5 sm:w-6 sm:h-6',
    fallDurationClass: '[animation-duration:14.2s]',
    delayClass: '[animation-delay:-7.1s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-90',
  },
  {
    id: 17,
    kind: 'flake',
    leftClass: 'left-[67%]',
    sizeClass: 'w-3 h-3',
    fallDurationClass: '[animation-duration:10.2s]',
    delayClass: '[animation-delay:-1.5s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-90',
  },
  {
    id: 18,
    kind: 'star',
    leftClass: 'left-[71%]',
    sizeClass: 'w-3.5 h-3.5 sm:w-4 sm:h-4',
    fallDurationClass: '[animation-duration:11.8s]',
    delayClass: '[animation-delay:-6.1s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-95',
  },
  {
    id: 19,
    kind: 'crystal',
    leftClass: 'left-[75%]',
    sizeClass: 'w-4 h-4 sm:w-5 sm:h-5',
    fallDurationClass: '[animation-duration:15s]',
    delayClass: '[animation-delay:-3.8s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-85',
    hideOnMobile: true,
  },
  {
    id: 20,
    kind: 'flake',
    leftClass: 'left-[79%]',
    sizeClass: 'w-2 h-2',
    fallDurationClass: '[animation-duration:9s]',
    delayClass: '[animation-delay:-8.1s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-90',
  },
  {
    id: 21,
    kind: 'star',
    leftClass: 'left-[83%]',
    sizeClass: 'w-4 h-4 sm:w-5 sm:h-5',
    fallDurationClass: '[animation-duration:12.4s]',
    delayClass: '[animation-delay:-4.9s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-95',
  },
  {
    id: 22,
    kind: 'flake',
    leftClass: 'left-[87%]',
    sizeClass: 'w-3 h-3',
    fallDurationClass: '[animation-duration:10.6s]',
    delayClass: '[animation-delay:-11.4s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-85',
  },
  {
    id: 23,
    kind: 'crystal',
    leftClass: 'left-[91%]',
    sizeClass: 'w-5 h-5 sm:w-6 sm:h-6',
    fallDurationClass: '[animation-duration:13.4s]',
    delayClass: '[animation-delay:-6.8s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-90',
  },
  {
    id: 24,
    kind: 'flake',
    leftClass: 'left-[95%]',
    sizeClass: 'w-2.5 h-2.5',
    fallDurationClass: '[animation-duration:9.4s]',
    delayClass: '[animation-delay:-2.3s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-85',
  },
  {
    id: 25,
    kind: 'star',
    leftClass: 'left-[14%]',
    sizeClass: 'w-3.5 h-3.5 sm:w-4 sm:h-4',
    fallDurationClass: '[animation-duration:16s]',
    delayClass: '[animation-delay:-13s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-85',
    hideOnMobile: true,
  },
  {
    id: 26,
    kind: 'crystal',
    leftClass: 'left-[41%]',
    sizeClass: 'w-4 h-4 sm:w-5 sm:h-5',
    fallDurationClass: '[animation-duration:16.5s]',
    delayClass: '[animation-delay:-14.2s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-85',
  },
  {
    id: 27,
    kind: 'flake',
    leftClass: 'left-[65%]',
    sizeClass: 'w-2.5 h-2.5',
    fallDurationClass: '[animation-duration:11.2s]',
    delayClass: '[animation-delay:-9.7s]',
    swayClass: 'animate-snow-sway-right',
    opacityClass: 'opacity-90',
    hideOnMobile: true,
  },
  {
    id: 28,
    kind: 'crystal',
    leftClass: 'left-[85%]',
    sizeClass: 'w-4 h-4 sm:w-5 sm:h-5',
    fallDurationClass: '[animation-duration:14.8s]',
    delayClass: '[animation-delay:-0.4s]',
    swayClass: 'animate-snow-sway-left',
    opacityClass: 'opacity-90',
  },
  {
    id: 29,
    kind: 'tree',
    leftClass: 'left-[9%]',
    sizeClass: 'w-5 h-5 sm:w-6 sm:h-6',
    fallDurationClass: '[animation-duration:15.2s]',
    delayClass: '[animation-delay:-3.1s]',
    swayClass: 'animate-tree-sway',
    opacityClass: 'opacity-90',
  },
  {
    id: 30,
    kind: 'tree',
    leftClass: 'left-[29%]',
    sizeClass: 'w-5 h-5 sm:w-7 sm:h-7',
    fallDurationClass: '[animation-duration:16.8s]',
    delayClass: '[animation-delay:-9.4s]',
    swayClass: 'animate-tree-sway',
    opacityClass: 'opacity-90',
    hideOnMobile: true,
  },
  {
    id: 31,
    kind: 'tree',
    leftClass: 'left-[49%]',
    sizeClass: 'w-5 h-5 sm:w-6 sm:h-6',
    fallDurationClass: '[animation-duration:14.4s]',
    delayClass: '[animation-delay:-12.1s]',
    swayClass: 'animate-tree-sway',
    opacityClass: 'opacity-95',
  },
  {
    id: 32,
    kind: 'tree',
    leftClass: 'left-[69%]',
    sizeClass: 'w-5 h-5 sm:w-7 sm:h-7',
    fallDurationClass: '[animation-duration:15.9s]',
    delayClass: '[animation-delay:-5.8s]',
    swayClass: 'animate-tree-sway',
    opacityClass: 'opacity-90',
    hideOnMobile: true,
  },
  {
    id: 33,
    kind: 'tree',
    leftClass: 'left-[89%]',
    sizeClass: 'w-5 h-5 sm:w-6 sm:h-6',
    fallDurationClass: '[animation-duration:14.9s]',
    delayClass: '[animation-delay:-7.6s]',
    swayClass: 'animate-tree-sway',
    opacityClass: 'opacity-95',
  },
];

function IceCrystalSvg({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`w-full h-full drop-shadow-[0_0_4px_rgba(96,165,250,0.85)] ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 2V22M3.34 7L20.66 17M20.66 7L3.34 17"
        stroke="#FFFFFF"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M9.6 4.4L12 6.8L14.4 4.4M9.6 19.6L12 17.2L14.4 19.6M4.7 10.2L7.8 9.6L6.9 6.5M19.3 13.8L16.2 14.4L17.1 17.5M17.1 6.5L16.2 9.6L19.3 10.2M6.9 17.5L7.8 14.4L4.7 13.8"
        stroke="#FFFFFF"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="1.6" fill="#E0F2FE" />
    </svg>
  );
}

function BurstStarSvg({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`w-full h-full drop-shadow-[0_0_5px_rgba(125,211,252,0.95)] ${className}`}
      aria-hidden="true"
    >
      <path
        d="M12 1.5L14.1 9.9L22.5 12L14.1 14.1L12 22.5L9.9 14.1L1.5 12L9.9 9.9L12 1.5Z"
        fill="#FFFFFF"
        stroke="#BAE6FD"
        strokeWidth="0.9"
        strokeLinejoin="round"
      />
      <path
        d="M6 6L9.5 9.5M18 6L14.5 9.5M6 18L9.5 14.5M18 18L14.5 14.5"
        stroke="#FFFFFF"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="1.4" fill="#FEF9C3" />
    </svg>
  );
}

function ChristmasTreeSvg({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={`w-full h-full drop-shadow-[0_1px_3px_rgba(56,133,117,0.35)] ${className}`}
      aria-hidden="true"
    >
      {/* Tiny top star */}
      <path
        d="M12 1.6L12.7 3.2L14.4 3.4L13.1 4.5L13.5 6.1L12 5.2L10.5 6.1L10.9 4.5L9.6 3.4L11.3 3.2L12 1.6Z"
        fill="#FBBF24"
        stroke="#FFFFFF"
        strokeWidth="0.6"
        strokeLinejoin="round"
      />
      {/* Trunk */}
      <rect x="10.6" y="18.2" width="2.8" height="3.2" rx="0.8" fill="#9C6B49" />
      {/* Frosted pine tiers */}
      <path
        d="M12 5.4L6.6 11.4H9.1L5.2 15.6H8.3L4.4 19H19.6L15.7 15.6H18.8L14.9 11.4H17.4L12 5.4Z"
        fill="#479C84"
        stroke="#FFFFFF"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* White snow dusting on branches */}
      <path
        d="M9.6 8.8C10.5 9.4 11.3 9.2 12 8.7C12.7 9.2 13.5 9.4 14.4 8.8M7.6 13.3C8.8 14 10 13.8 11.2 13.2M12.8 13.2C14 13.8 15.2 14 16.4 13.3"
        stroke="#FFFFFF"
        strokeWidth="1.15"
        strokeLinecap="round"
      />
      {/* Subtle festive ornaments */}
      <circle cx="10.2" cy="16.4" r="0.9" fill="#FCA5A5" />
      <circle cx="14.1" cy="16.8" r="0.9" fill="#FDE68A" />
      <circle cx="12.2" cy="11.5" r="0.8" fill="#FFFFFF" />
    </svg>
  );
}

export const WinterSnowfall: React.FC = () => {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-20 pointer-events-none overflow-hidden select-none"
    >
      {SNOW_PARTICLES.map((p) => (
        <div
          key={p.id}
          className={`absolute top-0 ${p.leftClass} ${
            p.hideOnMobile ? 'hidden sm:block' : ''
          } animate-snow-fall ${p.fallDurationClass} ${p.delayClass}`}
        >
          <div className={`${p.swayClass} ${p.opacityClass}`}>
            <div className={p.sizeClass}>
              {p.kind === 'flake' && (
                <div className="w-full h-full rounded-full bg-white shadow-[0_0_7px_rgba(125,211,252,0.95),0_0_2px_rgba(56,189,248,0.75)]" />
              )}
              {p.kind === 'crystal' && <IceCrystalSvg />}
              {p.kind === 'star' && (
                <BurstStarSvg className="animate-star-twinkle" />
              )}
              {p.kind === 'tree' && <ChristmasTreeSvg />}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
