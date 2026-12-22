import "./globals.css"
import { MeetingIcon, SettingsIcon, FolderIcon, BarChart3Icon, MessageCircleIcon, FolderOpenIcon, ShieldIcon, ClockIcon, UsersIcon, LogOutIcon } from "lucide-react"
import { cn } from "@/lib/utils"

export default function HomePage() {
  return (
    <main className="min-h-screen bg-background font-santitize antialiased">
      <div className="max-w-7xl mx-auto px-4 py-8">
        <header className="mb-8">
          <h1 className="text-4xl font-bold text-foreground tracking-tight">
            FinPilot AI
          </h1>
          <p className="mt-2 text-muted-foreground">
            AI-powered Personal and E-commerce Business Financial Operating System
          </p>
        </header>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {/* Personal Finance Card */}
          <div className="rounded-2xl bg-card p-6 shadow-sm border-border">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-muted-foreground uppercase tracking-wider">Personal Finance</p>
                <h2 className="mt-1 text-2xl font-bold text-foreground">Personal Summary</h2>
              </div>
              <MeetingIcon className="text-primary h-6 w-6 opacity-80" />
            </div>
            <div className="mt-4">
              <p className="text-3xl font-bold text-primary">৳ 25,000</p>
              <p className="text-sm text-muted-foreground">Available Balance</p>
            </div>
          </div>

          {/* Business Finance Card */}
          <div className="rounded-2xl bg-card p-6 shadow-sm border-border">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-muted-foreground uppercase tracking-wider">Business Finance</p>
                <h2 className="mt-1 text-2xl font-bold text-foreground">Business Summary</h2>
              </div>
              <BarChart3Icon className="text-primary h-6 w-6 opacity-80" />
            </div>
            <div className="mt-4">
              <p className="text-3xl font-bold text-primary">৳ 1,25,000</p>
              <p className="text-sm text-muted-foreground">Available Cash</p>
            </div>
          </div>

          {/* AI Assistant Card */}
          <div className="rounded-2xl bg-card p-6 shadow-sm border-border">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-muted-foreground uppercase tracking-wider">AI Assistant</p>
                <h2 className="mt-1 text-2xl font-bold text-foreground">FinBot</h2>
              </div>
              <MessageCircleIcon className="text-primary h-6 w-6 opacity-80" />
            </div>
            <div className="mt-4">
              <p className="text-sm text-muted-foreground">Ready to help with financial questions</p>
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}
