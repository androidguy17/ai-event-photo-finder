import React from "react";
import { cn } from "../lib/utils";

export const CLIP_COLORS = ["#86EFAC", "#FDBA74", "#93C5FD", "#FDE047", "#F9A8D4"];

export const NANO_PHOTO_POOL = [
  "/brand/hero/frame-match-1.webp",
  "/brand/hero/frame-other-1.webp",
  "/brand/hero/frame-match-2.webp",
  "/brand/hero/frame-other-2.webp",
  "/brand/hero-bitsom.webp",
  "/brand/event-banner.webp",
];

/** Clipo-style die-cut white-bordered cursor arrow with cute expressive eyes. */
export const EyedStickerCursor: React.FC<{
  fill?: string;
  className?: string;
  flip?: boolean;
}> = ({ fill = "#F472B6", className = "h-10 w-10", flip = false }) => (
  <svg
    viewBox="0 0 48 48"
    className={cn(
      "drop-shadow-[1.5px_2px_0_rgba(24,24,27,0.22)]",
      flip && "scale-x-[-1]",
      className
    )}
    aria-hidden="true"
  >
    {/* Thick white die-cut sticker halo */}
    <path
      d="M11 7 L38 22 L25 26 L19 39 Z"
      fill="#FFFFFF"
      stroke="#FFFFFF"
      strokeWidth="9"
      strokeLinejoin="round"
    />
    {/* Crisp ink-bordered colored cursor */}
    <path
      d="M11 7 L38 22 L25 26 L19 39 Z"
      fill={fill}
      stroke="#18181B"
      strokeWidth="2.4"
      strokeLinejoin="round"
    />
    {/* Cute expressive eyes */}
    <ellipse cx="19.5" cy="18.5" rx="2.7" ry="3.2" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.2" />
    <ellipse cx="25" cy="20.5" rx="2.6" ry="3" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.2" />
    <circle cx="20.2" cy="18.9" r="1.2" fill="#18181B" />
    <circle cx="25.6" cy="20.9" r="1.15" fill="#18181B" />
    <circle cx="19.7" cy="17.8" r="0.5" fill="#FFFFFF" />
    <circle cx="25.1" cy="19.8" r="0.45" fill="#FFFFFF" />
  </svg>
);

