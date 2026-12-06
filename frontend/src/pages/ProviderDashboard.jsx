import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Calendar,
  CheckCircle2,
  Clock,
  Eye,
  FileUp,
  LayoutGrid,
  MapPin,
  ShieldAlert,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import DashboardShell from '../components/DashboardShell.jsx';
import BookingTimelineModal from '../components/BookingTimelineModal.jsx';
import DocumentPreviewModal from '../components/DocumentPreviewModal.jsx';
import CustomSelect from '../components/CustomSelect.jsx';
import {
  BOOKING_STATUSES,
  KARACHI_AREAS,
  NEXT_PROVIDER_STATUS,
  SERVICE_CATEGORIES,
  formatFileSize,
  getStatusSurfaceClass,
} from '../utils/format.js';

const DOC_TYPES = ['CNIC Front', 'CNIC Back', 'Certificate', 'License', 'Other'];
const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const TIME_SLOTS = [
  '09:00 AM',
  '10:30 AM',
  '12:00 PM',
  '02:00 PM',
  '04:00 PM',
  '06:00 PM',
];

export function ProviderDashboard() {
  const { user, setUser, refreshUser } = useAuth();
  const { subscribeRealtime, showToast } = useNotifications();

  const profile = user?.providerProfile || {};
  const verificationStatus = profile.verificationStatus || 'unsubmitted';
  const isVerified = verificationStatus === 'verified';

  const [activeTab, setActiveTab] = useState('overview');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [previewDoc, setPreviewDoc] = useState(null);

  // Onboarding / Verification form state
  const [headline, setHeadline] = useState(profile.headline || '');
  const [bio, setBio] = useState(profile.bio || '');
  const [cnicNumber, setCnicNumber] = useState(profile.cnicNumber || '');
  const [experienceYears, setExperienceYears] = useState(profile.experienceYears || 2);
  const [categories, setCategories] = useState(profile.categories || ['Home Services']);
  const [serviceAreas, setServiceAreas] = useState(
    profile.serviceAreas?.length ? profile.serviceAreas : [user?.area || 'Gulshan-e-Iqbal']
  );
  const [pendingFiles, setPendingFiles] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState({ type: '', text: '' });

  // Availability calendar state
  const [availDays, setAvailDays] = useState(
    profile.availability?.days?.length
      ? profile.availability.days
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  );
  const [availSlots, setAvailSlots] = useState(
    profile.availability?.slots?.length ? profile.availability.slots : TIME_SLOTS
  );
  const [savingAvail, setSavingAvail] = useState(false);
  const [availMsg, setAvailMsg] = useState({ type: '', text: '' });

  const fetchBookings = useCallback(async () => {
    try {
      const res = await api.get('/api/bookings');
      const next = res.data.bookings || [];
      setBookings(next);
      setSelectedBooking((curr) =>
        curr ? next.find((b) => b._id === curr._id) || curr : null
      );
    } catch {
      // Ignore transient poll error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  useEffect(() => {
    return subscribeRealtime((eventType, payload) => {
      if (eventType === 'booking:created' && payload?.booking) {
        setBookings((prev) => {
          if (prev.some((b) => b._id === payload.booking._id)) return prev;
          return [payload.booking, ...prev];
        });
      } else if (eventType === 'booking:updated' && payload?.booking) {
        const updated = payload.booking;
        setBookings((prev) =>
          prev.map((b) => (b._id === updated._id ? updated : b))
        );
        setSelectedBooking((curr) =>
          curr && curr._id === updated._id ? updated : curr
        );
      } else if (eventType === 'poll:tick') {
        fetchBookings();
        refreshUser();
      }
    });
  }, [subscribeRealtime, fetchBookings, refreshUser]);

  const handleStatusUpdate = async (bookingId, status, note = '') => {
    setUpdatingStatus(true);
    try {
      const res = await api.patch(`/api/bookings/${bookingId}/status`, {
        status,
        note,
      });
      const updated = res.data.booking;
      setBookings((prev) =>
        prev.map((b) => (b._id === updated._id ? updated : b))
      );
      setSelectedBooking((curr) =>
        curr && curr._id === updated._id ? updated : curr
      );
      showToast(
        `${updated.trackingNumber} updated`,
        `Marked as ${status}. Customer has been notified.`
      );
    } catch (err) {
      const msg = getErrorMessage(err);
      showToast('Update blocked', msg);
      throw new Error(msg);
    } finally {
      setUpdatingStatus(false);
    }
  };

  const toggleItem = (list, setList, value) => {
    setList(list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
  };

  const handleFileSelect = (e) => {
    const files = Array.from(e.target.files || []);
    const additions = files.slice(0, 5 - pendingFiles.length).map((file) => ({
      id: `${file.name}-${file.size}-${Date.now()}`,
      file,
      docType: file.name.toLowerCase().includes('cnic') ? 'CNIC Front' : 'Certificate',
      title: file.name.replace(/\.[^.]+$/, ''),
    }));
    setPendingFiles((prev) => [...prev, ...additions]);
    e.target.value = '';
  };

  const handleVerificationSubmit = async (e) => {
    e.preventDefault();
    setUploadFeedback({ type: '', text: '' });
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('headline', headline);
      formData.append('bio', bio);
      formData.append('cnicNumber', cnicNumber);
      formData.append('experienceYears', String(experienceYears));
      formData.append('categories', JSON.stringify(categories));
      formData.append('serviceAreas', JSON.stringify(serviceAreas));
      formData.append(
        'docTypes',
        JSON.stringify(pendingFiles.map((f) => f.docType))
      );
      formData.append(
        'docTitles',
        JSON.stringify(pendingFiles.map((f) => f.title))
      );
      pendingFiles.forEach((entry) => {
        formData.append('documents', entry.file);
      });

      const res = await api.post('/api/providers/apply', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setUser(res.data.user);
      setPendingFiles([]);
      setUploadFeedback({ type: 'success', text: res.data.message });
    } catch (err) {
      setUploadFeedback({
        type: 'error',
        text: getErrorMessage(err, 'Could not submit verification documents.'),
      });
    } finally {
      setUploading(false);
    }
  };

  const requestedCount = bookings.filter((b) => b.status === 'Requested').length;
  const activeCount = bookings.filter((b) =>
    ['Accepted', 'On the way', 'In Progress'].includes(b.status)
  ).length;
  const completedCount = bookings.filter((b) => b.status === 'Completed').length;

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          b.trackingNumber.toLowerCase().includes(q) ||
          b.serviceTitle.toLowerCase().includes(q) ||
          b.area.toLowerCase().includes(q) ||
          (b.customer?.name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bookings, statusFilter, search]);

  const handleSaveAvailability = async () => {
    setSavingAvail(true);
    setAvailMsg({ type: '', text: '' });
    try {
      const res = await api.patch('/api/providers/availability', {
        days: availDays,
        slots: availSlots,
      });
      setUser(res.data.user);
      setAvailMsg({ type: 'success', text: 'Availability schedule updated.' });
      showToast('Schedule saved', 'Double-bookings on conflicting slots are automatically blocked.');
    } catch (err) {
      setAvailMsg({
        type: 'error',
        text: getErrorMessage(err, 'Could not update availability.'),
      });
    } finally {
      setSavingAvail(false);
    }
  };

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'jobs', label: 'My Jobs', icon: Briefcase, badge: requestedCount },
    { id: 'availability', label: 'Availability', icon: Calendar },
    { id: 'verification', label: 'Verification & Docs', icon: FileUp },
  ];

  return (
    <DashboardShell
      subtitle="Manage incoming service jobs, progress booking statuses, and maintain your Verified Badge."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      searchValue={search}
      onSearchChange={setSearch}
      onNotificationSelect={(n) => {
        if (n.type === 'provider_verified' || n.type === 'provider_rejected') {
          setActiveTab('verification');
          return;
        }
        if (n.bookingId) {
          const match = bookings.find((b) => b._id === n.bookingId);
          if (match) setSelectedBooking(match);
        }
        setActiveTab('jobs');
      }}
    >
      {/* Verification Status Banner when not yet verified */}
      {!isVerified && (
        <div
          className={`mb-6 flex flex-col gap-3 rounded-[22px] border p-5 sm:flex-row sm:items-center sm:justify-between ${
            verificationStatus === 'rejected'
              ? 'border-[#ECCACA] bg-[#FDF4F4]'
              : 'border-[#D6E3F5] bg-white'
          }`}
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              className={`mt-0.5 h-5 w-5 shrink-0 ${
                verificationStatus === 'rejected' ? 'text-[#A62B2B]' : 'text-[#7A5200]'
              }`}
            />
            <div>
              <p className="text-sm font-semibold text-[#16191D]">
                {verificationStatus === 'pending'
                  ? 'Verification under admin review'
                  : verificationStatus === 'rejected'
                  ? 'Verification needs updated documents'
                  : 'Complete your provider verification'}
              </p>
              <p className="mt-0.5 text-xs text-[#5A635D]">
                {verificationStatus === 'pending'
                  ? 'Your CNIC and credentials have been submitted. Once approved, your Verified Badge will go live.'
                  : verificationStatus === 'rejected'
                  ? profile.rejectionReason ||
                    'Please upload clearer copies of your CNIC or trade certificates and resubmit.'
                  : 'Upload your CNIC and trade certificates to earn the Sahulat Verified Badge and receive bookings.'}
              </p>
            </div>
          </div>
          {activeTab !== 'verification' && (
            <button
              type="button"
              onClick={() => setActiveTab('verification')}
              className="rounded-full bg-[#16191D] px-4 py-2 text-xs font-semibold text-white whitespace-nowrap shrink-0 hover:bg-[#125FD6]"
            >
              Upload documents
            </button>
          )}
        </div>
      )}

      {activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            <div className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F8F1E1] text-[#7A5200]">
                  <Clock className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-[#3F4742]">
                  New Requests
                </span>
              </div>
              <p className="mt-5 text-[34px] font-semibold font-mono tabular-nums text-[#16191D]">
                {requestedCount}
              </p>
              <p className="mt-1 text-xs text-[#6E7871]">
                Awaiting your confirmation
              </p>
            </div>

            <div className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E8F1F6] text-[#1E4D6B]">
                  <Briefcase className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-[#3F4742]">
                  Active Jobs
                </span>
              </div>
              <p className="mt-5 text-[34px] font-semibold font-mono tabular-nums text-[#16191D]">
                {activeCount}
              </p>
              <p className="mt-1 text-xs text-[#6E7871]">
                Accepted, on the way, or in progress
              </p>
            </div>

            <div className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAF2FF] text-[#125FD6]">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-[#3F4742]">
                  Completed Jobs
                </span>
              </div>
              <p className="mt-5 text-[34px] font-semibold font-mono tabular-nums text-[#16191D]">
                {completedCount}
              </p>
              <p className="mt-1 text-xs text-[#6E7871]">
                {profile.totalReviews > 0
                  ? `★ ${Number(profile.averageRating || 0).toFixed(1)} (${profile.totalReviews} review${profile.totalReviews === 1 ? '' : 's'})`
                  : isVerified
                  ? 'Verified Badge active'
                  : `Status: ${verificationStatus}`}
              </p>
            </div>
          </div>

          <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#16191D]">
                Live Job Queue
              </h2>
              <button
                type="button"
                onClick={() => setActiveTab('jobs')}
                className="text-xs font-medium text-[#616A64] hover:text-[#16191D]"
              >
                Manage all
              </button>
            </div>

            {loading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="h-16 animate-pulse rounded-xl bg-[#F4F6F4]" />
                ))}
              </div>
            ) : bookings.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#616A64]">
                No jobs assigned yet. New customer bookings will alert you live here.
              </p>
            ) : (
              <div className="divide-y divide-[#F0F3F1]">
                {bookings.slice(0, 6).map((b) => {
                  const nextStatus = NEXT_PROVIDER_STATUS[b.status];
                  return (
                    <div
                      key={b._id}
                      className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#125FD6] tabular-nums">
                            {b.trackingNumber}
                          </span>
                          <span aria-hidden="true" className="text-[#C8D0CB]">·</span>
                          <span className="text-sm font-semibold text-[#16191D]">
                            {b.serviceTitle}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[#616A64]">
                          {b.customer?.name} · {b.area} · {b.scheduledDate} at{' '}
                          {b.scheduledTime}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <span
                          className={`rounded-md px-2.5 py-1 text-xs font-medium ${getStatusSurfaceClass(
                            b.status
                          )}`}
                        >
                          {b.status}
                        </span>
                        {isVerified && nextStatus && (
                          <button
                            type="button"
                            disabled={updatingStatus}
                            onClick={() => handleStatusUpdate(b._id, nextStatus)}
                            className="rounded-full bg-[#125FD6] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0E4DB0] disabled:opacity-60"
                          >
                            {nextStatus === 'Accepted'
                              ? 'Accept job'
                              : `Mark ${nextStatus}`}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setSelectedBooking(b)}
                          className="rounded-full border border-[#D6E1F0] px-3 py-1.5 text-xs font-medium text-[#16191D] hover:border-[#125FD6]"
                        >
                          History
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {activeTab === 'jobs' && (
        <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#16191D]">
                Assigned Service Jobs
              </h2>
              <p className="text-xs text-[#616A64]">
                Advance statuses along the lifecycle. Every update appends an immutable audit record.
              </p>
            </div>
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {['all', ...BOOKING_STATUSES].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                    statusFilter === st
                      ? 'bg-[#16191D] text-white'
                      : 'border border-[#E4ECF6] bg-white text-[#5A635D]'
                  }`}
                >
                  {st === 'all' ? 'All' : st}
                </button>
              ))}
            </div>
          </div>

          {filteredBookings.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#616A64]">
              No jobs match this filter.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EEF1EF] text-xs font-medium text-[#6E7871]">
                    <th className="pb-3 pr-4">Tracking ID</th>
                    <th className="pb-3 pr-4">Service</th>
                    <th className="pb-3 pr-4">Customer</th>
                    <th className="pb-3 pr-4">Schedule & Location</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F4F2]">
                  {filteredBookings.map((b) => {
                    const nextStatus = NEXT_PROVIDER_STATUS[b.status];
                    return (
                      <tr key={b._id} className="hover:bg-[#FAFBF9]">
                        <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-[#125FD6] tabular-nums">
                          {b.trackingNumber}
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-medium text-[#16191D]">{b.serviceTitle}</p>
                          <p className="text-xs text-[#6E7871]">{b.category}</p>
                        </td>
                        <td className="py-3.5 pr-4 text-xs">
                          <p className="font-medium text-[#16191D]">{b.customer?.name}</p>
                          <p className="text-[#7A847D]">{b.customer?.phone || '—'}</p>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-[#525B55]">
                          <p className="font-mono tabular-nums">
                            {b.scheduledDate} · {b.scheduledTime}
                          </p>
                          <p className="mt-0.5 flex items-center gap-1 text-[#7A847D]">
                            <MapPin className="h-3 w-3" />
                            {b.area}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <span
                            className={`inline-block rounded-md px-2.5 py-1 text-xs font-medium ${getStatusSurfaceClass(
                              b.status
                            )}`}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td className="py-3.5 text-right">
                          <div className="inline-flex items-center gap-2">
                            {isVerified && nextStatus && (
                              <button
                                type="button"
                                disabled={updatingStatus}
                                onClick={() => handleStatusUpdate(b._id, nextStatus)}
                                className="rounded-full bg-[#125FD6] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#0E4DB0] disabled:opacity-60"
                              >
                                {nextStatus}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedBooking(b)}
                              className="rounded-full border border-[#D6E1F0] px-3 py-1.5 text-xs font-medium text-[#16191D] hover:border-[#125FD6]"
                            >
                              Details
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'availability' && (
        <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 space-y-6 max-w-3xl">
          <div>
            <h2 className="text-lg font-semibold text-[#16191D]">
              Availability Calendar & Slot Controls
            </h2>
            <p className="mt-1 text-xs text-[#616A64]">
              Choose the days and daily time slots you accept jobs. Sahulat automatically
              blocks conflicting bookings (HTTP 409) when a slot is already reserved.
            </p>
          </div>

          <div>
            <p className="mb-2.5 text-xs font-semibold text-[#3F4742]">Available weekdays</p>
            <div className="flex flex-wrap gap-2">
              {WEEK_DAYS.map((day) => {
                const active = availDays.includes(day);
                return (
                  <button
                    key={day}
                    type="button"
                    onClick={() => toggleItem(availDays, setAvailDays, day)}
                    className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#125FD6] text-white'
                        : 'border border-[#D6E1F0] bg-white text-[#4F5852] hover:border-[#125FD6]'
                    }`}
                  >
                    {day}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2.5 text-xs font-semibold text-[#3F4742]">Daily time slots</p>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {TIME_SLOTS.map((slot) => {
                const active = availSlots.includes(slot);
                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => toggleItem(availSlots, setAvailSlots, slot)}
                    className={`rounded-xl border px-4 py-3 font-mono text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#16191D] bg-[#16191D] text-white'
                        : 'border-[#D6E1F0] bg-white text-[#4F5852] hover:border-[#125FD6]'
                    }`}
                  >
                    {slot}
                  </button>
                );
              })}
            </div>
          </div>

          {availMsg.text && (
            <p
              className={`rounded-xl px-3.5 py-2.5 text-xs ${
                availMsg.type === 'success'
                  ? 'bg-[#E9F3EC] text-[#1F4A33]'
                  : 'bg-[#FBEAEA] text-[#9B2222]'
              }`}
            >
              {availMsg.text}
            </p>
          )}

          <button
            type="button"
            disabled={savingAvail}
            onClick={handleSaveAvailability}
            className="h-11 rounded-full bg-[#125FD6] px-7 text-xs font-semibold text-white transition-colors hover:bg-[#0E4DB0] disabled:opacity-60"
          >
            {savingAvail ? 'Saving schedule...' : 'Save availability'}
          </button>
        </section>
      )}

      {activeTab === 'verification' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleVerificationSubmit}
            className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 space-y-5 lg:col-span-7"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-[#16191D]">
                  Provider Onboarding & Verification
                </h2>
                <p className="mt-0.5 text-xs text-[#616A64]">
                  Upload CNIC and trade/medical/academic certificates (JPEG, PNG, WEBP, or PDF up to 5 MB each).
                </p>
              </div>
              {isVerified && (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#125FD6] shrink-0">
                  <ShieldCheck className="h-4 w-4" />
                  Verified
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[#3F4742] sm:col-span-2">
                Professional headline
                <input
                  type="text"
                  required
                  value={headline}
                  onChange={(e) => setHeadline(e.target.value)}
                  placeholder="e.g., Certified Inverter AC & Electrical Technician"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] px-3.5 text-sm focus:border-[#125FD6] focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-[#3F4742]">
                CNIC number
                <input
                  type="text"
                  value={cnicNumber}
                  onChange={(e) => setCnicNumber(e.target.value)}
                  placeholder="42201-1234567-1"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] px-3.5 font-mono text-sm focus:border-[#125FD6] focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-[#3F4742]">
                Years of experience
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={experienceYears}
                  onChange={(e) => setExperienceYears(Number(e.target.value))}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] px-3.5 font-mono text-sm tabular-nums focus:border-[#125FD6] focus:outline-none"
                />
              </label>

              <label className="block text-xs font-medium text-[#3F4742] sm:col-span-2">
                Short bio
                <textarea
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Summarize your specialties, certifications, and tools."
                  className="mt-1.5 w-full rounded-xl border border-[#D6E1F0] p-3 text-sm focus:border-[#125FD6] focus:outline-none"
                />
              </label>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-[#3F4742]">
                Service categories
              </p>
              <div className="flex flex-wrap gap-2">
                {SERVICE_CATEGORIES.map((cat) => {
                  const active = categories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleItem(categories, setCategories, cat)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#125FD6] text-white'
                          : 'border border-[#D6E1F0] bg-white text-[#4F5852]'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-medium text-[#3F4742]">
                Karachi service areas
              </p>
              <div className="flex flex-wrap gap-2">
                {KARACHI_AREAS.map((area) => {
                  const active = serviceAreas.includes(area);
                  return (
                    <button
                      key={area}
                      type="button"
                      onClick={() => toggleItem(serviceAreas, setServiceAreas, area)}
                      className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#16191D] text-white'
                          : 'border border-[#D6E1F0] bg-white text-[#4F5852]'
                      }`}
                    >
                      {area}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* File Picker */}
            <div>
              <p className="mb-2 text-xs font-medium text-[#3F4742]">
                Upload verification documents (streamed in memory to Cloudinary)
              </p>
              <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-[#C7D3CB] bg-[#F8FAF8] px-6 py-7 text-center transition-colors hover:border-[#125FD6]">
                <FileUp className="h-6 w-6 text-[#125FD6]" />
                <span className="mt-2 text-sm font-medium text-[#16191D]">
                  Choose CNIC or certificate files
                </span>
                <span className="mt-0.5 text-xs text-[#6E7871]">
                  JPEG, PNG, WEBP, or PDF · Max 5 MB per file (up to 5 files)
                </span>
                <input
                  type="file"
                  multiple
                  accept=".jpg,.jpeg,.png,.webp,.pdf"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </label>

              {pendingFiles.length > 0 && (
                <ul className="mt-3 space-y-2">
                  {pendingFiles.map((item, idx) => (
                    <li
                      key={item.id}
                      className="flex flex-col gap-2 rounded-xl border border-[#E4E9E5] bg-[#FAFBFA] p-3 sm:flex-row sm:items-center"
                    >
                      <input
                        type="text"
                        value={item.title}
                        onChange={(e) =>
                          setPendingFiles((prev) =>
                            prev.map((f, i) =>
                              i === idx ? { ...f, title: e.target.value } : f
                            )
                          )
                        }
                        className="h-9 flex-1 rounded-lg border border-[#D6E1F0] bg-white px-2.5 text-xs"
                      />
                      <CustomSelect
                        variant="compact"
                        menuAlign="right"
                        ariaLabel="Document type"
                        value={item.docType}
                        onChange={(val) =>
                          setPendingFiles((prev) =>
                            prev.map((f, i) =>
                              i === idx ? { ...f, docType: val } : f
                            )
                          )
                        }
                        options={DOC_TYPES}
                      />
                      <span className="font-mono text-[11px] text-[#6E7871] tabular-nums">
                        {formatFileSize(item.file.size)}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove file"
                        className="text-[#A62B2B] hover:opacity-75"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {uploadFeedback.text && (
              <p
                className={`rounded-xl px-3.5 py-2.5 text-xs ${
                  uploadFeedback.type === 'success'
                    ? 'bg-[#E9F3EC] text-[#1F4A33]'
                    : 'bg-[#FBEAEA] text-[#9B2222]'
                }`}
              >
                {uploadFeedback.text}
              </p>
            )}

            <button
              type="submit"
              disabled={uploading}
              className="h-12 rounded-full bg-[#125FD6] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#0E4DB0] disabled:opacity-60"
            >
              {uploading ? 'Uploading & submitting...' : 'Submit for admin verification'}
            </button>
          </form>

          {/* Uploaded Documents List */}
          <aside className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 lg:col-span-5 h-fit">
            <h3 className="text-base font-semibold text-[#16191D]">
              Uploaded Credentials
            </h3>
            <p className="mt-1 text-xs text-[#616A64]">
              Current status:{' '}
              <span className="font-semibold capitalize text-[#16191D]">
                {verificationStatus}
              </span>
            </p>

            {(profile.documents || []).length === 0 ? (
              <p className="mt-8 text-center text-xs text-[#6E7871]">
                No documents uploaded yet.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[#F0F3F1]">
                {profile.documents.map((doc) => (
                  <li
                    key={doc._id || doc.url}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#16191D]">
                        {doc.title}
                      </p>
                      <p className="text-xs text-[#6E7871]">
                        {doc.docType} · {formatFileSize(doc.sizeBytes)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(doc)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#D6E1F0] px-3 py-1.5 text-xs font-medium text-[#16191D] hover:border-[#125FD6] shrink-0"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      View
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}

      <BookingTimelineModal
        booking={selectedBooking}
        userRole="Provider"
        onClose={() => setSelectedBooking(null)}
        onStatusUpdate={isVerified ? handleStatusUpdate : null}
        updating={updatingStatus}
      />

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />
    </DashboardShell>
  );
}

export default ProviderDashboard;
