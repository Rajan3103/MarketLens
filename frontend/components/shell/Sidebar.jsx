"use client";
// The menu: the MarketLens logo, Start (Modules, Settings and the 3D tour), then the 12 modules in their 4 groups (lib/modules.js), with icons,
// numbers, the open page highlighted and a "Soon" badge on modules not built yet. `collapsed` shows icons only
// (each with a tooltip and an aria-label). Used on wide screens (left column) and inside the phone Sheet.
import { ChartNoAxesCombined } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import ModuleIcon from "@/components/ModuleIcon";
import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { GROUPS, START_PAGES } from "@/lib/modules";

// The 3D tour of the project (/explore, also what the address / opens). Only in the menu: it is not an app page.
const TOUR = { title: "3D tour", href: "/explore", icon: "Orbit" };

// The logo and name (just the logo when collapsed).
export function Logo({ collapsed = false, onClick }) {
  return (
    <Link href="/modules" onClick={onClick} aria-label="MarketLens modules"
      className="flex items-center gap-2 rounded-md px-2 py-1 font-bold outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <ChartNoAxesCombined className="size-4" aria-hidden="true" />
      </span>
      {!collapsed && <span className="text-base">MarketLens</span>}
    </Link>
  );
}

// One menu link (the icon only, with a tooltip, when collapsed).
function MenuLink({ item, active, collapsed, onNavigate }) {
  const soon = item.web === "soon";
  const label = item.num ? `${item.num}. ${item.title}` : item.title;
  const link = (
    <Link href={item.href} onClick={onNavigate} aria-current={active ? "page" : undefined}
      aria-label={collapsed ? `${label}${soon ? " (coming soon)" : ""}` : undefined}
      className={`flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm outline-none transition-colors
        focus-visible:ring-3 focus-visible:ring-ring/50 ${collapsed ? "justify-center" : ""}
        ${active ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"}`}>
      <ModuleIcon name={item.icon} className={`size-4 shrink-0 ${active ? "text-sidebar-primary" : ""}`} />
      {!collapsed && (
        <>
          {item.num && <span className="num w-5 shrink-0 text-xs text-muted-foreground">{item.num}.</span>}
          <span className="min-w-0 flex-1 truncate">{item.title}</span>
          {soon && <Badge variant="outline" className="h-4 shrink-0 px-1 text-[0.65rem] text-muted-foreground">Soon</Badge>}
        </>
      )}
    </Link>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{label}{soon ? " · coming soon" : ""}</TooltipContent>
    </Tooltip>
  );
}

// The sections: Start, then each group of modules.
export default function SidebarNav({ collapsed = false, onNavigate }) {
  const pathname = usePathname();
  const sections = [{ name: "Start", items: [...START_PAGES, TOUR] }, ...GROUPS.map((g) => ({ name: g.name, items: g.modules }))];
  return (
    <nav aria-label="Main menu" className="space-y-4">
      {sections.map((section) => (
        <div key={section.name}>
          {collapsed ? <div className="mx-auto mb-1 h-px w-6 bg-sidebar-border" aria-hidden="true" />
            : <p className="px-2.5 pb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{section.name}</p>}
          <ul className="space-y-0.5">
            {section.items.map((item) => (
              <li key={item.href}>
                <MenuLink item={item} active={pathname === item.href} collapsed={collapsed} onNavigate={onNavigate} />
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
