import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  CheckCheck,
  Home,
  LogOut,
  Mail,
  Menu,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';
import SahulatLogo from './SahulatLogo.jsx';
import UserAvatar from './UserAvatar.jsx';
import ProfileModal from './ProfileModal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { useNotifications } from '../context/NotificationContext.jsx';
import { formatRelativeTime } from '../utils/format.js';

export function DashboardShell({
  title,
  subtitle,
  navItems,
  activeTab,
  onTabChange,
  searchValue = '',
  onSearchChange,
  searchPlaceholder = 'Search bookings, tracking ID, area...',
  onNotificationSelect,
  children,
}) {
  const { user, setUser, logout } = useAuth();
  const {
    notifications,
    unreadCount,
    markRead,
    markAllRead,
    toast,
    dismissToast,
  } = useNotifications();
  const navigate = useNavigate();

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [otpInput, setOtpInput] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpMsg, setOtpMsg] = useState({ type: '', text: '' });
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const handleVerifyEmail = async (e) => {
    e.preventDefault();
    setOtpMsg({ type: '', text: '' });
    setOtpBusy(true);
    try {
      const res = await api.post('/api/auth/verify-email', { otp: otpInput.trim() });
      setUser(res.data.user);
      setOtpInput('');
    } catch (err) {
      setOtpMsg({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setOtpBusy(false);
    }
  };

  const handleResendOtp = async () => {
    setOtpMsg({ type: '', text: '' });
    setOtpBusy(true);
    try {
      const res = await api.post('/api/auth/resend-verification');
      setOtpMsg({ type: 'info', text: res.data.message });
    } catch (err) {
      setOtpMsg({ type: 'error', text: getErrorMessage(err) });
    } finally {
      setOtpBusy(false);
    }
  };

  const firstName = (user?.name || 'User').split(' ')[0];
  const isVerifiedProvider =
    user?.role === 'Provider' &&
    user?.providerProfile?.verificationStatus === 'verified';

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#F6F9FD] text-[#16191D]">
      <div className="mx-auto flex max-w-[1440px] gap-4 px-3.5 py-4 sm:gap-5 sm:px-6 sm:py-5 lg:gap-7 lg:px-8 lg:py-7">
        {/* Desktop Floating Left Icon Rail — inspired directly by attached Figma */}
        <aside
          aria-label="Workspace navigation"
          className="hidden lg:flex w-[72px] shrink-0 flex-col items-center justify-between py-1"
        >
          <div className="flex flex-col items-center gap-7">
            <Link
              to="/"
              title="Sahulat Home"
              className="flex h-12 w-12 items-center justify-center rounded-full transition-transform duration-150 hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#125FD6]"
            >
              <SahulatLogo showWordmark={false} size={36} />
            </Link>

            <nav className="flex flex-col items-center gap-2 rounded-[36px] border border-[#E4ECF6] bg-white p-2 shadow-[0_2px_12px_rgba(24,26,25,0.03)]">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    title={item.label}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex h-11 w-11 items-center justify-center rounded-full transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#125FD6] ${
                      active
                        ? 'bg-[#16191D] text-white'
                        : 'text-[#5A635D] hover:bg-[#F2F5F3] hover:text-[#16191D]'
                    }`}
                  >
                    <Icon className="h-[19px] w-[19px]" strokeWidth={1.8} />
                    {item.badge > 0 && (
                      <span
                        className={`absolute -right-0.5 -top-0.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-semibold tabular-nums ${
                          active
                            ? 'bg-[#125FD6] text-white'
                            : 'bg-[#16191D] text-white'
                        }`}
                      >
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}

              <div className="my-2 h-px w-7 bg-[#E4ECF6]" />

              <Link
                to="/"
                title="Public Home"
                aria-label="Public Home"
                className="flex h-11 w-11 items-center justify-center rounded-full text-[#5A635D] transition-colors hover:bg-[#F2F5F3] hover:text-[#16191D]"
              >
                <Home className="h-[19px] w-[19px]" strokeWidth={1.8} />
              </Link>
            </nav>
          </div>

          <div className="mt-8 flex flex-col items-center gap-4">
            <button
              type="button"
              onClick={handleLogout}
              title="Sign out"
              aria-label="Sign out"
              className="flex h-11 w-11 items-center justify-center rounded-full text-[#5A635D] transition-colors hover:bg-white hover:text-[#A62B2B] border border-transparent hover:border-[#E4ECF6]"
            >
              <LogOut className="h-[19px] w-[19px]" strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              title={`${user?.name} (${user?.role}) — Open profile`}
              aria-label="Open my profile"
              className="rounded-full ring-2 ring-white transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-[#125FD6]"
            >
              <UserAvatar name={user?.name} avatarUrl={user?.avatarUrl} size="md" />
            </button>
          </div>
        </aside>

        {/* Main Content Viewport */}
        <div className="min-w-0 flex-1">
          {/* Top Header */}
          <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setMobileMenuOpen(true)}
                    aria-label="Open navigation menu"
                    className="flex h-10 w-10 items-center justify-center rounded-full border border-[#E4ECF6] bg-white text-[#16191D] lg:hidden"
                  >
                    <Menu className="h-5 w-5" />
                  </button>
                  <h1 className="font-display text-[22px] font-bold tracking-tight text-[#16191D] sm:text-[30px] leading-tight">
                    {title || `Hello, ${firstName}!`}
                  </h1>
                </div>
                <p className="mt-1 text-sm text-[#616A64] flex flex-wrap items-center gap-2">
                  <span>{subtitle}</span>
                  {isVerifiedProvider && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-[#125FD6]">
                      <span aria-hidden="true">·</span>
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verified Provider
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {typeof onSearchChange === 'function' && (
                <div className="relative flex flex-1 items-center md:w-[300px] lg:w-[340px]">
                  <input
                    type="search"
                    value={searchValue}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder={searchPlaceholder}
                    className="h-12 w-full rounded-full border border-[#E4ECF6] bg-white pl-5 pr-13 text-sm text-[#16191D] placeholder:text-[#868F89] focus:border-[#125FD6] focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-1.5 flex h-9 w-9 items-center justify-center rounded-full bg-[#16191D] text-white">
                    <Search className="h-4 w-4" />
                  </span>
                </div>
              )}

              <button
                type="button"
                onClick={() => setNotifOpen(true)}
                aria-label={`Notifications (${unreadCount} unread)`}
                className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-[#E4ECF6] bg-white text-[#16191D] transition-colors hover:bg-[#F2F5F3]"
              >
                <Bell className="h-[19px] w-[19px]" strokeWidth={1.8} />
                {unreadCount > 0 && (
                  <span className="absolute right-2 top-2 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#D14343] px-1 text-[10px] font-semibold text-white tabular-nums">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                title="View & edit my profile"
                aria-label="View and edit my profile"
                className="flex h-11 sm:h-12 shrink-0 items-center gap-2 rounded-full border border-[#E4ECF6] bg-white p-1 sm:p-1.5 sm:pr-3.5 text-left transition-colors hover:border-[#125FD6]/50 hover:bg-[#F7FAFF]"
              >
                <UserAvatar name={user?.name} avatarUrl={user?.avatarUrl} size="sm" />
                <span className="hidden sm:block leading-tight">
                  <span className="block max-w-[110px] truncate text-xs font-semibold text-[#16191D]">
                    {firstName}
                  </span>
                  <span className="block text-[10px] text-[#616A64]">Profile</span>
                </span>
              </button>
            </div>
          </header>

          {/* Horizontal Tab Bar (labeled pills for effortless discoverability across desktop & tablet) */}
          <div className="no-scrollbar mb-5 sm:mb-6 -mx-3.5 px-3.5 sm:mx-0 sm:px-0 flex items-center gap-1.5 overflow-x-auto pb-1">
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`inline-flex items-center gap-2 whitespace-nowrap shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors duration-150 ${
                    active
                      ? 'bg-[#16191D] text-white'
                      : 'border border-[#E4ECF6] bg-white text-[#525B55] hover:text-[#16191D]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge > 0 && (
                    <span
                      className={`text-xs font-semibold tabular-nums ${
                        active ? 'text-[#CBE0D2]' : 'text-[#125FD6]'
                      }`}
                    >
                      ({item.badge})
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Optional Email Verification OTP Banner for newly registered accounts */}
          {user && user.isEmailVerified === false && !bannerDismissed && (
            <div className="mb-5 flex flex-col gap-3 rounded-[20px] border border-[#D6E3F5] bg-white px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex items-start gap-3">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAF2FF] text-[#125FD6]">
                  <Mail className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold text-[#16191D]">
                    Verify your email ({user.email})
                  </p>
                  <p className="text-xs text-[#616A64]">
                    Enter the 6-digit code sent via Nodemailer to confirm your inbox.
                  </p>
                  {otpMsg.text && (
                    <p
                      className={`mt-1 text-[11px] font-medium ${
                        otpMsg.type === 'error' ? 'text-[#A62B2B]' : 'text-[#125FD6]'
                      }`}
                    >
                      {otpMsg.text}
                    </p>
                  )}
                </div>
              </div>
              <form onSubmit={handleVerifyEmail} className="flex flex-wrap items-center gap-2 shrink-0">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6-digit OTP"
                  className="h-9 w-30 rounded-full border border-[#D6E1F0] bg-[#F8FAF8] px-3.5 text-center font-mono text-xs tracking-widest focus:border-[#125FD6] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={otpBusy || otpInput.length !== 6}
                  className="h-9 rounded-full bg-[#125FD6] px-4 text-xs font-semibold text-white hover:bg-[#0E4DB0] disabled:opacity-50"
                >
                  Verify
                </button>
                <button
                  type="button"
                  disabled={otpBusy}
                  onClick={handleResendOtp}
                  className="h-9 rounded-full border border-[#D6E1F0] px-3.5 text-xs font-medium text-[#3F4742] hover:border-[#125FD6]"
                >
                  Resend
                </button>
                <button
                  type="button"
                  onClick={() => setBannerDismissed(true)}
                  aria-label="Dismiss verification reminder"
                  className="ml-1 text-[#7E8781] hover:text-[#16191D]"
                >
                  <X className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}

          <main>{children}</main>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/30"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 flex w-72 flex-col justify-between bg-white p-6 shadow-xl">
            <div>
              <div className="mb-6 flex items-center justify-between">
                <SahulatLogo size={30} />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close menu"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F2F5F3]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  setProfileOpen(true);
                }}
                className="mb-6 flex w-full items-center gap-3 border-b border-[#E4ECF6] pb-4 text-left hover:opacity-85"
              >
                <UserAvatar name={user?.name} avatarUrl={user?.avatarUrl} size="md" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#16191D]">{user?.name}</p>
                  <p className="truncate text-xs text-[#616A64]">
                    {user?.role} · {user?.area}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-[#125FD6]">
                    Edit profile & photo
                  </p>
                </div>
              </button>
              <nav className="flex flex-col gap-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onTabChange(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                        active
                          ? 'bg-[#16191D] text-white'
                          : 'text-[#4B554E] hover:bg-[#F2F5F3]'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        <Icon className="h-4 w-4" />
                        {item.label}
                      </span>
                      {item.badge > 0 && (
                        <span className="text-xs font-semibold tabular-nums">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
                <Link
                  to="/"
                  onClick={() => setMobileMenuOpen(false)}
                  className="mt-2 flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium text-[#4B554E] hover:bg-[#F2F5F3]"
                >
                  <Home className="h-4 w-4" />
                  Public Home
                </Link>
              </nav>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="flex items-center gap-3 rounded-xl border border-[#E4ECF6] px-3.5 py-2.5 text-sm font-medium text-[#A62B2B] hover:bg-[#FBEAEA]"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      )}

      {/* Notifications Slide-Over Drawer */}
      {notifOpen && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-black/25"
            onClick={() => setNotifOpen(false)}
          />
          <aside
            aria-label="Notifications drawer"
            className="relative z-10 flex h-full w-full max-w-md flex-col border-l border-[#E4ECF6] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E4ECF6] px-6 py-5">
              <div>
                <h2 className="text-lg font-semibold text-[#16191D]">Notifications</h2>
                <p className="text-xs text-[#616A64] tabular-nums">
                  {unreadCount} unread
                </p>
              </div>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#E4ECF6] px-3 py-1.5 text-xs font-medium text-[#125FD6] hover:bg-[#EEF4FF]"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifOpen(false)}
                  aria-label="Close notifications"
                  className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-[#F2F5F3]"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[#EEF1EF]">
              {notifications.length === 0 ? (
                <div className="px-6 py-16 text-center">
                  <Bell className="mx-auto h-8 w-8 text-[#B5BEB8]" />
                  <p className="mt-3 text-sm font-medium text-[#16191D]">
                    All caught up
                  </p>
                  <p className="mt-1 text-xs text-[#616A64]">
                    Live booking alerts and verification updates appear here.
                  </p>
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n._id}
                    type="button"
                    onClick={() => {
                      if (!n.isRead) markRead(n._id);
                      if (onNotificationSelect) {
                        onNotificationSelect(n);
                        setNotifOpen(false);
                      }
                    }}
                    className={`w-full px-6 py-4 text-left transition-colors hover:bg-[#F7F9F8] ${
                      n.isRead ? 'bg-white' : 'bg-[#F0F6FF]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold text-[#16191D]">
                        {n.title}
                      </p>
                      <span className="shrink-0 text-[11px] text-[#78827B] tabular-nums">
                        {formatRelativeTime(n.createdAt)}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#525B55]">
                      {n.message}
                    </p>
                    <div className="mt-2 flex items-center gap-2 text-[11px] text-[#6E7871]">
                      {n.trackingNumber && (
                        <span className="font-mono font-medium text-[#125FD6]">
                          {n.trackingNumber}
                        </span>
                      )}
                      {!n.isRead && (
                        <>
                          {n.trackingNumber && <span aria-hidden="true">·</span>}
                          <span className="font-medium text-[#125FD6]">Unread</span>
                        </>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Subtle Floating Live Toast Alert */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:bottom-5 sm:right-5 z-50 flex sm:max-w-sm items-start gap-3 rounded-2xl border border-[#D6E3F5] bg-white p-4 shadow-[0_10px_30px_rgba(24,26,25,0.12)]"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#E9F2EC] text-[#125FD6]">
            <Bell className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[#16191D]">{toast.title}</p>
            <p className="mt-0.5 text-xs text-[#5A635D] leading-relaxed">
              {toast.message}
            </p>
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="text-[#7E8781] hover:text-[#16191D]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
      <ProfileModal
        open={profileOpen}
        onClose={() => setProfileOpen(false)}
        user={user}
        onUpdated={(updatedUser) => setUser(updatedUser)}
      />
    </div>
  );
}

export default DashboardShell;
