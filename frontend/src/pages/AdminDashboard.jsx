import { useCallback, useEffect, useState } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  CheckCircle2,
  ClipboardList,
  Download,
  Eye,
  FileText,
  LayoutGrid,
  Lock,
  MapPin,
  MoreHorizontal,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  Wrench,
  XCircle,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import DashboardShell from '../components/DashboardShell.jsx';
import { CategoryDonutChart, WeeklyBookingsBarChart } from '../components/Charts.jsx';
import BookingTimelineModal from '../components/BookingTimelineModal.jsx';
import DocumentPreviewModal from '../components/DocumentPreviewModal.jsx';
import CustomSelect from '../components/CustomSelect.jsx';
import UserAvatar from '../components/UserAvatar.jsx';
import ProfileModal from '../components/ProfileModal.jsx';
import {
  BOOKING_STATUSES,
  KARACHI_AREAS,
  SERVICE_CATEGORIES,
  formatDateTime,
  formatFileSize,
  getStatusSurfaceClass,
} from '../utils/format.js';

export function AdminDashboard() {
  const { user: currentAdmin } = useAuth();
  const { subscribeRealtime, showToast } = useNotifications();

  const [activeTab, setActiveTab] = useState('overview');
  const [search, setSearch] = useState('');

  // Overview data (zero revenue / payment / wallet stats)
  const [overview, setOverview] = useState(null);
  const [loadingOverview, setLoadingOverview] = useState(true);

  // Bookings filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [areaFilter, setAreaFilter] = useState('all');
  const [bookings, setBookings] = useState([]);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [updatingBooking, setUpdatingBooking] = useState(false);

  // Provider verification queue
  const [providerStatusFilter, setProviderStatusFilter] = useState('all');
  const [providers, setProviders] = useState([]);
  const [rejectReasons, setRejectReasons] = useState({});
  const [reviewingId, setReviewingId] = useState(null);
  const [previewDoc, setPreviewDoc] = useState(null);

  // Users directory & profile inspection
  const [roleFilter, setRoleFilter] = useState('all');
  const [users, setUsers] = useState([]);
  const [inspectedUser, setInspectedUser] = useState(null);
  const [inspectedStats, setInspectedStats] = useState(null);

  // Services catalog management
  const [services, setServices] = useState([]);
  const [svcForm, setSvcForm] = useState({
    title: '',
    category: 'Home Services',
    description: '',
    estimatedDuration: '1–2 hours',
    price: 1500,
    areasCovered: ['Gulshan-e-Iqbal'],
  });
  const [savingService, setSavingService] = useState(false);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/overview');
      setOverview(res.data);
    } catch {
      // Keep stale overview on transient error
    } finally {
      setLoadingOverview(false);
    }
  }, []);

  const fetchBookings = useCallback(async () => {
    try {
      const res = await api.get('/api/bookings', {
        params: {
          status: statusFilter,
          category: categoryFilter,
          area: areaFilter,
          search: search.trim() || undefined,
        },
      });
      const list = res.data.bookings || [];
      setBookings(list);
      setSelectedBooking((curr) =>
        curr ? list.find((b) => b._id === curr._id) || curr : null
      );
    } catch {
      // Ignore
    }
  }, [statusFilter, categoryFilter, areaFilter, search]);

  const fetchProviders = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/providers', {
        params: {
          status: providerStatusFilter !== 'all' ? providerStatusFilter : undefined,
        },
      });
      setProviders(res.data.providers || []);
    } catch {
      // Ignore
    }
  }, [providerStatusFilter]);

  const fetchUsers = useCallback(async () => {
    try {
      const res = await api.get('/api/admin/users', {
        params: {
          role: roleFilter !== 'all' ? roleFilter : undefined,
          search: search.trim() || undefined,
        },
      });
      setUsers(res.data.users || []);
    } catch {
      // Ignore
    }
  }, [roleFilter, search]);

  const fetchServices = useCallback(async () => {
    try {
      const res = await api.get('/api/services');
      setServices(res.data.services || []);
    } catch {
      // Ignore
    }
  }, []);

  useEffect(() => {
    fetchOverview();
    fetchProviders();
    fetchServices();
  }, [fetchOverview, fetchProviders, fetchServices]);

  useEffect(() => {
    fetchBookings();
  }, [fetchBookings]);

  useEffect(() => {
    if (activeTab === 'users') fetchUsers();
  }, [activeTab, fetchUsers]);

  // Real-time Socket.IO + polling sync
  useEffect(() => {
    return subscribeRealtime((eventType) => {
      if (
        eventType === 'booking:created' ||
        eventType === 'booking:updated' ||
        eventType === 'provider:submitted' ||
        eventType === 'poll:tick'
      ) {
        fetchOverview();
        fetchBookings();
        fetchProviders();
        if (activeTab === 'users') fetchUsers();
      }
    });
  }, [subscribeRealtime, fetchOverview, fetchBookings, fetchProviders, fetchUsers, activeTab]);

  const handleReviewProvider = async (providerId, decision) => {
    setReviewingId(providerId);
    try {
      const res = await api.patch(`/api/admin/providers/${providerId}/review`, {
        decision,
        reason: decision === 'reject' ? rejectReasons[providerId] || '' : '',
      });
      showToast(
        decision === 'verify' ? 'Provider verified' : 'Provider rejected',
        res.data.message
      );
      await Promise.all([fetchProviders(), fetchOverview()]);
    } catch (err) {
      showToast('Review failed', getErrorMessage(err));
    } finally {
      setReviewingId(null);
    }
  };

  const handleInspectUser = async (targetUser) => {
    setInspectedUser(targetUser);
    setInspectedStats(null);
    try {
      const res = await api.get(`/api/admin/users/${targetUser._id}`);
      setInspectedUser(res.data.user);
      setInspectedStats(res.data.stats);
    } catch {
      // Keep basic user object shown on transient error
    }
  };

  const handleToggleUser = async (userId) => {
    if (String(userId) === String(currentAdmin?._id)) {
      showToast('Protected account', 'You cannot deactivate your own administrator account.');
      return;
    }
    try {
      const res = await api.patch(`/api/admin/users/${userId}/toggle-active`);
      showToast('Account updated', res.data.message);
      if (inspectedUser && String(inspectedUser._id) === String(userId)) {
        setInspectedUser(res.data.user);
      }
      fetchUsers();
      fetchOverview();
    } catch (err) {
      showToast('Action blocked', getErrorMessage(err));
    }
  };

  const handleBookingStatusUpdate = async (bookingId, status, note) => {
    setUpdatingBooking(true);
    try {
      const res = await api.patch(`/api/bookings/${bookingId}/status`, {
        status,
        note,
      });
      setSelectedBooking(res.data.booking);
      await Promise.all([fetchBookings(), fetchOverview()]);
    } catch (err) {
      throw new Error(getErrorMessage(err));
    } finally {
      setUpdatingBooking(false);
    }
  };

  const summary = overview?.summary || {
    totalBookings: 0,
    activeBookings: 0,
    completedBookings: 0,
    cancelledBookings: 0,
    verifiedProviders: 0,
    pendingProviders: 0,
    totalUsers: 0,
    totalSimulatedRevenue: 0,
    paidBookingsCount: 0,
    unpaidBookingsCount: 0,
  };

  // Client-side CSV export (with formula-injection protection; zero server disk writes)
  const handleExportCsv = () => {
    const safeCell = (val) => {
      const str = String(val ?? '').replace(/\r?\n/g, ' ');
      const neutralized = /^[=+\-@]/.test(str) ? `'${str}` : str;
      return `"${neutralized.replace(/"/g, '""')}"`;
    };
    const headers = [
      'Tracking ID',
      'Service',
      'Category',
      'Customer',
      'Provider',
      'Area',
      'Scheduled Date',
      'Time Slot',
      'Amount (PKR)',
      'Payment Status',
      'Booking Status',
    ];
    const rows = bookings.map((b) => [
      b.trackingNumber,
      b.serviceTitle,
      b.category,
      b.customer?.name || '',
      b.provider?.name || '',
      b.area,
      b.scheduledDate,
      b.scheduledTime,
      Number(b.amount ?? 1500),
      b.paymentStatus || 'Unpaid',
      b.status,
    ]);
    const csv = [
      headers.map(safeCell).join(','),
      ...rows.map((r) => r.map(safeCell).join(',')),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sahulat-bookings-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Client-side PDF export using jsPDF + jspdf-autotable (Vercel serverless friendly)
  const handleExportPdf = () => {
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(16);
    doc.setTextColor(18, 95, 214);
    doc.text('Sahulat Platform — Bookings & Simulated Revenue Report', 14, 16);

    doc.setFontSize(10);
    doc.setTextColor(75, 85, 99);
    doc.text(
      `Generated: ${new Date().toLocaleString()}   |   Bookings shown: ${bookings.length}   |   Total Simulated Revenue: PKR ${Number(
        summary.totalSimulatedRevenue || 0
      ).toLocaleString()} (${summary.paidBookingsCount || 0} paid)`,
      14,
      24
    );

    autoTable(doc, {
      startY: 30,
      head: [
        [
          'Tracking ID',
          'Service',
          'Category',
          'Customer',
          'Provider',
          'Area',
          'Slot',
          'Amount',
          'Payment',
          'Status',
        ],
      ],
      body: bookings.map((b) => [
        b.trackingNumber,
        b.serviceTitle,
        b.category,
        b.customer?.name || '—',
        b.provider?.name || '—',
        b.area,
        `${b.scheduledDate} ${b.scheduledTime}`,
        `PKR ${Number(b.amount ?? 1500).toLocaleString()}`,
        b.paymentStatus || 'Unpaid',
        b.status,
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [18, 95, 214] },
    });

    doc.save(`sahulat-report-${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  const pendingProvidersList = providers.filter(
    (p) => p.providerProfile?.verificationStatus === 'pending'
  );

  const handleCreateService = async (e) => {
    e.preventDefault();
    setSavingService(true);
    try {
      const res = await api.post('/api/admin/services', svcForm);
      showToast('Service published', res.data.service.title);
      setSvcForm({
        title: '',
        category: 'Home Services',
        description: '',
        estimatedDuration: '1–2 hours',
        price: 1500,
        areasCovered: ['Gulshan-e-Iqbal'],
      });
      await Promise.all([fetchServices(), fetchOverview()]);
    } catch (err) {
      showToast('Could not create service', getErrorMessage(err));
    } finally {
      setSavingService(false);
    }
  };

  const handleDeleteService = async (id) => {
    try {
      await api.delete(`/api/admin/services/${id}`);
      showToast('Service removed', 'The service has been removed from the catalog.');
      await Promise.all([fetchServices(), fetchOverview()]);
    } catch (err) {
      showToast('Could not remove service', getErrorMessage(err));
    }
  };

  const navItems = [
    { id: 'overview', label: 'Overview', icon: LayoutGrid },
    { id: 'bookings', label: 'Bookings', icon: ClipboardList, badge: summary.activeBookings },
    { id: 'providers', label: 'Verifications', icon: ShieldCheck, badge: summary.pendingProviders },
    { id: 'services', label: 'Services', icon: Wrench },
    { id: 'users', label: 'Users', icon: Users },
  ];

  const maxAreaCount = Math.max(
    1,
    ...(overview?.byArea || []).map((a) => a.count)
  );

  return (
    <DashboardShell
      subtitle="Explore marketplace bookings, service areas, and provider verification activity."
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      searchValue={search}
      onSearchChange={setSearch}
      searchPlaceholder="Search tracking ID, customer, area..."
      onNotificationSelect={(n) => {
        if (n.type === 'provider_submitted') {
          setActiveTab('providers');
        } else {
          setActiveTab('bookings');
        }
      }}
    >
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Top KPI Cards + Total Simulated Revenue stat card */}
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
            <div className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#EAF2FF] text-[#125FD6]">
                    <ClipboardList className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="text-sm font-medium text-[#16191D]">
                    Total Bookings
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('bookings')}
                  aria-label="Open bookings"
                  className="text-[#78827B] hover:text-[#16191D]"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-5 flex flex-wrap items-baseline gap-2.5">
                <span className="text-[34px] font-semibold tracking-tight text-[#16191D] font-mono tabular-nums">
                  {loadingOverview ? '—' : summary.totalBookings}
                </span>
                <span className="text-xs font-medium text-[#125FD6]">
                  {summary.activeBookings} active · {summary.completedBookings} done
                </span>
              </div>
            </div>

            <div className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#ECEEF4] text-[#455070]">
                    <UserCheck className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="text-sm font-medium text-[#16191D]">
                    Verified Providers
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('providers')}
                  aria-label="Open providers"
                  className="text-[#78827B] hover:text-[#16191D]"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-5 flex flex-wrap items-baseline gap-2.5">
                <span className="text-[34px] font-semibold tracking-tight text-[#16191D] font-mono tabular-nums">
                  {loadingOverview ? '—' : summary.verifiedProviders}
                </span>
                <span className="text-xs text-[#616A64]">
                  of {summary.totalProviders || 0} specialists
                </span>
              </div>
            </div>

            <div className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F3EDE2] text-[#7A5E2E]">
                    <ShieldCheck className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="text-sm font-medium text-[#16191D]">
                    Pending Verifications
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setProviderStatusFilter('pending');
                    setActiveTab('providers');
                  }}
                  aria-label="Review pending providers"
                  className="text-[#78827B] hover:text-[#16191D]"
                >
                  <MoreHorizontal className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-5 flex flex-wrap items-baseline gap-2.5">
                <span className="text-[34px] font-semibold tracking-tight text-[#16191D] font-mono tabular-nums">
                  {loadingOverview ? '—' : summary.pendingProviders}
                </span>
                <span className="text-xs text-[#616A64]">
                  {summary.totalUsers} platform users
                </span>
              </div>
            </div>

            <div className="rounded-[24px] border border-[#D6E3F5] bg-[#F7FAFF] p-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E6F4EC] text-[#1F6A43]">
                    <Wallet className="h-[18px] w-[18px]" strokeWidth={1.8} />
                  </span>
                  <span className="text-sm font-medium text-[#16191D]">
                    Simulated Revenue
                  </span>
                </div>
              </div>
              <div className="mt-5">
                <span className="text-[28px] font-semibold tracking-tight text-[#16191D] font-mono tabular-nums">
                  {loadingOverview
                    ? '—'
                    : `PKR ${Number(summary.totalSimulatedRevenue || 0).toLocaleString()}`}
                </span>
                <p className="mt-0.5 text-xs text-[#1F6A43] font-medium">
                  {summary.paidBookingsCount || 0} paid · {summary.unpaidBookingsCount || 0} unpaid
                </p>
              </div>
            </div>
          </div>

          {/* Middle Row: Weekly Bookings Striped Bar Chart + Category Donut Chart (direct Figma mirror) */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 lg:col-span-7">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-[#16191D]">
                    Booking Volume
                  </h2>
                  <p className="text-xs text-[#6E7871]">
                    Requests created by weekday
                  </p>
                </div>
                <span className="rounded-xl border border-[#E4E9E5] px-3 py-1.5 text-xs font-medium text-[#4F5852]">
                  Weekday
                </span>
              </div>
              <WeeklyBookingsBarChart data={overview?.weekdayCounts || []} />
            </section>

            <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 lg:col-span-5 flex flex-col justify-between">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#16191D]">
                  Category Breakdown
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('bookings')}
                  className="text-xs font-medium text-[#616A64] hover:text-[#16191D]"
                >
                  See details
                </button>
              </div>
              <CategoryDonutChart data={overview?.byCategory || []} />
            </section>
          </div>

          {/* Status & Area Grouping Row */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 lg:col-span-5">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#16191D]">
                  Bookings by Area
                </h2>
                <span className="text-xs text-[#6E7871]">Karachi zones</span>
              </div>
              <ul className="space-y-3">
                {(overview?.byArea || []).map((row) => (
                  <li key={row.area}>
                    <button
                      type="button"
                      onClick={() => {
                        setAreaFilter(row.area);
                        setActiveTab('bookings');
                      }}
                      className="w-full text-left group"
                    >
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-medium text-[#2F3631] group-hover:text-[#125FD6]">
                          {row.area}
                        </span>
                        <span className="font-mono font-semibold text-[#16191D] tabular-nums">
                          {row.count}
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-[#EEF2EF]">
                        <div
                          className="h-full rounded-full bg-[#125FD6] transition-all"
                          style={{
                            width: `${row.count === 0 ? 0 : Math.max(8, (row.count / maxAreaCount) * 100)}%`,
                          }}
                        />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            </section>

            {/* Bottom Right Card matching Figma "Maintenance Requests" */}
            <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 lg:col-span-7">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-base font-semibold text-[#16191D]">
                  Service Requests & Status Queue
                </h2>
                <button
                  type="button"
                  onClick={() => setActiveTab('bookings')}
                  className="text-xs font-medium text-[#616A64] hover:text-[#16191D]"
                >
                  See all
                </button>
              </div>

              {/* Compact Status Counts Bar */}
              <div className="mb-4 grid grid-cols-3 gap-2 sm:grid-cols-6 border-b border-[#F0F3F1] pb-4">
                {(overview?.byStatus || []).map((item) => (
                  <button
                    key={item.status}
                    type="button"
                    onClick={() => {
                      setStatusFilter(item.status);
                      setActiveTab('bookings');
                    }}
                    className="rounded-xl bg-[#F7F9F8] px-2.5 py-2 text-left transition-colors hover:bg-[#EAF2FF]"
                  >
                    <p className="font-mono text-base font-semibold text-[#16191D] tabular-nums">
                      {item.count}
                    </p>
                    <p className="truncate text-[10px] text-[#616A64]">
                      {item.status}
                    </p>
                  </button>
                ))}
              </div>

              <div className="divide-y divide-[#F0F3F1]">
                {(overview?.recentBookings || []).slice(0, 4).map((b) => (
                  <button
                    key={b._id}
                    type="button"
                    onClick={() => setSelectedBooking(b)}
                    className="flex w-full items-center justify-between gap-3 py-3 text-left transition-colors hover:bg-[#FAFBF9] rounded-xl px-2 -mx-2"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <UserAvatar
                        name={b.provider?.name}
                        avatarUrl={b.provider?.avatarUrl}
                        size="sm"
                        tone="soft"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[#16191D]">
                          {b.serviceTitle} · {b.area}
                        </p>
                        <p className="text-xs text-[#6E7871]">
                          <span className="font-mono text-[#125FD6]">
                            {b.trackingNumber}
                          </span>{' '}
                          · {b.customer?.name}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-md px-2.5 py-1 text-xs font-medium ${getStatusSurfaceClass(
                        b.status
                      )}`}
                    >
                      {b.status}
                    </span>
                  </button>
                ))}
              </div>

              {pendingProvidersList.length > 0 && (
                <div className="mt-4 flex items-center justify-between rounded-2xl bg-[#F2F7FF] px-4 py-3 text-xs">
                  <span className="text-[#2F3631]">
                    <span className="font-semibold">{pendingProvidersList.length}</span>{' '}
                    provider verification{pendingProvidersList.length === 1 ? '' : 's'} waiting for review
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setProviderStatusFilter('pending');
                      setActiveTab('providers');
                    }}
                    className="font-semibold text-[#125FD6] hover:underline"
                  >
                    Review now →
                  </button>
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {activeTab === 'bookings' && (
        <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
          <div className="mb-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#16191D]">
                All Platform Bookings ({bookings.length})
              </h2>
              <p className="text-xs text-[#616A64]">
                Filter by status, category, and area. Click any row to view its immutable history.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <CustomSelect
                variant="filter"
                ariaLabel="Filter by status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: 'all', label: 'All statuses' },
                  ...BOOKING_STATUSES.map((s) => ({ value: s, label: s })),
                ]}
              />

              <CustomSelect
                variant="filter"
                ariaLabel="Filter by category"
                value={categoryFilter}
                onChange={setCategoryFilter}
                options={[
                  { value: 'all', label: 'All categories' },
                  ...SERVICE_CATEGORIES.map((c) => ({ value: c, label: c })),
                ]}
              />

              <CustomSelect
                variant="filter"
                menuAlign="right"
                ariaLabel="Filter by area"
                value={areaFilter}
                onChange={setAreaFilter}
                options={[
                  { value: 'all', label: 'All areas' },
                  ...KARACHI_AREAS.map((a) => ({ value: a, label: a })),
                ]}
              />

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex h-10 items-center gap-1.5 rounded-full border border-[#D6E1F0] bg-white px-4 text-xs font-semibold text-[#16191D] hover:border-[#125FD6] hover:text-[#125FD6]"
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV
              </button>

              <button
                type="button"
                onClick={handleExportPdf}
                className="inline-flex h-10 items-center gap-1.5 rounded-full bg-[#16191D] px-4 text-xs font-semibold text-white hover:bg-[#125FD6]"
              >
                <FileText className="h-3.5 w-3.5" />
                Export PDF
              </button>

              {(statusFilter !== 'all' ||
                categoryFilter !== 'all' ||
                areaFilter !== 'all' ||
                search) && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter('all');
                    setCategoryFilter('all');
                    setAreaFilter('all');
                    setSearch('');
                  }}
                  className="text-xs font-medium text-[#125FD6] hover:underline px-2"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          {bookings.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#616A64]">
              No bookings match the selected filters.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left text-sm">
                <thead>
                  <tr className="border-b border-[#EEF1EF] text-xs font-medium text-[#6E7871]">
                    <th className="pb-3 pr-4">Tracking ID</th>
                    <th className="pb-3 pr-4">Service & Category</th>
                    <th className="pb-3 pr-4">Customer</th>
                    <th className="pb-3 pr-4">Provider</th>
                    <th className="pb-3 pr-4">Area & Slot</th>
                    <th className="pb-3 pr-4">Status</th>
                    <th className="pb-3 text-right">History</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F4F2]">
                  {bookings.map((b) => (
                    <tr key={b._id} className="hover:bg-[#FAFBF9]">
                      <td className="py-3.5 pr-4 font-mono text-xs font-semibold text-[#125FD6] tabular-nums">
                        {b.trackingNumber}
                      </td>
                      <td className="py-3.5 pr-4">
                        <p className="font-medium text-[#16191D]">{b.serviceTitle}</p>
                        <p className="text-xs text-[#6E7871]">{b.category}</p>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#16191D]">
                        {b.customer?.name}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#16191D]">
                        {b.provider?.name}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#525B55]">
                        <p className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-[#125FD6]" />
                          {b.area}
                        </p>
                        <p className="font-mono text-[11px] text-[#7A847D] tabular-nums">
                          {b.scheduledDate} · {b.scheduledTime}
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
                        <button
                          type="button"
                          onClick={() => setSelectedBooking(b)}
                          className="rounded-full border border-[#D6E1F0] px-3.5 py-1.5 text-xs font-medium text-[#16191D] hover:border-[#125FD6]"
                        >
                          Inspect ({b.statusHistory?.length || 1})
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {activeTab === 'providers' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#16191D]">
                Provider Verification Queue
              </h2>
              <p className="text-xs text-[#616A64]">
                Inspect uploaded CNIC and certificate documents before granting the Verified Badge.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {['all', 'pending', 'verified', 'rejected', 'unsubmitted'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setProviderStatusFilter(st)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium capitalize ${
                    providerStatusFilter === st
                      ? 'bg-[#16191D] text-white'
                      : 'border border-[#E4ECF6] bg-white text-[#5A635D]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {providers.length === 0 ? (
            <div className="rounded-[24px] border border-[#E4ECF6] bg-white p-12 text-center text-sm text-[#616A64]">
              No providers found for this verification filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5">
              {providers.map((p) => {
                const prof = p.providerProfile || {};
                const status = prof.verificationStatus || 'unsubmitted';
                const docs = prof.documents || [];
                const busy = reviewingId === p._id;
                return (
                  <article
                    key={p._id}
                    className="rounded-[24px] border border-[#E4ECF6] bg-white p-6"
                  >
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="flex items-start gap-4">
                        <UserAvatar
                          name={p.name}
                          avatarUrl={p.avatarUrl}
                          size="lg"
                        />
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-base font-semibold text-[#16191D]">
                              {p.name}
                            </h3>
                            <span
                              className={`rounded-md px-2 py-0.5 text-xs font-medium capitalize ${
                                status === 'verified'
                                  ? 'bg-[#E9F3EC] text-[#1F4A33]'
                                  : status === 'pending'
                                  ? 'bg-[#F8F1E1] text-[#7A5200]'
                                  : status === 'rejected'
                                  ? 'bg-[#FBEAEA] text-[#A62B2B]'
                                  : 'bg-[#F1F3F2] text-[#4F5852]'
                              }`}
                            >
                              {status}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[#616A64]">
                            {p.email} · {p.phone || 'No phone'} · CNIC:{' '}
                            <span className="font-mono">
                              {prof.cnicNumber || 'Not provided'}
                            </span>
                          </p>
                          <p className="mt-2 text-sm font-medium text-[#2A302C]">
                            {prof.headline || 'No headline submitted yet'}
                          </p>
                          {prof.bio && (
                            <p className="mt-1 text-xs text-[#5A635D] max-w-2xl">
                              {prof.bio}
                            </p>
                          )}
                          <p className="mt-2 text-xs text-[#6E7871]">
                            Categories: {(prof.categories || []).join(', ') || '—'} ·
                            Areas: {(prof.serviceAreas || []).join(', ') || '—'} ·{' '}
                            {prof.experienceYears || 0} yrs exp
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-col gap-2 sm:w-72 shrink-0">
                        {status !== 'verified' && (
                          <input
                            type="text"
                            value={rejectReasons[p._id] || ''}
                            onChange={(e) =>
                              setRejectReasons((prev) => ({
                                ...prev,
                                [p._id]: e.target.value,
                              }))
                            }
                            placeholder="Rejection reason (optional)"
                            className="h-9 rounded-xl border border-[#D6E1F0] px-3 text-xs focus:border-[#125FD6] focus:outline-none"
                          />
                        )}
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={busy || status === 'verified'}
                            onClick={() => handleReviewProvider(p._id, 'verify')}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[#125FD6] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0E4DB0] disabled:opacity-50"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {status === 'verified' ? 'Verified' : 'Verify'}
                          </button>
                          <button
                            type="button"
                            disabled={busy || status === 'rejected'}
                            onClick={() => handleReviewProvider(p._id, 'reject')}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[#E7C6C6] bg-white px-4 py-2 text-xs font-medium text-[#A62B2B] hover:bg-[#FBEAEA] disabled:opacity-50"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Documents Row */}
                    <div className="mt-4 border-t border-[#F0F3F1] pt-4">
                      <p className="mb-2 text-xs font-medium text-[#4F5852]">
                        Uploaded verification documents ({docs.length})
                      </p>
                      {docs.length === 0 ? (
                        <p className="text-xs text-[#7A847D]">
                          No documents attached yet.
                        </p>
                      ) : (
                        <div className="flex flex-wrap gap-2.5">
                          {docs.map((doc) => (
                            <button
                              key={doc._id || doc.url}
                              type="button"
                              onClick={() => setPreviewDoc(doc)}
                              className="inline-flex items-center gap-2 rounded-xl border border-[#D6E1F0] bg-[#F8FAF8] px-3.5 py-2 text-xs text-[#16191D] transition-colors hover:border-[#125FD6] hover:bg-white"
                            >
                              <Eye className="h-3.5 w-3.5 text-[#125FD6]" />
                              <span className="font-medium">{doc.title}</span>
                              <span className="text-[#7A847D]">
                                ({doc.docType} · {formatFileSize(doc.sizeBytes)})
                              </span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'users' && (
        <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6">
          <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="text-base font-semibold text-[#16191D]">
                Platform Users ({users.length})
              </h2>
              <p className="text-xs text-[#616A64]">
                Manage Customers, Providers, and Admin accounts.
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {['all', 'Customer', 'Provider', 'Admin'].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRoleFilter(r)}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium ${
                    roleFilter === r
                      ? 'bg-[#16191D] text-white'
                      : 'border border-[#E4ECF6] bg-white text-[#5A635D]'
                  }`}
                >
                  {r === 'all' ? 'All roles' : r}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead>
                <tr className="border-b border-[#EEF1EF] text-xs font-medium text-[#6E7871]">
                  <th className="pb-3 pr-4">User</th>
                  <th className="pb-3 pr-4">Role</th>
                  <th className="pb-3 pr-4">Area</th>
                  <th className="pb-3 pr-4">Joined</th>
                  <th className="pb-3 pr-4">Account</th>
                  <th className="pb-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F4F2]">
                {users.map((u) => {
                  const isSelf = String(u._id) === String(currentAdmin?._id);
                  const isProtectedAdmin = u.role === 'Admin' || isSelf;
                  return (
                    <tr key={u._id} className="hover:bg-[#FAFBF9]">
                      <td className="py-3.5 pr-4">
                        <button
                          type="button"
                          onClick={() => handleInspectUser(u)}
                          className="flex items-center gap-3 text-left group"
                        >
                          <UserAvatar
                            name={u.name}
                            avatarUrl={u.avatarUrl}
                            size="sm"
                            tone={u.role === 'Admin' ? 'charcoal' : 'soft'}
                          />
                          <div className="min-w-0">
                            <p className="font-medium text-[#16191D] group-hover:text-[#125FD6] transition-colors flex items-center gap-1.5">
                              <span className="truncate">{u.name}</span>
                              {isSelf && (
                                <span className="rounded bg-[#EAF2FF] px-1.5 py-0.5 text-[10px] font-semibold text-[#125FD6]">
                                  You
                                </span>
                              )}
                            </p>
                            <p className="font-mono text-xs text-[#6E7871] truncate">{u.email}</p>
                          </div>
                        </button>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#3F4742]">
                        {u.role}
                        {u.role === 'Provider' &&
                          u.providerProfile?.verificationStatus === 'verified' && (
                            <span className="ml-1.5 text-[#125FD6] font-medium">
                              · Verified
                            </span>
                          )}
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-[#525B55]">
                        {u.area || '—'}
                      </td>
                      <td className="py-3.5 pr-4 font-mono text-xs text-[#6E7871] tabular-nums">
                        {formatDateTime(u.createdAt)}
                      </td>
                      <td className="py-3.5 pr-4 text-xs">
                        <span
                          className={`font-medium ${
                            u.isActive ? 'text-[#24563B]' : 'text-[#A62B2B]'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Deactivated'}
                        </span>
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => handleInspectUser(u)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#D6E1F0] px-3 py-1 text-xs font-medium text-[#16191D] hover:border-[#125FD6] hover:text-[#125FD6]"
                          >
                            <Eye className="h-3 w-3" />
                            Profile
                          </button>
                          {isProtectedAdmin ? (
                            <span
                              title="Primary administrator cannot be deactivated"
                              className="inline-flex items-center gap-1 rounded-full border border-[#E4ECF6] bg-[#F6F9FD] px-3 py-1 text-[11px] font-medium text-[#616A64]"
                            >
                              <Lock className="h-3 w-3 text-[#125FD6]" />
                              Protected
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleToggleUser(u._id)}
                              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                u.isActive
                                  ? 'border-[#E7C6C6] text-[#A62B2B] hover:bg-[#FBEAEA]'
                                  : 'border-[#125FD6] text-[#125FD6] hover:bg-[#EAF2FF]'
                              }`}
                            >
                              {u.isActive ? 'Deactivate' : 'Reactivate'}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'services' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={handleCreateService}
            className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 space-y-4 lg:col-span-5 h-fit"
          >
            <div>
              <h2 className="text-base font-semibold text-[#16191D]">
                Add New Service
              </h2>
              <p className="text-xs text-[#616A64]">
                Publish a service to the public Home Page and customer booking catalog.
              </p>
            </div>

            <label className="block text-xs font-medium text-[#3F4742]">
              Service title
              <input
                type="text"
                required
                value={svcForm.title}
                onChange={(e) => setSvcForm((p) => ({ ...p, title: e.target.value }))}
                placeholder="e.g., AC Servicing & Inspection"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] px-3.5 text-sm focus:border-[#125FD6] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="block text-xs font-medium text-[#3F4742]">
                <span className="mb-1.5 block">Category</span>
                <CustomSelect
                  variant="field"
                  ariaLabel="Service category"
                  value={svcForm.category}
                  onChange={(val) => setSvcForm((p) => ({ ...p, category: val }))}
                  options={SERVICE_CATEGORIES}
                />
              </div>

              <label className="block text-xs font-medium text-[#3F4742]">
                Estimated duration
                <input
                  type="text"
                  value={svcForm.estimatedDuration}
                  onChange={(e) =>
                    setSvcForm((p) => ({ ...p, estimatedDuration: e.target.value }))
                  }
                  placeholder="1–2 hours"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] px-3.5 text-sm focus:border-[#125FD6] focus:outline-none"
                />
              </label>
            </div>

            <label className="block text-xs font-medium text-[#3F4742]">
              Service fee (PKR)
              <input
                type="number"
                min={0}
                step={100}
                value={svcForm.price}
                onChange={(e) =>
                  setSvcForm((p) => ({ ...p, price: Number(e.target.value) }))
                }
                placeholder="1500"
                className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] px-3.5 font-mono text-sm tabular-nums focus:border-[#125FD6] focus:outline-none"
              />
            </label>

            <label className="block text-xs font-medium text-[#3F4742]">
              Description
              <textarea
                rows={3}
                required
                value={svcForm.description}
                onChange={(e) => setSvcForm((p) => ({ ...p, description: e.target.value }))}
                placeholder="Describe what is included in this service..."
                className="mt-1.5 w-full rounded-xl border border-[#D6E1F0] p-3 text-sm focus:border-[#125FD6] focus:outline-none"
              />
            </label>

            <div>
              <p className="mb-2 text-xs font-medium text-[#3F4742]">Areas covered</p>
              <div className="flex flex-wrap gap-1.5">
                {KARACHI_AREAS.map((area) => {
                  const active = svcForm.areasCovered.includes(area);
                  return (
                    <button
                      key={area}
                      type="button"
                      onClick={() =>
                        setSvcForm((p) => ({
                          ...p,
                          areasCovered: active
                            ? p.areasCovered.filter((a) => a !== area)
                            : [...p.areasCovered, area],
                        }))
                      }
                      className={`rounded-full px-3 py-1 text-xs font-medium ${
                        active
                          ? 'bg-[#125FD6] text-white'
                          : 'border border-[#D6E1F0] bg-white text-[#4F5852]'
                      }`}
                    >
                      {area}
                    </button>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingService}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#125FD6] text-sm font-semibold text-white hover:bg-[#0E4DB0] disabled:opacity-60"
            >
              <Plus className="h-4 w-4" />
              {savingService ? 'Publishing...' : 'Publish service'}
            </button>
          </form>

          <section className="rounded-[24px] border border-[#E4ECF6] bg-white p-6 lg:col-span-7">
            <h2 className="text-base font-semibold text-[#16191D]">
              Published Services ({services.length})
            </h2>
            {services.length === 0 ? (
              <p className="py-12 text-center text-sm text-[#616A64]">
                No services added yet. Use the form to publish your first service.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-[#F0F3F1]">
                {services.map((svc) => (
                  <li
                    key={svc._id}
                    className="flex items-start justify-between gap-4 py-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#16191D]">{svc.title}</p>
                      <p className="text-xs text-[#6E7871]">
                        {svc.category} · {svc.estimatedDuration} ·{' '}
                        {(svc.areasCovered || []).join(', ')}
                      </p>
                      <p className="mt-1 text-xs text-[#525B55]">{svc.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteService(svc._id)}
                      aria-label={`Delete ${svc.title}`}
                      className="rounded-full border border-[#E7C6C6] p-2 text-[#A62B2B] hover:bg-[#FBEAEA] shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      <BookingTimelineModal
        booking={selectedBooking}
        userRole="Admin"
        onClose={() => setSelectedBooking(null)}
        onStatusUpdate={handleBookingStatusUpdate}
        updating={updatingBooking}
      />

      <DocumentPreviewModal doc={previewDoc} onClose={() => setPreviewDoc(null)} />

      <ProfileModal
        open={Boolean(inspectedUser)}
        onClose={() => {
          setInspectedUser(null);
          setInspectedStats(null);
        }}
        user={inspectedUser}
        readOnly
        stats={inspectedStats}
        isSelf={Boolean(inspectedUser && String(inspectedUser._id) === String(currentAdmin?._id))}
        onToggleActive={handleToggleUser}
        onPreviewDoc={(doc) => setPreviewDoc(doc)}
      />
    </DashboardShell>
  );
}

export default AdminDashboard;
