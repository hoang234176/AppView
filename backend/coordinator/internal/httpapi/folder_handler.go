package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"appview/coordinator/internal/protocol"
	"appview/coordinator/internal/service"
)

type FolderHandler struct {
	coordinator *service.Coordinator
}

func NewFolderHandler(coordinator *service.Coordinator) *FolderHandler {
	return &FolderHandler{coordinator: coordinator}
}

// ---------------------------------------------------------------------------
// Pure Helpers: Request Parsers & Error Mapping (Rule 16 Decomposition)
// ---------------------------------------------------------------------------

func parseQueryInt(query url.Values, key string, def int) int {
	val := query.Get(key)
	if val == "" {
		return def
	}
	if num, err := strconv.Atoi(val); err == nil {
		return num
	}
	return def
}

func parseFolderContentsRequest(request *http.Request) protocol.FolderContentsRequestPayload {
	query := request.URL.Query()
	return protocol.FolderContentsRequestPayload{
		Drive:        strings.TrimSpace(query.Get("drive")),
		Path:         strings.TrimSpace(query.Get("path")),
		Page:         parseQueryInt(query, "page", 1),
		Limit:        parseQueryInt(query, "limit", 0),
		FolderLimit:  parseQueryInt(query, "folder_limit", 0),
		PictureLimit: parseQueryInt(query, "picture_limit", 0),
		VideoLimit:   parseQueryInt(query, "video_limit", 0),
		FolderPage:   parseQueryInt(query, "folder_page", 1),
		PicturePage:  parseQueryInt(query, "picture_page", 1),
		VideoPage:    parseQueryInt(query, "video_page", 1),
	}
}

func mapFolderServiceError(err error) (int, string) {
	if err == nil {
		return http.StatusOK, ""
	}
	errStr := err.Error()
	lower := strings.ToLower(errStr)

	if strings.Contains(lower, "unavailable") {
		return http.StatusServiceUnavailable, errStr
	}
	if strings.Contains(errStr, "PERMISSION_DENIED") || strings.Contains(lower, "permission") {
		return http.StatusForbidden, "Permission denied"
	}
	if strings.Contains(errStr, "FOLDER_NOT_FOUND") || strings.Contains(errStr, "ITEM_NOT_FOUND") || strings.Contains(errStr, "SOURCE_NOT_FOUND") || strings.Contains(lower, "not found") || strings.Contains(lower, "not exist") {
		return http.StatusNotFound, "Item not found"
	}
	if strings.Contains(errStr, "FOLDER_ALREADY_EXISTS") || strings.Contains(lower, "already exists") || strings.Contains(lower, "file exists") {
		return http.StatusBadRequest, "Folder already exists"
	}
	if strings.Contains(errStr, "INVALID_FOLDER_NAME") {
		return http.StatusBadRequest, errStr
	}
	if strings.Contains(errStr, "CIRCULAR_COPY") || strings.Contains(errStr, "CIRCULAR_MOVE") {
		return http.StatusBadRequest, "Cannot copy a folder into itself or its subfolder"
	}
	if strings.Contains(errStr, "CANNOT_REPLACE_SELF") {
		return http.StatusBadRequest, "Cannot replace an item with itself in the same location"
	}
	if strings.Contains(errStr, "CANNOT_MERGE_SELF") {
		return http.StatusBadRequest, "Cannot merge an item with itself in the same location"
	}
	if strings.Contains(errStr, "SAME_LOCATION") {
		return http.StatusBadRequest, "Source and destination are the same"
	}

	return http.StatusInternalServerError, errStr
}

func parseItemDeleteRequest(request *http.Request, defaultType string) (protocol.FolderDeleteRequestPayload, error) {
	var req protocol.FolderDeleteRequestPayload
	query := request.URL.Query()
	req.Drive = strings.TrimSpace(query.Get("drive"))
	req.Path = strings.TrimSpace(query.Get("path"))
	req.Type = strings.TrimSpace(query.Get("type"))

	if request.Body != nil && request.ContentLength > 0 {
		var bodyReq protocol.FolderDeleteRequestPayload
		if err := json.NewDecoder(request.Body).Decode(&bodyReq); err == nil {
			if bodyReq.Drive != "" {
				req.Drive = strings.TrimSpace(bodyReq.Drive)
			}
			if bodyReq.Path != "" {
				req.Path = strings.TrimSpace(bodyReq.Path)
			}
			if bodyReq.Type != "" {
				req.Type = strings.TrimSpace(bodyReq.Type)
			}
		}
	}

	if req.Drive == "" {
		req.Drive = "HDD"
	}
	if req.Type == "" {
		req.Type = defaultType
	}
	req.Path = strings.TrimSpace(req.Path)
	if req.Path == "" || req.Path == "/" || req.Path == "." {
		return req, fmt.Errorf("Cannot delete root drive folder")
	}

	return req, nil
}

