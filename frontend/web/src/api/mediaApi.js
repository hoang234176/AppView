/**
 * Tải dữ liệu tệp nhị phân ảnh dưới dạng Blob từ URL
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 13
 * @param {string} url - Đường dẫn tệp ảnh
 * @param {AbortSignal} [signal] - Tín hiệu ngắt request
 * @returns {Promise<Blob>} Dữ liệu nhị phân Blob của ảnh
 */
export async function fetchImageBlobApi(url, signal) {
  try {
    const response = await fetch(url, { signal });
    if (!response.ok) {
      throw new Error(`Failed to load image: HTTP ${response.status}`);
    }
    return await response.blob();
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    console.error('[fetchImageBlobApi] Network fetch error:', err);
    throw err;
  } finally {
    // Hoàn tất tải dữ liệu blob ảnh
  }
}
