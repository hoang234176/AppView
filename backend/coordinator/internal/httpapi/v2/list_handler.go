package v2

import (
	"net/http"

	"appview/coordinator/internal/downloadjob"
	"appview/coordinator/internal/service"
)

type ListHandler struct {
	coordinator *service.Coordinator
}

// NewListHandler creates a new v2 list handler instance.
func NewListHandler(coordinator *service.Coordinator) *ListHandler {
	return &ListHandler{
		coordinator: coordinator,
	}
}

// HandleList handles GET /api/v2/download.
func (h *ListHandler) HandleList(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		WriteError(w, http.StatusMethodNotAllowed, "Method not allowed", "METHOD_NOT_ALLOWED")
		return
	}

	jobs := h.coordinator.ListDownloads()
	if jobs == nil {
		jobs = []downloadjob.Job{}
	}

	WriteSuccess(w, http.StatusOK, "Download jobs retrieved successfully.", jobs)
}

// HandleGet handles GET /api/v2/download/{id}.
func (h *ListHandler) HandleGet(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		WriteError(w, http.StatusMethodNotAllowed, "Method not allowed", "METHOD_NOT_ALLOWED")
		return
	}

	jobID := r.PathValue("id")
	job, ok := h.coordinator.GetDownload(jobID)
	if !ok {
		WriteError(w, http.StatusNotFound, "Download job not found.", "NOT_FOUND")
		return
	}

	WriteSuccess(w, http.StatusOK, "Download job retrieved successfully.", job)
}

