package httpapi

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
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
		if strings.Contains(strings.ToLower(err.Error()), "unavailable") {
			writeJSON(writer, http.StatusServiceUnavailable, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(writer, http.StatusInternalServerError, map[string]string{"error": err.Error()})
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

	query := request.URL.Query()
	drive := strings.TrimSpace(query.Get("drive"))
	path := strings.TrimSpace(query.Get("path"))

	parseInt := func(val string, def int) int {
		if val == "" {
			return def
		}
		if num, err := strconv.Atoi(val); err == nil {
			return num
		}
		return def
	}

	req := protocol.FolderContentsRequestPayload{
		Drive:        drive,
		Path:         path,
		Page:         parseInt(query.Get("page"), 1),
		Limit:        parseInt(query.Get("limit"), 0),
		FolderLimit:  parseInt(query.Get("folder_limit"), 0),
		PictureLimit: parseInt(query.Get("picture_limit"), 0),
		VideoLimit:   parseInt(query.Get("video_limit"), 0),
		FolderPage:   parseInt(query.Get("folder_page"), 1),
		PicturePage:  parseInt(query.Get("picture_page"), 1),
		VideoPage:    parseInt(query.Get("video_page"), 1),
	}

	ctx, cancel := context.WithTimeout(request.Context(), 15*time.Second)
	defer cancel()

	contents, err := h.coordinator.GetFolderContents(ctx, req)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "unavailable") {
			writeJSON(writer, http.StatusServiceUnavailable, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(writer, http.StatusInternalServerError, map[string]string{"error": err.Error()})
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
	drive := strings.TrimSpace(query.Get("drive"))
	path := strings.TrimSpace(query.Get("path"))

	req := protocol.FolderStatsRequestPayload{
		Drive: drive,
		Path:  path,
	}

	ctx, cancel := context.WithTimeout(request.Context(), 15*time.Second)
	defer cancel()

	stats, err := h.coordinator.GetFolderStats(ctx, req)
	if err != nil {
		if strings.Contains(strings.ToLower(err.Error()), "unavailable") {
			writeJSON(writer, http.StatusServiceUnavailable, map[string]string{"error": err.Error()})
			return
		}
		writeJSON(writer, http.StatusInternalServerError, map[string]string{"error": err.Error()})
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
		errStr := err.Error()
		if strings.Contains(strings.ToLower(errStr), "unavailable") {
			writeJSON(writer, http.StatusServiceUnavailable, map[string]string{"error": errStr})
			return
		}
		if strings.Contains(errStr, "FOLDER_ALREADY_EXISTS") || strings.Contains(errStr, "already exists") || strings.Contains(errStr, "file exists") {
			writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Folder already exists"})
			return
		}
		if strings.Contains(errStr, "INVALID_FOLDER_NAME") {
			writeJSON(writer, http.StatusBadRequest, map[string]string{"error": errStr})
			return
		}
		writeJSON(writer, http.StatusInternalServerError, map[string]string{"error": errStr})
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
		errStr := err.Error()
		if strings.Contains(strings.ToLower(errStr), "unavailable") {
			writeJSON(writer, http.StatusServiceUnavailable, map[string]string{"error": errStr})
			return
		}
		if strings.Contains(errStr, "FOLDER_ALREADY_EXISTS") || strings.Contains(errStr, "already exists") || strings.Contains(errStr, "file exists") {
			writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Folder already exists"})
			return
		}
		if strings.Contains(errStr, "INVALID_FOLDER_NAME") {
			writeJSON(writer, http.StatusBadRequest, map[string]string{"error": errStr})
			return
		}
		if strings.Contains(errStr, "FOLDER_NOT_FOUND") || strings.Contains(errStr, "not exist") {
			writeJSON(writer, http.StatusNotFound, map[string]string{"error": "Folder not found"})
			return
		}
		writeJSON(writer, http.StatusInternalServerError, map[string]string{"error": errStr})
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
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Cannot delete root drive folder"})
		return
	}

	ctx, cancel := context.WithTimeout(request.Context(), 10*time.Second)
	defer cancel()

	res, err := h.coordinator.DeleteFolder(ctx, req)
	if err != nil {
		errStr := err.Error()
		if strings.Contains(strings.ToLower(errStr), "unavailable") {
			writeJSON(writer, http.StatusServiceUnavailable, map[string]string{"error": errStr})
			return
		}
		if strings.Contains(errStr, "PERMISSION_DENIED") || strings.Contains(errStr, "permission") {
			writeJSON(writer, http.StatusForbidden, map[string]string{"error": "Permission denied"})
			return
		}
		if strings.Contains(errStr, "FOLDER_NOT_FOUND") || strings.Contains(errStr, "ITEM_NOT_FOUND") || strings.Contains(errStr, "not exist") {
			writeJSON(writer, http.StatusNotFound, map[string]string{"error": "Item not found"})
			return
		}
		writeJSON(writer, http.StatusInternalServerError, map[string]string{"error": errStr})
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

	var req protocol.FolderCopyRequestPayload
	if err := json.NewDecoder(request.Body).Decode(&req); err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "invalid request payload"})
		return
	}

	req.SrcPath = strings.TrimSpace(req.SrcPath)
	if req.SrcPath == "" || req.SrcPath == "/" || req.SrcPath == "." {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "src_path cannot be empty or root"})
		return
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

	// Unlimited timeout for copy operations to support large files/folders (> 20GB)
	ctx := request.Context()

	res, err := h.coordinator.CopyFolder(ctx, req)
	if err != nil {
		errStr := err.Error()
		if strings.Contains(strings.ToLower(errStr), "unavailable") {
			writeJSON(writer, http.StatusServiceUnavailable, map[string]string{"error": errStr})
			return
		}
		if strings.Contains(errStr, "CIRCULAR_COPY") {
			writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Cannot copy a folder into itself or its subfolder"})
			return
		}
		if strings.Contains(errStr, "CANNOT_REPLACE_SELF") {
			writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Cannot replace an item with itself in the same location"})
			return
		}
		if strings.Contains(errStr, "CANNOT_MERGE_SELF") {
			writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Cannot merge an item with itself in the same location"})
			return
		}
		if strings.Contains(errStr, "SOURCE_NOT_FOUND") || strings.Contains(errStr, "not found") {
			writeJSON(writer, http.StatusNotFound, map[string]string{"error": "Source item not found"})
			return
		}
		writeJSON(writer, http.StatusInternalServerError, map[string]string{"error": errStr})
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

	var req protocol.BatchCopyRequestPayload
	if err := json.NewDecoder(request.Body).Decode(&req); err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "invalid request payload"})
		return
	}

	if len(req.Items) == 0 {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "items cannot be empty"})
		return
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
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "no valid items to copy"})
		return
	}
	req.Items = validItems

	ctx := request.Context()
	res, err := h.coordinator.CopyBatch(ctx, req)
	if err != nil {
		errStr := err.Error()
		if strings.Contains(strings.ToLower(errStr), "unavailable") {
			writeJSON(writer, http.StatusServiceUnavailable, map[string]string{"error": errStr})
			return
		}
		if strings.Contains(errStr, "CIRCULAR_COPY") {
			writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Cannot copy a folder into itself or its subfolder"})
			return
		}
		writeJSON(writer, http.StatusInternalServerError, map[string]string{"error": errStr})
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

	var req protocol.FolderMoveRequestPayload
	if err := json.NewDecoder(request.Body).Decode(&req); err != nil {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "invalid request payload"})
		return
	}

	req.SrcPath = strings.TrimSpace(req.SrcPath)
	if req.SrcPath == "" || req.SrcPath == "/" || req.SrcPath == "." {
		writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "src_path cannot be empty or root"})
		return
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

	// Unlimited timeout for move operations (may include cross-drive copy of large items)
	ctx := request.Context()

	res, err := h.coordinator.MoveFolder(ctx, req)
	if err != nil {
		errStr := err.Error()
		if strings.Contains(strings.ToLower(errStr), "unavailable") {
			writeJSON(writer, http.StatusServiceUnavailable, map[string]string{"error": errStr})
			return
		}
		if strings.Contains(errStr, "CIRCULAR_MOVE") {
			writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Cannot move a folder into itself or its subfolder"})
			return
		}
		if strings.Contains(errStr, "SAME_LOCATION") {
			writeJSON(writer, http.StatusBadRequest, map[string]string{"error": "Source and destination are the same"})
			return
		}
		if strings.Contains(errStr, "SOURCE_NOT_FOUND") || strings.Contains(errStr, "not found") {
			writeJSON(writer, http.StatusNotFound, map[string]string{"error": "Source item not found"})
			return
		}
		writeJSON(writer, http.StatusInternalServerError, map[string]string{"error": errStr})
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
