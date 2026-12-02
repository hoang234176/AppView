import { memo, useEffect, useRef } from 'react';
import {
  Breadcrumbs,
  FolderGrid,
  VideoGrid,
  PictureGrid,
  LoadingSkeleton,
  ErrorState,
  EmptyState,
  ContentLoadMore,
} from '../components/layout/ContentLayout';
import { useContentStatus } from '../hooks/content';
import './ContentLayout.css';

/**
 * ContentLayout — Area 3: Main Content Canvas
 * Houses Breadcrumbs navigation, Empty/Loading/Error states,
 * Folder/Video/Picture Grids, and Load More pagination.
 */
export const ContentLayout = memo(() => {
  const {
    loading,
    isFiltering,
    errorInfo,
    hasContent,
    onEmptyContextMenu,
    fileTypeFilters,
    mxhFilters,
    searchQuery,
    currentPath,
  } = useContentStatus();
  const scrollBodyRef = useRef(null);

  useEffect(() => {
    if (scrollBodyRef.current) {
      scrollBodyRef.current.scrollTop = 0;
    }
  }, [fileTypeFilters, mxhFilters, searchQuery, currentPath]);

  return (
    <div className="content-canvas">
      {/* Breadcrumbs Navigation */}
      <div className="content-breadcrumbs-bar">
        <Breadcrumbs />
      </div>

      {/* Scrollable Content Body */}
      <main
        ref={scrollBodyRef}
        onContextMenu={onEmptyContextMenu}
        className="content-scroll-body custom-scrollbar"
      >
        {loading || isFiltering ? (
          <LoadingSkeleton />
        ) : errorInfo ? (
          <ErrorState />
        ) : !hasContent ? (
          <EmptyState />
        ) : (
          <div className="content-grids animate-fade-in">
            <FolderGrid />
            <VideoGrid />
            <PictureGrid />
            <ContentLoadMore />
          </div>
        )}
      </main>
    </div>
  );
});

ContentLayout.displayName = 'ContentLayout';
