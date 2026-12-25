import type { Metadata } from 'next';
import './store.css';

export const metadata: Metadata = {
  title: { default: 'Motorbay | Auto & Moto Parts', template: '%s | Motorbay' },
  description: 'Shop car parts, motorcycle parts, oils and fluids at Motorbay Bangladesh.',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
