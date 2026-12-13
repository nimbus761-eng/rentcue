import Image from "next/image";

interface BrandLogoProps {
  size?: "sm" | "md" | "lg";
  variant?: "light" | "dark";
}

const SIZE_MAP = {
  sm: { box: "h-8 w-8", px: 32 },
  md: { box: "h-10 w-10", px: 40 },
  lg: { box: "h-14 w-14", px: 56 },
} as const;

/**
 * The mark is drawn on a white field, so it is shown bare on light surfaces
 * and sits on a single paper-white tile only where the surface is dark.
 */
export function BrandLogo({ size = "sm", variant = "light" }: BrandLogoProps) {
  const { box, px } = SIZE_MAP[size];

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${box} ${
        variant === "dark" ? "bg-[#FFFFFF] p-1" : ""
      }`}
    >
      <Image
        src="/logo.png"
        alt="RentCue"
        width={px}
        height={px}
        priority
        className="h-full w-full object-contain"
      />
    </span>
  );
}
