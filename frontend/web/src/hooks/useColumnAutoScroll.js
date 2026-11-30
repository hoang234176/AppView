import { useRef, useEffect, useCallback } from 'react';

/**
 * Custom Hook quản lý logic đo đạc DOM và cuộn mượt các cột thư mục (Miller Columns)
 * Tuân thủ Quy tắc 10 (Logic & Presentation Isolation) và Quy tắc 16 trong AGENTS.md
 *
 * @param {number} selectedPathLength - Số cấp thư mục đang được chọn
 * @param {function} onSelectFolder - Callback khi người dùng nhấp chọn thư mục
 * @returns {{
 *   scrollAreaRef: React.RefObject,
 *   col1Ref: React.RefObject,
 *   col2Ref: React.RefObject,
 *   col3Ref: React.RefObject,
 *   handleFolderClick: (level: number, folderName: string) => void
 * }}
 */
export default function useColumnAutoScroll(selectedPathLength, onSelectFolder) {
  const scrollAreaRef = useRef(null);
  const col1Ref = useRef(null);
  const col2Ref = useRef(null);
  const col3Ref = useRef(null);

  const scrollToColumn = useCallback((colIndex) => {
    const container = scrollAreaRef.current;
    if (!container) return;

    let targetElement = null;
    if (colIndex === 1) targetElement = col1Ref.current;
    else if (colIndex === 2) targetElement = col2Ref.current;
    else if (colIndex === 3) targetElement = col3Ref.current;

    if (targetElement) {
      container.scrollTo({
        left: targetElement.offsetLeft,
        behavior: 'smooth',
      });
    }
  }, []);

  const handleFolderClick = useCallback(
    (level, folderName) => {
      onSelectFolder?.(level, folderName);
      setTimeout(() => {
        scrollToColumn(level + 1);
      }, 50);
    },
    [onSelectFolder, scrollToColumn]
  );

  useEffect(() => {
    if (selectedPathLength >= 2) {
      const timer = setTimeout(() => {
        scrollToColumn(selectedPathLength);
      }, 100);
      return () => clearTimeout(timer);
    }
  }, [selectedPathLength, scrollToColumn]);

  return {
    scrollAreaRef,
    col1Ref,
    col2Ref,
    col3Ref,
    handleFolderClick,
  };
}
