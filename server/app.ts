import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { signBearerToken, verifyBearerToken } from '../src/shared/authToken.js';
import {
  buildUserProfileView,
  getFollowingList,
  getVisibleFeedPosts,
  hydratePost,
  sanitizeUser,
  validateFollowAction,
  validateRegistrationInput,
  type UserRecord,
} from '../src/shared/facegramDomain.js';
import {
  IS_SERVERLESS,
  hashPassword,
  loadDatabase,
  saveDatabase,
  verifyPassword,
} from './store.js';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
if (!IS_SERVERLESS) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/jpg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

const revokedTokenIds = new Set<string>();

const upload = multer({
  storage: IS_SERVERLESS
    ? multer.memoryStorage()
    : multer.diskStorage({
        destination: (_req, _file, cb) => {
          fs.mkdirSync(UPLOADS_DIR, { recursive: true });
          cb(null, UPLOADS_DIR);
        },
        filename: (_req, file, cb) => {
          const ext = ALLOWED_IMAGE_MIME[file.mimetype] || '.jpg';
          cb(null, `${crypto.randomUUID()}${ext}`);
        },
      }),
  limits: {
    fileSize: IS_SERVERLESS ? 2 * 1024 * 1024 : 5 * 1024 * 1024,
    files: 4,
  },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_IMAGE_MIME[file.mimetype]) {
      cb(null, true);
    } else {
      cb(new Error('Format gambar harus JPG, PNG, WEBP, atau GIF.'));
    }
  },
});

interface AuthenticatedRequest extends Request {
  authUser?: UserRecord;
  authTokenJti?: string;
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({ message: 'Unauthenticated. Bearer token diperlukan.' });
    return;
  }

  const verified = verifyBearerToken(token);
  if (!verified || revokedTokenIds.has(verified.jti)) {
    res.status(401).json({ message: 'Token tidak valid atau sudah kedaluwarsa.' });
    return;
  }

  const db = loadDatabase();
  if (db.tokens.some((t) => t.token === verified.jti)) {
    res.status(401).json({ message: 'Token sudah dicabut (logout).' });
    return;
  }

  const user = db.users.find((u) => u.id === verified.sub);
  if (!user) {
    res.status(401).json({ message: 'User tidak ditemukan untuk token ini.' });
    return;
  }
  req.authUser = user;
  req.authTokenJti = verified.jti;
  next();
}

