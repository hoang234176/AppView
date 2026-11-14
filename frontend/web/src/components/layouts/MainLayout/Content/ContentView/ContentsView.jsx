import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import useFolderContents from '../../../../../hooks/useFolderContents';
import useFolderGrouping from '../../../../../hooks/useFolderGrouping';
import useFolderSizes from '../../../../../hooks/useFolderSizes';
import useLayout from '../../../../../hooks/useLayout';
import useDragSelect from '../../../../../hooks/useDragSelect';
import usePasteItem from '../../../../../hooks/usePasteItem';
import { openMediaViewer, inferMediaType } from '../../../../../hooks/useMediaViewer';
import Loading from '../../../../common/Loading/Loading';
import MediaCard from '../../../../common/MediaCard/MediaCard';
import SelectionBox from '../../../../common/SelectionBox/SelectionBox';
import TreeChevronIcon from '../../../../../assets/icons/TreeChevronIcon';
import { isSelectAllShortcut, isCopyShortcut, isPasteShortcut, isCutShortcut, shouldBypassShortcut, selectAllItems, copySingleItem, copyMultipleItems, cutSingleItem, cutMultipleItems, pasteSingleItem, resolveItemClickSelection } from '../../../../../utils/shortcuts/selectionShortcuts';
import { pasteMultipleFolders } from '../../../../../utils/shortcuts/folderShortcuts';
import './ContentsView.css';

/**
 * Chuẩn hóa tên định danh ổ đĩa
 */
function normalizeDriveName(drive) {
  if (!drive) return 'SSD';
  const s = String(drive).trim().toUpperCase();
  if (s === 'DRIVE-1') return 'HDD';
  if (s === 'DRIVE-2') return 'SSD';
  return s;
}

/**
 * Làm sạch đường dẫn tương đối
 */
function cleanFolderPath(path) {
  return String(path || '').trim().replace(/^\/+|\/+$/g, '');
}

/**
 * Lọc và định dạng các tác vụ đang sao chép ngầm vào đúng thư mục hiện tại
 * Tuân thủ Quy tắc 16 (Function Decomposition & Extensibility)
 */
function resolveSessionCopyingItems({ activeCopyingJobs, activeDrive, currentPath, folderSizes }) {
  const cleanCurrent = cleanFolderPath(currentPath);
  const normActiveDrive = normalizeDriveName(activeDrive);

  return (activeCopyingJobs || [])
    .filter((job) => {
      const normJobDrive = normalizeDriveName(job.destDrive);
      const cleanJobDest = cleanFolderPath(job.destPath);
      return normJobDrive === normActiveDrive && cleanJobDest === cleanCurrent;
    })
    .map((job) => {
      const finalName = job.name;
      const targetRelPath = cleanCurrent ? `${cleanCurrent}/${finalName}` : finalName;
      const sizeVal = typeof job.totalBytes === 'number' && job.totalBytes > 0
        ? job.totalBytes
        : (folderSizes[`${normActiveDrive}:${targetRelPath}`] ?? 0);

      return {
        ...job,
        name: finalName,
        path: targetRelPath,
        itemKey: job.key,
        id: job.key,
        drive: normActiveDrive,
        isCopying: true,
        copyProgress: typeof job.copyProgress === 'number' ? job.copyProgress : 0,
        size: sizeVal,
        mod_time: job.mod_time || new Date().toISOString(),
      };
    });
}

/**
 * Định dạng đối tượng thư mục từ backend
 */
function formatRawFolderItem(f, activeDrive, folderSizes) {
  return {
    ...f,
    type: 'folder',
    itemKey: `folder-${f.id || f.path || f.name}`,
    drive: activeDrive,
    size: folderSizes[`${activeDrive}:${f.path}`] ?? f.size ?? 0,
  };
}

/**
 * Định dạng đối tượng hình ảnh hoặc video từ backend
 */
function formatRawMediaItem(item, type, activeDrive) {
  return {
    ...item,
    type,
    itemKey: `${type}-${item.id || item.path || item.name}`,
    drive: activeDrive,
  };
}

/**
 * Hàm so sánh đa tiêu chí theo chuẩn Finder (Sắp xếp theo date, size, hoặc tên chữ số tự nhiên)
 */
