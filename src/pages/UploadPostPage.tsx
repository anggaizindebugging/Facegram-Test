import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ImagePlus, Link2, X } from 'lucide-react';
import { createPost } from '../lib/firestoreFacegram';
import { compressImageFileToDataUrl } from '../lib/imageCompress';
import { useAuth } from '../context/AuthContext';
import { FACEGRAM_LIMITS, isValidFirestoreAttachmentUrl } from '../shared/validationConstants';

interface SelectedImage {
  label: string;
  src: string;
}

const SAMPLE_IMAGES: SelectedImage[] = [
  {
    label: 'Arsitektur Jakarta',
    src: '/src/assets/images/post_jakarta_architecture_1796131988933.jpg',
  },
  {
    label: 'Meja Kerja & Kopi',
    src: '/src/assets/images/post_espresso_workspace_1796131989828.jpg',
  },
  {
    label: 'Matahari Terbit Bromo',
    src: '/src/assets/images/post_mountain_sunrise_1796131990168.jpg',
  },
];

export function UploadPostPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [caption, setCaption] = useState('');
  const [images, setImages] = useState<SelectedImage[]>([]);
  const [externalUrl, setExternalUrl] = useState('');
  const [processingFile, setProcessingFile] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setErrorMessage(null);
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const remaining = FACEGRAM_LIMITS.MAX_ATTACHMENTS - images.length;
    if (remaining <= 0) {
      setErrorMessage(`Maksimal ${FACEGRAM_LIMITS.MAX_ATTACHMENTS} gambar per postingan.`);
      e.target.value = '';
      return;
    }

    setProcessingFile(true);
    try {
      const next: SelectedImage[] = [];
      for (let i = 0; i < Math.min(fileList.length, remaining); i++) {
        const file = fileList[i];
        if (!file.type.startsWith('image/')) {
          setErrorMessage('Hanya file gambar (JPG, PNG, WEBP, GIF) yang diperbolehkan.');
          continue;
        }
        const compressedDataUrl = await compressImageFileToDataUrl(file);
        next.push({
          label: file.name,
          src: compressedDataUrl,
        });
      }
      setImages((prev) => [...prev, ...next]);
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setProcessingFile(false);
      e.target.value = '';
    }
  };

  const handleAddExternalUrl = () => {
    setErrorMessage(null);
    const trimmed = externalUrl.trim();
    if (!trimmed) return;
    if (images.length >= FACEGRAM_LIMITS.MAX_ATTACHMENTS) {
      setErrorMessage(`Maksimal ${FACEGRAM_LIMITS.MAX_ATTACHMENTS} gambar per postingan.`);
      return;
    }
    if (!trimmed.startsWith('https://') || !isValidFirestoreAttachmentUrl(trimmed)) {
      setErrorMessage('Masukkan URL gambar HTTPS yang valid.');
      return;
    }
    setImages((prev) => [...prev, { label: 'URL Gambar', src: trimmed }]);
    setExternalUrl('');
  };

  const handleAddSample = (sample: SelectedImage) => {
    setErrorMessage(null);
    if (images.length >= FACEGRAM_LIMITS.MAX_ATTACHMENTS) {
      setErrorMessage(`Maksimal ${FACEGRAM_LIMITS.MAX_ATTACHMENTS} gambar per postingan.`);
      return;
    }
    setImages((prev) => [...prev, sample]);
  };

  const handleRemoveImage = (index: number) => {
    setImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setErrorMessage(null);

    if (images.length === 0) {
      setErrorMessage('Pilih atau unggah minimal satu gambar.');
      return;
    }

    setSubmitting(true);
    try {
      await createPost({
        author: user,
        caption,
        attachments: images.map((item) => item.src),
      });
      navigate('/feed');
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Gagal mempublikasikan postingan ke Firestore.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-slate-900">Buat Post Baru</h1>
        <p className="text-sm text-slate-600 mt-0.5">
          Unggah gambar dari perangkat, URL HTTPS, atau galeri contoh untuk disimpan permanen di
          Cloud Firestore.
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
            className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-slate-300 hover:border-blue-500 rounded-xl p-7 bg-slate-50 hover:bg-blue-50/30 transition-colors cursor-pointer text-center"
          >
            <ImagePlus className="w-7 h-7 text-slate-500" />
            <span className="text-sm font-medium text-slate-800">
              {processingFile ? 'Mengompresi gambar...' : 'Pilih gambar dari perangkat Anda'}
            </span>
            <span className="text-xs text-slate-500">
              Gambar otomatis dioptimalkan agar tersimpan cepat &amp; permanen di database
            </span>
            <input
              id="post-image-input"
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              multiple
              disabled={processingFile}
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>
        </div>

        {/* Optional HTTPS URL */}
        <div className="space-y-2">
          <label htmlFor="post-image-url" className="block text-xs font-medium text-slate-600">
            Atau tempel tautan gambar HTTPS
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="post-image-url"
                type="url"
                value={externalUrl}
                onChange={(e) => setExternalUrl(e.target.value)}
                placeholder="https://images.unsplash.com/..."
                className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>
            <button
              type="button"
              onClick={handleAddExternalUrl}
              className="px-3.5 py-2 text-xs font-medium text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
            >
              Tambah URL
            </button>
          </div>
        </div>

        {/* Sample quick-pick images */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-600">Atau pilih foto contoh siap pakai</p>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_IMAGES.map((sample) => (
              <button
                key={sample.src}
                type="button"
                onClick={() => handleAddSample(sample)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                + {sample.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Image Preview Grid */}
        {images.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-slate-600">
              Pratinjau Gambar ({images.length}/{FACEGRAM_LIMITS.MAX_ATTACHMENTS})
            </p>
            <div
              data-testid="upload-preview-grid"
              className="grid grid-cols-1 sm:grid-cols-2 gap-3"
            >
              {images.map((item, idx) => (
                <div
                  key={`${item.label}-${idx}`}
                  className="relative border border-slate-200 rounded-lg overflow-hidden bg-slate-100"
                >
                  <img
                    src={item.src}
                    alt={`Pratinjau ${item.label}`}
                    className="w-full aspect-[4/3] object-cover block"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(idx)}
                    aria-label={`Hapus pratinjau ${item.label}`}
                    className="absolute top-2 right-2 p-1.5 bg-slate-900/80 hover:bg-slate-900 text-white rounded-full cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                  <div className="px-3 py-1.5 bg-white border-t border-slate-200 text-xs text-slate-600 truncate">
                    {item.label}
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
            maxLength={FACEGRAM_LIMITS.CAPTION_MAX}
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
            disabled={submitting || processingFile}
            className="px-5 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {submitting ? 'Menyimpan...' : 'Publikasikan Post'}
          </button>
        </div>
      </form>
    </main>
  );
}
