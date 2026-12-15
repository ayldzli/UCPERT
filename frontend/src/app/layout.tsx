
import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "UCPERT | Ders Planlama",
  description: "Üniversite ders ve dönem planlama platformu.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="tr">
      <body className="min-h-screen flex flex-col antialiased">
        {children}
      </body>
    </html>
  );
}
