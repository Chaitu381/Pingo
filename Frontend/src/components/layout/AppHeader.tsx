import { CircleCheck, LogOut } from "lucide-react";
import type { AuthSession } from "../../types/auth";
import { PageContainer } from "./PageContainer";

export type UserTab = "dashboard" | "overview";

interface AppHeaderProps {
  session: AuthSession;
  onLogout: () => void;
  activeUserTab?: UserTab;
  onUserTabChange?: (tab: UserTab) => void;
}

const roleLabels = {
  user: "User",
  admin: "Administrator",
} as const;

export function AppHeader({ session, onLogout, activeUserTab, onUserTabChange }: AppHeaderProps) {
  const showUserTabs = session.role === "user" && activeUserTab !== undefined && onUserTabChange !== undefined;

  return (
    <header className="border-b border-border bg-surface" aria-label="Application header">
      <PageContainer className="py-3 sm:py-4">
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0 flex-1 basis-44">
            <p className="truncate text-base font-bold text-primary-navy sm:text-lg">Arcot Smart Bollard</p>
            <p className="hidden text-sm text-muted-foreground min-[390px]:block">Device Management Portal</p>
          </div>

          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {(session.role === "user" || session.role === "admin") && (
              <span className="hidden items-center gap-1.5 rounded-full bg-success-background px-2.5 py-1 text-xs font-semibold text-success md:inline-flex">
                <CircleCheck size={14} aria-hidden="true" /> Connected
              </span>
            )}
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-navy text-sm font-bold text-white" aria-hidden="true">
                {session.role === "admin" ? "A" : "U"}
              </span>
              <div className="hidden min-w-0 text-right sm:block">
                <p className="text-sm font-semibold text-foreground">{roleLabels[session.role]}</p>
                <p className="max-w-48 truncate text-xs text-muted-foreground lg:max-w-64">{session.email}</p>
              </div>
            </div>

            <button
              type="button"
              onClick={onLogout}
              className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-button border border-border bg-surface px-3 py-2 text-sm font-semibold text-foreground transition hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2 sm:px-4"
              aria-label="Log out"
            >
              <LogOut aria-hidden="true" size={18} strokeWidth={2} />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {showUserTabs && (
          <nav className="mt-3 flex min-w-0 gap-1 overflow-x-auto border-t border-border pt-3" aria-label="User portal sections" role="tablist">
            {(["dashboard", "overview"] as const).map((tab) => {
              const selected = activeUserTab === tab;
              const label = tab === "dashboard" ? "Dashboard" : "Overview";
              return (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-controls={`${tab}-panel`}
                  id={`${tab}-tab`}
                  onClick={() => onUserTabChange(tab)}
                  className={`min-h-11 shrink-0 rounded-button px-4 py-2 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-blue focus-visible:ring-offset-2 ${
                    selected ? "bg-primary-navy text-white" : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>
        )}
      </PageContainer>
    </header>
  );
}