export function createFacegramApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  const jsonParser = express.json({ limit: '2mb' });
  const urlencodedParser = express.urlencoded({ extended: true });

  app.use((req, res, next) => {
    if (req.body !== undefined) {
      if (typeof req.body === 'string' && req.headers['content-type']?.includes('application/json')) {
        try {
          req.body = JSON.parse(req.body);
        } catch {
          // Leave body as-is if invalid JSON
        }
      }
      next();
      return;
    }
    jsonParser(req, res, next);
  });

  app.use((req, res, next) => {
    if (req.body !== undefined) {
      next();
      return;
    }
    urlencodedParser(req, res, next);
  });

  app.use('/api/v1', (_req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });

  // Serve locally uploaded post images with strict path confinement
  app.get('/uploads/:filename', (req, res) => {
    if (IS_SERVERLESS) {
      res.status(404).json({ message: 'File tidak ditemukan.' });
      return;
    }
    const rawName = String(req.params.filename || '');
    if (!/^[a-zA-Z0-9_-]+\.(jpg|jpeg|png|webp|gif)$/.test(rawName)) {
      res.status(400).json({ message: 'Invalid filename.' });
      return;
    }
    const resolved = path.resolve(UPLOADS_DIR, rawName);
    if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
      res.status(404).json({ message: 'File tidak ditemukan.' });
      return;
    }
    res.sendFile(resolved);
  });

  // 1. POST /api/v1/auth/register
  app.post('/api/v1/auth/register', (req, res) => {
    const check = validateRegistrationInput(req.body || {});
    if (!check.valid || !check.normalized) {
      res.status(422).json({
        message: 'Data registrasi tidak valid.',
        errors: check.errors,
      });
      return;
    }

    const db = loadDatabase();
    const { full_name, username, bio, password, is_private } = check.normalized;
    const duplicate = db.users.find((u) => u.username.toLowerCase() === username);
    if (duplicate) {
      res.status(422).json({
        message: 'Username sudah digunakan.',
        errors: { username: ['Username ini sudah terdaftar.'] },
      });
      return;
    }

    const now = new Date().toISOString();
    const newUser: UserRecord = {
      id: db.next_user_id++,
      full_name,
      username,
      bio,
      avatar_url: null,
      is_private,
      password_hash: hashPassword(password),
      created_at: now,
    };

    const { token } = signBearerToken(newUser.id, newUser.username);
    db.users.push(newUser);
    saveDatabase(db);

    res.status(201).json({
      message: 'Registrasi berhasil.',
      token,
      user: sanitizeUser(newUser),
    });
  });

  // 2. POST /api/v1/auth/login
  app.post('/api/v1/auth/login', (req, res) => {
    const usernameInput =
      typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase() : '';
    const passwordInput = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!usernameInput || !passwordInput) {
      res.status(422).json({
        message: 'Username dan password wajib diisi.',
      });
      return;
    }

    const db = loadDatabase();
    const user = db.users.find((u) => u.username.toLowerCase() === usernameInput);
    if (!user || !verifyPassword(passwordInput, user.password_hash)) {
      res.status(401).json({
        message: 'Username atau password salah.',
      });
      return;
    }

    const { token } = signBearerToken(user.id, user.username);

    res.json({
      message: 'Login berhasil.',
      token,
      user: sanitizeUser(user),
    });
  });

  // Logout (revoke active Bearer token jti)
  app.post('/api/v1/auth/logout', requireAuth, (req: AuthenticatedRequest, res) => {
    if (req.authTokenJti) {
      revokedTokenIds.add(req.authTokenJti);
      const db = loadDatabase();
      db.tokens.push({
        token: req.authTokenJti,
        user_id: req.authUser!.id,
        created_at: new Date().toISOString(),
      });
      if (db.tokens.length > 200) {
        db.tokens = db.tokens.slice(-200);
      }
      saveDatabase(db);
    }
    res.json({ message: 'Logout berhasil.' });
  });

  // Current authenticated user summary + pending follow requests
  app.get('/api/v1/me', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const profile = buildUserProfileView(db, req.authUser!.id, req.authUser!.username);
    res.json(profile);
  });

  // Toggle account privacy (public <-> private)
  app.patch('/api/v1/users/me/privacy', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const user = db.users.find((u) => u.id === req.authUser!.id);
    if (!user) {
      res.status(404).json({ message: 'User tidak ditemukan.' });
      return;
    }
    const nextPrivacy =
      typeof req.body?.is_private === 'boolean' ? req.body.is_private : !user.is_private;
    user.is_private = nextPrivacy;
    saveDatabase(db);
    res.json({
      message: nextPrivacy ? 'Akun diubah menjadi privat.' : 'Akun diubah menjadi publik.',
      user: sanitizeUser(user),
    });
  });

  // Discover / search users
  app.get('/api/v1/users', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
    const viewerId = req.authUser!.id;

    const users = db.users
      .filter((u) => {
        if (!q) return true;
        return u.username.toLowerCase().includes(q) || u.full_name.toLowerCase().includes(q);
      })
      .map((u) => {
        const edge = db.follows.find(
          (f) => f.follower_id === viewerId && f.following_id === u.id
        );
        const followersCount = db.follows.filter(
          (f) => f.following_id === u.id && f.is_accepted
        ).length;
        const postsCount = db.posts.filter((p) => p.user_id === u.id).length;

        return {
          ...sanitizeUser(u),
          is_your_account: u.id === viewerId,
          following_status: !edge
            ? 'not-following'
            : edge.is_accepted
              ? 'following'
              : 'requested',
          followers_count: followersCount,
          posts_count: postsCount,
        };
      });

    res.json({ users });
  });

  // Profile by username (with privacy enforcement)
  app.get('/api/v1/users/:username', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const profile = buildUserProfileView(db, req.authUser!.id, String(req.params.username || ''));
    if (!profile) {
      res.status(404).json({ message: 'User tidak ditemukan.' });
      return;
    }
    res.json(profile);
  });

  // 3. POST /api/v1/posts -> unggah post + gambar
  app.post('/api/v1/posts', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const handler = upload.array('attachments', 4);
    handler(req, res, (err) => {
      if (err) {
        res.status(422).json({
          message: err instanceof Error ? err.message : 'Gagal mengunggah gambar.',
        });
        return;
      }

      const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim() : '';
      const files = Array.isArray(req.files) ? req.files : [];

      if (!caption && files.length === 0) {
        res.status(422).json({
          message: 'Caption atau minimal satu gambar wajib diisi.',
          errors: { caption: ['Isi caption atau unggah gambar untuk membuat post.'] },
        });
        return;
      }

      if (files.length === 0) {
        res.status(422).json({
          message: 'Unggah minimal satu gambar untuk postingan Facegram.',
          errors: { attachments: ['Gambar postingan wajib diunggah.'] },
        });
        return;
      }

      const db = loadDatabase();
      const now = new Date().toISOString();
      const post = {
        id: db.next_post_id++,
        user_id: req.authUser!.id,
        caption,
        created_at: now,
      };
      db.posts.push(post);

      for (const file of files) {
        const storagePath =
          IS_SERVERLESS && file.buffer
            ? `data:${file.mimetype};base64,${file.buffer.toString('base64')}`
            : `/uploads/${file.filename}`;
        db.attachments.push({
          id: db.next_attachment_id++,
          post_id: post.id,
          storage_path: storagePath,
          created_at: now,
        });
      }

      saveDatabase(db);
      res.status(201).json({
        message: 'Post berhasil dibuat.',
        post: hydratePost(db, post),
      });
    });
  });

  // 4. DELETE /api/v1/posts/{id} -> hapus post sendiri
  app.delete('/api/v1/posts/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const postId = Number(req.params.id);
    if (!Number.isInteger(postId) || postId <= 0) {
      res.status(404).json({ message: 'Post tidak ditemukan.' });
      return;
    }

    const db = loadDatabase();
    const post = db.posts.find((p) => p.id === postId);
    if (!post) {
      res.status(404).json({ message: 'Post tidak ditemukan.' });
      return;
    }

    if (post.user_id !== req.authUser!.id) {
      res.status(403).json({
        message: 'Akses ditolak. Anda hanya dapat menghapus post milik sendiri.',
      });
      return;
    }

    if (!IS_SERVERLESS) {
      const postAttachments = db.attachments.filter((a) => a.post_id === postId);
      for (const att of postAttachments) {
        if (att.storage_path.startsWith('/uploads/')) {
          const fileName = att.storage_path.slice('/uploads/'.length);
          const resolved = path.resolve(UPLOADS_DIR, fileName);
          if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
            fs.unlinkSync(resolved);
          }
        }
      }
    }

    db.attachments = db.attachments.filter((a) => a.post_id !== postId);
    db.posts = db.posts.filter((p) => p.id !== postId);
    saveDatabase(db);

    res.json({ message: 'Post berhasil dihapus.' });
  });

  // 5. GET /api/v1/posts -> ambil post milik user & user yang difollow
  app.get('/api/v1/posts', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const posts = getVisibleFeedPosts(db, req.authUser!.id);
    res.json({ posts });
  });

  // 6. POST /api/v1/users/{username}/follow -> follow user lain
  app.post('/api/v1/users/:username/follow', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const targetUsername = String(req.params.username || '').trim().toLowerCase();
    const targetUser = db.users.find((u) => u.username.toLowerCase() === targetUsername);
    const existingFollow = targetUser
      ? db.follows.find(
          (f) => f.follower_id === req.authUser!.id && f.following_id === targetUser.id
        )
      : undefined;

    const outcome = validateFollowAction(req.authUser!.id, targetUser, existingFollow);
    if (!outcome.ok || !targetUser) {
      res.status(outcome.status).json({ message: outcome.message });
      return;
    }

    db.follows.push({
      id: db.next_follow_id++,
      follower_id: req.authUser!.id,
      following_id: targetUser.id,
      is_accepted: Boolean(outcome.is_accepted),
      created_at: new Date().toISOString(),
    });
    saveDatabase(db);

    res.json({
      message: outcome.message,
      status: outcome.is_accepted ? 'following' : 'requested',
    });
  });

  // 7. DELETE /api/v1/users/{username}/unfollow -> unfollow
  app.delete('/api/v1/users/:username/unfollow', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const targetUsername = String(req.params.username || '').trim().toLowerCase();
    const targetUser = db.users.find((u) => u.username.toLowerCase() === targetUsername);
    if (!targetUser) {
      res.status(404).json({ message: 'User tidak ditemukan.' });
      return;
    }

    const beforeLen = db.follows.length;
    db.follows = db.follows.filter(
      (f) => !(f.follower_id === req.authUser!.id && f.following_id === targetUser.id)
    );
    if (db.follows.length === beforeLen) {
      res.status(422).json({ message: 'Anda tidak sedang mengikuti user ini.' });
      return;
    }

    saveDatabase(db);
    res.json({ message: 'Berhasil unfollow user.' });
  });

  // Accept pending follow request (for private account owners)
  app.post('/api/v1/users/:username/accept', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const requesterUsername = String(req.params.username || '').trim().toLowerCase();
    const requester = db.users.find((u) => u.username.toLowerCase() === requesterUsername);
    if (!requester) {
      res.status(404).json({ message: 'User tidak ditemukan.' });
      return;
    }
    const followEdge = db.follows.find(
      (f) => f.follower_id === requester.id && f.following_id === req.authUser!.id
    );
    if (!followEdge) {
      res.status(404).json({ message: 'Permintaan follow tidak ditemukan.' });
      return;
    }
    followEdge.is_accepted = true;
    saveDatabase(db);
    res.json({ message: `Permintaan follow dari @${requester.username} diterima.` });
  });

  // Reject pending follow request
  app.delete('/api/v1/users/:username/reject', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const requesterUsername = String(req.params.username || '').trim().toLowerCase();
    const requester = db.users.find((u) => u.username.toLowerCase() === requesterUsername);
    if (!requester) {
      res.status(404).json({ message: 'User tidak ditemukan.' });
      return;
    }
    db.follows = db.follows.filter(
      (f) =>
        !(f.follower_id === requester.id && f.following_id === req.authUser!.id && !f.is_accepted)
    );
    saveDatabase(db);
    res.json({ message: `Permintaan follow dari @${requester.username} ditolak.` });
  });

  // 8. GET /api/v1/following -> ambil daftar user yang diikuti
  app.get('/api/v1/following', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = loadDatabase();
    const following = getFollowingList(db, req.authUser!.id);
    res.json({ following });
  });

  // Health check
  app.get('/api/v1/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'facegram-api',
      runtime: IS_SERVERLESS ? 'vercel-serverless' : 'node-express',
    });
  });

  return app;
}
