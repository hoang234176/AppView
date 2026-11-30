import ServerConnectionModal from './ServerConnectionModal/ServerConnectionModal';
import NotificationLayout from './NotificationLayout/NotificationLayout';
import NewFolderModal from './NewFolderModal/NewFolderModal';
import RenameModal from './RenameModal/RenameModal';
import GetInfoModal from './GetInfoModal/GetInfoModal';
import DeleteFolderModal from './DeleteFolderModal/DeleteFolderModal';
import ConflictModal from './ConflictModal/ConflictModal';
import NewDownloadModal from '../DownloadActionLayout/NewDownloadModal';
import FolderContextMenu from '../../common/FolderContextMenu/FolderContextMenu';
import InitialLoadingOverlay from '../../common/InitialLoadingOverlay/InitialLoadingOverlay';

/**
 * OverlayLayout - Quản lý tập trung các khối giao diện nổi (Modals, Overlays, Context Menu, Notifications)
 * Sử dụng class `contents` (display: contents) để không tạo thêm box layout, bảo đảm 100% không ảnh hưởng Flexbox hay sinh padding/margin
 */
function OverlayLayout() {
  return (
    <div className="app-overlays contents">
      <ServerConnectionModal />
      <NewFolderModal />
      <RenameModal />
      <GetInfoModal />
      <DeleteFolderModal />
      <ConflictModal />
      <NewDownloadModal />
      <FolderContextMenu />
      <InitialLoadingOverlay />
      <NotificationLayout />
    </div>
  );
}

export default OverlayLayout;
