import { useState, useCallback, useEffect } from 'react';
import useLayout from './useLayout';
import {
  verifyCookiesApi,
  updateCookiesApi,
  saveCookiesApi,
  DEFAULT_VERIFY_TIMEOUT_MS,
} from '../api/api';
import {
  SOCIAL_PLATFORMS,
  parseNetscapeCookies,
  resolveCoordinatorHostPort,
  evaluateCookieUpdateResult,
} from '../utils/cookieUtils';

// Tái xuất (re-export) để đảm bảo 100% tương thích ngược với các component đang import
export { SOCIAL_PLATFORMS, parseNetscapeCookies };

// Trạng thái lưu trữ Cookies theo phiên làm việc (Session) trong bộ nhớ RAM
let hasCheckedSessionCookies = false;
let sessionCookiesData = null;
let activeCheckPromise = null;

/**
 * Kiểm tra tính hợp lệ sơ bộ của chuỗi Cookie nháp dán vào drawer
 * Tuân thủ Quy tắc 16 (Validation Helper)
 */
function validateCookieDraftInput(rawInput, platformName) {
  if (!rawInput) {
    return {
      valid: false,
      errorNotification: {
        type: 'error',
        title: 'Empty Input',
        message: 'Please paste cookies first before checking.',
      },
    };
  }

  const localResult = parseNetscapeCookies(rawInput);
  if (localResult.status === 'invalid') {
    return {
      valid: false,
      errorNotification: {
        type: 'error',
        title: 'Invalid Format',
        message: 'Invalid cookie format! Please paste Netscape HTTP Cookie format (# Netscape HTTP Cookie File).',
      },
    };
  }

  if (localResult.status === 'expired') {
    return {
      valid: false,
      errorNotification: {
        type: 'warning',
        title: 'Cookies Expired',
        message: `Cookies for ${platformName} are expired.`,
      },
    };
  }

  return { valid: true, status: localResult.status };
}

/**
 * Điều phối gọi API xác thực Cookie tới Coordinator
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16
 */
async function executeRemoteCookieVerification({ host, port, platformId, rawInput, platformName }) {
  try {
    const res = await verifyCookiesApi(host, port, platformId, rawInput, DEFAULT_VERIFY_TIMEOUT_MS);
    if (res.ok && res.valid) {
      return {
        ok: true,
        notification: {
          type: 'success',
          title: 'Cookies Valid',
          message: res.message || `Cookies for ${platformName} verified active! Click Save to apply.`,
        },
      };
    }
    return {
      ok: false,
      notification: {
        type: 'warning',
        title: 'Verification Failed',
        message: res.message || res.error || `Cookies for ${platformName} are invalid or expired.`,
      },
    };
  } catch (err) {
    return {
      ok: false,
      notification: {
        type: 'error',
        title: 'Check Failed',
        message: err.message || `Connection error while checking ${platformName}.`,
      },
    };
  } finally {
    // Hoàn tất chu kỳ xác thực cookie từ xa
  }
}

/**
 * Điều phối lưu trữ Cookie vào Coordinator và Storage Worker
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16
 */
async function executeRemoteCookieSave({ host, port, platformId, rawInput, platformName }) {
  try {
    const res = await saveCookiesApi(host, port, platformId, rawInput);
    if (!res.ok) {
      return {
        ok: false,
        notification: {
          type: 'error',
          title: 'Save Failed',
          message: res.error || `Failed to save cookies for ${platformName}.`,
        },
      };
    }
    return {
      ok: true,
      notification: {
        type: 'success',
        title: 'Cookies Saved',
        message: `Cookies for ${platformName} saved successfully.`,
      },
    };
  } catch (err) {
    return {
      ok: false,
      notification: {
        type: 'error',
        title: 'Save Failed',
        message: err.message || `Error saving cookies for ${platformName}.`,
      },
    };
  } finally {
    // Hoàn tất chu kỳ lưu cookie từ xa
  }
}

/**
 * Điều phối gọi API cập nhật cookie cho một nền tảng tới Coordinator
 * Tuân thủ Quy tắc 8 (try...catch...finally), Quy tắc 13 và Quy tắc 16
 */
