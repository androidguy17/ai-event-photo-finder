import React from "react";

/** Custom Neo-Brutalist youFinder emblem:
 *  Bold sunshine-yellow tile, dark viewfinder screen, electric-blue face-lock brackets,
 *  smiling "YOU" silhouette, and mint AI match dot. */
export const BrandMark: React.FC<{ className?: string }> = ({ className = "h-10 w-10" }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Outer Neo-Brutalist Sunshine Badge */}
    <rect
      x="3"
      y="3"
      width="58"
      height="58"
      rx="16"
      fill="#FFE047"
      stroke="#18181B"
      strokeWidth="3.5"
    />

    {/* Inner Dark AI Viewfinder Screen */}
    <rect
      x="10.5"
      y="10.5"
      width="43"
      height="43"
      rx="11"
      fill="#121218"
      stroke="#18181B"
      strokeWidth="2.5"
    />

    {/* 4 Electric-Blue Face-Lock Corner Brackets */}
    <path
      d="M17.5 23.5V19.5C17.5 18.3954 18.3954 17.5 19.5 17.5H23.5M40.5 17.5H44.5C45.6046 17.5 46.5 18.3954 46.5 19.5V23.5M46.5 40.5V44.5C46.5 45.6046 45.6046 46.5 44.5 46.5H40.5M23.5 46.5H19.5C18.3954 46.5 17.5 45.6046 17.5 44.5V40.5"
      stroke="#60A5FA"
      strokeWidth="3"
      strokeLinecap="round"
    />

    {/* Friendly "YOU" Face Icon Locked Inside the Viewfinder */}
    <circle cx="32" cy="27.5" r="5.5" fill="#FFE047" />
    <path
      d="M22.5 42.5C23.6 37.6 27.3 35 32 35C36.7 35 40.4 37.6 41.5 42.5"
      stroke="#FFFDF7"
      strokeWidth="3.2"
      strokeLinecap="round"
    />

    {/* Live Mint AI Match Lock Dot */}
    <circle
      cx="49.5"
      cy="14.5"
      r="6"
      fill="#34D399"
      stroke="#18181B"
      strokeWidth="2.5"
    />
  </svg>
);