func parseItemCopyRequest(request *http.Request, defaultType string) (protocol.FolderCopyRequestPayload, error) {
	var req protocol.FolderCopyRequestPayload
	if err := json.NewDecoder(request.Body).Decode(&req); err != nil {
		return req, fmt.Errorf("invalid request payload")
	}

	req.SrcPath = strings.TrimSpace(req.SrcPath)
	if req.SrcPath == "" || req.SrcPath == "/" || req.SrcPath == "." {
		return req, fmt.Errorf("src_path cannot be empty or root")
	}
	if req.SrcDrive == "" {
		req.SrcDrive = "HDD"
	}
	if req.DestDrive == "" {
		req.DestDrive = req.SrcDrive
	}
	req.DestPath = strings.TrimSpace(req.DestPath)

	if req.Type == "" || defaultType != "folder" {
		req.Type = defaultType
	}

	return req, nil
}

func parseBatchCopyRequest(request *http.Request) (protocol.BatchCopyRequestPayload, error) {
	var req protocol.BatchCopyRequestPayload
	if err := json.NewDecoder(request.Body).Decode(&req); err != nil {
		return req, fmt.Errorf("invalid request payload")
	}

	if len(req.Items) == 0 {
		return req, fmt.Errorf("items cannot be empty")
	}

	if req.SrcDrive == "" {
		req.SrcDrive = "HDD"
	}
	if req.DestDrive == "" {
		req.DestDrive = req.SrcDrive
	}
	req.DestPath = strings.TrimSpace(req.DestPath)

	validItems := make([]protocol.BatchCopyItem, 0, len(req.Items))
	for _, item := range req.Items {
		item.Path = strings.TrimSpace(item.Path)
		if item.Path == "" || item.Path == "/" || item.Path == "." {
			continue
		}
		if item.Type == "" {
			item.Type = "folder"
		}
		validItems = append(validItems, item)
	}

	if len(validItems) == 0 {
		return req, fmt.Errorf("no valid items to copy")
	}
	req.Items = validItems

	return req, nil
}

func parseBatchDeleteRequest(request *http.Request) (protocol.BatchDeleteRequestPayload, error) {
	var req protocol.BatchDeleteRequestPayload
	if err := json.NewDecoder(request.Body).Decode(&req); err != nil {
		return req, fmt.Errorf("invalid request payload")
	}

	if len(req.Items) == 0 {
		return req, fmt.Errorf("items cannot be empty")
	}

	if req.Drive == "" {
		req.Drive = "HDD"
	}

	validItems := make([]protocol.BatchDeleteItem, 0, len(req.Items))
	for _, item := range req.Items {
		item.Path = strings.TrimSpace(item.Path)
		if item.Path == "" || item.Path == "/" || item.Path == "." {
			continue
		}
		if item.Type == "" {
			item.Type = "folder"
		}
		validItems = append(validItems, item)
	}

	if len(validItems) == 0 {
		return req, fmt.Errorf("no valid items to delete")
	}
	req.Items = validItems

	return req, nil
}

func parseBatchMoveRequest(request *http.Request) (protocol.BatchMoveRequestPayload, error) {
	var req protocol.BatchMoveRequestPayload
	if err := json.NewDecoder(request.Body).Decode(&req); err != nil {
		return req, fmt.Errorf("invalid request payload")
	}

	if len(req.Items) == 0 {
		return req, fmt.Errorf("items cannot be empty")
	}

	if req.SrcDrive == "" {
		req.SrcDrive = "HDD"
	}
	if req.DestDrive == "" {
		req.DestDrive = req.SrcDrive
	}
	req.DestFolder = strings.TrimSpace(req.DestFolder)

	validItems := make([]protocol.BatchMoveItem, 0, len(req.Items))
	for _, item := range req.Items {
		item.Path = strings.TrimSpace(item.Path)
		if item.Path == "" || item.Path == "/" || item.Path == "." {
			continue
		}
		if item.Type == "" {
			item.Type = "folder"
		}
		validItems = append(validItems, item)
	}

	if len(validItems) == 0 {
		return req, fmt.Errorf("no valid items to move")
	}
	req.Items = validItems

	return req, nil
}

func parseItemMoveRequest(request *http.Request, defaultType string) (protocol.FolderMoveRequestPayload, error) {
	var req protocol.FolderMoveRequestPayload
	if err := json.NewDecoder(request.Body).Decode(&req); err != nil {
		return req, fmt.Errorf("invalid request payload")
	}

	req.SrcPath = strings.TrimSpace(req.SrcPath)
	if req.SrcPath == "" || req.SrcPath == "/" || req.SrcPath == "." {
		return req, fmt.Errorf("src_path cannot be empty or root")
	}
	if req.SrcDrive == "" {
		req.SrcDrive = "HDD"
	}
	if req.DestDrive == "" {
		req.DestDrive = req.SrcDrive
	}
	req.DestPath = strings.TrimSpace(req.DestPath)

	if req.Type == "" || defaultType != "folder" {
		req.Type = defaultType
	}

	return req, nil
}

