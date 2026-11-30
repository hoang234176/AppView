import { useCallback } from 'react';
import SaveDestinationBrowser from './SaveDestinationBrowser';
import PasteIcon from '../../../../assets/icons/PasteIcon';
import XCloseIcon from '../../../../assets/icons/XCloseIcon';
import './Step2UrlAndDestination.css';

/**
 * Bước 2: Nhập Link và Chọn nơi lưu (Dùng chung cho cả Media và Archive)
 * Hỗ trợ nút Paste và nút X (Clear) song song ngay trong lòng thanh input (Lựa chọn B)
 * Phân rã modular theo Quy tắc 1, 8, 10, 14, 15, 16 trong AGENTS.md
 */
export function Step2UrlAndDestination({
  downloadType,
  url,
  hasUrlError = false,
  setUrl,
  inputRef,
  hasServerConnection,
  mountedDrives,
  selectedDrive,
  selectedPath,
  level1Folders,
  level2Folders,
  level3Folders,
  isFetchingTree,
  handleSelectDrive,
  handleSelectFolder,
}) {
  const handlePaste = useCallback(async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) {
        setUrl(text.trim());
      }
    } catch {
      // Bắt ngoại lệ khi trình duyệt chặn quyền đọc clipboard
    }
  }, [setUrl]);

  const handleClear = useCallback(() => {
    setUrl('');
    inputRef.current?.focus();
  }, [setUrl, inputRef]);

  return (
    <>
      {/* Ô nhập URL */}
      <div className="step2-url-box">
        <div className="step2-url-header">
          <label htmlFor="download-url-input" className="step2-field-label">
            {downloadType === 'archive' ? 'Archive Download URL' : 'Media Download URL'}
          </label>
        </div>

        <div className="step2-input-wrapper">
          <input
            ref={inputRef}
            id="download-url-input"
            type="text"
            className={`step2-input step2-input--url ${hasUrlError ? 'is-error' : ''}`}
            placeholder="https://..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            autoComplete="off"
            spellCheck="false"
          />
          <div className="step2-input-actions">
            {Boolean(url) && (
              <button
                type="button"
                className="step2-action-btn step2-action-btn--clear"
                onClick={handleClear}
                aria-label="Clear URL"
                title="Clear"
              >
                <XCloseIcon className="step2-action-icon step2-action-icon--clear" />
              </button>
            )}
            <button
              type="button"
              className="step2-action-btn step2-action-btn--paste"
              onClick={handlePaste}
              aria-label="Paste from clipboard"
              title="Paste"
            >
              <PasteIcon className="step2-action-icon" />
              <span className="step2-action-text">Paste</span>
            </button>
          </div>
        </div>
      </div>

      {/* Trình duyệt chọn nơi lưu dạng macOS Miller Columns kết nối cây thư mục thật */}
      <SaveDestinationBrowser
        hasServerConnection={hasServerConnection}
        mountedDrives={mountedDrives}
        selectedDrive={selectedDrive}
        selectedPath={selectedPath}
        level1Folders={level1Folders}
        level2Folders={level2Folders}
        level3Folders={level3Folders}
        isFetchingTree={isFetchingTree}
        onSelectDrive={handleSelectDrive}
        onSelectFolder={handleSelectFolder}
      />
    </>
  );
}

export default Step2UrlAndDestination;
