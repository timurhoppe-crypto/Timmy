interface TimmyEmblemProps {
  size?: "sm" | "md" | "lg";
  active?: boolean;
}

export function TimmyEmblem({ size = "md", active = false }: TimmyEmblemProps) {
  const dimensions =
    size === "sm"
      ? "h-7 w-7"
      : size === "lg"
        ? "h-14 w-14"
        : "h-9 w-9";

  const iconSizes =
    size === "sm" ? 16 : size === "lg" ? 30 : 20;

  return (
    <div
      className={`relative shrink-0 rounded-xl flex items-center justify-center bg-gradient-to-br from-blue-500/20 via-indigo-500/20 to-violet-600/25 border border-blue-400/30 ${dimensions} ${
        active
          ? "shadow-[0_0_24px_rgba(96,165,250,0.55),0_0_36px_rgba(139,92,246,0.45)]"
          : "shadow-[0_0_16px_-4px_rgba(59,130,246,0.45),0_0_20px_-6px_rgba(139,92,246,0.4)]"
      } transition-shadow duration-200`}
      aria-hidden="true"
    >
      <svg
        width={iconSizes}
        height={iconSizes}
        viewBox="0 0 28 28"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={active ? "animate-pulse" : ""}
      >
        <defs>
          <linearGradient
            id="timmy-emblem-grad"
            x1="3"
            y1="3"
            x2="25"
            y2="25"
            gradientUnits="userSpaceOnUse"
          >
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="55%" stopColor="#818CF8" />
            <stop offset="100%" stopColor="#A78BFA" />
          </linearGradient>
        </defs>
        <path
          d="M14 2.5L24.5 8.5V19.5L14 25.5L3.5 19.5V8.5L14 2.5Z"
          stroke="url(#timmy-emblem-grad)"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
        <path
          d="M9.5 10.5H18.5M14 10.5V19"
          stroke="url(#timmy-emblem-grad)"
          strokeWidth="2"
          strokeLinecap="round"
        />
        <circle cx="14" cy="14" r="10.25" stroke="url(#timmy-emblem-grad)" strokeOpacity="0.22" />
      </svg>
    </div>
  );
}
