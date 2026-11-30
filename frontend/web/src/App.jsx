import { useEffect } from 'react';
import useLayout from './hooks/useLayout';
import SidebarLayout from './components/layouts/SidebarLayout/SidebarLayout';
import MainLayout from './components/layouts/MainLayout/MainLayout';
import MediaViewerLayout from './components/layouts/MediaViewerLayout/MediaViewerLayout';
import OverlayLayout from './components/layouts/OverlayLayout/OverlayLayout';
import DownloadActionLayout from './components/layouts/DownloadActionLayout/DownloadActionLayout';

function App() {
  const { openGetInfo } = useLayout();

  // Khóa hoàn toàn menu chuột phải mặc định của trình duyệt trên toàn bộ ứng dụng
  useEffect(() => {
    const handleContextMenu = (e) => {
      e.preventDefault();
    };

    window.addEventListener('contextmenu', handleContextMenu);
    return () => {
      window.removeEventListener('contextmenu', handleContextMenu);
    };
  }, []);

  // Hỗ trợ phím tắt Cmd+I / Ctrl+I để mở Get Info thư mục hiện tại
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'i') {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
        e.preventDefault();
        openGetInfo();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [openGetInfo]);

  return (
    <div className="w-full h-full flex overflow-hidden bg-white text-gray-900 dark:bg-[#1f1f1f] dark:text-white">
      <SidebarLayout />
      <MainLayout />
      <MediaViewerLayout />
      <OverlayLayout />
      <DownloadActionLayout />
    </div>
  );
}

export default App;
