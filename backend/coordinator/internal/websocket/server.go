package websocket

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"appview/coordinator/internal/config"
	"appview/coordinator/internal/logging"
	"appview/coordinator/internal/protocol"
	"appview/coordinator/internal/service"
	"github.com/gorilla/websocket"
)

type Server struct {
	coordinator *service.Coordinator
	config      config.Config
	upgrader    websocket.Upgrader
}

func NewServer(coordinator *service.Coordinator, cfg config.Config) *Server {
	return &Server{coordinator: coordinator, config: cfg, upgrader: websocket.Upgrader{CheckOrigin: func(*http.Request) bool { return true }}}
}
func (s *Server) Register(mux *http.ServeMux) { mux.HandleFunc(s.config.WorkerWebSocketPath, s.Handle) }
func (s *Server) Handle(writer http.ResponseWriter, request *http.Request) {
	socket, err := s.upgrader.Upgrade(writer, request, nil)
	if err != nil {
		logging.Event("WARN", "worker websocket upgrade failed", map[string]any{"error": err.Error()})
		return
	}
	connection := NewConnection(socket)
	defer connection.Close()
	workerID := ""
	defer func() {
		if workerID != "" {
			logging.Event("INFO", "worker websocket disconnected", map[string]any{"workerId": workerID})
			s.coordinator.WorkerDisconnected(workerID)
		}
	}()
	for {
		var message protocol.Message
		if err := socket.ReadJSON(&message); err != nil {
			logging.Event("DEBUG", "worker websocket read ended", map[string]any{"workerId": workerID, "error": err.Error()})
			return
		}
		registeredID, err := s.handleMessage(connection, workerID, message)
		if err != nil {
			logging.Event("WARN", "worker protocol message rejected", map[string]any{"workerId": workerID, "error": err.Error()})
			_ = connection.Send(protocol.NewError("INVALID_MESSAGE", err.Error()))
			continue
		}
		if registeredID != "" {
			workerID = registeredID
		}
	}
}

func (s *Server) handleMessage(connection *Connection, currentWorkerID string, message protocol.Message) (string, error) {
	if message.Type == protocol.WorkerRegister {
		if currentWorkerID != "" {
			return "", fmtError("worker already registered")
		}
		if message.WorkerID == "" || len(message.Capabilities) == 0 {
			return "", fmtError("worker id and capabilities are required")
		}
		if err := connection.Send(protocol.Message{Type: protocol.WorkerRegistered, WorkerID: message.WorkerID}); err != nil {
			return "", err
		}
		if err := s.coordinator.RegisterWorker(message.WorkerID, message.Capabilities, connection); err != nil {
			return "", err
		}
		return message.WorkerID, nil
	}
	if currentWorkerID == "" {
		return "", fmtError("worker.register is required first")
	}
	if message.WorkerID != "" && message.WorkerID != currentWorkerID {
		return "", fmtError("workerId does not match connection")
	}
	switch message.Type {
	case protocol.WorkerHeartbeat:
		return "", s.coordinator.Heartbeat(currentWorkerID)
	case protocol.TaskAccepted:
		return "", s.coordinator.TaskAccepted(currentWorkerID, message.TaskID)
	case protocol.TaskProgress:
		return "", s.coordinator.TaskProgress(currentWorkerID, message.TaskID, message.Progress)
	case protocol.TaskCompleted:
		return "", s.coordinator.TaskCompleted(currentWorkerID, message.TaskID, message.Result)
	case protocol.TaskFailed:
		return "", s.coordinator.TaskFailed(currentWorkerID, message.TaskID, message.Error)
	case protocol.FilesystemEventMessage:
		return "", s.coordinator.FilesystemEvent(currentWorkerID, message.Event)
	case protocol.BatchJobProgressMessage:
		return "", s.coordinator.BatchJobProgress(currentWorkerID, message.BatchJobProgress)
	case protocol.StorageHistory:
		return "", s.coordinator.StorageHistory(currentWorkerID, message.StorageHistory)
	case protocol.StorageInfoMessage:
		return "", s.coordinator.StorageInfo(currentWorkerID, message.StorageInfo)
	case protocol.CookieVerify:
		if s.coordinator.ResolveRPC(message.TaskID, message) {
			return "", nil
		}
		return "", nil
	case protocol.CookieSave:
		if s.coordinator.ResolveRPC(message.TaskID, message) {
			return "", nil
		}
		go s.handleWorkerCookieSave(currentWorkerID, message)
		return "", nil
	case protocol.CookieGet:
		if s.coordinator.ResolveRPC(message.TaskID, message) {
			return "", nil
		}
		go s.handleWorkerCookieGet(currentWorkerID, message)
		return "", nil
	case protocol.SessionStatus:
		if s.coordinator.ResolveRPC(message.TaskID, message) {
			return "", nil
		}
		return "", nil
	case protocol.SessionSave:
		if s.coordinator.ResolveRPC(message.TaskID, message) {
			return "", nil
		}
		go s.handleWorkerSessionSave(currentWorkerID, message)
		return "", nil
	case protocol.SessionGet:
		if s.coordinator.ResolveRPC(message.TaskID, message) {
			return "", nil
		}
		go s.handleWorkerSessionGet(currentWorkerID, message)
		return "", nil
	case protocol.FolderTreeGet, protocol.FolderContentsGet, protocol.FolderStatsGet, protocol.FolderCreate, protocol.FolderRename, protocol.FolderDelete, protocol.FolderCopy, protocol.FolderMove, protocol.BatchCopy, protocol.BatchMove, protocol.BatchDelete:
		if s.coordinator.ResolveRPC(message.TaskID, message) {
			return "", nil
		}
		return "", nil
	default:
		return "", fmtError("unsupported message type")
	}
}

