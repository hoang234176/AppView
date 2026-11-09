import { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { useLocation, useParams, useNavigate } from 'react-router-dom';
import useFolderContents from '../../../../../hooks/useFolderContents';
import useFolderGrouping from '../../../../../hooks/useFolderGrouping';
import useFolderSizes from '../../../../../hooks/useFolderSizes';
import useLayout from '../../../../../hooks/useLayout';
import useDragSelect from '../../../../../hooks/useDragSelect';
import usePasteItem from '../../../../../hooks/usePasteItem';
import Loading from '../../../../common/Loading/Loading';
import MediaCard from '../../../../common/MediaCard/MediaCard';
import SelectionBox from '../../../../common/SelectionBox/SelectionBox';
import TreeChevronIcon from '../../../../../assets/icons/TreeChevronIcon';
import { isSelectAllShortcut, isCopyShortcut, isPasteShortcut, isCutShortcut, shouldBypassShortcut, selectAllItems, copySingleItem, cutSingleItem, pasteSingleItem } from '../../../../../utils/shortcuts/selectionShortcuts';
import { copyMultipleFolders, pasteMultipleFolders } from '../../../../../utils/shortcuts/folderShortcuts';
import './ContentsView.css';

function ContentsView() {
  const { driveId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { searchQuery, clearSearchQuery, sortBy = 'name', activeCopyingJobs = [], isResizing = false, copyItem, cutItem, copyFolders, copiedItems = [] } = useLayout();
  const { isPasting, handlePaste } = usePasteItem();
  const containerRef = useRef(null);

  const queryParams = new URLSearchParams(location.search);
  const currentPath = queryParams.get('path') || '';

  const activeDrive = driveId || 'SSD';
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
      const cleanEventPath = String(path || '').trim().replace(/^\/+|\/+$/g, '');
      const cleanCurrentPath = String(currentPath || '').trim().replace(/^\/+|\/+$/g, '');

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
    const cleanCurrent = String(currentPath || '').trim().replace(/^\/+|\/+$/g, '');
    const normActiveDrive = activeDrive === 'drive-1' ? 'HDD' : (activeDrive === 'drive-2' ? 'SSD' : String(activeDrive || 'HDD').toUpperCase());

    return (activeCopyingJobs || [])
      .filter((job) => {
        const normJobDrive = job.destDrive === 'drive-1' ? 'HDD' : (job.destDrive === 'drive-2' ? 'SSD' : String(job.destDrive || 'HDD').toUpperCase());
        const cleanJobDest = String(job.destPath || '').trim().replace(/^\/+|\/+$/g, '');
        return normJobDrive === normActiveDrive && cleanJobDest === cleanCurrent;
      })
      .map((job) => {
        const finalName = job.name;
        const targetRelPath = cleanCurrent ? `${cleanCurrent}/${finalName}` : finalName;
        return {
          ...job,
          name: finalName,
          path: targetRelPath,
          itemKey: job.key,
          id: job.key,
          drive: normActiveDrive,
          isCopying: true,
          copyProgress: typeof job.copyProgress === 'number' ? job.copyProgress : 0,
          size: typeof job.totalBytes === 'number' && job.totalBytes > 0 ? job.totalBytes : (folderSizes[`${normActiveDrive}:${targetRelPath}`] ?? 0),
          mod_time: job.mod_time || new Date().toISOString(),
        };
      });
  }, [activeCopyingJobs, activeDrive, currentPath, folderSizes]);

  // Gộp chung Thư mục, Ảnh, Video vào một khối duy nhất chuẩn Finder
  const allItems = useMemo(() => {
    // Tập hợp key của các thư mục vừa tạo trong phiên để tránh lặp khi API/WebSocket cập nhật ngầm
    const sessionKeys = new Set(sessionCreatedFolders.map((sf) => sf.itemKey));
    // Tập hợp tên của các mục đang trong tiến trình sao chép để tránh nhân đôi khi backend đã tạo xong trên đĩa
    const copyingNames = new Set(sessionCopyingItems.map((ci) => ci.name));

    const folderItems = (Array.isArray(rawFolders) ? rawFolders : [])
      .filter((f) => !sessionKeys.has(`folder-${f.id || f.path || f.name}`) && !copyingNames.has(f.name))
      .map((f) => ({
        ...f,
        type: 'folder',
        itemKey: `folder-${f.id || f.path || f.name}`,
        drive: activeDrive,
        size: folderSizes[`${activeDrive}:${f.path}`] ?? f.size ?? 0,
      }));
    const picItems = (pictures || [])
      .filter((p) => !copyingNames.has(p.name))
      .map((p) => ({
        ...p,
        type: 'picture',
        itemKey: `picture-${p.id || p.path || p.name}`,
        drive: activeDrive,
      }));
    const vidItems = (videos || [])
      .filter((v) => !copyingNames.has(v.name))
      .map((v) => ({
        ...v,
        type: 'video',
        itemKey: `video-${v.id || v.path || v.name}`,
        drive: activeDrive,
      }));

    const sortFn = (a, b) => {
      if (sortBy === 'date_modified') {
        const timeA = a.mod_time ? new Date(a.mod_time).getTime() : 0;
        const timeB = b.mod_time ? new Date(b.mod_time).getTime() : 0;
        if (timeB !== timeA) {
          return timeB - timeA; // Mới nhất lên trước
        }
      } else if (sortBy === 'size') {
        const sizeA = a.size || 0;
        const sizeB = b.size || 0;
        if (sizeB !== sizeA) {
          return sizeB - sizeA; // Lớn nhất lên trước
        }
      }
      return (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' });
    };

    const copyingFolders = sessionCopyingItems.filter((item) => !item.type || item.type === 'folder');
    const copyingFiles = sessionCopyingItems.filter((item) => item.type && item.type !== 'folder');

    // Sắp xếp kiểu Finder: Thư mục lên trước (bao gồm cả thư mục đang copy và vừa tạo được chèn theo đúng thứ tự sort), sau đó đến tệp
    const sortedFolders = [...folderItems, ...sessionCreatedFolders, ...copyingFolders].sort(sortFn);
    const sortedFiles = [...picItems, ...vidItems, ...copyingFiles].sort(sortFn);

    return [...sortedFolders, ...sortedFiles];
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

  // Hỗ trợ phím tắt Cmd+A (chọn tất cả), Cmd+C (sao chép), Cmd+X (cắt), Cmd+V (dán vào thư mục hiện tại)
  useEffect(() => {
    const handleKeyDown = (e) => {
      try {
        if (shouldBypassShortcut(e)) return;

        if (isSelectAllShortcut(e)) {
          e.preventDefault();
          selectAllItems(displayItems, setSelectedKeys);
        } else if (isCopyShortcut(e)) {
          if (selectedKeys.size > 0) {
            e.preventDefault();
            const selectedFolders = displayItems.filter(
              (i) => selectedKeys.has(i.itemKey) && (!i.type || i.type === 'folder')
            );
            if (selectedFolders.length > 1 && copyFolders) {
              copyMultipleFolders({ folders: selectedFolders, copyFolders });
            } else {
              copySingleItem({ selectedKeys, displayItems, copyItem });
            }
          }
        } else if (isCutShortcut(e)) {
          if (selectedKeys.size > 0) {
            e.preventDefault();
            cutSingleItem({ selectedKeys, displayItems, cutItem });
          }
        } else if (isPasteShortcut(e)) {
          if (!isPasting) {
            e.preventDefault();
            if (Array.isArray(copiedItems) && copiedItems.length > 1) {
              pasteMultipleFolders({ handlePaste, activeDrive, currentPath });
            } else {
              pasteSingleItem({ handlePaste, activeDrive, currentPath });
            }
          }
        }
      } catch (err) {
        console.error('[ContentsView] Error handling shortcut:', err);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [displayItems, selectedKeys, copyItem, copyFolders, cutItem, copiedItems, isPasting, handlePaste, activeDrive, currentPath]);

  const handleItemContextMenu = useCallback((item, e) => {
    e.preventDefault();
    e.stopPropagation();

    let targetKeys = selectedKeys;
    if (!selectedKeys.has(item.itemKey)) {
      targetKeys = new Set([item.itemKey]);
      setSelectedKeys(targetKeys);
    }

    // Lọc danh sách các mục đang được chọn (chỉ dành cho thư mục khi chọn nhiều)
    const selectedFolders = displayItems.filter(
      (i) => targetKeys.has(i.itemKey) && (!i.type || i.type === 'folder')
    );

    window.dispatchEvent(new CustomEvent('close-more-menu'));
    window.dispatchEvent(
      new CustomEvent('open-folder-context-menu', {
        detail: {
          clientX: e.clientX,
          clientY: e.clientY,
          target: item,
          selectedItems: selectedFolders.length > 0 ? selectedFolders : [item],
        },
      })
    );
  }, [selectedKeys, displayItems]);

  const { isDragging, boxRef, handleMouseDown } = useDragSelect({
    containerRef,
    isSidebarResizing: isResizing,
    onSelectionChange: setSelectedKeys,
    onClearSelection: handleClearSelection,
  });

  const handleItemClick = (item, e) => {
    e.stopPropagation();
    if (selectedKeys.has(item.itemKey) && selectedKeys.size === 1 && item.type === 'folder') {
      // Đã chọn thư mục rồi click tiếp -> mở thư mục
      navigate(`/${activeDrive}?path=${encodeURIComponent(item.path)}`);
    } else {
      setSelectedKeys(new Set([item.itemKey]));
    }
  };

  const handleItemDoubleClick = (item, e) => {
    e.stopPropagation();
    if (item.type === 'folder') {
      navigate(`/${activeDrive}?path=${encodeURIComponent(item.path)}`);
    }
  };

  const handleSelect = (item) => {
    setSelectedKeys((prev) => {
      if (prev.has(item.itemKey)) return prev;
      return new Set([item.itemKey]);
    });
  };

  const handleBackgroundClick = () => {
    if (!isDragging) {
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
