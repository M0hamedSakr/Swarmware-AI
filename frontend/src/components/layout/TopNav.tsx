import { Bell, ChevronRight, Menu, Radio, UserCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { SYSTEM_NOTIFICATIONS } from "../../data/demoData";
import type { UseHealthCheckResult } from "../../hooks/useHealthCheck";
import type { NavItem } from "../../types";
import { IconButton, StatusBadge } from "../ui";

interface TopNavProps {
  currentPage: NavItem;
  health: UseHealthCheckResult;
  onOpenMobileMenu: () => void;
  onNavigateToOverview: () => void;
  onNavigateToSettings: () => void;
}

export function TopNav({
  currentPage,
  health,
  onOpenMobileMenu,
  onNavigateToOverview,
  onNavigateToSettings,
}: TopNavProps) {
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!notificationsOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNotificationsOpen(false);
      }
    };

    const handleClickOutside = (event: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("mousedown", handleClickOutside);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("mousedown", handleClickOutside);
    };
  }, [notificationsOpen]);

  const apiBadge =
    health.status === "connected"
      ? { label: "API Online", tone: "success" as const, pulse: false }
      : health.status === "checking"
        ? { label: "API Checking", tone: "cyan" as const, pulse: true }
        : { label: "API Offline", tone: "error" as const, pulse: false };

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border-subtle bg-surface-white/95 px-4 backdrop-blur-xs sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <IconButton
          label="Open navigation menu"
          onClick={onOpenMobileMenu}
          className="lg:hidden"
        >
          <Menu className="h-4 w-4" />
        </IconButton>

        <div className="min-w-0">
          <div className="hidden items-center gap-1 text-[11px] font-medium text-text-secondary sm:flex">
            <button
              type="button"
              onClick={onNavigateToOverview}
              className="cursor-pointer transition-colors hover:text-brand-orange focus-visible:outline-none"
            >
              SwarmWare AI
            </button>
            <ChevronRight className="h-3 w-3 text-text-muted" aria-hidden="true" />
            <span className="truncate text-text-main">{currentPage.label}</span>
          </div>
          <h1 className="truncate text-base font-semibold tracking-tight text-text-main sm:text-lg">
            {currentPage.label}
          </h1>
        </div>
      </div>

      <div className="flex items-center gap-2 sm:gap-3">
        <div
          className="hidden items-center gap-2 rounded-lg border border-soft-cyan-border bg-soft-cyan px-3 py-1.5 text-xs font-medium text-[#167C8B] md:flex"
          title="Warehouse simulation controls are ready"
        >
          <Radio className="h-3.5 w-3.5 text-brand-cyan" aria-hidden="true" />
          <span>Simulation: Ready</span>
        </div>

        <button
          type="button"
          onClick={onNavigateToSettings}
          title={`Backend health check (${apiBadge.label}) — click to view details`}
          className="hidden cursor-pointer rounded-md focus-visible:ring-2 focus-visible:ring-brand-cyan focus-visible:outline-none sm:inline-flex"
        >
          <StatusBadge
            label={apiBadge.label}
            tone={apiBadge.tone}
            pulseDot={apiBadge.pulse}
            className="px-3 py-1.5 text-xs"
          />
        </button>

        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setNotificationsOpen((prev) => !prev)}
            aria-label="Toggle notifications"
            aria-expanded={notificationsOpen}
            title="Notifications"
            className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-border-subtle bg-surface-white text-text-secondary transition-colors duration-150 hover:border-brand-orange hover:bg-soft-orange/50 hover:text-brand-orange focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:outline-none"
          >
            <Bell className="h-4 w-4" />
            <span
              className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-brand-orange"
              aria-hidden="true"
            />
          </button>

          {notificationsOpen && (
            <div
              role="region"
              aria-label="System Notifications"
              className="absolute right-0 mt-2 w-80 rounded-xl border border-border-subtle bg-surface-white p-3.5 shadow-[var(--sw-shadow-md)]"
            >
              <div className="flex items-center justify-between border-b border-border-subtle pb-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-text-main">
                  Notifications
                </span>
                <StatusBadge label="SYSTEM" tone="cyan" showDot={false} />
              </div>
              <ul className="mt-2.5 space-y-2">
                {SYSTEM_NOTIFICATIONS.map((item) => (
                  <li
                    key={item.id}
                    className="rounded-lg border border-border-subtle bg-surface-gray p-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-text-main">
                        {item.title}
                      </p>
                      <span className="font-mono text-[10px] font-semibold text-[#167C8B]">
                        {item.time}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-text-secondary">
                      {item.detail}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 rounded-lg border border-border-subtle bg-surface-gray px-2.5 py-1.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-soft-orange-border bg-soft-orange text-brand-orange">
            <UserCheck className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="hidden text-left leading-tight sm:block">
            <p className="text-xs font-semibold text-text-main">
              Operations Lead
            </p>
            <p className="text-[10px] text-text-secondary">Fleet Console</p>
          </div>
        </div>
      </div>
    </header>
  );
}
