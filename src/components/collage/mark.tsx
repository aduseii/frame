import { cn } from "@/lib/utils";

export function FrameMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 32 32"
      className={cn("shrink-0", className)}
      aria-hidden="true"
    >
      <rect width="32" height="32" rx="8" className="fill-surface-2" />
      <rect x="5" y="5" width="10" height="10" rx="1.5" className="fill-accent" />
      <rect
        x="17"
        y="5"
        width="10"
        height="10"
        rx="1.5"
        className="fill-accent/70"
      />
      <rect
        x="5"
        y="17"
        width="10"
        height="10"
        rx="1.5"
        className="fill-accent/45"
      />
      <rect
        x="17"
        y="17"
        width="10"
        height="10"
        rx="1.5"
        className="fill-accent"
      />
    </svg>
  );
}
