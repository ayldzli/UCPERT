import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthProvider } from "@/lib/auth-context";
import AppHeader from "@/components/AppHeader";
import VerifyEmailBanner from "@/components/account/VerifyEmailBanner";
import "./globals.css";

export const metadata: Metadata = {
  title: "UCPERT – University Course Planner",
  description:
    "Upload your curriculum, build a weekly course plan, spot time conflicts and share the plan with your advisor.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <AuthProvider>
          <div className="mx-auto flex w-full max-w-screen-sm flex-1 flex-col gap-4 p-4 lg:max-w-[1200px]">
            {/* AppHeader reads the URL (usePathname); Next 16 needs that inside <Suspense> on dynamic routes
                such as /advisor/[token]. Static pages still render the header at build time. */}
            <Suspense fallback={null}>
              <AppHeader />
            </Suspense>
            <VerifyEmailBanner />
            <main className="flex flex-1 flex-col gap-4">{children}</main>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