async function executeRemoteCookieUpdate({ host, port, platformId, platformName }) {
  try {
    const res = await updateCookiesApi(host, port, platformId, DEFAULT_VERIFY_TIMEOUT_MS);
    const evalRes = evaluateCookieUpdateResult(res, platformName);
    return { ok: true, nextStatus: evalRes.nextStatus, notification: evalRes.notification };
  } catch (err) {
    return {
      ok: false,
      nextStatus: 'empty',
      notification: {
        type: 'error',
        title: 'Update Failed',
        message: err.message || `Connection error while updating ${platformName}.`,
      },
    };
  } finally {
    // Hoàn tất chu kỳ gọi API cập nhật cookie
  }
}

/**
 * Điều phối kiểm tra cập nhật đồng thời cho toàn bộ danh sách mạng xã hội (Session Singleton)
 * Tuân thủ Quy tắc 8, Quy tắc 9 (RAM Session), Quy tắc 13 và Quy tắc 16
 */
function runAllPlatformsCookieCheck({ host, port, onPlatformStart, onPlatformDone }) {
  if (activeCheckPromise) {
    return activeCheckPromise;
  }

  activeCheckPromise = (async () => {
    try {
      await Promise.allSettled(
        SOCIAL_PLATFORMS.map(async (platform) => {
          onPlatformStart?.(platform.id);
          const result = await executeRemoteCookieUpdate({
            host,
            port,
            platformId: platform.id,
            platformName: platform.name,
          });
          onPlatformDone?.(platform.id, result.nextStatus);
        })
      );
      hasCheckedSessionCookies = true;
    } catch {
      // Bỏ qua lỗi tổng thể vì từng platform đã có try...catch riêng
    } finally {
      activeCheckPromise = null;
    }
  })();

  return activeCheckPromise;
}

/**
 * Custom Hook quản lý dữ liệu và tương tác Cookie của các mạng xã hội
 * Tuân thủ Quy tắc 8, 9, 10, 14, 15 và 16 của frontend/web/AGENTS.md
 */
