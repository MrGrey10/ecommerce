import type { Metadata } from 'next';
import Link from 'next/link';
import '../globals.css';

export const metadata: Metadata = {
  title: 'Art Mento editor',
  robots: { index: false, follow: false },
};

export const dynamic = 'force-dynamic';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-paper">
        <header className="border-b border-ink-300/40">
          <div className="mx-auto flex max-w-[1280px] items-baseline justify-between px-6 py-4">
            <Link href="/admin" className="font-display text-xl">
              Art Mento editor
            </Link>
            <nav className="flex gap-6 type-micro">
              <Link href="/admin" className="hover:text-gold-500">
                Products
              </Link>
              <Link href="/admin/media" className="hover:text-gold-500">
                Media
              </Link>
              <Link href="/admin/payments" className="hover:text-gold-500">
                Payments
              </Link>
              <Link href="/uk/shop" className="text-ink-600 hover:text-gold-500">
                Storefront
              </Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-[1280px] px-6 py-10">{children}</main>
      </body>
    </html>
  );
}
