import { useState, useCallback, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import useLayout from './useLayout';
import { checkServerHealthService } from '../services/serverService';

/**
 * Xác thực định dạng Host và Port máy chủ
 * Tuân thủ Quy tắc 16 (Validation Helper)
 */
export function validateHostAndPort(targetHost, targetPort) {
  if (!targetHost || !targetPort) {
    return {
      valid: false,
      hostError: !targetHost,
      portError: !targetPort,
      message: 'Please enter both Host and Port.',
    };
  }

  const isIPv4 = /^(\d{1,3}\.){3}\d{1,3}$/.test(targetHost);
  if (isIPv4) {
    const parts = targetHost.split('.').map(Number);
    if (parts.some((p) => p < 0 || p > 255)) {
      return {
        valid: false,
        hostError: true,
        portError: false,
        message: 'Invalid IP address! Each octet must be between 0 and 255.',
      };
    }
  } else if (!/^[a-zA-Z0-9.-]+$/.test(targetHost)) {
    return {
      valid: false,
      hostError: true,
      portError: false,
      message: 'Invalid Host address! Please enter a valid IP (e.g. 127.0.0.1) or hostname.',
    };
  }

  if (!/^\d+$/.test(targetPort)) {
    return {
      valid: false,
      hostError: false,
      portError: true,
      message: 'Invalid Port! Please enter numbers from 1 to 65535.',
    };
  }

  const portNum = parseInt(targetPort, 10);
  if (portNum < 1 || portNum > 65535) {
    return {
      valid: false,
      hostError: false,
      portError: true,
      message: 'Port must be between 1 and 65535.',
    };
  }

  return { valid: true, hostError: false, portError: false };
}

/**
 * Thực hiện kiểm tra kết nối tới Coordinator qua endpoint /health
 * Tuân thủ Quy tắc 8 (try...catch...finally) và Quy tắc 16
 */
async function probeCoordinatorHealth(targetHost, targetPort, minDelayMs = 0) {
  const minDelayPromise = minDelayMs > 0
    ? new Promise((resolve) => setTimeout(resolve, minDelayMs))
    : Promise.resolve();

  try {
    const [result] = await Promise.all([
      checkServerHealthService(targetHost, targetPort),
      minDelayPromise,
    ]);
    return result;
  } catch (err) {
    return {
      ok: false,
      error: err.message || 'An unexpected error occurred while connecting.',
    };
  } finally {
    // Hoàn tất chu kỳ kiểm tra kết nối máy chủ
  }
}

/**
 * Ghi an toàn cấu hình máy chủ vào localStorage
 * Tuân thủ Quy tắc 8 và Quy tắc 16
 */
function persistServerConfigToStorage(targetHost, targetPort) {
  try {
    let currentSetting = {};
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem('setting');
      if (raw) {
        currentSetting = JSON.parse(raw) || {};
      }
      currentSetting['connect-server'] = {
        coordinator: {
          host: targetHost,
          port: targetPort,
        },
        download: currentSetting['connect-server']?.download || { host: '', port: '' },
        storage: currentSetting['connect-server']?.storage || { host: '', port: '' },
      };
      localStorage.setItem('setting', JSON.stringify(currentSetting));
    }
  } catch (e) {
    console.error('Error saving setting to localStorage', e);
  } finally {
    // Hoàn tất chu kỳ ghi cấu hình
  }
}

/**
 * Đọc cấu hình máy chủ ban đầu từ session hoặc localStorage
 */
function getInitialServerField(serverConfig, field) {
  if (serverConfig?.coordinator?.[field]) {
    return serverConfig.coordinator[field];
  }
  try {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem('setting');
      if (raw) {
        const parsed = JSON.parse(raw);
        const coord = parsed?.['connect-server']?.coordinator || parsed?.['connect-server'];
        return coord?.[field] || '';
      }
    }
  } catch {
    // Bỏ qua lỗi parse
  }
  return '';
}

/**
 * Custom Hook quản lý cấu hình và kết nối máy chủ Coordinator
 * Tuân thủ Quy tắc 8, 9, 10, 14, 15 và 16 của frontend/web/AGENTS.md
 */
