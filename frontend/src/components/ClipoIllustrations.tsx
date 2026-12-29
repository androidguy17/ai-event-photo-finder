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

/** Clipo-style die-cut white-bordered cursor arrow with bold expressive eyes. */
export const EyedStickerCursor: React.FC<{
  fill?: string;
  className?: string;
  flip?: boolean;
}> = ({ fill = "#F472B6", className = "h-14 w-14", flip = false }) => (
  <svg
    viewBox="0 0 56 56"
    className={cn(
      "drop-shadow-[2px_3px_0_rgba(24,24,27,0.26)]",
      flip && "scale-x-[-1]",
      className
    )}
    aria-hidden="true"
  >
    {/* Thick white die-cut sticker halo */}
    <path
      d="M12 8 L45 25 L29 30 L22 46 Z"
      fill="#FFFFFF"
      stroke="#FFFFFF"
      strokeWidth="10.5"
      strokeLinejoin="round"
    />
    {/* Crisp ink-bordered colored cursor */}
    <path
      d="M12 8 L45 25 L29 30 L22 46 Z"
      fill={fill}
      stroke="#18181B"
      strokeWidth="2.8"
      strokeLinejoin="round"
    />
    {/* Cute expressive eyes */}
    <ellipse cx="22.5" cy="21.5" rx="3.4" ry="4" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.5" />
    <ellipse cx="29.3" cy="24" rx="3.2" ry="3.7" fill="#FFFFFF" stroke="#18181B" strokeWidth="1.5" />
    <circle cx="23.4" cy="22" r="1.55" fill="#18181B" />
    <circle cx="30.1" cy="24.5" r="1.45" fill="#18181B" />
    <circle cx="22.7" cy="20.6" r="0.65" fill="#FFFFFF" />
    <circle cx="29.4" cy="23.2" r="0.6" fill="#FFFFFF" />
  </svg>
);