function compareFinderItems(a, b, sortBy) {
  if (sortBy === 'date_modified') {
    const timeA = a.mod_time ? new Date(a.mod_time).getTime() : 0;
    const timeB = b.mod_time ? new Date(b.mod_time).getTime() : 0;
    if (timeB !== timeA) {
      return timeB - timeA;
    }
  } else if (sortBy === 'size') {
    const sizeA = a.size || 0;
    const sizeB = b.size || 0;
    if (sizeB !== sizeA) {
      return sizeB - sizeA;
    }
  }
  return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
}

/**
 * Tổng hợp toàn bộ Thư mục, Ảnh, Video chuẩn Finder: Thư mục lên trước, tệp phía sau
 * Tuân thủ Quy tắc 16 (Function Decomposition & Extensibility)
 */
function assembleFinderItems({
  rawFolders,
  pictures,
  videos,
  sessionCreatedFolders,
  sessionCopyingItems,
  sortBy,
  activeDrive,
  folderSizes,
}) {
  const sessionKeys = new Set(sessionCreatedFolders.map((sf) => sf.itemKey));
  const copyingNames = new Set(sessionCopyingItems.map((ci) => ci.name));

  const folderItems = (Array.isArray(rawFolders) ? rawFolders : [])
    .filter((f) => !sessionKeys.has(`folder-${f.id || f.path || f.name}`) && !copyingNames.has(f.name))
    .map((f) => formatRawFolderItem(f, activeDrive, folderSizes));

  const picItems = (pictures || [])
    .filter((p) => !copyingNames.has(p.name))
    .map((p) => formatRawMediaItem(p, 'picture', activeDrive));

  const vidItems = (videos || [])
    .filter((v) => !copyingNames.has(v.name))
    .map((v) => formatRawMediaItem(v, 'video', activeDrive));

  const copyingFolders = sessionCopyingItems.filter((item) => !item.type || item.type === 'folder');
  const copyingFiles = sessionCopyingItems.filter((item) => item.type && item.type !== 'folder');

  const comparator = (a, b) => compareFinderItems(a, b, sortBy);

  const sortedFolders = [...folderItems, ...sessionCreatedFolders, ...copyingFolders].sort(comparator);
  const sortedFiles = [...picItems, ...vidItems, ...copyingFiles].sort(comparator);

  return [...sortedFolders, ...sortedFiles];
}

/**
 * Xử lý phím tắt Space và Enter để mở thư mục hoặc xem nhanh ảnh/video
 * Tuân thủ Quy tắc 16 (Function Decomposition & Single Purpose)
 */
function dispatchOpenMediaShortcut({ e, selectedKeys, displayItems, activeDrive, navigate, openMedia }) {
  const isSpace = e.key === ' ' || e.code === 'Space';
  const isEnter = e.key === 'Enter';

  if (!isSpace && !isEnter) return false;
  if (!selectedKeys || selectedKeys.size === 0) return false;

  const selectedItems = displayItems.filter((i) => selectedKeys.has(i.itemKey));
  const targetItem = selectedItems[0];
  if (!targetItem) return false;

  if (isEnter && targetItem.type === 'folder') {
    e.preventDefault();
    navigate?.(`/${activeDrive}?path=${encodeURIComponent(targetItem.path)}`);
    return true;
  }

  const mediaType = inferMediaType(targetItem);
  if (mediaType) {
    e.preventDefault();
    openMedia?.(targetItem);
    return true;
  }

  return false;
}

/**
 * Điều phối xử lý phím tắt cho Finder View
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16
 */
