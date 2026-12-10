import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Pause,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
} from 'lucide-react';
import { api, ApiHttpError, LoginResponse } from '../services/api';
import { SecurityConfig, SecurityEventItem } from '../types/huntara';
import { PWAInstallButton } from './PWAInstallButton';
import slideImg1 from '../assets/images/huntara_slide_unit_selesai_1796134497884.jpg';
import slideImg2 from '../assets/images/huntara_slide_struktur_rangka_1796134499021.jpg';
import slideImg3 from '../assets/images/huntara_slide_lahan_awal_1796134496547.jpg';
import slideImg4 from '../assets/images/huntara_slide_verifikasi_lapangan_1796134499292.jpg';
import slideImg5 from '../assets/images/huntara_slide_siap_huni_1796134499428.jpg';

interface LoginSlideItem {
  id: string;
  number: string;
  tag: string;
  title: string;
  caption: string;
  location: string;
  imageSrc: string;
  imageAlt: string;
}

const LOGIN_SLIDES: LoginSlideItem[] = [
  {
    id: 'login-slide-1',
    number: '01',
    tag: 'PROGRES FISIK 100%',
    title: 'Hunian Sementara Layak Huni Provinsi NTT',
    caption:
      'Pemantauan real-time unit hunian dari tahap pengukuran lahan hingga serah terima siap huni kepada warga terdampak bencana.',
    location: 'Kabupaten Nagekeo · Nusa Tenggara Timur',
    imageSrc: slideImg1,
    imageAlt: 'Unit hunian sementara Huntara selesai dibangun di Provinsi NTT',
  },
  {
    id: 'login-slide-2',
    number: '02',
    tag: 'KONSTRUKSI TERKALIBRASI',
    title: 'Verifikasi Struktur Rangka & Bobot Pekerjaan RAB',
    caption:
      'Setiap komponen baja ringan, dinding panel, dan instalasi sanitasi dicatat dan diverifikasi berdasarkan foto lapangan ber-timestamp.',
    location: 'Zona Pekerjaan Struktur · Multi-Vendor',
    imageSrc: slideImg2,
    imageAlt: 'Struktur rangka konstruksi hunian sementara Huntara NTT',
  },
  {
    id: 'login-slide-3',
    number: '03',
    tag: 'VALIDASI BNBA 0%',
    title: 'Sinkronisasi Data Penerima Manfaat & Google Drive',
    caption:
      'Data BNBA terhubung aman dengan arsip folder dokumentasi foto 0%, 50%, dan 100% secara otomatis.',
    location: 'Kecamatan Aesesa · Desa Marapokot',
    imageSrc: slideImg3,
    imageAlt: 'Tahap lahan awal dan pengukuran pondasi unit Huntara',
  },
  {
    id: 'login-slide-4',
    number: '04',
    tag: 'AUDIT PENCAIRAN TERMIN',
    title: 'Penerbitan Invoice, SPP, SPS & Berkas Resmi A4',
    caption:
      'Kalkulasi PPN, PPh, dan nilai netto pencairan batch dikontrol ketat agar sesuai dokumen berita acara pemeriksaan fisik.',
    location: 'Sistem Administrasi Keuangan BNPB',
    imageSrc: slideImg4,
    imageAlt: 'Tim melakukan verifikasi lapangan dokumentasi Huntara',
  },
  {
    id: 'login-slide-5',
    number: '05',
    tag: 'KAWASAN SIAP HUNI',
    title: 'Keamanan Data & Proteksi Siber Terintegrasi',
    caption:
      'Dilengkapi proteksi anti brute-force, enkripsi sesi memori, pengaman inspeksi browser, serta audit keamanan lokal.',
    location: 'Portal Resmi SIM-HUNTARA NTT',
    imageSrc: slideImg5,
    imageAlt: 'Kawasan hunian sementara Huntara siap huni di Nusa Tenggara Timur',
  },
];

interface LoginViewProps {
  onLoginSuccess: (result: LoginResponse) => void;
  onLogSecurityEvent: (event: Omit<SecurityEventItem, 'id' | 'timestamp'>) => void;
  blockedAttempts: number;
  securityConfig: SecurityConfig;
}