// ---------------------------------------------------------------------------
// HTTP Handlers (Decomposed & Extensible)
// ---------------------------------------------------------------------------

func (h *FolderHandler) GetTreeFolder(writer http.ResponseWriter, request *http.Request) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	drive := strings.TrimSpace(request.URL.Query().Get("drive"))
	ctx, cancel := context.WithTimeout(request.Context(), 10*time.Second)
	defer cancel()

	tree, err := h.coordinator.GetFolderTree(ctx, drive)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"message": "Success",
		"data":    tree,
	})
}

func (h *FolderHandler) GetFolder(writer http.ResponseWriter, request *http.Request) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	req := parseFolderContentsRequest(request)
	ctx, cancel := context.WithTimeout(request.Context(), 15*time.Second)
	defer cancel()

	contents, err := h.coordinator.GetFolderContents(ctx, req)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"message": "Success",
		"data":    contents,
	})
}

func (h *FolderHandler) GetFolderStats(writer http.ResponseWriter, request *http.Request) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	query := request.URL.Query()
	req := protocol.FolderStatsRequestPayload{
		Drive: strings.TrimSpace(query.Get("drive")),
		Path:  strings.TrimSpace(query.Get("path")),
	}

	ctx, cancel := context.WithTimeout(request.Context(), 15*time.Second)
	defer cancel()

	stats, err := h.coordinator.GetFolderStats(ctx, req)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"message": "Success",
		"data":    stats,
	})
}

func (h *FolderHandler) CreateFolder(writer http.ResponseWriter, request *http.Request) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	if request.Method != http.MethodPost {
		writeJSON(writer, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	var req protocol.FolderCreateRequestPayload
	if err := json.NewDecoder(request.Body).Decode(&req); err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "invalid request payload"})
		return
	}

	req.Name = strings.TrimSpace(req.Name)
	if req.Name == "" {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Folder name cannot be empty"})
		return
	}

	ctx, cancel := context.WithTimeout(request.Context(), 8*time.Second)
	defer cancel()

	res, err := h.coordinator.CreateFolder(ctx, req)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	writeJSON(writer, http.StatusCreated, res)
}

func (h *FolderHandler) RenameFolder(writer http.ResponseWriter, request *http.Request) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	if request.Method != http.MethodPatch && request.Method != http.MethodPost {
		writeJSON(writer, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	var req protocol.FolderRenameRequestPayload
	if err := json.NewDecoder(request.Body).Decode(&req); err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "invalid request payload"})
		return
	}

	req.NewName = strings.TrimSpace(req.NewName)
	if req.NewName == "" {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Folder name cannot be empty"})
		return
	}

	req.Path = strings.TrimSpace(req.Path)
	if req.Path == "" || req.Path == "/" || req.Path == "." {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Cannot rename root drive folder"})
		return
	}

	ctx, cancel := context.WithTimeout(request.Context(), 8*time.Second)
	defer cancel()

	res, err := h.coordinator.RenameFolder(ctx, req)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	writeJSON(writer, http.StatusOK, res)
}

func (h *FolderHandler) DeleteFolder(writer http.ResponseWriter, request *http.Request) {
	h.deleteItem(writer, request, "folder")
}

func (h *FolderHandler) DeletePicture(writer http.ResponseWriter, request *http.Request) {
	h.deleteItem(writer, request, "picture")
}

func (h *FolderHandler) DeleteVideo(writer http.ResponseWriter, request *http.Request) {
	h.deleteItem(writer, request, "video")
}

func (h *FolderHandler) deleteItem(writer http.ResponseWriter, request *http.Request, defaultType string) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	if request.Method != http.MethodDelete && request.Method != http.MethodPost {
		writeJSON(writer, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	req, err := parseItemDeleteRequest(request, defaultType)
	if err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(request.Context(), 10*time.Second)
	defer cancel()

	res, err := h.coordinator.DeleteFolder(ctx, req)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	msg := "Item deleted successfully"
	if req.Type == "folder" {
		msg = "Folder deleted successfully"
	} else if req.Type == "picture" {
		msg = "Picture deleted successfully"
	} else if req.Type == "video" {
		msg = "Video deleted successfully"
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"message": msg,
		"data":    res,
	})
}

func (h *FolderHandler) CopyFolder(writer http.ResponseWriter, request *http.Request) {
	h.copyItem(writer, request, "folder")
}

func (h *FolderHandler) CopyPicture(writer http.ResponseWriter, request *http.Request) {
	h.copyItem(writer, request, "picture")
}

