import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  FACEGRAM_LIMITS,
  isValidFirestoreAttachmentUrl,
  sanitizePostCaption,
  validateProfileSetupInput,
} from '../shared/validationConstants';

export interface FacegramUser {
  uid: string;
  full_name: string;
  username: string;
  bio: string;
  avatar_url: string;
  is_private: boolean;
  created_at: string;
}

export interface FacegramPost {
  id: string;
  caption: string;
  created_at: string;
  user: FacegramUser;
  attachments: string[];
}

export interface FacegramFollowingItem extends FacegramUser {
  is_requested: boolean;
}

export interface DiscoverUserItem extends FacegramUser {
  is_your_account: boolean;
  following_status: 'not-following' | 'requested' | 'following';
  followers_count: number;
}

export interface FacegramProfilePayload {
  user: FacegramUser;
  is_your_account: boolean;
  following_status: 'not-following' | 'requested' | 'following';
  posts_count: number;
  followers_count: number;
  following_count: number;
  can_view_posts: boolean;
  posts: FacegramPost[];
  followers: FacegramUser[];
  following: FacegramUser[];
  pending_requests?: FacegramUser[];
}

interface RawUserDoc {
  uid: string;
  full_name: string;
  username: string;
  bio: string;
  avatar_url: string;
  is_private: boolean;
  directory_public: boolean;
  created_at?: Timestamp | null;
  updated_at?: Timestamp | null;
}

interface RawPostDoc {
  author_uid: string;
  author_username: string;
  author_full_name: string;
  author_avatar_url: string;
  author_is_private: boolean;
  caption: string;
  attachments: string[];
  created_at?: Timestamp | null;
  updated_at?: Timestamp | null;
}

interface RawFollowDoc {
  follower_uid: string;
  following_uid: string;
  follower_username: string;
  follower_full_name: string;
  follower_avatar_url: string;
  following_username: string;
  following_full_name: string;
  following_avatar_url: string;
  following_is_private: boolean;
  is_accepted: boolean;
  created_at?: Timestamp | null;
  updated_at?: Timestamp | null;
}

function toIsoString(ts?: Timestamp | null): string {
  if (ts && typeof ts.toDate === 'function') {
    return ts.toDate().toISOString();
  }
  return new Date().toISOString();
}

function mapUserDoc(data: RawUserDoc): FacegramUser {
  return {
    uid: data.uid,
    full_name: data.full_name,
    username: data.username,
    bio: data.bio || '',
    avatar_url: data.avatar_url || '',
    is_private: Boolean(data.is_private),
    created_at: toIsoString(data.created_at),
  };
}

function mapPostDoc(id: string, data: RawPostDoc, authorOverride?: FacegramUser): FacegramPost {
  return {
    id,
    caption: data.caption || '',
    created_at: toIsoString(data.created_at),
    user: authorOverride ?? {
      uid: data.author_uid,
      full_name: data.author_full_name,
      username: data.author_username,
      bio: '',
      avatar_url: data.author_avatar_url || '',
      is_private: Boolean(data.author_is_private),
      created_at: toIsoString(data.created_at),
    },
    attachments: Array.isArray(data.attachments) ? data.attachments : [],
  };
}

