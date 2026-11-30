import { useState, useRef } from 'react';
import NewFolderIcon from '../../../../assets/icons/NewFolderIcon';
import ChevronLeft from '../../../../assets/icons/ChevronLeft';
import ChevronRight from '../../../../assets/icons/ChevronRight';
import XCloseIcon from '../../../../assets/icons/XCloseIcon';
import DownloadIcon from '../../../../assets/icons/DownloadIcon';
import CheckIcon from '../../../../assets/icons/CheckIcon';
import { validateFileSystemName } from '../../../../utils/mediaUtils';
import './ModalFooter.css';

/**
 * Footer điều khiển chuyển bước và hành động của New Download Modal
 * - Bước 1: Nút New Folder bên trái (trượt mở rộng 400ms), Cancel & Next bên phải
 * - Bước 2: Nút Back bên trái (quay lại Bước 1), Cancel & Download bên phải
 * Tuân thủ Quy tắc 1 (BEM Scope), Quy tắc 8, 14, 15, 16
 */
export function ModalFooter({
  step = 1,
  url = '',
  isResolving = false,
  onClose,
  onNext,
  onBack,
  onDownload,
  onCreateFolder,
}) {
  const [isExpanded, setIsExpanded] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef(null);

  const handleStartCreate = () => {
    setFolderName('');
    setIsExpanded(true);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 100);
  };

  const handleCancelCreate = () => {
    if (isSubmitting) return;
    setIsExpanded(false);
    setFolderName('');
  };

  const handleConfirmCreate = async () => {
    const { valid, trimmed } = validateFileSystemName(folderName, 'Folder');
    if (!valid || isSubmitting) return;

    setIsSubmitting(true);
    try {
      const success = await onCreateFolder?.(trimmed);
      if (success !== false) {
        setIsExpanded(false);
        setFolderName('');
      }
    } catch {
      // Bắt ngoại lệ để tránh unhandled rejection
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      handleConfirmCreate();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      handleCancelCreate();
    }
  };

  // Bước 1: Chỉ hiển thị nút Cancel
  if (step === 1) {
    return (
      <div className="modal-footer">
        <div className="modal-footer__default" style={{ justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="modal-footer__btn modal-footer__btn--cancel"
            onClick={onClose}
          >
            <XCloseIcon className="modal-footer__btn-icon modal-footer__btn-icon--close" />
            <span>Cancel</span>
          </button>
        </div>
      </div>
    );
  }

  // Bước 3: Nút Back bên trái, Cancel & Download bên phải
  if (step === 3) {
    return (
      <div className="modal-footer">
        <div className="modal-footer__default">
          <button
            type="button"
            className="modal-footer__btn modal-footer__btn--cancel"
            onClick={onBack}
          >
            <ChevronLeft className="modal-footer__btn-icon" />
            <span>Back</span>
          </button>
          <div className="modal-footer__actions">
            <button
              type="button"
              className="modal-footer__btn modal-footer__btn--cancel"
              onClick={onClose}
            >
              <XCloseIcon className="modal-footer__btn-icon modal-footer__btn-icon--close" />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              className="modal-footer__btn modal-footer__btn--download"
              onClick={onDownload}
            >
              <DownloadIcon className="modal-footer__btn-icon" />
              <span>Download</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Bước 2: Nút Back & New Folder bên trái, Cancel & Next bên phải
  return (
    <div className="modal-footer">
      <div
        className={`modal-footer__default ${
          isExpanded ? 'modal-footer__default--hidden' : ''
        }`}
      >
        <div className="modal-footer__actions">
          <button
            type="button"
            className="modal-footer__btn modal-footer__btn--cancel"
            onClick={onBack}
            tabIndex={isExpanded ? -1 : 0}
          >
            <ChevronLeft className="modal-footer__btn-icon" />
            <span>Back</span>
          </button>
          <button
            type="button"
            className="modal-footer__btn modal-footer__btn--new-folder"
            onClick={handleStartCreate}
            tabIndex={isExpanded ? -1 : 0}
          >
            <NewFolderIcon className="modal-footer__btn-icon" />
            <span>New Folder</span>
          </button>
        </div>

        <div className="modal-footer__actions">
          <button
            type="button"
            className="modal-footer__btn modal-footer__btn--cancel"
            onClick={onClose}
            tabIndex={isExpanded ? -1 : 0}
          >
            <XCloseIcon className="modal-footer__btn-icon modal-footer__btn-icon--close" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            className="modal-footer__btn modal-footer__btn--download"
            onClick={onNext}
            disabled={!url.trim() || isResolving}
            tabIndex={isExpanded ? -1 : 0}
          >
            <span>{isResolving ? 'Checking...' : 'Next'}</span>
            <ChevronRight className="modal-footer__btn-icon" />
          </button>
        </div>
      </div>

      {/* Thanh input trượt mở rộng (400ms) */}
      <div
        className={`modal-footer__folder-slider ${
          isExpanded ? 'modal-footer__folder-slider--expanded' : ''
        }`}
      >
        <input
          ref={inputRef}
          type="text"
          className="modal-footer__folder-inline-input"
          placeholder="New folder name..."
          value={folderName}
          onChange={(e) => setFolderName(e.target.value)}
          onKeyDown={handleKeyDown}
          autoComplete="off"
          spellCheck="false"
          tabIndex={isExpanded ? 0 : -1}
        />
        <div className="modal-footer__folder-inline-actions">
          <button
            type="button"
            className="modal-footer__btn modal-footer__btn--cancel-inline"
            onClick={handleCancelCreate}
            tabIndex={isExpanded ? 0 : -1}
          >
            <XCloseIcon className="modal-footer__btn-icon modal-footer__btn-icon--close" />
            <span>Cancel</span>
          </button>
          <button
            type="button"
            className="modal-footer__btn modal-footer__btn--create"
            onClick={handleConfirmCreate}
            disabled={!folderName.trim() || isSubmitting}
            tabIndex={isExpanded ? 0 : -1}
          >
            <CheckIcon className="modal-footer__btn-icon modal-footer__btn-icon--check" />
            <span>Create</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default ModalFooter;
