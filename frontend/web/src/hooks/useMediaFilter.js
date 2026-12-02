import { useState, useCallback, useMemo, useEffect, useRef } from 'react';

/**
 * useMediaFilter — Custom hook managing multi-select file types and social network filters
 *
 * @param {Object} params
 * @param {Array} params.folders
 * @param {Array} params.pictures
 * @param {Array} params.videos
 * @param {string} params.searchQuery
 */
export function useMediaFilter({ folders = [], pictures = [], videos = [], searchQuery = '' }) {
  // Filter States: multi-select Sets
  // fileTypes: Set of ('folder' | 'picture' | 'video') - empty or all 3 selected means show all
  // mxhs: Set of ('youtube' | 'tiktok' | 'facebook' | 'instagram' | 'telegram' | 'x') - empty means show all
  const [fileTypeFilters, setFileTypeFilters] = useState(new Set());
  const [mxhFilters, setMxhFilters] = useState(new Set());
  const [appliedFileTypeFilters, setAppliedFileTypeFilters] = useState(new Set());
  const [appliedMxhFilters, setAppliedMxhFilters] = useState(new Set());
  const [isFiltering, setIsFiltering] = useState(false);
  const isFirstFilterRender = useRef(true);

  useEffect(() => {
    if (isFirstFilterRender.current) {
      isFirstFilterRender.current = false;
      return;
    }

    setIsFiltering(true);
    const timer = setTimeout(() => {
      setAppliedFileTypeFilters(fileTypeFilters);
      setAppliedMxhFilters(mxhFilters);
      setIsFiltering(false);
    }, 400);

    return () => clearTimeout(timer);
  }, [fileTypeFilters, mxhFilters]);

  const matchesMxh = useCallback((name) => {
    if (!name || appliedMxhFilters.size === 0) return true;
    const lower = name.toLowerCase();
    for (const mxh of appliedMxhFilters) {
      if (mxh === 'youtube' && (lower.startsWith('[youtube]') || lower.includes('[youtube]'))) return true;
      if (mxh === 'tiktok' && (lower.startsWith('[tiktok]') || lower.includes('[tiktok]'))) return true;
      if (mxh === 'facebook' && (lower.startsWith('[facebook]') || lower.includes('[facebook]'))) return true;
      if (mxh === 'instagram' && (lower.startsWith('[instagram]') || lower.includes('[instagram]'))) return true;
      if (mxh === 'telegram' && (lower.startsWith('[telegram]') || lower.includes('[telegram]'))) return true;
      if (mxh === 'x' && (lower.startsWith('[x]') || lower.includes('[x]'))) return true;
    }
    return false;
  }, [appliedMxhFilters]);

  const filteredFolders = useMemo(() => {
    if (appliedFileTypeFilters.size > 0 && !appliedFileTypeFilters.has('folder')) return [];
    let list = folders;
    if (appliedMxhFilters.size > 0) {
      list = list.filter((f) => matchesMxh(f.name));
    }
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((f) =>
      f.name?.toLowerCase().includes(q) ||
      f.path?.toLowerCase().includes(q)
    );
  }, [folders, searchQuery, appliedFileTypeFilters, appliedMxhFilters, matchesMxh]);

  const filteredPictures = useMemo(() => {
    if (appliedFileTypeFilters.size > 0 && !appliedFileTypeFilters.has('picture')) return [];
    let list = pictures;
    if (appliedMxhFilters.size > 0) {
      list = list.filter((p) => matchesMxh(p.name));
    }
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((p) =>
      p.name?.toLowerCase().includes(q) ||
      p.path?.toLowerCase().includes(q)
    );
  }, [pictures, searchQuery, appliedFileTypeFilters, appliedMxhFilters, matchesMxh]);

  const filteredVideos = useMemo(() => {
    if (appliedFileTypeFilters.size > 0 && !appliedFileTypeFilters.has('video')) return [];
    let list = videos;
    if (appliedMxhFilters.size > 0) {
      list = list.filter((v) => matchesMxh(v.name));
    }
    if (!searchQuery.trim()) return list;
    const q = searchQuery.toLowerCase();
    return list.filter((v) =>
      v.name?.toLowerCase().includes(q) ||
      v.path?.toLowerCase().includes(q)
    );
  }, [videos, searchQuery, appliedFileTypeFilters, appliedMxhFilters, matchesMxh]);

  const visibleFolders = filteredFolders;
  const visiblePictures = filteredPictures;
  const visibleVideos = filteredVideos;

  const hasContent = filteredFolders.length > 0 || filteredPictures.length > 0 || filteredVideos.length > 0;

  return {
    fileTypeFilters,
    setFileTypeFilters,
    mxhFilters,
    setMxhFilters,
    filteredFolders,
    filteredPictures,
    filteredVideos,
    visibleFolders,
    visiblePictures,
    visibleVideos,
    hasContent,
    isFiltering,
  };
}
