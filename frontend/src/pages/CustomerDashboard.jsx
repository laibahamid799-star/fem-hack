import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import {
  CalendarPlus,
  CheckCircle2,
  ClipboardList,
  Clock,
  Flame,
  LayoutGrid,
  MapPin,
  Plus,
  ReceiptText,
  ShieldCheck,
  Star,
  Wallet,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import DashboardShell from '../components/DashboardShell.jsx';
import BookingTimelineModal from '../components/BookingTimelineModal.jsx';
import CustomSelect from '../components/CustomSelect.jsx';
import UserAvatar from '../components/UserAvatar.jsx';
import WalletCard from '../components/WalletCard.jsx';
import AddCashModal from '../components/AddCashModal.jsx';
import ReviewModal from '../components/ReviewModal.jsx';
import {
  BOOKING_STATUSES,
  KARACHI_AREAS,
  SERVICE_CATEGORIES,
  getStatusSurfaceClass,
} from '../utils/format.js';

const TIME_SLOTS = [
  '09:00 AM',
  '10:30 AM',
  '12:00 PM',
  '02:00 PM',
  '04:00 PM',
  '06:00 PM',
];

export function CustomerDashboard() {
  const { user, setUser } = useAuth();
  const { subscribeRealtime, showToast } = useNotifications();
  const location = useLocation();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState(location.state?.tab || 'overview');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [bookings, setBookings] = useState([]);
  const [services, setServices] = useState([]);
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [updatingStatus, setUpdatingStatus] = useState(false);

  // Wallet, idempotent payment & review state
  const [walletBalance, setWalletBalance] = useState(
    typeof user?.walletBalance === 'number' ? user.walletBalance : 5000
  );
  const [transactions, setTransactions] = useState([]);
  const [addCashOpen, setAddCashOpen] = useState(false);
  const [payingBookingId, setPayingBookingId] = useState(null);
  const idempotencyKeysRef = useRef({});
  const [reviewedBookingIds, setReviewedBookingIds] = useState(() => new Set());
  const [reviewBooking, setReviewBooking] = useState(null);
  const [slotInfo, setSlotInfo] = useState({
    isDayAvailable: true,
    dayName: '',
    availableSlots: TIME_SLOTS,
    bookedSlots: [],
  });

  const [selectedServiceId, setSelectedServiceId] = useState(
    location.state?.preselectServiceId || ''
  );
  const [bookingMessage, setBookingMessage] = useState({ type: '', text: '' });
  const [submittingBooking, setSubmittingBooking] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm({
    defaultValues: {
      providerId: '',
      area: user?.area || 'Gulshan-e-Iqbal',
      address: user?.address || '',
      scheduledDate: '2026-12-07',
      scheduledTime: '10:30 AM',
      notes: '',
    },
  });

  const watchedArea = watch('area');
  const watchedProviderId = watch('providerId');
  const watchedTime = watch('scheduledTime');
  const watchedDate = watch('scheduledDate');

  const fetchAll = useCallback(async () => {
    try {
      const [bRes, sRes, pRes, wRes, rRes] = await Promise.all([
        api.get('/api/bookings'),
        api.get('/api/services'),
        api.get('/api/services/providers'),
        api.get('/api/wallet').catch(() => ({ data: null })),
        api.get('/api/reviews/my').catch(() => ({ data: { reviews: [] } })),
      ]);
      const nextBookings = bRes.data.bookings || [];
      setBookings(nextBookings);
      setServices(sRes.data.services || []);
      setProviders(pRes.data.providers || []);
      if (wRes?.data) {
        setWalletBalance(wRes.data.walletBalance);
        setTransactions(wRes.data.transactions || []);
      }
      if (rRes?.data?.reviews) {
        setReviewedBookingIds(new Set(rRes.data.reviews.map((r) => String(r.bookingId))));
      }
      setSelectedBooking((curr) =>
        curr ? nextBookings.find((b) => b._id === curr._id) || curr : null
      );
    } catch {
      // Keep existing state on transient error
    } finally {
      setLoading(false);
    }
  }, []);

  // Load live provider availability & booked slots whenever provider or date changes
  useEffect(() => {
    if (!watchedProviderId || !watchedDate) return;
    let active = true;
    api
      .get(`/api/providers/${watchedProviderId}/slots`, {
        params: { date: watchedDate },
      })
      .then((res) => {
        if (!active) return;
        const availSlots = res.data.availability?.slots?.length
          ? res.data.availability.slots
          : TIME_SLOTS;
        const booked = res.data.bookedSlots || [];
        setSlotInfo({
          isDayAvailable: res.data.isDayAvailable !== false,
          dayName: res.data.dayName || '',
          availableSlots: availSlots,
          bookedSlots: booked,
        });
        const openSlots = availSlots.filter((s) => !booked.includes(s));
        if (openSlots.length > 0 && (!availSlots.includes(watchedTime) || booked.includes(watchedTime))) {
          setValue('scheduledTime', openSlots[0]);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [watchedProviderId, watchedDate, setValue, watchedTime]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  // Real-time Socket.IO + polling sync
  useEffect(() => {
    return subscribeRealtime((eventType, payload) => {
      if (eventType === 'booking:updated' && payload?.booking) {
        const updated = payload.booking;
        setBookings((prev) =>
          prev.map((b) => (b._id === updated._id ? updated : b))
        );
        setSelectedBooking((curr) =>
          curr && curr._id === updated._id ? updated : curr
        );
      } else if (eventType === 'poll:tick') {
        fetchAll();
      }
    });
  }, [subscribeRealtime, fetchAll]);

  const selectedService = useMemo(
    () => services.find((s) => s._id === selectedServiceId) || services[0] || null,
    [services, selectedServiceId]
  );

  useEffect(() => {
    if (!selectedServiceId && services.length > 0) {
      setSelectedServiceId(services[0]._id);
    }
  }, [services, selectedServiceId]);

  const matchingProviders = useMemo(() => {
    if (!selectedService) return providers;
    const byCat = providers.filter((p) =>
      p.categories?.includes(selectedService.category)
    );
    return byCat.length > 0 ? byCat : providers;
  }, [providers, selectedService]);

  useEffect(() => {
    if (matchingProviders.length > 0) {
      setValue('providerId', matchingProviders[0]._id);
    }
  }, [matchingProviders, setValue]);

  const filteredBookings = useMemo(() => {
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          b.trackingNumber.toLowerCase().includes(q) ||
          b.serviceTitle.toLowerCase().includes(q) ||
          b.area.toLowerCase().includes(q) ||
          (b.provider?.name || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [bookings, statusFilter, search]);

  const filteredServices = useMemo(() => {
    return services.filter((s) => {
      if (categoryFilter !== 'all' && s.category !== categoryFilter) return false;
      if (search.trim() && activeTab === 'book') {
        const q = search.trim().toLowerCase();
        return (
          s.title.toLowerCase().includes(q) ||
          s.category.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [services, categoryFilter, search, activeTab]);

  const activeCount = bookings.filter(
    (b) => !['Completed', 'Cancelled'].includes(b.status)
  ).length;
  const completedCount = bookings.filter((b) => b.status === 'Completed').length;

  const onCreateBooking = async (form) => {
    if (!selectedService) return;
    setSubmittingBooking(true);
    setBookingMessage({ type: '', text: '' });
    try {
      const res = await api.post('/api/bookings', {
        serviceId: selectedService._id,
        providerId: form.providerId,
        area: form.area,
        address: form.address,
        scheduledDate: form.scheduledDate,
        scheduledTime: form.scheduledTime,
        notes: form.notes,
      });
      const created = res.data.booking;
      setBookings((prev) => [created, ...prev]);
      setBookingMessage({
        type: 'success',
        text: `Booking ${created.trackingNumber} confirmed! Your provider has been alerted.`,
      });
      showToast(
        `Booking created: ${created.trackingNumber}`,
        `${created.serviceTitle} scheduled for ${created.scheduledDate} at ${created.scheduledTime}.`
      );
      reset({
        providerId: form.providerId,
        area: form.area,
        address: form.address,
        scheduledDate: form.scheduledDate,
        scheduledTime: form.scheduledTime,
        notes: '',
      });
      setSelectedBooking(created);
      setActiveTab('bookings');
    } catch (err) {
      setBookingMessage({
        type: 'error',
        text: getErrorMessage(err, 'Could not submit booking.'),
      });
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleStatusUpdate = async (bookingId, status, note) => {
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
      setSelectedBooking(updated);
    } catch (err) {
      throw new Error(getErrorMessage(err));
    } finally {
      setUpdatingStatus(false);
    }
  };

  const handlePayFromWallet = async (booking) => {
    if (!booking || payingBookingId) return;
    setPayingBookingId(booking._id);

    // Reuse same idempotencyKey per booking attempt so retries/double-taps never double-charge
    if (!idempotencyKeysRef.current[booking._id]) {
      const rand =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      idempotencyKeysRef.current[booking._id] = `pay_${booking._id}_${rand}`;
    }
    const idempotencyKey = idempotencyKeysRef.current[booking._id];

    try {
      const res = await api.post(
        `/api/wallet/pay/${booking._id}`,
        { idempotencyKey },
        { headers: { 'x-idempotency-key': idempotencyKey } }
      );
      const { booking: paidBooking, walletBalance: nextBal, transaction } = res.data;
      if (typeof nextBal === 'number') {
        setWalletBalance(nextBal);
        setUser((prev) => (prev ? { ...prev, walletBalance: nextBal } : prev));
      }
      if (paidBooking) {
        setBookings((prev) =>
          prev.map((b) => (b._id === paidBooking._id ? paidBooking : b))
        );
        setSelectedBooking((curr) =>
          curr && curr._id === paidBooking._id ? paidBooking : curr
        );
      }
      if (transaction) {
        setTransactions((prev) =>
          prev.some((t) => t._id === transaction._id) ? prev : [transaction, ...prev]
        );
      }
      delete idempotencyKeysRef.current[booking._id];
      showToast(
        `Paid: ${booking.trackingNumber}`,
        `PKR ${Number(booking.amount ?? 1500).toLocaleString()} paid via Sahulat Wallet.`
      );
      navigate(`/receipt/${booking._id}`);
    } catch (err) {
      const msg = getErrorMessage(err, 'Payment could not be completed.');
      showToast('Payment notice', msg);
      if (err?.response?.status === 400 && msg.toLowerCase().includes('insufficient')) {
        // Generate fresh key next time after user tops up
        delete idempotencyKeysRef.current[booking._id];
        setAddCashOpen(true);
      } else if (err?.response?.data?.alreadyPaid) {
        delete idempotencyKeysRef.current[booking._id];
        fetchAll();
      }
    } finally {
      setPayingBookingId(null);
    }
  };

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'book', label: 'Book Service', icon: CalendarPlus },
    { id: 'bookings', label: 'My Bookings', icon: ClipboardList, badge: activeCount },
    { id: 'wallet', label: 'Wallet', icon: Wallet },
  ];

  return (
    <DashboardShell
      subtitle="Book verified Pakistani specialists and track your household requests in real time."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      searchValue={search}
      onSearchChange={setSearch}
      onNotificationSelect={(n) => {
        if (n.bookingId) {
          const match = bookings.find((b) => b._id === n.bookingId);
          if (match) setSelectedBooking(match);
        }
        setActiveTab('bookings');
      }}
    >
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Responsive KPI Cards + Compact Sahulat Wallet Balance Card */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[24px] border border-[#D6E3F5] bg-[#125FD6] p-6 text-white shadow-[0_10px_28px_rgba(18,95,214,0.18)]">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white">
                    <Wallet className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-medium text-white/90">
                    Sahulat Wallet
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setAddCashOpen(true)}
                  className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#125FD6] hover:bg-[#F2F7FF]"
                >
                  <Plus className="h-3 w-3" />
                  Add Cash
                </button>
              </div>
              <p className="mt-5 text-[28px] font-semibold tracking-tight font-mono tabular-nums">
                PKR {Number(walletBalance).toLocaleString()}
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('wallet')}
                className="mt-1 text-xs text-white/80 hover:text-white underline-offset-2 hover:underline"
              >
                View transactions →
              </button>
            </div>

            <div className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAF2FF] text-[#125FD6]">
                  <Clock className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-[#3F4742]">
                  Active Bookings
                </span>
              </div>
              <p className="mt-5 text-[34px] font-semibold tracking-tight text-[#16191D] font-mono tabular-nums">
                {activeCount}
              </p>
              <p className="mt-1 text-xs text-[#6E7871]">
                Requested, accepted, or currently in progress
              </p>
            </div>

            <div className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ECEEF4] text-[#455070]">
                  <CheckCircle2 className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-[#3F4742]">
                  Completed Services
                </span>
              </div>
              <p className="mt-5 text-[34px] font-semibold tracking-tight text-[#16191D] font-mono tabular-nums">
                {completedCount}
              </p>
              <p className="mt-1 text-xs text-[#6E7871]">
                With permanent read-only status history
              </p>
            </div>

            <div className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F3EDE2] text-[#7A5E2E]">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <span className="text-sm font-medium text-[#3F4742]">
                  Verified Providers
                </span>
              </div>
              <p className="mt-5 text-[34px] font-semibold tracking-tight text-[#16191D] font-mono tabular-nums">
                {providers.length}
              </p>
              <p className="mt-1 text-xs text-[#6E7871]">
                Ready across 8 Karachi areas
              </p>
            </div>
          </div>

          {/* Two Bottom Cards echoing Figma structure */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#16191D]">
                  Recent Service Requests
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('bookings')}
                  className="text-xs font-medium text-[#616A64] hover:text-[#16191D]"
                >
                  See all
                </button>
              </div>

              {loading ? (
                <div className="space-y-3">
                  {[1, 2, 3].map((i) => (
                    <div key={i} className="h-16 animate-pulse rounded-xl bg-[#F4F6F4]" />
                  ))}
                </div>
              ) : bookings.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-sm font-medium text-[#16191D]">No bookings yet</p>
                  <p className="mt-1 text-xs text-[#616A64]">
                    Book your first verified provider to start live tracking.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('book')}
                    className="mt-4 rounded-full bg-[#125FD6] px-5 py-2 text-xs font-semibold text-white"
                  >
                    Book a service
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-[#F0F3F1]">
                  {bookings.slice(0, 5).map((b) => {
                    const isPaid = b.paymentStatus === 'Paid';
                    const canPay = !isPaid && b.status !== 'Cancelled';
                    const isPaying = payingBookingId === b._id;
                    return (
                      <div
                        key={b._id}
                        className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between py-3.5 transition-colors hover:bg-[#FAFBF9] rounded-xl px-2 -mx-2"
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedBooking(b)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <p className="truncate text-sm font-semibold text-[#16191D]">
                            {b.serviceTitle}
                          </p>
                          <p className="mt-0.5 text-xs text-[#6E7871]">
                            <span className="font-mono text-[#125FD6]">
                              {b.trackingNumber}
                            </span>{' '}
                            · {b.area} · {b.scheduledDate}
                          </p>
                        </button>
                        <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0">
                          <span
                            className={`inline-block rounded-md px-2.5 py-1 text-xs font-medium ${getStatusSurfaceClass(
                              b.status
                            )}`}
                          >
                            {b.status}
                          </span>
                          {canPay && (
                            <button
                              type="button"
                              disabled={Boolean(payingBookingId)}
                              onClick={() => handlePayFromWallet(b)}
                              className="inline-flex items-center gap-1 rounded-full bg-[#125FD6] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0E4DB0] disabled:opacity-55"
                            >
                              <Wallet className="h-3 w-3" />
                              {isPaying ? 'Paying...' : `Pay PKR ${Number(b.amount ?? 1500).toLocaleString()}`}
                            </button>
                          )}
                          {isPaid && (
                            <Link
                              to={`/receipt/${b._id}`}
                              className="inline-flex items-center gap-1 rounded-full border border-[#BFE3CE] bg-[#EFFAF3] px-3 py-1.5 text-[11px] font-semibold text-[#1F6A43] hover:bg-[#E1F5E9]"
                            >
                              <ReceiptText className="h-3 w-3" />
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

            <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#16191D]">
                  Quick Book
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('book')}
                  className="text-xs font-medium text-[#125FD6] hover:underline"
                >
                  Browse all
                </button>
              </div>
              <div className="divide-y divide-[#F0F3F1]">
                {services.slice(0, 4).map((svc) => (
                  <div
                    key={svc._id}
                    className="flex items-center justify-between gap-3 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#16191D]">
                        {svc.title}
                      </p>
                      <p className="text-xs text-[#6E7871]">
                        {svc.category} · {svc.estimatedDuration}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedServiceId(svc._id);
                        setActiveTab('book');
                      }}
                      className="rounded-full border border-[#D6E1F0] px-3.5 py-1.5 text-xs font-medium text-[#16191D] hover:border-[#125FD6] hover:text-[#125FD6] shrink-0"
                    >
                      Select
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {activeTab === 'book' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left Service Catalog */}
          <div className="space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center gap-1.5">
              {['all', ...SERVICE_CATEGORIES].map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    categoryFilter === cat
                      ? 'bg-[#125FD6] text-white'
                      : 'border border-[#E4E9E5] bg-white text-[#4F5852] hover:text-[#16191D]'
                  }`}
                >
                  {cat === 'all' ? 'All categories' : cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              {filteredServices.map((svc) => {
                const chosen = selectedService?._id === svc._id;
                return (
                  <button
                    key={svc._id}
                    type="button"
                    onClick={() => setSelectedServiceId(svc._id)}
                    className={`rounded-[20px] border p-5 text-left transition-colors ${
                      chosen
                        ? 'border-[#125FD6] bg-[#F0F6FF]'
                        : 'border-[#E4ECF6] bg-white hover:border-[#C5D4CA]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs text-[#616A64]">
                      <span>
                        {svc.category} · {svc.estimatedDuration}
                      </span>
                      <span className="font-mono font-semibold text-[#125FD6] tabular-nums">
                        PKR {Number(svc.price ?? 1500).toLocaleString()}
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-sm font-semibold text-[#16191D]">
                      {svc.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#525B55]">
                      {svc.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Booking Form */}
          <div className="lg:col-span-5">
            <form
              onSubmit={handleSubmit(onCreateBooking)}
              className="sticky top-6 rounded-[24px] border border-[#E4ECF6] bg-white p-6 space-y-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-medium text-[#125FD6]">New booking</p>
                  {selectedService && (
                    <span className="font-mono text-xs font-bold text-[#16191D] tabular-nums">
                      PKR {Number(selectedService.price ?? 1500).toLocaleString()}
                    </span>
                  )}
                </div>
                <h2 className="mt-0.5 text-lg font-semibold text-[#16191D]">
                  {selectedService?.title || 'Select a service'}
                </h2>
                <p className="text-xs text-[#616A64]">
                  {selectedService?.category} · Est. {selectedService?.estimatedDuration}
                </p>
              </div>

              {watchedProviderId && (
                <div className="flex items-center gap-2 rounded-xl border border-[#F5DFC9] bg-[#FFF8F1] px-3 py-2 text-[11px] font-medium text-[#9A4E10]">
                  <Flame className="h-3.5 w-3.5 shrink-0 text-[#F28C38]" />
                  <span>
                    {!slotInfo.isDayAvailable
                      ? `Provider is off on ${slotInfo.dayName}. Pick another date to lock your slot.`
                      : `${Math.max(
                          0,
                          slotInfo.availableSlots.length -
                            slotInfo.availableSlots.filter((s) =>
                              slotInfo.bookedSlots.includes(s)
                            ).length
                        )} of ${slotInfo.availableSlots.length} slots open for ${watchedDate} — same-day slots fill fast.`}
                  </span>
                </div>
              )}

              <div>
                <div className="block text-xs font-medium text-[#3F4742]">
                  <span className="mb-1.5 block">Choose a verified provider</span>
                  <CustomSelect
                    variant="field"
                    ariaLabel="Choose a verified provider"
                    value={watchedProviderId}
                    onChange={(val) =>
                      setValue('providerId', val, { shouldValidate: true, shouldDirty: true })
                    }
                    placeholder="No verified providers available yet"
                    disabled={matchingProviders.length === 0}
                    options={matchingProviders.map((p) => ({
                      value: p._id,
                      label: p.name,
                      sublabel: `Verified · ${
                        p.totalReviews > 0
                          ? `★ ${Number(p.averageRating).toFixed(1)} (${p.totalReviews})`
                          : 'New specialist'
                      } · ${p.experienceYears} yrs · ${p.area}`,
                    }))}
                  />
                </div>
                {matchingProviders.length > 0 && (
                  <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-[#125FD6]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Only admin-verified providers can accept bookings.
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <label className="block text-xs font-medium text-[#3F4742]">
                  Preferred date
                  <input
                    type="date"
                    {...register('scheduledDate', { required: 'Date is required.' })}
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3 text-sm font-mono tabular-nums focus:border-[#125FD6] focus:outline-none"
                  />
                </label>
                <div className="block text-xs font-medium text-[#3F4742]">
                  <span className="mb-1.5 block">Time slot</span>
                  <CustomSelect
                    variant="field"
                    ariaLabel="Preferred time slot"
                    value={watchedTime}
                    onChange={(val) =>
                      setValue('scheduledTime', val, { shouldValidate: true, shouldDirty: true })
                    }
                    options={slotInfo.availableSlots.map((slot) => {
                      const isBooked = slotInfo.bookedSlots.includes(slot);
                      return {
                        value: slot,
                        label: isBooked ? `${slot} (Booked)` : slot,
                        sublabel: isBooked ? 'Already reserved' : 'Available now',
                      };
                    })}
                  />
                </div>
              </div>

              <div className="block text-xs font-medium text-[#3F4742]">
                <span className="mb-1.5 block">Karachi area</span>
                <CustomSelect
                  variant="field"
                  ariaLabel="Karachi area"
                  value={watchedArea}
                  onChange={(val) =>
                    setValue('area', val, { shouldValidate: true, shouldDirty: true })
                  }
                  options={KARACHI_AREAS}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#3F4742]">
                  Full street address ({watchedArea})
                  <input
                    type="text"
                    {...register('address', {
                      required: 'Street address is required.',
                      minLength: { value: 6, message: 'Enter a complete address.' },
                    })}
                    placeholder="House / Flat #, Street, Block"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 text-sm focus:border-[#125FD6] focus:outline-none"
                  />
                </label>
                {errors.address && (
                  <p className="mt-1 text-xs text-[#A62B2B]">{errors.address.message}</p>
                )}
              </div>

              <label className="block text-xs font-medium text-[#3F4742]">
                Instructions for provider (optional)
                <textarea
                  rows={3}
                  {...register('notes')}
                  placeholder="Describe the issue, appliance model, or gate instructions..."
                  className="mt-1.5 w-full rounded-xl border border-[#D6E1F0] bg-white p-3 text-sm focus:border-[#125FD6] focus:outline-none"
                />
              </label>

              {bookingMessage.text && (
                <p
                  className={`rounded-xl px-3.5 py-2.5 text-xs ${
                    bookingMessage.type === 'success'
                      ? 'bg-[#E9F3EC] text-[#1F4A33]'
                      : 'bg-[#FBEAEA] text-[#9B2222]'
                  }`}
                >
                  {bookingMessage.text}
                </p>
              )}

              <button
                type="submit"
                disabled={submittingBooking || !selectedService || matchingProviders.length === 0}
                className="h-12 w-full rounded-full bg-[#125FD6] text-sm font-semibold text-white transition-colors hover:bg-[#0E4DB0] disabled:opacity-60"
              >
                {submittingBooking ? 'Submitting booking...' : 'Confirm booking request'}
              </button>
            </form>
          </div>
        </div>
      )}

      {activeTab === 'bookings' && (
        <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#16191D]">
                My Bookings & Live Tracker
              </h2>
              <p className="text-xs text-[#616A64]">
                Click any booking to inspect its live progress and immutable status history.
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
                      : 'border border-[#E4ECF6] bg-white text-[#5A635D] hover:text-[#16191D]'
                  }`}
                >
                  {st === 'all' ? 'All' : st}
                </button>
              ))}
            </div>
          </div>

          {filteredBookings.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#616A64]">
              No bookings match your current filter.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EEF1EF] text-xs font-medium text-[#6E7871]">
                    <th className="pb-3 pr-4">Tracking ID</th>
                    <th className="pb-3 pr-4">Service</th>
                    <th className="pb-3 pr-4">Provider</th>
                    <th className="pb-3 pr-4">Schedule & Area</th>
                    <th className="pb-3 pr-4">Payment</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F4F2]">
                  {filteredBookings.map((b) => {
                    const isPaid = b.paymentStatus === 'Paid';
                    const isPaying = payingBookingId === b._id;
                    const canPay = !isPaid && b.status !== 'Cancelled';
                    const canReview =
                      b.status === 'Completed' && !reviewedBookingIds.has(String(b._id));
                    return (
                      <tr key={b._id} className="hover:bg-[#FAFBF9]">
                        <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-[#125FD6] tabular-nums">
                          {b.trackingNumber}
                        </td>
                        <td className="py-3.5 pr-4">
                          <p className="font-medium text-[#16191D]">{b.serviceTitle}</p>
                          <p className="text-xs text-[#6E7871]">{b.category}</p>
                        </td>
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-2">
                            <UserAvatar
                              name={b.provider?.name}
                              avatarUrl={b.provider?.avatarUrl}
                              size="xs"
                              tone="soft"
                            />
                            <span className="text-xs font-medium text-[#16191D]">
                              {b.provider?.name}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 pr-4 text-xs text-[#525B55]">
                          <p className="font-mono tabular-nums">
                            {b.scheduledDate} · {b.scheduledTime}
                          </p>
                          <p className="flex items-center gap-1 text-[#7A847D] mt-0.5">
                            <MapPin className="h-3 w-3" />
                            {b.area}
                          </p>
                        </td>
                        <td className="py-3.5 pr-4 text-xs">
                          <p className="font-mono font-semibold text-[#16191D] tabular-nums">
                            PKR {Number(b.amount ?? 1500).toLocaleString()}
                          </p>
                          <span
                            className={`mt-0.5 inline-block text-[11px] font-semibold ${
                              isPaid ? 'text-[#1F6A43]' : 'text-[#9A5B13]'
                            }`}
                          >
                            {isPaid ? 'Paid' : 'Unpaid'}
                          </span>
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
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {canPay && (
                              <button
                                type="button"
                                disabled={isPaying}
                                onClick={() => handlePayFromWallet(b)}
                                className="inline-flex items-center gap-1 rounded-full bg-[#125FD6] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#0E4DB0] disabled:cursor-not-allowed disabled:opacity-55"
                              >
                                <Wallet className="h-3 w-3" />
                                {isPaying ? 'Paying...' : 'Pay from Wallet'}
                              </button>
                            )}
                            {isPaid && (
                              <Link
                                to={`/receipt/${b._id}`}
                                className="inline-flex items-center gap-1 rounded-full border border-[#BFE3CE] bg-[#EFFAF3] px-3 py-1.5 text-xs font-semibold text-[#1F6A43] hover:bg-[#E1F5E9]"
                              >
                                <ReceiptText className="h-3 w-3" />
                                View Receipt
                              </Link>
                            )}
                            {canReview && (
                              <button
                                type="button"
                                onClick={() => setReviewBooking(b)}
                                className="inline-flex items-center gap-1 rounded-full border border-[#F5D6B5] bg-[#FFF8F1] px-3 py-1.5 text-xs font-semibold text-[#9A4E10] hover:bg-[#FDEEDB]"
                              >
                                <Star className="h-3 w-3 fill-[#F28C38] text-[#F28C38]" />
                                Rate
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setSelectedBooking(b)}
                              className="rounded-full border border-[#D6E1F0] px-3 py-1.5 text-xs font-medium text-[#16191D] hover:border-[#125FD6] hover:text-[#125FD6]"
                            >
                              Track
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

      {activeTab === 'wallet' && (
        <WalletCard
          balance={walletBalance}
          transactions={transactions}
          unpaidBookings={bookings.filter(
            (b) => b.paymentStatus !== 'Paid' && b.status !== 'Cancelled'
          )}
          onPayBooking={handlePayFromWallet}
          payingBookingId={payingBookingId}
          loading={loading}
          onAddCash={() => setAddCashOpen(true)}
        />
      )}

      <BookingTimelineModal
        booking={selectedBooking}
        userRole="Customer"
        onClose={() => setSelectedBooking(null)}
        onStatusUpdate={handleStatusUpdate}
        onPayBooking={handlePayFromWallet}
        isPaying={Boolean(selectedBooking && payingBookingId === selectedBooking._id)}
        updating={updatingStatus}
      />

      <AddCashModal
        open={addCashOpen}
        onClose={() => setAddCashOpen(false)}
        currentBalance={walletBalance}
        onTopUpSuccess={(data) => {
          if (typeof data.walletBalance === 'number') {
            setWalletBalance(data.walletBalance);
            setUser((prev) =>
              prev ? { ...prev, walletBalance: data.walletBalance } : prev
            );
          }
          if (data.transaction) {
            setTransactions((prev) => [data.transaction, ...prev]);
          }
          showToast('Cash added', data.message);
        }}
      />

      <ReviewModal
        booking={reviewBooking}
        onClose={() => setReviewBooking(null)}
        onSubmitted={(data) => {
          if (data?.review?.bookingId) {
            setReviewedBookingIds((prev) => new Set([...prev, String(data.review.bookingId)]));
          }
          showToast('Review submitted', 'Your rating has been saved for this specialist.');
          fetchAll();
        }}
      />
    </DashboardShell>
  );
}

export default CustomerDashboard;
