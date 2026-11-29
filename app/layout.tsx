import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import { withBasePath } from '../client/siteConfig';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
  variable: '--font-inter',
});

export const metadata: Metadata = {
  title: 'Scarioth — Cross-Exchange Arbitrage Scanner',
  description:
    'Scanner em tempo real de cotações e spreads de arbitragem (>= 0,01%) entre Binance e Kraken nos pares BTC/USDT, ETH/USDT e SOL/USDT.',
  icons: {
    icon: [
      { url: withBasePath('/favicon.ico'), sizes: 'any' },
      { url: withBasePath('/favicon-32x32.png'), sizes: '32x32', type: 'image/png' },
      { url: withBasePath('/favicon.png'), sizes: '64x64', type: 'image/png' },
    ],
    apple: [{ url: withBasePath('/apple-touch-icon.png'), sizes: '180x180', type: 'image/png' }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const isBuildDemo = process.env.NEXT_PUBLIC_SCARIOTH_DEMO === '1';

  return (
    <html
      lang="pt-BR"
      data-mode={isBuildDemo ? 'demo' : undefined}
      className={inter.variable}
    >
      <body className="min-h-screen bg-black text-neutral-100 antialiased selection:bg-white/20 selection:text-white">
        {children}
      </body>
    </html>
  );
}
