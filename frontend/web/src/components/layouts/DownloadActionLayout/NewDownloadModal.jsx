import { useRef, useLayoutEffect } from 'react';
import useNewDownloadModal from '../../../hooks/useNewDownloadModal';
import DownloadIcon from '../../../assets/icons/DownloadIcon';
import XCloseIcon from '../../../assets/icons/XCloseIcon';
import Loading from '../../common/Loading/Loading';
import Step1TypeSelection from './components/Step1TypeSelection';
import Step2UrlAndDestination from './components/Step2UrlAndDestination';
import Step3MediaDetails from './components/Step3MediaDetails';
import Step3ArchiveDetails from './components/Step3ArchiveDetails';
import ModalFooter from './components/ModalFooter';
import './NewDownloadModal.css';

/**
 * Hộp thoại tạo lượt tải thông minh chuẩn macOS với luồng 3 bước (3-Step Wizard)
 * - Bước 1: Chọn loại tải (Step1TypeSelection: Media hoặc Archive)
 * - Bước 2: Nhập liên kết & Duyệt cây thư mục 3 cột (Step2UrlAndDestination)
 * - Bước 3: Xác nhận thông số chi tiết (Step3MediaDetails / Step3ArchiveDetails)
 * Tuân thủ Quy tắc 1, 7, 8, 10, 11, 14, 15, 16 trong AGENTS.md
 */
function NewDownloadModal() {
  const {
    isOpen,
    step,
    direction,
    downloadType,
    url,
    hasUrlError,
    fileName,
    password,
    resolvedData,
    hasServerConnection,
    mountedDrives,
    selectedDrive,
    selectedPath,
    level1Folders,
    level2Folders,
    level3Folders,
    isFetchingTree,
    isResolving,
    inputRef,
    setUrl,
    setPassword,
    handleSelectType,
    handleSelectDrive,
    handleSelectFolder,
    handleCreateFolder,
    handleClose,
    handleNext,
    handleBack,
    handleDownload,
    handleKeyDown,
  } = useNewDownloadModal();

  const dialogRef = useRef(null);
  const prevHeightRef = useRef(null);

  // Progressive enhancement: Tự động đo và chuyển đổi chiều cao linh hoạt cho các trình duyệt chưa bật interpolate-size
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (typeof window !== 'undefined' && window.CSS?.supports?.('interpolate-size', 'allow-keywords')) {
      return;
    }

    const currentHeight = dialog.getBoundingClientRect().height;
    if (prevHeightRef.current && prevHeightRef.current !== currentHeight) {
      const prevHeight = prevHeightRef.current;
      dialog.style.height = `${prevHeight}px`;

      requestAnimationFrame(() => {
        dialog.style.height = step === 2 ? '70vh' : `${currentHeight}px`;

        const handleTransitionEnd = (e) => {
          if (e.target === dialog && e.propertyName === 'height') {
            if (step !== 2) {
              dialog.style.height = '';
            }
            dialog.removeEventListener('transitionend', handleTransitionEnd);
          }
        };
        dialog.addEventListener('transitionend', handleTransitionEnd);
      });
    }
    prevHeightRef.current = currentHeight;
  }, [step]);

  if (!isOpen) return null;

  return (
    <div
      className="new-download-backdrop"
      onClick={handleClose}
      role="presentation"
    >
      <div
        ref={dialogRef}
        className={`new-download-dialog new-download-dialog--step-${step}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-download-dialog-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        {/* Header với Icon và nút đóng */}
        <div className="new-download-dialog__header">
          <div className="new-download-dialog__header-left">
            <div className="new-download-dialog__icon-box">
              <DownloadIcon className="new-download-dialog__icon" />
            </div>
            <div className="new-download-dialog__title-group">
              <h2
                id="new-download-dialog-title"
                className={`new-download-dialog__title ${step > 1 ? 'new-download-dialog__title--shifted' : ''}`}
              >
                New Download
              </h2>
              {step > 1 && (
                <span className="new-download-dialog__subtitle" key={downloadType}>
                  {downloadType === 'archive' ? 'Archive' : 'Media'}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="new-download-dialog__close-btn"
            onClick={handleClose}
            aria-label="Close"
            title="Close"
          >
            <XCloseIcon className="new-download-dialog__close-icon" />
          </button>
        </div>

        {/* Thân hộp thoại: Mount duy nhất component của bước hiện tại kèm hiệu ứng trượt */}
        <div className="new-download-dialog__body">
          {isResolving && (
            <div className="new-download-modal__loading-overlay">
              <Loading text="Verifying link & checking file..." size="md" />
            </div>
          )}

          <div
            key={step}
            className={`new-download-dialog__step-view new-download-dialog__step-view--${direction}`}
          >
            {/* Bước 1: Chọn loại tải */}
            {step === 1 && (
              <Step1TypeSelection onSelectType={handleSelectType} />
            )}

            {/* Bước 2: Nhập link & duyệt cây thư mục */}
            {step === 2 && (
              <Step2UrlAndDestination
                downloadType={downloadType}
                url={url}
                hasUrlError={hasUrlError}
                setUrl={setUrl}
                inputRef={inputRef}
                hasServerConnection={hasServerConnection}
                mountedDrives={mountedDrives}
                selectedDrive={selectedDrive}
                selectedPath={selectedPath}
                level1Folders={level1Folders}
                level2Folders={level2Folders}
                level3Folders={level3Folders}
                isFetchingTree={isFetchingTree}
                handleSelectDrive={handleSelectDrive}
                handleSelectFolder={handleSelectFolder}
              />
            )}

            {/* Bước 3: Hiển thị chi tiết xác nhận */}
            {step === 3 && (
              downloadType === 'archive' ? (
                <Step3ArchiveDetails
                  url={url}
                  selectedDrive={selectedDrive}
                  selectedPath={selectedPath}
                  fileName={fileName}
                  resolvedData={resolvedData}
                  password={password}
                  setPassword={setPassword}
                />
              ) : (
                <Step3MediaDetails
                  url={url}
                  selectedDrive={selectedDrive}
                  selectedPath={selectedPath}
                />
              )
            )}
          </div>
        </div>

        {/* Footer điều khiển chuyển bước và hành động */}
        <ModalFooter
          step={step}
          url={url}
          isResolving={isResolving}
          onClose={handleClose}
          onNext={handleNext}
          onBack={handleBack}
          onDownload={handleDownload}
          onCreateFolder={handleCreateFolder}
        />
      </div>
    </div>
  );
}

export default NewDownloadModal;
