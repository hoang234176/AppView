import useConflictModal from '../../../../hooks/useConflictModal';
import AlertCircleIcon from '../../../../assets/icons/AlertCircleIcon';
import './ConflictModal.css';

/**
 * Component hiển thị Modal phản hồi khi trùng tên tệp hoặc thư mục (Item Conflict Modal)
 * Đồng bộ 100% phong cách macOS Alert với DeleteFolderModal, NewFolderModal và RenameModal
 * Tuân thủ Quy tắc 1, 2, 7, 10, 11, 14 và 15 của frontend/web/AGENTS.md
 */
function ConflictModal() {
  const {
    isOpen,
    isResolving,
    conflictData,
    isSameFolder,
    handleClose,
    handleKeyDown,
    handleMerge,
    handleReplaceAll,
    handleKeepBoth,
  } = useConflictModal();

  if (!isOpen) return null;

  const itemName = conflictData?.name || 'Untitled';
  const isFolder = conflictData?.type === 'folder';
  const destDrive = conflictData?.destDrive || 'HDD';
  const destPath = conflictData?.destPath ? `/${conflictData.destPath.replace(/^\/+|\/+$/g, '')}` : '';
  const locationText = `${destDrive}${destPath || ' (Root)'}`;

  return (
    <div
      className="conflict-modal-backdrop"
      onClick={handleClose}
      onKeyDown={handleKeyDown}
      tabIndex={-1}
      role="presentation"
    >
      <div
        className="conflict-modal-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="conflict-modal-title"
        aria-describedby="conflict-modal-desc"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header với icon tròn 56px màu vàng hổ phách và căn trái chuẩn macOS Alert */}
        <div className="conflict-modal-dialog__header">
          <div className="conflict-modal-dialog__icon-box">
            <AlertCircleIcon className="conflict-modal-dialog__icon" />
          </div>
          <h2 id="conflict-modal-title" className="conflict-modal-dialog__title">
            Name Conflict
          </h2>
          <p id="conflict-modal-desc" className="conflict-modal-dialog__desc">
            A {isFolder ? 'folder' : 'file'} named{' '}
            <span className="conflict-modal-dialog__target-name">“{itemName}”</span> already exists in{' '}
            <span className="conflict-modal-dialog__location-name">{locationText}</span>. What would you like to do?
          </p>
        </div>

        {/* Danh sách các nút dạng viên thuốc (Pill shape) xếp dọc chuẩn macOS Action Sheet */}
        <div className="conflict-modal-dialog__actions">
          {isFolder && (
            <button
              type="button"
              className="conflict-modal-dialog__btn conflict-modal-dialog__btn--merge"
              onClick={handleMerge}
              title={isSameFolder ? 'Cannot merge a folder with itself in the same location' : 'Only copy new or modified files, preserving untouched items'}
              disabled={isResolving || isSameFolder}
            >
              Merge
            </button>
          )}

          <button
            type="button"
            className="conflict-modal-dialog__btn conflict-modal-dialog__btn--replace"
            onClick={handleReplaceAll}
            title={isSameFolder ? 'Cannot replace a folder with itself in the same location' : 'Replace entire existing item with the copied one'}
            disabled={isResolving || isSameFolder}
          >
            Replace All
          </button>

          <button
            type="button"
            className="conflict-modal-dialog__btn conflict-modal-dialog__btn--keep-both"
            onClick={handleKeepBoth}
            disabled={isResolving}
            title="Keep both items by appending a sequence number"
          >
            Keep Both
          </button>

          <button
            type="button"
            className="conflict-modal-dialog__btn conflict-modal-dialog__btn--cancel"
            onClick={handleClose}
            disabled={isResolving}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}

export default ConflictModal;