export default function useSocialCookies() {
  const { triggerNotification, serverConfig, hasServerConnection } = useLayout();

  // Khởi tạo trạng thái cookie hoàn toàn trong bộ nhớ RAM (không bao giờ lưu cookies trong localStorage)
  const [cookiesData, setCookiesDataState] = useState(() => {
    try {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('appview_social_cookies');
      }
    } catch {
      // Bỏ qua lỗi trình duyệt nếu có
    }

    if (sessionCookiesData) {
      return sessionCookiesData;
    }

    const defaultState = {};
    SOCIAL_PLATFORMS.forEach((p) => {
      defaultState[p.id] = { raw: '', status: 'empty' };
    });
    sessionCookiesData = defaultState;
    return defaultState;
  });

  // Đồng bộ cập nhật trạng thái vào cả React State và bộ nhớ Session
  const setCookiesData = useCallback((updater) => {
    setCookiesDataState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      sessionCookiesData = next;
      return next;
    });
  }, []);

  // Lấy host và port Coordinator từ session
  const getCoordinatorHostPort = useCallback(() => {
    return resolveCoordinatorHostPort(serverConfig);
  }, [serverConfig]);

  // ID của platform đang mở drawer dán cookie (null nếu không mở)
  const [editingPlatformId, setEditingPlatformId] = useState(null);

  // Bản nháp nội dung textarea đang gõ
  const [draftCookies, setDraftCookies] = useState(() => {
    const drafts = {};
    SOCIAL_PLATFORMS.forEach((p) => {
      drafts[p.id] = '';
    });
    return drafts;
  });

  // Trạng thái đã kiểm tra hợp lệ và sẵn sàng Save của từng platform trong drawer
  const [readyToSaveState, setReadyToSaveState] = useState(() => {
    const state = {};
    SOCIAL_PLATFORMS.forEach((p) => {
      state[p.id] = false;
    });
    return state;
  });

  // ID của platform đang trong quá trình Check trực tiếp từ Drawer
  const [checkingDraftPlatformId, setCheckingDraftPlatformId] = useState(null);

  // ID của platform đang trong quá trình Save vào Coordinator
  const [savingPlatformId, setSavingPlatformId] = useState(null);

  // Trạng thái đang kiểm tra khởi tạo toàn bộ cookie khi vừa vào Settings (chỉ kích hoạt 1 lần trong phiên)
  const [isInitialChecking, setIsInitialChecking] = useState(
    () => Boolean(hasServerConnection) && !hasCheckedSessionCookies
  );

  // Trạng thái lỗi (cảnh báo viền đỏ) của từng platform trong drawer
  const [draftErrors, setDraftErrors] = useState(() => {
    const errors = {};
    SOCIAL_PLATFORMS.forEach((p) => {
      errors[p.id] = false;
    });
    return errors;
  });

  // Cập nhật và làm mới cookie của 1 nền tảng qua Coordinator (POST /api/v1/cookies/update, timeout 65s)
  const updatePlatformCookie = useCallback(
    async (platformId, showToast = false) => {
      const { host, port } = getCoordinatorHostPort();
      const platform = SOCIAL_PLATFORMS.find((p) => p.id === platformId);
      const platformName = platform?.name || platformId;

      if (!host || !port) {
        if (showToast) {
          triggerNotification({
            type: 'error',
            title: 'Not Connected',
            message: 'Server is not connected. Please check Server Connection settings.',
          });
        }
        return;
      }

      setCookiesData((prev) => ({
        ...prev,
        [platformId]: { ...prev[platformId], status: 'updating' },
      }));

      try {
        const result = await executeRemoteCookieUpdate({
          host,
          port,
          platformId,
          platformName,
        });

        setCookiesData((prev) => ({
          ...prev,
          [platformId]: { ...prev[platformId], status: result.nextStatus },
        }));

        if (showToast && result.notification) {
          triggerNotification(result.notification);
        }
      } catch (err) {
        setCookiesData((prev) => ({
          ...prev,
          [platformId]: { ...prev[platformId], status: 'empty' },
        }));
        if (showToast) {
          triggerNotification({
            type: 'error',
            title: 'Update Failed',
            message: err.message || `Connection error while updating ${platformName}.`,
          });
        }
      } finally {
        // Hoàn tất chu kỳ cập nhật một nền tảng
      }
    },
    [getCoordinatorHostPort, setCookiesData, triggerNotification]
  );

  // Tự động kiểm tra/cập nhật trạng thái cookies cho các mạng xã hội khi Server đã kết nối (duy nhất 1 lần trong phiên)
  useEffect(() => {
    if (!hasServerConnection || hasCheckedSessionCookies) {
      return;
    }

    const { host, port } = getCoordinatorHostPort();
    if (!host || !port) return;

    let isMounted = true;

    const promise = runAllPlatformsCookieCheck({
      host,
      port,
      onPlatformStart: (platformId) => {
        if (isMounted) {
          setIsInitialChecking(true);
        }
        setCookiesData((prev) => ({
          ...prev,
          [platformId]: { ...prev[platformId], status: 'updating' },
        }));
      },
      onPlatformDone: (platformId, nextStatus) => {
        setCookiesData((prev) => ({
          ...prev,
          [platformId]: { ...prev[platformId], status: nextStatus },
        }));
      },
    });

    promise.finally(() => {
      if (isMounted) {
        setIsInitialChecking(false);
      }
    });

    return () => {
      isMounted = false;
    };
  }, [hasServerConnection, getCoordinatorHostPort, setCookiesData]);

  // Mở/đóng drawer nhập cookie (nội dung ô nhập luôn luôn là rỗng để người dùng dán vào)
  const handleToggleDrawer = useCallback((platformId) => {
    setEditingPlatformId((prev) => {
      if (prev === platformId) {
        return null;
      }
      setDraftCookies((d) => ({
        ...d,
        [platformId]: '',
      }));
      setReadyToSaveState((s) => ({
        ...s,
        [platformId]: false,
      }));
      setDraftErrors((e) => ({
        ...e,
        [platformId]: false,
      }));
      return platformId;
    });
  }, []);

  const handleDraftChange = useCallback((platformId, value) => {
    setDraftCookies((prev) => ({
      ...prev,
      [platformId]: value,
    }));
    setReadyToSaveState((prev) => ({
      ...prev,
      [platformId]: false,
    }));
    setDraftErrors((prev) => ({
      ...prev,
      [platformId]: false,
    }));
  }, []);

  const handleCancel = useCallback((platformId) => {
    setDraftCookies((prev) => ({
      ...prev,
      [platformId]: '',
    }));
    setReadyToSaveState((prev) => ({
      ...prev,
      [platformId]: false,
    }));
    setDraftErrors((prev) => ({
      ...prev,
      [platformId]: false,
    }));
    setEditingPlatformId(null);
  }, []);

  // Kiểm tra hợp lệ chuỗi cookie vừa dán trong Drawer trước khi cho phép Save
  const handleDrawerCheck = useCallback(
    async (platformId) => {
      const rawInput = (draftCookies[platformId] || '').trim();
      const platform = SOCIAL_PLATFORMS.find((p) => p.id === platformId);
      const platformName = platform?.name || platformId;

      const validation = validateCookieDraftInput(rawInput, platformName);
      if (!validation.valid) {
        setDraftErrors((prev) => ({ ...prev, [platformId]: true }));
        setReadyToSaveState((prev) => ({ ...prev, [platformId]: false }));
        triggerNotification(validation.errorNotification);
        return;
      }

      const { host, port } = getCoordinatorHostPort();
      if (!host || !port) {
        setDraftErrors((prev) => ({ ...prev, [platformId]: false }));
        setReadyToSaveState((prev) => ({ ...prev, [platformId]: true }));
        triggerNotification({
          type: 'success',
          title: 'Cookies Valid',
          message: `Valid active cookies detected for ${platformName}. Click Save to apply.`,
        });
        return;
      }

      setCheckingDraftPlatformId(platformId);
      try {
        const verifyRes = await executeRemoteCookieVerification({
          host,
          port,
          platformId,
          rawInput,
          platformName,
        });

        setDraftErrors((prev) => ({ ...prev, [platformId]: !verifyRes.ok }));
        setReadyToSaveState((prev) => ({ ...prev, [platformId]: verifyRes.ok }));
        triggerNotification(verifyRes.notification);
      } catch (err) {
        setDraftErrors((prev) => ({ ...prev, [platformId]: true }));
        setReadyToSaveState((prev) => ({ ...prev, [platformId]: false }));
        triggerNotification({
          type: 'error',
          title: 'Check Error',
          message: err.message || `An unexpected error occurred while checking cookies for ${platformName}.`,
        });
      } finally {
        setCheckingDraftPlatformId(null);
      }
    },
    [draftCookies, getCoordinatorHostPort, triggerNotification]
  );

  const handleSave = useCallback(
    async (platformId) => {
      if (savingPlatformId) return;

      const rawInput = (draftCookies[platformId] || '').trim();
      const platform = SOCIAL_PLATFORMS.find((p) => p.id === platformId);
      const platformName = platform?.name || platformId;

      if (!rawInput) return;

      const validation = validateCookieDraftInput(rawInput, platformName);
      if (!validation.valid) {
        setDraftErrors((prev) => ({ ...prev, [platformId]: true }));
        setReadyToSaveState((prev) => ({ ...prev, [platformId]: false }));
        triggerNotification(validation.errorNotification);
        return;
      }

      const { host, port } = getCoordinatorHostPort();
      if (!host || !port) {
        triggerNotification({
          type: 'error',
          title: 'Not Connected',
          message: 'Server is not connected. Please check Server Connection settings.',
        });
        return;
      }

      setSavingPlatformId(platformId);
      try {
        const saveRes = await executeRemoteCookieSave({
          host,
          port,
          platformId,
          rawInput,
          platformName,
        });

        if (!saveRes.ok) {
          setDraftErrors((prev) => ({ ...prev, [platformId]: true }));
          triggerNotification(saveRes.notification);
          return;
        }

        setCookiesData((prev) => ({
          ...prev,
          [platformId]: { raw: rawInput, status: validation.status },
        }));
        setDraftCookies((prev) => ({
          ...prev,
          [platformId]: '',
        }));
        setReadyToSaveState((prev) => ({
          ...prev,
          [platformId]: false,
        }));
        setDraftErrors((prev) => ({
          ...prev,
          [platformId]: false,
        }));
        triggerNotification(saveRes.notification);
        setEditingPlatformId(null);
      } catch (err) {
        setDraftErrors((prev) => ({ ...prev, [platformId]: true }));
        triggerNotification({
          type: 'error',
          title: 'Save Error',
          message: err.message || `An unexpected error occurred while saving cookies for ${platformName}.`,
        });
      } finally {
        setSavingPlatformId(null);
      }
    },
    [draftCookies, getCoordinatorHostPort, savingPlatformId, setCookiesData, triggerNotification]
  );

  return {
    cookiesData,
    editingPlatformId,
    draftCookies,
    readyToSaveState,
    checkingDraftPlatformId,
    savingPlatformId,
    isInitialChecking,
    draftErrors,
    handleToggleDrawer,
    handleDraftChange,
    handleCancel,
    handleDrawerCheck,
    handleSave,
    updatePlatformCookie,
  };
}
