import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function Navbar() {
  const { isAuthenticated, user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/auth');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `whitespace-nowrap shrink-0 text-sm font-medium transition-colors py-1 border-b-2 ${
      isActive
        ? 'text-slate-900 border-blue-600'
        : 'text-slate-600 border-transparent hover:text-slate-900'
    }`;

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <NavLink
          to={isAuthenticated ? '/feed' : '/auth'}
          className="font-display text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          Facegram
        </NavLink>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label="Navigasi utama"
          className="flex items-center gap-4 sm:gap-6 overflow-x-auto no-scrollbar"
        >
          {isAuthenticated && user ? (
            <>
              <NavLink to="/feed" className={navLinkClass}>
                Newsfeed
              </NavLink>
              <NavLink to="/explore" className={navLinkClass}>
                Jelajah
              </NavLink>
              <NavLink to="/upload" className={navLinkClass}>
                Buat Post
              </NavLink>
              <NavLink to={`/profile/${user.username}`} className={navLinkClass}>
                Profil
              </NavLink>
            </>
          ) : (
            <NavLink to="/auth" className={navLinkClass}>
              Autentikasi
            </NavLink>
          )}
          <NavLink to="/reference" className={navLinkClass}>
            ER &amp; Referensi
          </NavLink>
        </nav>

        {/* Zone 3: Single primary action button */}
        <div className="shrink-0">
          {isAuthenticated ? (
            <button
              type="button"
              onClick={handleLogout}
              className="px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Keluar
            </button>
          ) : (
            <NavLink
              to="/auth"
              className="inline-block px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              Masuk
            </NavLink>
          )}
        </div>
      </div>
    </header>
  );
}
