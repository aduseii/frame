import * as React from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { cn } from "@/lib/utils";

type SliderProps = Omit<
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>,
  "value" | "onValueChange"
> & {
  value: number;
  onValueChange: (value: number) => void;
};

export const Slider = React.forwardRef<
  React.ElementRef<typeof SliderPrimitive.Root>,
  SliderProps
>(({ className, value, onValueChange, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    value={[value]}
    onValueChange={(next) => onValueChange(next[0] ?? value)}
    className={cn(
      "relative flex h-10 w-full touch-none items-center select-none data-disabled:opacity-40",
      className,
    )}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-surface-2">
      <SliderPrimitive.Range className="absolute h-full bg-accent" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb className="block size-4 rounded-full bg-accent shadow-sm ring-offset-bg transition-transform duration-150 ease-out focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none" />
  </SliderPrimitive.Root>
));
Slider.displayName = "Slider";
