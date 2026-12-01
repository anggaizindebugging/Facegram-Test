import { useState } from 'react';
import axios from 'axios';
import { Check, Copy, Play } from 'lucide-react';
import { apiClient, getApiAuthToken } from '../lib/api';
import { useAuth } from '../context/AuthContext';

type ReferenceTab = 'er' | 'laravel' | 'rubric';
type EntityKey = 'users' | 'posts' | 'attachments' | 'follows';

interface EntitySpec {
  name: EntityKey;
  title: string;
  description: string;
  columns: { name: string; type: string; key?: 'PK' | 'FK' | 'UQ'; note: string }[];
  migrationCode: string;
}

const ENTITIES: Record<EntityKey, EntitySpec> = {
  users: {
    name: 'users',
    title: 'Tabel users',
    description: 'Menyimpan akun pengguna, kredensial password ter-hash, serta status akun privat.',
    columns: [
      { name: 'id', type: 'bigint unsigned', key: 'PK', note: 'Primary key auto increment' },
      { name: 'full_name', type: 'varchar(255)', note: 'Nama lengkap pengguna' },
      { name: 'username', type: 'varchar(255)', key: 'UQ', note: 'Username unik (slug)' },
      { name: 'bio', type: 'text nullable', note: 'Deskripsi singkat profil' },
      { name: 'is_private', type: 'boolean', note: 'Default false; proteksi konten jika true' },
      { name: 'password', type: 'varchar(255)', note: 'Hash bcrypt/scrypt' },
      { name: 'created_at / updated_at', type: 'timestamp', note: 'Timestamps Laravel' },
    ],
    migrationCode: `Schema::create('users', function (Blueprint $table) {
    $table->id();
    $table->string('full_name');
    $table->string('username')->unique();
    $table->text('bio')->nullable();
    $table->boolean('is_private')->default(false);
    $table->string('password');
    $table->timestamps();
});`,
  },
  posts: {
    name: 'posts',
    title: 'Tabel posts',
    description: 'Menyimpan unggahan caption milik user. Berelasi One-to-Many dari users.',
    columns: [
      { name: 'id', type: 'bigint unsigned', key: 'PK', note: 'Primary key auto increment' },
      { name: 'user_id', type: 'bigint unsigned', key: 'FK', note: 'Ref -> users.id (cascade delete)' },
      { name: 'caption', type: 'text', note: 'Teks keterangan postingan' },
      { name: 'created_at / updated_at', type: 'timestamp', note: 'Timestamps Laravel' },
    ],
    migrationCode: `Schema::create('posts', function (Blueprint $table) {
    $table->id();
    $table->foreignId('user_id')->constrained('users')->cascadeOnDelete();
    $table->text('caption')->nullable();
    $table->timestamps();
});`,
  },
  attachments: {
    name: 'attachments',
    title: 'Tabel attachments',
    description: 'Menyimpan path file gambar milik setiap post. Berelasi One-to-Many dari posts.',
    columns: [
      { name: 'id', type: 'bigint unsigned', key: 'PK', note: 'Primary key auto increment' },
      { name: 'post_id', type: 'bigint unsigned', key: 'FK', note: 'Ref -> posts.id (cascade delete)' },
      { name: 'storage_path', type: 'varchar(255)', note: 'Path file gambar pada storage/uploads' },
      { name: 'created_at / updated_at', type: 'timestamp', note: 'Timestamps Laravel' },
    ],
    migrationCode: `Schema::create('attachments', function (Blueprint $table) {
    $table->id();
    $table->foreignId('post_id')->constrained('posts')->cascadeOnDelete();
    $table->string('storage_path');
    $table->timestamps();
});`,
  },
  follows: {
    name: 'follows',
    title: 'Tabel follows',
    description: 'Tabel pivot Many-to-Many (users follow users) dengan status persetujuan akun privat.',
    columns: [
      { name: 'id', type: 'bigint unsigned', key: 'PK', note: 'Primary key auto increment' },
      { name: 'follower_id', type: 'bigint unsigned', key: 'FK', note: 'Ref -> users.id (pengikut)' },
      { name: 'following_id', type: 'bigint unsigned', key: 'FK', note: 'Ref -> users.id (yang diikuti)' },
      { name: 'is_accepted', type: 'boolean', note: 'true untuk publik, false menunggu acc privat' },
      { name: 'created_at / updated_at', type: 'timestamp', note: 'Timestamps Laravel' },
    ],
    migrationCode: `Schema::create('follows', function (Blueprint $table) {
    $table->id();
    $table->foreignId('follower_id')->constrained('users')->cascadeOnDelete();
    $table->foreignId('following_id')->constrained('users')->cascadeOnDelete();
    $table->boolean('is_accepted')->default(true);
    $table->unique(['follower_id', 'following_id']);
    $table->timestamps();
});`,
  },
};

