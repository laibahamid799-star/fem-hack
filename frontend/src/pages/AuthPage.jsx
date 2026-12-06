import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { motion } from 'motion/react';
import { ArrowLeft, Camera, KeyRound, Lock, Trash2 } from 'lucide-react';
import api, { getErrorMessage } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import SahulatLogo from '../components/SahulatLogo.jsx';
import CustomSelect from '../components/CustomSelect.jsx';
import UserAvatar from '../components/UserAvatar.jsx';
import { KARACHI_AREAS } from '../utils/format.js';

function roleHome(role) {
  if (role === 'Admin') return '/admin';
  if (role === 'Provider') return '/provider';
  return '/customer';
}

export function AuthPage({ mode = 'login' }) {
  const isRegister = mode === 'register';
  const navigate = useNavigate();
  const location = useLocation();
  const { login, register: registerAccount, authLoading } = useAuth();

  const defaultRole = location.state?.defaultRole || 'Customer';
  const [selectedRole, setSelectedRole] = useState(defaultRole);
  const [serverError, setServerError] = useState('');
  const [inviteStatus, setInviteStatus] = useState({
    configured: true,
    source: 'env',
    adminExists: true,
    loaded: false,
  });
  const [claimCode, setClaimCode] = useState('');
  const [claimMsg, setClaimMsg] = useState('');
  const [claiming, setClaiming] = useState(false);
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm({
    defaultValues: {
      name: '',
      email: '',
      password: '',
      phone: '',
      area: 'Gulshan-e-Iqbal',
      address: '',
      adminInviteCode: '',
    },
  });

  const watchedArea = watch('area');
  const watchedName = watch('name');

  useEffect(() => {
    setServerError('');
    if (!isRegister) return undefined;
    let active = true;
    api
      .get('/api/auth/admin-invite-status', { params: { _t: Date.now() } })
      .then((res) => {
        if (!active) return;
        const exists = Boolean(res.data?.adminExists);
        setInviteStatus({
          configured: Boolean(res.data?.configured),
          source: res.data?.source || 'env',
          adminExists: exists,
          loaded: true,
        });
        if (exists) {
          setSelectedRole((curr) => (curr === 'Admin' ? 'Customer' : curr));
        }
      })
      .catch(() => {
        if (active) {
          setInviteStatus((prev) => ({ ...prev, loaded: true }));
        }
      });
    return () => {
      active = false;
    };
  }, [isRegister]);

  const showAdminOption = inviteStatus.loaded && !inviteStatus.adminExists;
  const availableRoles = showAdminOption
    ? ['Customer', 'Provider', 'Admin']
    : ['Customer', 'Provider'];

  useEffect(() => {
    return () => {
      if (avatarPreview && avatarPreview.startsWith('blob:')) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  const handleAvatarChange = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setServerError('Profile photo must be a JPEG, PNG, or WEBP image.');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setServerError('Profile photo must be smaller than 3 MB.');
      return;
    }
    if (avatarPreview && avatarPreview.startsWith('blob:')) {
      URL.revokeObjectURL(avatarPreview);
    }
    setServerError('');
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
  };

  const handleClaimInviteCode = async () => {
    setServerError('');
    setClaimMsg('');
    if (claimCode.trim().length < 6) {
      setServerError('Choose an invite code with at least 6 characters.');
      return;
    }
    setClaiming(true);
    try {
      const res = await api.post('/api/auth/bootstrap-admin-invite', {
        inviteCode: claimCode.trim(),
      });
      setInviteStatus({ configured: true, source: 'claimed' });
      setValue('adminInviteCode', claimCode.trim());
      setClaimMsg(res.data.message);
      setClaimCode('');
    } catch (err) {
      setServerError(getErrorMessage(err));
    } finally {
      setClaiming(false);
    }
  };

  const onSubmit = async (data) => {
    setServerError('');
    try {
      if (isRegister) {
        if (selectedRole === 'Admin' && inviteStatus.adminExists) {
          setServerError(
            'An administrator account already exists. Only one admin is allowed on Sahulat.'
          );
          return;
        }

        let payload;
        if (avatarFile) {
          const fd = new FormData();
          fd.append('name', data.name);
          fd.append('email', data.email);
          fd.append('password', data.password);
          fd.append('role', selectedRole);
          fd.append('phone', data.phone || '');
          fd.append('area', data.area || 'Gulshan-e-Iqbal');
          fd.append('address', data.address || '');
          if (selectedRole === 'Admin') {
            fd.append('adminInviteCode', data.adminInviteCode || '');
          }
          fd.append('avatar', avatarFile);
          payload = fd;
        } else {
          payload = {
            name: data.name,
            email: data.email,
            password: data.password,
            role: selectedRole,
            phone: data.phone,
            area: data.area,
            address: data.address,
            adminInviteCode: selectedRole === 'Admin' ? data.adminInviteCode : '',
          };
        }

        const created = await registerAccount(payload);
        navigate(roleHome(created.role), { replace: true });
      } else {
        const signedIn = await login({
          email: data.email,
          password: data.password,
        });
        navigate(roleHome(signedIn.role), { replace: true });
      }
    } catch (err) {
      setServerError(getErrorMessage(err));
    }
  };

  return (
    <div className="min-h-screen bg-[#F6F9FD] px-4 py-10 sm:px-6 lg:px-8 flex flex-col justify-center">
      <div className="mx-auto w-full max-w-[520px]">
        <div className="mb-6 flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-2 text-xs font-medium text-[#525B55] hover:text-[#16191D]"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Sahulat home
          </Link>
          <SahulatLogo size={28} />
        </div>

        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-[24px] sm:rounded-[28px] border border-[#E4ECF6] bg-white p-5 shadow-[0_8px_32px_rgba(24,26,25,0.04)] sm:p-10"
        >
          <h1 className="font-display text-2xl sm:text-[28px] font-extrabold tracking-[-0.025em] text-[#16191D]">
            {isRegister ? 'Create your Sahulat account' : 'Welcome back'}
          </h1>
          <p className="mt-1.5 text-sm text-[#616A64]">
            {isRegister
              ? selectedRole === 'Customer'
                ? 'Start with a simulated PKR 5,000 wallet balance and lock verified same-day slots.'
                : showAdminOption
                ? 'Register as a customer, service provider, or invited administrator.'
                : 'Register as a customer or verified service provider.'
              : 'Sign in with your email and password to access your dashboard.'}
          </p>

          {isRegister && (
            <div className="mt-6">
              <p className="mb-2 text-xs font-medium text-[#4F5852]">
                Select account role
              </p>
              <div
                className={`grid gap-1.5 rounded-2xl bg-[#F3F5F4] p-1 ${
                  showAdminOption ? 'grid-cols-3' : 'grid-cols-2'
                }`}
              >
                {availableRoles.map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={() => setSelectedRole(role)}
                    className={`rounded-xl py-2 text-xs font-semibold transition-colors ${
                      selectedRole === role
                        ? 'bg-white text-[#16191D] shadow-sm'
                        : 'text-[#616A64] hover:text-[#16191D]'
                    }`}
                  >
                    {role}
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4">
            {isRegister && (
              <div className="flex flex-wrap sm:flex-nowrap items-center gap-3 rounded-2xl border border-[#E4ECF6] bg-[#F7FAFF] px-3.5 py-3 sm:px-4">
                <UserAvatar
                  name={watchedName || 'You'}
                  previewUrl={avatarPreview}
                  size="lg"
                  className="ring-2 ring-white"
                />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-[#16191D]">
                    Profile photo <span className="font-normal text-[#6E7887]">(optional)</span>
                  </p>
                  <p className="text-[11px] text-[#6E7887]">
                    Add a DP now or anytime later from your profile.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#D6E1F0] bg-white px-3 py-1.5 text-[11px] font-medium text-[#16191D] hover:border-[#125FD6] hover:text-[#125FD6]">
                    <Camera className="h-3.5 w-3.5" />
                    {avatarFile ? 'Change' : 'Upload'}
                    <input
                      type="file"
                      accept=".jpg,.jpeg,.png,.webp"
                      onChange={handleAvatarChange}
                      className="hidden"
                    />
                  </label>
                  {avatarFile && (
                    <button
                      type="button"
                      aria-label="Remove selected photo"
                      onClick={() => {
                        if (avatarPreview && avatarPreview.startsWith('blob:')) {
                          URL.revokeObjectURL(avatarPreview);
                        }
                        setAvatarFile(null);
                        setAvatarPreview('');
                      }}
                      className="flex h-7 w-7 items-center justify-center rounded-full border border-[#EBCACA] bg-white text-[#A62B2B] hover:bg-[#FBEAEA]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            {isRegister && (
              <div>
                <label className="block text-xs font-medium text-[#3F4742]">
                  Full name
                  <input
                    type="text"
                    {...register('name', {
                      required: 'Full name is required.',
                      minLength: { value: 2, message: 'At least 2 characters.' },
                    })}
                    placeholder="Enter your full name"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 text-sm text-[#16191D] focus:border-[#125FD6] focus:outline-none"
                  />
                </label>
                {errors.name && (
                  <p className="mt-1 text-xs text-[#A62B2B]">{errors.name.message}</p>
                )}
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-[#3F4742]">
                Email address
                <input
                  type="email"
                  {...register('email', { required: 'Email is required.' })}
                  placeholder="name@example.com"
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 text-sm text-[#16191D] focus:border-[#125FD6] focus:outline-none"
                />
              </label>
              {errors.email && (
                <p className="mt-1 text-xs text-[#A62B2B]">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-medium text-[#3F4742]">
                Password
                <input
                  type="password"
                  {...register('password', {
                    required: 'Password is required.',
                    minLength: isRegister
                      ? { value: 8, message: 'Password must be at least 8 characters.' }
                      : undefined,
                  })}
                  placeholder={isRegister ? 'Minimum 8 characters' : 'Enter your password'}
                  className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 text-sm text-[#16191D] focus:border-[#125FD6] focus:outline-none"
                />
              </label>
              {errors.password && (
                <p className="mt-1 text-xs text-[#A62B2B]">{errors.password.message}</p>
              )}
            </div>

            {isRegister && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="block text-xs font-medium text-[#3F4742]">
                  Phone (optional)
                  <input
                    type="tel"
                    {...register('phone')}
                    placeholder="+92 300 0000000"
                    className="mt-1.5 h-11 w-full rounded-xl border border-[#D6E1F0] bg-white px-3.5 text-sm text-[#16191D] focus:border-[#125FD6] focus:outline-none"
                  />
                </label>
                <div className="block text-xs font-medium text-[#3F4742]">
                  <span className="mb-1.5 block">Area</span>
                  <CustomSelect
                    variant="field"
                    ariaLabel="Karachi area"
                    value={watchedArea}
                    onChange={(val) => setValue('area', val, { shouldDirty: true })}
                    options={KARACHI_AREAS}
                  />
                </div>
              </div>
            )}

            {isRegister && selectedRole === 'Admin' && (
              <div className="rounded-2xl border border-[#D6E3F5] bg-[#F2F7FF] p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#125FD6]">
                  {inviteStatus.adminExists ? (
                    <Lock className="h-4 w-4" />
                  ) : (
                    <KeyRound className="h-4 w-4" />
                  )}
                  {inviteStatus.adminExists
                    ? 'Single Admin Account Already Registered'
                    : 'Admin Invite Code Required (Single Admin Only)'}
                </div>

                {inviteStatus.adminExists ? (
                  <p className="text-xs leading-relaxed text-[#4F5852]">
                    Sahulat allows only <strong>one</strong> primary administrator account, and it
                    is already set up. Please{' '}
                    <Link to="/login" className="font-semibold text-[#125FD6] hover:underline">
                      sign in as Admin
                    </Link>{' '}
                    instead, or register as a Customer / Provider.
                  </p>
                ) : !inviteStatus.configured ? (
                  <div className="space-y-2">
                    <p className="text-xs text-[#4F5852]">
                      No <span className="font-mono">ADMIN_INVITE_CODE</span> is set on the
                      server yet. Set a one-time invite code now (or configure it in your
                      environment variables before deploying):
                    </p>
                    <div className="flex gap-2">
                      <input
                        type="password"
                        value={claimCode}
                        onChange={(e) => setClaimCode(e.target.value)}
                        placeholder="Choose invite code (6+ chars)"
                        className="h-10 flex-1 rounded-xl border border-[#D6E1F0] bg-white px-3 text-xs focus:border-[#125FD6] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={claiming}
                        onClick={handleClaimInviteCode}
                        className="rounded-xl bg-[#125FD6] px-3.5 text-xs font-semibold text-white hover:bg-[#0E4DB0] disabled:opacity-60"
                      >
                        {claiming ? 'Saving...' : 'Claim code'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <label className="block text-xs font-medium text-[#3F4742]">
                    Server invite code
                    <input
                      type="password"
                      {...register('adminInviteCode', {
                        required: 'Admin invite code is required for administrator sign-up.',
                      })}
                      placeholder="Enter ADMIN_INVITE_CODE"
                      className="mt-1.5 h-10 w-full rounded-xl border border-[#D6E1F0] bg-white px-3 text-sm font-mono focus:border-[#125FD6] focus:outline-none"
                    />
                  </label>
                )}

                {claimMsg && (
                  <p className="text-xs font-medium text-[#125FD6]">{claimMsg}</p>
                )}
                {errors.adminInviteCode && (
                  <p className="text-xs text-[#A62B2B]">
                    {errors.adminInviteCode.message}
                  </p>
                )}
              </div>
            )}

            {serverError && (
              <div className="rounded-xl bg-[#FBEAEA] px-3.5 py-2.5 text-xs text-[#9B2222]">
                {serverError}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading || (isRegister && selectedRole === 'Admin' && inviteStatus.adminExists)}
              className="h-12 w-full rounded-full bg-[#16191D] text-sm font-semibold text-white transition-colors hover:bg-[#125FD6] disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {authLoading
                ? isRegister
                  ? 'Creating account...'
                  : 'Signing in...'
                : isRegister
                ? `Create ${selectedRole} account`
                : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-[#616A64]">
            {isRegister ? (
              <>
                Already have an account?{' '}
                <Link to="/login" className="font-semibold text-[#125FD6] hover:underline">
                  Sign in
                </Link>
              </>
            ) : (
              <>
                New to Sahulat?{' '}
                <Link to="/register" className="font-semibold text-[#125FD6] hover:underline">
                  Create an account
                </Link>
              </>
            )}
          </p>
        </motion.div>
      </div>
    </div>
  );
}

export default AuthPage;
