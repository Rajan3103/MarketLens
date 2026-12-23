// Draws a module's lucide icon from its name in lib/modules.js (only these icons are bundled).
//
//   <ModuleIcon name="Rocket" className="size-4" />
import {
  Bot, ChartCandlestick, Download, FlaskConical, History, House, LayoutGrid, LibraryBig, Link2, MessageCircle,
  NotebookPen, Orbit, Palette, Rocket, Ruler, Settings, ShoppingBasket,
} from "lucide-react";

const ICONS = { Bot, ChartCandlestick, Download, FlaskConical, History, House, LibraryBig, Link2, MessageCircle,
  NotebookPen, Orbit, Palette, Rocket, Ruler, Settings, ShoppingBasket };

export default function ModuleIcon({ name, className = "size-4", ...rest }) {
  const Icon = ICONS[name] || LayoutGrid;
  return <Icon className={className} aria-hidden="true" {...rest} />;
}
