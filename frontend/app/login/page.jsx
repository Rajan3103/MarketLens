// /login: the password page, centred on the screen without the menu (AppShell leaves it out on this page).
// It reads ?next= from the address, so the form sits inside <Suspense>.
import { Suspense } from "react";

import { Skeleton } from "@/components/ui/skeleton";

import LoginForm from "./LoginForm";

export const metadata = { title: "Log in" };

// The page: the login box in the middle (a grey box while it loads).
export default function LoginPage() {
  return (
    <main id="main" className="flex min-h-screen items-center justify-center p-4">
      <Suspense fallback={<Skeleton className="h-80 w-full max-w-sm rounded-xl" />}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
