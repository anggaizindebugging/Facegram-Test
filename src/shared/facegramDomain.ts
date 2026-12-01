export interface UserRecord {
  id: number;
  full_name: string;
  username: string;
  bio: string;
  avatar_url: string | null;
  is_private: boolean;
  password_hash: string;
  created_at: string;
}

export interface PublicUser {
  id: number;
  full_name: string;
  username: string;
  bio: string;
  avatar_url: string | null;
  is_private: boolean;
  created_at: string;
}

export interface PostRecord {
  id: number;
  user_id: number;
  caption: string;
  created_at: string;
}

export interface AttachmentRecord {
  id: number;
  post_id: number;
  storage_path: string;
  created_at: string;
}

export interface FollowRecord {
  id: number;
  follower_id: number;
  following_id: number;
  is_accepted: boolean;
  created_at: string;
}

export interface TokenRecord {
  token: string;
  user_id: number;
  created_at: string;
}

export interface FacegramDatabase {
  next_user_id: number;
  next_post_id: number;
  next_attachment_id: number;
  next_follow_id: number;
  users: UserRecord[];
  posts: PostRecord[];
  attachments: AttachmentRecord[];
  follows: FollowRecord[];
  tokens: TokenRecord[];
}

export interface HydratedPost {
  id: number;
  caption: string;
  created_at: string;
  user: PublicUser;
  attachments: AttachmentRecord[];
}

export interface FollowingListItem extends PublicUser {
  is_requested: boolean;
}

export interface UserProfilePayload {
  user: PublicUser;
  is_your_account: boolean;
  following_status: 'not-following' | 'requested' | 'following';
  posts_count: number;
  followers_count: number;
  following_count: number;
  can_view_posts: boolean;
  posts: HydratedPost[];
  followers: PublicUser[];
  following: PublicUser[];
  pending_requests?: PublicUser[];
}

export function sanitizeUser(user: UserRecord): PublicUser {
  return {
    id: user.id,
    full_name: user.full_name,
    username: user.username,
    bio: user.bio,
    avatar_url: user.avatar_url,
    is_private: user.is_private,
    created_at: user.created_at,
  };
}

export interface RegisterValidationResult {
  valid: boolean;
  errors: Record<string, string[]>;
  normalized?: {
    full_name: string;
    username: string;
    bio: string;
    password: string;
    is_private: boolean;
  };
}

export function validateRegistrationInput(input: {
  full_name?: unknown;
  username?: unknown;
  bio?: unknown;
  password?: unknown;
  is_private?: unknown;
}): RegisterValidationResult {
  const errors: Record<string, string[]> = {};
  const fullName = typeof input.full_name === 'string' ? input.full_name.trim() : '';
  const username = typeof input.username === 'string' ? input.username.trim().toLowerCase() : '';
  const bio = typeof input.bio === 'string' ? input.bio.trim() : '';
  const password = typeof input.password === 'string' ? input.password : '';
  const isPrivate = Boolean(input.is_private);

  if (fullName.length < 2) {
    errors.full_name = ['Nama lengkap minimal 2 karakter.'];
  }
  if (!/^[a-z0-9_.]{3,24}$/.test(username)) {
    errors.username = [
      'Username harus 3–24 karakter (huruf kecil, angka, titik, atau garis bawah).',
    ];
  }
  if (password.length < 6) {
    errors.password = ['Password minimal 6 karakter.'];
  }
  if (bio.length > 160) {
    errors.bio = ['Bio maksimal 160 karakter.'];
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    normalized: {
      full_name: fullName,
      username,
      bio,
      password,
      is_private: isPrivate,
    },
  };
}

export function canViewUserPosts(
  viewerId: number,
  targetUser: Pick<UserRecord, 'id' | 'is_private'>,
  follows: FollowRecord[]
): boolean {
  if (viewerId === targetUser.id) {
    return true;
  }
  if (!targetUser.is_private) {
    return true;
  }
  return follows.some(
    (f) => f.follower_id === viewerId && f.following_id === targetUser.id && f.is_accepted
  );
}

export function hydratePost(
  db: FacegramDatabase,
  post: PostRecord
): HydratedPost | null {
  const author = db.users.find((u) => u.id === post.user_id);
  if (!author) {
    return null;
  }
  const attachments = db.attachments.filter((a) => a.post_id === post.id);
  return {
    id: post.id,
    caption: post.caption,
    created_at: post.created_at,
    user: sanitizeUser(author),
    attachments,
  };
}

