import {
  BarChart3,
  Bot,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cpu,
  LayoutDashboard,
  Map,
  Settings,
  X,
} from "lucide-react";
import type { ComponentType } from "react";
import type { NavItem, NavPageId } from "../../types";
import { IconButton } from "../ui";

interface SidebarProps {
  items: NavItem[];
  activePage: NavPageId;
  collapsed: boolean;
  mobileOpen: boolean;
  onSelectPage: (pageId: NavPageId) => void;
  onToggleCollapse: () => void;
  onCloseMobile: () => void;
}

const NAV_ICON_MAP: Record<NavPageId, ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  simulation: Map,
  robots: Bot,
  tasks: ClipboardList,
  algorithms: Cpu,
  analytics: BarChart3,
  settings: Settings,
};

function SwarmLogoMark() {
  return (
    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-soft-orange-border bg-soft-orange shadow-[var(--sw-shadow-xs)]">
      <svg viewBox="0 0 24 24" fill="none" className="h-5 w-5" aria-hidden="true">
        <path
          d="M8 7h8M7.2 8.9l3.6 6.2M16.8 8.9l-3.6 6.2"
          stroke="#253746"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        <circle cx="6" cy="7" r="2.3" fill="#FF851B" />
        <circle cx="18" cy="7" r="2.3" fill="#38C6D8" />
        <circle cx="12" cy="17" r="2.3" fill="#FF851B" />
      </svg>
    </div>
  );
}

export function Sidebar({
  items,
  activePage,
  collapsed,
  mobileOpen,
  onSelectPage,
  onToggleCollapse,
  onCloseMobile,
}: SidebarProps) {
  const handleSelect = (pageId: NavPageId) => {
    onSelectPage(pageId);
    onCloseMobile();
  };

  return (
    <>
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-[#253746]/30 backdrop-blur-[1px] lg:hidden"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside
        aria-label="Primary Navigation"
        className={[
          "fixed inset-y-0 left-0 z-40 flex flex-col border-r border-border-subtle bg-surface-white transition-all duration-200 lg:sticky lg:top-0 lg:h-screen lg:translate-x-0",
          collapsed ? "lg:w-20" : "lg:w-72",
          mobileOpen ? "w-72 translate-x-0 shadow-[var(--sw-shadow-md)]" : "w-72 -translate-x-full",
        ].join(" ")}
      >
        <div
          className={[
            "flex h-16 items-center border-b border-border-subtle px-4",
            collapsed ? "lg:justify-center" : "justify-between",
          ].join(" ")}
        >
          <div className="flex items-center gap-3 overflow-hidden">
            <SwarmLogoMark />
            <div className={collapsed ? "lg:hidden" : "min-w-0"}>
              <p className="truncate text-sm font-bold tracking-tight text-text-main">
                SwarmWare <span className="text-brand-orange">AI</span>
              </p>
              <p className="truncate text-[11px] font-medium text-text-secondary">
                Think Together. Move Smarter.
              </p>
            </div>
          </div>

          <IconButton
            label="Close navigation menu"
            onClick={onCloseMobile}
            className="lg:hidden"
          >
            <X className="h-4 w-4" />
          </IconButton>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
          {items.map((item) => {
            const Icon = NAV_ICON_MAP[item.id];
            const isActive = activePage === item.id;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={collapsed ? item.label : undefined}
                aria-current={isActive ? "page" : undefined}
                className={[
                  "group relative flex w-full cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:outline-none",
                  collapsed ? "lg:justify-center lg:px-2" : "",
                  isActive
                    ? "border-soft-orange-border bg-soft-orange text-text-main"
                    : "border-transparent text-text-secondary hover:border-soft-cyan-border hover:bg-soft-cyan/60 hover:text-text-main",
                ].join(" ")}
              >
                {isActive && (
                  <span
                    className="absolute inset-y-1.5 left-0 w-1 rounded-r-full bg-brand-orange"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={[
                    "h-4 w-4 shrink-0 transition-colors",
                    isActive
                      ? "text-brand-orange"
                      : "text-text-secondary group-hover:text-[#167C8B]",
                  ].join(" ")}
                />
                <span className={collapsed ? "lg:hidden" : "flex-1 truncate"}>
                  {item.label}
                </span>
                {!collapsed && item.isPlaceholder && (
                  <span className="rounded border border-soft-cyan-border bg-soft-cyan px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#167C8B]">
                    Soon
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="hidden border-t border-border-subtle p-3 lg:block">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={[
              "flex w-full cursor-pointer items-center gap-2 rounded-lg border border-border-subtle bg-surface-gray px-3 py-2 text-xs font-medium text-text-secondary transition-colors duration-150 hover:border-brand-cyan hover:bg-soft-cyan/50 hover:text-text-main focus-visible:ring-2 focus-visible:ring-brand-cyan focus-visible:outline-none",
              collapsed ? "justify-center px-2" : "justify-between",
            ].join(" ")}
          >
            {!collapsed && <span>Collapse Sidebar</span>}
            {collapsed ? (
              <ChevronRight className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronLeft className="h-4 w-4 shrink-0" />
            )}
          </button>
        </div>
      </aside>
    </>
  );
}
