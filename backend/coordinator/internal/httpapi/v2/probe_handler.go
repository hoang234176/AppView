package v2

import (
	"encoding/json"
	"net/http"
	"strings"

	"appview/coordinator/internal/service"
)

type ProbeHandler struct {
	coordinator *service.Coordinator
}

type probeRequest struct {
	URL  string `json:"url"`
	Type string `json:"type,omitempty"`
}

type probeResponse struct {
	Source      string `json:"source"`
	DownloadURL string `json:"downloadUrl"`
	Filename    string `json:"filename"`
	FileName    string `json:"fileName"`
	Extension   string `json:"extension"`
	SizeBytes   int64  `json:"sizeBytes"`
	ArchiveType string `json:"archiveType"`
	PartsCount  int    `json:"partsCount"`
	Items       []any  `json:"items,omitempty"`
}

type errorResponse struct {
	Error string `json:"error"`
	Code  string `json:"code,omitempty"`
}

// NewProbeHandler creates a new v2 probe handler instance without ticket dependencies.
func NewProbeHandler(coordinator *service.Coordinator) *ProbeHandler {
	return &ProbeHandler{
		coordinator: coordinator,
	}
}

// writeJSON writes a standardized JSON response.
func writeJSON(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(value)
}

// parseProbeRequest reads and validates the incoming probe request payload.
func parseProbeRequest(r *http.Request) (string, error) {
	defer r.Body.Close()
	var body probeRequest
	if err := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 8192)).Decode(&body); err != nil {
		return "", err
	}
	trimmed := strings.TrimSpace(body.URL)
	return trimmed, nil
}

// HandleProbe handles POST /api/v2/download/probe.
func (h *ProbeHandler) HandleProbe(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		WriteError(w, http.StatusMethodNotAllowed, "Method not allowed", "METHOD_NOT_ALLOWED")
		return
	}

	rawURL, err := parseProbeRequest(r)
	if err != nil || rawURL == "" {
		WriteError(w, http.StatusBadRequest, "Please provide a valid download URL.", "INVALID_URL")
		return
	}

	result, failure := h.coordinator.ProbeDownloadV2(r.Context(), rawURL)
	if failure != nil {
		WriteError(w, http.StatusBadRequest, failure.Message, failure.Code)
		return
	}

	// Stateless: return resolved download info directly to the client
	WriteSuccess(w, http.StatusOK, "Download link probed successfully.", probeResponse{
		Source:      result.Source,
		DownloadURL: result.DownloadURL,
		Filename:    result.Filename,
		FileName:    result.Filename,
		Extension:   result.Extension,
		SizeBytes:   result.SizeBytes,
		ArchiveType: result.ArchiveType,
		PartsCount:  result.PartsCount,
		Items:       result.Items,
	})
}
