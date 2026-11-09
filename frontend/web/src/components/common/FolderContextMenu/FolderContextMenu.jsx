import { createPortal } from 'react-dom';
import useFolderContextMenu from '../../../hooks/useFolderContextMenu';
import CutIcon from '../../../assets/icons/CutIcon';
import CopyIcon from '../../../assets/icons/CopyIcon';
import PasteIcon from '../../../assets/icons/PasteIcon';
import EditIcon from '../../../assets/icons/EditIcon';
import InfoCircleIcon from '../../../assets/icons/InfoCircleIcon';
import TrashIcon from '../../../assets/icons/TrashIcon';
import './FolderContextMenu.css';

/**
 * Component hiển thị Context Menu tùy chọn khi click chuột phải vào thư mục
 * Tuân thủ Quy tắc 10 (Pure presentational component), Quy tắc 11 (No-Blur) và Quy tắc 14 (100% English)
 */
function FolderContextMenu() {
  const {
    isOpen,
    menuPos,
    targetFolder,
    selectedItems,
    menuRef,
    canPaste,
    isPasting,
    copiedCount = 0,
    handleAction,
  } = useFolderContextMenu();

  if (!isOpen) return null;

  const isFolder = !targetFolder?.type || targetFolder.type === 'folder';
  const selectedFoldersCount = selectedItems?.filter((i) => !i.type || i.type === 'folder')?.length || 1;

  return createPortal(
    <div
      ref={menuRef}
      className="folder-context-menu"
      style={{
        left: `${menuPos.x}px`,
        top: `${menuPos.y}px`,
      }}
      role="menu"
      aria-label={isFolder ? 'Folder Options' : 'Item Options'}
      onClick={(e) => e.stopPropagation()}
    >
      {/* 1. Cut */}
      <button
        type="button"
        className="folder-context-menu__item"
        role="menuitem"
        onClick={() => handleAction('cut', targetFolder)}
      >
        <span className="folder-context-menu__icon">
          <CutIcon />
        </span>
        <span className="folder-context-menu__label">Cut</span>
      </button>

      {/* 2. Copy */}
      <button
        type="button"
        className="folder-context-menu__item"
        role="menuitem"
        onClick={() => handleAction('copy', targetFolder)}
      >
        <span className="folder-context-menu__icon">
          <CopyIcon />
        </span>
        <span className="folder-context-menu__label">
          {selectedFoldersCount > 1 ? `Copy (${selectedFoldersCount} items)` : 'Copy'}
        </span>
      </button>

      {/* 3. Paste (chỉ dành riêng cho thư mục: dán tệp vào bên trong thư mục này) */}
      {isFolder && (
        <button
          type="button"
          className={`folder-context-menu__item ${!canPaste || isPasting ? 'folder-context-menu__item--disabled' : ''}`}
          role="menuitem"
          disabled={!canPaste || isPasting}
          aria-disabled={!canPaste || isPasting}
          onClick={() => handleAction('paste', targetFolder)}
        >
          <span className="folder-context-menu__icon">
            <PasteIcon />
          </span>
          <span className="folder-context-menu__label">
            {isPasting ? 'Pasting...' : (copiedCount > 1 ? `Paste (${copiedCount} items)` : 'Paste')}
          </span>
        </button>
      )}

      {/* 4. Rename (chỉ dành cho thư mục) */}
      {isFolder && (
        <button
          type="button"
          className="folder-context-menu__item"
          role="menuitem"
          onClick={() => handleAction('rename', targetFolder)}
        >
          <span className="folder-context-menu__icon">
            <EditIcon />
          </span>
          <span className="folder-context-menu__label">Rename</span>
        </button>
      )}

      {/* 5. Get Info */}
      <button
        type="button"
        className="folder-context-menu__item"
        role="menuitem"
        onClick={() => handleAction('info', targetFolder)}
      >
        <span className="folder-context-menu__icon">
          <InfoCircleIcon />
        </span>
        <span className="folder-context-menu__label">Get Info</span>
      </button>

      {/* Đường kẻ phân cách */}
      <div className="folder-context-menu__divider" role="separator" />

      {/* 6. Delete */}
      <button
        type="button"
        className="folder-context-menu__item folder-context-menu__item--danger"
        role="menuitem"
        onClick={() => handleAction('delete', targetFolder)}
      >
        <span className="folder-context-menu__icon">
          <TrashIcon />
        </span>
        <span className="folder-context-menu__label">Delete</span>
      </button>
    </div>,
    document.body
  );
}

export default FolderContextMenu;
