import * as React from "react";
import { cn } from "@/lib/utils";
import {
  Award,
  Barbell,
  BookOpen,
  Document,
  Flask,
  Lightning,
  Recovery,
  Scroll,
  ShieldCheck,
  Sparkles,
  type PixelIconProps,
} from "@/components/ui/pixel-icons";

export type PixelEmblemSize = "feed" | "guideline" | "methodology";

export type PixelEmblemIcon =
  | "scroll"
  | "flask"
  | "barbell"
  | "document"
  | "lightning"
  | "recovery"
  | "shield"
  | "sparkles"
  | "book"
  | "award";

const EMBLEM_ICONS: Record<PixelEmblemIcon, React.ComponentType<PixelIconProps>> = {
  scroll: Scroll,
  flask: Flask,
  barbell: Barbell,
  document: Document,
  lightning: Lightning,
  recovery: Recovery,
  shield: ShieldCheck,
  sparkles: Sparkles,
  book: BookOpen,
  award: Award,
};

const CONTAINER_SIZE_CLASSES: Record<PixelEmblemSize, string> = {
  feed: "h-14 w-14 sm:h-16 sm:w-16",
  guideline: "h-28 sm:h-30 w-full",
  methodology: "h-8 w-8",
};

const ICON_SIZE_CLASSES: Record<PixelEmblemSize, string> = {
  feed: "h-7 w-7 sm:h-8 sm:w-8",
  guideline: "h-12 w-12 sm:h-14 sm:w-14",
  methodology: "h-4 w-4",
};

export interface PixelEmblemTileProps {
  size: PixelEmblemSize;
  bgClassName: string;
  icon: PixelEmblemIcon;
  className?: string;
}

/**
 * Pastel pixel-art emblem tile paired with `#0F172A` ink and border in both themes.
 */
export function PixelEmblemTile({
  size,
  bgClassName,
  icon,
  className,
}: PixelEmblemTileProps) {
  const Icon = EMBLEM_ICONS[icon];

  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center border-[1.5px] border-accent-ink text-accent-ink",
        CONTAINER_SIZE_CLASSES[size],
        bgClassName,
        className
      )}
    >
      <Icon className={cn("pixelated", ICON_SIZE_CLASSES[size])} />
    </div>
  );
}