export const LoginView: React.FC<LoginViewProps> = ({
  onLoginSuccess,
  onLogSecurityEvent,
  blockedAttempts,
  securityConfig,
}) => {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [remainingAttempts, setRemainingAttempts] = useState<number | null>(null);
  const [lockoutSeconds, setLockoutSeconds] = useState<number>(0);

  useEffect(() => {
    if (isPaused) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % LOGIN_SLIDES.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isPaused]);

  useEffect(() => {
    if (lockoutSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setLockoutSeconds((s) => (s > 1 ? s - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockoutSeconds]);

  const formatCountdown = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  const handleKeyModifiers = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (typeof e.getModifierState === 'function') {
      setCapsLockOn(e.getModifierState('CapsLock'));
    }
  };

  const togglePasswordVisibility = () => {
    setShowPassword((prev) => !prev);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || lockoutSeconds > 0) return;

    const cleanUser = username.trim();
    if (!cleanUser || !password) {
      setErrorMsg('Harap lengkapi username dan password terlebih dahulu.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const result = await api.login(cleanUser, password, honeypot);
      setRemainingAttempts(null);
      setLockoutSeconds(0);
      setPassword('');
      onLoginSuccess(result);
    } catch (err) {
      if (err instanceof ApiHttpError) {
        setErrorMsg(err.message);
        if (err.botBlocked) {
          onLogSecurityEvent({
            source: 'SERVER',
            type: 'BOT_HONEYPOT_BLOCKED',
            severity: 'CRITICAL',
            message: 'Percobaan login otomatis terdeteksi jebakan anti-bot dan diblokir.',
          });
        } else if (err.locked || err.status === 429) {
          setLockoutSeconds(err.retryAfterSeconds || 300);
          setRemainingAttempts(0);
          onLogSecurityEvent({
            source: 'SERVER',
            type: 'LOGIN_LOCKOUT',
            severity: 'CRITICAL',
            message: `Penguncian sementara diaktifkan setelah kegagalan login berulang pada akun "${cleanUser}".`,
          });
        } else {
          if (typeof err.remainingAttempts === 'number') {
            setRemainingAttempts(err.remainingAttempts);
          }
          onLogSecurityEvent({
            source: 'SERVER',
            type: 'LOGIN_FAILED',
            severity: 'WARNING',
            message: `Percobaan masuk gagal untuk akun "${cleanUser}".`,
          });
        }
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Gagal memverifikasi akses login.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const currentSlide = LOGIN_SLIDES[activeSlide];

  return (
    <div className="min-h-screen bg-slate-950 text-slate-900 flex flex-col lg:flex-row relative overflow-hidden">
      {/* Left: 5-Image Editorial Showcase */}
      <section
        aria-roledescription="carousel"
        aria-label="Galeri slide 5 gambar dokumentasi Huntara BNPB NTT"
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        className="relative w-full lg:w-[56%] xl:w-[58%] h-[320px] sm:h-[380px] lg:h-auto lg:min-h-screen bg-slate-900 overflow-hidden shrink-0"
      >
        <div
          className="flex h-full transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
          style={{ transform: `translate3d(-${activeSlide * 100}%, 0, 0)` }}
        >
          {LOGIN_SLIDES.map((slide, idx) => (
            <div
              key={slide.id}
              aria-hidden={idx !== activeSlide}
              className="relative h-full w-full shrink-0 select-none bg-slate-900"
            >
              <img
                src={slide.imageSrc}
                alt={slide.imageAlt}
                loading={idx === 0 ? 'eager' : 'lazy'}
                draggable={false}
                className="h-full w-full object-cover object-center"
              />
              <div
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/45 to-slate-950/25"
                aria-hidden="true"
              />
            </div>
          ))}
        </div>

        {/* Top Bar Overlay */}
        <div className="absolute top-0 inset-x-0 p-5 sm:p-7 flex items-center justify-between gap-3 z-10">
          <div className="inline-flex items-center gap-3 px-3.5 py-2 rounded-xl bg-slate-950/75 border border-white/15 backdrop-blur-md">
            <img
              src="/assets/logo-bnpb.png"
              alt="Logo BNPB"
              draggable={false}
              className="w-7 h-7 object-contain shrink-0"
            />
            <div>
              <div className="text-xs font-bold tracking-wide text-white leading-tight">
                SIM-HUNTARA BNPB
              </div>
              <div className="text-[11px] text-orange-300 font-medium leading-tight">
                Provinsi Nusa Tenggara Timur
              </div>
            </div>
          </div>

          <div className="hidden sm:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-emerald-950/75 border border-emerald-400/25 backdrop-blur-md text-[11px] font-semibold text-emerald-200">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span>Portal Resmi Terproteksi</span>
          </div>
        </div>

        {/* Bottom Caption & 5-Slide Controls */}
        <div className="absolute bottom-0 inset-x-0 p-5 sm:p-8 lg:p-10 z-10 space-y-5">
          <div className="max-w-xl space-y-2.5">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-orange-600/90 text-white text-[10px] font-bold tracking-wider uppercase">
              <span>{currentSlide.number} / 05</span>
              <span>•</span>
              <span>{currentSlide.tag}</span>
            </div>
            <h2 className="font-display text-xl sm:text-2xl lg:text-3xl font-bold text-white leading-snug">
              {currentSlide.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed line-clamp-2 sm:line-clamp-none">
              {currentSlide.caption}
            </p>
            <div className="text-[11px] font-medium text-slate-300">{currentSlide.location}</div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/15">
            {/* 5 Slide Number Tabs */}
            <div className="flex items-center gap-1.5" role="tablist" aria-label="Pilih slide gambar">
              {LOGIN_SLIDES.map((s, idx) => {
                const isCurrent = idx === activeSlide;
                return (
                  <button
                    key={s.id}
                    type="button"
                    role="tab"
                    aria-selected={isCurrent}
                    aria-label={`Slide ${s.number}: ${s.title}`}
                    onClick={() => setActiveSlide(idx)}
                    className={`h-8 px-2.5 rounded-lg text-xs font-mono font-bold transition-all cursor-pointer ${
                      isCurrent
                        ? 'bg-orange-600 text-white shadow-sm'
                        : 'bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    {s.number}
                  </button>
                );
              })}
            </div>

            {/* Prev / Play-Pause / Next */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setActiveSlide((prev) => (prev - 1 + LOGIN_SLIDES.length) % LOGIN_SLIDES.length)
                }
                aria-label="Slide sebelumnya"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? 'Putar slide otomatis' : 'Jeda slide otomatis'}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
              </button>
              <button
                type="button"
                onClick={() => setActiveSlide((prev) => (prev + 1) % LOGIN_SLIDES.length)}
                aria-label="Slide berikutnya"
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Right: Hardened Authentication Panel */}
      <section className="relative flex-1 flex items-center justify-center p-5 sm:p-8 lg:p-12 bg-slate-50 overflow-hidden">
        {/* Subtle GPU-composited ambient orbs */}
        <div
          aria-hidden="true"
          className="huntara-bg-orb-a pointer-events-none absolute -top-24 -right-24 w-72 h-72 rounded-full bg-orange-200/45 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="huntara-bg-orb-b pointer-events-none absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-sky-200/45 blur-3xl"
        />

        <div className="relative z-10 w-full max-w-md space-y-5">
          <div className="bg-white border border-slate-200 rounded-2xl shadow-xl shadow-slate-900/5 p-6 sm:p-8 space-y-6">
            {/* Brand Header */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-2.5">
                  <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5 text-orange-400" />
                  </div>
                  <div>
                    <h1 className="font-display text-lg font-bold text-slate-900 leading-tight">
                      Masuk ke Sistem
                    </h1>
                    <p className="text-xs text-slate-500">Otentikasi Terproteksi SIM-HUNTARA NTT</p>
                  </div>
                </div>
                {blockedAttempts > 0 && (
                  <span
                    title="Percobaan klik kanan/inspeksi yang diblokir"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 border border-amber-200 text-[11px] font-semibold text-amber-800"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" />
                    <span>{blockedAttempts} blokir</span>
                  </span>
                )}
              </div>
            </div>

            {/* Lockout Banner */}
            {lockoutSeconds > 0 && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 flex items-start gap-3"
              >
                <Clock className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="text-xs space-y-1">
                  <div className="font-bold">Akses Login Dikunci Sementara</div>
                  <p className="text-red-700 leading-relaxed">
                    Terlalu banyak percobaan gagal. Silakan tunggu{' '}
                    <span className="font-mono font-bold">{formatCountdown(lockoutSeconds)}</span>{' '}
                    sebelum mencoba kembali.
                  </p>
                </div>
              </div>
            )}

            {/* Error Banner */}
            {errorMsg && lockoutSeconds === 0 && (
              <div
                role="alert"
                className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-2.5 text-xs"
              >
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <div className="font-semibold">{errorMsg}</div>
                  {remainingAttempts !== null && remainingAttempts > 0 && (
                    <div className="text-[11px] text-red-600">
                      Perlindungan brute-force aktif — penguncian otomatis setelah 5x gagal.
                    </div>
                  )}
                </div>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              {/* Anti-bot honeypot field (hidden from real users) */}
              <div className="hidden" aria-hidden="true">
                <label htmlFor="huntara_company_site">Situs Web Perusahaan</label>
                <input
                  id="huntara_company_site"
                  name="company_website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>

              <div>
                <label
                  htmlFor="login-username"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  Username atau Email
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                    <User className="w-4 h-4" />
                  </span>
                  <input
                    id="login-username"
                    type="text"
                    required
                    autoComplete="username"
                    maxLength={128}
                    disabled={submitting || lockoutSeconds > 0}
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Masukkan username"
                    className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 disabled:bg-slate-100 disabled:text-slate-400 transition-colors"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Password
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {showPassword ? 'Terlihat' : 'Disembunyikan'}
                  </span>
                </div>
                <div className="relative">
                  <span className="pointer-events-none absolute inset-y-0 left-0 pl-3.5 flex items-center text-slate-400">
                    <Lock className="w-4 h-4" />
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    maxLength={128}
                    disabled={submitting || lockoutSeconds > 0}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    onKeyUp={handleKeyModifiers}
                    onKeyDown={handleKeyModifiers}
                    placeholder="••••••••••••"
                    className="w-full pl-10 pr-11 py-2.5 text-sm bg-white border border-slate-300 rounded-xl text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 disabled:bg-slate-100 disabled:text-slate-400 transition-colors"
                  />
                  <span
                    role="button"
                    tabIndex={0}
                    aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    title={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                    onClick={togglePasswordVisibility}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        togglePasswordVisibility();
                      }
                    }}
                    className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-500 hover:text-slate-900 cursor-pointer select-none focus:outline-none focus-visible:text-orange-600"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>
                </div>

                {capsLockOn && (
                  <div className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Caps Lock aktif — periksa huruf besar/kecil password Anda.</span>
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submitting || lockoutSeconds > 0}
                className="w-full py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    <span>Memverifikasi Kredensial...</span>
                  </>
                ) : lockoutSeconds > 0 ? (
                  <>
                    <Clock className="w-4 h-4" />
                    <span>Dikunci ({formatCountdown(lockoutSeconds)})</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-orange-400" />
                    <span>Masuk ke Dashboard Huntara</span>
                  </>
                )}
              </button>
            </form>

            <PWAInstallButton variant="banner" />

            {/* Security Safeguards Summary */}
            <div className="pt-4 border-t border-slate-100 space-y-2.5">
              <div className="text-[11px] font-semibold text-slate-600 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>Lapisan Keamanan Siber Aktif</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-600">
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Verifikasi Kredensial Acak & Aman</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Anti Brute-Force (5x Maksimal)</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>Sesi Memori & Kunci Otomatis</span>
                </div>
                <div className="px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200/80 flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                  <span>
                    {securityConfig.blockRightClick
                      ? 'Blokir Klik Kanan & Inspeksi Aktif'
                      : 'Proteksi Browser Siap'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <p className="text-center text-[11px] text-slate-500">
            Sistem Informasi Manajemen Hunian Sementara · BNPB Provinsi NTT
          </p>
        </div>
      </section>
    </div>
  );
};
