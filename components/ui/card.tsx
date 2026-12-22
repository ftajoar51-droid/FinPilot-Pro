import { cn } from "@/lib/utils"
import { ReactNode } from "react"

interface CardProps {
  className?: string
  children: ReactNode
}

export const Card = ({ className, children }: CardProps) => {
  return (
    <div className={cn("rounded-2xl bg-card p-6 shadow-sm border-border", className)}>
      {children}
    </div>
  )
}

Card.displayName = "Card"
