interface BetaTagProps {
  variant?: "light" | "dark";
}

export function BetaTag({ variant = "light" }: BetaTagProps) {
  const palette =
    variant === "dark"
      ? "bg-white/10 text-[#C6D4E0] border-white/10"
      : "bg-[#1E2B3A]/[0.06] text-[#4B5D6B] border-[#DDE5E8]";

  return (
    <span
      className={`ml-2 inline-flex items-center rounded-[4px] border px-1.5 py-0.5 align-middle font-sans text-[10px] leading-none font-semibold tracking-[0.08em] uppercase select-none ${palette}`}
    >
      Beta
    </span>
  );
}
