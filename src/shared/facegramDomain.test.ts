import test from 'node:test';
import assert from 'node:assert/strict';
import { signBearerToken, verifyBearerToken } from './authToken';
import {
  buildUserProfileView,
  canViewUserPosts,
  getFollowingList,
  getVisibleFeedPosts,
  validateFollowAction,
  validateRegistrationInput,
  type FacegramDatabase,
} from './facegramDomain';

function makeFixtureDb(): FacegramDatabase {
  return {
    next_user_id: 4,
    next_post_id: 4,
    next_attachment_id: 4,
    next_follow_id: 3,
    users: [
      {
        id: 1,
        full_name: 'Nadia Putri',
        username: 'nadia_putri',
        bio: 'Fullstack dev',
        avatar_url: null,
        is_private: false,
        password_hash: 'hash1',
        created_at: '2026-12-01T01:00:00Z',
      },
      {
        id: 2,
        full_name: 'Bima Pratama',
        username: 'bima_pratama',
        bio: 'Product designer',
        avatar_url: null,
        is_private: false,
        password_hash: 'hash2',
        created_at: '2026-12-01T01:05:00Z',
      },
      {
        id: 3,
        full_name: 'Sari Lestari',
        username: 'sari_lestari',
        bio: 'Photographer',
        avatar_url: null,
        is_private: true,
        password_hash: 'hash3',
        created_at: '2026-12-01T01:10:00Z',
      },
    ],
    posts: [
      {
        id: 1,
        user_id: 1,
        caption: 'Post milik Nadia',
        created_at: '2026-12-01T02:00:00Z',
      },
      {
        id: 2,
        user_id: 2,
        caption: 'Post milik Bima',
        created_at: '2026-12-01T03:00:00Z',
      },
      {
        id: 3,
        user_id: 3,
        caption: 'Post rahasia Sari',
        created_at: '2026-12-01T04:00:00Z',
      },
    ],
    attachments: [
      {
        id: 1,
        post_id: 1,
        storage_path: '/img/1.jpg',
        created_at: '2026-12-01T02:00:00Z',
      },
      {
        id: 2,
        post_id: 2,
        storage_path: '/img/2.jpg',
        created_at: '2026-12-01T03:00:00Z',
      },
      {
        id: 3,
        post_id: 3,
        storage_path: '/img/3.jpg',
        created_at: '2026-12-01T04:00:00Z',
      },
    ],
    follows: [
      {
        id: 1,
        follower_id: 1,
        following_id: 2,
        is_accepted: true,
        created_at: '2026-12-01T01:30:00Z',
      },
      {
        id: 2,
        follower_id: 1,
        following_id: 3,
        is_accepted: false,
        created_at: '2026-12-01T01:35:00Z',
      },
    ],
    tokens: [],
  };
}

test('validateRegistrationInput rejects invalid username and short password', () => {
  const res = validateRegistrationInput({
    full_name: 'A',
    username: 'Bad User!',
    password: '123',
  });
  assert.equal(res.valid, false);
  assert.ok(res.errors.full_name);
  assert.ok(res.errors.username);
  assert.ok(res.errors.password);
});

test('validateRegistrationInput normalizes valid registration input', () => {
  const res = validateRegistrationInput({
    full_name: '  Rani Wijaya ',
    username: 'Rani_Wijaya ',
    bio: '  LKS participant ',
    password: 'secret123',
    is_private: true,
  });
  assert.equal(res.valid, true);
  assert.equal(res.normalized?.username, 'rani_wijaya');
  assert.equal(res.normalized?.is_private, true);
});

test('validateFollowAction prevents self-follow and duplicate follow', () => {
  const db = makeFixtureDb();
  const selfFollow = validateFollowAction(1, db.users[0], undefined);
  assert.equal(selfFollow.ok, false);
  assert.equal(selfFollow.status, 422);

  const duplicateFollow = validateFollowAction(1, db.users[1], db.follows[0]);
  assert.equal(duplicateFollow.ok, false);
  assert.equal(duplicateFollow.status, 422);

  const privateFollow = validateFollowAction(2, db.users[2], undefined);
  assert.equal(privateFollow.ok, true);
  assert.equal(privateFollow.is_accepted, false);
});

