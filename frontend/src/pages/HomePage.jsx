import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  Clock,
  Compass,
  Droplets,
  Flame,
  Globe,
  GraduationCap,
  HeartPulse,
  Home,
  Lock,
  Mail,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Stethoscope,
  User,
  Wind,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import SahulatLogo from '../components/SahulatLogo.jsx';
import CustomSelect from '../components/CustomSelect.jsx';
import UserAvatar from '../components/UserAvatar.jsx';
import {
  KARACHI_AREAS,
  SERVICE_CATEGORIES,
  formatDateTime,
  getStatusSurfaceClass,
} from '../utils/format.js';

const ICON_MAP = {
  wind: Wind,
  droplets: Droplets,
  zap: Zap,
  sparkles: Sparkles,
  stethoscope: Stethoscope,
  'heart-pulse': HeartPulse,
  'book-open': BookOpen,
  'graduation-cap': GraduationCap,
  wrench: Wrench,
};

const MAP_PINS = [
  { area: 'North Nazimabad', x: 24, y: 24, size: 'sm', color: '#E8F2FF', stroke: '#125FD6', delay: 0.05 },
  { area: 'Gulshan-e-Iqbal', x: 52, y: 50, size: 'lg', color: '#E8F2FF', stroke: '#125FD6', delay: 0.14 },
  { area: 'PECHS', x: 76, y: 20, size: 'md', color: '#FFF3E8', stroke: '#F28C38', delay: 0.22 },
  { area: 'Clifton', x: 22, y: 72, size: 'sm', color: '#E9F6F2', stroke: '#14846B', delay: 0.28 },
  { area: 'DHA', x: 74, y: 74, size: 'md', color: '#EEF0FF', stroke: '#4A5AE8', delay: 0.34 },
];

const FAQ_ITEMS = [
  {
    q: 'What is Sahulat?',
    a: 'Sahulat is a Pakistani everyday services platform where households book and track verified home services, health appointments, tutoring, and repairs in real time.',
  },
  {
    q: 'How do I book a verified provider?',
    a: 'Create a Customer account, pick any published service, choose an admin-verified provider in your Karachi area, select your date and time slot, and confirm your request to receive a sequential SH-2026-XXXX tracking ID.',
  },
  {
    q: 'How are providers verified?',
    a: 'Service providers upload their CNIC and relevant trade, medical, or academic certificates during onboarding. Administrators inspect the documents and approve or reject verification before granting the Verified Badge.',
  },
  {
    q: 'Can booking status history be edited?',
    a: 'No. Every status transition (Requested → Accepted → On the way → In Progress → Completed or Cancelled) is appended to an immutable audit trail with actor role, note, and timestamp. Edit and delete requests are blocked on the server.',
  },
];

const EASE_SMOOTH = [0.16, 1, 0.3, 1];

const AREA_OPTIONS = [
  { value: 'all', label: 'All Karachi Areas' },
  ...KARACHI_AREAS.map((a) => ({ value: a, label: a })),
];

const CATEGORY_OPTIONS = [
  { value: 'all', label: 'All Categories' },
  ...SERVICE_CATEGORIES.map((c) => ({ value: c, label: c })),
];

function getDashboardRoute(role) {
  if (role === 'Admin') return '/admin';
  if (role === 'Provider') return '/provider';
  return '/customer';
}

