import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Plus,
  ReceiptText,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { formatDateTime } from '../utils/format.js';

export function WalletCard({
  balance = 0,
  transactions = [],
  unpaidBookings = [],
  onPayBooking,
  payingBookingId = null,
  loading = false,
  onAddCash,
}) {
  const totalSpent = transactions
    .filter((t) => t.direction === 'Debit' && t.status === 'Completed')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  const totalTopUps = transactions
    .filter((t) => t.direction === 'Credit' && t.status === 'Completed')
    .reduce((sum, t) => sum + Number(t.amount || 0), 0);

  return (
    <div className="space-y-6">
      {/* Wallet Hero Summary Card */}
      <section className="rounded-[24px] border border-[#D6E3F5] bg-[#125FD6] p-6 text-white shadow-[0_14px_36px_rgba(18,95,214,0.22)] sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="inline-flex items-center gap-2 text-xs font-medium text-white/80">
              <Wallet className="h-4 w-4" />
              Sahulat Internal Wallet (Simulated PKR)
            </div>
            <p className="mt-2 font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
              PKR {Number(balance).toLocaleString()}
            </p>
            <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-white/85">
              <ShieldCheck className="h-3.5 w-3.5" />
              Instant one-tap booking payments with zero double-charge protection.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={onAddCash}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-xs font-semibold text-[#125FD6] shadow-sm transition-transform hover:scale-[1.02] hover:bg-[#F3F7FF]"
            >
              <Plus className="h-4 w-4" />
              Add Cash
            </button>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-2 gap-3 border-t border-white/15 pt-5 sm:max-w-md">
          <div>
            <p className="text-[11px] text-white/75">Total Added</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
              +PKR {totalTopUps.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-white/75">Total Paid</p>
            <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
              -PKR {totalSpent.toLocaleString()}
            </p>
          </div>
        </div>
      </section>

      {/* Pending Unpaid Bookings — One-Tap Wallet Checkout */}
      {unpaidBookings.length > 0 && typeof onPayBooking === 'function' && (
        <section className="rounded-[24px] border border-[#DCE6F5] bg-white p-5 sm:p-6">
          <div className="mb-4 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#16191D]">
                Pending Payments ({unpaidBookings.length})
              </h2>
              <p className="text-xs text-[#616A64]">
                Pay directly from your Sahulat Wallet with instant QR receipt.
              </p>
            </div>
          </div>
          <div className="divide-y divide-[#F0F3F7]">
            {unpaidBookings.map((b) => {
              const amount = Number(b.amount ?? 1500);
              const isPaying = payingBookingId === b._id;
              const lowBalance = Number(balance) < amount;
              return (
                <div
                  key={b._id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#16191D]">
                      {b.serviceTitle}
                      <span className="ml-2 font-mono text-xs font-medium text-[#125FD6]">
                        {b.trackingNumber}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs text-[#5E697A]">
                      {b.provider?.name || 'Verified Provider'} · {b.scheduledDate} · {b.scheduledTime}
                    </p>
                  </div>
                  <div className="flex items-center justify-between gap-3 sm:justify-end shrink-0">
                    <div className="sm:text-right">
                      <p className="font-mono text-sm font-bold text-[#16191D] tabular-nums">
                        PKR {amount.toLocaleString()}
                      </p>
                      <p className={`text-[11px] font-medium ${lowBalance ? 'text-[#B42318]' : 'text-[#9A5B13]'}`}>
                        {lowBalance ? 'Add cash to pay' : 'Unpaid'}
                      </p>
                    </div>
                    {lowBalance ? (
                      <button
                        type="button"
                        onClick={onAddCash}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#125FD6] bg-[#EEF4FF] px-4 text-xs font-semibold text-[#125FD6] hover:bg-[#125FD6] hover:text-white transition-colors"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add Cash
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(payingBookingId)}
                        onClick={() => onPayBooking(b)}
                        className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#125FD6] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#0E4DB0] disabled:cursor-not-allowed disabled:opacity-55"
                      >
                        <Wallet className="h-3.5 w-3.5" />
                        {isPaying ? 'Paying...' : 'Pay Now'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Transactions Ledger */}
      <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#16191D]">
              Wallet Transactions ({transactions.length})
            </h2>
            <p className="text-xs text-[#616A64]">
              Every simulated top-up and idempotent booking payment is logged here.
            </p>
          </div>
          <button
            type="button"
            onClick={onAddCash}
            className="self-start rounded-full border border-[#D6E1F0] px-4 py-1.5 text-xs font-medium text-[#16191D] hover:border-[#125FD6] hover:text-[#125FD6] sm:self-auto"
          >
            + Top up balance
          </button>
        </div>

        {loading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-[#F4F6F9]" />
            ))}
          </div>
        ) : transactions.length === 0 ? (
          <div className="py-12 text-center">
            <Wallet className="mx-auto h-8 w-8 text-[#B5C1D2]" />
            <p className="mt-3 text-sm font-medium text-[#16191D]">No transactions yet</p>
            <p className="mt-1 text-xs text-[#616A64]">
              Add simulated cash or pay for an active booking to see your ledger.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#F0F3F7]">
            {transactions.map((txn) => {
              const isCredit = txn.direction === 'Credit';
              return (
                <div
                  key={txn._id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                        isCredit
                          ? 'bg-[#E9F5EE] text-[#1F6A43]'
                          : 'bg-[#EAF2FF] text-[#125FD6]'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#16191D]">
                        {txn.type}
                        {txn.trackingNumber ? (
                          <span className="ml-2 font-mono text-xs font-medium text-[#125FD6]">
                            {txn.trackingNumber}
                          </span>
                        ) : null}
                      </p>
                      <p className="truncate text-xs text-[#5E697A]">
                        {txn.description || txn.paymentMethod}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[#7A8493] tabular-nums">
                        {txn.transactionCode} · {formatDateTime(txn.createdAt)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-4 pl-12 sm:pl-0 sm:justify-end shrink-0">
                    <div className="sm:text-right">
                      <p
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isCredit ? 'text-[#1F6A43]' : 'text-[#16191D]'
                        }`}
                      >
                        {isCredit ? '+' : '-'}PKR {Number(txn.amount).toLocaleString()}
                      </p>
                      <p className="font-mono text-[11px] text-[#7A8493] tabular-nums">
                        Bal: PKR {Number(txn.balanceAfter).toLocaleString()}
                      </p>
                    </div>

                    {txn.bookingId && txn.type === 'Booking Payment' && (
                      <Link
                        to={`/receipt/${txn.bookingId}`}
                        className="inline-flex items-center gap-1 rounded-full border border-[#D6E1F0] px-3 py-1.5 text-xs font-medium text-[#16191D] hover:border-[#125FD6] hover:text-[#125FD6]"
                      >
                        <ReceiptText className="h-3.5 w-3.5" />
                        Receipt
                      </Link>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}

export default WalletCard;
