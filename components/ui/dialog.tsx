import { cn } from "@/lib/utils"
import { ReactNode } from "react"
import * as React from "react"

interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  children: ReactNode
}

export const Dialog = React.forwardRef<
  HTMLDialogElement,
  DialogProps
>(({ className, open, onOpenChange, children }, ref) => {
  // Handle Escape key to close dialog
  React.useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onOpenChange(false)
      }
    }
    document.addEventListener("keydown", handleKeyDown)
    return () => {
      document.removeEventListener("keydown", handleKeyDown)
    }
  }, [onOpenChange])

  return (
    <dialog
      ref={ref}
      open={open}
      onClose={onOpenChange}
      className={cn(
        "modal relative bg-card p-6 shadow-lg border-border max-w-md w-full animate-in fade-in-sm",
        className,
      )}
    >
      {children}
    </dialog>
  )
})
Dialog.displayName = "Dialog"
