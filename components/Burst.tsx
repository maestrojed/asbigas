import type { ReactNode } from "react";

/** A 20-point starburst, drawn in a 408 box so the offset shadow fits inside it. */
const POINTS =
  "200 4 225.7 38 260.6 13.6 274.5 53.9 315.2 41.4 316 84 358.6 84.8 346.1 125.5 386.4 139.4 362 174.3 396 200 362 225.7 386.4 260.6 346.1 274.5 358.6 315.2 316 316 315.2 358.6 274.5 346.1 260.6 386.4 225.7 362 200 396 174.3 362 139.4 386.4 125.5 346.1 84.8 358.6 84 316 41.4 315.2 53.9 274.5 13.6 260.6 38 225.7 4 200 38 174.3 13.6 139.4 53.9 125.5 41.4 84.8 84 84 84.8 41.4 125.5 53.9 139.4 13.6 174.3 38";

interface Props {
  /** Width and height in px. */
  size: number;
  fill?: string;
  /** Degrees. The slight tilt is what makes it read as a sticker rather than a badge. */
  tilt?: number;
  shadow?: boolean;
  /** Text inside the burst, styled by the caller. */
  children?: ReactNode;
  className?: string;
}

/** The AsBigAs starburst: the logo, the favicon and the result stamp. */
export default function Burst({
  size,
  fill = "var(--color-extra)",
  tilt = -8,
  shadow = true,
  children,
  className = "",
}: Props) {
  return (
    <div
      className={`relative shrink-0 ${className}`}
      style={{ width: size, height: size, transform: `rotate(${tilt}deg)` }}
    >
      <svg viewBox="0 0 408 408" className="absolute inset-0 h-full w-full" aria-hidden="true">
        {shadow && <polygon points={POINTS} fill="var(--color-ink)" transform="translate(8 8)" />}
        <polygon
          points={POINTS}
          fill={fill}
          stroke="var(--color-ink)"
          strokeWidth={size < 64 ? 0 : 6}
          strokeLinejoin="round"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center pb-[4%] pr-[4%] text-center font-display uppercase leading-[0.9]">
        {children}
      </div>
    </div>
  );
}
