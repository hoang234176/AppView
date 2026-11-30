import { useEffect, useRef } from 'react';
import useDownload from '../../../hooks/useDownload';
import FoldedDocIcon from '../../../assets/icons/FoldedDocIcon';
import ChevronDownIcon from '../../../assets/icons/ChevronDownIcon';
import XCloseIcon from '../../../assets/icons/XCloseIcon';
import './FloatingDownloadWidget.css';

/**
 * FloatingDownloadCard - Thẻ nhỏ hiển thị từng mục tải
 */
function FloatingDownloadCard({ item }) {
  const progressVal = Math.min(100, Math.max(0, item.progress || 0));

  return (
    <div className="floating-download-card">
      <div className="floating-download-card-icon">
        <FoldedDocIcon type={item.fileType} className="floating-download-card-doc" />
      </div>
      <div className="floating-download-card-body">
        <div className="floating-download-card-header">
          <div className="floating-download-card-title" title={item.fileName}>
            {item.fileName}
          </div>
          <span className="floating-download-card-percent">
            {progressVal}%
          </span>
        </div>
        <div className="floating-download-card-progress-bar">
          <div
            className="floating-download-card-progress-fill"
            style={{ width: `${progressVal}%` }}
          />
        </div>
        <div className="floating-download-card-meta">
          <span className="floating-download-card-speed">
            {item.isPaused ? 'Paused' : item.speed || '0 KB/s'}
          </span>
          <span className="floating-download-card-size">
            {item.downloadedSize} of {item.totalSize || 'Unknown'}
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * FloatingDownloadPill - Trạng thái thu gọn (Vòng tròn % và nhãn số lượng)
 */
function FloatingDownloadPill({ overallProgress, activeCount, onToggle, onDismiss }) {
  const radius = 17;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (overallProgress / 100) * circumference;

  return (
    <div
      className="floating-download-pill"
      onClick={onToggle}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onToggle();
        }
      }}
      title="Click to view downloading items"
    >
      <div className="floating-download-circle-wrap">
        <svg
          className="floating-download-circle-svg"
          viewBox="0 0 42 42"
          width="40"
          height="40"
          aria-hidden="true"
        >
          <circle
            className="floating-download-circle-track"
            cx="21"
            cy="21"
            r={radius}
            strokeWidth="3"
            fill="none"
          />
          <circle
            className="floating-download-circle-fill"
            cx="21"
            cy="21"
            r={radius}
            strokeWidth="3"
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            strokeLinecap="round"
            transform="rotate(-90 21 21)"
          />
        </svg>
        <span className="floating-download-circle-percent">
          {overallProgress}%
        </span>
      </div>

      <span className="floating-download-pill-count">
        {activeCount} {activeCount === 1 ? 'downloading' : 'downloading'}
      </span>

      <button
        type="button"
        className="floating-download-pill-close"
        onClick={(e) => {
          e.stopPropagation();
          onDismiss();
        }}
        aria-label="Dismiss download widget"
        title="Dismiss widget"
      >
        <XCloseIcon className="floating-download-pill-close-icon" />
      </button>
    </div>
  );
}

/**
 * FloatingDownloadDrawer - Trạng thái mở rộng (Header mũi tên quay xuống và danh sách thẻ)
 */
function FloatingDownloadDrawer({
  activeDownloads,
  activeCount,
  onCollapse,
  onDismiss,
}) {
  return (
    <div className="floating-download-drawer" role="dialog" aria-modal="false" aria-label="Downloads Tray">
      <div
        className="floating-download-header"
        onClick={onCollapse}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onCollapse();
          }
        }}
        title="Click header to collapse"
      >
        <div className="floating-download-header-title">
          <span>Downloading...</span>
          <span className="floating-download-header-badge">{activeCount}</span>
        </div>
        <div
          className="floating-download-header-actions"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="floating-download-header-btn"
            onClick={onCollapse}
            title="Collapse drawer"
            aria-label="Collapse drawer"
          >
            <ChevronDownIcon className="floating-download-header-icon" />
          </button>
          <button
            type="button"
            className="floating-download-header-btn"
            onClick={onDismiss}
            title="Dismiss widget"
            aria-label="Dismiss widget"
          >
            <XCloseIcon className="floating-download-header-icon" />
          </button>
        </div>
      </div>

      <div className="floating-download-content">
        {activeDownloads.map((item) => (
          <FloatingDownloadCard
            key={item.id}
            item={item}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * FloatingDownloadWidget - Điều phối hiển thị mini widget tiến trình và popup mở rộng
 */
function FloatingDownloadWidget() {
  const {
    activeDownloads,
    activeCount,
    overallProgress,
    isWidgetExpanded,
    isWidgetDismissed,
    toggleWidgetExpanded,
    collapseWidget,
    dismissWidget,
  } = useDownload();

  const containerRef = useRef(null);

  // Tự động thu nhỏ khi click ra ngoài (click trái/phải trên header, thư mục, content, v.v.)
  // Sử dụng Capture Phase (true) để vừa kích hoạt collapseWidget vừa cho phép tác vụ click diễn ra bình thường
  useEffect(() => {
    if (!isWidgetExpanded) return;

    const handleOutsideClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        collapseWidget();
      }
    };

    window.addEventListener('mousedown', handleOutsideClick, true);
    window.addEventListener('contextmenu', handleOutsideClick, true);

    return () => {
      window.removeEventListener('mousedown', handleOutsideClick, true);
      window.removeEventListener('contextmenu', handleOutsideClick, true);
    };
  }, [isWidgetExpanded, collapseWidget]);

  if (activeCount === 0 || isWidgetDismissed) {
    return null;
  }

  return (
    <div
      ref={containerRef}
      className={`floating-download-container ${isWidgetExpanded ? 'floating-download-container--expanded' : 'floating-download-container--collapsed'}`}
      aria-label="Active Downloads"
    >
      <div className="floating-download-pill-wrapper">
        <FloatingDownloadPill
          overallProgress={overallProgress}
          activeCount={activeCount}
          onToggle={toggleWidgetExpanded}
          onDismiss={dismissWidget}
        />
      </div>

      <div className="floating-download-drawer-wrapper">
        <FloatingDownloadDrawer
          activeDownloads={activeDownloads}
          activeCount={activeCount}
          onCollapse={collapseWidget}
          onDismiss={dismissWidget}
        />
      </div>
    </div>
  );
}

export default FloatingDownloadWidget;
