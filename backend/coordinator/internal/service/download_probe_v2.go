package service

import (
	"context"
	"encoding/json"
	"fmt"
	"net/url"
	"strings"
	"time"

	"appview/coordinator/internal/protocol"
	"appview/coordinator/internal/task"
)

// ProbeResultV2 holds the resolved metadata and sensitive transfer details
// obtained from Download Worker.
type ProbeResultV2 struct {
	OriginalURL string `json:"originalUrl"`
	DownloadURL string `json:"downloadUrl"`
	Filename    string `json:"filename"`
	Extension   string `json:"extension"`
	Source      string `json:"source"`
	ArchiveType string `json:"archiveType"`
	Items       []any  `json:"items,omitempty"`
	SizeBytes   int64  `json:"sizeBytes"`
	PartsCount  int    `json:"partsCount"`
}

// validateProbeURL verifies that the provided URL is a valid http/https URL.
func validateProbeURL(sourceURL string) error {
	trimmed := strings.TrimSpace(sourceURL)
	if trimmed == "" {
		return fmt.Errorf("URL cannot be empty")
	}
	parsed, err := url.Parse(trimmed)
	if err != nil || parsed.Hostname() == "" || parsed.User != nil || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return fmt.Errorf("invalid URL format or scheme")
	}
	return nil
}

// calculateProbeSize sums the sizes of all items if available.
func calculateProbeSize(items []any) int64 {
	var total int64
	for _, item := range items {
		itemMap, ok := item.(map[string]any)
		if !ok {
			continue
		}
		if sizeVal, exists := itemMap["size"]; exists {
			switch v := sizeVal.(type) {
			case float64:
				total += int64(v)
			case int64:
				total += v
			case int:
				total += int64(v)
			}
		}
	}
	return total
}

// parseProbeResult deserializes and normalizes the raw resolver payload into ProbeResultV2.
func parseProbeResult(raw []byte) (*ProbeResultV2, error) {
	var rawResult struct {
		OriginalURL string `json:"originalUrl"`
		DownloadURL string `json:"downloadUrl"`
		Filename    string `json:"filename"`
		Extension   string `json:"extension"`
		Source      string `json:"source"`
		ArchiveType string `json:"archiveType"`
		Items       []any  `json:"items"`
		SizeBytes   int64  `json:"sizeBytes"`
		Size        int64  `json:"size"`
	}
	if err := json.Unmarshal(raw, &rawResult); err != nil {
		return nil, fmt.Errorf("failed to parse resolve result: %w", err)
	}

	size := rawResult.SizeBytes
	if size == 0 {
		size = rawResult.Size
	}

	res := &ProbeResultV2{
		OriginalURL: rawResult.OriginalURL,
		DownloadURL: rawResult.DownloadURL,
		Filename:    rawResult.Filename,
		Extension:   rawResult.Extension,
		Source:      rawResult.Source,
		ArchiveType: rawResult.ArchiveType,
		Items:       rawResult.Items,
		SizeBytes:   size,
		PartsCount:  1,
	}

	if res.ArchiveType == "multipart" && len(rawResult.Items) > 0 {
		res.PartsCount = len(rawResult.Items)
		calculatedSize := calculateProbeSize(rawResult.Items)
		if calculatedSize > 0 {
			res.SizeBytes = calculatedSize
		}
	}

	return res, nil
}

// ProbeDownloadV2 resolves download metadata for a source URL via Download Worker
// without persisting a download job or dispatching Storage.
func (c *Coordinator) ProbeDownloadV2(ctx context.Context, sourceURL string) (*ProbeResultV2, *protocol.ErrorPayload) {
	if err := validateProbeURL(sourceURL); err != nil {
		return nil, &protocol.ErrorPayload{Code: "INVALID_URL", Message: "Invalid URL provided."}
	}

	ctx, cancel := context.WithTimeout(ctx, 60*time.Second)
	defer cancel()

	payloadJSON := mustJSON(map[string]string{"url": strings.TrimSpace(sourceURL)})
	created, err := c.createTask(string(protocol.ResolveDownload), payloadJSON, false, 1, nil)
	if err != nil {
		return nil, &protocol.ErrorPayload{Code: "PROBE_FAILED", Message: "Could not create probe task."}
	}

	defer func() {
		c.abandonedPreviews.Store(created.ID, struct{}{})
		if active, ok := c.tasks.ReleaseTransient(created.ID); ok {
			c.cancelPreviewWorker(active.AssignedWorkerID, active.ID)
		} else {
			c.abandonedPreviews.Delete(created.ID)
		}
	}()

	ticker := time.NewTicker(50 * time.Millisecond)
	defer ticker.Stop()

	for {
		current, ok := c.tasks.Get(created.ID)
		if !ok {
			return nil, &protocol.ErrorPayload{Code: "PROBE_FAILED", Message: "Task expired or was cancelled."}
		}

		if current.State == task.Completed {
			result, parseErr := parseProbeResult(current.Result)
			if parseErr != nil {
				return nil, &protocol.ErrorPayload{Code: "PROBE_PARSE_FAILED", Message: "Failed to parse probe result."}
			}
			return result, nil
		}

		if current.State == task.Failed {
			if current.Error != nil {
				return nil, current.Error
			}
			return nil, &protocol.ErrorPayload{Code: "PROBE_FAILED", Message: "Download resolution failed."}
		}

		select {
		case <-ctx.Done():
			return nil, &protocol.ErrorPayload{Code: "CANCELLED", Message: "Probe request cancelled."}
		case <-ticker.C:
		}
	}
}