func (h *FolderHandler) CopyVideo(writer http.ResponseWriter, request *http.Request) {
	h.copyItem(writer, request, "video")
}

func (h *FolderHandler) copyItem(writer http.ResponseWriter, request *http.Request, defaultType string) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	if request.Method != http.MethodPost {
		writeJSON(writer, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	req, err := parseItemCopyRequest(request, defaultType)
	if err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	// Unlimited timeout for copy operations to support large files/folders (> 20GB)
	ctx := request.Context()
	res, err := h.coordinator.CopyFolder(ctx, req)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	if res.Conflict {
		writeJSON(writer, http.StatusConflict, map[string]any{
			"status":        "conflict",
			"conflict":      true,
			"conflict_item": res.ConflictItem,
			"type":          req.Type,
			"message":       fmt.Sprintf("An item named '%s' already exists in destination", res.ConflictItem),
			"data":          res,
		})
		return
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"message": "Item copied successfully",
		"data":    res,
	})
}

func (h *FolderHandler) CopyBatch(writer http.ResponseWriter, request *http.Request) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	if request.Method != http.MethodPost {
		writeJSON(writer, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	req, err := parseBatchCopyRequest(request)
	if err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	ctx := request.Context()
	res, err := h.coordinator.CopyBatch(ctx, req)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	if res.Conflict {
		writeJSON(writer, http.StatusConflict, map[string]any{
			"status":        "conflict",
			"conflict":      true,
			"conflict_item": res.ConflictItem,
			"message":       fmt.Sprintf("An item named '%s' already exists in destination", res.ConflictItem),
			"data":          res,
		})
		return
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"message": "Items copied successfully",
		"data":    res,
	})
}

func (h *FolderHandler) BatchDelete(writer http.ResponseWriter, request *http.Request) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	if request.Method != http.MethodPost && request.Method != http.MethodDelete {
		writeJSON(writer, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	req, err := parseBatchDeleteRequest(request)
	if err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(request.Context(), 30*time.Second)
	defer cancel()

	res, err := h.coordinator.DeleteBatch(ctx, req)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"message": "Batch delete completed successfully",
		"data":    res,
	})
}

func (h *FolderHandler) BatchMove(writer http.ResponseWriter, request *http.Request) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	if request.Method != http.MethodPost {
		writeJSON(writer, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	req, err := parseBatchMoveRequest(request)
	if err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	ctx, cancel := context.WithTimeout(request.Context(), 30*time.Second)
	defer cancel()

	res, err := h.coordinator.MoveBatch(ctx, req)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	if res.Conflict {
		writeJSON(writer, http.StatusConflict, map[string]any{
			"status":        "conflict",
			"conflict":      true,
			"conflict_item": res.ConflictItem,
			"message":       fmt.Sprintf("An item named '%s' already exists in destination", res.ConflictItem),
			"data":          res,
		})
		return
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"message": "Items moved successfully",
		"data":    res,
	})
}

func (h *FolderHandler) MoveFolder(writer http.ResponseWriter, request *http.Request) {
	h.moveItem(writer, request, "folder")
}

func (h *FolderHandler) MovePicture(writer http.ResponseWriter, request *http.Request) {
	h.moveItem(writer, request, "picture")
}

func (h *FolderHandler) MoveVideo(writer http.ResponseWriter, request *http.Request) {
	h.moveItem(writer, request, "video")
}

func (h *FolderHandler) moveItem(writer http.ResponseWriter, request *http.Request, defaultType string) {
	defer func() {
		if r := recover(); r != nil {
			writeJSON(writer, http.StatusInternalServerError, map[string]string{
				"error": fmt.Sprintf("Internal server error: %v", r),
			})
		}
	}()

	if request.Method != http.MethodPost {
		writeJSON(writer, http.StatusMethodNotAllowed, map[string]string{"error": "method not allowed"})
		return
	}

	req, err := parseItemMoveRequest(request, defaultType)
	if err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": err.Error()})
		return
	}

	// Unlimited timeout for move operations (may include cross-drive copy of large items)
	ctx := request.Context()
	res, err := h.coordinator.MoveFolder(ctx, req)
	if err != nil {
		statusCode, errMsg := mapFolderServiceError(err)
		writeJSON(writer, statusCode, map[string]string{"error": errMsg})
		return
	}

	if res.Conflict {
		writeJSON(writer, http.StatusConflict, map[string]any{
			"status":        "conflict",
			"conflict":      true,
			"conflict_item": res.ConflictItem,
			"type":          req.Type,
			"message":       fmt.Sprintf("An item named '%s' already exists in destination", res.ConflictItem),
			"data":          res,
		})
		return
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"message": "Item moved successfully",
		"data":    res,
	})
}
