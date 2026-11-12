import { listPaymentExceptions } from '@/shared/admin/client';
import { requireAdmin } from '@/shared/admin/require-admin';
import { formatUah } from '@/shared/lib/money';

export const dynamic = 'force-dynamic';

const REASON_LABEL = {
  order_not_pending: 'Order was not pending',
  amount_mismatch: 'Amount mismatch',
  order_unknown: 'Order not found',
} as const;

export default async function AdminPaymentsPage() {
  const claims = await requireAdmin();
  const exceptions = await listPaymentExceptions(claims.sub);

  return (
    <div>
      <h1 className="font-display text-3xl">Payments</h1>

      {exceptions.length === 0 ? (
        <p className="mt-10 text-sm text-ink-600">No payments need attention.</p>
      ) : (
        <table className="mt-8 w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-ink-300/60 text-left type-micro text-ink-600">
              <th className="py-3 pr-4 font-medium">When</th>
              <th className="py-3 pr-4 font-medium">Provider</th>
              <th className="py-3 pr-4 font-medium">Order</th>
              <th className="py-3 pr-4 font-medium">Amount</th>
              <th className="py-3 pr-4 font-medium">Currency</th>
              <th className="py-3 pr-4 font-medium">Reason</th>
              <th className="py-3 font-medium">Reference</th>
            </tr>
          </thead>
          <tbody>
            {exceptions.map((item) => (
              <tr
                key={`${item.provider}-${item.reference}-${item.recordedAt}`}
                className="border-b border-ink-300/30"
              >
                <td className="py-3 pr-4 type-micro text-ink-600">
                  {item.recordedAt.slice(0, 16).replace('T', ' ')}
                </td>
                <td className="py-3 pr-4">{item.provider}</td>
                <td className="py-3 pr-4">{item.orderNumber ?? '—'}</td>
                <td className="py-3 pr-4 type-price">{formatUah(item.amountUah, 'uk')}</td>
                <td className="py-3 pr-4 type-micro">{item.currency}</td>
                <td className="py-3 pr-4">{REASON_LABEL[item.reason]}</td>
                <td className="py-3 type-micro text-ink-600">{item.reference}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
