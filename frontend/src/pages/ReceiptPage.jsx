import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import {
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  Printer,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';
import SahulatLogo from '../components/SahulatLogo.jsx';
import { formatDateTime } from '../utils/format.js';

export function ReceiptPage() {
  const { bookingId } = useParams();
  const navigate = useNavigate();

  const [receipt, setReceipt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .get(`/api/wallet/receipt/${bookingId}`)
      .then((res) => {
        if (active) setReceipt(res.data.receipt);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Could not load payment receipt.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bookingId]);

  const trackingUrl = receipt?.booking?.trackingNumber
    ? `${window.location.origin}/track/${receipt.booking.trackingNumber}`
    : '';

  return (
    <div className="min-h-screen bg-[#F6F9FD] px-4 py-8 text-[#16191D] sm:px-6 lg:py-12 print:bg-white print:p-0">
      <div className="mx-auto max-w-2xl">
        {/* Top Action Bar (hidden when printing) */}
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 print:hidden">
          <button
            type="button"
            onClick={() => navigate(-1)}
            className="inline-flex items-center gap-2 rounded-full border border-[#D6E1F0] bg-white px-4 py-2 text-xs font-medium text-[#16191D] hover:border-[#125FD6] hover:text-[#125FD6]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back
          </button>

          {receipt && (
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/track/${receipt.booking.trackingNumber}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#D6E1F0] bg-white px-4 py-2 text-xs font-medium text-[#16191D] hover:border-[#125FD6] hover:text-[#125FD6]"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Public Tracker
              </Link>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#16191D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#125FD6]"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save Receipt
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="rounded-[28px] border border-[#E4ECF6] bg-white p-10 text-center">
            <div className="mx-auto h-8 w-40 animate-pulse rounded-lg bg-[#EFF3F8]" />
            <p className="mt-4 text-xs text-[#616A64]">Loading verified receipt...</p>
          </div>
        ) : error || !receipt ? (
          <div className="rounded-[28px] border border-[#EBCACA] bg-white p-8 text-center">
            <p className="text-base font-semibold text-[#16191D]">Receipt unavailable</p>
            <p className="mt-1.5 text-xs text-[#9B2222]">{error || 'Receipt not found.'}</p>
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="mt-5 rounded-full bg-[#16191D] px-5 py-2 text-xs font-semibold text-white"
            >
              Return to dashboard
            </button>
          </div>
        ) : (
          <motion.article
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden rounded-[28px] border border-[#DCE6F5] bg-white shadow-[0_14px_40px_rgba(18,52,110,0.08)] print:rounded-none print:border-0 print:shadow-none"
          >
            {/* Cobalt Blue Receipt Header */}
            <div className="bg-[#125FD6] px-6 py-7 text-white sm:px-8">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <SahulatLogo size={30} inverted />
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-white backdrop-blur-xs">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#9DF3C4]" />
                  PAID RECEIPT
                </span>
              </div>
              <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-xs text-white/75">Amount Paid (Simulated PKR)</p>
                  <p className="mt-1 font-mono text-3xl font-bold tracking-tight tabular-nums sm:text-4xl">
                    PKR {Number(receipt.transaction.amount).toLocaleString()}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="text-xs text-white/75">Tracking ID</p>
                  <p className="font-mono text-base font-semibold tracking-wide">
                    {receipt.booking.trackingNumber}
                  </p>
                </div>
              </div>
            </div>

            {/* Body */}
            <div className="p-6 space-y-6 sm:p-8">
              {/* Service & People Grid */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#EEF2F7] bg-[#F8FAFD] p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#6E7887]">
                    Service Details
                  </p>
                  <p className="mt-1.5 text-sm font-semibold text-[#16191D]">
                    {receipt.booking.serviceTitle}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5E697A]">
                    {receipt.booking.category} · {receipt.booking.area}
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#125FD6] tabular-nums">
                    {receipt.booking.scheduledDate} · {receipt.booking.scheduledTime}
                  </p>
                </div>

                <div className="rounded-2xl border border-[#EEF2F7] bg-[#F8FAFD] p-4">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[#6E7887]">
                    Participants
                  </p>
                  <p className="mt-1.5 text-xs text-[#5E697A]">
                    Customer:{' '}
                    <span className="font-semibold text-[#16191D]">
                      {receipt.booking.customer?.name || 'Customer'}
                    </span>
                  </p>
                  <p className="mt-1.5 flex items-center gap-1 text-xs text-[#5E697A]">
                    Provider:{' '}
                    <span className="font-semibold text-[#16191D]">
                      {receipt.booking.provider?.name || 'Specialist'}
                    </span>
                    {receipt.booking.provider?.verificationStatus === 'verified' && (
                      <ShieldCheck className="h-3.5 w-3.5 text-[#125FD6]" />
                    )}
                  </p>
                  <p className="mt-1 text-[11px] text-[#6E7887]">
                    Booking status: <span className="font-medium text-[#16191D]">{receipt.booking.status}</span>
                  </p>
                </div>
              </div>

              {/* Payment Metadata Table */}
              <dl className="divide-y divide-[#EEF2F7] rounded-2xl border border-[#E4ECF6] px-4 text-xs sm:px-5">
                <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <dt className="text-[#616A64]">Payment Method</dt>
                  <dd className="inline-flex items-center gap-1.5 font-semibold text-[#16191D]">
                    <Wallet className="h-3.5 w-3.5 text-[#125FD6]" />
                    {receipt.transaction.paymentMethod || 'Sahulat Wallet'}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <dt className="text-[#616A64]">Transaction ID</dt>
                  <dd className="font-mono font-semibold text-[#16191D]">
                    {receipt.transaction.transactionCode}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <dt className="text-[#616A64]">Idempotency Reference</dt>
                  <dd className="max-w-full break-all font-mono text-[11px] text-[#4F5852]">
                    {receipt.transaction.idempotencyKey || '—'}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <dt className="text-[#616A64]">Paid Timestamp</dt>
                  <dd className="font-mono text-[#16191D] tabular-nums">
                    {formatDateTime(receipt.booking.paidAt || receipt.transaction.createdAt)}
                  </dd>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <dt className="font-semibold text-[#16191D]">Total Paid</dt>
                  <dd className="font-mono text-sm font-bold text-[#125FD6] tabular-nums">
                    PKR {Number(receipt.transaction.amount).toLocaleString()}
                  </dd>
                </div>
              </dl>

              {/* Scannable QR Code for Public Tracking Page */}
              <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-[#C7D7EE] bg-[#F7FAFF] p-5 text-center sm:flex-row sm:text-left">
                <div className="shrink-0 rounded-2xl border border-[#DCE6F5] bg-white p-3 shadow-xs">
                  <QRCodeSVG
                    value={trackingUrl}
                    size={104}
                    fgColor="#16191D"
                    bgColor="#FFFFFF"
                    level="M"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#16191D]">
                    Scan QR for Live Public Tracking
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#5E697A]">
                    Anyone with this receipt can scan the QR code to verify service status and
                    immutable timeline updates. Sensitive customer contact details and street
                    address remain hidden.
                  </p>
                  <Link
                    to={`/track/${receipt.booking.trackingNumber}`}
                    className="mt-2 inline-block break-all font-mono text-[11px] font-medium text-[#125FD6] hover:underline"
                  >
                    {trackingUrl}
                  </Link>
                </div>
              </div>

              <p className="text-center text-[11px] text-[#7A8493]">
                Simulated internal Sahulat Wallet receipt · No external card or bank charge was made.
              </p>
            </div>
          </motion.article>
        )}
      </div>
    </div>
  );
}

export default ReceiptPage;
