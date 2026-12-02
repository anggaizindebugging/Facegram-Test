import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Database, Lock, LogOut } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isUsernameAvailable } from '../lib/firestoreFacegram';
import { FACEGRAM_LIMITS } from '../shared/validationConstants';

export function AuthPage() {
  const {
    firebaseUser,
    needsProfileSetup,
    isAuthenticated,
    signInWithGoogle,
    completeProfileSetup,
    logout,
  } = useAuth();
  const navigate = useNavigate();

  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [bio, setBio] = useState('');
  const [isPrivate, setIsPrivate] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [usernameStatus, setUsernameStatus] = useState<'idle' | 'checking' | 'ok' | 'taken'>('idle');

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/feed', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  useEffect(() => {
    if (firebaseUser && needsProfileSetup) {
      const display = firebaseUser.displayName?.trim() || '';
      if (display && !fullName) {
        setFullName(display.slice(0, FACEGRAM_LIMITS.FULL_NAME_MAX));
      }
      if (!username) {
        const rawHandle = (firebaseUser.email?.split('@')[0] || display || 'user')
          .toLowerCase()
          .replace(/[^a-z0-9_.]/g, '_')
          .slice(0, 20);
        setUsername(rawHandle.length >= 3 ? rawHandle : `${rawHandle}_fg`);
      }
    }
  }, [firebaseUser, needsProfileSetup, fullName, username]);

  useEffect(() => {
    const clean = username.trim().toLowerCase();
    if (!needsProfileSetup || !FACEGRAM_LIMITS.USERNAME_PATTERN.test(clean)) {
      setUsernameStatus('idle');
      return;
    }
    let cancelled = false;
    setUsernameStatus('checking');
    const timer = setTimeout(async () => {
      try {
        const available = await isUsernameAvailable(clean);
        if (!cancelled) {
          setUsernameStatus(available ? 'ok' : 'taken');
        }
      } catch {
        if (!cancelled) setUsernameStatus('idle');
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [username, needsProfileSetup]);

  const handleGoogleSignIn = async () => {
    setErrorMessage(null);
    setSubmitting(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (msg.includes('popup-closed-by-user')) {
        setErrorMessage('Jendela login Google ditutup sebelum selesai.');
      } else if (msg.includes('unauthorized-domain')) {
        setErrorMessage(
          'Domain ini belum terdaftar di Authorized Domains Firebase Console (Authentication → Settings).'
        );
      } else {
        setErrorMessage(msg);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleProfileSetupSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSubmitting(true);
    try {
      await completeProfileSetup({
        full_name: fullName,
        username,
        bio,
        is_private: isPrivate,
      });
      navigate('/feed');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal menyimpan profil.');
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
              Facegram: Media Sosial dengan Database Permanen, Proteksi Privasi, dan ER Diagram
            </h1>
            <p className="text-base leading-relaxed text-slate-600 max-w-xl">
              Aplikasi referensi nyata yang menyimpan akun, postingan bergambar, dan relasi
              follow/unfollow secara permanen di Cloud Firestore, lengkap dengan proteksi akun
              privat dan halaman referensi ER Diagram serta Laravel 10.
            </p>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center gap-2.5">
              <Database className="w-5 h-5 text-blue-600 shrink-0" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Penyimpanan Permanen &amp; Terkelola
              </h2>
            </div>
            <ul className="space-y-2.5 text-sm text-slate-600">
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Akun pengguna, postingan, dan status follow tersimpan permanen di Cloud Firestore
                  lintas sesi maupun deployment.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Anda dapat mengedit profil, mengubah caption atau menghapus post langsung di
                  aplikasi, maupun mengelola dokumen langsung di Firebase Console.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Akun privat tetap terlindungi langsung di level aturan keamanan database sehingga
                  postingan hanya terlihat oleh follower yang disetujui.
                </span>
              </li>
            </ul>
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
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 max-w-lg mx-auto lg:ml-auto space-y-6">
            {errorMessage && (
              <div
                role="alert"
                className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700"
              >
                {errorMessage}
              </div>
            )}

            {needsProfileSetup && firebaseUser ? (
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <h2 className="font-display text-lg font-bold text-slate-900">
                      Lengkapi Profil Facegram
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Terhubung sebagai {firebaseUser.email}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={logout}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 rounded-lg cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Ganti Akun
                  </button>
                </div>

                <form onSubmit={handleProfileSetupSubmit} className="space-y-4">
                  <div>
                    <label
                      htmlFor="setup-fullname"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Nama Lengkap
                    </label>
                    <input
                      id="setup-fullname"
                      type="text"
                      required
                      minLength={FACEGRAM_LIMITS.FULL_NAME_MIN}
                      maxLength={FACEGRAM_LIMITS.FULL_NAME_MAX}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Rani Wijaya"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="setup-username"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Username Unik
                    </label>
                    <input
                      id="setup-username"
                      type="text"
                      required
                      minLength={FACEGRAM_LIMITS.USERNAME_MIN}
                      maxLength={FACEGRAM_LIMITS.USERNAME_MAX}
                      value={username}
                      onChange={(e) => setUsername(e.target.value.toLowerCase())}
                      placeholder="rani_wijaya"
                      className="w-full px-3.5 py-2.5 text-sm font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                      {usernameStatus === 'checking'
                        ? 'Memeriksa ketersediaan username...'
                        : usernameStatus === 'ok'
                          ? 'Username tersedia.'
                          : usernameStatus === 'taken'
                            ? 'Username ini sudah digunakan. Pilih username lain.'
                            : '3–24 karakter huruf kecil, angka, titik, atau garis bawah.'}
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="setup-bio"
                      className="block text-sm font-medium text-slate-700 mb-1.5"
                    >
                      Bio Singkat (Opsional)
                    </label>
                    <input
                      id="setup-bio"
                      type="text"
                      maxLength={FACEGRAM_LIMITS.BIO_MAX}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Peserta LKS Web Technologies 2025"
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
                    />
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
                    disabled={submitting || usernameStatus === 'taken'}
                    className="w-full py-2.5 px-4 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {submitting ? 'Menyimpan Profil...' : 'Simpan Profil & Masuk'}
                  </button>
                </form>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="space-y-2">
                  <h2 className="font-display text-xl font-bold text-slate-900">
                    Masuk atau Daftar ke Facegram
                  </h2>
                  <p className="text-sm text-slate-600">
                    Gunakan akun Google Anda untuk login atau membuat profil Facegram baru. Semua
                    data tersimpan permanen dan terikat dengan akun Anda.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleGoogleSignIn}
                  className="w-full flex items-center justify-center gap-3 py-3 px-4 text-sm font-semibold text-slate-900 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg shadow-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  {submitting ? 'Menghubungkan ke Google...' : 'Masuk / Daftar dengan Google'}
                </button>

                <p className="text-xs text-slate-500 leading-relaxed">
                  Pengguna baru akan diminta memilih <span className="font-mono">@username</span>{' '}
                  unik satu kali setelah memilih akun Google.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </main>
  );
}
