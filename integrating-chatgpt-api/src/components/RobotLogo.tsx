/** The luoai robot logo: a white outlined head with an antenna and two eyes on black. */
export function RobotLogo({ size = 180 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 500 500"
      role="img"
      aria-label="luoai"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="500" height="500" fill="#000000" />
      <rect x="171.5" y="211.5" width="155" height="95" rx="24" fill="none" stroke="#ffffff" strokeWidth="13" />
      <path d="M249 205 V180" fill="none" stroke="#ffffff" strokeWidth="10" />
      <rect x="232" y="160" width="34" height="18" rx="9" fill="#ffffff" />
      <circle cx="224" cy="259" r="8.5" fill="#ffffff" />
      <circle cx="277" cy="259" r="8.5" fill="#ffffff" />
    </svg>
  );
}

/** The same logo as a standalone SVG file (used to generate app icons). */
export const ROBOT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500" width="500" height="500">
  <rect width="500" height="500" fill="#000000"/>
  <rect x="171.5" y="211.5" width="155" height="95" rx="24" fill="none" stroke="#ffffff" stroke-width="13"/>
  <path d="M249 205 V180" fill="none" stroke="#ffffff" stroke-width="10"/>
  <rect x="232" y="160" width="34" height="18" rx="9" fill="#ffffff"/>
  <circle cx="224" cy="259" r="8.5" fill="#ffffff"/>
  <circle cx="277" cy="259" r="8.5" fill="#ffffff"/>
</svg>
`;