/** Crisp, high-detail editorial vector mini-scenes scaled cleanly for large Polaroids. */
export const MiniCampusScene: React.FC<{ variant: number }> = ({ variant }) => {
  switch (variant % 6) {
    case 0:
      // Electric campus concert night with spotlights, confetti & cheering crowd
      return (
        <svg viewBox="0 0 160 120" className="h-full w-full block" aria-hidden="true">
          <rect width="160" height="120" fill="#1E1B4B" />
          <polygon points="24,0 56,0 82,110 4,110" fill="#FDE047" opacity="0.28" />
          <polygon points="102,0 134,0 156,110 78,110" fill="#F472B6" opacity="0.32" />
          <polygon points="68,0 92,0 116,110 44,110" fill="#60A5FA" opacity="0.22" />
          {/* Stage trusses & lights */}
          <line x1="0" y1="14" x2="160" y2="14" stroke="#312E81" strokeWidth="4" />
          <rect x="26" y="10" width="18" height="9" rx="3" fill="#FDE047" stroke="#18181B" strokeWidth="2" />
          <rect x="71" y="10" width="18" height="9" rx="3" fill="#60A5FA" stroke="#18181B" strokeWidth="2" />
          <rect x="116" y="10" width="18" height="9" rx="3" fill="#F9A8D4" stroke="#18181B" strokeWidth="2" />
          {/* Confetti sparkles */}
          <path d="M56 34L59 41L66 43L59 45L56 52L53 45L46 43L53 41Z" fill="#FDE047" />
          <path d="M108 42L110 47L115 48.5L110 50L108 55L106 50L101 48.5L106 47Z" fill="#86EFAC" />
          <circle cx="32" cy="48" r="3" fill="#F9A8D4" />
          <circle cx="132" cy="34" r="3.5" fill="#FDE047" />
          {/* Cheering silhouettes */}
          <g fill="#0F172A">
            <circle cx="26" cy="84" r="10" />
            <circle cx="54" cy="78" r="11" />
            <circle cx="84" cy="84" r="10.5" />
            <circle cx="112" cy="76" r="11.5" />
            <circle cx="140" cy="86" r="9.5" />
            <path d="M0 120C4 96 30 92 54 96C80 92 110 92 160 102V120Z" />
          </g>
          <path
            d="M42 71L32 48M64 70L74 44M101 68L92 42M122 68L134 45"
            stroke="#0F172A"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          {/* Phone screen glow in crowd */}
          <rect x="72" y="40" width="10" height="14" rx="2" fill="#E0F2FE" stroke="#18181B" strokeWidth="1.5" transform="rotate(-12 72 40)" />
        </svg>
      );
    case 1:
      // Bold graduation mortarboard & sparkles
      return (
        <svg viewBox="0 0 160 120" className="h-full w-full block" aria-hidden="true">
          <rect width="160" height="120" fill="#FFEDD5" />
          <circle cx="38" cy="28" r="22" fill="#FDE047" opacity="0.55" />
          <circle cx="130" cy="96" r="26" fill="#FDBA74" opacity="0.45" />
          <polygon
            points="80,24 138,48 80,72 22,48"
            fill="#1E293B"
            stroke="#18181B"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path
            d="M46 58V82C46 92 114 92 114 82V58"
            fill="#334155"
            stroke="#18181B"
            strokeWidth="3.5"
          />
          <circle cx="80" cy="48" r="4.5" fill="#FDE047" stroke="#18181B" strokeWidth="2" />
          <path
            d="M80 48L128 57V84"
            stroke="#E85D04"
            strokeWidth="4.2"
            fill="none"
            strokeLinecap="round"
          />
          <circle cx="128" cy="88" r="6.5" fill="#FDE047" stroke="#18181B" strokeWidth="2.5" />
          <path d="M30 24L34 33L43 36L34 39L30 48L26 39L17 36L26 33Z" fill="#FDE047" stroke="#18181B" strokeWidth="2" />
          <path d="M134 18L136.5 23.5L142 25.5L136.5 27.5L134 33L131.5 27.5L126 25.5L131.5 23.5Z" fill="#F472B6" stroke="#18181B" strokeWidth="1.6" />
        </svg>
      );
    case 2:
      // Retro DSLR Camera with glowing lens & flash burst
      return (
        <svg viewBox="0 0 160 120" className="h-full w-full block" aria-hidden="true">
          <rect width="160" height="120" fill="#DBEAFE" />
          <circle cx="122" cy="26" r="18" fill="#FDE047" opacity="0.6" />
          <rect x="26" y="38" width="108" height="62" rx="12" fill="#334155" stroke="#18181B" strokeWidth="3.5" />
          <path d="M50 38L58 23H102L110 38Z" fill="#475569" stroke="#18181B" strokeWidth="3.5" strokeLinejoin="round" />
          <rect x="34" y="30" width="14" height="8" rx="2" fill="#F57E10" stroke="#18181B" strokeWidth="2.2" />
          <circle cx="80" cy="69" r="23" fill="#0F172A" stroke="#18181B" strokeWidth="3.5" />
          <circle cx="80" cy="69" r="14" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="2.6" />
          <circle cx="80" cy="69" r="7" fill="#1E3A8A" />
          <circle cx="74" cy="63" r="4.5" fill="#FFFFFF" opacity="0.88" />
          <circle cx="116" cy="50" r="6" fill="#FDE047" stroke="#18181B" strokeWidth="2.2" />
          <path d="M126 16L132 25M138 30L148 28M112 12L110 21" stroke="#E85D04" strokeWidth="3.8" strokeLinecap="round" />
        </svg>
      );
    case 3:
      // Campus Quad Fest bunting & smiling friends
      return (
        <svg viewBox="0 0 160 120" className="h-full w-full block" aria-hidden="true">
          <rect width="160" height="120" fill="#DCFCE7" />
          <path d="M0 18Q80 46 160 18" stroke="#18181B" strokeWidth="2.8" fill="none" />
          <polygon points="16,22 34,27 23,44" fill="#F472B6" stroke="#18181B" strokeWidth="2" />
          <polygon points="52,31 70,33 59,51" fill="#FDE047" stroke="#18181B" strokeWidth="2" />
          <polygon points="90,33 108,31 99,50" fill="#93C5FD" stroke="#18181B" strokeWidth="2" />
          <polygon points="124,27 142,22 135,43" fill="#FDBA74" stroke="#18181B" strokeWidth="2" />
          {/* Three stylized friends */}
          <circle cx="44" cy="76" r="14" fill="#EAC0A2" stroke="#18181B" strokeWidth="2.8" />
          <path d="M20 120C20 98 31 92 44 92C57 92 68 98 68 120Z" fill="#F472B6" stroke="#18181B" strokeWidth="2.8" />
          <circle cx="84" cy="71" r="15.5" fill="#D59A72" stroke="#18181B" strokeWidth="2.8" />
          <path d="M58 120C58 96 70 89 84 89C98 89 110 96 110 120Z" fill="#FDE047" stroke="#18181B" strokeWidth="2.8" />
          <circle cx="122" cy="78" r="13.5" fill="#8F5636" stroke="#18181B" strokeWidth="2.8" />
          <path d="M100 120C100 100 110 94 122 94C134 94 144 100 144 120Z" fill="#60A5FA" stroke="#18181B" strokeWidth="2.8" />
          {/* Happy eyes & smiles */}
          <circle cx="40" cy="74" r="1.8" fill="#18181B" />
          <circle cx="48" cy="74" r="1.8" fill="#18181B" />
          <path d="M40 80Q44 84 48 80" stroke="#18181B" strokeWidth="2" fill="none" strokeLinecap="round" />
          <circle cx="79" cy="69" r="2" fill="#18181B" />
          <circle cx="89" cy="69" r="2" fill="#18181B" />
          <path d="M79 75Q84 80 89 75" stroke="#18181B" strokeWidth="2.2" fill="none" strokeLinecap="round" />
          <circle cx="118" cy="76" r="1.8" fill="#18181B" />
          <circle cx="126" cy="76" r="1.8" fill="#18181B" />
          <path d="M118 82Q122 86 126 82" stroke="#18181B" strokeWidth="2" fill="none" strokeLinecap="round" />
        </svg>
      );
    case 4:
      // Basketball court night
      return (
        <svg viewBox="0 0 160 120" className="h-full w-full block" aria-hidden="true">
          <rect width="160" height="120" fill="#FEF3C7" />
          <rect x="0" y="84" width="160" height="36" fill="#FDBA74" stroke="#18181B" strokeWidth="2.8" />
          <line x1="0" y1="98" x2="160" y2="98" stroke="#18181B" strokeWidth="1.5" strokeDasharray="8 6" opacity="0.45" />
          <circle cx="80" cy="56" r="29" fill="#F57E10" stroke="#18181B" strokeWidth="3.5" />
          <path d="M51 56H109M80 27V85M59 35Q80 56 59 77M101 35Q80 56 101 77" stroke="#18181B" strokeWidth="2.8" fill="none" />
          <path d="M24 28L28 35L35 37L28 39L24 46L20 39L13 37L20 35Z" fill="#F472B6" stroke="#18181B" strokeWidth="1.6" />
          <path d="M136 22L139 27.5L145 29.5L139 31.5L136 37L133 31.5L127 29.5L133 27.5Z" fill="#3B82F6" stroke="#18181B" strokeWidth="1.6" />
        </svg>
      );
    default:
      // Sunlit BITSoM campus courtyard & arch
      return (
        <svg viewBox="0 0 160 120" className="h-full w-full block" aria-hidden="true">
          <rect width="160" height="120" fill="#E0F2FE" />
          <circle cx="126" cy="26" r="14" fill="#FDE047" stroke="#18181B" strokeWidth="2.6" />
          <rect x="22" y="44" width="116" height="76" fill="#FAF8F3" stroke="#18181B" strokeWidth="3.2" />
          <polygon points="14,44 80,14 146,44" fill="#FDBA74" stroke="#18181B" strokeWidth="3.2" strokeLinejoin="round" />
          <path d="M62 120V84A18 18 0 0 1 98 84V120Z" fill="#C4B5FD" stroke="#18181B" strokeWidth="3" />
          <rect x="34" y="60" width="18" height="20" rx="3" fill="#86EFAC" stroke="#18181B" strokeWidth="2.4" />
          <rect x="108" y="60" width="18" height="20" rx="3" fill="#86EFAC" stroke="#18181B" strokeWidth="2.4" />
          <line x1="80" y1="24" x2="80" y2="34" stroke="#18181B" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="80" cy="30" r="5" fill="#FDE047" stroke="#18181B" strokeWidth="2" />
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
  /** Visual scale preset so large background Polaroids keep chunky, crisp borders & clips. */
  size?: "md" | "lg";
  className?: string;
}

/** Crisp Polaroid print with optional pastel clothespin & blue 4-corner selection box. */
export const IllustratedPolaroid: React.FC<IllustratedPolaroidProps> = ({
  photoUrl,
  sceneVariant = 0,
  caption,
  clipColor,
  showClip = false,
  selected = false,
  selectionTag,
  size = "md",
  className,
}) => {
  const isLg = size === "lg";
  return (
    <div className={cn("relative inline-block w-full", className)}>
      {/* Optional Clothespin Clip gripping the wire */}
      {showClip && (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 flex flex-col items-center",
            isLg ? "-top-[20px]" : "-top-[14px]"
          )}
        >
          <div
            style={{ backgroundColor: clipColor || CLIP_COLORS[sceneVariant % CLIP_COLORS.length] }}
            className={cn(
              "relative rounded-[3px] border-ink shadow-[1.5px_1.5px_0_rgba(24,24,27,0.28)]",
              isLg ? "h-[32px] w-[13px] border-[2px]" : "h-[22px] w-[9px] border-[1.4px]"
            )}
          >
            <span
              className={cn(
                "absolute inset-x-0 bg-ink/85",
                isLg ? "top-[10px] h-[2px]" : "top-[7px] h-[1.5px]"
              )}
            />
          </div>
        </div>
      )}

      {/* Polaroid Card Frame */}
      <div
        className={cn(
          "border-ink bg-white",
          isLg
            ? "rounded-[10px] border-[2px] p-[6px] pb-[14px] shadow-[3px_3px_0_rgba(24,24,27,0.85)]"
            : "rounded-[6px] border-[1.5px] p-[4px] pb-[8px] shadow-brutal-xs",
          selected && "ring-2 ring-[#2563EB] ring-offset-1"
        )}
      >
        <div
          className={cn(
            "aspect-[4/3] w-full overflow-hidden border border-ink/85 bg-cream",
            isLg ? "rounded-[4px] border-[1.5px]" : "rounded-[2px]"
          )}
        >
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
          <p
            className={cn(
              "truncate text-center font-display font-extrabold leading-none text-ink",
              isLg ? "mt-[7px] text-[11px] tracking-tight" : "mt-[4px] text-[9px]"
            )}
          >
            {caption}
          </p>
        )}
      </div>

      {/* Optional Clipo Blue 4-Corner Selection Bounding Box */}
      {selected && (
        <div
          aria-hidden="true"
          className={cn(
            "pointer-events-none absolute z-10 border-[#2563EB]",
            isLg ? "-inset-[5px] border-[2.25px]" : "-inset-[3px] border-[1.75px]"
          )}
        >
          <span
            className={cn(
              "absolute border-[#2563EB] bg-white",
              isLg
                ? "-left-[5px] -top-[5px] h-[9px] w-[9px] border-[2px]"
                : "-left-[4px] -top-[4px] h-[7px] w-[7px] border-[1.5px]"
            )}
          />
          <span
            className={cn(
              "absolute border-[#2563EB] bg-white",
              isLg
                ? "-right-[5px] -top-[5px] h-[9px] w-[9px] border-[2px]"
                : "-right-[4px] -top-[4px] h-[7px] w-[7px] border-[1.5px]"
            )}
          />
          <span
            className={cn(
              "absolute border-[#2563EB] bg-white",
              isLg
                ? "-bottom-[5px] -left-[5px] h-[9px] w-[9px] border-[2px]"
                : "-bottom-[4px] -left-[4px] h-[7px] w-[7px] border-[1.5px]"
            )}
          />
          <span
            className={cn(
              "absolute border-[#2563EB] bg-white",
              isLg
                ? "-bottom-[5px] -right-[5px] h-[9px] w-[9px] border-[2px]"
                : "-bottom-[4px] -right-[4px] h-[7px] w-[7px] border-[1.5px]"
            )}
          />
          {selectionTag && (
            <span
              className={cn(
                "absolute left-0 z-30 whitespace-nowrap rounded-[4px] border border-white/90 bg-[#2563EB] font-display font-extrabold tracking-wider text-white shadow-sm",
                isLg
                  ? "-top-[22px] px-1.5 py-[2px] text-[10px]"
                  : "-top-[16px] px-1 py-[1px] text-[8px]"
              )}
            >
              {selectionTag}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
