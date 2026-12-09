export interface SiftleafLogoProps {
  size?: number;
  className?: string;
}

/**
 * Brand Logo (Direction A — Folded Leaf / Overlapping Pages S).
 * Upper leaf uses 100% currentColor; lower leaf uses 55% currentColor.
 */
export function SiftleafLogo({ size = 24, className }: SiftleafLogoProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Siftleaf"
      role="img"
    >
      <path
        d="M8 14.5C8 12.567 9.567 11 11.5 11H24C25.1046 11 26 11.8954 26 13V22.5C26 24.433 24.433 26 22.5 26H10C8.89543 26 8 25.1046 8 24V14.5Z"
        fill="currentColor"
        fillOpacity="0.55"
      />
      <path
        d="M6 9.5C6 7.567 7.567 6 9.5 6H22C23.1046 6 24 6.89543 24 8V16.5C24 18.433 22.433 20 20.5 20H8C6.89543 20 6 19.1046 6 18V9.5Z"
        fill="currentColor"
      />
    </svg>
  );
}