function dispatchFinderShortcuts({
  e,
  displayItems,
  selectedKeys,
  setSelectedKeys,
  copyItem,
  copyItems,
  cutItem,
  cutItems,
  copyFolders,
  copiedItems,
  openDeleteFolder,
  isPasting,
  handlePaste,
  activeDrive,
  currentPath,
  navigate,
  openMedia,
}) {
  try {
    if (shouldBypassShortcut(e)) return;

    if (dispatchOpenMediaShortcut({ e, selectedKeys, displayItems, activeDrive, navigate, openMedia })) {
      return;
    }

    if (isSelectAllShortcut(e)) {
      e.preventDefault();
      selectAllItems(displayItems, setSelectedKeys);
      return;
    }

    if (isCopyShortcut(e)) {
      if (selectedKeys.size > 0) {
        e.preventDefault();
        const selectedItems = displayItems.filter((i) => selectedKeys.has(i.itemKey));
        if (selectedItems.length > 1) {
          const doCopy = copyItems || copyFolders;
          copyMultipleItems({ items: selectedItems, copyItems: doCopy });
        } else {
          copySingleItem({ selectedKeys, displayItems, copyItem });
        }
      }
      return;
    }

    if (isCutShortcut(e)) {
      if (selectedKeys.size > 0) {
        e.preventDefault();
        const selectedItems = displayItems.filter((i) => selectedKeys.has(i.itemKey));
        if (selectedItems.length > 1) {
          cutMultipleItems({ items: selectedItems, cutItems });
        } else {
          cutSingleItem({ selectedKeys, displayItems, cutItem });
        }
      }
      return;
    }

    if (isPasteShortcut(e)) {
      if (!isPasting) {
        e.preventDefault();
        if (Array.isArray(copiedItems) && copiedItems.length > 1) {
          pasteMultipleFolders({ handlePaste, activeDrive, currentPath });
        } else {
          pasteSingleItem({ handlePaste, activeDrive, currentPath });
        }
      }
      return;
    }

    if ((e.key === 'Backspace' || e.key === 'Delete') && selectedKeys.size > 0) {
      e.preventDefault();
      const selectedItems = displayItems.filter((i) => selectedKeys.has(i.itemKey));
      if (selectedItems.length > 1) {
        openDeleteFolder?.({
          items: selectedItems,
          drive: activeDrive,
        });
      } else if (selectedItems.length === 1) {
        openDeleteFolder?.(selectedItems[0]);
      }
    }
  } catch (err) {
    console.error('[ContentsView] Error handling shortcut:', err);
  } finally {
    // Hoàn tất chu kỳ dispatch phím tắt
  }
}

/**
 * Điều phối mở Context Menu cho item được nhấp chuột phải
 * Tuân thủ Quy tắc 16 (Small Single-Purpose Dispatcher)
 */
function dispatchItemContextMenu({ e, item, selectedKeys, setSelectedKeys, displayItems }) {
  e.preventDefault();
  e.stopPropagation();

  let targetKeys = selectedKeys;
  if (!selectedKeys.has(item.itemKey)) {
    targetKeys = new Set([item.itemKey]);
    setSelectedKeys(targetKeys);
  }

  const selectedItems = displayItems.filter((i) => targetKeys.has(i.itemKey));

  window.dispatchEvent(new CustomEvent('close-more-menu'));
  window.dispatchEvent(
    new CustomEvent('open-folder-context-menu', {
      detail: {
        clientX: e.clientX,
        clientY: e.clientY,
        target: item,
        selectedItems: selectedItems.length > 0 ? selectedItems : [item],
      },
    })
  );
}

