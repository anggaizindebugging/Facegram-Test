import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Search, UserCheck, UserPlus } from 'lucide-react';
import {
  discoverUsers,
  followUser,
  unfollowUser,
  type DiscoverUserItem,
} from '../lib/firestoreFacegram';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';

export function ExplorePage() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [users, setUsers] = useState<DiscoverUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const fetchUsers = useCallback(
    async (search: string) => {
      if (!user) return;
      setLoading(true);
      try {
        const list = await discoverUsers(user.uid, search);
        setUsers(list);
      } finally {
        setLoading(false);
      }
    },
    [user]
  );

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchUsers(query);
    }, 150);
    return () => clearTimeout(timer);
  }, [query, fetchUsers]);

  const handleFollowToggle = async (target: DiscoverUserItem) => {
    if (!user) return;
    setBusyUid(target.uid);
    setFeedback(null);
    try {
      if (target.following_status === 'not-following') {
        const res = await followUser(user, target);
        setFeedback(res.message);
      } else {
        const msg = await unfollowUser(user.uid, target.uid);
        setFeedback(msg);
      }
      await fetchUsers(query);
    } finally {
      setBusyUid(null);
    }
  };

  if (!user) return null;

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Jelajah Pengguna</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Temukan pengguna publik maupun privat dan kelola relasi follow Anda.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Cari pengguna"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari nama atau username..."
            className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="px-4 py-3 bg-blue-50 border border-blue-200 rounded-lg text-sm text-blue-800"
        >
          {feedback}
        </div>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {[1, 2, 3].map((i) => (
            <div key={i} className="p-5 flex items-center gap-4 animate-pulse">
              <div className="w-11 h-11 rounded-full bg-slate-200" />
              <div className="flex-1 space-y-2">
                <div className="h-3.5 w-36 bg-slate-200 rounded" />
                <div className="h-3 w-56 bg-slate-100 rounded" />
              </div>
            </div>
          ))}
        </div>
      ) : users.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600">
            Tidak ada pengguna yang cocok dengan pencarian &ldquo;{query}&rdquo;.
          </p>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {users.map((person) => (
            <div
              key={person.uid}
              data-testid={`user-row-${person.username}`}
              className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <Link
                to={`/profile/${person.username}`}
                className="flex items-start gap-3.5 min-w-0 group"
              >
                <Avatar name={person.full_name} src={person.avatar_url || null} size="md" />
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-display font-semibold text-sm text-slate-900 group-hover:text-blue-600 truncate">
                      {person.full_name}
                    </span>
                    {person.is_private && (
                      <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-label="Akun privat" />
                    )}
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 tabular-nums">
                    <span>@{person.username}</span>
                    <span aria-hidden="true">·</span>
                    <span>{person.followers_count} followers</span>
                    <span aria-hidden="true">·</span>
                    <span>{person.is_private ? 'Privat' : 'Publik'}</span>
                  </div>
                  {person.bio && (
                    <p className="text-xs text-slate-600 mt-1.5 line-clamp-2">{person.bio}</p>
                  )}
                </div>
              </Link>

              <div className="shrink-0 flex items-center gap-2">
                <Link
                  to={`/profile/${person.username}`}
                  className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap"
                >
                  Lihat Profil
                </Link>

                {!person.is_your_account && (
                  <button
                    type="button"
                    disabled={busyUid === person.uid}
                    onClick={() => handleFollowToggle(person)}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                      person.following_status === 'following'
                        ? 'text-slate-700 bg-slate-100 hover:bg-red-50 hover:text-red-700'
                        : person.following_status === 'requested'
                          ? 'text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100'
                          : 'text-white bg-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {person.following_status === 'following' ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        Mengikuti
                      </>
                    ) : person.following_status === 'requested' ? (
                      'Permintaan Terkirim'
                    ) : (
                      <>
                        <UserPlus className="w-3.5 h-3.5" />
                        Ikuti
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
