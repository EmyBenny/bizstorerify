export function BizstorerifyLogo({
  tone = "dark",
  size = "md",
  showTagline = true,
}: {
  tone?: "dark" | "light";
  size?: "sm" | "md";
  showTagline?: boolean;
}) {
  const isDark = tone === "dark";
  const iconWidth = size === "sm" ? 38 : 48;
  const iconHeight = size === "sm" ? 28 : 36;
  const wordmarkClass =
    size === "sm"
      ? "text-[16px] font-extrabold tracking-[-0.025em] leading-[1.02]"
      : "text-[22px] font-extrabold tracking-[-0.03em] leading-[1.02]";
  const taglineClass =
    size === "sm"
      ? "mt-[2px] text-[8.5px] font-medium tracking-[0.02em] leading-none"
      : "mt-[3px] text-[10.5px] font-medium tracking-[0.02em] leading-none";

  const cartColor = isDark ? "#FFFFFF" : "#07181E";
  const primaryTextColor = isDark ? "text-white" : "text-[#07181E]";
  const accentTextColor = isDark ? "text-[#7BE036]" : "text-[#2E8B22]";
  const taglineColor = isDark ? "text-[#CBE0D1]" : "text-[#1D352A]";
  const speedTop = isDark ? "#8EE62E" : "#3FA526";
  const speedMid = isDark ? "#B8F22C" : "#5BBD2F";
  const speedBot = isDark ? "#6DD832" : "#319421";

  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap shrink-0">
      <svg
        width={iconWidth}
        height={iconHeight}
        viewBox="0 0 64 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Three motion speed lines (left of cart) */}
        <path
          d="M7 16.5H19.5"
          stroke={speedTop}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M2.5 22.5H17.5"
          stroke={speedMid}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <path
          d="M8.5 28.5H20.5"
          stroke={speedBot}
          strokeWidth="2.8"
          strokeLinecap="round"
        />

        {/* Cart handle flowing down to basket base */}
        <path
          d="M18.5 8.5H24.5C25.9 8.5 27.1 9.4 27.5 10.7L33 29.2C33.4 30.5 34.6 31.4 36 31.4H51.6C52.9 31.4 54.1 30.6 54.6 29.3L59.4 17.5C60 16 58.9 14.3 57.3 14.3H28.8"
          stroke={cartColor}
          strokeWidth="3.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Horizontal basket divider */}
        <path
          d="M31.6 22.4H56.6"
          stroke={cartColor}
          strokeWidth="3.1"
          strokeLinecap="round"
        />

        {/* Two hollow wheels */}
        <circle
          cx="37.2"
          cy="40"
          r="3.6"
          stroke={cartColor}
          strokeWidth="3.1"
        />
        <circle
          cx="50.8"
          cy="40"
          r="3.6"
          stroke={cartColor}
          strokeWidth="3.1"
        />
      </svg>

      <span className="flex flex-col">
        <span className={`font-display ${wordmarkClass}`}>
          <span className={primaryTextColor}>Bizstore</span>
          <span className={accentTextColor}>rify</span>
        </span>
        {showTagline ? (
          <span className={`${taglineClass} ${taglineColor}`}>
            Shop. Manage. Grow.
          </span>
        ) : null}
      </span>
    </span>
  );
}
