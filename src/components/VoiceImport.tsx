import type { VoiceProfile } from '../lib/types';
import { TrashIcon, UploadIcon } from './Icons';

interface VoiceImportProps {
  importing: boolean;
  importedVoices: VoiceProfile[];
  selectedId: string;
  onImport: (file: File) => void;
  onRemove: (id: string) => void;
}

export function VoiceImport({
  importing,
  importedVoices,
  selectedId,
  onImport,
  onRemove,
}: VoiceImportProps) {
  return (
    <div className="voice-import-row">
      <label className={`voice-import-button${importing ? ' is-busy' : ''}`}>
        <input
          type="file"
          accept=".zip,.rar,application/zip,application/x-zip-compressed,application/vnd.rar,application/x-rar-compressed"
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
        <span>{importing ? 'Importing voicebank…' : 'Import UTAU / OpenUtau voicebank (.zip, .rar)'}</span>
      </label>

      <span className="voice-import-hint">
        Uses the WAV samples and oto.ini in the zip or RAR. Banks with a missing or untidy
        oto.ini still import: aliases come from the WAV names. Background noise is reduced.
        Studio only. RAR files with a password or more than one part do not work.
      </span>

      <span className="voice-import-warning">
        No file size limit. Very large voicebanks can use a lot of memory and storage, and may
        slow down or crash your device. Delete imported files to free space.
      </span>

      {importedVoices.length > 0 && (
        <div className="voice-files">
          <span className="voice-files-label">Imported files</span>
          <ul className="voice-file-list">
            {importedVoices.map((item) => {
              const selected = item.id === selectedId;
              return (
                <li
                  key={item.id}
                  className={`voice-file${selected ? ' is-selected' : ''}`}
                >
                  <span className="voice-file-name" title={item.name}>
                    {item.name}
                  </span>
                  <button
                    type="button"
                    className="voice-remove-button"
                    onClick={() => onRemove(item.id)}
                    aria-label={`Delete ${item.name}`}
                    title={`Delete ${item.name}`}
                  >
                    <TrashIcon size={12} />
                    Delete
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
