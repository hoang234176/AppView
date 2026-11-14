import { useState, useMemo, memo, useRef, useCallback, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import './SidebarTree.css';
import useFolderTree from '../../../hooks/useFolderTree';
import useLayout from '../../../hooks/useLayout';
import Loading from '../../common/Loading/Loading';
import FolderIcon from '../../../assets/icons/FolderIcon';
import FolderOpenIcon from '../../../assets/icons/FolderOpenIcon';
import CircularCopyProgressIcon from '../../../assets/icons/CircularCopyProgressIcon';
import TreeChevronIcon from '../../../assets/icons/TreeChevronIcon';
import ArrowUpIcon from '../../../assets/icons/ArrowUpIcon';
import ArrowDownIcon from '../../../assets/icons/ArrowDownIcon';

// Helper tìm tên của thư mục đang chọn (chỉ trả về tên thư mục được chọn)
function findFolderName(items, targetId) {
  if (!Array.isArray(items)) return null;
  for (const item of items) {
    const itemId = item.id || item.path;
    if (itemId === targetId) {
      return item.name;
    }
    if (item.children && item.children.length > 0) {
      const found = findFolderName(item.children, targetId);
      if (found) return found;
    }
  }
  return null;
}

// Helper gắn thư mục đang sao chép vào đúng vị trí trên cây
function attachCopyingFolders(nodes, copyingList) {
  if (!Array.isArray(copyingList) || copyingList.length === 0) return nodes;

  function attachRecursive(currentNodes, currentParentPath = '') {
    // 1. Lọc các mục đang copy có đích đến là cấp thư mục hiện tại
    const copyingForThisLevel = copyingList.filter((c) => {
      const cDest = String(c.destPath || '').trim().replace(/^\/+|\/+$/g, '');
      return cDest === currentParentPath;
    });

    const copyingByName = new Map(copyingForThisLevel.map((c) => [c.name, c]));
    const copyingByPath = new Map(copyingForThisLevel.map((c) => [c.path, c]));

    // 2. Map qua các node hiện có ở cấp này
    const updatedNodes = (Array.isArray(currentNodes) ? currentNodes : []).map((node) => {
      const cleanNodePath = String(node.path || '').trim().replace(/^\/+|\/+$/g, '');
      // Luôn luôn duyệt đệ quy vào trong cấp con, kể cả khi thư mục ban đầu đang rỗng (node.children là null/undefined)
      const nodeChildren = attachRecursive(node.children || [], cleanNodePath);

      // Node thật này trùng đường dẫn hoặc tên với mục con đang copy
      // (ví dụ khi API nạp ngầm tải về thư mục mới từ ổ đĩa trong lúc tiến trình copy vẫn còn đang chạy)
      const directMatch = copyingByPath.get(cleanNodePath) || copyingByName.get(node.name);

      return {
        ...node,
        isCopying: directMatch ? true : node.isCopying,
        copyProgress: directMatch ? (typeof directMatch.copyProgress === 'number' ? directMatch.copyProgress : directMatch.progress) : node.copyProgress,
        children: nodeChildren,
      };
    });

    // 3. Với các mục đang copy là THƯ MỤC có đích đến là cấp này mà chưa có trong updatedNodes, tạo node mới thêm vào cấp này
    const existingNames = new Set(updatedNodes.map((n) => n.name));
    const existingPaths = new Set(updatedNodes.map((n) => n.path));
    const newCopying = copyingForThisLevel
      .filter((c) => (c.type || 'folder') === 'folder' && !existingNames.has(c.name) && !existingPaths.has(c.path))
      .map((c) => ({
        id: c.key || c.id,
        name: c.name,
        path: c.path,
        isCopying: true,
        copyProgress: typeof c.copyProgress === 'number' ? c.copyProgress : c.progress,
        children: [],
      }));

    // 4. Sắp xếp tự nhiên theo tên bảng chữ cái
    return [...updatedNodes, ...newCopying].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '', undefined, { numeric: true, sensitivity: 'base' })
    );
  }

  return attachRecursive(nodes, '');
}

