import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Check, Globe, Lock, Pencil, Plus, UserCheck, UserPlus, X } from 'lucide-react';
import {
  acceptFollowRequest,
  deletePost,
  followUser,
  getUserProfileByUsername,
  rejectFollowRequest,
  unfollowUser,
  updatePostCaption,
  type FacegramProfilePayload,
} from '../lib/firestoreFacegram';
import { useAuth } from '../context/AuthContext';
import { Avatar } from '../components/Avatar';
import { PostCard } from '../components/PostCard';
import { FACEGRAM_LIMITS } from '../shared/validationConstants';

type ProfileTab = 'posts' | 'followers' | 'following';

export function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const { user: currentUser, updateProfile } = useAuth();
  const [profile, setProfile] = useState<FacegramProfilePayload | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>('posts');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Inline Edit Profile state
  const [editingProfile, setEditingProfile] = useState(false);
  const [editFullName, setEditFullName] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editPrivate, setEditPrivate] = useState(false);
  const [profileMsg, setProfileMsg] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    if (!username || !currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const data = await getUserProfileByUsername(currentUser.uid, username);
      if (!data) {
        setError('Profil pengguna tidak ditemukan.');
        setProfile(null);
      } else {
        setProfile(data);
      }
    } catch {
      setError('Profil pengguna tidak ditemukan.');
    } finally {
      setLoading(false);
    }
  }, [username, currentUser]);

  useEffect(() => {
    setActiveTab('posts');
    setEditingProfile(false);
    loadProfile();
  }, [loadProfile]);

  const handleFollowAction = async () => {
    if (!profile || !currentUser) return;
    setBusyAction(true);
    try {
      if (profile.following_status === 'not-following') {
        await followUser(currentUser, profile.user);
      } else {
        await unfollowUser(currentUser.uid, profile.user.uid);
      }
      await loadProfile();
    } finally {
      setBusyAction(false);
    }
  };

  const handleTogglePrivacy = async () => {
    if (!profile || !profile.is_your_account) return;
    setBusyAction(true);
    setProfileMsg(null);
    try {
      await updateProfile({
        full_name: profile.user.full_name,
        bio: profile.user.bio,
        is_private: !profile.user.is_private,
      });
      await loadProfile();
    } finally {
      setBusyAction(false);
    }
  };

  const openEditProfile = () => {
    if (!profile) return;
    setEditFullName(profile.user.full_name);
    setEditBio(profile.user.bio);
    setEditPrivate(profile.user.is_private);
    setProfileMsg(null);
    setEditingProfile(true);
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setBusyAction(true);
    setProfileMsg(null);
    try {
      await updateProfile({
        full_name: editFullName,
        bio: editBio,
        is_private: editPrivate,
      });
      setEditingProfile(false);
      setProfileMsg('Profil berhasil diperbarui di Cloud Firestore.');
      await loadProfile();
    } catch (err) {
      setProfileMsg(err instanceof Error ? err.message : 'Gagal memperbarui profil.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleAcceptRequest = async (requesterUid: string) => {
    if (!currentUser) return;
    setBusyAction(true);
    try {
      await acceptFollowRequest(currentUser.uid, requesterUid);
      await loadProfile();
    } finally {
      setBusyAction(false);
    }
  };

  const handleRejectRequest = async (requesterUid: string) => {
    if (!currentUser) return;
    setBusyAction(true);
    try {
      await rejectFollowRequest(currentUser.uid, requesterUid);
      await loadProfile();
    } finally {
      setBusyAction(false);
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!currentUser) return;
    await deletePost(postId, currentUser.uid);
    await loadProfile();
  };

  const handleUpdateCaption = async (postId: string, caption: string) => {
    await updatePostCaption(postId, caption);
    await loadProfile();
  };

  if (!currentUser) return null;

  if (loading) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white border border-slate-200 rounded-xl p-8 animate-pulse space-y-4">
          <div className="flex items-center gap-5">
            <div className="w-20 h-20 rounded-full bg-slate-200" />
            <div className="space-y-2 flex-1">
              <div className="h-5 w-44 bg-slate-200 rounded" />
              <div className="h-4 w-64 bg-slate-100 rounded" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (error || !profile) {
    return (
      <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <h1 className="font-display text-xl font-bold text-slate-900">
            {error || 'User tidak ditemukan'}
          </h1>
          <Link
            to="/explore"
            className="inline-block px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg"
          >
            Kembali ke Jelajah
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Profile Header Card */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
          <div className="flex items-start gap-5">
            <Avatar name={profile.user.full_name} src={profile.user.avatar_url || null} size="lg" />
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold text-slate-900">
                  {profile.user.full_name}
                </h1>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-600">
                  {profile.user.is_private ? (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Akun Privat
                    </>
                  ) : (
                    <>
                      <Globe className="w-3.5 h-3.5" />
                      Akun Publik
                    </>
                  )}
                </span>
              </div>
              <p className="text-sm font-mono text-slate-500">@{profile.user.username}</p>
              {profile.user.bio && (
                <p className="text-sm text-slate-700 max-w-xl pt-1">{profile.user.bio}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {profile.is_your_account ? (
              <>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={openEditProfile}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Profil
                </button>
                <button
                  type="button"
                  disabled={busyAction}
                  onClick={handleTogglePrivacy}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  {profile.user.is_private ? (
                    <>
                      <Globe className="w-3.5 h-3.5" />
                      Ubah ke Publik
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      Set Akun Privat
                    </>
                  )}
                </button>
                <Link
                  to="/upload"
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Buat Post
                </Link>
              </>
            ) : (
              <button
                type="button"
                disabled={busyAction}
                onClick={handleFollowAction}
                className={`inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                  profile.following_status === 'following'
                    ? 'text-slate-700 bg-slate-100 hover:bg-red-50 hover:text-red-700'
                    : profile.following_status === 'requested'
                      ? 'text-amber-800 bg-amber-50 border border-amber-200 hover:bg-amber-100'
                      : 'text-white bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {profile.following_status === 'following' ? (
                  <>
                    <UserCheck className="w-4 h-4" />
                    Mengikuti
                  </>
                ) : profile.following_status === 'requested' ? (
                  'Permintaan Terkirim (Batalkan)'
                ) : (
                  <>
                    <UserPlus className="w-4 h-4" />
                    Ikuti
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {profileMsg && (
          <div className="px-4 py-2.5 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-800">
            {profileMsg}
          </div>
        )}

        {editingProfile && profile.is_your_account && (
          <form
            onSubmit={handleSaveProfile}
            className="p-4 bg-slate-50 border border-slate-200 rounded-xl space-y-3"
          >
            <h2 className="font-display text-sm font-semibold text-slate-900">Edit Profil Anda</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  minLength={FACEGRAM_LIMITS.FULL_NAME_MIN}
                  maxLength={FACEGRAM_LIMITS.FULL_NAME_MAX}
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Bio Singkat</label>
                <input
                  type="text"
                  maxLength={FACEGRAM_LIMITS.BIO_MAX}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg"
                />
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={editPrivate}
                onChange={(e) => setEditPrivate(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
              Akun Privat (butuh persetujuan follower)
            </label>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingProfile(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={busyAction}
                className="px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {busyAction ? 'Menyimpan...' : 'Simpan Perubahan'}
              </button>
            </div>
          </form>
        )}

        {/* Metrics & Tab Switcher */}
        <div className="pt-5 border-t border-slate-100 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('posts')}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer tabular-nums ${
              activeTab === 'posts'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {profile.can_view_posts ? `${profile.posts_count} Postingan` : 'Postingan'}
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('followers')}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer tabular-nums ${
              activeTab === 'followers'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {profile.followers_count} Followers
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('following')}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer tabular-nums ${
              activeTab === 'following'
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            {profile.following_count} Following
          </button>
        </div>
      </section>

      {/* Pending Follow Requests (Own Private Account) */}
      {profile.is_your_account &&
        profile.pending_requests &&
        profile.pending_requests.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
            <h2 className="font-display text-sm font-semibold text-slate-900">
              Permintaan Follow Masuk ({profile.pending_requests.length})
            </h2>
            <ul className="divide-y divide-slate-100">
              {profile.pending_requests.map((reqUser) => (
                <li
                  key={reqUser.uid}
                  className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-4"
                >
                  <Link
                    to={`/profile/${reqUser.username}`}
                    className="flex items-center gap-3 min-w-0"
                  >
                    <Avatar name={reqUser.full_name} src={reqUser.avatar_url || null} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {reqUser.full_name}
                      </p>
                      <p className="text-xs text-slate-500">@{reqUser.username}</p>
                    </div>
                  </Link>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleAcceptRequest(reqUser.uid)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Terima
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => handleRejectRequest(reqUser.uid)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      Tolak
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

      {/* Tab Content */}
      {activeTab === 'posts' && (
        <section className="space-y-6">
          {!profile.can_view_posts ? (
            <div
              data-testid="private-account-lock"
              className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3"
            >
              <div className="w-12 h-12 rounded-full bg-slate-100 text-slate-700 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Akun Ini Bersifat Privat
              </h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Postingan milik @{profile.user.username} disembunyikan. Ikuti akun ini dan tunggu
                persetujuan pemilik akun untuk melihat foto dan caption-nya.
              </p>
            </div>
          ) : profile.posts.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
              <p className="font-display text-base font-semibold text-slate-900">
                Belum ada postingan
              </p>
              <p className="text-sm text-slate-600">
                {profile.is_your_account
                  ? 'Mulai bagikan foto pertama Anda melalui halaman Buat Post.'
                  : `@${profile.user.username} belum mengunggah postingan apa pun.`}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {profile.posts.map((post) => (
                <PostCard
                  key={post.id}
                  post={post}
                  currentUserUid={currentUser.uid}
                  onDelete={profile.is_your_account ? handleDeletePost : undefined}
                  onUpdateCaption={profile.is_your_account ? handleUpdateCaption : undefined}
                />
              ))}
            </div>
          )}
        </section>
      )}

      {activeTab === 'followers' && (
        <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {profile.followers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">Belum ada followers.</div>
          ) : (
            profile.followers.map((person) => (
              <Link
                key={person.uid}
                to={`/profile/${person.username}`}
                className="p-4 flex items-center gap-3 hover:bg-slate-50 transition-colors"
              >
                <Avatar name={person.full_name} src={person.avatar_url || null} size="sm" />
                <div>
                  <p className="text-sm font-medium text-slate-900">{person.full_name}</p>
                  <p className="text-xs text-slate-500">@{person.username}</p>
                </div>
              </Link>
            ))
          )}
        </section>
      )}

      {activeTab === 'following' && (
        <section className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
          {profile.following.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-600">
              Belum mengikuti pengguna mana pun.
            </div>
          ) : (
            profile.following.map((person) => (
              <Link
                key={person.uid}
                to={`/profile/${person.username}`}
                className="p-4 flex items-center gap-3 hover:bg-slate-50 transition-colors"
              >
                <Avatar name={person.full_name} src={person.avatar_url || null} size="sm" />
                <div>
                  <p className="text-sm font-medium text-slate-900">{person.full_name}</p>
                  <p className="text-xs text-slate-500">@{person.username}</p>
                </div>
              </Link>
            ))
          )}
        </section>
      )}
    </main>
  );
}