export default function useServerSettings() {
  const {
    isSettingsClosing,
    closeSettings,
    serverConfig,
    setServerConfig,
    setHasServerConnection,
    triggerNotification,
  } = useLayout();

  const navigate = useNavigate();

  // Đọc cấu hình ban đầu: ưu tiên giá trị phiên serverConfig, fallback sang localStorage
  const [host, setHostState] = useState(() => getInitialServerField(serverConfig, 'host'));
  const [port, setPortState] = useState(() => getInitialServerField(serverConfig, 'port'));

  const [hostError, setHostError] = useState(false);
  const [portError, setPortError] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  const setHost = useCallback((val) => {
    setHostState(val);
    setHostError(false);
    setPortError(false);
  }, []);

  const setPort = useCallback((val) => {
    setPortState(val);
    setHostError(false);
    setPortError(false);
  }, []);

  // Thực hiện kiểm tra kết nối với server (nút Connect)
  const handleConnect = useCallback(async () => {
    const targetHost = host.trim();
    const targetPort = port.trim();

    const validation = validateHostAndPort(targetHost, targetPort);
    if (!validation.valid) {
      if (validation.hostError) setHostError(true);
      if (validation.portError) setPortError(true);
      triggerNotification({
        type: 'error',
        title: 'Invalid Input',
        message: validation.message,
      });
      return false;
    }

    setIsConnecting(true);
    try {
      const result = await probeCoordinatorHealth(targetHost, targetPort, 400);
      if (result.ok) {
        setHostError(false);
        setPortError(false);
        setServerConfig((prev) => ({
          ...prev,
          coordinator: { host: targetHost, port: targetPort },
        }));
        setHasServerConnection(true);

        triggerNotification({
          type: 'success',
          title: 'Connected',
          message: `Connected to server at http://${targetHost}:${targetPort}`,
        });
        return true;
      }

      setHostError(true);
      setPortError(true);
      triggerNotification({
        type: 'error',
        title: 'Connection Failed',
        message: result.error || `Unable to connect to server at http://${targetHost}:${targetPort}`,
      });
      return false;
    } catch (err) {
      setHostError(true);
      setPortError(true);
      triggerNotification({
        type: 'error',
        title: 'Connection Error',
        message: err.message || `Error connecting to server at http://${targetHost}:${targetPort}`,
      });
      return false;
    } finally {
      setIsConnecting(false);
    }
  }, [host, port, setServerConfig, setHasServerConnection, triggerNotification]);

  // Lưu an toàn cấu hình: chỉ lưu khi giá trị server hợp lệ & kết nối thành công
  const saveVerifiedSettings = useCallback(async () => {
    const targetHost = host.trim();
    const targetPort = port.trim();

    const currentVerifiedHost = serverConfig?.coordinator?.host?.trim() || '';
    const currentVerifiedPort = serverConfig?.coordinator?.port?.trim() || '';
    const isUnchanged = targetHost === currentVerifiedHost && targetPort === currentVerifiedPort;

    if (isUnchanged) {
      setHostError(false);
      setPortError(false);
      setHasServerConnection(true);
    } else {
      const validation = validateHostAndPort(targetHost, targetPort);
      if (!validation.valid) {
        if (validation.hostError) setHostError(true);
        if (validation.portError) setPortError(true);
        triggerNotification({
          type: 'error',
          title: 'Cannot Save',
          message: validation.message,
        });
        return false;
      }

      try {
        const result = await probeCoordinatorHealth(targetHost, targetPort);
        if (!result.ok) {
          setHostError(true);
          setPortError(true);
          triggerNotification({
            type: 'error',
            title: 'Cannot Save',
            message: result.error || `Failed to connect to server at http://${targetHost}:${targetPort}. Settings were not saved.`,
          });
          return false;
        }

        setHostError(false);
        setPortError(false);
        setServerConfig((prev) => ({
          ...prev,
          coordinator: { host: targetHost, port: targetPort },
        }));
        setHasServerConnection(true);
      } catch (err) {
        setHostError(true);
        setPortError(true);
        triggerNotification({
          type: 'error',
          title: 'Cannot Save',
          message: err.message || `Error connecting to server at http://${targetHost}:${targetPort}. Settings were not saved.`,
        });
        return false;
      } finally {
        // Hoàn tất kiểm tra kết nối trước khi lưu
      }
    }

    persistServerConfigToStorage(targetHost, targetPort);
    return true;
  }, [host, port, serverConfig, setServerConfig, setHasServerConnection, triggerNotification]);

  const handleSave = useCallback(async () => {
    if (isSaving) return;
    setIsSaving(true);

    try {
      const ok = await saveVerifiedSettings();
      if (ok) {
        triggerNotification({
          type: 'success',
          title: 'Saved',
          message: 'Server settings saved successfully.',
        });
      }
    } catch (err) {
      triggerNotification({
        type: 'error',
        title: 'Save Failed',
        message: err.message || 'An error occurred while saving server settings.',
      });
    } finally {
      timerRef.current = setTimeout(() => {
        setIsSaving(false);
      }, 300);
    }
  }, [isSaving, saveVerifiedSettings, triggerNotification]);

  const handleSaveAndClose = useCallback(async () => {
    if (isSaving) return;
    setIsSaving(true);

    let shouldClose = false;
    try {
      const ok = await saveVerifiedSettings();
      if (ok) {
        shouldClose = true;
        triggerNotification({
          type: 'success',
          title: 'Saved',
          message: 'Server settings saved successfully.',
        });
      }
    } catch (err) {
      triggerNotification({
        type: 'error',
        title: 'Save Failed',
        message: err.message || 'An error occurred while saving server settings.',
      });
    } finally {
      timerRef.current = setTimeout(() => {
        setIsSaving(false);
        if (shouldClose) {
          closeSettings(() => {
            if (window.history.length > 1) {
              navigate(-1);
            } else {
              navigate('/');
            }
          });
        }
      }, 300);
    }
  }, [isSaving, saveVerifiedSettings, triggerNotification, closeSettings, navigate]);

  const handleClose = useCallback(() => {
    if (isSaving) return;
    closeSettings(() => {
      if (window.history.length > 1) {
        navigate(-1);
      } else {
        navigate('/');
      }
    });
  }, [isSaving, closeSettings, navigate]);

  return {
    host,
    setHost,
    port,
    setPort,
    hostError,
    portError,
    isConnecting,
    isSaving,
    isSettingsClosing,
    handleConnect,
    handleSave,
    handleSaveAndClose,
    handleClose,
  };
}
