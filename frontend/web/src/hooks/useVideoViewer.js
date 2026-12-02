import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  sanitizeMediaUrl,
  isDeletedItemMatch,
  calculateRotatedVideoScale,
} from '../utils/mediaUtils';
import {
  isFullscreen as checkIsFullscreen,
  toggleVideoFullscreen,
} from '../utils/fullscreenUtils';
import { getVideoThumbnailUrl } from '../utils/formatters';
import {
  updateMediaSessionMetadata,
  setMediaSessionHandlers,
  setMediaSessionPlaybackState,
  clearMediaSession,
} from '../utils/mediaSessionUtils';
import useVideoShortcuts from './useVideoShortcuts';
import useVideoZoom from './useVideoZoom';

const VOLUME_STORAGE_KEY = 'appview_video_volume';
const MUTED_STORAGE_KEY = 'appview_video_muted';

function getInitialVolume() {
  try {
    if (typeof window === 'undefined') return 1;
    const saved = localStorage.getItem(VOLUME_STORAGE_KEY);
    if (saved !== null) {
      const parsed = parseFloat(saved);
      if (Number.isFinite(parsed) && parsed >= 0 && parsed <= 1) {
        return parsed;
      }
    }
  } catch {
    // LocalStorage fallback
  }
  return 1;
}

