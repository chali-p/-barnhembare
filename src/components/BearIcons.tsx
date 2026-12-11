import React from 'react';

export function BearAvatar({ className = 'w-12 h-12' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 120 120"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Ears */}
      <circle cx="29" cy="40" r="14" fill="#B9855D" stroke="#5B3726" strokeWidth="3.5" />
      <circle cx="29" cy="40" r="7.5" fill="#F6D8BD" />
      <circle cx="91" cy="40" r="14" fill="#B9855D" stroke="#5B3726" strokeWidth="3.5" />
      <circle cx="91" cy="40" r="7.5" fill="#F6D8BD" />
      {/* Head */}
      <ellipse cx="60" cy="65" rx="35" ry="30" fill="#B9855D" stroke="#5B3726" strokeWidth="3.5" />
      {/* Santa Hat */}
      <path
        d="M36 42C36 22 50 11 68 12C82 13 92 22 95 33L82 39C74 34 45 34 36 42Z"
        fill="#DE4E4E"
        stroke="#5B3726"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <circle cx="97" cy="34" r="7.5" fill="#FFFDF9" stroke="#5B3726" strokeWidth="2.8" />
      <path
        d="M31 42C31 36 43 34 60 34C77 34 89 36 89 42C89 47 77 48 60 48C43 48 31 47 31 42Z"
        fill="#FFFDF9"
        stroke="#5B3726"
        strokeWidth="3"
      />
      {/* Snout */}
      <ellipse cx="60" cy="73" rx="13.5" ry="10.5" fill="#F7DFC7" />
      {/* Eyes */}
      <circle cx="44" cy="62" r="4.5" fill="#331D12" />
      <circle cx="42.5" cy="60.3" r="1.5" fill="#FFFFFF" />
      <circle cx="76" cy="62" r="4.5" fill="#331D12" />
      <circle cx="74.5" cy="60.3" r="1.5" fill="#FFFFFF" />
      {/* Blush */}
      <ellipse cx="34" cy="70" rx="6" ry="3.5" fill="#F09BA3" opacity="0.85" />
      <ellipse cx="86" cy="70" rx="6" ry="3.5" fill="#F09BA3" opacity="0.85" />
      {/* Nose & Smile */}
      <ellipse cx="60" cy="68.5" rx="4.8" ry="3.3" fill="#5B3726" />
      <path
        d="M54 75.5C55.6 78.2 58.6 78.2 60 75.5C61.4 78.2 64.4 78.2 66 75.5"
        stroke="#5B3726"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Cozy Red Scarf */}
      <path
        d="M34 91C43 96 77 96 86 91C89 96 87 103 82 104C70 106 50 106 38 104C33 103 31 96 34 91Z"
        fill="#DE4E4E"
        stroke="#5B3726"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M71 96L76 112L86 110L82 95"
        fill="#DE4E4E"
        stroke="#5B3726"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BearPawIcon({ className = 'w-5 h-5' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      className={className}
      fill="currentColor"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <circle cx="17" cy="24" r="6" />
      <circle cx="32" cy="17" r="6.5" />
      <circle cx="47" cy="24" r="6" />
      <path d="M32 29C22 29 15 36 16 44C17 51 24 54 32 54C40 54 47 51 48 44C49 36 42 29 32 29Z" />
    </svg>
  );
}

export function PeekingBearCorner({ className = 'w-36 h-24' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 180 120"
      className={className}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      {/* Ears */}
      <circle cx="46" cy="46" r="18" fill="#B9855D" stroke="#5B3726" strokeWidth="3.8" />
      <circle cx="46" cy="46" r="9.5" fill="#F6D8BD" />
      <circle cx="134" cy="46" r="18" fill="#B9855D" stroke="#5B3726" strokeWidth="3.8" />
      <circle cx="134" cy="46" r="9.5" fill="#F6D8BD" />

      {/* Bear Head matching Home Page Bear */}
      <ellipse cx="90" cy="76" rx="46" ry="37" fill="#B9855D" stroke="#5B3726" strokeWidth="3.8" />

      {/* Red Santa Hat with White Fluffy Brim & Pom-pom */}
      <path
        d="M54 46C55 21 72 10 95 10C114 10 128 20 135 33L118 43C105 37 68 37 54 46Z"
        fill="#DE4E4E"
        stroke="#5B3726"
        strokeWidth="3.6"
        strokeLinejoin="round"
      />
      <circle cx="138" cy="35" r="9.5" fill="#FFFDF9" stroke="#5B3726" strokeWidth="3.2" />
      <path
        d="M47 46C47 38 63 34 90 34C117 34 133 38 133 46C133 52 117 54 90 54C63 54 47 52 47 46Z"
        fill="#FFFDF9"
        stroke="#5B3726"
        strokeWidth="3.4"
      />

      {/* Snout */}
      <ellipse cx="90" cy="84" rx="17" ry="12.5" fill="#F7DFC7" />

      {/* Shiny Dark Eyes */}
      <circle cx="68" cy="71" r="5.5" fill="#331D12" />
      <circle cx="66" cy="69" r="1.9" fill="#FFFFFF" />
      <circle cx="112" cy="71" r="5.5" fill="#331D12" />
      <circle cx="110" cy="69" r="1.9" fill="#FFFFFF" />

      {/* Pink Blush Cheeks */}
      <ellipse cx="55" cy="81" rx="7.5" ry="4.2" fill="#F09BA3" opacity="0.88" />
      <ellipse cx="125" cy="81" rx="7.5" ry="4.2" fill="#F09BA3" opacity="0.88" />

      {/* Nose & Sweet Bear Smile */}
      <ellipse cx="90" cy="79" rx="5.8" ry="3.8" fill="#5B3726" />
      <path
        d="M82.5 87C84.5 90.2 88.2 90.2 90 87C91.8 90.2 95.5 90.2 97.5 87"
        stroke="#5B3726"
        strokeWidth="3.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Cozy Red Scarf Resting on Door Top */}
      <path
        d="M52 103C64 110 116 110 128 103C132 109 129 116 121 117C103 119 77 119 59 117C51 116 48 109 52 103Z"
        fill="#DE4E4E"
        stroke="#5B3726"
        strokeWidth="3.4"
        strokeLinejoin="round"
      />
      <path
        d="M105 109L110 119L122 118L117 107"
        fill="#DE4E4E"
        stroke="#5B3726"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />

      {/* Cute Paws Gripping Top Edge of Door Frame */}
      <ellipse cx="36" cy="110" rx="13" ry="8.5" fill="#B9855D" stroke="#5B3726" strokeWidth="3.5" />
      <ellipse cx="144" cy="110" rx="13" ry="8.5" fill="#B9855D" stroke="#5B3726" strokeWidth="3.5" />
    </svg>
  );
}

export function HappyBearCelebration({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#4A2E20]/45 backdrop-blur-sm p-6"
      role="status"
      aria-live="polite"
    >
      <div className="relative w-full max-w-sm rounded-3xl bg-[#FFFDF9] border-2 border-[#EDD8C7] p-8 text-center shadow-2xl">
        <div className="mx-auto mb-4 w-32 h-32 flex items-center justify-center animate-bear-happy">
          <svg
            viewBox="0 0 120 120"
            className="w-full h-full"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            {/* Happy sparkles */}
            <path d="M16 28L20 20L24 28L32 32L24 36L20 44L16 36L8 32Z" fill="#F2B84B" />
            <path d="M98 20L101 14L104 20L110 23L104 26L101 32L98 26L92 23Z" fill="#E87A88" />
            {/* Ears */}
            <circle cx="33" cy="34" r="14" fill="#A6744E" stroke="#4A2E20" strokeWidth="3.5" />
            <circle cx="33" cy="34" r="7" fill="#E8C2A2" />
            <circle cx="87" cy="34" r="14" fill="#A6744E" stroke="#4A2E20" strokeWidth="3.5" />
            <circle cx="87" cy="34" r="7" fill="#E8C2A2" />
            {/* Body */}
            <ellipse cx="60" cy="92" rx="26" ry="22" fill="#B6835C" stroke="#4A2E20" strokeWidth="3.5" />
            <ellipse cx="60" cy="93" rx="16" ry="14" fill="#F6DFC9" />
            {/* Heart on belly */}
            <path
              d="M60 101C60 101 50 94.5 50 88.5C50 85.5 52.5 83.5 55.2 83.5C57.3 83.5 59.1 84.8 60 86.5C60.9 84.8 62.7 83.5 64.8 83.5C67.5 83.5 70 85.5 70 88.5C70 94.5 60 101 60 101Z"
              fill="#E57A87"
            />
            {/* Raised cheering arms */}
            <ellipse
              cx="30"
              cy="76"
              rx="10"
              ry="7"
              transform="rotate(-35 30 76)"
              fill="#B6835C"
              stroke="#4A2E20"
              strokeWidth="3.5"
            />
            <ellipse
              cx="90"
              cy="76"
              rx="10"
              ry="7"
              transform="rotate(35 90 76)"
              fill="#B6835C"
              stroke="#4A2E20"
              strokeWidth="3.5"
            />
            {/* Head */}
            <ellipse cx="60" cy="56" rx="34" ry="29" fill="#B6835C" stroke="#4A2E20" strokeWidth="3.5" />
            <ellipse cx="60" cy="64" rx="13" ry="10" fill="#F6DFC9" />
            {/* Happy curved eyes */}
            <path
              d="M41 53C43 48 48 48 50 53"
              stroke="#2F1C12"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            <path
              d="M70 53C72 48 77 48 79 53"
              stroke="#2F1C12"
              strokeWidth="3.5"
              strokeLinecap="round"
            />
            {/* Blush */}
            <ellipse cx="37" cy="60" rx="5.5" ry="3.2" fill="#F09BA3" opacity="0.85" />
            <ellipse cx="83" cy="60" rx="5.5" ry="3.2" fill="#F09BA3" opacity="0.85" />
            {/* Nose & big smile */}
            <ellipse cx="60" cy="59" rx="4.5" ry="3" fill="#4A2E20" />
            <path
              d="M54 66C56 70 64 70 66 66"
              stroke="#4A2E20"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </div>
        <h2 className="text-2xl font-bold text-[#4A2E20] font-display">{title}</h2>
        <p className="mt-2 text-sm text-[#7C5C4C]">{subtitle}</p>
      </div>
    </div>
  );
}

export function BearAlertBox({
  variant = 'info',
  children,
  className = '',
}: {
  variant?: 'info' | 'warning' | 'error' | 'success';
  children: React.ReactNode;
  className?: string;
}) {
  const styles = {
    info: 'bg-[#FFF3E8] border-[#EAD2BE] text-[#4A2E20]',
    warning: 'bg-[#FEF6E0] border-[#F0D395] text-[#6B4416]',
    error: 'bg-[#FCE8EB] border-[#EFAFB7] text-[#8F2835]',
    success: 'bg-[#E3F3EE] border-[#A7DACD] text-[#1F5A4F]',
  }[variant];

  return (
    <div
      className={`relative rounded-2xl border p-4 flex items-start gap-3 ${styles} ${className}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <div className="shrink-0 mt-0.5">
        <BearAvatar className="w-8 h-8" />
      </div>
      <div className="min-w-0 flex-1 text-sm leading-relaxed">{children}</div>
    </div>
  );
}
