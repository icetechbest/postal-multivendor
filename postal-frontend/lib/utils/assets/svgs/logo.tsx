// Genie logo: a magic-lamp badge in the brand yellow plus the "Genie" wordmark.
// The wordmark follows the theme (the app uses Tailwind darkMode: 'class'), the badge works on both.

export function GenieMark({ size = 40 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Genie"
    >
      <rect width="64" height="64" rx="16" fill="#F0B400" />
      {/* rising magic smoke */}
      <path
        d="M30 27 C30 21 38 21 37 15 C36.5 12 34 11 32.5 12"
        fill="none"
        stroke="#111"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
      {/* sparkles */}
      <path
        d="M44 9 L45.6 13.4 L50 15 L45.6 16.6 L44 21 L42.4 16.6 L38 15 L42.4 13.4 Z"
        fill="#111"
      />
      <circle cx="19" cy="17" r="1.8" fill="#111" />
      {/* lamp */}
      <circle cx="30" cy="28.5" r="2.4" fill="#111" />
      <path
        d="M14 41 C14 33 21 30.5 30 30.5 C39 30.5 46 33 46 41 C46 47.5 39 50 30 50 C21 50 14 47.5 14 41 Z"
        fill="#111"
      />
      <path
        d="M15 38 C10 37 7.5 33 6.5 28.5 C9.5 31.5 12.5 32.5 17 32.5 Z"
        fill="#111"
      />
      <path
        d="M45 36 C54 34.5 56.5 43 49 46.5"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path d="M22 50 L38 50 L40 55 L20 55 Z" fill="#111" />
      <path
        d="M21 38 C24 35.5 28 35 32 35.2"
        fill="none"
        stroke="#F0B400"
        strokeWidth="2"
        strokeLinecap="round"
        opacity=".9"
      />
    </svg>
  );
}

export function AppLogo() {
  return (
    <div
      className="relative flex items-center justify-center gap-2 p-2"
      dir="ltr"
    >
      <GenieMark size={40} />
      <span className="text-[26px] font-extrabold leading-none tracking-tight text-black dark:text-white">
        Genie
      </span>
    </div>
  );
}
