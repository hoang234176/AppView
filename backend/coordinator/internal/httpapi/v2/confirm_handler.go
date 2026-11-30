package v2

import (
	"encoding/json"
	"net/http"
	"strings"

	"appview/coordinator/internal/service"
)

type ConfirmHandler struct {
	coordinator *service.Coordinator
}

type confirmRequest struct {
	DownloadURL  string `json:"downloadUrl"`
	Source       string `json:"source"`
	DriveID      string `json:"driveId"`
	Destination  string `json:"destination"`
	FileName     string `json:"fileName,omitempty"`
	ArchiveType  string `json:"archiveType,omitempty"`
	Items        []any  `json:"items,omitempty"`
	Password     string `json:"password,omitempty"`
	AutoOptimize bool   `json:"autoOptimize,omitempty"`
}

// NewConfirmHandler creates a new v2 confirm handler instance without ticket dependencies.
func NewConfirmHandler(coordinator *service.Coordinator) *ConfirmHandler {
	return &ConfirmHandler{
		coordinator: coordinator,
	}
}

// parseConfirmRequest reads and validates the incoming confirm request payload.
func parseConfirmRequest(r *http.Request) (confirmRequest, error) {
	defer r.Body.Close()
	var body confirmRequest
	if err := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 8192)).Decode(&body); err != nil {
		return confirmRequest{}, err
	}
	return body, nil
}

// HandleConfirm handles POST /api/v2/download/confirm.
func (h *ConfirmHandler) HandleConfirm(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		WriteError(w, http.StatusMethodNotAllowed, "Method not allowed", "METHOD_NOT_ALLOWED")
		return
	}

	body, err := parseConfirmRequest(r)
	if err != nil {
		WriteError(w, http.StatusBadRequest, "Invalid JSON request payload.", "INVALID_PAYLOAD")
		return
	}

	downloadURL := strings.TrimSpace(body.DownloadURL)
	if downloadURL == "" {
		WriteError(w, http.StatusBadRequest, "Direct download URL is required.", "MISSING_DOWNLOAD_URL")
		return
	}

	targetFilename := strings.TrimSpace(body.FileName)
	if targetFilename == "" {
		targetFilename = "archive.zip"
	}

	source := strings.TrimSpace(body.Source)
	if source == "" {
		source = "archive"
	}

	archiveType := strings.TrimSpace(body.ArchiveType)
	if archiveType == "" {
		archiveType = "zip"
	}

	job, err := h.coordinator.ConfirmDownloadV2(
		r.Context(),
		service.DownloadV2Ticket{
			Source:      source,
			DownloadURL: downloadURL,
			Filename:    targetFilename,
			ArchiveType: archiveType,
			Items:       body.Items,
		},
		body.DriveID,
		body.Destination,
		body.Password,
	)
	if err != nil {
		WriteError(w, http.StatusInternalServerError, err.Error(), "DISPATCH_FAILED")
		return
	}

	WriteSuccess(w, http.StatusAccepted, "Download task confirmed and dispatched successfully.", job)
}