const LARAVEL_FILES: { id: string; title: string; path: string; code: string }[] = [
  {
    id: 'routes',
    title: 'routes/api.php',
    path: 'BACKEND/routes/api.php',
    code: `<?php

use Illuminate\\Support\\Facades\\Route;
use App\\Http\\Controllers\\Api\\V1\\AuthController;
use App\\Http\\Controllers\\Api\\V1\\PostController;
use App\\Http\\Controllers\\Api\\V1\\FollowController;

Route::prefix('v1')->group(function () {
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/login', [AuthController::class, 'login']);

    Route::middleware('auth:sanctum')->group(function () {
        Route::post('/auth/logout', [AuthController::class, 'logout']);

        Route::get('/posts', [PostController::class, 'index']);
        Route::post('/posts', [PostController::class, 'store']);
        Route::delete('/posts/{id}', [PostController::class, 'destroy']);

        Route::post('/users/{username}/follow', [FollowController::class, 'follow']);
        Route::delete('/users/{username}/unfollow', [FollowController::class, 'unfollow']);
        Route::get('/following', [FollowController::class, 'following']);
    });
});`,
  },
  {
    id: 'auth',
    title: 'AuthController.php',
    path: 'BACKEND/app/Http/Controllers/Api/V1/AuthController.php',
    code: `<?php

namespace App\\Http\\Controllers\\Api\\V1;

use App\\Http\\Controllers\\Controller;
use App\\Models\\User;
use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\Hash;

class AuthController extends Controller
{
    public function register(Request $request)
    {
        $validated = $request->validate([
            'full_name' => 'required|string|min:2',
            'username' => 'required|string|alpha_dash|min:3|unique:users,username',
            'bio' => 'nullable|string|max:160',
            'password' => 'required|string|min:6',
            'is_private' => 'boolean',
        ]);

        $user = User::create([
            'full_name' => $validated['full_name'],
            'username' => strtolower($validated['username']),
            'bio' => $validated['bio'] ?? '',
            'is_private' => $validated['is_private'] ?? false,
            'password' => Hash::make($validated['password']),
        ]);

        $token = $user->createToken('facegram-token')->plainTextToken;

        return response()->json([
            'message' => 'Registrasi berhasil.',
            'token' => $token,
            'user' => $user,
        ], 201);
    }

    public function login(Request $request)
    {
        $request->validate([
            'username' => 'required|string',
            'password' => 'required|string',
        ]);

        $user = User::where('username', strtolower($request->username))->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            return response()->json(['message' => 'Username atau password salah.'], 401);
        }

        $token = $user->createToken('facegram-token')->plainTextToken;

        return response()->json([
            'message' => 'Login berhasil.',
            'token' => $token,
            'user' => $user,
        ]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();
        return response()->json(['message' => 'Logout berhasil.']);
    }
}`,
  },
  {
    id: 'post',
    title: 'PostController.php',
    path: 'BACKEND/app/Http/Controllers/Api/V1/PostController.php',
    code: `<?php

namespace App\\Http\\Controllers\\Api\\V1;

use App\\Http\\Controllers\\Controller;
use App\\Models\\Post;
use Illuminate\\Http\\Request;
use Illuminate\\Support\\Facades\\Storage;

class PostController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $acceptedFollowingIds = $user->following()
            ->wherePivot('is_accepted', true)
            ->pluck('users.id')
            ->push($user->id);

        $posts = Post::with(['user', 'attachments'])
            ->whereIn('user_id', $acceptedFollowingIds)
            ->latest()
            ->get();

        return response()->json(['posts' => $posts]);
    }

    public function store(Request $request)
    {
        $request->validate([
            'caption' => 'nullable|string',
            'attachments' => 'required|array|min:1',
            'attachments.*' => 'image|mimes:jpg,jpeg,png,webp|max:5120',
        ]);

        $post = $request->user()->posts()->create([
            'caption' => $request->input('caption', ''),
        ]);

        foreach ($request->file('attachments') as $file) {
            $path = $file->store('posts', 'public');
            $post->attachments()->create([
                'storage_path' => Storage::url($path),
            ]);
        }

        return response()->json([
            'message' => 'Post berhasil dibuat.',
            'post' => $post->load(['user', 'attachments']),
        ], 201);
    }

    public function destroy(Request $request, int $id)
    {
        $post = Post::find($id);
        if (! $post) {
            return response()->json(['message' => 'Post tidak ditemukan.'], 404);
        }
        if ($post->user_id !== $request->user()->id) {
            return response()->json(['message' => 'Forbidden.'], 403);
        }

        $post->delete();
        return response()->json(['message' => 'Post berhasil dihapus.']);
    }
}`,
  },
  {
    id: 'follow',
    title: 'FollowController.php',
    path: 'BACKEND/app/Http/Controllers/Api/V1/FollowController.php',
    code: `<?php

namespace App\\Http\\Controllers\\Api\\V1;

use App\\Http\\Controllers\\Controller;
use App\\Models\\Follow;
use App\\Models\\User;
use Illuminate\\Http\\Request;

class FollowController extends Controller
{
    public function follow(Request $request, string $username)
    {
        $target = User::where('username', $username)->first();
        if (! $target) {
            return response()->json(['message' => 'User tidak ditemukan.'], 404);
        }

        if ($target->id === $request->user()->id) {
            return response()->json(['message' => 'Tidak dapat mengikuti diri sendiri.'], 422);
        }

        $exists = Follow::where('follower_id', $request->user()->id)
            ->where('following_id', $target->id)
            ->exists();

        if ($exists) {
            return response()->json(['message' => 'Sudah mengikuti user ini.'], 422);
        }

        $follow = Follow::create([
            'follower_id' => $request->user()->id,
            'following_id' => $target->id,
            'is_accepted' => ! $target->is_private,
        ]);

        return response()->json([
            'message' => $follow->is_accepted ? 'Berhasil mengikuti user.' : 'Permintaan follow dikirim.',
            'status' => $follow->is_accepted ? 'following' : 'requested',
        ]);
    }

    public function unfollow(Request $request, string $username)
    {
        $target = User::where('username', $username)->first();
        if (! $target) {
            return response()->json(['message' => 'User tidak ditemukan.'], 404);
        }

        Follow::where('follower_id', $request->user()->id)
            ->where('following_id', $target->id)
            ->delete();

        return response()->json(['message' => 'Berhasil unfollow user.']);
    }

    public function following(Request $request)
    {
        $following = $request->user()->following()->get()->map(function ($u) {
            $u->is_requested = ! $u->pivot->is_accepted;
            return $u;
        });

        return response()->json(['following' => $following]);
    }
}`,
  },
];

