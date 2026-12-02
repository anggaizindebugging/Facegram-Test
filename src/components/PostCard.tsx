import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ImageOff, Lock, Pencil, Trash2, X } from 'lucide-react';
import type { FacegramPost } from '../lib/firestoreFacegram';
import { FACEGRAM_LIMITS, isValidFirestoreAttachmentUrl } from '../shared/validationConstants';
import { Avatar } from './Avatar';

interface PostCardProps {
  post: FacegramPost;
  currentUserUid: string;
  onDelete?: (postId: string) => Promise<void>;
  onUpdateCaption?: (postId: string, caption: string) => Promise<void>;
}

function formatRelativeTime(isoDate: string): string {
  const diffMs = Date.now() - new Date(isoDate).getTime();
  const minutes = Math.max(1, Math.floor(diffMs / 60000));
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} hari lalu`;
  return new Date(isoDate).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function PostCard({ post, currentUserUid, onDelete, onUpdateCaption }: PostCardProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draftCaption, setDraftCaption] = useState(post.caption);
  const [savingCaption, setSavingCaption] = useState(false);
  const [brokenImages, setBrokenImages] = useState<Record<number, boolean>>({});
  const isOwner = post.user.uid === currentUserUid;

  const handleConfirmDelete = async () => {
    if (!onDelete) return;
    setDeleting(true);
    try {
      await onDelete(post.id);
    } finally {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const handleSaveCaption = async () => {
    if (!onUpdateCaption) return;
    setSavingCaption(true);
    try {
      await onUpdateCaption(post.id, draftCaption);
      setEditing(false);
    } finally {
      setSavingCaption(false);
    }
  };

  return (
    <article
      data-testid={`post-card-${post.id}`}
      className="bg-white border border-slate-200 rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="px-5 py-4 flex items-center justify-between gap-4 border-b border-slate-100">
        <Link
          to={`/profile/${post.user.username}`}
          className="flex items-center gap-3 min-w-0 group"
        >
          <Avatar name={post.user.full_name} src={post.user.avatar_url || null} size="md" />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display font-semibold text-sm text-slate-900 group-hover:text-blue-600 transition-colors truncate">
                {post.user.full_name}
              </span>
              {post.user.is_private && (
                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-label="Akun privat" />
              )}
            </div>
            <div className="flex items-center gap-1.5 text-xs text-slate-500">
              <span>@{post.user.username}</span>
              <span aria-hidden="true">·</span>
              <time dateTime={post.created_at}>{formatRelativeTime(post.created_at)}</time>
            </div>
          </div>
        </Link>

        {isOwner && (onDelete || onUpdateCaption) && (
          <div className="shrink-0 flex items-center gap-1.5">
            {onUpdateCaption && !confirmDelete && !editing && (
              <button
                type="button"
                onClick={() => {
                  setDraftCaption(post.caption);
                  setEditing(true);
                }}
                aria-label={`Edit caption post ${post.id}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
                Edit
              </button>
            )}
            {onDelete && !confirmDelete && !editing && (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Hapus post ${post.id}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus
              </button>
            )}
            {confirmDelete && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleConfirmDelete}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                >
                  {deleting ? 'Menghapus...' : 'Konfirmasi Hapus'}
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                >
                  Batal
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Media Attachments */}
      {post.attachments.length > 0 && (
        <div
          className={
            post.attachments.length === 1
              ? 'bg-slate-100'
              : 'grid grid-cols-2 gap-0.5 bg-slate-100'
          }
        >
          {post.attachments.map((src, idx) =>
            brokenImages[idx] || !isValidFirestoreAttachmentUrl(src) ? (
              <div
                key={`${post.id}-${idx}`}
                className="aspect-[4/3] w-full flex flex-col items-center justify-center gap-2 bg-slate-100 text-slate-500 p-6"
              >
                <ImageOff className="w-6 h-6 text-slate-400" />
                <span className="text-xs font-medium">Gambar tidak tersedia</span>
              </div>
            ) : (
              <img
                key={`${post.id}-${idx}`}
                src={src}
                alt={post.caption || `Foto oleh ${post.user.full_name}`}
                referrerPolicy="no-referrer"
                onError={() => setBrokenImages((prev) => ({ ...prev, [idx]: true }))}
                className="w-full aspect-[4/3] object-cover block"
              />
            )
          )}
        </div>
      )}

      {/* Caption / Edit Caption */}
      {editing ? (
        <div className="px-5 py-4 space-y-3 bg-slate-50 border-t border-slate-100">
          <textarea
            rows={3}
            maxLength={FACEGRAM_LIMITS.CAPTION_MAX}
            value={draftCaption}
            onChange={(e) => setDraftCaption(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            placeholder="Perbarui caption postingan..."
          />
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={savingCaption}
              onClick={() => setEditing(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Batal
            </button>
            <button
              type="button"
              disabled={savingCaption}
              onClick={handleSaveCaption}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {savingCaption ? 'Menyimpan...' : 'Simpan Caption'}
            </button>
          </div>
        </div>
      ) : (
        post.caption && (
          <div className="px-5 py-4">
            <p className="text-sm leading-relaxed text-slate-800 whitespace-pre-wrap">
              <Link
                to={`/profile/${post.user.username}`}
                className="font-semibold text-slate-900 hover:text-blue-600 mr-2"
              >
                @{post.user.username}
              </Link>
              {post.caption}
            </p>
          </div>
        )
      )}
    </article>
  );
}
