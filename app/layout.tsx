import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'Goal OS — Make progress visible', description: 'A personal system for planning goals and tracking real progress.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