const JURI_RUBRIC = [
  { no: 1, component: 'Autentikasi (API)', desc: 'Register, Login, token valid', weight: 10 },
  { no: 2, component: 'CRUD Post', desc: 'Create & Delete dengan proteksi user', weight: 15 },
  { no: 3, component: 'Relasi Follow', desc: 'Follow, Unfollow, Validasi follow diri sendiri', weight: 10 },
  { no: 4, component: 'Proteksi Private Akun', desc: 'Post tersembunyi jika bukan follower', weight: 5 },
  { no: 5, component: 'Struktur Database', desc: 'Relasi sesuai dan logis', weight: 5 },
  { no: 6, component: 'Frontend Login & Logout', desc: 'Berfungsi, menyimpan token', weight: 5 },
  { no: 7, component: 'Frontend Feed & Profil', desc: 'Menampilkan post, profil, data', weight: 10 },
  { no: 8, component: 'Upload Post Frontend', desc: 'Form upload & preview berhasil', weight: 10 },
  { no: 9, component: 'Kode Rapi & Konsisten', desc: 'Penamaan, struktur, file', weight: 5 },
  { no: 10, component: 'ER Diagram', desc: 'Mewakili semua entitas dan relasi', weight: 5 },
];

export function ReferencePage() {
  const { user, isAuthenticated } = useAuth();
  const [activeTab, setActiveTab] = useState<ReferenceTab>('er');
  const [selectedEntity, setSelectedEntity] = useState<EntityKey>('users');
  const [selectedLaravelId, setSelectedLaravelId] = useState<string>('routes');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Live API Tester state
  const [apiMethod, setApiMethod] = useState<'GET' | 'POST' | 'DELETE'>('GET');
  const [apiPath, setApiPath] = useState('/posts');
  const [apiResponse, setApiResponse] = useState<{
    status: number;
    body: string;
  } | null>(null);
  const [apiLoading, setApiLoading] = useState(false);

  const handleCopy = async (key: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const runLiveEndpoint = async (method: 'GET' | 'POST' | 'DELETE', path: string) => {
    setApiMethod(method);
    setApiPath(path);
    setApiLoading(true);
    try {
      const res = await apiClient.request({
        method,
        url: path,
      });
      setApiResponse({
        status: res.status,
        body: JSON.stringify(res.data, null, 2),
      });
    } catch (err) {
      if (axios.isAxiosError(err) && err.response) {
        setApiResponse({
          status: err.response.status,
          body: JSON.stringify(err.response.data, null, 2),
        });
      } else {
        setApiResponse({
          status: 500,
          body: JSON.stringify({ message: 'Network error' }, null, 2),
        });
      }
    } finally {
      setApiLoading(false);
    }
  };

  const activeEntity = ENTITIES[selectedEntity];
  const activeLaravelFile =
    LARAVEL_FILES.find((f) => f.id === selectedLaravelId) || LARAVEL_FILES[0];

  return (
    <main className="max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="space-y-4">
        <div>
          <p className="text-sm font-medium text-blue-600">
            LKS SMK Tingkat Provinsi 2025 · Modul Server Side
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900 mt-1">
            ER Diagram, Referensi Laravel 10 &amp; Rubrik Penilaian
          </h1>
        </div>

        {/* Section Tabs */}
        <div
          role="tablist"
          aria-label="Bagian referensi LKS"
          className="inline-flex flex-wrap gap-1 p-1 bg-slate-100 rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'er'}
            onClick={() => setActiveTab('er')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'er'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            ER Diagram (Bagian 3)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'laravel'}
            onClick={() => setActiveTab('laravel')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'laravel'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Referensi Laravel 10 (Bagian 1)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'rubric'}
            onClick={() => setActiveTab('rubric')}
            className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'rubric'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Rubrik Juri &amp; Live API
          </button>
        </div>
      </div>

      {/* TAB 1: Interactive ER Diagram */}
      {activeTab === 'er' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  Entity Relationship Diagram — Facegram
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klik tabel di diagram untuk melihat kolom, foreign key, dan kode migration Laravel.
                </p>
              </div>
            </div>

            {/* Interactive SVG ER Diagram */}
            <div className="border border-slate-100 rounded-lg bg-slate-50 p-3">
              <svg
                viewBox="0 0 740 420"
                className="w-full h-auto"
                role="img"
                aria-label="ER Diagram sistem Facegram dengan tabel users, posts, attachments, dan follows"
              >
                {/* Relationship Lines */}
                {/* 1:N users -> posts */}
                <path
                  d="M 215 110 L 310 110"
                  stroke="#64748b"
                  strokeWidth="2"
                  fill="none"
                />
                <text x="225" y="98" fontSize="11" fontWeight="600" fill="#1e293b">
                  1
                </text>
                <text x="292" y="98" fontSize="11" fontWeight="600" fill="#2563eb">
                  N
                </text>
                <text x="242" y="128" fontSize="10" fill="#475569">
                  memiliki
                </text>

                {/* 1:N posts -> attachments */}
                <path
                  d="M 480 110 L 555 110"
                  stroke="#64748b"
                  strokeWidth="2"
                  fill="none"
                />
                <text x="488" y="98" fontSize="11" fontWeight="600" fill="#1e293b">
                  1
                </text>
                <text x="540" y="98" fontSize="11" fontWeight="600" fill="#2563eb">
                  N
                </text>
                <text x="498" y="128" fontSize="10" fill="#475569">
                  berisi
                </text>

                {/* M:N users <-> follows (follower_id & following_id) */}
                <path
                  d="M 95 198 L 95 315 L 295 315"
                  stroke="#64748b"
                  strokeWidth="2"
                  fill="none"
                />
                <path
                  d="M 155 198 L 155 275 L 295 275"
                  stroke="#94a3b8"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                  fill="none"
                />
                <text x="79" y="218" fontSize="11" fontWeight="600" fill="#1e293b">
                  M
                </text>
                <text x="168" y="266" fontSize="10" fontWeight="600" fill="#475569">
                  following_id (N)
                </text>
                <text x="168" y="332" fontSize="10" fontWeight="600" fill="#475569">
                  follower_id (M)
                </text>

                {/* Entity: users */}
                <g
                  onClick={() => setSelectedEntity('users')}
                  className="cursor-pointer"
                >
                  <rect
                    x="25"
                    y="30"
                    width="190"
                    height="168"
                    rx="8"
                    fill="#ffffff"
                    stroke={selectedEntity === 'users' ? '#2563eb' : '#cbd5e1'}
                    strokeWidth={selectedEntity === 'users' ? '2.5' : '1.5'}
                  />
                  <rect
                    x="25"
                    y="30"
                    width="190"
                    height="32"
                    rx="8"
                    fill={selectedEntity === 'users' ? '#2563eb' : '#0f172a'}
                  />
                  <rect
                    x="25"
                    y="52"
                    width="190"
                    height="10"
                    fill={selectedEntity === 'users' ? '#2563eb' : '#0f172a'}
                  />
                  <text x="38" y="51" fontSize="13" fontWeight="700" fill="#ffffff">
                    users
                  </text>
                  <text x="38" y="82" fontSize="11" fill="#0f172a" fontFamily="monospace">
                    PK id
                  </text>
                  <text x="38" y="102" fontSize="11" fill="#334155" fontFamily="monospace">
                    full_name
                  </text>
                  <text x="38" y="122" fontSize="11" fill="#334155" fontFamily="monospace">
                    UQ username
                  </text>
                  <text x="38" y="142" fontSize="11" fill="#334155" fontFamily="monospace">
                    bio
                  </text>
                  <text x="38" y="162" fontSize="11" fill="#334155" fontFamily="monospace">
                    is_private (bool)
                  </text>
                  <text x="38" y="182" fontSize="11" fill="#334155" fontFamily="monospace">
                    password
                  </text>
                </g>

                {/* Entity: posts */}
                <g
                  onClick={() => setSelectedEntity('posts')}
                  className="cursor-pointer"
                >
                  <rect
                    x="310"
                    y="45"
                    width="170"
                    height="125"
                    rx="8"
                    fill="#ffffff"
                    stroke={selectedEntity === 'posts' ? '#2563eb' : '#cbd5e1'}
                    strokeWidth={selectedEntity === 'posts' ? '2.5' : '1.5'}
                  />
                  <rect
                    x="310"
                    y="45"
                    width="170"
                    height="32"
                    rx="8"
                    fill={selectedEntity === 'posts' ? '#2563eb' : '#0f172a'}
                  />
                  <rect
                    x="310"
                    y="67"
                    width="170"
                    height="10"
                    fill={selectedEntity === 'posts' ? '#2563eb' : '#0f172a'}
                  />
                  <text x="323" y="66" fontSize="13" fontWeight="700" fill="#ffffff">
                    posts
                  </text>
                  <text x="323" y="97" fontSize="11" fill="#0f172a" fontFamily="monospace">
                    PK id
                  </text>
                  <text x="323" y="117" fontSize="11" fill="#2563eb" fontFamily="monospace">
                    FK user_id
                  </text>
                  <text x="323" y="137" fontSize="11" fill="#334155" fontFamily="monospace">
                    caption
                  </text>
                  <text x="323" y="157" fontSize="11" fill="#334155" fontFamily="monospace">
                    created_at
                  </text>
                </g>

                {/* Entity: attachments */}
                <g
                  onClick={() => setSelectedEntity('attachments')}
                  className="cursor-pointer"
                >
                  <rect
                    x="555"
                    y="45"
                    width="160"
                    height="125"
                    rx="8"
                    fill="#ffffff"
                    stroke={selectedEntity === 'attachments' ? '#2563eb' : '#cbd5e1'}
                    strokeWidth={selectedEntity === 'attachments' ? '2.5' : '1.5'}
                  />
                  <rect
                    x="555"
                    y="45"
                    width="160"
                    height="32"
                    rx="8"
                    fill={selectedEntity === 'attachments' ? '#2563eb' : '#0f172a'}
                  />
                  <rect
                    x="555"
                    y="67"
                    width="160"
                    height="10"
                    fill={selectedEntity === 'attachments' ? '#2563eb' : '#0f172a'}
                  />
                  <text x="568" y="66" fontSize="13" fontWeight="700" fill="#ffffff">
                    attachments
                  </text>
                  <text x="568" y="97" fontSize="11" fill="#0f172a" fontFamily="monospace">
                    PK id
                  </text>
                  <text x="568" y="117" fontSize="11" fill="#2563eb" fontFamily="monospace">
                    FK post_id
                  </text>
                  <text x="568" y="137" fontSize="11" fill="#334155" fontFamily="monospace">
                    storage_path
                  </text>
                  <text x="568" y="157" fontSize="11" fill="#334155" fontFamily="monospace">
                    created_at
                  </text>
                </g>

                {/* Entity: follows */}
                <g
                  onClick={() => setSelectedEntity('follows')}
                  className="cursor-pointer"
                >
                  <rect
                    x="295"
                    y="235"
                    width="225"
                    height="145"
                    rx="8"
                    fill="#ffffff"
                    stroke={selectedEntity === 'follows' ? '#2563eb' : '#cbd5e1'}
                    strokeWidth={selectedEntity === 'follows' ? '2.5' : '1.5'}
                  />
                  <rect
                    x="295"
                    y="235"
                    width="225"
                    height="32"
                    rx="8"
                    fill={selectedEntity === 'follows' ? '#2563eb' : '#0f172a'}
                  />
                  <rect
                    x="295"
                    y="257"
                    width="225"
                    height="10"
                    fill={selectedEntity === 'follows' ? '#2563eb' : '#0f172a'}
                  />
                  <text x="308" y="256" fontSize="13" fontWeight="700" fill="#ffffff">
                    follows (Many-to-Many)
                  </text>
                  <text x="308" y="287" fontSize="11" fill="#0f172a" fontFamily="monospace">
                    PK id
                  </text>
                  <text x="308" y="307" fontSize="11" fill="#2563eb" fontFamily="monospace">
                    FK follower_id -&gt; users
                  </text>
                  <text x="308" y="327" fontSize="11" fill="#2563eb" fontFamily="monospace">
                    FK following_id -&gt; users
                  </text>
                  <text x="308" y="347" fontSize="11" fill="#334155" fontFamily="monospace">
                    is_accepted (bool)
                  </text>
                  <text x="308" y="367" fontSize="11" fill="#334155" fontFamily="monospace">
                    created_at
                  </text>
                </g>
              </svg>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-slate-600 pt-1">
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="font-semibold text-slate-900">1. One to Many</p>
                <p className="mt-0.5">users → posts (1 user memiliki banyak post)</p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="font-semibold text-slate-900">2. One to Many</p>
                <p className="mt-0.5">posts → attachments (1 post memiliki banyak gambar)</p>
              </div>
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                <p className="font-semibold text-slate-900">3. Many to Many</p>
                <p className="mt-0.5">users ↔ follows ↔ users (relasi follow antar user)</p>
              </div>
            </div>
          </section>

          {/* Entity Inspector */}
          <aside className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-lg font-semibold text-slate-900">
                {activeEntity.title}
              </h3>
              <div className="flex items-center gap-1">
                {(['users', 'posts', 'attachments', 'follows'] as EntityKey[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSelectedEntity(key)}
                    className={`px-2 py-1 text-xs font-mono rounded cursor-pointer ${
                      selectedEntity === key
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {key}
                  </button>
                ))}
              </div>
            </div>

            <p className="text-sm text-slate-600">{activeEntity.description}</p>

            <div className="border border-slate-200 rounded-lg overflow-hidden">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Kolom</th>
                    <th className="px-3 py-2 font-semibold">Tipe</th>
                    <th className="px-3 py-2 font-semibold">Keterangan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {activeEntity.columns.map((col) => (
                    <tr key={col.name}>
                      <td className="px-3 py-2 font-mono text-slate-900">
                        {col.key ? `${col.key} ` : ''}
                        {col.name}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-600">
                        {col.type}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{col.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-700">
                  Laravel 10 Migration Schema
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy(`mig-${activeEntity.name}`, activeEntity.migrationCode)}
                  className="inline-flex items-center gap-1 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  {copiedKey === `mig-${activeEntity.name}` ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                      Tersalin
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Salin
                    </>
                  )}
                </button>
              </div>
              <pre className="p-3.5 bg-slate-900 text-slate-100 rounded-lg text-xs overflow-x-auto leading-relaxed">
                <code>{activeEntity.migrationCode}</code>
              </pre>
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: Laravel 10 + Sanctum Reference Code */}
      {activeTab === 'laravel' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="space-y-2">
              <h2 className="font-display text-base font-semibold text-slate-900">
                File Referensi Laravel 10 + Sanctum
              </h2>
              <div className="space-y-1">
                {LARAVEL_FILES.map((file) => (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => setSelectedLaravelId(file.id)}
                    className={`w-full text-left px-3 py-2.5 rounded-lg text-xs font-mono transition-colors cursor-pointer ${
                      selectedLaravelId === file.id
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {file.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-2">
              <h3 className="font-display text-sm font-semibold text-slate-900">
                Struktur Pengumpulan ZIP (PDF Hal. 2)
              </h3>
              <pre className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-800 leading-relaxed overflow-x-auto">
{`XX_SERVER_MODULE/
├── BACKEND/          (Laravel 10 + Sanctum)
│   ├── app/
│   ├── database/migrations/
│   ├── routes/api.php
│   └── (tanpa folder vendor/)
└── FRONTEND/         (React 18 / Vue 3)
    ├── index.html
    ├── src/
    └── (tanpa folder node_modules/)`}
              </pre>
            </div>
          </aside>

          <section className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-slate-900">
                  {activeLaravelFile.title}
                </h2>
                <p className="text-xs font-mono text-slate-500 mt-0.5">{activeLaravelFile.path}</p>
              </div>
              <button
                type="button"
                onClick={() => handleCopy(activeLaravelFile.id, activeLaravelFile.code)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {copiedKey === activeLaravelFile.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Tersalin
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Salin Kode
                  </>
                )}
              </button>
            </div>

            <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl text-xs overflow-x-auto leading-relaxed">
              <code>{activeLaravelFile.code}</code>
            </pre>
          </section>
        </div>
      )}

      {/* TAB 3: Rubrik Juri & Live API Tester */}
      {activeTab === 'rubric' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Juri Scoring Table */}
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Template Penilaian Juri (PDF Hal. 3)
              </h2>
              <span className="text-xs font-mono text-slate-600 tabular-nums">
                Total Bobot: 80
              </span>
            </div>

            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-700">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold w-10">No</th>
                    <th className="px-3 py-2.5 font-semibold">Komponen Penilaian</th>
                    <th className="px-3 py-2.5 font-semibold">Deskripsi</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Bobot</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {JURI_RUBRIC.map((row) => (
                    <tr key={row.no} className="hover:bg-slate-50">
                      <td className="px-3 py-2.5 font-mono text-slate-500 tabular-nums">
                        {row.no}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">{row.component}</td>
                      <td className="px-3 py-2.5 text-slate-600">{row.desc}</td>
                      <td className="px-3 py-2.5 font-mono font-semibold text-slate-900 text-right tabular-nums">
                        {row.weight}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Live API Tester against this server */}
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Uji Coba Live REST API (/api/v1)
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {isAuthenticated && user
                  ? `Mengirim Bearer Token aktif milik @${user.username}.`
                  : 'Anda belum login — jalankan endpoint untuk menguji proteksi 401 Unauthenticated, atau masuk terlebih dahulu.'}
              </p>
            </div>

            <div className="space-y-2">
              {[
                { method: 'GET' as const, path: '/posts', label: 'Ambil Newsfeed (GET /posts)' },
                {
                  method: 'GET' as const,
                  path: '/following',
                  label: 'Daftar Following (GET /following)',
                },
                {
                  method: 'GET' as const,
                  path: '/users/sari_lestari',
                  label: 'Cek Proteksi Akun Privat (GET /users/sari_lestari)',
                },
                {
                  method: 'POST' as const,
                  path: `/users/${user?.username || 'nadia_putri'}/follow`,
                  label: 'Uji Validasi Follow Diri Sendiri (422)',
                },
              ].map((endpoint) => (
                <div
                  key={endpoint.label}
                  className="p-3 border border-slate-200 rounded-lg flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-slate-900">{endpoint.label}</p>
                    <p className="text-xs font-mono text-slate-500 truncate">
                      {endpoint.method} /api/v1{endpoint.path}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={apiLoading}
                    onClick={() => runLiveEndpoint(endpoint.method, endpoint.path)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3 h-3" />
                    Kirim
                  </button>
                </div>
              ))}
            </div>

            <div className="text-xs font-mono text-slate-500">
              Header Bearer Token:{' '}
              {getApiAuthToken() ? 'Authorization: Bearer [AKTIF]' : 'Tidak ada token'}
            </div>

            {apiResponse && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-600">
                    {apiMethod} /api/v1{apiPath}
                  </span>
                  <span
                    className={`font-semibold ${
                      apiResponse.status >= 200 && apiResponse.status < 300
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    HTTP {apiResponse.status}
                  </span>
                </div>
                <pre className="p-3.5 bg-slate-900 text-slate-100 rounded-lg text-xs max-h-64 overflow-auto leading-relaxed">
                  <code>{apiResponse.body}</code>
                </pre>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
