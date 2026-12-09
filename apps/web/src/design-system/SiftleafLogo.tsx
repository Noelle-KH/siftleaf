export interface SiftleafLogoProps {
  size?: number;
  className?: string;
}

/**
 * Brand Logo (Direction A — Folded Leaf / Overlapping Pages S).
 * Exact vector geometry from Figma node 14:13 (Logo / A).
 * Upper leaf uses 100% currentColor; lower leaf uses 55% currentColor.
 */
export function SiftleafLogo({ size = 24, className }: SiftleafLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Siftleaf"
      role="img"
    >
      <path
        d="M11 13.75C11 8.43426 15.3092 4.125 20.625 4.125H33V13.0625C33 17.2392 29.6142 20.625 25.4375 20.625H11V13.75Z"
        fill="currentColor"
      />
      <path
        d="M33 30.25C33 35.5658 28.6908 39.875 23.375 39.875H11V30.9375C11 26.7608 14.3858 23.375 18.5625 23.375H33V30.25Z"
        fill="currentColor"
        fillOpacity="0.55"
      />
    </svg>
  );
}
