// Settings & Status (the page itself is in SettingsPage.jsx; the scheduled-jobs card in JobsCard.jsx).
import SettingsPage from "./SettingsPage";

export const metadata = { title: "Settings & Status" };

// The page: everything is drawn in the browser from the API's answers.
export default function Settings() {
  return <SettingsPage />;
}
