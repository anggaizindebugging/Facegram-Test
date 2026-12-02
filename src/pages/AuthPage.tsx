import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowRight, Lock, UserCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const DEMO_ACCOUNTS = [
  {
    username: 'nadia_putri',
    label: 'Nadia Putri',
    note: 'Akun Publik · Mengikuti Bima',
  },
  {
    username: 'bima_pratama',
    label: 'Bima Pratama',
    note: 'Akun Publik · Mengikuti Nadia',
  },
  {
    username: 'sari_lestari',
    label: 'Sari Lestari',
    note: 'Akun Privat · Proteksi Follower',
  },
];

export function AuthPage() {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Login fields
  const [loginUsername, setLoginUsername] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Register fields
  const [fullName, setFullName] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [bio, setBio] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const handleLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await login(loginUsername, loginPassword);
      navigate('/feed');
    } catch (err) {
      if (axios.isAxiosError(err)) {
        if (err.response?.data?.message) {
          setErrorMessage(err.response.data.message);
        } else if (err.response?.status) {
          setErrorMessage(`Gagal masuk (HTTP ${err.response.status}).`);
        } else {
          setErrorMessage('Gagal masuk. Periksa koneksi server Anda.');
        }
      } else {
        setErrorMessage('Gagal masuk. Periksa koneksi server Anda.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegisterSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await register({
        full_name: fullName,
        username: regUsername,
        bio,
        password: regPassword,
        is_private: isPrivate,
      });
      navigate('/feed');
    } catch (err) {
      if (axios.isAxiosError(err)) {
        if (err.response?.data?.message) {
          setErrorMessage(err.response.data.message);
        } else if (err.response?.status) {
          setErrorMessage(`Registrasi gagal (HTTP ${err.response.status}).`);
        } else {
          setErrorMessage('Gagal mendaftar. Periksa koneksi server Anda.');
        }
        if (err.response?.data?.errors) {
          setFieldErrors(err.response.data.errors);
        }
      } else {
        setErrorMessage('Gagal mendaftar. Periksa koneksi server Anda.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = async (username: string) => {
    setErrorMessage(null);
    setFieldErrors({});
    setSubmitting(true);
    try {
      await login(username, 'password123');
      navigate('/feed');
    } catch (err) {
      if (axios.isAxiosError(err)) {
        if (err.response?.data?.message) {
          setErrorMessage(err.response.data.message);
        } else if (err.response?.status) {
          setErrorMessage(`Gagal masuk dengan akun demo (HTTP ${err.response.status}).`);
        } else {
          setErrorMessage('Gagal masuk dengan akun demo.');
        }
      } else {
        setErrorMessage('Gagal masuk dengan akun demo.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
        {/* Left editorial overview */}
        <section className="lg:col-span-6 space-y-8">
          <div className="space-y-4">
            <p className="text-sm font-medium text-blue-600">
              Soal Praktik Web Technologies · LKS SMK 2025
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 [text-wrap:balance]">
              Facegram: Media Sosial dengan REST API, Proteksi Privasi, dan ER Diagram
            </h1>
            <p className="text-base leading-relaxed text-slate-600 max-w-xl">
              Aplikasi referensi nyata yang mengimplementasikan seluruh modul autentikasi Bearer
              Token, unggah postingan bergambar, relasi follow/unfollow, proteksi akun privat,
              serta skema database relasional.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Masuk Cepat Akun Demo
              </h2>
              <span className="text-xs font-mono text-slate-500">password: password123</span>
            </div>
            <div className="divide-y divide-slate-100">
              {DEMO_ACCOUNTS.map((acc) => (
                <div
                  key={acc.username}
                  className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-slate-900">{acc.label}</span>
                      <span className="text-xs font-mono text-slate-500">@{acc.username}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{acc.note}</p>
                  </div>
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleDemoLogin(acc.username)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    Masuk sebagai @{acc.username}
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <Link
              to="/reference"
              className="inline-flex items-center gap-2 font-medium text-blue-600 hover:text-blue-700"
            >
              Lihat ER Diagram, Kode Laravel 10 &amp; Rubrik Juri
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </section>

        {/* Right auth card */}
        <section className="lg:col-span-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-lg mx-auto lg:ml-auto">
            {/* Mode switcher */}
            <div
              role="tablist"
              aria-label="Pilih mode autentikasi"
              className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg mb-6"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'login'}
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                  setFieldErrors({});
                }}
                className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Masuk
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'register'}
                onClick={() => {
                  setMode('register');
                  setErrorMessage(null);
                  setFieldErrors({});
                }}
                className={`py-2 text-sm font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Daftar Akun
              </button>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
              >
                {errorMessage}
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-username"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Username
                  </label>
                  <input
                    id="login-username"
                    type="text"
                    required
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    placeholder="nadia_putri"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Masukkan password"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Memproses...' : 'Masuk ke Facegram'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="reg-fullname"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Nama Lengkap
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Rani Wijaya"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  {fieldErrors.full_name && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.full_name[0]}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-username"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Username
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    required
                    value={regUsername}
                    onChange={(e) => setRegUsername(e.target.value)}
                    placeholder="rani_wijaya"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  {fieldErrors.username && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.username[0]}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-bio"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Bio Singkat (Opsional)
                  </label>
                  <input
                    id="reg-bio"
                    type="text"
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Peserta LKS Web Technologies 2025"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  {fieldErrors.bio && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.bio[0]}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-sm font-medium text-slate-700 mb-1.5"
                  >
                    Password
                  </label>
                  <input
                    id="reg-password"
                    type="password"
                    required
                    minLength={6}
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                  />
                  {fieldErrors.password && (
                    <p className="mt-1 text-xs text-red-600">{fieldErrors.password[0]}</p>
                  )}
                </div>

                <label className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-lg cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPrivate}
                    onChange={(e) => setIsPrivate(e.target.checked)}
                    className="mt-0.5 w-4 h-4 text-blue-600 rounded border-slate-300"
                  />
                  <div className="text-xs">
                    <span className="font-semibold text-slate-900 inline-flex items-center gap-1">
                      <Lock className="w-3.5 h-3.5 text-slate-600" />
                      Aktifkan Akun Privat
                    </span>
                    <p className="text-slate-600 mt-0.5">
                      Postingan Anda hanya dapat dilihat oleh follower yang sudah disetujui.
                    </p>
                  </div>
                </label>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                >
                  {submitting ? 'Mendaftarkan...' : 'Daftar & Masuk'}
                </button>
              </form>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
