import React from 'react';
import { AlertCircle, CloudUpload, FileSpreadsheet, HardDrive, X } from 'lucide-react';

export interface WorkspaceConfirmRequest {
  title: string;
  description: string;
  targetDriveFolderId?: string;
  targetSpreadsheetLabel?: string;
  affectedItems?: string[];
  confirmLabel?: string;
}

interface WorkspaceConfirmModalProps {
  request: WorkspaceConfirmRequest;
  onConfirm: () => void;
  onCancel: () => void;
}

export const WorkspaceConfirmModal: React.FC<WorkspaceConfirmModalProps> = ({
  request,
  onConfirm,
  onCancel,
}) => {
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/65 p-4 backdrop-blur-xs"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="workspace-confirm-title"
        className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 bg-slate-50 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CloudUpload className="h-5 w-5" />
            </div>
            <div>
              <h3 id="workspace-confirm-title" className="text-sm font-bold text-slate-900">
                {request.title}
              </h3>
              <p className="text-[11px] font-medium text-slate-500">
                Konfirmasi Perubahan Data Google Drive &amp; Google Sheets
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup dialog konfirmasi"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs text-slate-700">
          <p className="leading-relaxed text-slate-800">{request.description}</p>

          {(request.targetDriveFolderId || request.targetSpreadsheetLabel) && (
            <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              {request.targetDriveFolderId && (
                <div className="flex items-center gap-2 text-[11px]">
                  <HardDrive className="h-3.5 w-3.5 shrink-0 text-sky-600" />
                  <span className="font-semibold text-slate-600">Folder Drive:</span>
                  <span className="truncate font-mono font-semibold text-slate-900">
                    {request.targetDriveFolderId}
                  </span>
                </div>
              )}
              {request.targetSpreadsheetLabel && (
                <div className="flex items-center gap-2 text-[11px]">
                  <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span className="font-semibold text-slate-600">Spreadsheet:</span>
                  <span className="truncate font-mono font-semibold text-slate-900">
                    {request.targetSpreadsheetLabel}
                  </span>
                </div>
              )}
            </div>
          )}

          {request.affectedItems && request.affectedItems.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-semibold text-slate-600">
                Rincian yang akan diperbarui ({request.affectedItems.length}):
              </div>
              <ul className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-slate-200 bg-white p-2.5 text-[11px] text-slate-700">
                {request.affectedItems.slice(0, 12).map((item, idx) => (
                  <li key={`${idx}-${item}`} className="flex items-start gap-2">
                    <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                    <span className="break-words">{item}</span>
                  </li>
                ))}
                {request.affectedItems.length > 12 && (
                  <li className="pt-1 font-medium text-slate-500">
                    ...dan {request.affectedItems.length - 12} item lainnya.
                  </li>
                )}
              </ul>
            </div>
          )}

          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-900">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
            <span>
              Tindakan ini akan menulis/memperbarui baris pada Google Spreadsheet dan/atau mengunggah file ke Google Drive Anda.
            </span>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 bg-slate-50 px-5 py-3.5">
          <button
            type="button"
            onClick={onCancel}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800 shadow-sm cursor-pointer"
          >
            <CloudUpload className="h-3.5 w-3.5" />
            <span>{request.confirmLabel || 'Konfirmasi & Kirim'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
