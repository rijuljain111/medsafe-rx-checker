import type { Metadata } from "next";
import "./globals.css";
import { ByokKeyBar } from "@/components/ByokKeyBar";

export const metadata: Metadata = {
  title: "MedSafe Rx | Drug-Drug Interaction & Prescription Checker",
  description:
    "Scan a prescription or enter your medicines to spot harmful drug-drug interactions, food warnings, and doctor questions in plain language.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased selection:bg-teal-500/30 selection:text-teal-200">
        {children}
        <ByokKeyBar />
      </body>
    </html>
  );
}
