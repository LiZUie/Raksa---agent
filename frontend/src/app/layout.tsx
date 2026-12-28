import type { Metadata } from 'next';
import { Barlow, IBM_Plex_Mono } from 'next/font/google';
import './globals.css';

const barlow = Barlow({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const ibmPlexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'RAKSA Command Center | Smart Fresh-Produce Vision, IoT Telemetry & Pricing Co-Pilot',
  description:
    'Platform operasional untuk toko sayur dan buah segar: pemindaian kesegaran visi komputer, telemetri IoT ruang pendingin, Python Quant Engine, dan persetujuan harga HITL.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${barlow.variable} ${ibmPlexMono.variable} dark`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var t=localStorage.getItem('raksa_theme');var d=document.documentElement;if(t==='light'){d.classList.remove('dark');d.classList.add('light');d.style.colorScheme='light';}else{d.classList.remove('light');d.classList.add('dark');d.style.colorScheme='dark';}}catch(e){}",
          }}
        />
      </head>
      <body className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink)] antialiased selection:bg-[var(--lime)] selection:text-[#191919]">
        {children}
      </body>
    </html>
  );
}
