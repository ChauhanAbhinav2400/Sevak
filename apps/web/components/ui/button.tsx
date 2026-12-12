import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
const styles = cva("btn", {
  variants: {
    variant: { primary: "primary", outline: "outline", quiet: "quiet" },
  },
  defaultVariants: { variant: "primary" },
});
export function Button({
  asChild = false,
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  asChild?: boolean;
  variant?: "primary" | "outline" | "quiet";
}) {
  const C = asChild ? Slot : "button";
  return <C className={styles({ variant, className })} {...props} />;
}
