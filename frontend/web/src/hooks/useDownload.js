import { useContext } from 'react';
import { DownloadContext } from '../contexts/DownloadContext';

/**
 * Custom hook accessing central download state & controls
 * Follows Rule 17 (Custom Hooks architecture) and Rule 14 (100% English)
 */
export default function useDownload() {
  const context = useContext(DownloadContext);
  if (!context) {
    throw new Error('useDownload must be used within a DownloadProvider');
  }
  return context;
}
