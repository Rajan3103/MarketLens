"use client";
// The frame around every page: a "Skip to content" link, the menu on the left (it can shrink to icons only,
// remembered in this browser; on phones it opens as a sheet from the menu button), the top bar, the command
// palette (Ctrl+K) and the page itself. It also remembers the pages you open for Home's "Continue" list.
// The /login page and the public 3D story (/explore) are shown on their own, without any of this.
import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import CommandPalette from "@/components/shell/CommandPalette";
import SidebarNav, { Logo } from "@/components/shell/Sidebar";
import TopBar from "@/components/shell/TopBar";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import useRecentPages from "@/lib/recentPages";
import { standsAlone } from "@/lib/standalone";
import useStoredState from "@/lib/useStoredState";

export default function AppShell({ children }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useStoredState("marketlens:sidebar-collapsed", false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const { remember } = useRecentPages();

  const alone = standsAlone(pathname);

  // Remember every page you open (for "Continue where you left off"), but not /login or /explore.
  useEffect(() => { if (!alone) remember(pathname); }, [pathname, remember, alone]);

  // /login and /explore stand alone: no menu, no top bar, no search box (they would ask the API, and /explore is
  // public and never calls it). The page brings its own <main>.
  if (alone) return children;

  return (
    <div className="flex min-h-screen">
      <a href="#main" className="sr-only z-50 rounded-md bg-primary px-4 py-2 text-primary-foreground
        focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Skip to content
      </a>

      {/* wide screens: the menu column */}
      <aside className={`sticky top-0 hidden h-screen shrink-0 flex-col border-r bg-sidebar transition-[width]
        md:flex ${collapsed ? "w-16" : "w-72"}`} aria-label="Menu">
        <div className={`flex h-14 items-center border-b px-3 ${collapsed ? "justify-center" : "justify-between"}`}>
          {!collapsed && <Logo />}
          <Button variant="ghost" size="icon-sm" onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Show the full menu" : "Shrink the menu to icons"} aria-pressed={collapsed}>
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </Button>
        </div>
        <ScrollArea className="min-h-0 flex-1">
          <div className="p-2">
            <SidebarNav collapsed={collapsed} />
          </div>
        </ScrollArea>
      </aside>

      {/* phones: the same menu in a sheet */}
      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-72 gap-0 bg-sidebar p-0">
          <SheetHeader className="border-b px-3 py-2.5">
            <SheetTitle asChild><div><Logo onClick={() => setMenuOpen(false)} /></div></SheetTitle>
            <SheetDescription className="sr-only">Every page of MarketLens</SheetDescription>
          </SheetHeader>
          <ScrollArea className="min-h-0 flex-1">
            <div className="p-2"><SidebarNav onNavigate={() => setMenuOpen(false)} /></div>
          </ScrollArea>
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onOpenMenu={() => setMenuOpen(true)} onOpenSearch={() => setSearchOpen(true)} />
        <main id="main" tabIndex={-1} className="w-full max-w-7xl flex-1 px-4 py-6 outline-none md:px-8">
          {children}
        </main>
      </div>
      <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} />
    </div>
  );
}
