import React from "react";

export const BrandMark: React.FC<{ className?: string }> = ({ className = "h-9 w-9" }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect
      x="3"
      y="3"
      width="58"
      height="58"
      rx="16"
      fill="#FCE38A"
      stroke="#18181B"
      strokeWidth="3.5"
    />
    <rect
      x="10.5"
      y="10.5"
      width="43"
      height="43"
      rx="11"
      fill="#FAF8F3"
      stroke="#18181B"
      strokeWidth="2.5"
    />
    <path
      d="M18 24V20.5C18 18.8431 19.3431 17.5 21 17.5H24.5M39.5 17.5H43C44.6569 17.5 46 18.8431 46 20.5V24M46 40V43.5C46 45.1569 44.6569 46.5 43 46.5H39.5M24.5 46.5H21C19.3431 46.5 18 45.1569 18 43.5V40"
      stroke="#18181B"
      strokeWidth="3"
      strokeLinecap="round"
    />
    <path
      d="M21 37C21 30.9249 25.9249 26 32 26C38.0751 26 43 30.9249 43 37"
      fill="#F57E10"
      stroke="#18181B"
      strokeWidth="2.75"
      strokeLinecap="round"
    />
    <line
      x1="19"
      y1="37.5"
      x2="45"
      y2="37.5"
      stroke="#18181B"
      strokeWidth="2.75"
      strokeLinecap="round"
    />
    <circle
      cx="32"
      cy="34.5"
      r="3.25"
      fill="#E5DEFF"
      stroke="#18181B"
      strokeWidth="2.25"
    />
    <path
      d="M32 20V22.5M24 23.5L25.8 25.3M40 23.5L38.2 25.3"
      stroke="#F57E10"
      strokeWidth="2.5"
      strokeLinecap="round"
    />
  </svg>
);