export async function getUserProfileByUid(uid: string): Promise<FacegramUser | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) {
      return null;
    }
    return mapUserDoc(snap.data() as RawUserDoc);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function isUsernameAvailable(username: string): Promise<boolean> {
  const normalized = username.trim().toLowerCase();
  if (!FACEGRAM_LIMITS.USERNAME_PATTERN.test(normalized)) {
    return false;
  }
  const path = `usernames/${normalized}`;
  try {
    const snap = await getDoc(doc(db, 'usernames', normalized));
    return !snap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function createUserProfile(input: {
  uid: string;
  email: string;
  full_name: string;
  username: string;
  bio: string;
  avatar_url: string;
  is_private: boolean;
}): Promise<FacegramUser> {
  const validation = validateProfileSetupInput(input);
  if (!validation.valid) {
    const firstMsg = Object.values(validation.errors)[0] || 'Data profil tidak valid.';
    throw new Error(firstMsg);
  }

  const { full_name, username, bio } = validation.normalized;
  const safeAvatar = (input.avatar_url || '').slice(0, FACEGRAM_LIMITS.AVATAR_URL_MAX);

  const available = await isUsernameAvailable(username);
  if (!available) {
    throw new Error('Username sudah digunakan oleh pengguna lain.');
  }

  const batch = writeBatch(db);
  batch.set(doc(db, 'usernames', username), {
    uid: input.uid,
    username,
    created_at: serverTimestamp(),
  });
  batch.set(doc(db, 'users', input.uid), {
    uid: input.uid,
    full_name,
    username,
    bio,
    avatar_url: safeAvatar,
    is_private: Boolean(input.is_private),
    directory_public: true,
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  });
  batch.set(doc(db, 'users', input.uid, 'private', 'account'), {
    uid: input.uid,
    email: (input.email || '').slice(0, 254),
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${input.uid}`);
  }

  const created = await getUserProfileByUid(input.uid);
  if (!created) {
    throw new Error('Profil berhasil disimpan tetapi gagal dimuat ulang.');
  }
  return created;
}

export async function updateMyProfile(input: {
  uid: string;
  full_name: string;
  bio: string;
  avatar_url: string;
  is_private: boolean;
}): Promise<FacegramUser> {
  const fullName = input.full_name.trim();
  const bio = input.bio.trim();
  if (
    fullName.length < FACEGRAM_LIMITS.FULL_NAME_MIN ||
    fullName.length > FACEGRAM_LIMITS.FULL_NAME_MAX
  ) {
    throw new Error(
      `Nama lengkap harus ${FACEGRAM_LIMITS.FULL_NAME_MIN}–${FACEGRAM_LIMITS.FULL_NAME_MAX} karakter.`
    );
  }
  if (bio.length > FACEGRAM_LIMITS.BIO_MAX) {
    throw new Error(`Bio maksimal ${FACEGRAM_LIMITS.BIO_MAX} karakter.`);
  }

  const safeAvatar = (input.avatar_url || '').slice(0, FACEGRAM_LIMITS.AVATAR_URL_MAX);
  const userPath = `users/${input.uid}`;

  let ownPostsSnap;
  try {
    ownPostsSnap = await getDocs(
      query(collection(db, 'posts'), where('author_uid', '==', input.uid))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'posts');
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'users', input.uid), {
    full_name: fullName,
    bio,
    avatar_url: safeAvatar,
    is_private: Boolean(input.is_private),
    updated_at: serverTimestamp(),
  });

  for (const postDoc of ownPostsSnap.docs) {
    batch.update(postDoc.ref, {
      author_full_name: fullName,
      author_is_private: Boolean(input.is_private),
      updated_at: serverTimestamp(),
    });
  }

  if (input.is_private) {
    let acceptedFollowersSnap;
    try {
      acceptedFollowersSnap = await getDocs(
        query(
          collection(db, 'follows'),
          where('following_uid', '==', input.uid),
          where('is_accepted', '==', true)
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'follows');
    }
    for (const followDoc of acceptedFollowersSnap.docs) {
      const f = followDoc.data() as RawFollowDoc;
      for (const postDoc of ownPostsSnap.docs) {
        batch.set(doc(db, 'private_post_access', `${f.follower_uid}__${postDoc.id}`), {
          viewer_uid: f.follower_uid,
          author_uid: input.uid,
          post_id: postDoc.id,
          created_at: serverTimestamp(),
        });
      }
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, userPath);
  }

  const updated = await getUserProfileByUid(input.uid);
  if (!updated) {
    throw new Error('Profil tidak ditemukan setelah diperbarui.');
  }
  return updated;
}

export async function createPost(input: {
  author: FacegramUser;
  caption: string;
  attachments: string[];
}): Promise<FacegramPost> {
  const cleanCaption = sanitizePostCaption(input.caption);
  const validAttachments = input.attachments
    .slice(0, FACEGRAM_LIMITS.MAX_ATTACHMENTS)
    .filter((url) => isValidFirestoreAttachmentUrl(url));

  if (validAttachments.length === 0) {
    throw new Error('Unggah atau pilih minimal satu gambar yang valid.');
  }

  const postRef = doc(collection(db, 'posts'));
  const batch = writeBatch(db);
  batch.set(postRef, {
    author_uid: input.author.uid,
    author_username: input.author.username,
    author_full_name: input.author.full_name,
    author_avatar_url: (input.author.avatar_url || '').slice(0, FACEGRAM_LIMITS.AVATAR_URL_MAX),
    author_is_private: Boolean(input.author.is_private),
    caption: cleanCaption,
    attachments: validAttachments,
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  });

  if (input.author.is_private) {
    let followersSnap;
    try {
      followersSnap = await getDocs(
        query(
          collection(db, 'follows'),
          where('following_uid', '==', input.author.uid),
          where('is_accepted', '==', true)
        )
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'follows');
    }
    for (const fDoc of followersSnap.docs) {
      const f = fDoc.data() as RawFollowDoc;
      batch.set(doc(db, 'private_post_access', `${f.follower_uid}__${postRef.id}`), {
        viewer_uid: f.follower_uid,
        author_uid: input.author.uid,
        post_id: postRef.id,
        created_at: serverTimestamp(),
      });
    }
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `posts/${postRef.id}`);
  }

  try {
    const createdSnap = await getDoc(postRef);
    return mapPostDoc(
      postRef.id,
      createdSnap.data() as RawPostDoc,
      input.author
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `posts/${postRef.id}`);
  }
}

export async function updatePostCaption(postId: string, caption: string): Promise<void> {
  const cleanCaption = sanitizePostCaption(caption);
  try {
    await updateDoc(doc(db, 'posts', postId), {
      caption: cleanCaption,
      updated_at: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `posts/${postId}`);
  }
}

export async function deletePost(postId: string, authorUid: string): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'posts', postId));

  try {
    const accessSnap = await getDocs(
      query(
        collection(db, 'private_post_access'),
        where('author_uid', '==', authorUid),
        where('post_id', '==', postId)
      )
    );
    for (const accessDoc of accessSnap.docs) {
      batch.delete(accessDoc.ref);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `posts/${postId}`);
  }
}

export async function getFollowingList(viewerUid: string): Promise<FacegramFollowingItem[]> {
  let snap;
  try {
    snap = await getDocs(
      query(collection(db, 'follows'), where('follower_uid', '==', viewerUid))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'follows');
  }

  return snap.docs.map((d) => {
    const f = d.data() as RawFollowDoc;
    return {
      uid: f.following_uid,
      full_name: f.following_full_name,
      username: f.following_username,
      bio: '',
      avatar_url: f.following_avatar_url || '',
      is_private: Boolean(f.following_is_private),
      created_at: toIsoString(f.created_at),
      is_requested: !f.is_accepted,
    };
  });
}

export async function getVisibleFeedPosts(viewerUid: string): Promise<FacegramPost[]> {
  let myFollowsSnap;
  let ownPostsSnap;
  let publicPostsSnap;
  let privateAccessSnap;

  try {
    myFollowsSnap = await getDocs(
      query(
        collection(db, 'follows'),
        where('follower_uid', '==', viewerUid),
        where('is_accepted', '==', true)
      )
    );
    ownPostsSnap = await getDocs(
      query(collection(db, 'posts'), where('author_uid', '==', viewerUid))
    );
    publicPostsSnap = await getDocs(
      query(collection(db, 'posts'), where('author_is_private', '==', false))
    );
    privateAccessSnap = await getDocs(
      query(collection(db, 'private_post_access'), where('viewer_uid', '==', viewerUid))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'posts');
  }

  const acceptedFollowingUids = new Set<string>(
    myFollowsSnap.docs.map((d) => (d.data() as RawFollowDoc).following_uid)
  );
  acceptedFollowingUids.add(viewerUid);

  const postMap = new Map<string, FacegramPost>();

  for (const d of ownPostsSnap.docs) {
    postMap.set(d.id, mapPostDoc(d.id, d.data() as RawPostDoc));
  }

  for (const d of publicPostsSnap.docs) {
    const raw = d.data() as RawPostDoc;
    if (acceptedFollowingUids.has(raw.author_uid) && !postMap.has(d.id)) {
      postMap.set(d.id, mapPostDoc(d.id, raw));
    }
  }

  for (const accessDoc of privateAccessSnap.docs) {
    const access = accessDoc.data() as { author_uid: string; post_id: string };
    if (!acceptedFollowingUids.has(access.author_uid) || postMap.has(access.post_id)) {
      continue;
    }
    try {
      const postSnap = await getDoc(doc(db, 'posts', access.post_id));
      if (postSnap.exists()) {
        postMap.set(postSnap.id, mapPostDoc(postSnap.id, postSnap.data() as RawPostDoc));
      }
    } catch {
      // Skip if access was revoked concurrently
    }
  }

  return Array.from(postMap.values()).sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );
}

export async function discoverUsers(
  viewerUid: string,
  searchQuery = ''
): Promise<DiscoverUserItem[]> {
  let usersSnap;
  let myFollowsSnap;
  let acceptedFollowsSnap;

  try {
    usersSnap = await getDocs(
      query(collection(db, 'users'), where('directory_public', '==', true))
    );
    myFollowsSnap = await getDocs(
      query(collection(db, 'follows'), where('follower_uid', '==', viewerUid))
    );
    acceptedFollowsSnap = await getDocs(
      query(collection(db, 'follows'), where('is_accepted', '==', true))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }

  const myEdges = new Map<string, boolean>();
  for (const d of myFollowsSnap.docs) {
    const f = d.data() as RawFollowDoc;
    myEdges.set(f.following_uid, Boolean(f.is_accepted));
  }

  const followerCounts = new Map<string, number>();
  for (const d of acceptedFollowsSnap.docs) {
    const f = d.data() as RawFollowDoc;
    followerCounts.set(f.following_uid, (followerCounts.get(f.following_uid) ?? 0) + 1);
  }

  const q = searchQuery.trim().toLowerCase();
  return usersSnap.docs
    .map((d) => mapUserDoc(d.data() as RawUserDoc))
    .filter((u) => {
      if (!q) return true;
      return u.username.toLowerCase().includes(q) || u.full_name.toLowerCase().includes(q);
    })
    .map((u) => {
      const edgeStatus = myEdges.get(u.uid);
      return {
        ...u,
        is_your_account: u.uid === viewerUid,
        following_status:
          edgeStatus === undefined ? 'not-following' : edgeStatus ? 'following' : 'requested',
        followers_count: followerCounts.get(u.uid) ?? 0,
      };
    });
}

export async function getUserProfileByUsername(
  viewerUid: string,
  targetUsername: string
): Promise<FacegramProfilePayload | null> {
  const normalized = targetUsername.trim().toLowerCase();
  let userSnap;
  try {
    userSnap = await getDocs(
      query(
        collection(db, 'users'),
        where('directory_public', '==', true),
        where('username', '==', normalized)
      )
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'users');
  }

  if (userSnap.empty) {
    return null;
  }

  const targetUser = mapUserDoc(userSnap.docs[0].data() as RawUserDoc);
  const isYourAccount = viewerUid === targetUser.uid;

  let edgeSnap;
  let followersSnap;
  let followingSnap;

  try {
    edgeSnap = await getDoc(doc(db, 'follows', `${viewerUid}__${targetUser.uid}`));
    followersSnap = await getDocs(
      query(
        collection(db, 'follows'),
        where('following_uid', '==', targetUser.uid),
        where('is_accepted', '==', true)
      )
    );
    followingSnap = await getDocs(
      query(
        collection(db, 'follows'),
        where('follower_uid', '==', targetUser.uid),
        where('is_accepted', '==', true)
      )
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `follows/${viewerUid}__${targetUser.uid}`);
  }

  const edgeData = edgeSnap.exists() ? (edgeSnap.data() as RawFollowDoc) : null;
  const followingStatus: FacegramProfilePayload['following_status'] = !edgeData
    ? 'not-following'
    : edgeData.is_accepted
      ? 'following'
      : 'requested';

  const canViewPosts =
    isYourAccount || !targetUser.is_private || followingStatus === 'following';

  let visiblePosts: FacegramPost[] = [];
  if (canViewPosts) {
    if (isYourAccount) {
      try {
        const ownPostsSnap = await getDocs(
          query(collection(db, 'posts'), where('author_uid', '==', targetUser.uid))
        );
        visiblePosts = ownPostsSnap.docs.map((d) =>
          mapPostDoc(d.id, d.data() as RawPostDoc, targetUser)
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'posts');
      }
    } else if (!targetUser.is_private) {
      try {
        const publicPostsSnap = await getDocs(
          query(
            collection(db, 'posts'),
            where('author_uid', '==', targetUser.uid),
            where('author_is_private', '==', false)
          )
        );
        visiblePosts = publicPostsSnap.docs.map((d) =>
          mapPostDoc(d.id, d.data() as RawPostDoc, targetUser)
        );
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'posts');
      }
    } else {
      try {
        const accessSnap = await getDocs(
          query(
            collection(db, 'private_post_access'),
            where('viewer_uid', '==', viewerUid),
            where('author_uid', '==', targetUser.uid)
          )
        );
        const fetched: FacegramPost[] = [];
        for (const aDoc of accessSnap.docs) {
          const { post_id } = aDoc.data() as { post_id: string };
          const pSnap = await getDoc(doc(db, 'posts', post_id));
          if (pSnap.exists()) {
            fetched.push(mapPostDoc(pSnap.id, pSnap.data() as RawPostDoc, targetUser));
          }
        }
        visiblePosts = fetched;
      } catch (err) {
        handleFirestoreError(err, OperationType.LIST, 'private_post_access');
      }
    }

    visiblePosts.sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  }

  const followers: FacegramUser[] = followersSnap.docs.map((d) => {
    const f = d.data() as RawFollowDoc;
    return {
      uid: f.follower_uid,
      full_name: f.follower_full_name,
      username: f.follower_username,
      bio: '',
      avatar_url: f.follower_avatar_url || '',
      is_private: false,
      created_at: toIsoString(f.created_at),
    };
  });

  const following: FacegramUser[] = followingSnap.docs.map((d) => {
    const f = d.data() as RawFollowDoc;
    return {
      uid: f.following_uid,
      full_name: f.following_full_name,
      username: f.following_username,
      bio: '',
      avatar_url: f.following_avatar_url || '',
      is_private: Boolean(f.following_is_private),
      created_at: toIsoString(f.created_at),
    };
  });

  let pendingRequests: FacegramUser[] | undefined;
  if (isYourAccount) {
    try {
      const pendingSnap = await getDocs(
        query(
          collection(db, 'follows'),
          where('following_uid', '==', targetUser.uid),
          where('is_accepted', '==', false)
        )
      );
      pendingRequests = pendingSnap.docs.map((d) => {
        const f = d.data() as RawFollowDoc;
        return {
          uid: f.follower_uid,
          full_name: f.follower_full_name,
          username: f.follower_username,
          bio: '',
          avatar_url: f.follower_avatar_url || '',
          is_private: false,
          created_at: toIsoString(f.created_at),
        };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'follows');
    }
  }

  return {
    user: targetUser,
    is_your_account: isYourAccount,
    following_status: followingStatus,
    posts_count: visiblePosts.length,
    followers_count: followers.length,
    following_count: following.length,
    can_view_posts: canViewPosts,
    posts: visiblePosts,
    followers,
    following,
    pending_requests: pendingRequests,
  };
}

export async function followUser(
  follower: FacegramUser,
  target: FacegramUser
): Promise<{ message: string; status: 'following' | 'requested' }> {
  if (follower.uid === target.uid) {
    throw new Error('Anda tidak dapat mengikuti akun Anda sendiri.');
  }
  const followId = `${follower.uid}__${target.uid}`;
  const isAccepted = !target.is_private;
  const batch = writeBatch(db);
  batch.set(doc(db, 'follows', followId), {
    follower_uid: follower.uid,
    following_uid: target.uid,
    follower_username: follower.username,
    follower_full_name: follower.full_name,
    follower_avatar_url: (follower.avatar_url || '').slice(0, FACEGRAM_LIMITS.AVATAR_URL_MAX),
    following_username: target.username,
    following_full_name: target.full_name,
    following_avatar_url: (target.avatar_url || '').slice(0, FACEGRAM_LIMITS.AVATAR_URL_MAX),
    following_is_private: Boolean(target.is_private),
    is_accepted: isAccepted,
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `follows/${followId}`);
  }

  return {
    message: isAccepted
      ? `Berhasil mengikuti @${target.username}.`
      : `Permintaan follow dikirim ke @${target.username}.`,
    status: isAccepted ? 'following' : 'requested',
  };
}

export async function unfollowUser(followerUid: string, targetUid: string): Promise<string> {
  const followId = `${followerUid}__${targetUid}`;
  const batch = writeBatch(db);
  batch.delete(doc(db, 'follows', followId));

  try {
    const accessSnap = await getDocs(
      query(
        collection(db, 'private_post_access'),
        where('viewer_uid', '==', followerUid),
        where('author_uid', '==', targetUid)
      )
    );
    for (const aDoc of accessSnap.docs) {
      batch.delete(aDoc.ref);
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `follows/${followId}`);
  }

  return 'Berhasil unfollow user.';
}

export async function acceptFollowRequest(
  authorUid: string,
  requesterUid: string
): Promise<void> {
  const followId = `${requesterUid}__${authorUid}`;
  let authorPostsSnap;
  try {
    authorPostsSnap = await getDocs(
      query(collection(db, 'posts'), where('author_uid', '==', authorUid))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'posts');
  }

  const batch = writeBatch(db);
  batch.update(doc(db, 'follows', followId), {
    is_accepted: true,
    updated_at: serverTimestamp(),
  });

  for (const postDoc of authorPostsSnap.docs) {
    batch.set(doc(db, 'private_post_access', `${requesterUid}__${postDoc.id}`), {
      viewer_uid: requesterUid,
      author_uid: authorUid,
      post_id: postDoc.id,
      created_at: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `follows/${followId}`);
  }
}

export async function rejectFollowRequest(
  authorUid: string,
  requesterUid: string
): Promise<void> {
  const followId = `${requesterUid}__${authorUid}`;
  try {
    await deleteDoc(doc(db, 'follows', followId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `follows/${followId}`);
  }
}
