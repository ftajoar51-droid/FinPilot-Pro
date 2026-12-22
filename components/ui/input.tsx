import { cn } from "@/lib/utils"
import { ReactNode } from "react"

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  variant?: "default" | "secondary" | "outline"
  type?: string
  placeholder?: string
  children?: ReactNode
}

export const Input = React.forwardRef<
  HTMLInputElement,
  InputProps
>(({ className, variant = "default", type = "text", placeholder, children, ...props }, ref) => {
  const variantMap: Record<string, string> = {
    default: "rounded-md border-border px-3 py-2 text-background focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary",
    secondary: "rounded-md border-border px-3 py-2 text-background focus:outline-none focus:ring-2 focus:ring-secondary focus:border-secondary",
    outline: "rounded-md border border-border px-3 py-2 text-background focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary",
  }

  return (
    <input
      ref={ref}
      type={type}
      className={cn("block w-full", variantMap[variant], className)}
      placeholder={placeholder}
      {...props}
    />
  )
})
Input.displayName = "Input"
