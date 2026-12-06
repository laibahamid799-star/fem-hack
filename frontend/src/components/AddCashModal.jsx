import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Plus, Wallet, X } from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';

const PRESET_AMOUNTS = [500, 1000, 2500, 5000];

export function AddCashModal({ open, onClose, currentBalance = 0, onTopUpSuccess }) {
  const [amount, setAmount] = useState('1000');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setAmount('1000');
    setError('');
  }, [open]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const parsedAmount = Math.round(Number(amount) || 0);
  const nextBalance = currentBalance + Math.max(0, parsedAmount);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!Number.isFinite(parsedAmount) || parsedAmount < 100 || parsedAmount > 500000) {
      setError('Enter an amount between PKR 100 and PKR 500,000.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const res = await api.post('/api/wallet/topup', { amount: parsedAmount });
      if (onTopUpSuccess) {
        onTopUpSuccess(res.data);
      }
      onClose();
    } catch (err) {
      setError(getErrorMessage(err, 'Could not add cash to your wallet.'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#101828]/40 backdrop-blur-[2px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Add cash to Sahulat Wallet"
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 w-full max-w-md rounded-[28px] border border-[#DCE6F5] bg-white p-6 shadow-[0_24px_64px_rgba(16,24,40,0.2)] sm:p-7"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAF2FF] text-[#125FD6]">
                  <Wallet className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-[#16191D]">
                    Add Cash to Wallet
                  </h2>
                  <p className="text-xs text-[#616A64]">
                    Simulated virtual PKR balance (no card required).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close modal"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#5A635D] hover:bg-[#F2F6FC] hover:text-[#16191D]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              <div className="flex items-center justify-between rounded-2xl border border-[#E4ECF6] bg-[#F7FAFF] px-4 py-3 text-xs">
                <span className="text-[#5E697A]">Current balance</span>
                <span className="font-mono font-semibold text-[#16191D] tabular-nums">
                  PKR {Number(currentBalance).toLocaleString()}
                </span>
              </div>

              <div>
                <p className="mb-2 text-xs font-medium text-[#3F4742]">Quick top-up</p>
                <div className="grid grid-cols-4 gap-2">
                  {PRESET_AMOUNTS.map((preset) => {
                    const active = parsedAmount === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => {
                          setAmount(String(preset));
                          setError('');
                        }}
                        className={`rounded-xl border py-2 font-mono text-xs font-semibold tabular-nums transition-colors ${
                          active
                            ? 'border-[#125FD6] bg-[#125FD6] text-white'
                            : 'border-[#D6E1F0] bg-white text-[#16191D] hover:border-[#125FD6]'
                        }`}
                      >
                        +{preset.toLocaleString()}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="block text-xs font-medium text-[#3F4742]">
                Custom amount (PKR)
                <input
                  type="number"
                  min={100}
                  max={500000}
                  step={50}
                  required
                  value={amount}
                  onChange={(e) => {
                    setAmount(e.target.value);
                    setError('');
                  }}
                  placeholder="Enter amount in PKR"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 font-mono text-sm tabular-nums text-[#16191D] focus:border-[#125FD6] focus:outline-none"
                />
              </label>

              <div className="flex items-center justify-between text-xs text-[#616A64] px-1">
                <span>New balance after top-up</span>
                <span className="font-mono font-semibold text-[#125FD6] tabular-nums">
                  PKR {nextBalance.toLocaleString()}
                </span>
              </div>

              {error && (
                <p className="rounded-xl bg-[#FBEAEA] px-3.5 py-2.5 text-xs text-[#9B2222]">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-10 rounded-full border border-[#D6E1F0] px-4 text-xs font-medium text-[#3F4742] hover:border-[#16191D]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting || parsedAmount < 100}
                  className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#16191D] px-5 text-xs font-semibold text-white transition-colors hover:bg-[#125FD6] disabled:opacity-55"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {submitting
                    ? 'Adding cash...'
                    : `Add PKR ${Math.max(0, parsedAmount).toLocaleString()}`}
                </button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export default AddCashModal;