function getInitialMuted() {
  try {
    if (typeof window === 'undefined') return false;
    return localStorage.getItem(MUTED_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

/**
 * Custom Hook quản lý toàn bộ nghiệp vụ, trạng thái phát và điều khiển Trình xem Video
 * Tuân thủ Quy tắc 8 (try-catch-finally), Quy tắc 10 (Logic Isolation) và Quy tắc 16
 * @param {Object} params
 * @param {Object} params.item - Video item ban đầu
 * @param {Function} params.onClose - Hàm đóng trình xem video
 */
export function useVideoViewer({ item, onClose, onShowInfo, onDeleteItem }) {
  const [prevPropItem, setPrevPropItem] = useState(item);
  const [currentItem, setCurrentItem] = useState(item);
  const [playlist, setPlaylist] = useState(() => item?.playlist || []);
  const [slideAnimation, setSlideAnimation] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [areControlsVisible, setAreControlsVisible] = useState(true);
  const [duration, setDuration] = useState(() => item?.duration || null);
  const [currentTime, setCurrentTime] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(checkIsFullscreen());
  const [isPlaying, setIsPlaying] = useState(true);
  const [playbackRate, setPlaybackRate] = useState('1');
  const [volume, setVolume] = useState(getInitialVolume);
  const [isMuted, setIsMuted] = useState(getInitialMuted);
  const [rotationDeg, setRotationDeg] = useState(0);
  const [fitScale, setFitScale] = useState(1);
  const [prevRotation, setPrevRotation] = useState(0);
  const [indicator, setIndicator] = useState(null);

  const prevVolumeRef = useRef(volume > 0 ? volume : 1);
  const indicatorTimerRef = useRef(null);
  const currentItemRef = useRef(currentItem);
  const hideTimerRef = useRef(null);
  const containerRef = useRef(null);
  const videoRef = useRef(null);

  const {
    zoomScale,
    isZoomed,
    panOffset,
    isDragging,
    handleDoubleClick,
    handleCenterClick,
    resetZoom,
  } = useVideoZoom(videoRef, containerRef, { rotationDeg, fitScale });

  // Khôi phục zoom về 100% khi đổi video trong danh sách
  useEffect(() => {
    resetZoom();
  }, [currentItem, resetZoom]);

  // Lắng nghe sự kiện fullscreenchange từ trình duyệt để đồng bộ trạng thái nút Fullscreen
  useEffect(() => {
    const handleFullscreenChange = () => {
      try {
        setIsFullscreen(checkIsFullscreen());
      } catch (err) {
        console.error('[useVideoViewer] Error syncing fullscreen state:', err);
      } finally {
        // Hoàn tất đồng bộ fullscreen
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
    };
  }, []);

  const handleFullscreenToggle = useCallback(() => {
    try {
      toggleVideoFullscreen(containerRef.current || document.documentElement);
    } catch (err) {
      console.error('[useVideoViewer] Error toggling fullscreen:', err);
    } finally {
      // Hoàn tất toggle fullscreen
    }
  }, []);

  useEffect(() => {
    currentItemRef.current = currentItem;
  }, [currentItem]);

  // Đặt lại bộ đếm 10 giây tự động ẩn Header và Footer
  const resetHideTimer = useCallback(() => {
    try {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }

      if (areControlsVisible) {
        hideTimerRef.current = setTimeout(() => {
          setAreControlsVisible(false);
        }, 10000);
      }
    } catch (err) {
      console.error('[useVideoViewer] Error resetting hide timer:', err);
    } finally {
      // Hoàn tất resetHideTimer
    }
  }, [areControlsVisible]);

  useEffect(() => {
    resetHideTimer();
    return () => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
      }
    };
  }, [resetHideTimer, currentItem]);

  const handleToggleControls = useCallback(() => {
    try {
      setAreControlsVisible((prev) => {
        const next = !prev;
        if (next) {
          if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
          hideTimerRef.current = setTimeout(() => {
            setAreControlsVisible(false);
          }, 10000);
        } else {
          if (hideTimerRef.current) {
            clearTimeout(hideTimerRef.current);
            hideTimerRef.current = null;
          }
        }
        return next;
      });
    } catch (err) {
      console.error('[useVideoViewer] Error toggling controls visibility:', err);
    } finally {
      // Hoàn tất handleToggleControls
    }
  }, []);

  // Đồng bộ khi prop item từ bên ngoài thay đổi
  if (item !== prevPropItem) {
    setPrevPropItem(item);
    setCurrentItem(item);
    setPlaylist(item?.playlist || []);
    setSlideAnimation(null);
    setIsLoading(true);
    setAreControlsVisible(true);
    setDuration(item?.duration || null);
    setCurrentTime(0);
    setIsPlaying(true);
    setRotationDeg(0);
    setFitScale(1);
  }

  // Khôi phục fitScale về 1 khi góc xoay quay về vị trí thẳng (0° hoặc 180°)
  if (rotationDeg !== prevRotation) {
    setPrevRotation(rotationDeg);
    if (rotationDeg % 180 === 0) {
      setFitScale(1);
    }
  }

  const curIdx = currentItem?.currentIndex || 1;
  const hasPrevious = !isZoomed && curIdx > 1 && playlist.length > 1;
  const hasNext = !isZoomed && curIdx < playlist.length && playlist.length > 1;

  const goToPreviousVideo = useCallback(() => {
    try {
      const currentPos = currentItem?.currentIndex || 1;
      if (currentPos <= 1 || playlist.length <= 1) return;

      const prevIdx = currentPos - 2;
      const prevItem = playlist[prevIdx];
      if (prevItem) {
        setIsLoading(true);
        setAreControlsVisible(true);
        setCurrentTime(0);
        setIsPlaying(true);
        setRotationDeg(0);
        setFitScale(1);
        setDuration(prevItem?.duration || null);
        setSlideAnimation('slide-from-top');
        setCurrentItem({
          ...prevItem,
          currentIndex: prevIdx + 1,
          totalCount: playlist.length,
          playlist,
        });
      }
    } catch (err) {
      console.error('[useVideoViewer] Error navigating to previous video:', err);
    } finally {
      // Hoàn tất goToPreviousVideo
    }
  }, [playlist, currentItem]);

  const goToNextVideo = useCallback(() => {
    try {
      const currentPos = currentItem?.currentIndex || 1;
      if (currentPos >= playlist.length || playlist.length <= 1) return;

      const nextIdx = currentPos;
      const nextItem = playlist[nextIdx];
      if (nextItem) {
        setIsLoading(true);
        setAreControlsVisible(true);
        setCurrentTime(0);
        setIsPlaying(true);
        setRotationDeg(0);
        setFitScale(1);
        setDuration(nextItem?.duration || null);
        setSlideAnimation('slide-from-bottom');
        setCurrentItem({
          ...nextItem,
          currentIndex: nextIdx + 1,
          totalCount: playlist.length,
          playlist,
        });
      }
    } catch (err) {
      console.error('[useVideoViewer] Error navigating to next video:', err);
    } finally {
      // Hoàn tất goToNextVideo
    }
  }, [playlist, currentItem]);

  const handleGetInfo = useCallback(() => {
    onShowInfo?.(currentItem, 'video');
  }, [onShowInfo, currentItem]);

  const handleDelete = useCallback(() => {
    onDeleteItem?.(currentItem);
  }, [onDeleteItem, currentItem]);

  const seekRelative = useCallback((deltaSeconds) => {
    try {
      if (!videoRef.current) return;
      const cur = videoRef.current.currentTime || 0;
      const maxDuration = typeof duration === 'number' && Number.isFinite(duration) && duration > 0
        ? duration
        : (videoRef.current.duration || 0);
      const targetTime = Math.max(0, Math.min(maxDuration, cur + deltaSeconds));
      videoRef.current.currentTime = targetTime;
      setCurrentTime(targetTime);
    } catch (err) {
      console.error('[useVideoViewer] Error seeking relative:', err);
    } finally {
      // Hoàn tất seekRelative
    }
  }, [duration]);

  // Kích hoạt thẻ phản hồi thị giác HUD trung tâm trong 500ms
  const triggerIndicator = useCallback((type) => {
    try {
      if (indicatorTimerRef.current) {
        clearTimeout(indicatorTimerRef.current);
      }
      setIndicator({ type, id: Date.now() });
      indicatorTimerRef.current = setTimeout(() => {
        setIndicator(null);
        indicatorTimerRef.current = null;
      }, 500);
    } catch (err) {
      console.error('[useVideoViewer] Error triggering indicator:', err);
    } finally {
      // Hoàn tất triggerIndicator
    }
  }, []);

  useEffect(() => {
    return () => {
      if (indicatorTimerRef.current) {
        clearTimeout(indicatorTimerRef.current);
      }
    };
  }, []);

  // Phím vật lý: tua 5s và KHÔNG reset bộ đếm 10s
  const handleRewind5FromKey = useCallback(() => {
    triggerIndicator('rewind');
    seekRelative(-5);
  }, [seekRelative, triggerIndicator]);

  const handleForward5FromKey = useCallback(() => {
    triggerIndicator('forward');
    seekRelative(5);
  }, [seekRelative, triggerIndicator]);

  // Nút bấm UI: tua 5s và CÓ reset bộ đếm 10s
  const handleRewind5FromUI = useCallback(() => {
    triggerIndicator('rewind');
    resetHideTimer();
    seekRelative(-5);
  }, [resetHideTimer, seekRelative, triggerIndicator]);

  const handleForward5FromUI = useCallback(() => {
    triggerIndicator('forward');
    resetHideTimer();
    seekRelative(5);
  }, [resetHideTimer, seekRelative, triggerIndicator]);

  const handleVideoPlay = useCallback(() => {
    setIsPlaying(true);
  }, []);

  const handleVideoPause = useCallback(() => {
    setIsPlaying(false);
  }, []);

  const toggleVideoPlay = useCallback(() => {
    try {
      if (!videoRef.current) return;
      if (videoRef.current.paused) {
        triggerIndicator('play');
        videoRef.current.play().catch(() => {});
      } else {
        triggerIndicator('pause');
        videoRef.current.pause();
      }
    } catch (err) {
      console.error('[useVideoViewer] Error toggling video play:', err);
    } finally {
      // Hoàn tất toggleVideoPlay
    }
  }, [triggerIndicator]);

  // Phím vật lý Space/K: Play/Pause và KHÔNG reset bộ đếm 10s
  const handleTogglePlayFromKey = useCallback(() => {
    toggleVideoPlay();
  }, [toggleVideoPlay]);

  // Nút bấm UI: Play/Pause và CÓ reset bộ đếm 10s
  const handleTogglePlayFromUI = useCallback(() => {
    resetHideTimer();
    toggleVideoPlay();
  }, [resetHideTimer, toggleVideoPlay]);

  // Điều chỉnh âm lượng video và lưu vào localStorage
  const handleVolumeChange = useCallback((newVol) => {
    try {
      const clamped = Math.max(0, Math.min(1, Number(newVol) || 0));
      setVolume(clamped);
      if (clamped > 0) {
        setIsMuted(false);
        prevVolumeRef.current = clamped;
      }
      if (videoRef.current) {
        videoRef.current.volume = clamped;
        videoRef.current.muted = clamped === 0;
      }
      try {
        localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
        localStorage.setItem(MUTED_STORAGE_KEY, String(clamped === 0));
      } catch {
        // Bỏ qua lỗi LocalStorage
      }
    } catch (err) {
      console.error('[useVideoViewer] Error changing volume:', err);
    } finally {
      // Hoàn tất handleVolumeChange
    }
  }, []);

  // Bật/tắt chế độ Mute âm lượng và lưu vào localStorage
  const handleToggleMute = useCallback(() => {
    try {
      setIsMuted((prevMuted) => {
        const nextMuted = !prevMuted;
        if (videoRef.current) {
          videoRef.current.muted = nextMuted;
          if (!nextMuted && videoRef.current.volume === 0) {
            const restoredVol = prevVolumeRef.current > 0 ? prevVolumeRef.current : 1;
            videoRef.current.volume = restoredVol;
            setVolume(restoredVol);
          }
        }
        try {
          localStorage.setItem(MUTED_STORAGE_KEY, String(nextMuted));
        } catch {
          // Bỏ qua lỗi LocalStorage
        }
        return nextMuted;
      });
    } catch (err) {
      console.error('[useVideoViewer] Error toggling mute:', err);
    } finally {
      // Hoàn tất handleToggleMute
    }
  }, []);

  // Tích hợp hook phím tắt chuyên biệt
  useVideoShortcuts({
    onClose,
    onPrevious: goToPreviousVideo,
    onNext: goToNextVideo,
    onGetInfo: handleGetInfo,
    onDelete: handleDelete,
    onToggleFullscreen: handleFullscreenToggle,
    onRewind5: handleRewind5FromKey,
    onForward5: handleForward5FromKey,
    onTogglePlay: handleTogglePlayFromKey,
    onToggleMute: handleToggleMute,
  });

  // Đồng bộ tên và thumbnail lên trình phát hệ thống (Media Session API)
  useEffect(() => {
    if (!currentItem) return;

    const applyMediaSession = () => {
      const thumbnailUrl = getVideoThumbnailUrl(currentItem);
      const album = currentItem.path
        ? currentItem.path.split('/').slice(0, -1).pop() || 'Media'
        : 'Media';

      updateMediaSessionMetadata({
        title: currentItem.name || 'Video',
        album,
        thumbnailUrl,
      });

      setMediaSessionHandlers({
        onPrev: hasPrevious ? goToPreviousVideo : null,
        onNext: hasNext ? goToNextVideo : null,
        onPlay: () => {
          videoRef.current?.play()?.catch(() => {});
        },
        onPause: () => {
          videoRef.current?.pause();
        },
      });
    };

    applyMediaSession();

    const handleVisibilityChange = () => {
      applyMediaSession();
      setMediaSessionPlaybackState(!videoRef.current?.paused);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearMediaSession();
    };
  }, [currentItem, hasPrevious, hasNext, goToPreviousVideo, goToNextVideo]);

  useEffect(() => {
    if (!currentItem) return;
    setMediaSessionPlaybackState(isPlaying);
  }, [currentItem, isPlaying]);

  // Xử lý sự kiện khi có tệp bị xóa (nhận qua WebSocket filesystem_event hoặc CustomEvent items-deleted)
  const handleItemDeletedEvent = useCallback((eventData) => {
    try {
      if (!eventData) return;

      setPlaylist((prevPlaylist) => {
        const matchInPlaylist = prevPlaylist.some((it) => isDeletedItemMatch(it, eventData));
        const matchInCurrent = isDeletedItemMatch(currentItemRef.current, eventData);

        if (!matchInPlaylist && !matchInCurrent) {
          return prevPlaylist;
        }

        const updatedPlaylist = prevPlaylist.filter((it) => !isDeletedItemMatch(it, eventData));

        if (updatedPlaylist.length === 0) {
          onClose?.();
          return [];
        }

        if (matchInCurrent) {
          const currentPos = currentItemRef.current?.currentIndex || 1;
          const isLastVideoDeleted = (currentPos - 1) >= updatedPlaylist.length;
          const targetIdx = isLastVideoDeleted ? (updatedPlaylist.length - 1) : (currentPos - 1);
          const nextItem = updatedPlaylist[targetIdx];
          const nextIndex = targetIdx + 1;
          const nextTotal = updatedPlaylist.length;

          setSlideAnimation(isLastVideoDeleted ? 'slide-from-top' : 'slide-from-bottom');
          setRotationDeg(0);
          setFitScale(1);
          setCurrentItem({
            ...nextItem,
            currentIndex: nextIndex,
            totalCount: nextTotal,
            playlist: updatedPlaylist,
          });
        } else {
          const curKey = currentItemRef.current?.itemKey || currentItemRef.current?.path || currentItemRef.current?.name;
          const foundIdx = updatedPlaylist.findIndex((it) => (it.itemKey || it.path || it.name) === curKey);
          const newIndex = foundIdx !== -1 ? foundIdx + 1 : 1;
          setCurrentItem((prev) => ({
            ...prev,
            currentIndex: newIndex,
            totalCount: updatedPlaylist.length,
            playlist: updatedPlaylist,
          }));
        }

        return updatedPlaylist;
      });
    } catch (err) {
      console.error('[useVideoViewer] Error handling deleted item event:', err);
    } finally {
      // Hoàn tất handleItemDeletedEvent
    }
  }, [onClose]);

  // Lắng nghe sự kiện xóa từ CustomEvent nội bộ
  useEffect(() => {
    const handleCustomItemsDeleted = (e) => {
      handleItemDeletedEvent(e?.detail);
    };

    window.addEventListener('items-deleted', handleCustomItemsDeleted);

    return () => {
      window.removeEventListener('items-deleted', handleCustomItemsDeleted);
    };
  }, [handleItemDeletedEvent]);

  const videoSrc = useMemo(() => {
    return sanitizeMediaUrl(currentItem?.url);
  }, [currentItem?.url]);

  const handleNavPrevious = useCallback((e) => {
    e.stopPropagation();
    resetHideTimer();
    goToPreviousVideo();
  }, [resetHideTimer, goToPreviousVideo]);

  const handleNavNext = useCallback((e) => {
    e.stopPropagation();
    resetHideTimer();
    goToNextVideo();
  }, [resetHideTimer, goToNextVideo]);

  // Xử lý xoay video -90° ngược chiều kim đồng hồ khi người dùng nhấp nút Rotate
  const handleRotate = useCallback((e) => {
    try {
      e?.stopPropagation?.();
      resetHideTimer();

      const nextDeg = rotationDeg - 90;
      let nextScale = 1;

      if (nextDeg % 180 !== 0) {
        const cw = window.innerWidth;
        const ch = window.innerHeight;
        const video = videoRef.current;
        const vw = video?.videoWidth || 0;
        const vh = video?.videoHeight || 0;

        nextScale = calculateRotatedVideoScale(cw, ch, vw, vh, nextDeg);
      }

      setRotationDeg(nextDeg);
      setFitScale(nextScale);
    } catch (err) {
      console.error('[useVideoViewer] Error rotating video:', err);
    } finally {
      // Hoàn tất handleRotate
    }
  }, [resetHideTimer, rotationDeg]);

  // Tự động tính toán lại fitScale khi thay đổi kích thước cửa sổ trình duyệt
  useEffect(() => {
    if (rotationDeg % 180 === 0) return;
    const handleResize = () => {
      try {
        const cw = window.innerWidth;
        const ch = window.innerHeight;
        const video = videoRef.current;
        const vw = video?.videoWidth || 0;
        const vh = video?.videoHeight || 0;
        setFitScale(calculateRotatedVideoScale(cw, ch, vw, vh, rotationDeg));
      } catch (err) {
        console.error('[useVideoViewer] Error recalculating rotated scale on resize:', err);
      } finally {
        // Hoàn tất resize calculation
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [rotationDeg]);

  const handleSpeedChange = useCallback((rate) => {
    try {
      setPlaybackRate(rate);
      if (videoRef.current) {
        videoRef.current.playbackRate = Number(rate) || 1;
      }
    } catch (err) {
      console.error('[useVideoViewer] Error changing playback rate:', err);
    } finally {
      // Hoàn tất handleSpeedChange
    }
  }, []);

  const handleVideoLoadedMetadata = useCallback((e) => {
    try {
      const d = e.currentTarget.duration;
      if (typeof d === 'number' && Number.isFinite(d)) {
        setDuration(d);
      }
      if (videoRef.current) {
        videoRef.current.playbackRate = Number(playbackRate) || 1;
        videoRef.current.volume = volume;
        videoRef.current.muted = isMuted;
      }
      if (rotationDeg % 180 !== 0) {
        const cw = window.innerWidth;
        const ch = window.innerHeight;
        const vw = e.currentTarget.videoWidth || 0;
        const vh = e.currentTarget.videoHeight || 0;
        setFitScale(calculateRotatedVideoScale(cw, ch, vw, vh, rotationDeg));
      }
    } catch (err) {
      console.error('[useVideoViewer] Error handling video loadedmetadata:', err);
    } finally {
      // Hoàn tất loadedmetadata
    }
  }, [playbackRate, rotationDeg, volume, isMuted]);

  const handleTimeUpdate = useCallback((e) => {
    const time = e.currentTarget.currentTime;
    if (typeof time === 'number' && Number.isFinite(time)) {
      setCurrentTime(time);
    }
  }, []);

  const handleSeek = useCallback((time) => {
    try {
      if (videoRef.current && typeof time === 'number' && Number.isFinite(time)) {
        videoRef.current.currentTime = time;
        setCurrentTime(time);
      }
    } catch (err) {
      console.error('[useVideoViewer] Error seeking video:', err);
    } finally {
      // Hoàn tất handleSeek
    }
  }, []);

  const handleVideoLoadedData = useCallback(() => {
    setIsLoading(false);
  }, []);

  const handleVideoWaiting = useCallback(() => {
    setIsLoading(true);
  }, []);

  const handleVideoPlaying = useCallback(() => {
    setIsLoading(false);
  }, []);

  const handleVideoError = useCallback(() => {
    setIsLoading(false);
  }, []);

  const currentMediaKey = currentItem?.itemKey || currentItem?.path || currentItem?.name;

  return {
    containerRef,
    videoRef,
    currentItem,
    playlist,
    slideAnimation,
    setSlideAnimation,
    isLoading,
    areControlsVisible,
    duration,
    currentTime,
    isFullscreen,
    isPlaying,
    playbackRate,
    volume,
    isMuted,
    rotationDeg,
    fitScale,
    zoomScale,
    isZoomed,
    panOffset,
    isDragging,
    indicator,
    videoSrc,
    currentMediaKey,
    hasPrevious,
    hasNext,
    resetHideTimer,
    handleFullscreenToggle,
    handleToggleControls,
    handleCenterClick,
    handleDoubleClick,
    resetZoom,
    handleNavPrevious,
    handleNavNext,
    handleRotate,
    handleSeek,
    handleSpeedChange,
    handleVolumeChange,
    handleToggleMute,
    handleRewind5FromUI,
    handleForward5FromUI,
    handleTogglePlayFromUI,
    handleVideoLoadedMetadata,
    handleTimeUpdate,
    handleVideoLoadedData,
    handleVideoWaiting,
    handleVideoPlaying,
    handleVideoPlay,
    handleVideoPause,
    handleVideoError,
  };
}

export default useVideoViewer;
