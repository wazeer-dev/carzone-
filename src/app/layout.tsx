import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/ToastProvider";
import { FirebaseInit } from "@/components/layout/FirebaseInit";
import { DemoSyncProvider } from "@/components/layout/DemoSyncProvider";
import { isDemoMode } from "@/lib/firebase-admin";

export const metadata: Metadata = {
  title: "CarZone — Operations, POS & GST Billing",
  description:
    "Minimalist Car Accessories Operations, Fitment Pipeline, POS Billing & GST Accounting.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const demoMode = isDemoMode();
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#090D16] font-sans text-slate-100 antialiased selection:bg-blue-500/30 selection:text-white">
        <FirebaseInit />
        <DemoSyncProvider demoMode={demoMode}>
          <ToastProvider>{children}</ToastProvider>
        </DemoSyncProvider>
      </body>
    </html>
  );
}
