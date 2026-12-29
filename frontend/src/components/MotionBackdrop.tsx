import React from "react";

/** Clean, purely STATIC background art extracted from the Clipo reference board.
 *  Softly framed at mobile edges and crisp on desktop margins — zero motion or distraction. */
export const MotionBackdrop: React.FC = () => (
  <div
    aria-hidden="true"
    className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
  >
    {/* Subtle warm pastel ambient corner glow */}
    <div className="absolute -left-28 -top-28 h-80 w-80 rounded-full bg-[#FDE047]/15 blur-3xl" />
    <div className="absolute -right-28 top-[20%] h-80 w-80 rounded-full bg-[#F9A8D4]/15 blur-3xl" />

    {/* Left / Bottom-Left Margin: Static Polaroid Spiral */}
    <img
      src="/brand/bg-polaroid-spiral.webp"
      alt=""
      draggable={false}
      className="absolute -left-24 bottom-[-24px] w-[320px] opacity-20 sm:-left-16 sm:w-[400px] sm:opacity-40 lg:left-[-20px] lg:top-[8%] lg:bottom-auto lg:w-[440px] lg:opacity-80 xl:left-[2%] xl:w-[500px] xl:opacity-90"
    />

    {/* Top-Right Margin: Static Hanging Clothesline with Clipped Polaroids & Eyed Cursors */}
    <img
      src="/brand/bg-clothesline.webp"
      alt=""
      draggable={false}
      className="absolute -right-16 top-[54px] w-[260px] opacity-20 sm:-right-8 sm:top-[64px] sm:w-[340px] sm:opacity-45 lg:right-[-10px] lg:top-[76px] lg:w-[400px] lg:opacity-85 xl:right-[2%] xl:w-[450px] xl:opacity-95"
    />
  </div>
);