// Component đệ quy hiển thị từng mục thư mục ở mọi cấp
function TreeItem({ item, level = 1, expandedIds, selectedId, contextFolderId, onToggle, onSelect, onContextMenuFolder, drive = 'HDD', cutItem = null, cutItems = [] }) {
  const hasChildren = item.children && item.children.length > 0;
  const itemId = item.id || item.path;
  const isExpanded = expandedIds.has(itemId);
  const isSelected = selectedId === itemId;
  const isContextActive = contextFolderId === itemId && !isSelected;
  const cleanItemPath = String(item.path || '').trim().replace(/^\/+|\/+$/g, '');
  const normDrive = (drive || 'HDD').toUpperCase() === 'DRIVE-1' ? 'HDD' : ((drive || 'HDD').toUpperCase() === 'DRIVE-2' ? 'SSD' : (drive || 'HDD').toUpperCase());

  const effectiveCutItems = useMemo(() => {
    const list = Array.isArray(cutItems) ? [...cutItems] : [];
    if (cutItem && !list.some((c) => c.path === cutItem.path && c.drive === cutItem.drive)) {
      list.push(cutItem);
    }
    return list;
  }, [cutItem, cutItems]);

  const isCut = Boolean(
    effectiveCutItems.some((c) => {
      const cleanCutPath = String(c?.path || '').trim().replace(/^\/+|\/+$/g, '');
      const normCutDrive = String(c?.drive || normDrive).toUpperCase() === 'DRIVE-1' ? 'HDD' : (String(c?.drive || normDrive).toUpperCase() === 'DRIVE-2' ? 'SSD' : String(c?.drive || normDrive).toUpperCase());
      return cleanCutPath === cleanItemPath && normCutDrive === normDrive;
    })
  );
  const itemStyle = level > 1 ? { paddingLeft: `${6 + (level - 1) * 28}px` } : undefined;

  const handleContextMenu = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (onContextMenuFolder) {
      onContextMenuFolder(itemId);
    }
    window.dispatchEvent(new CustomEvent('close-more-menu'));
    window.dispatchEvent(
      new CustomEvent('open-folder-context-menu', {
        detail: {
          clientX: e.clientX,
          clientY: e.clientY,
          target: {
            id: itemId,
            name: item.name,
            path: item.path,
            type: 'folder',
            drive: item.drive || drive,
          },
        },
      })
    );
  };

  return (
    <div className="sidebar-tree__branch">
      <div
        className={`sidebar-tree__item ${level > 1 ? 'sidebar-tree__item--sub' : ''} ${
          isSelected ? 'sidebar-tree__item--selected' : ''
        } ${isContextActive ? 'sidebar-tree__item--context-active' : ''} ${
          item.isCopying ? 'sidebar-tree__item--copying' : ''
        } ${isCut ? 'sidebar-tree__item--cut' : ''}`}
        style={itemStyle}
        data-tree-id={itemId}
        onClick={() => onSelect(itemId, hasChildren)}
        onContextMenu={handleContextMenu}
        title={item.name}
      >
        {/* Nếu có con: nút chevron xoay; nếu không có con: spacer 18px giữ chỗ để thẳng hàng icon */}
        {hasChildren ? (
          <button
            type="button"
            className={`sidebar-tree__chevron ${isExpanded ? 'sidebar-tree__chevron--expanded' : ''}`}
            onClick={(e) => onToggle(itemId, e)}
            aria-label={isExpanded ? 'Collapse' : 'Expand'}
          >
            <TreeChevronIcon />
          </button>
        ) : (
          <span className="sidebar-tree__chevron-spacer" aria-hidden="true" />
        )}

        {/* Icon Thư mục */}
        <div
          className={`sidebar-tree__icon ${level > 1 ? 'sidebar-tree__icon--sub' : ''} ${item.isCopying ? 'sidebar-tree__icon--copying' : ''}`}
        >
          {item.isCopying ? (
            <CircularCopyProgressIcon progress={item.copyProgress} />
          ) : isExpanded ? (
            <FolderOpenIcon />
          ) : (
            <FolderIcon />
          )}
        </div>

        {/* Tên Thư mục */}
        <span className="sidebar-tree__name">{item.name}</span>

        {/* Badge số lượng thư mục con (ẩn khi đang copy) */}
        {hasChildren && !item.isCopying && (
          <span className="sidebar-tree__badge">{item.children.length}</span>
        )}
      </div>

      {/* Các thư mục con thụt lề khi mở */}
      {hasChildren && isExpanded && (
        <div className="sidebar-tree__sub-list">
          {item.children.map(child => (
            <TreeItem
              key={child.id || child.path}
              item={child}
              level={level + 1}
              expandedIds={expandedIds}
              selectedId={selectedId}
              contextFolderId={contextFolderId}
              onToggle={onToggle}
              onSelect={onSelect}
              onContextMenuFolder={onContextMenuFolder}
              drive={drive}
              cutItems={effectiveCutItems}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SidebarTree({ activeDriveId = 'drive-1', isLoading = false }) {
  const navigate = useNavigate();
  const location = useLocation();
  const { folders, normalizedDriveId, isFetchingTree } = useFolderTree(activeDriveId);
  const { activeCopyingJobs, copiedItem, copiedItems = [] } = useLayout();
  const scrollContainerRef = useRef(null);
  const [floatingDirection, setFloatingDirection] = useState(null); // 'above' | 'below' | null

  // Trạng thái mở rộng và chọn thư mục
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [selectedId, setSelectedId] = useState(null);

  // Lọc các tác vụ đang copy trên cây thư mục từ activeCopyingJobs của Backend/Worker (Single Source of Truth)
  const copyingFolders = useMemo(() => {
    const normCurrent = normalizedDriveId === 'drive-1' ? 'HDD' : (normalizedDriveId === 'drive-2' ? 'SSD' : String(normalizedDriveId || 'HDD').toUpperCase());
    return (activeCopyingJobs || []).filter((j) => {
      const normDest = j.destDrive === 'drive-1' ? 'HDD' : (j.destDrive === 'drive-2' ? 'SSD' : String(j.destDrive || 'HDD').toUpperCase());
      return normDest === normCurrent && (j.type || 'folder') === 'folder';
    });
  }, [activeCopyingJobs, normalizedDriveId]);

  const cutFoldersList = useMemo(() => {
    const list = [];
    if (copiedItem?.mode === 'cut') {
      list.push(copiedItem);
    }
    if (Array.isArray(copiedItems)) {
      copiedItems.forEach((c) => {
        if (c?.mode === 'cut' && !list.some((it) => it.path === c.path && it.drive === c.drive)) {
          list.push(c);
        }
      });
    }
    return list;
  }, [copiedItem, copiedItems]);

  // Tập hợp các ID thư mục cha tự động mở rộng khi có thư mục con đang copy (Pure Derived State)
  const effectiveExpandedIds = useMemo(() => {
    if (!copyingFolders || copyingFolders.length === 0) return expandedIds;
    const toExpand = new Set(expandedIds);
    copyingFolders.forEach((f) => {
      const cleanDest = String(f.destPath || '').trim().replace(/^\/+|\/+$/g, '');
      if (cleanDest) {
        const segments = cleanDest.split('/').filter(Boolean);
        let curr = '';
        for (const seg of segments) {
          curr = curr ? `${curr}/${seg}` : seg;
          toExpand.add(curr);
        }
      }
    });
    return toExpand;
  }, [expandedIds, copyingFolders]);

  // Tự động mở rộng và DUY TRÌ trạng thái mở vĩnh viễn của các nhánh cha sau khi copy/cut hoàn thành (Lựa chọn 1)
  useEffect(() => {
    if (!copyingFolders || copyingFolders.length === 0) return;
    const timer = setTimeout(() => {
      setExpandedIds((prev) => {
        let changed = false;
        const next = new Set(prev);
        copyingFolders.forEach((f) => {
          const cleanDest = String(f.destPath || '').trim().replace(/^\/+|\/+$/g, '');
          if (cleanDest) {
            const segments = cleanDest.split('/').filter(Boolean);
            let curr = '';
            for (const seg of segments) {
              curr = curr ? `${curr}/${seg}` : seg;
              if (!next.has(curr)) {
                next.add(curr);
                changed = true;
              }
            }
          }
        });
        return changed ? next : prev;
      });
    }, 0);
    return () => clearTimeout(timer);
  }, [copyingFolders]);

  const displayFolders = useMemo(() => {
    return attachCopyingFolders(folders, copyingFolders);
  }, [folders, copyingFolders]);

  // Đồng bộ trạng thái chọn và mở rộng thư mục từ URL ?path=...
  useEffect(() => {
    try {
      const query = new URLSearchParams(location.search);
      const pathParam = query.get('path');
      if (pathParam && pathParam.trim()) {
        const cleanPath = pathParam.trim();
        Promise.resolve().then(() => {
          setSelectedId(cleanPath);
        });
        const parts = cleanPath.split('/').filter(Boolean);
        if (parts.length > 1) {
          Promise.resolve().then(() => {
            setExpandedIds((prev) => {
              const next = new Set(prev);
              let acc = '';
              for (let i = 0; i < parts.length - 1; i++) {
                acc = acc ? `${acc}/${parts[i]}` : parts[i];
                next.add(acc);
              }
              return next;
            });
          });
        }
      } else {
        Promise.resolve().then(() => {
          setSelectedId(null);
        });
      }
    } catch {
      // Bỏ qua lỗi URL search parse
    }
  }, [location.search]);

  // Khi chuyển sang ổ đĩa khác: xóa trắng trạng thái trỏ/mở của ổ cũ và cuộn về đầu
  const isFirstMountRef = useRef(true);
  useEffect(() => {
    if (isFirstMountRef.current) {
      isFirstMountRef.current = false;
      return;
    }
    setExpandedIds(new Set());
    setSelectedId(null);
    setFloatingDirection(null);
    if (scrollContainerRef.current) {
      scrollContainerRef.current.scrollTop = 0;
    }
  }, [normalizedDriveId]);

  // Đồng bộ ID thư mục đang chọn nếu vừa được đổi tên
  useEffect(() => {
    const handleFolderRenamed = (e) => {
      const { oldPath, newPath, drive } = e.detail || {};
      if (drive && drive !== normalizedDriveId) return;

      if (selectedId === oldPath && newPath) {
        setSelectedId(newPath);
        navigate(`/${normalizedDriveId}?path=${encodeURIComponent(newPath)}`, { replace: true });
      }

      // Giữ mở thư mục đích khi có thư mục vừa được di chuyển đến
      if (newPath) {
        const cleanNew = String(newPath).trim().replace(/^\/+|\/+$/g, '');
        if (cleanNew.includes('/')) {
          const parent = cleanNew.substring(0, cleanNew.lastIndexOf('/'));
          const segments = parent.split('/').filter(Boolean);
          let curr = '';
          setExpandedIds((prev) => {
            const next = new Set(prev);
            let changed = false;
            for (const seg of segments) {
              curr = curr ? `${curr}/${seg}` : seg;
              if (!next.has(curr)) {
                next.add(curr);
                changed = true;
              }
            }
            return changed ? next : prev;
          });
        }
      }
    };

    window.addEventListener('folder-renamed', handleFolderRenamed);
    window.addEventListener('folder-moved', handleFolderRenamed);
    return () => {
      window.removeEventListener('folder-renamed', handleFolderRenamed);
      window.removeEventListener('folder-moved', handleFolderRenamed);
    };
  }, [normalizedDriveId, selectedId, navigate]);

  // Lấy đúng tên thư mục đang chọn (chỉ tên thư mục con hoặc gốc, không nối >)
  const selectedFolderName = useMemo(() => {
    if (!selectedId) return null;
    return findFolderName(folders, selectedId);
  }, [folders, selectedId]);

  // Kiểm tra xem mục đang chọn có bị cuộn khuất khỏi tầm mắt hay không
  const checkVisibility = useCallback(() => {
    const container = scrollContainerRef.current;
    if (!container || !selectedId) {
      setFloatingDirection(null);
      return;
    }

    const selectedEl = container.querySelector(`[data-tree-id="${selectedId}"]`);
    if (!selectedEl) {
      setFloatingDirection(null);
      return;
    }

    const containerRect = container.getBoundingClientRect();
    const itemRect = selectedEl.getBoundingClientRect();

    if (itemRect.bottom < containerRect.top) {
      setFloatingDirection('above');
    } else if (itemRect.top > containerRect.bottom) {
      setFloatingDirection('below');
    } else {
      setFloatingDirection(null);
    }
  }, [selectedId]);

  // Tự động kiểm tra tức thì khi mục đang chọn thay đổi hoặc thư mục mở rộng
  useEffect(() => {
    // Chỉ kiểm tra khi cây thư mục đã tải xong và ổn định (chống chập giật layout)
    if (isLoading || isFetchingTree || !folders || folders.length === 0) return;

    checkVisibility();

    // Kiểm tra lại sau khi animation mở/đóng hoàn tất (180ms)
    const timer = setTimeout(checkVisibility, 200);

    const container = scrollContainerRef.current;
    if (!container || !selectedId) return () => clearTimeout(timer);

    const selectedEl = container.querySelector(`[data-tree-id="${selectedId}"]`);
    if (!selectedEl) return () => clearTimeout(timer);

    const observer = new IntersectionObserver(
      () => {
        checkVisibility();
      },
      {
        root: container,
        threshold: [0, 1],
      }
    );

    observer.observe(selectedEl);

    return () => {
      clearTimeout(timer);
      observer.disconnect();
    };
  }, [selectedId, activeDriveId, expandedIds, checkVisibility, isLoading, isFetchingTree, folders]);

  // Cuộn mượt đưa thư mục đang chọn quay trở lại giữa màn hình khi bấm nút nổi
  const handleJumpToSelected = () => {
    const container = scrollContainerRef.current;
    const selectedEl = container?.querySelector(`[data-tree-id="${selectedId}"]`);
    if (selectedEl) {
      selectedEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  // Cuộn mượt đưa thư mục lên đỉnh (hoặc cách đỉnh một khoảng offset nếu bị nút nổi che)
  const scrollToFolder = useCallback((id, offset = 0) => {
    requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      const targetEl = container?.querySelector(`[data-tree-id="${id}"]`);

      if (container && targetEl) {
        const containerRect = container.getBoundingClientRect();
        const targetRect = targetEl.getBoundingClientRect();
        const targetScrollTop = Math.max(0, targetRect.top - containerRect.top + container.scrollTop - offset);
        container.scrollTo({ top: targetScrollTop, behavior: 'smooth' });
      }
    });
  }, []);

  const toggleExpand = (id, e) => {
    e.stopPropagation();
    const isExpanding = !expandedIds.has(id);

    if (isExpanding) {
      // 1. Bung mở thư mục vào DOM để scrollHeight mở rộng đủ chiều cao
      setExpandedIds(prev => new Set(prev).add(id));

      // 2. Ngay sau khi DOM render con, cuộn mượt thư mục lên
      // Nếu có thư mục đã được chọn trước đó (khác id hiện tại), đẩy xuống 36px để không bị nút nổi che mất
      const offset = (selectedId && selectedId !== id) ? 36 : 0;
      scrollToFolder(id, offset);
    } else {
      // Khi thu gọn lại thì đóng ngay lập tức
      setExpandedIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleSelect = (id, hasChildren) => {
    setSelectedId(id);
    if (hasChildren) {
      // Đồng thời xổ thư mục con bên trong
      setExpandedIds(prev => new Set(prev).add(id));
      // Đưa lên trên cùng (không cần đẩy xuống vì chính nó là thư mục đang chọn trong khung nhìn)
      scrollToFolder(id, 0);
    }
    navigate(`/${normalizedDriveId}?path=${encodeURIComponent(id)}`);
  };

  const [contextFolderId, setContextFolderId] = useState(null);

  // Chuột phải chỉ highlight tạm thời kiểu hover cho thư mục mục tiêu (không làm đổi thư mục được chọn)
  const handleContextMenuFolder = useCallback((id) => {
    setContextFolderId(id);
  }, []);

  // Lắng nghe sự kiện mở và đóng context menu để duy trì highlight hover chuẩn xác
  useEffect(() => {
    const handleContextMenuOpen = (e) => {
      const targetId = e.detail?.target?.id || e.detail?.target?.path;
      if (targetId) {
        setContextFolderId(targetId);
      }
    };

    const handleContextMenuClose = () => {
      setContextFolderId(null);
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setContextFolderId(null);
      }
    };

    window.addEventListener('open-folder-context-menu', handleContextMenuOpen);
    window.addEventListener('folder-context-menu-closed', handleContextMenuClose);
    window.addEventListener('close-folder-context-menu', handleContextMenuClose);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('open-folder-context-menu', handleContextMenuOpen);
      window.removeEventListener('folder-context-menu-closed', handleContextMenuClose);
      window.removeEventListener('close-folder-context-menu', handleContextMenuClose);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <div className="sidebar-tree-container">
      {/* Tiêu đề cố định ở đỉnh, tự động rút gọn theo độ rộng khung chứa */}
      <div className="sidebar-tree-header" title={`Folder Tree of ${normalizedDriveId}`}>
        <span className="sidebar-tree-header__prefix-full">Folder Tree of </span>
        <span className="sidebar-tree-header__prefix-short">Folder of </span>
        <span className="sidebar-tree-header__name">{normalizedDriveId}</span>
      </div>

      {/* Nút nổi định vị khi thư mục đang chọn bị cuộn khuất khỏi màn hình */}
      {floatingDirection && selectedFolderName && (
        <button
          type="button"
          className={`sidebar-tree-floating-pill sidebar-tree-floating-pill--${floatingDirection}`}
          onClick={handleJumpToSelected}
          title="Click to scroll to selected folder"
        >
          <span className="sidebar-tree-floating-pill__arrow">
            {floatingDirection === 'above' ? (
              <ArrowUpIcon />
            ) : (
              <ArrowDownIcon />
            )}
          </span>
          <span className="sidebar-tree-floating-pill__text">
            {selectedFolderName}
          </span>
        </button>
      )}

      {/* Vùng cuộn danh sách cây thư mục của ổ cứng tương ứng */}
      <div
        className={`sidebar-tree ${contextFolderId ? 'sidebar-tree--menu-open' : ''}`}
        ref={scrollContainerRef}
        onScroll={checkVisibility}
      >
        <div className="sidebar-tree__list">
          {displayFolders.map(folder => (
            <TreeItem
              key={folder.id || folder.path}
              item={folder}
              level={1}
              expandedIds={effectiveExpandedIds}
              selectedId={selectedId}
              contextFolderId={contextFolderId}
              onToggle={toggleExpand}
              onSelect={handleSelect}
              onContextMenuFolder={handleContextMenuFolder}
              drive={normalizedDriveId}
              cutItems={cutFoldersList}
            />
          ))}
        </div>
      </div>

      {/* Lớp phủ Loading che trọn toàn bộ SidebarTree (cả tiêu đề lẫn danh sách thư mục) */}
      {(isLoading || isFetchingTree) && (
        <div className="sidebar-tree-overlay" aria-live="polite">
          <Loading text="" size="md" />
        </div>
      )}
    </div>
  );
}

export default memo(SidebarTree);
