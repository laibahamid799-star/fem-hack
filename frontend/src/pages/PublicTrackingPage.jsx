import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';
import SahulatLogo from '../components/SahulatLogo.jsx';
import { formatDateTime, getStatusSurfaceClass } from '../utils/format.js';

const STEPS = ['Requested', 'Accepted', 'On the way', 'In Progress', 'Completed'];

export function PublicTrackingPage() {
  const { trackingNumber } = useParams();
  const [tracking, setTracking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadTracking = async () => {
    try {
      const res = await api.get(`/api/bookings/track/${encodeURIComponent(trackingNumber || '')}`);
      setTracking(res.data.tracking);
      setError('');
    } catch (err) {
      setError(getErrorMessage(err, 'No booking found for that tracking number.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setLoading(true);
    loadTracking();
    const timer = setInterval(loadTracking, 8000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trackingNumber]);

  const currentIdx = tracking ? STEPS.indexOf(tracking.status) : -1;
  const isCancelled = tracking?.status === 'Cancelled';

  return (
    <div className="min-h-screen bg-[#F6F9FD] px-4 py-8 text-[#16191D] sm:px-6 lg:py-12">
      <div className="mx-auto max-w-2xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#5E697A] hover:text-[#16191D]"
          >
            <ArrowLeft className="h-4 w-4" />
            Sahulat Home
          </Link>
          <SahulatLogo size={28} />
        </div>

        {loading ? (
          <div className="rounded-[28px] border border-[#E4ECF6] bg-white p-10 text-center">
            <div className="mx-auto h-6 w-40 animate-pulse rounded-lg bg-[#EFF3F8]" />
            <p className="mt-3 text-xs text-[#616A64]">Fetching live booking status...</p>
          </div>
        ) : error || !tracking ? (
          <div className="rounded-[28px] border border-[#EBCACA] bg-white p-8 text-center">
            <p className="text-base font-semibold text-[#16191D]">Tracking ID not found</p>
            <p className="mt-1.5 text-xs text-[#9B2222]">{error}</p>
            <Link
              to="/"
              className="mt-5 inline-block rounded-full bg-[#16191D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#125FD6]"
            >
              Back to Home
            </Link>
          </div>
        ) : (
          <motion.section
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className="rounded-[28px] border border-[#DCE6F5] bg-white p-6 shadow-[0_14px_40px_rgba(18,52,110,0.06)] sm:p-8"
          >
            <div className="flex flex-col gap-3 border-b border-[#EEF2F7] pb-5 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="font-mono text-xs font-semibold text-[#125FD6]">
                  {tracking.trackingNumber}
                </p>
                <h1 className="mt-1 text-xl font-bold tracking-tight text-[#16191D] sm:text-2xl">
                  {tracking.serviceTitle}
                </h1>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#5E697A]">
                  <span>{tracking.category}</span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#125FD6]" />
                    {tracking.area}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Calendar className="h-3.5 w-3.5 text-[#125FD6]" />
                    {tracking.scheduledDate} · {tracking.scheduledTime}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`rounded-md px-3 py-1 text-xs font-semibold ${getStatusSurfaceClass(
                    tracking.status
                  )}`}
                >
                  {tracking.status}
                </span>
                <button
                  type="button"
                  onClick={loadTracking}
                  title="Refresh status"
                  aria-label="Refresh status"
                  className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D6E1F0] text-[#5E697A] hover:border-[#125FD6] hover:text-[#125FD6]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {/* Assigned Provider (public safe info only) */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EEF2F7] bg-[#F8FAFD] px-4 py-3 text-xs">
              <span className="text-[#5E697A]">
                Assigned specialist:{' '}
                <strong className="text-[#16191D]">{tracking.providerName}</strong>
              </span>
              {tracking.providerVerified && (
                <span className="inline-flex items-center gap-1 font-semibold text-[#125FD6]">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Verified Provider
                </span>
              )}
            </div>

            {/* Progress Stepper */}
            {!isCancelled && (
              <div className="mt-6 grid grid-cols-5 gap-1.5 sm:gap-2">
                {STEPS.map((step, i) => {
                  const done = currentIdx >= i;
                  return (
                    <div key={step} className="text-center">
                      <div
                        className={`h-1.5 rounded-full transition-colors ${
                          done ? 'bg-[#125FD6]' : 'bg-[#E5ECF6]'
                        }`}
                      />
                      <p
                        className={`mt-1.5 truncate text-[10px] font-medium ${
                          done ? 'text-[#125FD6]' : 'text-[#8B95A5]'
                        }`}
                      >
                        {step}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Immutable Status History Timeline */}
            <div className="mt-7">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[#16191D]">
                  Immutable Status Timeline
                </h2>
                <span className="inline-flex items-center gap-1 text-[11px] text-[#6E7887]">
                  <Lock className="h-3 w-3 text-[#125FD6]" />
                  Read-only
                </span>
              </div>

              <ol className="space-y-3 border-l-2 border-[#DCE6F5] pl-4">
                {(tracking.statusHistory || []).map((entry, idx) => (
                  <li key={`${entry.status}-${idx}`} className="relative">
                    <span className="absolute -left-[23px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-[#125FD6] ring-4 ring-white">
                      {entry.status === 'Completed' ? (
                        <CheckCircle2 className="h-2.5 w-2.5 text-white" />
                      ) : (
                        <Clock className="h-2 w-2 text-white" />
                      )}
                    </span>
                    <div className="rounded-xl border border-[#EEF2F7] bg-[#FAFCFF] px-3.5 py-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#16191D]">
                          {entry.status}
                        </span>
                        <span className="font-mono text-[11px] text-[#6E7887] tabular-nums">
                          {formatDateTime(entry.timestamp)}
                        </span>
                      </div>
                      {entry.note && (
                        <p className="mt-1 text-xs text-[#525B67]">{entry.note}</p>
                      )}
                      <p className="mt-0.5 text-[10px] text-[#7A8493]">
                        Updated by {entry.role}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="mt-7 flex flex-col gap-3 rounded-2xl bg-[#F2F7FF] p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-xs text-[#3B4758]">
                <strong className="text-[#16191D]">Privacy protected:</strong> Customer phone,
                email, and street address are hidden on public tracking links.
              </p>
              <Link
                to="/register"
                className="shrink-0 rounded-full bg-[#16191D] px-4 py-2 text-center text-xs font-semibold text-white hover:bg-[#125FD6]"
              >
                Book a service
              </Link>
            </div>
          </motion.section>
        )}
      </div>
    </div>
  );
}

export default PublicTrackingPage;