func (s *Server) handleWorkerCookieGet(workerID string, msg protocol.Message) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var req protocol.CookieRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}
	platform := req.Platform
	if platform == "" {
		platform = "youtube"
	}

	logging.Event("INFO", fmt.Sprintf("[RPC ROUTE] Chuyển tiếp yêu cầu [cookie.get:%s] (Download -> Storage)", platform), map[string]any{"workerId": workerID, "taskId": msg.TaskID})

	result, err := s.coordinator.GetCookieContent(ctx, platform)
	resp := protocol.Message{
		Type:   protocol.CookieGet,
		TaskID: msg.TaskID,
	}
	if err != nil {
		resp.Result, _ = json.Marshal(protocol.CookieGetResult{
			Platform: platform,
			Exists:   false,
		})
	} else {
		resp.Result, _ = json.Marshal(result)
	}

	logging.Event("INFO", fmt.Sprintf("[RPC ROUTE] Trả kết quả [cookie.get:%s] về cho Download Worker", platform), map[string]any{"workerId": workerID, "taskId": msg.TaskID, "exists": err == nil && result.Exists})

	if registered, ok := s.coordinator.GetWorker(workerID); ok {
		_ = registered.Sender.Send(resp)
	}
}

func (s *Server) handleWorkerCookieSave(workerID string, msg protocol.Message) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	var req protocol.CookieRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}
	platform := strings.TrimSpace(req.Platform)
	cookies := strings.TrimSpace(req.Cookies)
	if platform != "" && cookies != "" {
		logging.Event("INFO", fmt.Sprintf("[RPC ROUTE] Chuyển tiếp yêu cầu [cookie.save:%s] (Download -> Storage)", platform), map[string]any{"workerId": workerID, "taskId": msg.TaskID})
		res, err := s.coordinator.SaveCookies(ctx, platform, cookies)
		if msg.TaskID != "" {
			resp := protocol.Message{
				Type:   protocol.CookieSave,
				TaskID: msg.TaskID,
			}
			if err != nil {
				resp.Error = &protocol.ErrorPayload{
					Code:    "COOKIE_SAVE_FAILED",
					Message: err.Error(),
				}
			} else {
				resp.Result, _ = json.Marshal(res)
			}
			if registered, ok := s.coordinator.GetWorker(workerID); ok {
				_ = registered.Sender.Send(resp)
			}
		}
	}
}

func (s *Server) handleWorkerSessionGet(workerID string, msg protocol.Message) {
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()

	var req protocol.SessionRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}
	platform := req.Platform
	if platform == "" {
		platform = "telegram"
	}

	logging.Event("INFO", fmt.Sprintf("[RPC ROUTE] Chuyển tiếp yêu cầu [session.get:%s] (Download -> Storage)", platform), map[string]any{"workerId": workerID, "taskId": msg.TaskID})

	result, err := s.coordinator.GetSessionContent(ctx, platform)
	resp := protocol.Message{
		Type:   protocol.SessionGet,
		TaskID: msg.TaskID,
	}
	if err != nil {
		resp.Result, _ = json.Marshal(protocol.SessionGetResult{
			Platform: platform,
			Exists:   false,
		})
	} else {
		resp.Result, _ = json.Marshal(result)
	}

	logging.Event("INFO", fmt.Sprintf("[RPC ROUTE] Trả kết quả [session.get:%s] về cho Download Worker", platform), map[string]any{"workerId": workerID, "taskId": msg.TaskID, "exists": err == nil && result.Exists})

	if registered, ok := s.coordinator.GetWorker(workerID); ok {
		_ = registered.Sender.Send(resp)
	}
}

func (s *Server) handleWorkerSessionSave(workerID string, msg protocol.Message) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	var req protocol.SessionRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}
	platform := strings.TrimSpace(req.Platform)
	sessionStr := strings.TrimSpace(req.Session)
	if platform != "" && sessionStr != "" {
		logging.Event("INFO", fmt.Sprintf("[RPC ROUTE] Chuyển tiếp yêu cầu [session.save:%s] (Download -> Storage)", platform), map[string]any{"workerId": workerID, "taskId": msg.TaskID})
		res, err := s.coordinator.SaveSession(ctx, platform, sessionStr)
		if msg.TaskID != "" {
			resp := protocol.Message{
				Type:   protocol.SessionSave,
				TaskID: msg.TaskID,
			}
			if err != nil {
				resp.Error = &protocol.ErrorPayload{
					Code:    "SESSION_SAVE_FAILED",
					Message: err.Error(),
				}
			} else {
				resp.Result, _ = json.Marshal(res)
			}
			if registered, ok := s.coordinator.GetWorker(workerID); ok {
				_ = registered.Sender.Send(resp)
			}
		}
	}
}

func (s *Server) RunHeartbeatMonitor(ctx context.Context) {
	ticker := time.NewTicker(s.config.HeartbeatCheckInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			s.coordinator.RequeueStaleWorkers(s.config.HeartbeatTimeout)
		}
	}
}
func fmtError(message string) error { return &protocolError{message: message} }

type protocolError struct{ message string }

func (e *protocolError) Error() string { return e.message }
func (s *Server) LogStartup() {
	logging.Event("INFO", "coordinator worker websocket ready", map[string]any{"path": s.config.WorkerWebSocketPath})
}
