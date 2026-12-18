import { TrashIcon, UploadIcon } from './Icons';

interface VoiceImportProps {
  importing: boolean;
  importedName: string | null;
  onImport: (file: File) => void;
  onRemove?: () => void;
}

export function VoiceImport({ importing, importedName, onImport, onRemove }: VoiceImportProps) {
  return (
    <div className="voice-import-row">
      <label className={`voice-import-button${importing ? ' is-busy' : ''}`}>
        <input
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          disabled={importing}
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) onImport(file);
          }}
        />
        {importing ? (
          <span className="button-spinner" aria-hidden="true" />
        ) : (
          <UploadIcon size={15} />
        )}
        <span>{importing ? 'Importing voicebank…' : 'Import UTAU / OpenUtau voicebank (.zip)'}</span>
      </label>

      <span className="voice-import-hint">
        Uses the WAV samples and oto.ini in the zip. Studio only.
      </span>

      {importedName && onRemove && (
        <button
          type="button"
          className="voice-remove-button"
          onClick={onRemove}
          title={`Remove ${importedName}`}
        >
          <TrashIcon size={14} />
          Remove imported voice
        </button>
      )}
    </div>
  );
}
