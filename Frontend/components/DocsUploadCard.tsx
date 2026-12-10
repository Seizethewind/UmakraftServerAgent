import {useRef, useState} from 'react';
import {AlertCircle, FileUp, Loader2} from 'lucide-react';

interface DocsUploadCardProps {
  uploading: boolean;
  onUpload: (params: {file: File; title?: string; tags?: string[]}) => Promise<unknown>;
}

const MAX_FILE_BYTES = 15 * 1024 * 1024;
const ALLOWED_EXT_RE = /\.(pdf|txt|md)$/i;

export function DocsUploadCard({uploading, onUpload}: DocsUploadCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [titleOverride, setTitleOverride] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [localError, setLocalError] = useState('');

  async function processFile(file: File | undefined) {
    if (!file || uploading) return;
    if (!ALLOWED_EXT_RE.test(file.name)) {
      setLocalError('Unsupported file type. Upload a .pdf, .txt, or .md document.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (file.size === 0) {
      setLocalError('Uploaded file is empty.');
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
      setLocalError(`File "${file.name}" is ${sizeMb} MB, which exceeds the 15 MB maximum.`);
      if (inputRef.current) inputRef.current.value = '';
      return;
    }
    setLocalError('');
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
    const res = await onUpload({
      file,
      title: titleOverride.trim() || undefined,
      tags,
    });
    if (res) {
      setTitleOverride('');
      setTagsInput('');
    }
    if (inputRef.current) inputRef.current.value = '';
  }

  return (
    <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5 space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <input
          type="text"
          value={titleOverride}
          onChange={(e) => setTitleOverride(e.target.value)}
          placeholder="Optional title override (defaults to filename)"
          className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
        />
        <input
          type="text"
          value={tagsInput}
          onChange={(e) => setTagsInput(e.target.value)}
          placeholder="Optional tags, comma-separated (e.g. rules, club)"
          className="rounded-xl border border-slate-800 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
        />
      </div>

      {localError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-900/60 bg-red-950/40 px-3.5 py-2.5 text-xs text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{localError}</span>
        </div>
      )}

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          void processFile(e.dataTransfer.files[0]);
        }}
        className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors ${
          dragging
            ? 'border-blue-500 bg-blue-950/20'
            : 'border-slate-800 bg-slate-950 hover:border-slate-700'
        }`}
      >
        {uploading ? (
          <Loader2 className="h-7 w-7 animate-spin text-blue-400" aria-hidden="true" />
        ) : (
          <FileUp className="h-7 w-7 text-amber-400" aria-hidden="true" />
        )}
        <div className="space-y-1">
          <p className="text-sm font-medium text-slate-100">
            {uploading
              ? 'Extracting text and queuing section-by-section rewrite...'
              : 'Drop a .pdf, .txt, or .md file here to stage in Unverified Docs'}
          </p>
          <p className="text-xs text-slate-400">
            PDFs are converted to plain text in memory and never stored as binary files · Max 15 MB
          </p>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.txt,.md,application/pdf,text/plain,text/markdown"
          onChange={(e) => void processFile(e.target.files?.[0])}
          className="hidden"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 text-sm font-medium text-slate-100 hover:bg-slate-800 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FileUp className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <span>{uploading ? 'Uploading...' : 'Select File'}</span>
        </button>
      </div>
    </div>
  );
}
