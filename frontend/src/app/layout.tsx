import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "RAKSA | AI Agent Kesegaran, Harga & Pasokan Pangan",
  description: "Command Center RAKSA untuk pemantauan kesegaran sayur, diskusi harga HITL, dan pengadaan UMKM.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
