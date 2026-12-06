import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Star, X } from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';

export function ReviewModal({ booking, onClose, onSubmitted }) {
  const [rating, setRating] = useState(5);
  const [hovered, setHovered] = useState(0);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!booking) return;
    setRating(5);
    setHovered(0);
    setComment('');
    setError('');
  }, [booking]);

  useEffect(() => {
    if (!booking) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [booking, onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!booking || submitting) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await api.post(`/api/reviews/${booking._id}`, {
        rating,
        comment: comment.trim(),
      });
      if (onSubmitted) onSubmitted(res.data);
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not submit your review.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {booking && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#101828]/40 backdrop-blur-[2px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Rate completed service"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md rounded-[28px] border border-[#DCE6F5] bg-white p-6 shadow-[0_24px_64px_rgba(16,24,40,0.2)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#16191D]">
                  Rate your specialist
                </h2>
                <p className="text-xs text-[#616A64]">
                  {booking.serviceTitle} · {booking.provider?.name}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close review modal"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#5A635D] hover:bg-[#F2F6FC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div>
                <p className="mb-2 text-xs font-medium text-[#3F4742]">Your rating</p>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => {
                    const active = star <= (hovered || rating);
                    return (
                      <button
                        key={star}
                        type="button"
                        onMouseEnter={() => setHovered(star)}
                        onMouseLeave={() => setHovered(0)}
                        onClick={() => setRating(star)}
                        aria-label={`${star} star${star > 1 ? 's' : ''}`}
                        className="p-1 transition-transform hover:scale-110"
                      >
                        <Star
                          className={`h-7 w-7 ${
                            active
                              ? 'fill-[#F28C38] text-[#F28C38]'
                              : 'text-[#CBD4DF]'
                          }`}
                        />
                      </button>
                    );
                  })}
                  <span className="ml-2 font-mono text-sm font-semibold text-[#16191D]">
                    {rating}.0 / 5
                  </span>
                </div>
              </div>

              <label className="block text-xs font-medium text-[#3F4742]">
                Feedback (optional)
                <textarea
                  rows={3}
                  maxLength={500}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share how punctual, polite, and thorough the provider was..."
                  className="mt-1.5 w-full rounded-xl border border-[#D6E1F0] p-3 text-sm focus:border-[#125FD6] focus:outline-none"
                />
              </label>

              {error && (
                <p className="rounded-xl bg-[#FBEAEA] px-3.5 py-2.5 text-xs text-[#9B2222]">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-full border border-[#D6E1F0] px-4 text-xs font-medium text-[#3F4742]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 rounded-full bg-[#125FD6] px-5 text-xs font-semibold text-white hover:bg-[#0E4DB0] disabled:opacity-60"
                >
                  {submitting ? 'Submitting...' : 'Submit review'}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export default ReviewModal;