export function getVisibleFeedPosts(
  db: FacegramDatabase,
  viewerId: number
): HydratedPost[] {
  const acceptedFollowingIds = new Set(
    db.follows
      .filter((f) => f.follower_id === viewerId && f.is_accepted)
      .map((f) => f.following_id)
  );
  acceptedFollowingIds.add(viewerId);

  return db.posts
    .filter((post) => {
      if (!acceptedFollowingIds.has(post.user_id)) {
        return false;
      }
      const author = db.users.find((u) => u.id === post.user_id);
      if (!author) {
        return false;
      }
      return canViewUserPosts(viewerId, author, db.follows);
    })
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
    .map((post) => hydratePost(db, post))
    .filter((item): item is HydratedPost => item !== null);
}

export interface FollowValidationOutcome {
  ok: boolean;
  status: number;
  message: string;
  is_accepted?: boolean;
}

export function validateFollowAction(
  followerId: number,
  targetUser: UserRecord | undefined,
  existingFollow: FollowRecord | undefined
): FollowValidationOutcome {
  if (!targetUser) {
    return {
      ok: false,
      status: 404,
      message: 'User tidak ditemukan.',
    };
  }
  if (followerId === targetUser.id) {
    return {
      ok: false,
      status: 422,
      message: 'Anda tidak dapat mengikuti akun Anda sendiri.',
    };
  }
  if (existingFollow) {
    return {
      ok: false,
      status: 422,
      message: existingFollow.is_accepted
        ? 'Anda sudah mengikuti user ini.'
        : 'Permintaan follow sudah dikirim.',
    };
  }
  return {
    ok: true,
    status: 200,
    message: targetUser.is_private
      ? 'Permintaan follow dikirim (menunggu persetujuan akun privat).'
      : 'Berhasil mengikuti user.',
    is_accepted: !targetUser.is_private,
  };
}

export function getFollowingList(
  db: FacegramDatabase,
  userId: number
): FollowingListItem[] {
  return db.follows
    .filter((f) => f.follower_id === userId)
    .map((f) => {
      const target = db.users.find((u) => u.id === f.following_id);
      if (!target) {
        return null;
      }
      return {
        ...sanitizeUser(target),
        is_requested: !f.is_accepted,
      };
    })
    .filter((item): item is FollowingListItem => item !== null);
}

export function buildUserProfileView(
  db: FacegramDatabase,
  viewerId: number,
  targetUsername: string
): UserProfilePayload | null {
  const normalized = targetUsername.trim().toLowerCase();
  const target = db.users.find((u) => u.username.toLowerCase() === normalized);
  if (!target) {
    return null;
  }

  const isYourAccount = viewerId === target.id;
  const followEdge = db.follows.find(
    (f) => f.follower_id === viewerId && f.following_id === target.id
  );
  const followingStatus: UserProfilePayload['following_status'] = !followEdge
    ? 'not-following'
    : followEdge.is_accepted
      ? 'following'
      : 'requested';

  const canView = canViewUserPosts(viewerId, target, db.follows);

  const userPosts = db.posts
    .filter((p) => p.user_id === target.id)
    .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

  const visiblePosts = canView
    ? userPosts
        .map((p) => hydratePost(db, p))
        .filter((p): p is HydratedPost => p !== null)
    : [];

  const followers = db.follows
    .filter((f) => f.following_id === target.id && f.is_accepted)
    .map((f) => db.users.find((u) => u.id === f.follower_id))
    .filter((u): u is UserRecord => Boolean(u))
    .map(sanitizeUser);

  const following = db.follows
    .filter((f) => f.follower_id === target.id && f.is_accepted)
    .map((f) => db.users.find((u) => u.id === f.following_id))
    .filter((u): u is UserRecord => Boolean(u))
    .map(sanitizeUser);

  const pendingRequests = isYourAccount
    ? db.follows
        .filter((f) => f.following_id === target.id && !f.is_accepted)
        .map((f) => db.users.find((u) => u.id === f.follower_id))
        .filter((u): u is UserRecord => Boolean(u))
        .map(sanitizeUser)
    : undefined;

  return {
    user: sanitizeUser(target),
    is_your_account: isYourAccount,
    following_status: followingStatus,
    posts_count: userPosts.length,
    followers_count: followers.length,
    following_count: following.length,
    can_view_posts: canView,
    posts: visiblePosts,
    followers,
    following,
    pending_requests: pendingRequests,
  };
}
