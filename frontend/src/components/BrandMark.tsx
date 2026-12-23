import React from "react";

export const BrandMark: React.FC<{ className?: string }> = ({ className = "h-8 w-8" }) => (
  <svg
    viewBox="0 0 32 32"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <rect width="32" height="32" rx="9" fill="#0F766E" />
    <path
      d="M9 12.5V10.5C9 9.67157 9.67157 9 10.5 9H12.5M19.5 9H21.5C22.3284 9 23 9.67157 23 10.5V12.5M23 19.5V21.5C23 22.3284 22.3284 23 21.5 23H19.5M12.5 23H10.5C9.67157 23 9 22.3284 9 21.5V19.5"
      stroke="white"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <circle cx="16" cy="15.25" r="3" fill="white" />
    <path
      d="M12.2 20.5C13.1 19.1 14.45 18.35 16 18.35C17.55 18.35 18.9 19.1 19.8 20.5"
      stroke="white"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);
