import { useContentContext } from '../../contexts/ContentContext';

export function useContentStatus() {
  const {
    loading = false,
    isFiltering = false,
    errorInfo = null,
    hasContent = false,
    onRetry,
    searchQuery = '',
    onClearSearch,
    onEmptyContextMenu,
    fileTypeFilters,
    mxhFilters,
    currentPath = '',
  } = useContentContext();

  return {
    loading,
    isFiltering,
    errorInfo,
    hasContent,
    onRetry,
    searchQuery,
    onClearSearch,
    onEmptyContextMenu,
    fileTypeFilters,
    mxhFilters,
    currentPath,
  };
}
