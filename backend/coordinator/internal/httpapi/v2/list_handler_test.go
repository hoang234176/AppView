package v2

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"appview/coordinator/internal/downloadjob"
	"appview/coordinator/internal/scheduler"
	"appview/coordinator/internal/service"
	"appview/coordinator/internal/task"
	"appview/coordinator/internal/worker"
)

func TestListHandler_HandleList(t *testing.T) {
	workers := worker.NewRegistry()
	tasks := task.NewRegistry()
	coordinator := service.New(workers, tasks, scheduler.New(), 2)
	handler := NewListHandler(coordinator)

	req := httptest.NewRequest(http.MethodGet, "/api/v2/download", nil)
	w := httptest.NewRecorder()

	handler.HandleList(w, req)

	if w.Code != http.StatusOK {
		t.Fatalf("expected status 200, got %d", w.Code)
	}

	var resp ApiResponse[[]downloadjob.Job]
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to parse JSON response: %v", err)
	}

	if resp.Status != "success" {
		t.Fatalf("expected status success, got %s", resp.Status)
	}

	if resp.Data == nil {
		t.Fatalf("expected data array, got nil")
	}
}

func TestListHandler_HandleGet(t *testing.T) {
	workers := worker.NewRegistry()
	tasks := task.NewRegistry()
	coordinator := service.New(workers, tasks, scheduler.New(), 2)
	handler := NewListHandler(coordinator)

	// Test 404
	req := httptest.NewRequest(http.MethodGet, "/api/v2/download/nonexistent", nil)
	req.SetPathValue("id", "nonexistent")
	w := httptest.NewRecorder()

	handler.HandleGet(w, req)

	if w.Code != http.StatusNotFound {
		t.Fatalf("expected status 404, got %d", w.Code)
	}

	var resp ApiResponse[any]
	if err := json.Unmarshal(w.Body.Bytes(), &resp); err != nil {
		t.Fatalf("failed to parse JSON response: %v", err)
	}
	if resp.Status != "error" {
		t.Fatalf("expected status error, got %s", resp.Status)
	}
	if resp.Code != "NOT_FOUND" {
		t.Fatalf("expected code NOT_FOUND, got %s", resp.Code)
	}
}
