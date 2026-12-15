import type { Metadata } from "next";
import { AuthProvider } from "@/lib/auth-context";
import AppHeader from "@/components/AppHeader";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "UCPERT – University Course Planner",
  description:
    "Upload your curriculum, build a weekly course plan, spot time conflicts and share the plan with your advisor.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: THEME_SCRIPT sets data-theme on <html> before React hydrates.
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="flex min-h-full flex-col">
        <AuthProvider>
          <div className="mx-auto flex w-full max-w-screen-sm flex-1 flex-col gap-4 p-4 lg:max-w-[1200px]">
            <AppHeader />
            <main className="flex flex-1 flex-col gap-4">{children}</main>
          </div>
        </AuthProvider>
      </body>
    </html>
  );
}
