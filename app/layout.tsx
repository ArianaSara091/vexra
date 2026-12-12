import type { Metadata, Viewport } from 'next';
import '../src/index.css';

export const metadata: Metadata = {
  title: 'vexra.wtf — Minimalist Biolink Platform',
  description: 'Create a minimalist biolink profile at vexra.wtf with custom themes, music, social links and analytics.',
  openGraph: {
    title: 'vexra.wtf — Minimalist Biolink Platform',
    description: 'A minimalist biolink platform.',
    type: 'website',
  },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#07121b',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="dark">
      <body className="bg-[#080808] text-[#F8FAFC] antialiased selection:bg-[#168BFF]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
