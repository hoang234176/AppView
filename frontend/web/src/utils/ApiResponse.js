/**
 * Lớp đóng gói phản hồi API chuẩn theo hướng đối tượng (OOP)
 * Tuân thủ Quy tắc 14 (100% English), Quy tắc 17 (4-Tier Architecture & Standardized Result Contract)
 * và Quy chuẩn Standardized API Response Envelope: { status, message, data, code }
 */
export class ApiResponse {
  /**
   * @param {object} params
   * @param {'success' | 'error'} [params.status='error'] - Trạng thái phản hồi
   * @param {string} [params.message=''] - Thông điệp tiếng Anh
   * @param {any} [params.data=null] - Dữ liệu thực tế
   * @param {string} [params.code=''] - Mã lỗi nếu có
   */
  constructor({ status = 'error', message = '', data = null, code = '' } = {}) {
    this.status = status;
    this.message = message;
    this.data = data;
    this.code = code;
  }

  /**
   * Getter kiểm tra xem phản hồi có thành công hay không
   * @returns {boolean}
   */
  get isSuccess() {
    return this.status === 'success';
  }

  /**
   * Factory method: Tạo đối tượng ApiResponse từ Fetch Response gốc
   * Hỗ trợ tự động phân tích cả định dạng Envelope chuẩn lẫn fallback tương thích ngược
   * @param {Response} response
   * @returns {Promise<ApiResponse>}
   */
  static async fromFetch(response) {
    try {
      if (response.status === 204 || response.headers.get('content-length') === '0') {
        return new ApiResponse({
          status: response.ok ? 'success' : 'error',
          message: response.ok ? 'Operation successful.' : `Request failed with HTTP ${response.status}`,
          data: null,
        });
      }

      const text = await response.text();
      if (!text || !text.trim()) {
        return new ApiResponse({
          status: response.ok ? 'success' : 'error',
          message: response.ok ? 'Operation successful.' : `Request failed with HTTP ${response.status}`,
          data: null,
        });
      }

      let json = null;
      try {
        json = JSON.parse(text);
      } catch {
        if (response.ok) {
          return new ApiResponse({
            status: 'success',
            message: 'Operation successful.',
            data: text,
          });
        }
        return new ApiResponse({
          status: 'error',
          message: text || `Request failed with HTTP ${response.status}`,
          data: null,
          code: 'NON_JSON_ERROR',
        });
      }

      // Trường hợp 1: Phản hồi chuẩn Envelope ({ status, message, data })
      if (json && typeof json === 'object' && 'status' in json) {
        if (response.ok && json.status === 'success') {
          return new ApiResponse({
            status: 'success',
            message: json.message || 'Operation successful.',
            data: json.data !== undefined ? json.data : null,
          });
        }
        return new ApiResponse({
          status: 'error',
          message: json.message || json.error || `Server responded with HTTP ${response.status}`,
          data: null,
          code: json.code || '',
        });
      }

      // Trường hợp 2: Fallback tương thích các API cũ chưa kịp nâng cấp ({ message, data } hoặc flat)
      if (response.ok) {
        const payload = json && json.data !== undefined ? json.data : json;
        const msg = json && json.message ? json.message : 'Operation successful.';
        return new ApiResponse({
          status: 'success',
          message: msg,
          data: payload,
        });
      }

      return new ApiResponse({
        status: 'error',
        message: json?.error || json?.message || `Request failed with HTTP ${response.status}`,
        data: null,
        code: json?.code || '',
      });
    } catch (err) {
      return new ApiResponse({
        status: 'error',
        message: err.message || 'Failed to parse JSON response from server.',
        data: null,
        code: 'PARSE_ERROR',
      });
    }
  }

  /**
   * Tạo nhanh đối tượng ApiResponse lỗi
   * @param {string} [message]
   * @param {string} [code]
   * @returns {ApiResponse}
   */
  static error(message = '', code = '') {
    return new ApiResponse({
      status: 'error',
      message: message || 'An unexpected error occurred.',
      data: null,
      code,
    });
  }

  /**
   * Tạo nhanh đối tượng ApiResponse thành công
   * @param {any} [data]
   * @param {string} [message]
   * @returns {ApiResponse}
   */
  static success(data = null, message = 'Operation successful.') {
    return new ApiResponse({
      status: 'success',
      message,
      data,
      code: '',
    });
  }

  /**
   * Chuyển đổi sang Result Contract chuẩn ({ ok, data, message, error, code }) cho Tầng Service/Hook
   * @returns {{ ok: boolean, data: any, message: string, error: string, code: string }}
   */
  toResult() {
    return {
      ok: this.isSuccess,
      data: this.data,
      message: this.message,
      error: this.isSuccess ? '' : this.message,
      code: this.code,
    };
  }
}

export default ApiResponse;
