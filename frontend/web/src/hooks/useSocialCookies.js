import { useState, useCallback, useEffect } from 'react';
import useLayout from './useLayout';
import { resolveCoordinatorHostPort } from '../utils/cookieUtils';
import {
  SOCIAL_PLATFORMS,
  parseNetscapeCookies,
  createDefaultCookiesState,
  getSessionCookiesData,
  setSessionCookiesData,
  hasCheckedSession,
  validateCookieDraftInput,
  verifyCookie,
  saveCookie,
  updateCookie,
  checkAllPlatformsCookies,
} from '../services/cookieService';

// Tái xuất (re-export) để đảm bảo 100% tương thích ngược với các component đang import
export { SOCIAL_PLATFORMS, parseNetscapeCookies };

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

    const sessionData = getSessionCookiesData();
    if (sessionData) {
      return sessionData;
    }

    const defaultState = createDefaultCookiesState();
    setSessionCookiesData(defaultState);
    return defaultState;
  });

  // Đồng bộ cập nhật trạng thái vào cả React State và bộ nhớ Session
  const setCookiesData = useCallback((updater) => {
    setCookiesDataState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater;
      setSessionCookiesData(next);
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
    () => Boolean(hasServerConnection) && !hasCheckedSession()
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
        const result = await updateCookie(host, port, {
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
    if (!hasServerConnection || hasCheckedSession()) {
      return;
    }

    const { host, port } = getCoordinatorHostPort();
    if (!host || !port) return;

    let isMounted = true;

    const promise = checkAllPlatformsCookies({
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
        const verifyRes = await verifyCookie(host, port, {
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
        const saveRes = await saveCookie(host, port, {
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
