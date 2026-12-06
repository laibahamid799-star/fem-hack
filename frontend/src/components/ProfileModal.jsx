import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Camera,
  CheckCircle2,
  Eye,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';
import UserAvatar from './UserAvatar.jsx';
import CustomSelect from './CustomSelect.jsx';
import { KARACHI_AREAS, formatDateTime, formatFileSize } from '../utils/format.js';

/**
 * Dual-mode animated Profile Modal:
 * - Self edit mode (default): any logged-in user can view/edit name, phone, area, address & optional DP.
 * - Admin inspection mode (readOnly=true): shows full user details, booking stats, provider docs, and activate/deactivate control.
 */
export function ProfileModal({
  open,
  onClose,
  user,
  onUpdated,
  readOnly = false,
  stats = null,
  isSelf = false,
  onToggleActive,
  onPreviewDoc,
}) {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState('Gulshan-e-Iqbal');
  const [address, setAddress] = useState('');
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState({ type: '', text: '' });

  useEffect(() => {
    if (!open || !user) return;
    setName(user.name || '');
    setPhone(user.phone || '');
    setArea(user.area || 'Gulshan-e-Iqbal');
    setAddress(user.address || '');
    setAvatarFile(null);
    setAvatarPreview('');
    setRemoveAvatar(false);
    setFeedback({ type: '', text: '' });
  }, [open, user]);

  useEffect(() => {
    return () => {
      if (avatarPreview && avatarPreview.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setFeedback({ type: 'error', text: 'Please select a JPEG, PNG, or WEBP image.' });
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setFeedback({ type: 'error', text: 'Profile photo must be smaller than 3 MB.' });
      return;
    }
    if (avatarPreview && avatarPreview.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    setRemoveAvatar(false);
    setFeedback({ type: '', text: '' });
  };

  const handleRemoveDp = () => {
    if (avatarPreview && avatarPreview.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreview);
    }
    setAvatarFile(null);
    setAvatarPreview('');
    setRemoveAvatar(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setFeedback({ type: '', text: '' });
    try {
      const formData = new FormData();
      formData.append('name', name.trim());
      formData.append('phone', phone.trim());
      formData.append('area', area);
      formData.append('address', address.trim());
      if (avatarFile) {
        formData.append('avatar', avatarFile);
      } else if (removeAvatar) {
        formData.append('removeAvatar', 'true');
      }

      const res = await api.patch('/api/auth/profile', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (onUpdated) onUpdated(res.data.user);
      setAvatarFile(null);
      setAvatarPreview('');
      setRemoveAvatar(false);
      setFeedback({ type: 'success', text: 'Profile updated successfully.' });
    } catch (err) {
      setFeedback({ type: 'error', text: getErrorMessage(err, 'Could not update profile.') });
    } finally {
      setSaving(false);
    }
  };

  const displayedAvatarUrl = removeAvatar ? '' : user?.avatarUrl || '';
  const hasAnyPhoto = Boolean(avatarPreview || displayedAvatarUrl);
  const providerProf = user?.providerProfile || null;
  const isProtectedAdmin = user?.role === 'Admin' || isSelf;

  return (
    <AnimatePresence>
      {open && user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#101828]/40 backdrop-blur-[2px]"
          />

          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={readOnly ? `${user.name} profile` : 'My Profile'}
            initial={{ opacity: 0, y: 16, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="relative z-10 max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-[28px] border border-[#DCE6F5] bg-white p-6 shadow-[0_24px_64px_rgba(16,24,40,0.2)] sm:p-7"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#16191D]">
                  {readOnly ? 'User Profile' : 'My Profile'}
                </h2>
                <p className="text-xs text-[#616A64]">
                  {readOnly
                    ? 'Full account overview and controls.'
                    : 'Update your details and optional profile photo (DP).'}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close profile modal"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#5A635D] hover:bg-[#F2F6FC] hover:text-[#16191D]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Avatar Header Card */}
            <div className="mt-5 flex flex-col items-center gap-4 rounded-2xl border border-[#E4ECF6] bg-[#F7FAFF] p-5 sm:flex-row">
              <div className="relative">
                <UserAvatar
                  name={readOnly ? user.name : name || user.name}
                  avatarUrl={displayedAvatarUrl}
                  previewUrl={avatarPreview}
                  size="xl"
                  className="ring-4 ring-white shadow-sm"
                />
                {!readOnly && (
                  <label
                    title="Upload profile photo (optional)"
                    className="absolute -bottom-1 -right-1 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-[#16191D] text-white shadow-md transition-colors hover:bg-[#125FD6]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                  <p className="truncate text-base font-semibold text-[#16191D]">
                    {user.name}
                  </p>
                  <span className="rounded-md bg-[#EAF2FF] px-2 py-0.5 text-[11px] font-semibold text-[#125FD6]">
                    {user.role}
                  </span>
                  {isSelf && readOnly && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-[#16191D] px-2 py-0.5 text-[10px] font-medium text-white">
                      <Lock className="h-2.5 w-2.5" />
                      You
                    </span>
                  )}
                </div>
                <p className="mt-0.5 truncate font-mono text-xs text-[#616A64]">
                  {user.email}
                </p>
                <div className="mt-2 flex flex-wrap items-center justify-center gap-2 text-[11px] sm:justify-start">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      user.isActive ? 'text-[#1F6A43]' : 'text-[#A62B2B]'
                    }`}
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    {user.isActive ? 'Active account' : 'Deactivated'}
                  </span>
                  <span className="text-[#CBD4DF]">·</span>
                  <span className="text-[#616A64]">
                    {user.isEmailVerified ? 'Email verified' : 'Email unverified'}
                  </span>
                </div>

                {!readOnly && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                    <label className="cursor-pointer rounded-full border border-[#D6E1F0] bg-white px-3 py-1 text-[11px] font-medium text-[#16191D] hover:border-[#125FD6] hover:text-[#125FD6]">
                      {hasAnyPhoto ? 'Change photo' : 'Add photo (optional)'}
                      <input
                        type="file"
                        accept=".jpg,.jpeg,.png,.webp"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>
                    {hasAnyPhoto && (
                      <button
                        type="button"
                        onClick={handleRemoveDp}
                        className="inline-flex items-center gap-1 rounded-full border border-[#EBCACA] bg-white px-3 py-1 text-[11px] font-medium text-[#A62B2B] hover:bg-[#FBEAEA]"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {readOnly ? (
              <div className="mt-5 space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#EEF2F7] bg-[#FAFCFF] p-3">
                    <p className="flex items-center gap-1.5 text-[11px] text-[#6E7887]">
                      <Phone className="h-3.5 w-3.5 text-[#125FD6]" />
                      Phone
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#16191D]">
                      {user.phone || 'Not provided'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#EEF2F7] bg-[#FAFCFF] p-3">
                    <p className="flex items-center gap-1.5 text-[11px] text-[#6E7887]">
                      <MapPin className="h-3.5 w-3.5 text-[#125FD6]" />
                      Area
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#16191D]">
                      {user.area || 'Not specified'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#EEF2F7] bg-[#FAFCFF] p-3 sm:col-span-2">
                    <p className="flex items-center gap-1.5 text-[11px] text-[#6E7887]">
                      <Mail className="h-3.5 w-3.5 text-[#125FD6]" />
                      Address & Join Date
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#16191D]">
                      {user.address || 'No street address saved'}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-[#7A8493]">
                      Joined {formatDateTime(user.createdAt)}
                    </p>
                  </div>
                </div>

                {stats && user.role !== 'Admin' && (
                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-xl border border-[#E4ECF6] p-3 text-center">
                      <p className="font-mono text-lg font-semibold text-[#16191D] tabular-nums">
                        {stats.totalBookings}
                      </p>
                      <p className="text-[11px] text-[#6E7887]">Total Bookings</p>
                    </div>
                    <div className="rounded-xl border border-[#E4ECF6] p-3 text-center">
                      <p className="font-mono text-lg font-semibold text-[#125FD6] tabular-nums">
                        {stats.activeBookings}
                      </p>
                      <p className="text-[11px] text-[#6E7887]">Active</p>
                    </div>
                    <div className="rounded-xl border border-[#E4ECF6] p-3 text-center">
                      <p className="font-mono text-lg font-semibold text-[#1F6A43] tabular-nums">
                        {stats.completedBookings}
                      </p>
                      <p className="text-[11px] text-[#6E7887]">Completed</p>
                    </div>
                  </div>
                )}

                {user.role === 'Provider' && providerProf && (
                  <div className="rounded-2xl border border-[#E4ECF6] p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#16191D]">
                        <ShieldCheck className="h-4 w-4 text-[#125FD6]" />
                        Provider Credentials
                      </p>
                      <span className="rounded-md bg-[#F2F6FC] px-2 py-0.5 text-[11px] font-medium capitalize text-[#125FD6]">
                        {providerProf.verificationStatus || 'unsubmitted'}
                      </span>
                    </div>
                    {providerProf.headline && (
                      <p className="text-xs font-medium text-[#2A302C]">
                        {providerProf.headline}
                      </p>
                    )}
                    <p className="text-xs text-[#616A64]">
                      CNIC:{' '}
                      <span className="font-mono">
                        {providerProf.cnicNumber || 'Not provided'}
                      </span>{' '}
                      · {providerProf.experienceYears || 0} yrs experience
                    </p>
                    {(providerProf.categories || []).length > 0 && (
                      <p className="text-xs text-[#616A64]">
                        Categories: {providerProf.categories.join(', ')}
                      </p>
                    )}
                    {(providerProf.documents || []).length > 0 && onPreviewDoc && (
                      <div className="pt-2 flex flex-wrap gap-2">
                        {providerProf.documents.map((doc) => (
                          <button
                            key={doc._id || doc.url}
                            type="button"
                            onClick={() => onPreviewDoc(doc)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D6E1F0] bg-[#F8FAFD] px-2.5 py-1.5 text-[11px] font-medium text-[#16191D] hover:border-[#125FD6]"
                          >
                            <Eye className="h-3 w-3 text-[#125FD6]" />
                            {doc.title} ({formatFileSize(doc.sizeBytes)})
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3 pt-2 border-t border-[#EEF2F7]">
                  {isProtectedAdmin ? (
                    <p className="inline-flex items-center gap-1.5 text-xs text-[#616A64]">
                      <Lock className="h-3.5 w-3.5 text-[#125FD6]" />
                      Primary Admin account is protected and cannot be deactivated.
                    </p>
                  ) : (
                    onToggleActive && (
                      <button
                        type="button"
                        onClick={() => onToggleActive(user._id)}
                        className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                          user.isActive
                            ? 'border border-[#E7C6C6] bg-white text-[#A62B2B] hover:bg-[#FBEAEA]'
                            : 'bg-[#125FD6] text-white hover:bg-[#0E4DB0]'
                        }`}
                      >
                        {user.isActive ? 'Deactivate user' : 'Reactivate user'}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    className="ml-auto rounded-full bg-[#16191D] px-5 py-2 text-xs font-semibold text-white hover:bg-[#125FD6]"
                  >
                    Done
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSave} className="mt-5 space-y-3.5">
                <label className="block text-xs font-medium text-[#3F4742]">
                  Full name
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 text-sm text-[#16191D] focus:border-[#125FD6] focus:outline-none"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  <label className="block text-xs font-medium text-[#3F4742]">
                    Phone number
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+92 300 0000000"
                      className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 text-sm text-[#16191D] focus:border-[#125FD6] focus:outline-none"
                    />
                  </label>
                  <div className="block text-xs font-medium text-[#3F4742]">
                    <span className="mb-1.5 block">Karachi area</span>
                    <CustomSelect
                      variant="field"
                      ariaLabel="Karachi area"
                      value={area}
                      onChange={setArea}
                      options={KARACHI_AREAS}
                    />
                  </div>
                </div>

                <label className="block text-xs font-medium text-[#3F4742]">
                  Street address (optional)
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="House / Flat #, Street, Block"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 text-sm text-[#16191D] focus:border-[#125FD6] focus:outline-none"
                  />
                </label>

                <p className="text-[11px] text-[#7A8493]">
                  Member since {formatDateTime(user.createdAt)} · Photo is completely optional (JPEG, PNG, or WEBP up to 3 MB).
                </p>

                {feedback.text && (
                  <p
                    className={`rounded-xl px-3.5 py-2.5 text-xs ${
                      feedback.type === 'success'
                        ? 'bg-[#E9F3EC] text-[#1F4A33]'
                        : 'bg-[#FBEAEA] text-[#9B2222]'
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-10 rounded-full border border-[#D6E1F0] px-4 text-xs font-medium text-[#3F4742] hover:border-[#16191D]"
                  >
                    Close
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="h-10 rounded-full bg-[#125FD6] px-6 text-xs font-semibold text-white hover:bg-[#0E4DB0] disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : 'Save profile'}
                  </button>
                </div>
              </form>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export default ProfileModal;
