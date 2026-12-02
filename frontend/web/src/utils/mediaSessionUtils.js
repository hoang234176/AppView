/**
 * Media Session API helpers for system media controls (Now Playing / Lock Screen).
 */

/**
 * Update system media metadata (title, artist, album, and artwork thumbnail).
 */
export const updateMediaSessionMetadata = ({
  title,
  artist = 'AppView',
  album = 'Media',
  thumbnailUrl = '',
}) => {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

  const artwork = thumbnailUrl
    ? [
        { src: thumbnailUrl, sizes: '96x96', type: 'image/jpeg' },
        { src: thumbnailUrl, sizes: '128x128', type: 'image/jpeg' },
        { src: thumbnailUrl, sizes: '256x256', type: 'image/jpeg' },
        { src: thumbnailUrl, sizes: '512x512', type: 'image/jpeg' },
      ]
    : [];

  navigator.mediaSession.metadata = new MediaMetadata({
    title: title || 'Video',
    artist,
    album,
    artwork,
  });
};

/**
 * Register or clear Media Session action handlers safely.
 */
export const setMediaSessionHandlers = (handlers = {}) => {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;

  const entries = [
    ['previoustrack', handlers.onPrev || null],
    ['nexttrack', handlers.onNext || null],
    ['play', handlers.onPlay || null],
    ['pause', handlers.onPause || null],
  ];

  for (const [action, handler] of entries) {
    try {
      navigator.mediaSession.setActionHandler(action, handler);
    } catch {
      // Ignore unsupported Media Session action errors
    }
  }
};

/**
 * Update system Media Session playback state ('playing' or 'paused').
 */
export const setMediaSessionPlaybackState = (isPlaying) => {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.playbackState = isPlaying ? 'playing' : 'paused';
  } catch {
    // Ignore unsupported playbackState errors
  }
};

/**
 * Clear Media Session metadata and action handlers on unmount.
 */
export const clearMediaSession = () => {
  if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
  navigator.mediaSession.metadata = null;
  try {
    navigator.mediaSession.playbackState = 'none';
  } catch {
    // Ignore
  }
  setMediaSessionHandlers({});
};
