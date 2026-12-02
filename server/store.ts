import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { FacegramDatabase } from '../src/shared/facegramDomain.js';

export const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

const DATA_DIR = IS_SERVERLESS
  ? path.join(os.tmpdir(), 'facegram-data')
  : path.resolve(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'facegram-db.json');

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) {
    return false;
  }
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) {
    return false;
  }
  const derivedBuffer = crypto.scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expectedHex, 'hex');
  if (derivedBuffer.length !== expectedBuffer.length) {
    return false;
  }
  return crypto.timingSafeEqual(derivedBuffer, expectedBuffer);
}

function createInitialDatabase(): FacegramDatabase {
  const now = Date.now();
  const hoursAgo = (h: number) => new Date(now - h * 3600 * 1000).toISOString();
  const demoPasswordHash = () => hashPassword('password123');

  return {
    next_user_id: 5,
    next_post_id: 5,
    next_attachment_id: 5,
    next_follow_id: 4,
    users: [
      {
        id: 1,
        full_name: 'Nadia Putri',
        username: 'nadia_putri',
        bio: 'Fullstack developer & peserta LKS Web Technologies. Membangun REST API Laravel + React.',
        avatar_url: '/src/assets/images/avatar_nadia_1796131990453.jpg',
        is_private: false,
        password_hash: demoPasswordHash(),
        created_at: hoursAgo(72),
      },
      {
        id: 2,
        full_name: 'Bima Pratama',
        username: 'bima_pratama',
        bio: 'Product designer & kopi enthusiast. Berbagi catatan arsitektur antarmuka.',
        avatar_url: '/src/assets/images/avatar_bima_1796131990758.jpg',
        is_private: false,
        password_hash: demoPasswordHash(),
        created_at: hoursAgo(60),
      },
      {
        id: 3,
        full_name: 'Sari Lestari',
        username: 'sari_lestari',
        bio: 'Akun privat. Fotografi dokumenter & arsip perjalanan Jawa Timur.',
        avatar_url: '/src/assets/images/avatar_sari_1796131991024.jpg',
        is_private: true,
        password_hash: demoPasswordHash(),
        created_at: hoursAgo(48),
      },
      {
        id: 4,
        full_name: 'Dimas Prasetyo',
        username: 'dimas_prasetyo',
        bio: 'Backend engineer. Fokus pada desain skema database relasional & keamanan API.',
        avatar_url: null,
        is_private: false,
        password_hash: demoPasswordHash(),
        created_at: hoursAgo(36),
      },
    ],
    posts: [
      {
        id: 1,
        user_id: 1,
        caption: 'Menyusun skema ER Diagram Facegram dan menguji endpoint Bearer Token sebelum implementasi frontend React.',
        created_at: hoursAgo(14),
      },
      {
        id: 2,
        user_id: 2,
        caption: 'Pagi di teras kopi Jakarta Selatan sambil merapikan komponen UI agar konsisten dan mudah dibaca.',
        created_at: hoursAgo(8),
      },
      {
        id: 3,
        user_id: 3,
        caption: 'Kabut pagi di lereng Bromo saat matahari mulai terbit. (Post ini terproteksi akun privat Sari.)',
        created_at: hoursAgo(4),
      },
      {
        id: 4,
        user_id: 4,
        caption: 'Validasi relasi one-to-many user -> posts dan many-to-many follows sudah berjalan bersih tanpa duplikasi.',
        created_at: hoursAgo(2),
      },
    ],
    attachments: [
      {
        id: 1,
        post_id: 1,
        storage_path: '/src/assets/images/post_espresso_workspace_1796131989828.jpg',
        created_at: hoursAgo(14),
      },
      {
        id: 2,
        post_id: 2,
        storage_path: '/src/assets/images/post_jakarta_architecture_1796131988933.jpg',
        created_at: hoursAgo(8),
      },
      {
        id: 3,
        post_id: 3,
        storage_path: '/src/assets/images/post_mountain_sunrise_1796131990168.jpg',
        created_at: hoursAgo(4),
      },
      {
        id: 4,
        post_id: 4,
        storage_path: '/src/assets/images/post_espresso_workspace_1796131989828.jpg',
        created_at: hoursAgo(2),
      },
    ],
    follows: [
      {
        id: 1,
        follower_id: 1,
        following_id: 2,
        is_accepted: true,
        created_at: hoursAgo(24),
      },
      {
        id: 2,
        follower_id: 2,
        following_id: 1,
        is_accepted: true,
        created_at: hoursAgo(20),
      },
      {
        id: 3,
        follower_id: 4,
        following_id: 1,
        is_accepted: true,
        created_at: hoursAgo(16),
      },
    ],
    tokens: [],
  };
}

let cachedDb: FacegramDatabase | null = null;

export function loadDatabase(): FacegramDatabase {
  if (cachedDb) {
    return cachedDb;
  }
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (!fs.existsSync(DB_PATH)) {
      const initial = createInitialDatabase();
      fs.writeFileSync(DB_PATH, JSON.stringify(initial, null, 2), 'utf8');
      cachedDb = initial;
      return cachedDb;
    }
    const raw = fs.readFileSync(DB_PATH, 'utf8');
    cachedDb = JSON.parse(raw) as FacegramDatabase;
    return cachedDb;
  } catch {
    cachedDb = createInitialDatabase();
    return cachedDb;
  }
}

export function saveDatabase(db: FacegramDatabase): void {
  cachedDb = db;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2), 'utf8');
  } catch {
    // Keep in-memory state if ephemeral disk write fails
  }
}
