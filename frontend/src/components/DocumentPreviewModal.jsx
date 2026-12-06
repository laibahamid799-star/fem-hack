import { FileText, X } from 'lucide-react';
import { resolveAssetUrl } from '../api/client.js';
import { formatDateTime, formatFileSize } from '../utils/format.js';

export function DocumentPreviewModal({ doc, onClose }) {
  if (!doc) return null;

  const src = resolveAssetUrl(doc.url);
  const isPdf = doc.mimeType === 'application/pdf';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-black/35" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        className="relative z-10 flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] border border-[#E4ECF6] bg-white shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 border-b border-[#EEF1EF] px-6 py-4">
          <div className="min-w-0">
            <h3 className="truncate text-base font-semibold text-[#16191D]">
              {doc.title}
            </h3>
            <p className="text-xs text-[#616A64]">
              {doc.docType} · {formatFileSize(doc.sizeBytes)} · Uploaded{' '}
              {formatDateTime(doc.uploadedAt)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document preview"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-[#F2F5F3]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-auto bg-[#F6F9FD] p-6 flex items-center justify-center">
          {!src ? (
            <div className="text-center text-sm text-[#616A64]">
              <FileText className="mx-auto h-8 w-8 text-[#9AA39D]" />
              <p className="mt-2">Document URL is unavailable.</p>
            </div>
          ) : isPdf ? (
            <iframe
              src={src}
              title={doc.title}
              className="h-[62vh] w-full rounded-xl border border-[#D6E1F0] bg-white"
            />
          ) : (
            <img
              src={src}
              alt={doc.title}
              referrerPolicy="no-referrer"
              className="max-h-[64vh] w-auto rounded-xl border border-[#D6E1F0] bg-white object-contain"
            />
          )}
        </div>
      </div>
    </div>
  );
}

export default DocumentPreviewModal;
