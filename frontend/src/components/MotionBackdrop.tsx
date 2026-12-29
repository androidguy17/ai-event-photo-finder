import React from "react";
import { motion } from "framer-motion";

/** Lightweight ambient neo-brutalist shapes drifting softly behind the page. */
export const MotionBackdrop: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
  >
    {/* Slowly spinning butter starburst (top-left) */}
    <svg
      viewBox="0 0 64 64"
      className="animate-spin-slow absolute left-[6%] top-[10%] h-12 w-12 opacity-60 hidden sm:block"
    >
      <path
        d="M32 4 L38 24 L58 18 L44 32 L58 46 L38 40 L32 60 L26 40 L6 46 L20 32 L6 18 L26 24 Z"
        fill="#FCE38A"
        stroke="#18181B"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>

    {/* Slowly spinning lavender starburst (mid-right) */}
    <svg
      viewBox="0 0 64 64"
      className="animate-spin-slow absolute right-[5%] top-[44%] h-14 w-14 opacity-55 hidden sm:block"
      style={{ animationDirection: "reverse", animationDuration: "22s" }}
    >
      <path
        d="M32 6 L37 25 L56 20 L42 32 L56 44 L37 39 L32 58 L27 39 L8 44 L22 32 L8 20 L27 25 Z"
        fill="#E5DEFF"
        stroke="#18181B"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
    </svg>

    {/* Drifting mint circle (bottom-left) */}
    <motion.div
      animate={{ y: [-10, 12], x: [-6, 8], rotate: [-4, 6] }}
      transition={{ duration: 7, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }}
      className="absolute bottom-[14%] left-[7%] h-9 w-9 rounded-full border-[1.5px] border-ink bg-mint opacity-65 hidden sm:block"
    />

    {/* Drifting peach pill (top-right) */}
    <motion.div
      animate={{ y: [8, -12], rotate: [12, -8] }}
      transition={{ duration: 6.5, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }}
      className="absolute right-[9%] top-[16%] h-6 w-12 rounded-full border-[1.5px] border-ink bg-peach opacity-65 hidden sm:block"
    />

    {/* Subtle drifting viewfinder bracket (bottom-right) */}
    <motion.svg
      viewBox="0 0 40 40"
      animate={{ y: [6, -10], rotate: [-6, 6] }}
      transition={{ duration: 8, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }}
      className="absolute bottom-[10%] right-[8%] h-11 w-11 opacity-40 hidden sm:block"
      fill="none"
    >
      <path
        d="M14 6H8C6.9 6 6 6.9 6 8V14M26 6H32C33.1 6 34 6.9 34 8V14M34 26V32C34 33.1 33.1 34 32 34H26M14 34H8C6.9 34 6 33.1 6 32V26"
        stroke="#18181B"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <circle cx="20" cy="20" r="4" fill="#FCE38A" stroke="#18181B" strokeWidth="2.5" />
    </motion.svg>
  </div>
);
