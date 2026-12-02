import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, UserPlus } from 'lucide-react';
import {
  deletePost,
  discoverUsers,
  followUser,
  getFollowingList,
  getVisibleFeedPosts,
  unfollowUser,
  updatePostCaption,
  type DiscoverUserItem,
  type FacegramFollowingItem,
  type FacegramPost,
} from '../lib/firestoreFacegram';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';

export function FeedPage() {
  const { user } = useAuth();
  const [posts, setPosts] = useState<FacegramPost[]>([]);
  const [following, setFollowing] = useState<FacegramFollowingItem[]>([]);
  const [suggestions, setSuggestions] = useState<DiscoverUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const loadFeedData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);
    try {
      const [feedPosts, followingList, allUsers] = await Promise.all([
        getVisibleFeedPosts(user.uid),
        getFollowingList(user.uid),
        discoverUsers(user.uid),
      ]);
      setPosts(feedPosts);
      setFollowing(followingList);
      setSuggestions(
        allUsers.filter((u) => !u.is_your_account && u.following_status === 'not-following')
      );
    } catch {
      setError('Gagal memuat newsfeed. Coba muat ulang halaman.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadFeedData();
  }, [loadFeedData]);

  const handleDeletePost = async (postId: string) => {
    if (!user) return;
    await deletePost(postId, user.uid);
    setPosts((prev) => prev.filter((p) => p.id !== postId));
  };

  const handleUpdateCaption = async (postId: string, caption: string) => {
    await updatePostCaption(postId, caption);
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, caption: caption.trim() } : p))
    );
  };

  const handleFollowSuggestion = async (target: DiscoverUserItem) => {
    if (!user) return;
    setBusyUid(target.uid);
    try {
      await followUser(user, target);
      await loadFeedData();
    } finally {
      setBusyUid(null);
    }
  };

  const handleUnfollow = async (targetUid: string) => {
    if (!user) return;
    setBusyUid(targetUid);
    try {
      await unfollowUser(user.uid, targetUid);
      await loadFeedData();
    } finally {
      setBusyUid(null);
    }
  };

  if (!user) return null;

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Feed Column */}
        <section className="lg:col-span-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="font-display text-2xl font-bold text-slate-900">Newsfeed</h1>
              <p className="text-sm text-slate-600 mt-0.5">
                Menampilkan postingan Anda dan pengguna yang Anda ikuti.
              </p>
            </div>
            <Link
              to="/upload"
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Buat Post
            </Link>
          </div>

          {error && (
            <div
              role="alert"
              className="p-4 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700"
            >
              {error}
            </div>
          )}

          {loading ? (
            <div className="space-y-6" aria-busy="true">
              {[1, 2].map((n) => (
                <div
                  key={n}
                  className="bg-white border border-slate-200 rounded-xl overflow-hidden animate-pulse"
                >
                  <div className="p-5 flex items-center gap-3">
                    <div className="w-11 h-11 rounded-full bg-slate-200" />
                    <div className="space-y-2 flex-1">
                      <div className="h-3.5 w-32 bg-slate-200 rounded" />
                      <div className="h-3 w-24 bg-slate-100 rounded" />
                    </div>
                  </div>
                  <div className="aspect-[4/3] bg-slate-100" />
                  <div className="p-5">
                    <div className="h-3.5 w-3/4 bg-slate-200 rounded" />
                  </div>
                </div>
              ))}
            </div>
          ) : posts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Belum ada postingan di Newsfeed
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Buat postingan pertama Anda atau ikuti pengguna lain melalui halaman Jelajah agar
                unggahan mereka muncul di sini.
              </p>
              <div className="pt-2 flex items-center justify-center gap-3">
                <Link
                  to="/upload"
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors"
                >
                  Buat Post Pertama
                </Link>
                <Link
                  to="/explore"
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Jelajah Pengguna
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUserUid={user.uid}
                  onDelete={handleDeletePost}
                  onUpdateCaption={handleUpdateCaption}
                />
              ))}
            </div>
          )}
        </section>

        {/* Right Sidebar */}
        <aside className="lg:col-span-4 space-y-6">
          {/* Active User Card */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <Link to={`/profile/${user.username}`} className="flex items-center gap-3 group">
              <Avatar name={user.full_name} src={user.avatar_url || null} size="md" />
              <div className="min-w-0">
                <p className="font-display font-semibold text-sm text-slate-900 group-hover:text-blue-600 truncate">
                  {user.full_name}
                </p>
                <p className="text-xs text-slate-500 truncate">
                  @{user.username} · {user.is_private ? 'Akun Privat' : 'Akun Publik'}
                </p>
              </div>
            </Link>
            <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
              <span>Mengikuti</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">
                {following.filter((f) => !f.is_requested).length} akun
              </span>
            </div>
          </div>

          {/* Following List */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Daftar Following
              </h2>
              <Link to="/explore" className="text-xs font-medium text-blue-600 hover:text-blue-700">
                Semua
              </Link>
            </div>
            {following.length === 0 ? (
              <p className="text-xs text-slate-500">Anda belum mengikuti siapa pun.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {following.map((person) => (
                  <li
                    key={person.uid}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <Link
                      to={`/profile/${person.username}`}
                      className="flex items-center gap-2.5 min-w-0 group"
                    >
                      <Avatar name={person.full_name} src={person.avatar_url || null} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 group-hover:text-blue-600 truncate">
                          {person.full_name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          @{person.username}
                          {person.is_requested ? ' · Menunggu persetujuan' : ''}
                        </p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      disabled={busyUid === person.uid}
                      onClick={() => handleUnfollow(person.uid)}
                      className="px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {person.is_requested ? 'Batalkan' : 'Unfollow'}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Suggestions */}
          {suggestions.length > 0 && (
            <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <h2 className="font-display text-sm font-semibold text-slate-900">
                Saran Pengguna
              </h2>
              <ul className="divide-y divide-slate-100">
                {suggestions.map((person) => (
                  <li
                    key={person.uid}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <Link
                      to={`/profile/${person.username}`}
                      className="flex items-center gap-2.5 min-w-0 group"
                    >
                      <Avatar name={person.full_name} src={person.avatar_url || null} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 group-hover:text-blue-600 truncate">
                          {person.full_name}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          @{person.username} · {person.is_private ? 'Privat' : 'Publik'}
                        </p>
                      </div>
                    </Link>
                    <button
                      type="button"
                      disabled={busyUid === person.uid}
                      onClick={() => handleFollowSuggestion(person)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      Ikuti
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </main>
  );
}