function ContentsView() {
  const { driveId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    searchQuery,
    clearSearchQuery,
    sortBy = 'name',
    activeCopyingJobs = [],
    isResizing = false,
    copyItem,
    copyItems,
    cutItem,
    cutItems,
    copyFolders,
    copiedItems = [],
    openDeleteFolder,
  } = useLayout();
  const { isPasting, handlePaste } = usePasteItem();
  const containerRef = useRef(null);

  const queryParams = new URLSearchParams(location.search);
  const currentPath = queryParams.get('path') || '';

  const activeDrive = normalizeDriveName(driveId);
  const {
    folders: rawFolders,
    pictures,
    videos,
    isLoading,
    isSyncing,
    error,
  } = useFolderContents(activeDrive, currentPath);

  const { folderSizes, isLoadingSizes } = useFolderSizes({
    rawFolders,
    activeDrive,
    sortBy,
  });

  const currentViewKey = `${activeDrive}:${currentPath}`;
  const [prevViewKey, setPrevViewKey] = useState(currentViewKey);
  const [selectedKeys, setSelectedKeys] = useState(() => new Set());
  const [sessionCreatedFolders, setSessionCreatedFolders] = useState([]);

  // Tự động bỏ chọn và xóa danh sách thư mục tạm thời của phiên khi chuyển thư mục hoặc đổi ổ đĩa
  if (currentViewKey !== prevViewKey) {
    setPrevViewKey(currentViewKey);
    setSelectedKeys(new Set());
    setSessionCreatedFolders([]);
  }

  // Tự động xóa từ khóa tìm kiếm khi người dùng chuyển sang thư mục khác
  useEffect(() => {
    clearSearchQuery();
  }, [currentViewKey, clearSearchQuery]);

  // Lắng nghe sự kiện tạo thư mục mới từ NewFolderModal để chèn vào cuối mảng
  useEffect(() => {
    const handleFolderCreated = (e) => {
      const { folder, drive, path } = e.detail || {};
      const cleanEventPath = cleanFolderPath(path);
      const cleanCurrentPath = cleanFolderPath(currentPath);

      if (drive === activeDrive && cleanEventPath === cleanCurrentPath && folder) {
        setSessionCreatedFolders((prev) => {
          const itemKey = `folder-${folder.id || folder.path || folder.name}`;
          if (prev.some((f) => f.itemKey === itemKey)) return prev;
          return [
            ...prev,
            {
              ...folder,
              type: 'folder',
              itemKey,
              isJustCreated: true,
              mod_time: folder.mod_time || new Date().toISOString(),
              size: folder.size ?? 0,
            },
          ];
        });
      }
    };

    window.addEventListener('folder-created-optimistic', handleFolderCreated);
    return () => {
      window.removeEventListener('folder-created-optimistic', handleFolderCreated);
    };
  }, [activeDrive, currentPath]);

  // Lắng nghe sự kiện đổi tên thư mục để cập nhật ngay lập tức
  useEffect(() => {
    const handleFolderRenamed = (e) => {
      const { oldPath, newPath, newName, drive } = e.detail || {};
      if (drive && drive !== activeDrive) return;

      setSessionCreatedFolders((prev) =>
        prev.map((f) => {
          if (f.path === oldPath) {
            return {
              ...f,
              name: newName,
              path: newPath,
              itemKey: `folder-${f.id || newPath || newName}`,
            };
          }
          return f;
        })
      );
    };

    window.addEventListener('folder-renamed', handleFolderRenamed);
    return () => {
      window.removeEventListener('folder-renamed', handleFolderRenamed);
    };
  }, [activeDrive]);

  // Đồng bộ các mục đang sao chép vào đúng thư mục hiện tại từ trạng thái Context toàn cục
  const sessionCopyingItems = useMemo(() => {
    return resolveSessionCopyingItems({
      activeCopyingJobs,
      activeDrive,
      currentPath,
      folderSizes,
    });
  }, [activeCopyingJobs, activeDrive, currentPath, folderSizes]);

  // Gộp chung Thư mục, Ảnh, Video vào một khối duy nhất chuẩn Finder
  const allItems = useMemo(() => {
    return assembleFinderItems({
      rawFolders,
      pictures,
      videos,
      sessionCreatedFolders,
      sessionCopyingItems,
      sortBy,
      activeDrive,
      folderSizes,
    });
  }, [rawFolders, pictures, videos, sessionCreatedFolders, sessionCopyingItems, sortBy, activeDrive, folderSizes]);

  // Lọc nội dung chỉ trong phạm vi thư mục hiện tại theo searchQuery (đã debounce 250ms)
  const displayItems = useMemo(() => {
    if (!searchQuery) return allItems;
    const q = searchQuery.toLowerCase();
    return allItems.filter((item) =>
      (item.name || '').toLowerCase().includes(q)
    );
  }, [allItems, searchQuery]);

  // Quản lý logic phân nhóm (Kind) và hiệu ứng chuyển trạng thái qua Custom Hook (Quy tắc 10)
  const { kindGroups, collapsedGroups, toggleGroupCollapse, isSwitchingSort } = useFolderGrouping({
    displayItems,
    sortBy,
    currentViewKey,
  });

  const handleClearSelection = useCallback(() => {
    setSelectedKeys(new Set());
  }, []);

  // Hỗ trợ phím tắt Cmd+A (chọn tất cả), Cmd+C (sao chép), Cmd+X (cắt), Cmd+V (dán), Space/Enter (mở media/folder)
  useEffect(() => {
    const handleKeyDown = (e) => {
      dispatchFinderShortcuts({
        e,
        displayItems,
        selectedKeys,
        setSelectedKeys,
        copyItem,
        copyItems,
        cutItem,
        cutItems,
        copyFolders,
        copiedItems,
        openDeleteFolder,
        isPasting,
        handlePaste,
        activeDrive,
        currentPath,
        navigate,
        openMedia: openMediaViewer,
      });
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [displayItems, selectedKeys, copyItem, copyItems, copyFolders, cutItem, cutItems, copiedItems, openDeleteFolder, isPasting, handlePaste, activeDrive, currentPath, navigate]);

  const handleItemContextMenu = useCallback((item, e) => {
    dispatchItemContextMenu({
      e,
      item,
      selectedKeys,
      setSelectedKeys,
      displayItems,
    });
  }, [selectedKeys, displayItems]);

  const { isDragging, boxRef, handleMouseDown } = useDragSelect({
    containerRef,
    isSidebarResizing: isResizing,
    selectedKeys,
    onSelectionChange: setSelectedKeys,
    onClearSelection: handleClearSelection,
  });

  const handleItemClick = (item, e) => {
    e.stopPropagation();
    const isToggle = Boolean(e?.metaKey || e?.ctrlKey);

    if (!isToggle && selectedKeys.has(item.itemKey) && selectedKeys.size === 1 && item.type === 'folder') {
      navigate(`/${activeDrive}?path=${encodeURIComponent(item.path)}`);
      return;
    }

    setSelectedKeys((prev) => resolveItemClickSelection(prev, item.itemKey, isToggle));
  };

  const handleItemDoubleClick = (item, e) => {
    e.stopPropagation();
    if (item.type === 'folder') {
      navigate(`/${activeDrive}?path=${encodeURIComponent(item.path)}`);
      return;
    }
    if (inferMediaType(item)) {
      openMediaViewer(item);
    }
  };

  const handleSelect = (item) => {
    setSelectedKeys((prev) => {
      if (prev.has(item.itemKey)) return prev;
      return new Set([item.itemKey]);
    });
  };

  const handleBackgroundClick = (e) => {
    if (!isDragging && !e?.metaKey && !e?.ctrlKey) {
      setSelectedKeys(new Set());
    }
  };

  return (
    <div
      ref={containerRef}
      className="contents-view"
      onMouseDown={handleMouseDown}
      onClick={handleBackgroundClick}
    >
      {/* Khung chữ nhật kéo chọn nhiều mục */}
      {isDragging && <SelectionBox ref={boxRef} />}

      {isSyncing || (isLoading && allItems.length === 0) || isSwitchingSort || isLoadingSizes ? (
        <div className="contents-loading">
          <Loading text="" size="md" />
        </div>
      ) : error ? (
        <div className="contents-error">
          <p>{error}</p>
        </div>
      ) : allItems.length === 0 ? (
        <div className="contents-empty">
          <p>Folder is empty</p>
        </div>
      ) : displayItems.length === 0 ? (
        <div className="contents-empty">
          <p>No matching items found for &quot;{searchQuery}&quot;</p>
        </div>
      ) : (
        <div className="contents-container">
          {sortBy === 'kind' && kindGroups ? (
            kindGroups.map((group) => {
              const isCollapsed = collapsedGroups.has(group.id);
              return (
                <div key={group.id} className="contents-group">
                  <button
                    type="button"
                    className="contents-group__header"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleGroupCollapse(group.id);
                    }}
                    aria-expanded={!isCollapsed}
                  >
                    <span
                      className={`contents-group__chevron ${
                        isCollapsed ? '' : 'contents-group__chevron--expanded'
                      }`}
                      aria-hidden="true"
                    >
                      <TreeChevronIcon />
                    </span>
                    <span className="contents-group__title">
                      {group.title}{' '}
                      <span className="contents-group__count">({group.count})</span>
                    </span>
                    <div className="contents-group__divider" aria-hidden="true" />
                  </button>

                  {!isCollapsed && (
                    <div className="contents-grid contents-grid--finder">
                      {group.items.map((item) => (
                        <MediaCard
                          key={item.itemKey}
                          item={item}
                          isSelected={selectedKeys.has(item.itemKey)}
                          onClick={handleItemClick}
                          onDoubleClick={handleItemDoubleClick}
                          onSelect={handleSelect}
                          onContextMenu={handleItemContextMenu}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          ) : (
            <div className="contents-grid contents-grid--finder">
              {displayItems.map((item) => (
                <MediaCard
                  key={item.itemKey}
                  item={item}
                  isSelected={selectedKeys.has(item.itemKey)}
                  onClick={handleItemClick}
                  onDoubleClick={handleItemDoubleClick}
                  onSelect={handleSelect}
                  onContextMenu={handleItemContextMenu}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default ContentsView;
