export function BizstorerifyLogo({
  tone = "dark",
  size = "md",
}: {
  tone?: "dark" | "light";
  size?: "sm" | "md";
}) {
  const iconSize = size === "sm" ? 28 : 34;
  const textClass =
    size === "sm"
      ? "text-base font-bold tracking-tight"
      : "text-xl font-extrabold tracking-tight";

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg
        width={iconSize}
        height={iconSize}
        viewBox="0 0 40 40"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        {/* Bag handle */}
        <path
          d="M14.5 14V11.5C14.5 8.46 16.96 6 20 6C23.04 6 25.5 8.46 25.5 11.5V14"
          stroke={tone === "dark" ? "#B8F22C" : "#062B16"}
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        {/* Bag body */}
        <path
          d="M8.4 13.5C8.65 12.1 9.86 11 11.3 11H28.7C30.14 11 31.35 12.1 31.6 13.5L34.4 29.8C34.92 32.8 32.61 35.5 29.57 35.5H10.43C7.39 35.5 5.08 32.8 5.6 29.8L8.4 13.5Z"
          fill={tone === "dark" ? "#B8F22C" : "#062B16"}
        />
        {/* Rocket silhouette */}
        <path
          d="M25.6 17.6C23.8 17.2 21.1 18.1 18.7 20.5L16.3 20.7C15.9 20.73 15.6 20.96 15.4 21.3L14.2 23.4C14.0 23.7 14.2 24.1 14.6 24.2L16.7 24.7L18.5 26.5L19.0 28.6C19.1 29.0 19.5 29.2 19.8 29.0L21.9 27.8C22.24 27.6 22.47 27.3 22.5 26.9L22.7 24.5C25.1 22.1 26.0 19.4 25.6 17.6Z"
          fill={tone === "dark" ? "#031B0E" : "#B8F22C"}
        />
        <circle
          cx="21.7"
          cy="21.5"
          r="1.35"
          fill={tone === "dark" ? "#B8F22C" : "#062B16"}
        />
        <path
          d="M15.8 25.9L14.0 29.2L17.3 27.4"
          stroke={tone === "dark" ? "#031B0E" : "#B8F22C"}
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className={`font-display ${textClass}`}>
        <span className={tone === "dark" ? "text-white" : "text-[#031B0E]"}>
          Biz
        </span>
        <span className={tone === "dark" ? "text-[#B8F22C]" : "text-[#2A7A13]"}>
          storerify
        </span>
      </span>
    </span>
  );
}
