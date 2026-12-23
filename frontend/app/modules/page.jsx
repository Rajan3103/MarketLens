// Modules (/modules): greeting, today's tiles, "Continue where you left off" and the 12 modules (HomeDashboard.jsx).
// The address / itself opens the 3D tour (/explore); its "Open Modules →" button comes here.
import HomeDashboard from "./HomeDashboard";

export const metadata = { title: "Modules" };

// The page: just the dashboard.
export default function ModulesPage() {
  return <HomeDashboard />;
}