export function HomePage() {
  const { user, isAuthenticated } = useAuth();
  const navigate = useNavigate();

  const [services, setServices] = useState([]);
  const [providers, setProviders] = useState([]);
  const [loading, setLoading] = useState(true);

  const [selectedArea, setSelectedArea] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');

  const [trackInput, setTrackInput] = useState('');
  const [trackResult, setTrackResult] = useState(null);
  const [trackError, setTrackError] = useState('');
  const [trackingBusy, setTrackingBusy] = useState(false);

  const [openFaq, setOpenFaq] = useState(0);
  const [questionEmail, setQuestionEmail] = useState('');
  const [emailSubmitted, setEmailSubmitted] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadPublic() {
      try {
        const [svcRes, provRes] = await Promise.all([
          api.get('/api/services'),
          api.get('/api/services/providers'),
        ]);
        if (!active) return;
        setServices(svcRes.data.services || []);
        setProviders(provRes.data.providers || []);
      } catch {
        // Keep clean empty state
      } finally {
        if (active) setLoading(false);
      }
    }
    loadPublic();
    return () => {
      active = false;
    };
  }, []);

  const filteredServices = useMemo(() => {
    return services.filter((svc) => {
      if (selectedCategory !== 'all' && svc.category !== selectedCategory) return false;
      if (
        selectedArea !== 'all' &&
        !(svc.areasCovered || []).includes(selectedArea)
      ) {
        return false;
      }
      return true;
    });
  }, [services, selectedCategory, selectedArea]);

  const handleTrack = async (e) => {
    e.preventDefault();
    const code = trackInput.trim().toUpperCase();
    if (!code) return;
    setTrackingBusy(true);
    setTrackError('');
    try {
      const res = await api.get(`/api/bookings/track/${encodeURIComponent(code)}`);
      setTrackResult(res.data.tracking);
    } catch (err) {
      setTrackResult(null);
      setTrackError(getErrorMessage(err, 'No booking found for that tracking code.'));
    } finally {
      setTrackingBusy(false);
    }
  };

  const handleBookClick = (service) => {
    if (isAuthenticated && user?.role === 'Customer') {
      navigate('/customer', {
        state: { tab: 'book', preselectServiceId: service?._id },
      });
    } else if (isAuthenticated) {
      navigate(getDashboardRoute(user.role));
    } else {
      navigate('/register', { state: { defaultRole: 'Customer' } });
    }
  };

  const handleFaqEmail = (e) => {
    e.preventDefault();
    if (!questionEmail.trim()) return;
    setEmailSubmitted(true);
    setQuestionEmail('');
  };

  const scrollToCatalog = () => {
    const el = document.getElementById('catalog');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#FFFFFF] text-[#16191D]">
      {/* Slim Top Hook & FOMO Ribbon */}
      <div className="bg-[#16191D] px-3 py-2 text-center text-[11px] font-medium text-white sm:text-xs">
        <div className="mx-auto flex max-w-[1220px] flex-wrap items-center justify-center gap-x-2.5 gap-y-1">
          <span className="inline-flex items-center gap-1.5 text-[#93C5FD] font-semibold">
            <Flame className="h-3.5 w-3.5 text-[#F59E0B] shrink-0" />
            Same-day slots fill fast
          </span>
          <span className="hidden sm:inline text-white/30">·</span>
          <span className="text-white/90">
            New customers start with <strong className="font-mono text-white">PKR 5,000</strong> Sahulat Wallet
          </span>
          {!isAuthenticated && (
            <Link
              to="/register"
              className="inline-flex items-center gap-1 font-semibold text-[#93C5FD] underline decoration-[#93C5FD]/50 underline-offset-2 hover:text-white"
            >
              Claim now
              <ArrowRight className="h-3 w-3" />
            </Link>
          )}
        </div>
      </div>

      {/* 1. Top Navigation Bar */}
      <motion.header
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: EASE_SMOOTH }}
        className="sticky top-0 z-40 border-b border-[#EDF1F7] bg-white/95 backdrop-blur-md"
      >
        <div className="mx-auto flex h-16 sm:h-20 max-w-[1220px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <SahulatLogo size={28} />
          </Link>

          <nav className="hidden md:flex items-center gap-8 text-[14px] font-medium text-[#646E7D]">
            <a
              href="#home"
              className="text-[#16191D] font-semibold transition-colors hover:text-[#125FD6] whitespace-nowrap shrink-0"
            >
              Home
            </a>
            <a
              href="#benefits"
              className="transition-colors hover:text-[#125FD6] whitespace-nowrap shrink-0"
            >
              Benefits
            </a>
            <a
              href="#areas"
              className="transition-colors hover:text-[#125FD6] whitespace-nowrap shrink-0"
            >
              Services
            </a>
            <a
              href="#providers"
              className="transition-colors hover:text-[#125FD6] whitespace-nowrap shrink-0"
            >
              Providers
            </a>
            <a
              href="#faq"
              className="transition-colors hover:text-[#125FD6] whitespace-nowrap shrink-0"
            >
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {isAuthenticated ? (
              <Link
                to={getDashboardRoute(user.role)}
                className="rounded-full bg-[#16191D] px-4 sm:px-6 py-2 sm:py-2.5 text-xs font-semibold text-white transition-all hover:bg-[#125FD6] active:scale-95 whitespace-nowrap shrink-0"
              >
                Dashboard
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-full border border-[#DCE5F2] bg-white px-4 py-2 text-xs font-semibold text-[#16191D] transition-colors hover:border-[#125FD6] hover:text-[#125FD6] whitespace-nowrap shrink-0"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-[#125FD6] px-5 py-2.5 text-xs font-semibold text-white shadow-[0_8px_20px_rgba(18,95,214,0.22)] transition-all hover:bg-[#0E4DB0] active:scale-95 whitespace-nowrap shrink-0"
                >
                  Book Now
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </>
            )}
            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileNavOpen}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-[#E4ECF6] bg-white text-[#16191D] md:hidden"
            >
              {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <AnimatePresence>
          {mobileNavOpen && (
            <motion.nav
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: EASE_SMOOTH }}
              className="overflow-hidden border-t border-[#EDF1F7] bg-white md:hidden"
            >
              <div className="flex flex-col gap-1 px-4 py-3 text-sm font-medium text-[#3C4654]">
                {[
                  { href: '#home', label: 'Home' },
                  { href: '#benefits', label: 'Benefits' },
                  { href: '#areas', label: 'Services' },
                  { href: '#providers', label: 'Verified Providers' },
                  { href: '#track', label: 'Track Booking' },
                  { href: '#faq', label: 'FAQ' },
                ].map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileNavOpen(false)}
                    className="rounded-xl px-3 py-2.5 transition-colors hover:bg-[#F3F7FD] hover:text-[#125FD6]"
                  >
                    {link.label}
                  </a>
                ))}
                {!isAuthenticated && (
                  <Link
                    to="/register"
                    onClick={() => setMobileNavOpen(false)}
                    className="mt-2 inline-flex items-center justify-center gap-2 rounded-full bg-[#125FD6] px-5 py-3 text-xs font-semibold text-white"
                  >
                    Claim PKR 5,000 Wallet & Book
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                )}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </motion.header>

      {/* 2. Hero Section with video-style staggered entrance, drawn doodle strokes & floating phone */}
      <section id="home" className="hero-mesh-bg relative overflow-hidden">
        <svg
          className="pointer-events-none absolute -right-24 top-10 h-[520px] w-[520px] opacity-40"
          viewBox="0 0 400 400"
          fill="none"
          aria-hidden="true"
        >
          <motion.path
            d="M40 200C40 110 120 40 220 55C320 70 375 160 345 250C315 340 200 385 110 330"
            stroke="#DCE8FA"
            strokeWidth="1.5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.4, ease: EASE_SMOOTH }}
          />
          <motion.path
            d="M80 210C80 140 140 85 215 95C290 105 330 175 310 240"
            stroke="#E7EFFC"
            strokeWidth="1.2"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 1.2, delay: 0.2, ease: EASE_SMOOTH }}
          />
        </svg>

        <div className="mx-auto grid max-w-[1220px] grid-cols-1 items-center gap-12 px-4 py-14 sm:px-6 lg:grid-cols-12 lg:px-8 lg:py-20">
          {/* Left Hero Copy */}
          <div className="relative z-10 lg:col-span-6">
            <div className="relative inline-block">
              {/* Hand-drawn Cobalt Blue sparkle strokes drawing in */}
              <svg
                className="pointer-events-none hidden sm:block absolute -right-10 -top-6 h-12 w-12"
                viewBox="0 0 56 56"
                fill="none"
                aria-hidden="true"
              >
                <motion.path
                  d="M12 40C16 28 22 18 32 10"
                  stroke="#125FD6"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.55, delay: 0.35, ease: EASE_SMOOTH }}
                />
                <motion.path
                  d="M24 44C32 38 40 34 49 32"
                  stroke="#125FD6"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.5, delay: 0.48, ease: EASE_SMOOTH }}
                />
                <motion.path
                  d="M20 26C26 22 34 18 44 17"
                  stroke="#4B8DF2"
                  strokeWidth="2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 0.45, delay: 0.58, ease: EASE_SMOOTH }}
                />
              </svg>
              <motion.h1
                initial={{ opacity: 0, y: 24 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.65, ease: EASE_SMOOTH }}
                className="font-display max-w-xl text-[34px] font-extrabold leading-[1.06] tracking-[-0.03em] text-[#16191D] sm:text-[50px] lg:text-[60px] [text-wrap:balance]"
              >
                Stop Waiting Around.{' '}
                <span className="text-[#125FD6]">Book Verified Help</span> Today!
              </motion.h1>
            </div>

            <motion.p
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.14, ease: EASE_SMOOTH }}
              className="mt-5 max-w-md text-[15px] leading-[1.7] text-[#5B6678] sm:text-[16px]"
            >
              Lock in CNIC-verified AC technicians, home nurses, tutors, and electricians
              in under 60 seconds — with live Socket.IO tracking, zero double-booking, and
              instant QR receipts.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.24, ease: EASE_SMOOTH }}
              className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-3.5"
            >
              <motion.button
                type="button"
                whileHover={{ y: -2, scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                onClick={() => handleBookClick(null)}
                className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full bg-[#16191D] px-8 py-3.5 text-sm font-semibold text-white shadow-[0_14px_30px_rgba(22,25,29,0.18)] transition-colors hover:bg-[#125FD6] whitespace-nowrap shrink-0"
              >
                Book Verified Pro Now
                <ArrowRight className="h-4 w-4" />
              </motion.button>
              <motion.a
                href="#track"
                whileHover={{ y: -2 }}
                whileTap={{ scale: 0.98 }}
                className="inline-flex w-full sm:w-auto items-center justify-center rounded-full border border-[#D8E1EE] bg-white px-7 py-3.5 text-sm font-semibold text-[#16191D] transition-colors hover:border-[#125FD6] hover:text-[#125FD6] whitespace-nowrap shrink-0"
              >
                Track Booking
              </motion.a>
            </motion.div>
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.5, delay: 0.36 }}
              className="mt-4 flex items-start sm:items-center gap-2 text-xs text-[#526074]"
            >
              <Clock className="mt-0.5 sm:mt-0 h-3.5 w-3.5 text-[#125FD6] shrink-0" />
              <span>
                Peak evening slots fill fast — pay safely from your{' '}
                <strong className="font-mono font-semibold text-[#16191D]">PKR 5,000</strong>{' '}
                starter Sahulat Wallet with double-charge protection.
              </span>
            </motion.p>
          </div>

          {/* Right Tilted Smartphone Showcase with smooth slide-in + ambient float */}
          <motion.div
            initial={{ opacity: 0, y: 42, x: 18, rotate: -6 }}
            animate={{ opacity: 1, y: 0, x: 0, rotate: -2 }}
            transition={{ duration: 0.85, delay: 0.18, ease: EASE_SMOOTH }}
            className="relative z-10 flex justify-center lg:col-span-6 lg:justify-end"
          >
            <motion.div
              animate={{ y: [0, -9, 0] }}
              transition={{ duration: 5.2, repeat: Infinity, ease: 'easeInOut' }}
              whileHover={{ rotate: 2, scale: 1.015 }}
              className="relative w-full max-w-[290px] sm:max-w-[322px]"
            >
              <div
                aria-hidden="true"
                className="absolute -inset-6 rounded-[52px] bg-gradient-to-tr from-[#DCE9FC] via-[#EEF4FF] to-[#FFF4E8] opacity-80 blur-2xl"
              />

              <div className="relative w-full rounded-[42px] border-[7px] sm:border-[8px] border-[#16191D] bg-[#FFFFFF] p-3.5 sm:p-4 shadow-[0_28px_70px_rgba(18,52,110,0.18)]">
                <div className="mx-auto mb-3.5 h-5 w-28 rounded-full bg-[#16191D]" />

                <div className="flex items-center justify-between text-[11px] text-[#6C7686]">
                  <span className="font-mono font-semibold text-[#125FD6]">
                    Karachi
                  </span>
                  <span className="inline-flex items-center gap-1 font-medium text-[#16191D]">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#125FD6]" />
                    Verified Only
                  </span>
                </div>

                <h2 className="mt-3 text-[21px] font-bold leading-snug tracking-tight text-[#16191D]">
                  Book Your Next
                  <br />
                  Home Service.
                </h2>

                <div className="mt-4 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#16191D]">Categories</span>
                  <a href="#areas" className="text-[#125FD6] font-medium">
                    Explore
                  </a>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.45, duration: 0.45, ease: EASE_SMOOTH }}
                    className="rounded-2xl border border-[#EAF0F8] bg-[#F5F9FF] p-3"
                  >
                    <div className="flex h-16 items-center justify-center rounded-xl bg-gradient-to-br from-[#125FD6] to-[#4A90F2] text-white">
                      <Wrench className="h-6 w-6" />
                    </div>
                    <p className="mt-2 text-xs font-semibold text-[#16191D] truncate">
                      Home & Repairs
                    </p>
                    <p className="text-[10px] text-[#6C7686]">AC, Plumbing, UPS</p>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.56, duration: 0.45, ease: EASE_SMOOTH }}
                    className="rounded-2xl border border-[#F5ECE2] bg-[#FFF8F1] p-3"
                  >
                    <div className="flex h-16 items-center justify-center rounded-xl bg-gradient-to-br from-[#F28C38] to-[#F7B267] text-white">
                      <Stethoscope className="h-6 w-6" />
                    </div>
                    <p className="mt-2 text-xs font-semibold text-[#16191D] truncate">
                      Health & Tutoring
                    </p>
                    <p className="text-[10px] text-[#6C7686]">Doctors & Tutors</p>
                  </motion.div>
                </div>

                <div className="mt-4 flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-[#16191D]">Live Tracking</span>
                  <span className="font-mono text-[10px] text-[#6C7686]">
                    SH-2026-XXXX
                  </span>
                </div>
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.68, duration: 0.45, ease: EASE_SMOOTH }}
                  className="mt-2 flex items-center justify-between rounded-2xl border border-[#E8EEF6] bg-[#FAFBFD] px-3 py-2.5"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#E8F1FF] text-[#125FD6]">
                      <Clock className="h-4 w-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#16191D]">
                        Real-Time Lifecycle
                      </p>
                      <p className="truncate text-[10px] text-[#6C7686]">
                        Socket.IO + Auto Sync
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full bg-[#125FD6] px-2.5 py-1 text-[10px] font-semibold text-white shrink-0">
                    Live
                  </span>
                </motion.div>

                <div className="mt-4 flex items-center justify-around border-t border-[#F0F3F8] pt-3 text-[#8E98A8]">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#125FD6] text-white">
                    <Home className="h-4 w-4" />
                  </span>
                  <Compass className="h-4 w-4" />
                  <Bell className="h-4 w-4" />
                  <User className="h-4 w-4" />
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* 3. Full-Width Cobalt Blue Stats Band */}
      <section className="bg-[#125FD6] text-white">
        <div className="mx-auto grid max-w-[1220px] grid-cols-2 gap-8 px-4 py-9 sm:px-6 md:grid-cols-4 lg:px-8">
          {[
            { value: String(services.length), l1: 'Published', l2: 'Services' },
            { value: String(providers.length), l1: 'Verified', l2: 'Providers' },
            { value: '8', l1: 'Karachi', l2: 'Service Areas' },
            { value: '100%', l1: 'Immutable', l2: 'Status History' },
          ].map((stat, i) => (
            <motion.div
              key={stat.l2}
              initial={{ opacity: 0, y: 18 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.45, delay: i * 0.08, ease: EASE_SMOOTH }}
              className="flex items-center gap-3.5"
            >
              <span className="text-[36px] font-medium tracking-tight tabular-nums sm:text-[42px]">
                {stat.value}
              </span>
              <span className="text-xs leading-tight text-blue-100">
                {stat.l1}
                <br />
                {stat.l2}
              </span>
            </motion.div>
          ))}
        </div>
      </section>

      {/* 4. Value Strip: "That The Way To Book!" */}
      <section id="benefits" className="mx-auto max-w-[1220px] px-4 py-20 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, ease: EASE_SMOOTH }}
            className="lg:col-span-3"
          >
            <div className="relative inline-block">
              <svg
                className="pointer-events-none absolute -left-5 -top-4 h-6 w-6"
                viewBox="0 0 28 28"
                fill="none"
                aria-hidden="true"
              >
                <motion.path
                  d="M10 18L4 12"
                  stroke="#125FD6"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.2 }}
                />
                <motion.path
                  d="M15 11L13 3"
                  stroke="#125FD6"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.3 }}
                />
                <motion.path
                  d="M8 22L2 22"
                  stroke="#4B8DF2"
                  strokeWidth="2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.38 }}
                />
              </svg>
              <h2 className="text-[28px] font-bold leading-tight tracking-tight text-[#16191D]">
                That The Way
                <br />
                To Book!
              </h2>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-[#687282]">
              Try a variety of benefits built into every Sahulat booking.
            </p>
          </motion.div>

          <div className="grid grid-cols-1 gap-8 sm:grid-cols-3 lg:col-span-9">
            {[
              {
                icon: Globe,
                bg: 'bg-[#E8F2FF] text-[#125FD6]',
                title: 'Lot Of Choices',
                body: 'Home services, health visits, tutoring, and repairs across 8 Karachi neighbourhoods.',
              },
              {
                icon: ShieldCheck,
                bg: 'bg-[#FFF2E6] text-[#E67A22]',
                title: 'Verified Providers',
                body: 'Every provider uploads CNIC and certificates reviewed by admins before earning a Verified Badge.',
              },
              {
                icon: Lock,
                bg: 'bg-[#125FD6] text-white',
                title: 'Easy Booking',
                body: 'Sequential tracking codes with real-time Socket.IO alerts and locked, read-only audit logs.',
              },
            ].map((item, idx) => {
              const Icon = item.icon;
              return (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 24 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ duration: 0.5, delay: idx * 0.12, ease: EASE_SMOOTH }}
                  whileHover={{ y: -4 }}
                  className="rounded-2xl p-2 -m-2 transition-colors"
                >
                  <div
                    className={`flex h-14 w-14 items-center justify-center rounded-2xl shadow-sm ${item.bg}`}
                  >
                    <Icon className="h-7 w-7" strokeWidth={1.8} />
                  </div>
                  <h3 className="mt-5 text-base font-bold text-[#16191D]">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-[#687282]">
                    {item.body}
                  </p>
                </motion.div>
              );
            })}
          </div>
        </div>
      </section>

      {/* 5. Dotted Coverage Map + Animated Floating Pill Search Bar with CustomSelect */}
      <section
        id="areas"
        className="border-y border-[#EDF2F9] bg-[#F8FBFF] py-20"
      >
        <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
            {/* Left Interactive Dotted Map with springing pins */}
            <div className="relative h-[320px] w-full lg:col-span-6">
              <svg
                className="h-full w-full"
                viewBox="0 0 520 320"
                fill="none"
                aria-hidden="true"
              >
                {Array.from({ length: 16 }).map((_, r) =>
                  Array.from({ length: 26 }).map((__, c) => {
                    const wave = Math.sin(c * 0.35) * 2.2 + Math.cos(r * 0.45) * 1.8;
                    const visible =
                      r > 1 &&
                      r < 14 &&
                      c > 1 &&
                      c < 24 &&
                      ((c - 12) * (c - 12)) / 130 + ((r - 7.5) * (r - 7.5)) / 42 + wave * 0.08 <
                        1.15;
                    if (!visible) return null;
                    return (
                      <circle
                        key={`${r}-${c}`}
                        cx={10 + c * 20}
                        cy={12 + r * 20}
                        r="2.2"
                        fill="#CFE0F7"
                      />
                    );
                  })
                )}
              </svg>

              {MAP_PINS.map((pin) => {
                const isSelected = selectedArea === pin.area;
                const dim =
                  pin.size === 'lg'
                    ? 'h-20 w-20'
                    : pin.size === 'md'
                    ? 'h-14 w-14'
                    : 'h-12 w-12';
                return (
                  <motion.button
                    key={pin.area}
                    type="button"
                    initial={{ opacity: 0, scale: 0.45 }}
                    whileInView={{ opacity: 1, scale: 1 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{
                      type: 'spring',
                      stiffness: 260,
                      damping: 20,
                      delay: pin.delay,
                    }}
                    whileHover={{ scale: 1.1 }}
                    whileTap={{ scale: 0.95 }}
                    onClick={() => setSelectedArea(isSelected ? 'all' : pin.area)}
                    style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                    className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center focus:outline-none"
                  >
                    <span
                      className={`relative flex ${dim} items-center justify-center rounded-full border-4 border-white shadow-[0_10px_28px_rgba(18,95,214,0.18)] transition-shadow ${
                        isSelected ? 'ring-3 ring-[#125FD6]' : ''
                      }`}
                      style={{ backgroundColor: pin.color }}
                    >
                      <MapPin
                        className={pin.size === 'lg' ? 'h-7 w-7' : 'h-4 w-4'}
                        style={{ color: pin.stroke }}
                      />
                    </span>
                    <span
                      className={`mt-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[10px] font-semibold shadow-sm border transition-colors ${
                        isSelected
                          ? 'bg-[#125FD6] text-white border-[#125FD6]'
                          : 'bg-white/95 text-[#16191D] border-[#E6EDF7]'
                      }`}
                    >
                      {pin.area}
                    </span>
                  </motion.button>
                );
              })}
            </div>

            {/* Right Headline + Floating Pill Search Bar with sleek CustomSelect */}
            <motion.div
              initial={{ opacity: 0, y: 26 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.6, ease: EASE_SMOOTH }}
              className="lg:col-span-6"
            >
              <h2 className="text-[30px] font-bold leading-[1.2] tracking-tight text-[#16191D] sm:text-[38px] [text-wrap:balance]">
                Plumbing, Health, Tutoring, What Else Do You Need?
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-[#687282]">
                Explore real services published across Karachi. Filter by area and
                category below to find your right verified specialist.
              </p>

              {/* Floating Search Pill using animated CustomSelect */}
              <motion.div
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ duration: 0.55, delay: 0.16, ease: EASE_SMOOTH }}
                className="relative z-20 mt-8 flex flex-col gap-3 rounded-[28px] border border-[#E4ECF6] bg-white p-3.5 shadow-[0_18px_45px_rgba(18,95,214,0.09)] sm:flex-row sm:items-center sm:rounded-full sm:pl-6 sm:pr-2.5 sm:py-2.5"
              >
                <div className="flex flex-1 items-center gap-3 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#FFF3E8] text-[#F28C38]">
                    <MapPin className="h-4 w-4" />
                  </span>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[11px] font-semibold text-[#16191D]">
                      Location
                    </span>
                    <CustomSelect
                      variant="inline"
                      ariaLabel="Select Karachi area"
                      value={selectedArea}
                      onChange={setSelectedArea}
                      options={AREA_OPTIONS}
                      placeholder="Choose area"
                    />
                  </div>
                </div>

                <div className="hidden h-9 w-px bg-[#E6EDF7] sm:block" />

                <div className="flex flex-1 items-center gap-3 min-w-0">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#EAF2FF] text-[#125FD6]">
                    <Calendar className="h-4 w-4" />
                  </span>
                  <div className="flex flex-col min-w-0 flex-1">
                    <span className="text-[11px] font-semibold text-[#16191D]">
                      Category
                    </span>
                    <CustomSelect
                      variant="inline"
                      ariaLabel="Select service category"
                      value={selectedCategory}
                      onChange={setSelectedCategory}
                      options={CATEGORY_OPTIONS}
                      placeholder="Choose category"
                    />
                  </div>
                </div>

                <motion.button
                  type="button"
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  onClick={scrollToCatalog}
                  aria-label="Search services"
                  className="flex h-12 w-full sm:w-12 shrink-0 items-center justify-center rounded-full bg-[#16191D] text-white transition-colors hover:bg-[#125FD6]"
                >
                  <Search className="h-4 w-4" />
                </motion.button>
              </motion.div>
            </motion.div>
          </div>

          {/* Live Services Catalog Grid */}
          <div id="catalog" className="mt-14">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold text-[#16191D]">
                Available Services{' '}
                <span className="font-mono text-xs text-[#125FD6] tabular-nums">
                  ({filteredServices.length})
                </span>
              </p>
              {(selectedArea !== 'all' || selectedCategory !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedArea('all');
                    setSelectedCategory('all');
                  }}
                  className="text-xs font-medium text-[#125FD6] hover:underline"
                >
                  Clear filters
                </button>
              )}
            </div>

            {loading ? (
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-48 animate-pulse rounded-[22px] border border-[#E6EDF7] bg-white"
                  />
                ))}
              </div>
            ) : filteredServices.length === 0 ? (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                className="mt-5 rounded-[24px] border border-[#E4ECF6] bg-white p-10 text-center"
              >
                <p className="text-sm font-semibold text-[#16191D]">
                  No services published yet
                </p>
                <p className="mt-1 text-xs text-[#687282]">
                  Once an administrator publishes services from the Admin Dashboard,
                  they appear here live.
                </p>
              </motion.div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {filteredServices.map((svc, idx) => {
                  const Icon = ICON_MAP[svc.iconKey] || Wrench;
                  return (
                    <motion.article
                      key={svc._id}
                      initial={{ opacity: 0, y: 18 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true, amount: 0.15 }}
                      transition={{ duration: 0.4, delay: idx * 0.06, ease: EASE_SMOOTH }}
                      whileHover={{ y: -4 }}
                      className="flex flex-col justify-between rounded-[22px] border border-[#E4ECF6] bg-white p-5 transition-shadow hover:border-[#125FD6]/40 hover:shadow-[0_12px_28px_rgba(18,95,214,0.08)]"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#EBF3FF] text-[#125FD6]">
                            <Icon className="h-5 w-5" strokeWidth={1.8} />
                          </div>
                          <span className="font-mono text-xs font-bold text-[#16191D] tabular-nums">
                            PKR {Number(svc.price || 1500).toLocaleString()}
                          </span>
                        </div>
                        <h3 className="mt-4 text-base font-bold text-[#16191D]">
                          {svc.title}
                        </h3>
                        <p className="mt-1 text-xs text-[#687282]">
                          {svc.category} · {svc.estimatedDuration}
                        </p>
                        <p className="mt-2.5 text-xs leading-relaxed text-[#525D6D]">
                          {svc.description}
                        </p>
                      </div>
                      <div className="mt-5 flex items-center justify-between gap-2 border-t border-[#F0F4FA] pt-3.5">
                        <span className="truncate text-[11px] text-[#6C7686]">
                          {(svc.areasCovered || []).slice(0, 2).join(', ')}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleBookClick(svc)}
                          className="inline-flex items-center gap-1 rounded-full bg-[#16191D] px-3.5 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#125FD6] whitespace-nowrap shrink-0"
                        >
                          Lock Slot
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 6. Verified Providers / Community Section with floating cluster animations */}
      <section
        id="providers"
        className="mx-auto max-w-[1220px] px-4 py-20 sm:px-6 lg:px-8"
      >
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.6, ease: EASE_SMOOTH }}
            className="lg:col-span-5"
          >
            <div className="relative inline-block">
              <svg
                className="pointer-events-none hidden sm:block absolute -right-7 -top-3 h-7 w-7"
                viewBox="0 0 32 32"
                fill="none"
                aria-hidden="true"
              >
                <motion.path
                  d="M6 22L18 10"
                  stroke="#F28C38"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.2 }}
                />
                <motion.path
                  d="M14 26L26 22"
                  stroke="#F28C38"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.3 }}
                />
                <motion.path
                  d="M6 12L10 4"
                  stroke="#F5AD6B"
                  strokeWidth="2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.38 }}
                />
              </svg>
              <h2 className="text-[30px] font-bold leading-[1.2] tracking-tight text-[#16191D] sm:text-[36px]">
                Community Service
                <br />
                Is Calling, No Need
                <br />
                For Stalling.
              </h2>
            </div>
            <p className="mt-4 max-w-md text-sm leading-relaxed text-[#687282]">
              Skilled technician, physician, or tutor? Register as a provider, upload
              your CNIC and credentials, and earn the Sahulat Verified Badge to start
              receiving real-time jobs.
            </p>
            <div className="mt-7">
              <Link
                to="/register"
                state={{ defaultRole: 'Provider' }}
                className="inline-flex items-center gap-2 rounded-full bg-[#16191D] px-7 py-3.5 text-sm font-semibold text-white transition-all hover:bg-[#125FD6] hover:-translate-y-0.5 active:scale-95"
              >
                Join Community
              </Link>
            </div>
          </motion.div>

          <div className="lg:col-span-7">
            {providers.length > 0 ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {providers.map((prov, idx) => (
                  <motion.div
                    key={prov._id}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, amount: 0.2 }}
                    transition={{ duration: 0.45, delay: idx * 0.08, ease: EASE_SMOOTH }}
                    whileHover={{ y: -3 }}
                    className="rounded-[24px] border border-[#E5ECF6] bg-white p-5 shadow-[0_10px_30px_rgba(18,95,214,0.05)]"
                  >
                    <div className="flex items-center gap-3.5">
                      <UserAvatar
                        name={prov.name}
                        avatarUrl={prov.avatarUrl}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <h3 className="truncate text-sm font-bold text-[#16191D]">
                          {prov.name}
                        </h3>
                        <p className="inline-flex items-center gap-1 text-xs font-medium text-[#125FD6]">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          Verified Provider
                        </p>
                      </div>
                    </div>
                    <p className="mt-3 text-xs font-medium text-[#2A313D]">
                      {prov.headline}
                    </p>
                    <p className="mt-2 flex items-center justify-between border-t border-[#F0F4FA] pt-2.5 text-[11px] text-[#6C7686] font-mono tabular-nums">
                      <span>{prov.area}</span>
                      <span className="inline-flex items-center gap-1.5">
                        {prov.totalReviews > 0 ? (
                          <span className="inline-flex items-center gap-0.5 font-semibold text-[#16191D]">
                            <Star className="h-3 w-3 fill-[#F59E0B] text-[#F59E0B]" />
                            {Number(prov.averageRating || 0).toFixed(1)} ({prov.totalReviews})
                          </span>
                        ) : null}
                        <span>{prov.experienceYears} yrs · {prov.completedJobsCount} jobs</span>
                      </span>
                    </p>
                  </motion.div>
                ))}
              </div>
            ) : (
              <div className="relative mx-auto flex h-[310px] max-w-[460px] items-center justify-center rounded-[32px] bg-[#F5F9FF] border border-[#E6EEF9] overflow-hidden">
                <motion.div
                  initial={{ scale: 0.6, opacity: 0 }}
                  whileInView={{ scale: 1, opacity: 1 }}
                  viewport={{ once: true, amount: 0.3 }}
                  transition={{ type: 'spring', stiffness: 220, damping: 18 }}
                  className="relative flex h-24 w-24 items-center justify-center rounded-full bg-[#125FD6] text-white shadow-[0_18px_36px_rgba(18,95,214,0.28)]"
                >
                  <ShieldCheck className="h-11 w-11" strokeWidth={1.8} />
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, scale: 0.5 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  animate={{ y: [0, -6, 0] }}
                  transition={{
                    y: { duration: 4.1, repeat: Infinity, ease: 'easeInOut' },
                    opacity: { duration: 0.4, delay: 0.15 },
                    scale: { type: 'spring', delay: 0.15 },
                  }}
                  className="absolute left-8 top-8 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#125FD6] shadow-md border border-[#E6EEF9]"
                >
                  <Wrench className="h-5 w-5" />
                </motion.div>
                <motion.span
                  initial={{ opacity: 0, scale: 0.7, y: 8 }}
                  whileInView={{ opacity: 1, scale: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.28, ease: EASE_SMOOTH }}
                  className="absolute left-12 top-24 rounded-full bg-[#16191D] px-3 py-1 text-[11px] font-medium text-white shadow-sm"
                >
                  CNIC Checked
                </motion.span>

                <motion.div
                  initial={{ opacity: 0, scale: 0.5 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  animate={{ y: [0, 7, 0] }}
                  transition={{
                    y: { duration: 4.6, repeat: Infinity, ease: 'easeInOut' },
                    opacity: { duration: 0.4, delay: 0.22 },
                    scale: { type: 'spring', delay: 0.22 },
                  }}
                  className="absolute right-10 top-10 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#F28C38] shadow-md border border-[#F4E7DA]"
                >
                  <Stethoscope className="h-5 w-5" />
                </motion.div>
                <motion.span
                  initial={{ opacity: 0, scale: 0.7, y: -8 }}
                  whileInView={{ opacity: 1, scale: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.34, ease: EASE_SMOOTH }}
                  className="absolute right-14 top-6 rounded-full bg-[#16191D] px-3 py-1 text-[11px] font-medium text-white shadow-sm"
                >
                  Join us!
                </motion.span>

                <motion.div
                  initial={{ opacity: 0, scale: 0.5 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  animate={{ y: [0, 6, 0] }}
                  transition={{
                    y: { duration: 5.0, repeat: Infinity, ease: 'easeInOut' },
                    opacity: { duration: 0.4, delay: 0.3 },
                    scale: { type: 'spring', delay: 0.3 },
                  }}
                  className="absolute left-10 bottom-10 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#14846B] shadow-md border border-[#E1F2EC]"
                >
                  <GraduationCap className="h-5 w-5" />
                </motion.div>

                <motion.div
                  initial={{ opacity: 0, scale: 0.5 }}
                  whileInView={{ opacity: 1, scale: 1 }}
                  viewport={{ once: true }}
                  animate={{ y: [0, -7, 0] }}
                  transition={{
                    y: { duration: 4.4, repeat: Infinity, ease: 'easeInOut' },
                    opacity: { duration: 0.4, delay: 0.36 },
                    scale: { type: 'spring', delay: 0.36 },
                  }}
                  className="absolute right-10 bottom-10 flex h-12 w-12 items-center justify-center rounded-full bg-white text-[#4A5AE8] shadow-md border border-[#E5E8FA]"
                >
                  <Bell className="h-5 w-5" />
                </motion.div>
                <motion.span
                  initial={{ opacity: 0, scale: 0.7, y: 8 }}
                  whileInView={{ opacity: 1, scale: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.42, ease: EASE_SMOOTH }}
                  className="absolute right-16 bottom-24 rounded-full bg-[#16191D] px-3 py-1 text-[11px] font-medium text-white shadow-sm"
                >
                  Live Alerts
                </motion.span>

                <p className="absolute bottom-3 text-[11px] text-[#687282]">
                  Verified providers appear here after admin approval
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 7. Live Public Booking Tracker */}
      <section
        id="track"
        className="border-y border-[#EDF2F9] bg-[#F8FBFF] py-18"
      >
        <div className="mx-auto max-w-[1220px] px-4 sm:px-6 lg:px-8">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, ease: EASE_SMOOTH }}
            className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between"
          >
            <div>
              <h2 className="text-[28px] font-bold tracking-tight text-[#16191D] sm:text-[34px]">
                Track Any Booking
                <br />
                In Real Time.
              </h2>
              <p className="mt-2 max-w-md text-sm text-[#687282]">
                Enter a sequential tracking code (
                <span className="font-mono text-[#125FD6]">SH-2026-0001</span>) to
                view live progress and its locked audit timeline.
              </p>
            </div>

            <form
              onSubmit={handleTrack}
              className="flex w-full max-w-md items-center rounded-full border border-[#DCE5F2] bg-white p-1.5 shadow-[0_10px_28px_rgba(18,95,214,0.06)] focus-within:border-[#125FD6] focus-within:ring-3 focus-within:ring-[#125FD6]/12 transition-all"
            >
              <input
                type="text"
                value={trackInput}
                onChange={(e) => setTrackInput(e.target.value)}
                placeholder="Tracking ID (SH-2026-0001)"
                className="h-10 min-w-0 flex-1 bg-transparent pl-3.5 sm:pl-4 pr-2 font-mono text-xs text-[#16191D] placeholder:text-[#8E98A8] focus:outline-none"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                disabled={trackingBusy}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-[#16191D] px-4 sm:px-5 text-xs font-semibold text-white transition-colors hover:bg-[#125FD6] disabled:opacity-60"
              >
                {trackingBusy ? 'Checking...' : 'Track'}
                <ArrowRight className="h-3.5 w-3.5" />
              </motion.button>
            </form>
          </motion.div>

          <AnimatePresence mode="wait">
            {trackError && (
              <motion.p
                key="track-error"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mt-4 text-xs font-medium text-[#B42318]"
              >
                {trackError}
              </motion.p>
            )}

            {trackResult && (
              <motion.div
                key={trackResult.trackingNumber}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.35, ease: EASE_SMOOTH }}
                className="mt-8 rounded-[24px] border border-[#E4ECF6] bg-white p-6 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F0F4FA] pb-4">
                  <div>
                    <span className="font-mono text-sm font-bold text-[#125FD6] tabular-nums">
                      {trackResult.trackingNumber}
                    </span>
                    <h3 className="mt-0.5 text-lg font-bold text-[#16191D]">
                      {trackResult.serviceTitle}
                    </h3>
                    <p className="text-xs text-[#687282]">
                      {trackResult.category} · {trackResult.area} ·{' '}
                      {trackResult.scheduledDate} at {trackResult.scheduledTime}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold ${getStatusSurfaceClass(
                      trackResult.status
                    )}`}
                  >
                    {trackResult.status}
                  </span>
                </div>

                <ol className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                  {trackResult.statusHistory.map((h, i) => (
                    <motion.li
                      key={`${h.status}-${i}`}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.06, duration: 0.3 }}
                      className="rounded-2xl border border-[#ECF1F8] bg-[#FAFBFD] p-4"
                    >
                      <p className="text-xs font-bold text-[#125FD6]">{h.status}</p>
                      <p className="mt-1 font-mono text-[11px] text-[#687282] tabular-nums">
                        {formatDateTime(h.timestamp)}
                      </p>
                      {h.note && (
                        <p className="mt-2 text-xs text-[#3C4654] leading-relaxed">
                          {h.note}
                        </p>
                      )}
                    </motion.li>
                  ))}
                </ol>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* 7.5 High-Converting Hook / FOMO CTA Banner */}
      <section className="mx-auto max-w-[1220px] px-4 pt-14 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5, ease: EASE_SMOOTH }}
          className="relative overflow-hidden rounded-[28px] sm:rounded-[32px] bg-[#125FD6] px-6 py-10 text-white shadow-[0_24px_60px_rgba(18,95,214,0.22)] sm:px-10 sm:py-12 lg:flex lg:items-center lg:justify-between lg:gap-10"
        >
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl" />
          <div className="relative z-10 max-w-xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.14em] text-[#BFDBFE]">
              <Flame className="h-3.5 w-3.5 text-[#FDE68A]" />
              Today&apos;s slots don&apos;t wait
            </p>
            <h2 className="mt-2 font-display text-[26px] font-extrabold leading-[1.12] tracking-[-0.025em] sm:text-[34px]">
              Need a Verified Pro Before Evening Slots Close?
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#E0ECFF]">
              Create your account in seconds with a simulated{' '}
              <strong className="font-mono text-white">PKR 5,000</strong> Sahulat Wallet,
              conflict-free scheduling, and instant QR receipts.
            </p>
          </div>
          <div className="relative z-10 mt-6 flex flex-col gap-3 sm:flex-row lg:mt-0 lg:shrink-0">
            <button
              type="button"
              onClick={() => handleBookClick(null)}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-bold text-[#125FD6] shadow-md transition-transform hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
            >
              Reserve Your Slot
              <ArrowRight className="h-4 w-4" />
            </button>
            <Link
              to="/register"
              state={{ defaultRole: 'Provider' }}
              className="inline-flex items-center justify-center rounded-full border border-white/40 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 whitespace-nowrap"
            >
              Join as Provider
            </Link>
          </div>
        </motion.div>
      </section>

      {/* 8. FAQ Section with smooth AnimatePresence accordion */}
      <section
        id="faq"
        className="mx-auto max-w-[1220px] px-4 py-16 sm:py-20 sm:px-6 lg:px-8"
      >
        <div className="grid grid-cols-1 items-start gap-12 lg:grid-cols-12">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, ease: EASE_SMOOTH }}
            className="lg:col-span-5"
          >
            <div className="relative inline-block">
              <svg
                className="pointer-events-none hidden sm:block absolute -right-7 -top-3 h-7 w-7"
                viewBox="0 0 32 32"
                fill="none"
                aria-hidden="true"
              >
                <motion.path
                  d="M8 22L18 9"
                  stroke="#F28C38"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.2 }}
                />
                <motion.path
                  d="M16 25L26 20"
                  stroke="#F28C38"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.3 }}
                />
                <motion.path
                  d="M5 13L8 4"
                  stroke="#F5AD6B"
                  strokeWidth="2"
                  strokeLinecap="round"
                  initial={{ pathLength: 0 }}
                  whileInView={{ pathLength: 1 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: 0.38 }}
                />
              </svg>
              <h2 className="text-[30px] font-bold leading-[1.18] tracking-tight text-[#16191D] sm:text-[36px]">
                Got A Question
                <br />
                For Sahulat?
              </h2>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-[#687282]">
              If there are questions you want to ask, leave your email and our team will
              get back to you.
            </p>

            <form
              onSubmit={handleFaqEmail}
              className="mt-7 flex max-w-sm items-center rounded-full border border-[#DCE5F2] bg-white p-1.5 shadow-[0_8px_24px_rgba(18,95,214,0.06)] focus-within:border-[#125FD6] focus-within:ring-3 focus-within:ring-[#125FD6]/12 transition-all"
            >
              <input
                type="email"
                required
                value={questionEmail}
                onChange={(e) => {
                  setQuestionEmail(e.target.value);
                  setEmailSubmitted(false);
                }}
                placeholder="Enter Your Email"
                className="h-10 min-w-0 flex-1 bg-transparent pl-4 pr-2 text-xs text-[#16191D] placeholder:text-[#8E98A8] focus:outline-none"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                className="h-10 rounded-full bg-[#16191D] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#125FD6] shrink-0"
              >
                Submit
              </motion.button>
            </form>
            <AnimatePresence>
              {emailSubmitted && (
                <motion.p
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="mt-2.5 text-xs font-medium text-[#125FD6]"
                >
                  Thanks! We noted your email inquiry.
                </motion.p>
              )}
            </AnimatePresence>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.55, delay: 0.1, ease: EASE_SMOOTH }}
            className="lg:col-span-7"
          >
            <p className="mb-5 text-sm text-[#495362]">
              Maybe your question has already been answered — check this out.
            </p>
            <div className="divide-y divide-[#E8EEF6] border-t border-b border-[#E8EEF6]">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      aria-expanded={isOpen}
                      className="group flex w-full items-center justify-between gap-4 text-left"
                    >
                      <span
                        className={`text-[15px] font-medium transition-colors ${
                          isOpen
                            ? 'text-[#125FD6]'
                            : 'text-[#16191D] group-hover:text-[#125FD6]'
                        }`}
                      >
                        {item.q}
                      </span>
                      <motion.span
                        animate={{ rotate: isOpen ? 90 : 0 }}
                        transition={{ duration: 0.22, ease: EASE_SMOOTH }}
                        className="shrink-0 text-[#125FD6]"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </motion.span>
                    </button>
                    <AnimatePresence initial={false}>
                      {isOpen && (
                        <motion.div
                          initial={{ opacity: 0, height: 0 }}
                          animate={{ opacity: 1, height: 'auto' }}
                          exit={{ opacity: 0, height: 0 }}
                          transition={{ duration: 0.26, ease: EASE_SMOOTH }}
                          className="overflow-hidden"
                        >
                          <p className="pt-3 pr-8 text-xs leading-relaxed text-[#646E7D]">
                            {item.a}
                          </p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </section>

      {/* 9. Full-Width Cobalt Blue Footer */}
      <footer className="bg-[#125FD6] text-white">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.55, ease: EASE_SMOOTH }}
          className="mx-auto max-w-[1220px] px-4 pt-14 pb-10 sm:px-6 lg:px-8"
        >
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-12">
            <div className="lg:col-span-4">
              <SahulatLogo size={28} inverted />
              <p className="mt-4 max-w-xs text-xs leading-relaxed text-blue-100">
                One app for everyday Pakistani services — connecting households with
                verified providers and real-time tracking.
              </p>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-xs font-semibold text-white">Platform</h3>
              <ul className="mt-4 space-y-2.5 text-xs text-blue-100">
                <li>
                  <a href="#benefits" className="hover:text-white">
                    Benefits
                  </a>
                </li>
                <li>
                  <a href="#areas" className="hover:text-white">
                    Services
                  </a>
                </li>
                <li>
                  <a href="#providers" className="hover:text-white">
                    Verified Providers
                  </a>
                </li>
                <li>
                  <a href="#faq" className="hover:text-white">
                    FAQ
                  </a>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-xs font-semibold text-white">Accounts</h3>
              <ul className="mt-4 space-y-2.5 text-xs text-blue-100">
                <li>
                  <Link to="/login" className="hover:text-white">
                    Sign In
                  </Link>
                </li>
                <li>
                  <Link
                    to="/register"
                    state={{ defaultRole: 'Customer' }}
                    className="hover:text-white"
                  >
                    Customer Sign Up
                  </Link>
                </li>
                <li>
                  <Link
                    to="/register"
                    state={{ defaultRole: 'Provider' }}
                    className="hover:text-white"
                  >
                    Become a Provider
                  </Link>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-xs font-semibold text-white">Tracking</h3>
              <ul className="mt-4 space-y-2.5 text-xs text-blue-100">
                <li>
                  <a href="#track" className="hover:text-white">
                    Track a Booking
                  </a>
                </li>
                <li>
                  <span className="text-blue-200">Immutable History</span>
                </li>
                <li>
                  <span className="text-blue-200">Live Notifications</span>
                </li>
              </ul>
            </div>

            <div className="lg:col-span-2">
              <h3 className="text-xs font-semibold text-white">Contact Info</h3>
              <p className="mt-4 text-xs text-blue-100">support@sahulat.pk</p>
              <div className="mt-4 flex items-center gap-2.5">
                <a
                  href="#faq"
                  aria-label="Email support"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#125FD6] transition-transform hover:scale-110"
                >
                  <Mail className="h-3.5 w-3.5" />
                </a>
                <a
                  href="#areas"
                  aria-label="Coverage areas"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#125FD6] transition-transform hover:scale-110"
                >
                  <MapPin className="h-3.5 w-3.5" />
                </a>
                <a
                  href="#providers"
                  aria-label="Verified providers"
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#125FD6] transition-transform hover:scale-110"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>

          <div className="mt-12 border-t border-white/15 pt-6 text-center text-[11px] text-blue-100">
            Copyright © 2026 Sahulat. All rights reserved.
          </div>
        </motion.div>
      </footer>
    </div>
  );
}

export default HomePage;
