import { cn } from "@/lib/utils"
import { ReactNode } from "react"

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "default" | "destructive" | "secondary" | "outline" | "ghost"
  size?: "default" | "sm" | "lg"
  asChild?: boolean
  children: ReactNode
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "default", size = "default", asChild = false, children, ...props }, ref) => {
    const variantMap: Record<string, string> = {
      default: "bg-primary text-primary-foreground hover:bg-primary/90",
      destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
      secondary: "bg-secondary text-secondary-foreground hover:bg-secondary/80",
      outline: "border border-border hover:bg-accent hover:text-primary",
      ghost: "hover:bg-accent hover:text-primary",
    }

    const sizeMap: Record<string, string> = {
      default: "py-2.5 px-4 text-sm rounded-md",
      sm: "py-2 px-3 text-sm rounded-md",
      lg: "py-3 px-6 text-base rounded-md",
    }

    return asChild
      ? <button ref={ref} className={cn("inline-flex items-center justify-center", className, props)}>{children}</button>
      : (
        <button
          ref={ref}
          className={cn(
            "inline-flex items-center justify-center",
            "rounded-md",
            variantMap[variant],
            sizeMap[size],
            className,
          )}
          {...props}
        >
          {children}
        </button>
      )
  }
)
Button.displayName = "Button"