test('private account posts stay hidden from non-followers and pending followers', () => {
  const db = makeFixtureDb();
  const sari = db.users[2];

  // Viewer 1 has pending follow (is_accepted = false)
  assert.equal(canViewUserPosts(1, sari, db.follows), false);
  // Viewer 2 does not follow Sari at all
  assert.equal(canViewUserPosts(2, sari, db.follows), false);
  // Owner 3 can view own posts
  assert.equal(canViewUserPosts(3, sari, db.follows), true);

  const profileForNadia = buildUserProfileView(db, 1, 'sari_lestari');
  assert.ok(profileForNadia);
  assert.equal(profileForNadia.can_view_posts, false);
  assert.equal(profileForNadia.following_status, 'requested');
  assert.equal(profileForNadia.posts.length, 0);
  assert.equal(profileForNadia.posts_count, 1);

  // Accept follow request
  db.follows[1].is_accepted = true;
  const profileAfterAccept = buildUserProfileView(db, 1, 'sari_lestari');
  assert.equal(profileAfterAccept?.can_view_posts, true);
  assert.equal(profileAfterAccept?.posts.length, 1);
});

test('getVisibleFeedPosts only returns self and accepted following posts sorted newest first', () => {
  const db = makeFixtureDb();
  const feedForNadia = getVisibleFeedPosts(db, 1);
  // Nadia follows Bima (accepted) and Sari (pending) -> should only see Bima and Nadia
  assert.deepEqual(
    feedForNadia.map((p) => p.id),
    [2, 1]
  );

  // Accept Sari's follow -> Sari's post appears at top
  db.follows[1].is_accepted = true;
  const feedAfterAccept = getVisibleFeedPosts(db, 1);
  assert.deepEqual(
    feedAfterAccept.map((p) => p.id),
    [3, 2, 1]
  );
});

test('getFollowingList marks pending private requests properly', () => {
  const db = makeFixtureDb();
  const list = getFollowingList(db, 1);
  assert.equal(list.length, 2);
  assert.equal(list[0].username, 'bima_pratama');
  assert.equal(list[0].is_requested, false);
  assert.equal(list[1].username, 'sari_lestari');
  assert.equal(list[1].is_requested, true);
});

test('signBearerToken and verifyBearerToken verify valid tokens and reject tampered or expired tokens', () => {
  const { token } = signBearerToken(1, 'nadia_putri', 3600);
  const verified = verifyBearerToken(token);
  assert.ok(verified);
  assert.equal(verified?.sub, 1);
  assert.equal(verified?.username, 'nadia_putri');

  const tampered = `${token.slice(0, -4)}xxxx`;
  assert.equal(verifyBearerToken(tampered), null);

  const expired = signBearerToken(1, 'nadia_putri', -10).token;
  assert.equal(verifyBearerToken(expired), null);
});

import {
  isValidFirestoreAttachmentUrl,
  sanitizePostCaption,
  validateProfileSetupInput,
} from './validationConstants';

test('validateProfileSetupInput enforces blueprint bounds and username pattern', () => {
  const invalid = validateProfileSetupInput({
    full_name: 'A',
    username: 'Invalid Name!',
    bio: 'x'.repeat(161),
  });
  assert.equal(invalid.valid, false);
  assert.ok(invalid.errors.full_name);
  assert.ok(invalid.errors.username);
  assert.ok(invalid.errors.bio);

  const valid = validateProfileSetupInput({
    full_name: '  Angga Pratama ',
    username: 'Angga_Dev01 ',
    bio: ' Peserta LKS ',
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.normalized.username, 'angga_dev01');
  assert.equal(valid.normalized.full_name, 'Angga Pratama');
});

test('isValidFirestoreAttachmentUrl allows safe HTTPS, asset paths, and bounded data URLs while blocking XSS schemes', () => {
  assert.equal(isValidFirestoreAttachmentUrl('https://example.com/photo.jpg'), true);
  assert.equal(isValidFirestoreAttachmentUrl('/src/assets/images/sample.jpg'), true);
  assert.equal(isValidFirestoreAttachmentUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg=='), true);
  assert.equal(isValidFirestoreAttachmentUrl('javascript:alert(1)'), false);
  assert.equal(isValidFirestoreAttachmentUrl('data:text/html;base64,PHNjcmlwdD4='), false);
  assert.equal(sanitizePostCaption('  Halo Facegram  '), 'Halo Facegram');
});
