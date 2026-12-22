import "./globals.css"
import { Children, ReactNode } from "react"

export const metadata = {
  title: "FinPilot AI",
  description: "AI-powered Personal and E-commerce Business Financial Operating System",
}

type ChildrenProps = {
  children: ReactNode
}

export default function RootLayout({
  children,
}: ChildrenProps) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="min-h-screen bg-background font-santitize antialiased">
        {children}
      </body>
    </html>
  )
}