/** Crisp vector mini-scene inside a Polaroid so we always have plenty of variety. */
export const MiniCampusScene: React.FC<{ variant: number }> = ({ variant }) => {
  switch (variant % 6) {
    case 0:
      // Concert spotlight stage
      return (
        <svg viewBox="0 0 80 60" className="h-full w-full block" aria-hidden="true">
          <rect width="80" height="60" fill="#1E1B4B" />
          <polygon points="16,0 32,0 44,54 4,54" fill="#FDE047" opacity="0.28" />
          <polygon points="48,0 64,0 76,54 36,54" fill="#F472B6" opacity="0.3" />
          <rect x="14" y="6" width="8" height="4" rx="1" fill="#FDE047" />
          <rect x="58" y="6" width="8" height="4" rx="1" fill="#C4B5FD" />
          <g fill="#0F172A">
            <circle cx="14" cy="42" r="5" />
            <circle cx="28" cy="39" r="5.5" />
            <circle cx="43" cy="43" r="5" />
            <circle cx="57" cy="38" r="5.5" />
            <circle cx="70" cy="44" r="4.5" />
            <path d="M2 60C2 48 16 46 28 48C42 46 56 46 78 52V60Z" />
          </g>
          <path d="M22 35L17 24M33 35L38 22M52 34L47 21M62 34L67 23" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
        </svg>
      );
    case 1:
      // Graduation mortarboard cap
      return (
        <svg viewBox="0 0 80 60" className="h-full w-full block" aria-hidden="true">
          <rect width="80" height="60" fill="#FFEDD5" />
          <circle cx="20" cy="14" r="10" fill="#FDE047" opacity="0.45" />
          <polygon points="40,14 66,25 40,36 14,25" fill="#1E293B" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
          <path d="M24 30V41C24 45 56 45 56 41V30" fill="#334155" stroke="#18181B" strokeWidth="2" />
          <path d="M40 25L62 29V42" stroke="#F57E10" strokeWidth="2.4" fill="none" strokeLinecap="round" />
          <circle cx="62" cy="43.5" r="3" fill="#FDE047" stroke="#18181B" strokeWidth="1.4" />
          <path d="M16 14L18 18L22 19L18 20L16 24L14 20L10 19L14 18Z" fill="#FDE047" stroke="#18181B" strokeWidth="1" />
        </svg>
      );
    case 2:
      // Campus DSLR camera flash
      return (
        <svg viewBox="0 0 80 60" className="h-full w-full block" aria-hidden="true">
          <rect width="80" height="60" fill="#DBEAFE" />
          <rect x="14" y="19" width="52" height="30" rx="6" fill="#334155" stroke="#18181B" strokeWidth="2" />
          <path d="M26 19L30 12H50L54 19Z" fill="#475569" stroke="#18181B" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="40" cy="34" r="11" fill="#0F172A" stroke="#18181B" strokeWidth="2" />
          <circle cx="40" cy="34" r="6.5" fill="#60A5FA" stroke="#FFFFFF" strokeWidth="1.5" />
          <circle cx="37.5" cy="31.5" r="2.2" fill="#FFFFFF" opacity="0.8" />
          <circle cx="57" cy="24" r="3" fill="#FDE047" stroke="#18181B" strokeWidth="1.2" />
          <path d="M62 11L65 15M68 17L73 16M55 8L54 13" stroke="#F57E10" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 3:
      // Quad fest bunting & friends
      return (
        <svg viewBox="0 0 80 60" className="h-full w-full block" aria-hidden="true">
          <rect width="80" height="60" fill="#DCFCE7" />
          <path d="M0 10Q40 24 80 10" stroke="#18181B" strokeWidth="1.5" fill="none" />
          <polygon points="10,12 18,14 13,22" fill="#F472B6" stroke="#18181B" strokeWidth="1" />
          <polygon points="28,16 36,17 31,26" fill="#FDE047" stroke="#18181B" strokeWidth="1" />
          <polygon points="46,17 54,16 50,25" fill="#93C5FD" stroke="#18181B" strokeWidth="1" />
          <polygon points="62,14 70,12 67,21" fill="#FDBA74" stroke="#18181B" strokeWidth="1" />
          <circle cx="24" cy="38" r="7" fill="#EAC0A2" stroke="#18181B" strokeWidth="1.6" />
          <path d="M12 60C12 49 18 46 24 46C30 46 36 49 36 60Z" fill="#F472B6" stroke="#18181B" strokeWidth="1.6" />
          <circle cx="44" cy="36" r="7.5" fill="#D59A72" stroke="#18181B" strokeWidth="1.6" />
          <path d="M31 60C31 48 37 44 44 44C51 44 57 48 57 60Z" fill="#FDE047" stroke="#18181B" strokeWidth="1.6" />
          <circle cx="62" cy="40" r="6.5" fill="#8F5636" stroke="#18181B" strokeWidth="1.6" />
          <path d="M51 60C51 50 56 47 62 47C68 47 73 50 73 60Z" fill="#93C5FD" stroke="#18181B" strokeWidth="1.6" />
        </svg>
      );
    case 4:
      // Basketball court night
      return (
        <svg viewBox="0 0 80 60" className="h-full w-full block" aria-hidden="true">
          <rect width="80" height="60" fill="#FEF3C7" />
          <rect x="0" y="42" width="80" height="18" fill="#FDBA74" stroke="#18181B" strokeWidth="1.5" />
          <circle cx="40" cy="28" r="14" fill="#F57E10" stroke="#18181B" strokeWidth="2" />
          <path d="M26 28H54M40 14V42M30 18Q40 28 30 38M50 18Q40 28 50 38" stroke="#18181B" strokeWidth="1.6" fill="none" />
          <path d="M12 16L14 19L17 20L14 21L12 24L10 21L7 20L10 19Z" fill="#F472B6" />
          <path d="M68 12L69.5 14.5L72 15.5L69.5 16.5L68 19L66.5 16.5L64 15.5L66.5 14.5Z" fill="#3B82F6" />
        </svg>
      );
    default:
      // Pastel campus courtyard arch
      return (
        <svg viewBox="0 0 80 60" className="h-full w-full block" aria-hidden="true">
          <rect width="80" height="60" fill="#E0F2FE" />
          <circle cx="62" cy="14" r="7" fill="#FDE047" stroke="#18181B" strokeWidth="1.5" />
          <rect x="12" y="22" width="56" height="38" fill="#FAF8F3" stroke="#18181B" strokeWidth="1.8" />
          <polygon points="8,22 40,8 72,22" fill="#FDBA74" stroke="#18181B" strokeWidth="1.8" strokeLinejoin="round" />
          <path d="M31 60V42A9 9 0 0 1 49 42V60Z" fill="#C4B5FD" stroke="#18181B" strokeWidth="1.6" />
          <rect x="18" y="30" width="9" height="10" rx="2" fill="#86EFAC" stroke="#18181B" strokeWidth="1.4" />
          <rect x="53" y="30" width="9" height="10" rx="2" fill="#86EFAC" stroke="#18181B" strokeWidth="1.4" />
        </svg>
      );
  }
};

export interface IllustratedPolaroidProps {
  photoUrl?: string;
  sceneVariant?: number;
  caption?: string;
  clipColor?: string;
  showClip?: boolean;
  selected?: boolean;
  selectionTag?: string;
  className?: string;
}

/** Crisp miniature Polaroid print with optional pastel clothespin & blue 4-corner selection box. */
export const IllustratedPolaroid: React.FC<IllustratedPolaroidProps> = ({
  photoUrl,
  sceneVariant = 0,
  caption,
  clipColor,
  showClip = false,
  selected = false,
  selectionTag,
  className,
}) => (
  <div className={cn("relative inline-block", className)}>
    {/* Optional Clothespin Clip gripping the wire */}
    {showClip && (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[14px] left-1/2 -translate-x-1/2 z-20 flex flex-col items-center"
      >
        <div
          style={{ backgroundColor: clipColor || CLIP_COLORS[sceneVariant % CLIP_COLORS.length] }}
          className="h-[22px] w-[9px] rounded-[2px] border-[1.4px] border-ink shadow-[1px_1px_0_rgba(24,24,27,0.22)] relative"
        >
          <span className="absolute inset-x-0 top-[7px] h-[1.5px] bg-ink/80" />
        </div>
      </div>
    )}

    {/* Polaroid Card Frame */}
    <div
      className={cn(
        "rounded-[6px] border-[1.5px] border-ink bg-white p-[4px] pb-[8px] shadow-brutal-xs",
        selected && "ring-2 ring-[#2563EB] ring-offset-1"
      )}
    >
      <div className="aspect-[4/3] w-full overflow-hidden rounded-[2px] border border-ink/80 bg-cream">
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={caption || "Event Polaroid"}
            loading="lazy"
            draggable={false}
            className="h-full w-full object-cover object-[50%_20%]"
          />
        ) : (
          <MiniCampusScene variant={sceneVariant} />
        )}
      </div>

      {caption && (
        <p className="mt-[4px] truncate text-center font-display text-[9px] font-bold leading-none text-ink">
          {caption}
        </p>
      )}
    </div>

    {/* Optional Clipo Blue 4-Corner Selection Bounding Box */}
    {selected && (
      <div aria-hidden="true" className="pointer-events-none absolute -inset-[3px] z-10 border-[1.75px] border-[#2563EB]">
        <span className="absolute -left-[4px] -top-[4px] h-[7px] w-[7px] border-[1.5px] border-[#2563EB] bg-white" />
        <span className="absolute -right-[4px] -top-[4px] h-[7px] w-[7px] border-[1.5px] border-[#2563EB] bg-white" />
        <span className="absolute -bottom-[4px] -left-[4px] h-[7px] w-[7px] border-[1.5px] border-[#2563EB] bg-white" />
        <span className="absolute -bottom-[4px] -right-[4px] h-[7px] w-[7px] border-[1.5px] border-[#2563EB] bg-white" />
        {selectionTag && (
          <span className="absolute -top-[16px] left-0 whitespace-nowrap rounded-[3px] bg-[#2563EB] px-1 py-[1px] font-display text-[8px] font-bold tracking-wider text-white">
            {selectionTag}
          </span>
        )}
      </div>
    )}
  </div>
);
