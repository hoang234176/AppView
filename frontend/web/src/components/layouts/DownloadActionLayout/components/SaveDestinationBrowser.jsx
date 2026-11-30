import DriveIcon from '../../../../assets/icons/DriveIcon';
import FolderIcon from '../../../../assets/icons/FolderIcon';
import ChevronRight from '../../../../assets/icons/ChevronRight';
import Loading from '../../../common/Loading/Loading';
import DestinationBreadcrumbPath from './DestinationBreadcrumbPath';
import useColumnAutoScroll from '../../../../hooks/useColumnAutoScroll';
import './SaveDestinationBrowser.css';

/**
 * Trình duyệt chọn nơi lưu dạng macOS Miller Columns kết nối cây thư mục thật
 * Tách biệt logic cuộn DOM vào custom hook useColumnAutoScroll
 * Tuân thủ Quy tắc 1, 10, 14, 15, 16 trong AGENTS.md
 */
export function SaveDestinationBrowser({
  hasServerConnection,
  mountedDrives,
  selectedDrive,
  selectedPath,
  level1Folders,
  level2Folders,
  level3Folders,
  isFetchingTree,
  onSelectDrive,
  onSelectFolder,
}) {
  const {
    scrollAreaRef,
    col1Ref,
    col2Ref,
    col3Ref,
    handleFolderClick,
  } = useColumnAutoScroll(selectedPath.length, onSelectFolder);

  return (
    <div className="save-destination-browser">
      <div className="save-destination-browser__header">
        <span className="save-destination-browser__label">Save Destination</span>
        <DestinationBreadcrumbPath
          hasServerConnection={hasServerConnection}
          selectedDrive={selectedDrive}
          selectedPath={selectedPath}
        />
      </div>

      <div className="save-destination-browser__columns-container">
        {!hasServerConnection || mountedDrives.length === 0 ? (
          <div className="save-destination-browser__empty-columns">
            <span>{!hasServerConnection ? 'Server Disconnected' : 'No Drives Mounted'}</span>
          </div>
        ) : (
          <>
            {/* Khối Cột Ổ Đĩa Ghim Cố Định Bên Trái (SSD & HDD) */}
            <div className="save-destination-browser__drive-column" aria-label="Storage Drives">
              <div className="save-destination-browser__col-list">
                {mountedDrives.map((drive) => {
                  const isSelected = selectedDrive === drive.id;
                  return (
                    <button
                      key={drive.id}
                      type="button"
                      className={`save-destination-browser__col-item ${
                        isSelected ? 'save-destination-browser__col-item--active' : ''
                      }`}
                      onClick={() => onSelectDrive(drive.id)}
                    >
                      <DriveIcon className="save-destination-browser__col-icon" />
                      <span className="save-destination-browser__col-text">
                        {drive.name || drive.displayName || drive.id}
                      </span>
                      <ChevronRight className="save-destination-browser__col-arrow" />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Vùng các cột thư mục cuộn ngang bên phải */}
            <div ref={scrollAreaRef} className="save-destination-browser__folders-scroll-area">
              {/* Cột Cấp 1 */}
              <div ref={col1Ref} className="save-destination-browser__folder-column">
                <div className="save-destination-browser__col-list">
                  {isFetchingTree && level1Folders.length === 0 ? (
                    <div className="save-destination-browser__col-loading">
                      <Loading size="sm" text="" />
                    </div>
                  ) : (
                    level1Folders.map((folder) => {
                      const isSelected = selectedPath.length === 1 && selectedPath[0] === folder.name;
                      const isActive = selectedPath.length > 1 && selectedPath[0] === folder.name;
                      const hasChildren = Array.isArray(folder.children) && folder.children.length > 0;

                      return (
                        <button
                          key={folder.path || folder.name}
                          type="button"
                          className={`save-destination-browser__col-item ${
                            isSelected || isActive ? 'save-destination-browser__col-item--active' : ''
                          }`}
                          onClick={() => handleFolderClick(0, folder.name)}
                        >
                          <FolderIcon className="save-destination-browser__col-icon" />
                          <span className="save-destination-browser__col-text">{folder.name}</span>
                          {hasChildren && <ChevronRight className="save-destination-browser__col-arrow" />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Cột Cấp 2: Chỉ sinh ra khi thư mục có thư mục con */}
              {selectedPath.length >= 1 && level2Folders.length > 0 && (
                <div ref={col2Ref} className="save-destination-browser__folder-column">
                  <div className="save-destination-browser__col-list">
                    {level2Folders.map((folder) => {
                      const isSelected = selectedPath.length === 2 && selectedPath[1] === folder.name;
                      const isActive = selectedPath.length > 2 && selectedPath[1] === folder.name;
                      const hasChildren = Array.isArray(folder.children) && folder.children.length > 0;

                      return (
                        <button
                          key={folder.path || folder.name}
                          type="button"
                          className={`save-destination-browser__col-item ${
                            isSelected || isActive ? 'save-destination-browser__col-item--active' : ''
                          }`}
                          onClick={() => handleFolderClick(1, folder.name)}
                        >
                          <FolderIcon className="save-destination-browser__col-icon" />
                          <span className="save-destination-browser__col-text">{folder.name}</span>
                          {hasChildren && <ChevronRight className="save-destination-browser__col-arrow" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Cột Cấp 3: Chỉ sinh ra khi thư mục có thư mục con */}
              {selectedPath.length >= 2 && level3Folders.length > 0 && (
                <div ref={col3Ref} className="save-destination-browser__folder-column">
                  <div className="save-destination-browser__col-list">
                    {level3Folders.map((folder) => {
                      const isSelected = selectedPath.length >= 3 && selectedPath[2] === folder.name;

                      return (
                        <button
                          key={folder.path || folder.name}
                          type="button"
                          className={`save-destination-browser__col-item ${
                            isSelected ? 'save-destination-browser__col-item--active' : ''
                          }`}
                          onClick={() => handleFolderClick(2, folder.name)}
                        >
                          <FolderIcon className="save-destination-browser__col-icon" />
                          <span className="save-destination-browser__col-text">{folder.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default SaveDestinationBrowser;
