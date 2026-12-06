import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Calendar,
  Check,
  Clock,
  Lock,
  MapPin,
  ReceiptText,
  ShieldCheck,
  User,
  Wallet,
  X,
} from 'lucide-react';
import {
  ACTIVE_FLOW_STEPS,
  NEXT_PROVIDER_STATUS,
  formatDateTime,
  getStatusSurfaceClass,
} from '../utils/format.js';

export function BookingTimelineModal({
  booking,
  userRole,
  onClose,
  onStatusUpdate,
  onPayBooking,
  isPaying = false,
  updating = false,
}) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');

  if (!booking) return null;

  const isCancelled = booking.status === 'Cancelled';
  const isCompleted = booking.status === 'Completed';
  const currentStepIdx = ACTIVE_FLOW_STEPS.indexOf(booking.status);

  const canProviderAdvance =
    userRole === 'Provider' && Boolean(NEXT_PROVIDER_STATUS[booking.status]);
  const nextProviderStatus = NEXT_PROVIDER_STATUS[booking.status];

  const canCustomerCancel =
    userRole === 'Customer' &&
    ['Requested', 'Accepted'].includes(booking.status);

  const canAdminCancel =
    userRole === 'Admin' && !isCompleted && !isCancelled;

  const canAdminAdvance =
    userRole === 'Admin' && Boolean(NEXT_PROVIDER_STATUS[booking.status]);

  const handleAction = async (targetStatus) => {
    setError('');
    try {
      await onStatusUpdate(booking._id, targetStatus, note.trim());
      setNote('');
    } catch (err) {
      setError(err?.message || 'Could not update booking status.');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/30" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-modal-title"
        className="relative z-10 flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border border-[#E4ECF6] bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#EEF1EF] px-6 py-5">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-mono text-sm font-semibold text-[#125FD6] tabular-nums">
                {booking.trackingNumber}
              </span>
              <span aria-hidden="true" className="text-[#C3CBC6]">·</span>
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-medium ${getStatusSurfaceClass(
                  booking.status
                )}`}
              >
                {booking.status}
              </span>
            </div>
            <h2
              id="booking-modal-title"
              className="mt-1 text-xl font-semibold text-[#16191D]"
            >
              {booking.serviceTitle}
            </h2>
            <p className="mt-0.5 text-xs text-[#616A64]">
              {booking.category} · {booking.area}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking details"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[#F2F5F3]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Lifecycle Stepper */}
          {!isCancelled ? (
            <div>
              <p className="mb-3 text-xs font-medium text-[#616A64]">
                Live booking progress
              </p>
              <div className="grid grid-cols-5 gap-2">
                {ACTIVE_FLOW_STEPS.map((step, idx) => {
                  const done = idx <= currentStepIdx;
                  const active = idx === currentStepIdx;
                  return (
                    <div key={step} className="flex flex-col items-center text-center">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition-colors ${
                          done
                            ? 'bg-[#125FD6] text-white'
                            : 'border border-[#D6E1F0] bg-[#F7F9F8] text-[#8A948D]'
                        } ${active ? 'ring-4 ring-[#DCE9FC]' : ''}`}
                      >
                        {idx < currentStepIdx || isCompleted ? (
                          <Check className="h-4 w-4" />
                        ) : (
                          idx + 1
                        )}
                      </div>
                      <span
                        className={`mt-2 text-[11px] leading-tight ${
                          done ? 'font-semibold text-[#16191D]' : 'text-[#7F8982]'
                        }`}
                      >
                        {step}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#FBEAEA] px-4 py-3 text-xs text-[#8E2424]">
              This booking was cancelled. The full audit log below remains permanently recorded.
            </div>
          )}

          {/* Wallet Payment Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#DCE6F5] bg-[#F7FAFF] px-4 py-3">
            <div>
              <p className="text-[11px] font-medium text-[#5E697A]">Service Fee (Sahulat Wallet)</p>
              <p className="mt-0.5 flex items-center gap-2 font-mono text-sm font-bold text-[#16191D] tabular-nums">
                <span>PKR {Number(booking.amount ?? 1500).toLocaleString()}</span>
                <span
                  className={`rounded-full px-2 py-0.5 font-sans text-[10px] font-semibold ${
                    booking.paymentStatus === 'Paid'
                      ? 'bg-[#E6F6EC] text-[#1F6A43]'
                      : 'bg-[#FEF3E2] text-[#9A5B13]'
                  }`}
                >
                  {booking.paymentStatus === 'Paid' ? 'Paid' : 'Unpaid'}
                </span>
              </p>
            </div>
            {booking.paymentStatus === 'Paid' ? (
              <Link
                to={`/receipt/${booking._id}`}
                onClick={onClose}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#BFE3CE] bg-[#EFFAF3] px-4 py-2 text-xs font-semibold text-[#1F6A43] hover:bg-[#E1F5E9]"
              >
                <ReceiptText className="h-3.5 w-3.5" />
                View Receipt & QR
              </Link>
            ) : (
              userRole === 'Customer' &&
              !isCancelled &&
              typeof onPayBooking === 'function' && (
                <button
                  type="button"
                  disabled={isPaying}
                  onClick={() => onPayBooking(booking)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#125FD6] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0E4DB0] disabled:cursor-not-allowed disabled:opacity-55"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  {isPaying ? 'Paying...' : 'Pay from Wallet'}
                </button>
              )
            )}
          </div>

          {/* Key Details Grid */}
          <div className="grid grid-cols-1 gap-4 border-y border-[#EEF1EF] py-4 sm:grid-cols-2">
            <div className="flex items-start gap-2.5 text-sm">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-[#616A64]" />
              <div>
                <p className="text-xs text-[#6E7871]">Scheduled date & slot</p>
                <p className="font-medium text-[#16191D] tabular-nums">
                  {booking.scheduledDate} · {booking.scheduledTime}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-sm">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#616A64]" />
              <div>
                <p className="text-xs text-[#6E7871]">Service address</p>
                <p className="font-medium text-[#16191D]">
                  {booking.address} ({booking.area})
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-sm">
              <User className="mt-0.5 h-4 w-4 shrink-0 text-[#616A64]" />
              <div>
                <p className="text-xs text-[#6E7871]">Customer</p>
                <p className="font-medium text-[#16191D]">
                  {booking.customer?.name || 'Customer'}
                  {booking.customer?.phone ? ` · ${booking.customer.phone}` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-sm">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#125FD6]" />
              <div>
                <p className="text-xs text-[#6E7871]">Assigned provider</p>
                <p className="font-medium text-[#16191D] flex items-center gap-1.5">
                  <span>{booking.provider?.name || 'Specialist'}</span>
                  {booking.provider?.verificationStatus === 'verified' && (
                    <span className="text-[11px] font-medium text-[#125FD6]">
                      · Verified
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>

          {booking.notes && (
            <div>
              <p className="text-xs font-medium text-[#616A64]">Customer instructions</p>
              <p className="mt-1 text-sm text-[#2B312D] leading-relaxed">
                {booking.notes}
              </p>
            </div>
          )}

          {/* Lifecycle Action Controls */}
          {onStatusUpdate &&
            (canProviderAdvance || canCustomerCancel || canAdminAdvance || canAdminCancel) && (
              <div className="rounded-2xl bg-[#F7F9F8] p-4 space-y-3">
                <label className="block text-xs font-medium text-[#3F4742]">
                  Add a status update note (optional — permanently appended to history)
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g., Arriving in 15 minutes with servicing tools"
                    maxLength={250}
                    className="mt-1.5 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 py-2 text-sm text-[#16191D] focus:border-[#125FD6] focus:outline-none"
                  />
                </label>

                {error && <p className="text-xs text-[#A62B2B]">{error}</p>}

                <div className="flex flex-wrap items-center gap-2.5">
                  {(canProviderAdvance || canAdminAdvance) && (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => handleAction(nextProviderStatus)}
                      className="rounded-full bg-[#125FD6] px-5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#0E4DB0] disabled:opacity-60"
                    >
                      {updating ? 'Updating...' : `Mark as ${nextProviderStatus}`}
                    </button>
                  )}

                  {userRole === 'Provider' && !isCompleted && !isCancelled && (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => handleAction('Cancelled')}
                      className="rounded-full border border-[#E7C6C6] bg-white px-4 py-2 text-xs font-medium text-[#A62B2B] hover:bg-[#FBEAEA] disabled:opacity-60"
                    >
                      Cancel job
                    </button>
                  )}

                  {(canCustomerCancel || canAdminCancel) && (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => handleAction('Cancelled')}
                      className="rounded-full border border-[#E7C6C6] bg-white px-4 py-2 text-xs font-medium text-[#A62B2B] hover:bg-[#FBEAEA] disabled:opacity-60"
                    >
                      {updating ? 'Cancelling...' : 'Cancel booking'}
                    </button>
                  )}
                </div>
              </div>
            )}

          {/* Immutable Status History */}
          <div>
            <div className="mb-3 flex items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#16191D]">
                Immutable Status History
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] text-[#616A64]">
                <Lock className="h-3 w-3 text-[#125FD6]" />
                Append-only · Read-only audit log
              </span>
            </div>

            <ol className="relative space-y-4 border-l border-[#DCE4DF] pl-5 ml-1.5">
              {(booking.statusHistory || []).map((entry, idx) => (
                <li key={entry._id || `${entry.status}-${idx}`} className="relative">
                  <span className="absolute -left-[25px] top-1.5 h-2.5 w-2.5 rounded-full bg-[#125FD6] ring-4 ring-white" />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-[#16191D]">
                      {entry.status}
                    </p>
                    <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#6E7871] tabular-nums">
                      <Clock className="h-3 w-3" />
                      {formatDateTime(entry.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#525B55]">
                    {entry.note || `Status set to ${entry.status}.`}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#7A847D]">
                    Updated by {entry.updatedByName || entry.role} ({entry.role})
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </div>
    </div>
  );
}

export default BookingTimelineModal;
