import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ImagePlus, X } from 'lucide-react';
import { apiCreatePost } from '../lib/api';

interface SelectedPreview {
  file: File;
  previewUrl: string;
}

export function UploadPostPage() {
  const navigate = useNavigate();
  const [caption, setCaption] = useState('');
  const [previews, setPreviews] = useState<SelectedPreview[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      for (const item of previews) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, [previews]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const next: SelectedPreview[] = [];
    for (let i = 0; i < Math.min(fileList.length, 4 - previews.length); i++) {
      const file = fileList[i];
      if (!file.type.startsWith('image/')) {
        setErrorMessage('Hanya file gambar (JPG, PNG, WEBP, GIF) yang diperbolehkan.');
        continue;
      }
      next.push({
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }
    setPreviews((prev) => [...prev, ...next]);
    e.target.value = '';
  };

  const handleRemovePreview = (index: number) => {
    setPreviews((prev) => {
      const removed = prev[index];
      if (removed) {
        URL.revokeObjectURL(removed.previewUrl);
      }
      return prev.filter((_, idx) => idx !== index);
    });
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (previews.length === 0) {
      setErrorMessage('Pilih minimal satu gambar untuk diunggah.');
      return;
    }

    setSubmitting(true);
    try {
      await apiCreatePost(
        caption,
        previews.map((p) => p.file)
      );
      navigate('/feed');
    } catch (err) {
      if (axios.isAxiosError(err) && err.response?.data?.message) {
        setErrorMessage(err.response.data.message);
      } else {
        setErrorMessage('Gagal mengunggah post. Pastikan ukuran gambar maksimal 5MB.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Buat Post Baru</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Unggah gambar dengan pratinjau langsung dan tulis caption untuk dibagikan ke Newsfeed.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
      >
        {errorMessage && (
          <div
            role="alert"
            className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700"
          >
            {errorMessage}
          </div>
        )}

        <div>
          <label
            htmlFor="post-image-input"
            className="block text-sm font-medium text-slate-700 mb-2"
          >
            Gambar Postingan (maksimal 4 gambar, JPG/PNG/WEBP)
          </label>

          <label
            htmlFor="post-image-input"
            className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-8 bg-slate-50 hover:bg-blue-50/30 transition-colors cursor-pointer text-center"
          >
            <ImagePlus className="w-7 h-7 text-slate-500" />
            <span className="text-sm font-medium text-slate-800">
              Pilih gambar dari perangkat Anda
            </span>
            <span className="text-xs text-slate-500">
              Pratinjau gambar akan tampil di bawah sebelum dipublikasikan
            </span>
            <input
              id="post-image-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>

        {/* Live Image Preview Grid */}
        {previews.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600">
              Pratinjau Gambar ({previews.length}/4)
            </p>
            <div
              data-testid="upload-preview-grid"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              {previews.map((item, idx) => (
                <div
                  key={item.previewUrl}
                  className="relative border border-slate-200 rounded-lg overflow-hidden bg-slate-100"
                >
                  <img
                    src={item.previewUrl}
                    alt={`Pratinjau ${item.file.name}`}
                    className="w-full aspect-[4/3] object-cover block"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemovePreview(idx)}
                    aria-label={`Hapus pratinjau ${item.file.name}`}
                    className="absolute top-2 right-2 p-1.5 bg-slate-900/80 hover:bg-slate-900 text-white rounded-full cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <div className="px-3 py-1.5 bg-white border-t border-slate-200 text-xs text-slate-600 truncate">
                    {item.file.name}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor="post-caption"
            className="block text-sm font-medium text-slate-700 mb-1.5"
          >
            Caption
          </label>
          <textarea
            id="post-caption"
            rows={4}
            value={caption}
            onChange={(e) => setCaption(e.target.value)}
            placeholder="Tulis cerita atau keterangan untuk foto Anda..."
            className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
          <Link
            to="/feed"
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Mengunggah...' : 'Publikasikan Post'}
          </button>
        </div>
      </form>
    </main>
  );
}
