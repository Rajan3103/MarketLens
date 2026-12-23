// Home (/modules): greeting, today's tiles, "Continue where you left off" and About MarketLens (HomeDashboard.jsx).
// The address / itself opens the 3D tour (/explore); its "Open Modules →" button comes here.
import HomeDashboard from "./HomeDashboard";

export const metadata = { title: "Home" };

// The page: just the dashboard.
export default function ModulesPage() {
  return <HomeDashboard />;
}
