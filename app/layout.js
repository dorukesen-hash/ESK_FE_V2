import { Inter } from 'next/font/google';
import './globals.css';
import { Providers } from './providers';
import { SITE_URL } from '@/lib/seo';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
});

export const metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'ESK Packaging | Industrial Packaging Supplies', template: '%s | ESK Packaging' },
  description:
    'Strapping, load securement, edge protection, boxes and mailers for industrial shippers. Volume pricing, shipped from Dallas, TX.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
