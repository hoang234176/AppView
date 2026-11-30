package worker

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	pythonapi "backend/api/python"
	copyop "backend/archive/copy"
	deleteop "backend/archive/delete"
	moveop "backend/archive/move"
	"backend/configs"
	"backend/cookies"
	"backend/events"
	"backend/media_download/facebook"
	"backend/media_download/instagram"
	"backend/media_download/telegram"
	"backend/media_download/tiktok"
	"backend/media_download/x"
	"backend/media_download/youtube"
	"backend/models"
	"backend/metadata"
	"backend/session"
	"backend/utils"
	v2downloader "backend/v2/downloader"
)

// TelegramOperations is the Storage-side business boundary for Telegram downloads.
type TelegramOperations interface {
	Start(id, sourceURL, filename, destination, audioURL string, items []telegram.DownloadItem, headers map[string]string) error
	Cancel(id string) bool
	Delete(id string) bool
	SetVideoDecision(id, videoID, quality string) error
	ApplyVideoDecisions(id string, decisions map[string]string) error
	Snapshot(id string) (telegram.Snapshot, bool)
	Snapshots() []telegram.Snapshot
	SetCanonicalID(id, canonicalID string) bool
}

type telegramOperations struct{}

func (telegramOperations) Start(id, sourceURL, filename, destination, audioURL string, items []telegram.DownloadItem, headers map[string]string) error {
	return telegram.StartJob(id, sourceURL, filename, destination, audioURL, items, headers)
}

func (telegramOperations) Cancel(id string) bool {
	return telegram.CancelJob(id)
}

func (telegramOperations) Delete(id string) bool {
	return telegram.DeleteJob(id)
}

func (telegramOperations) SetVideoDecision(id, videoID, quality string) error {
	return telegram.SetVideoDecision(id, videoID, quality)
}

func (telegramOperations) ApplyVideoDecisions(id string, decisions map[string]string) error {
	return telegram.ApplyVideoDecisions(id, decisions)
}

func (telegramOperations) Snapshot(id string) (telegram.Snapshot, bool) {
	return telegram.GetJobSnapshot(id)
}

func (telegramOperations) Snapshots() []telegram.Snapshot {
	return telegram.GetJobSnapshots()
}

func (telegramOperations) SetCanonicalID(id, canonicalID string) bool {
	return telegram.SetCanonicalID(id, canonicalID)
}

// ArchiveOperations is the narrow existing-business boundary used by this
// adapter. The real implementation delegates to pythonapi; tests can provide
// a fake without downloading files or invoking external tools.
type ArchiveOperations interface {
	Start(id, sourceURL, filename, destination, password string) error
	Retry(id, password string) error
	RetryExtraction(id, password string) error
	Cancel(id string) bool
	Delete(id string) bool
	Snapshot(id string) (pythonapi.ArchiveJobSnapshot, bool)
	Snapshots() []pythonapi.ArchiveJobSnapshot
}

// YouTubeOperations is the Storage-side business boundary for YouTube downloads.
type YouTubeOperations interface {
	Start(id, sourceURL, filename, destination, audioURL string, headers map[string]string) error
	Cancel(id string) bool
	Delete(id string) bool
	SetVideoDecision(id, videoID, quality string) error
	ApplyVideoDecisions(id string, decisions map[string]string) error
	Snapshot(id string) (youtube.Snapshot, bool)
	Snapshots() []youtube.Snapshot
	SetCanonicalID(id, canonicalID string) bool
}

// TikTokOperations is the Storage-side business boundary for TikTok downloads.
type TikTokOperations interface {
	Start(id, sourceURL, filename, destination, audioURL string, items []tiktok.DownloadItem, headers map[string]string) error
	Cancel(id string) bool
	Delete(id string) bool
	SetVideoDecision(id, videoID, quality string) error
	ApplyVideoDecisions(id string, decisions map[string]string) error
	Snapshot(id string) (tiktok.Snapshot, bool)
	Snapshots() []tiktok.Snapshot
	SetCanonicalID(id, canonicalID string) bool
}

// FacebookOperations is the Storage-side business boundary for Facebook downloads.
type FacebookOperations interface {
	Start(id, sourceURL, filename, destination, audioURL string, items []facebook.DownloadItem, headers map[string]string) error
	Cancel(id string) bool
	Delete(id string) bool
	SetVideoDecision(id, videoID, quality string) error
	ApplyVideoDecisions(id string, decisions map[string]string) error
	Snapshot(id string) (facebook.Snapshot, bool)
	Snapshots() []facebook.Snapshot
	SetCanonicalID(id, canonicalID string) bool
}

type facebookOperations struct{}

func (facebookOperations) Start(id, sourceURL, filename, destination, audioURL string, items []facebook.DownloadItem, headers map[string]string) error {
	return facebook.StartJob(id, sourceURL, filename, destination, audioURL, items, headers)
}

func (facebookOperations) Cancel(id string) bool {
	return facebook.CancelJob(id)
}

func (facebookOperations) Delete(id string) bool {
	return facebook.DeleteJob(id)
}

func (facebookOperations) SetVideoDecision(id, videoID, quality string) error {
	return facebook.SetVideoDecision(id, videoID, quality)
}

func (facebookOperations) ApplyVideoDecisions(id string, decisions map[string]string) error {
	return facebook.ApplyVideoDecisions(id, decisions)
}

func (facebookOperations) Snapshot(id string) (facebook.Snapshot, bool) {
	return facebook.GetJobSnapshot(id)
}

func (facebookOperations) Snapshots() []facebook.Snapshot {
	return facebook.GetJobSnapshots()
}

func (facebookOperations) SetCanonicalID(id, canonicalID string) bool {
	return facebook.SetCanonicalID(id, canonicalID)
}

// InstagramOperations is the Storage-side business boundary for Instagram downloads.
type InstagramOperations interface {
	Start(id, sourceURL, filename, destination, audioURL string, items []instagram.DownloadItem, headers map[string]string) error
	Cancel(id string) bool
	Delete(id string) bool
	SetVideoDecision(id, videoID, quality string) error
	ApplyVideoDecisions(id string, decisions map[string]string) error
	Snapshot(id string) (instagram.Snapshot, bool)
	Snapshots() []instagram.Snapshot
	SetCanonicalID(id, canonicalID string) bool
}

type instagramOperations struct{}

func (instagramOperations) Start(id, sourceURL, filename, destination, audioURL string, items []instagram.DownloadItem, headers map[string]string) error {
	return instagram.StartJob(id, sourceURL, filename, destination, audioURL, items, headers)
}

func (instagramOperations) Cancel(id string) bool {
	return instagram.CancelJob(id)
}

func (instagramOperations) Delete(id string) bool {
	return instagram.DeleteJob(id)
}

func (instagramOperations) SetVideoDecision(id, videoID, quality string) error {
	return instagram.SetVideoDecision(id, videoID, quality)
}

func (instagramOperations) ApplyVideoDecisions(id string, decisions map[string]string) error {
	return instagram.ApplyVideoDecisions(id, decisions)
}

func (instagramOperations) Snapshot(id string) (instagram.Snapshot, bool) {
	return instagram.GetJobSnapshot(id)
}

func (instagramOperations) Snapshots() []instagram.Snapshot {
	return instagram.GetJobSnapshots()
}

func (instagramOperations) SetCanonicalID(id, canonicalID string) bool {
	return instagram.SetCanonicalID(id, canonicalID)
}

// XOperations is the Storage-side business boundary for X downloads.
type XOperations interface {
	Start(id, sourceURL, filename, destination, audioURL string, items []x.DownloadItem, headers map[string]string) error
	Cancel(id string) bool
	Delete(id string) bool
	SetVideoDecision(id, videoID, quality string) error
	ApplyVideoDecisions(id string, decisions map[string]string) error
	Snapshot(id string) (x.Snapshot, bool)
	Snapshots() []x.Snapshot
	SetCanonicalID(id, canonicalID string) bool
}

type xOperations struct{}

func (xOperations) Start(id, sourceURL, filename, destination, audioURL string, items []x.DownloadItem, headers map[string]string) error {
	return x.StartJob(id, sourceURL, filename, destination, audioURL, items, headers)
}

func (xOperations) Cancel(id string) bool {
	return x.CancelJob(id)
}

func (xOperations) Delete(id string) bool {
	return x.DeleteJob(id)
}

func (xOperations) SetVideoDecision(id, videoID, quality string) error {
	return x.SetVideoDecision(id, videoID, quality)
}

func (xOperations) ApplyVideoDecisions(id string, decisions map[string]string) error {
	return x.ApplyVideoDecisions(id, decisions)
}

func (xOperations) Snapshot(id string) (x.Snapshot, bool) {
	return x.GetJobSnapshot(id)
}

func (xOperations) Snapshots() []x.Snapshot {
	return x.GetJobSnapshots()
}

func (xOperations) SetCanonicalID(id, canonicalID string) bool {
	return x.SetCanonicalID(id, canonicalID)
}

type tiktokOperations struct{}

func (tiktokOperations) Start(id, sourceURL, filename, destination, audioURL string, items []tiktok.DownloadItem, headers map[string]string) error {
	return tiktok.StartJob(id, sourceURL, filename, destination, audioURL, items, headers)
}

func (tiktokOperations) Cancel(id string) bool {
	return tiktok.CancelJob(id)
}

func (tiktokOperations) Delete(id string) bool {
	return tiktok.DeleteJob(id)
}

func (tiktokOperations) SetVideoDecision(id, videoID, quality string) error {
	return tiktok.SetVideoDecision(id, videoID, quality)
}

func (tiktokOperations) ApplyVideoDecisions(id string, decisions map[string]string) error {
	return tiktok.ApplyVideoDecisions(id, decisions)
}

func (tiktokOperations) Snapshot(id string) (tiktok.Snapshot, bool) {
	return tiktok.GetJobSnapshot(id)
}

func (tiktokOperations) Snapshots() []tiktok.Snapshot {
	return tiktok.GetJobSnapshots()
}

func (tiktokOperations) SetCanonicalID(id, canonicalID string) bool {
	return tiktok.SetCanonicalID(id, canonicalID)
}

type youtubeOperations struct{}

func (youtubeOperations) Start(id, sourceURL, filename, destination, audioURL string, headers map[string]string) error {
	return youtube.StartJob(id, sourceURL, filename, destination, audioURL, headers)
}

func (youtubeOperations) Cancel(id string) bool {
	return youtube.CancelJob(id)
}

func (youtubeOperations) Delete(id string) bool {
	return youtube.DeleteJob(id)
}

func (youtubeOperations) SetVideoDecision(id, videoID, quality string) error {
	return youtube.SetVideoDecision(id, videoID, quality)
}

func (youtubeOperations) ApplyVideoDecisions(id string, decisions map[string]string) error {
	return youtube.ApplyVideoDecisions(id, decisions)
}

func (youtubeOperations) Snapshot(id string) (youtube.Snapshot, bool) {
	return youtube.GetJobSnapshot(id)
}

func (youtubeOperations) Snapshots() []youtube.Snapshot {
	return youtube.GetJobSnapshots()
}

func (youtubeOperations) SetCanonicalID(id, canonicalID string) bool {
	return youtube.SetCanonicalID(id, canonicalID)
}

type archiveOperations struct{}

func (archiveOperations) Start(id, sourceURL, filename, destination, password string) error {
	return pythonapi.StartArchiveJob(id, sourceURL, filename, destination, password)
}

func (archiveOperations) Retry(id, password string) error {
	return pythonapi.RetryArchiveJob(id, password)
}

func (archiveOperations) RetryExtraction(id, password string) error {
	return pythonapi.RetryArchiveExtraction(id, password)
}

func (archiveOperations) Cancel(id string) bool { return pythonapi.CancelArchiveJob(id) }
func (archiveOperations) Delete(id string) bool { pythonapi.DeleteArchiveJob(id); return true }
func (archiveOperations) SetVideoDecision(id, videoID, quality string) error {
	return pythonapi.SetVideoDecision(id, videoID, quality)
}

func (archiveOperations) ApplyVideoDecisions(id string, decisions map[string]string) error {
	return pythonapi.ApplyVideoDecisions(id, decisions)
}

type videoDecisionOperations interface {
	SetVideoDecision(id, videoID, quality string) error
	ApplyVideoDecisions(id string, decisions map[string]string) error
}

func (archiveOperations) Snapshot(id string) (pythonapi.ArchiveJobSnapshot, bool) {
	return pythonapi.GetArchiveJobSnapshot(id)
}

func (archiveOperations) Snapshots() []pythonapi.ArchiveJobSnapshot {
	return pythonapi.GetArchiveJobSnapshots()
}

func (archiveOperations) SetCanonicalID(id, canonicalID string) bool {
	return pythonapi.SetArchiveJobCanonicalID(id, canonicalID)
}

type canonicalArchiveOperations interface {
	SetCanonicalID(id, canonicalID string) bool
}

type streamArchiveOperations interface {
	StartWithStreams(id, sourceURL, filename, destination, password, audioURL string, headers map[string]string) error
}

func (archiveOperations) StartWithStreams(id, sourceURL, filename, destination, password, audioURL string, headers map[string]string) error {
	return pythonapi.StartArchiveJobWithStreams(id, sourceURL, filename, destination, password, audioURL, headers)
}

type multipartArchiveOperations interface {
	StartMultipart(id, sourceURL, filename, destination, password string, parts []pythonapi.ArchivePartItem) error
}

func (archiveOperations) StartMultipart(id, sourceURL, filename, destination, password string, parts []pythonapi.ArchivePartItem) error {
	return pythonapi.StartMultipartArchiveJob(id, sourceURL, filename, destination, password, parts)
}

type SendFunc func(Message) error

type Handler struct {
	archive      ArchiveOperations
	youtube      YouTubeOperations
	tiktok       TikTokOperations
	facebook     FacebookOperations
	instagram    InstagramOperations
	telegram     TelegramOperations
	x            XOperations
	pollInterval time.Duration
}

func NewHandler(archive ArchiveOperations, optionalOps ...any) *Handler {
	if archive == nil {
		archive = archiveOperations{}
	}
	var yt YouTubeOperations = youtubeOperations{}
	var tt TikTokOperations = tiktokOperations{}
	var fb FacebookOperations = facebookOperations{}
	var ig InstagramOperations = instagramOperations{}
	var tg TelegramOperations = telegramOperations{}
	var xOps XOperations = xOperations{}
	for _, op := range optionalOps {
		switch v := op.(type) {
		case YouTubeOperations:
			if v != nil {
				yt = v
			}
		case TikTokOperations:
			if v != nil {
				tt = v
			}
		case FacebookOperations:
			if v != nil {
				fb = v
			}
		case InstagramOperations:
			if v != nil {
				ig = v
			}
		case TelegramOperations:
			if v != nil {
				tg = v
			}
		case XOperations:
			if v != nil {
				xOps = v
			}
		}
	}
	return &Handler{archive: archive, youtube: yt, tiktok: tt, facebook: fb, instagram: ig, telegram: tg, x: xOps, pollInterval: time.Second}
}

func (h *Handler) Capabilities() []string {
	return []string{CapabilityDownloadFile}
}

func (h *Handler) History() StorageHistoryPayload {
	archiveSnapshots := h.archive.Snapshots()
	ytSnapshots := h.youtube.Snapshots()
	ttSnapshots := h.tiktok.Snapshots()
	fbSnapshots := h.facebook.Snapshots()
	igSnapshots := h.instagram.Snapshots()
	tgSnapshots := h.telegram.Snapshots()
	xSnapshots := h.x.Snapshots()
	v2Snapshots := v2downloader.GetRegistry().GetSnapshots()
	jobs := make([]StorageJobSnapshot, 0, len(archiveSnapshots)+len(ytSnapshots)+len(ttSnapshots)+len(fbSnapshots)+len(igSnapshots)+len(tgSnapshots)+len(xSnapshots)+len(v2Snapshots))
	for _, snapshot := range archiveSnapshots {
		if snapshot.ID != "" && snapshot.Filename != "" && snapshot.State != "" {
			jobs = append(jobs, storageSnapshot(snapshot))
		}
	}
	for _, snapshot := range ytSnapshots {
		if snapshot.ID != "" && snapshot.Filename != "" && snapshot.State != "" {
			jobs = append(jobs, youtubeStorageSnapshot(snapshot))
		}
	}
	for _, snapshot := range ttSnapshots {
		if snapshot.ID != "" && snapshot.Filename != "" && snapshot.State != "" {
			jobs = append(jobs, tiktokStorageSnapshot(snapshot))
		}
	}
	for _, snapshot := range fbSnapshots {
		if snapshot.ID != "" && snapshot.Filename != "" && snapshot.State != "" {
			jobs = append(jobs, facebookStorageSnapshot(snapshot))
		}
	}
	for _, snapshot := range igSnapshots {
		if snapshot.ID != "" && snapshot.Filename != "" && snapshot.State != "" {
			jobs = append(jobs, instagramStorageSnapshot(snapshot))
		}
	}
	for _, snapshot := range tgSnapshots {
		if snapshot.ID != "" && snapshot.Filename != "" && snapshot.State != "" {
			jobs = append(jobs, telegramStorageSnapshot(snapshot))
		}
	}
	for _, snapshot := range xSnapshots {
		if snapshot.ID != "" && snapshot.Filename != "" && snapshot.State != "" {
			jobs = append(jobs, xStorageSnapshot(snapshot))
		}
	}
	for _, snapshot := range v2Snapshots {
		if snapshot.JobID != "" && snapshot.Filename != "" && snapshot.Status != "" {
			jobs = append(jobs, v2ArchiveStorageSnapshot(snapshot))
		}
	}
	return StorageHistoryPayload{Jobs: jobs}
}

func v2ArchiveStorageSnapshot(snapshot v2downloader.ArchiveJobSnapshot) StorageJobSnapshot {
	dl, tot := clampProgress(snapshot.Downloaded, snapshot.Total)
	state := snapshot.Status
	canonicalID := snapshot.JobID
	if snapshot.CanonicalID != "" {
		canonicalID = snapshot.CanonicalID
	}
	return StorageJobSnapshot{
		ID:                snapshot.JobID,
		CanonicalID:       canonicalID,
		Source:            "archive",
		SourceURL:         safeHistoryURL(snapshot.URL),
		Filename:          snapshot.Filename,
		Destination:       snapshot.DriveID,
		State:             state,
		DownloadedBytes:   dl,
		TotalBytes:        tot,
		SpeedBytes:        snapshot.Speed,
		ArchiveDownloaded: snapshot.Status == "completed" || snapshot.Status == "extracting" || snapshot.Status == "downloaded",
		CreatedAt:         snapshot.CreatedAt,
		UpdatedAt:         snapshot.UpdatedAt,
		ErrorCode:         snapshot.ErrorCode,
		PasswordRequired:  snapshot.PasswordRequired,
		Error:             snapshot.ErrorReason,
	}
}

func telegramStorageSnapshot(snapshot telegram.Snapshot) StorageJobSnapshot {
	dl, tot := clampProgress(snapshot.DownloadedBytes, snapshot.TotalBytes)
	return StorageJobSnapshot{
		ID:                    snapshot.ID,
		CanonicalID:           snapshot.CanonicalID,
		Source:                "telegram",
		SourceURL:             safeHistoryURL(snapshot.URL),
		Filename:              snapshot.Filename,
		Destination:           snapshot.Destination,
		State:                 snapshot.State,
		DownloadedBytes:       dl,
		TotalBytes:            tot,
		SpeedBytes:            snapshot.SpeedBytes,
		ExtractedPercent:      0,
		ConversionTotal:       snapshot.Conversion.Total,
		ConversionCurrent:     snapshot.Conversion.Current,
		ConversionFailed:      snapshot.Conversion.Failed,
		ErrorCode:             snapshot.ErrorCode,
		Error:                 snapshot.Error,
		PasswordRequired:      false,
		ArchiveDownloaded:     false,
		ArchiveExtracted:      false,
		VideoScanState:        snapshot.VideoScanState,
		TotalVideoCount:       snapshot.TotalVideoCount,
		InvalidVideoCount:     snapshot.InvalidVideoCount,
		OptimizationCancelled: snapshot.OptimizationCancelled,
		CancelledFromStage:    snapshot.CancelledFromStage,
		Videos:                snapshot.Videos,
		CreatedAt:             snapshot.CreatedAt,
		UpdatedAt:             snapshot.UpdatedAt,
	}
}

func xStorageSnapshot(snapshot x.Snapshot) StorageJobSnapshot {
	dl, tot := clampProgress(snapshot.DownloadedBytes, snapshot.TotalBytes)
	return StorageJobSnapshot{
		ID:                    snapshot.ID,
		CanonicalID:           snapshot.CanonicalID,
		Source:                "x",
		SourceURL:             safeHistoryURL(snapshot.URL),
		Filename:              snapshot.Filename,
		Destination:           snapshot.Destination,
		State:                 snapshot.State,
		DownloadedBytes:       dl,
		TotalBytes:            tot,
		SpeedBytes:            snapshot.SpeedBytes,
		ExtractedPercent:      0,
		ConversionTotal:       snapshot.Conversion.Total,
		ConversionCurrent:     snapshot.Conversion.Current,
		ConversionFailed:      snapshot.Conversion.Failed,
		ErrorCode:             snapshot.ErrorCode,
		Error:                 snapshot.Error,
		PasswordRequired:      false,
		ArchiveDownloaded:     false,
		ArchiveExtracted:      false,
		VideoScanState:        snapshot.VideoScanState,
		TotalVideoCount:       snapshot.TotalVideoCount,
		InvalidVideoCount:     snapshot.InvalidVideoCount,
		OptimizationCancelled: snapshot.OptimizationCancelled,
		CancelledFromStage:    snapshot.CancelledFromStage,
		Videos:                snapshot.Videos,
		CreatedAt:             snapshot.CreatedAt,
		UpdatedAt:             snapshot.UpdatedAt,
	}
}

func clampProgress(downloaded, total int64) (int64, int64) {
	if downloaded < 0 {
		downloaded = 0
	}
	if total < 0 {
		total = 0
	}
	if total > 0 && downloaded > total {
		total = downloaded
	}
	return downloaded, total
}

func instagramStorageSnapshot(snapshot instagram.Snapshot) StorageJobSnapshot {
	dl, tot := clampProgress(snapshot.DownloadedBytes, snapshot.TotalBytes)
	return StorageJobSnapshot{
		ID:                    snapshot.ID,
		CanonicalID:           snapshot.CanonicalID,
		Source:                "instagram",
		SourceURL:             safeHistoryURL(snapshot.URL),
		Filename:              snapshot.Filename,
		Destination:           snapshot.Destination,
		State:                 snapshot.State,
		DownloadedBytes:       dl,
		TotalBytes:            tot,
		SpeedBytes:            snapshot.SpeedBytes,
		ExtractedPercent:      0,
		ConversionTotal:       snapshot.Conversion.Total,
		ConversionCurrent:     snapshot.Conversion.Current,
		ConversionFailed:      snapshot.Conversion.Failed,
		ErrorCode:             snapshot.ErrorCode,
		Error:                 snapshot.Error,
		PasswordRequired:      false,
		ArchiveDownloaded:     false,
		ArchiveExtracted:      false,
		VideoScanState:        snapshot.VideoScanState,
		TotalVideoCount:       snapshot.TotalVideoCount,
		InvalidVideoCount:     snapshot.InvalidVideoCount,
		OptimizationCancelled: snapshot.OptimizationCancelled,
		CancelledFromStage:    snapshot.CancelledFromStage,
		Videos:                snapshot.Videos,
		CreatedAt:             snapshot.CreatedAt,
		UpdatedAt:             snapshot.UpdatedAt,
	}
}

func facebookStorageSnapshot(snapshot facebook.Snapshot) StorageJobSnapshot {
	dl, tot := clampProgress(snapshot.DownloadedBytes, snapshot.TotalBytes)
	return StorageJobSnapshot{
		ID:                    snapshot.ID,
		CanonicalID:           snapshot.CanonicalID,
		Source:                "facebook",
		SourceURL:             safeHistoryURL(snapshot.URL),
		Filename:              snapshot.Filename,
		Destination:           snapshot.Destination,
		State:                 snapshot.State,
		DownloadedBytes:       dl,
		TotalBytes:            tot,
		SpeedBytes:            snapshot.SpeedBytes,
		ExtractedPercent:      0,
		ConversionTotal:       snapshot.Conversion.Total,
		ConversionCurrent:     snapshot.Conversion.Current,
		ConversionFailed:      snapshot.Conversion.Failed,
		ErrorCode:             snapshot.ErrorCode,
		Error:                 snapshot.Error,
		PasswordRequired:      false,
		ArchiveDownloaded:     false,
		ArchiveExtracted:      false,
		VideoScanState:        snapshot.VideoScanState,
		TotalVideoCount:       snapshot.TotalVideoCount,
		InvalidVideoCount:     snapshot.InvalidVideoCount,
		OptimizationCancelled: snapshot.OptimizationCancelled,
		CancelledFromStage:    snapshot.CancelledFromStage,
		Videos:                snapshot.Videos,
		CreatedAt:             snapshot.CreatedAt,
		UpdatedAt:             snapshot.UpdatedAt,
	}
}

func tiktokStorageSnapshot(snapshot tiktok.Snapshot) StorageJobSnapshot {
	dl, tot := clampProgress(snapshot.DownloadedBytes, snapshot.TotalBytes)
	return StorageJobSnapshot{
		ID:                    snapshot.ID,
		CanonicalID:           snapshot.CanonicalID,
		Source:                "tiktok",
		SourceURL:             safeHistoryURL(snapshot.URL),
		Filename:              snapshot.Filename,
		Destination:           snapshot.Destination,
		State:                 snapshot.State,
		DownloadedBytes:       dl,
		TotalBytes:            tot,
		SpeedBytes:            snapshot.SpeedBytes,
		ExtractedPercent:      0,
		ConversionTotal:       snapshot.Conversion.Total,
		ConversionCurrent:     snapshot.Conversion.Current,
		ConversionFailed:      snapshot.Conversion.Failed,
		ErrorCode:             snapshot.ErrorCode,
		Error:                 snapshot.Error,
		PasswordRequired:      false,
		ArchiveDownloaded:     false,
		ArchiveExtracted:      false,
		VideoScanState:        snapshot.VideoScanState,
		TotalVideoCount:       snapshot.TotalVideoCount,
		InvalidVideoCount:     snapshot.InvalidVideoCount,
		OptimizationCancelled: snapshot.OptimizationCancelled,
		CancelledFromStage:    snapshot.CancelledFromStage,
		Videos:                snapshot.Videos,
		CreatedAt:             snapshot.CreatedAt,
		UpdatedAt:             snapshot.UpdatedAt,
	}
}

func storageSnapshot(snapshot pythonapi.ArchiveJobSnapshot) StorageJobSnapshot {
	dl, tot := clampProgress(snapshot.DownloadedBytes, snapshot.TotalBytes)
	return StorageJobSnapshot{
		ID: snapshot.ID, CanonicalID: snapshot.CanonicalID, Source: "archive", SourceURL: safeHistoryURL(snapshot.URL), Filename: snapshot.Filename, Destination: snapshot.Destination, State: snapshot.State,
		DownloadedBytes: dl, TotalBytes: tot, SpeedBytes: snapshot.SpeedBytes,
		ExtractedPercent: snapshot.ExtractedPct, ConversionTotal: snapshot.Conversion.Total, ConversionCurrent: snapshot.Conversion.Current,
		ConversionFailed: snapshot.Conversion.Failed, ErrorCode: snapshot.ErrorCode, Error: snapshot.Error,
		PasswordRequired: snapshot.PasswordNeeded, ArchiveDownloaded: snapshot.ArchiveDownloaded, ArchiveExtracted: snapshot.ArchiveExtracted,
		VideoScanState: snapshot.VideoScanState, TotalVideoCount: snapshot.TotalVideoCount, InvalidVideoCount: snapshot.InvalidVideoCount,
		OptimizationCancelled: snapshot.OptimizationCancelled, UnoptimizedVideoCount: snapshot.UnoptimizedVideoCount, CancelledFromStage: snapshot.CancelledFromStage,
		Videos:      snapshot.Videos,
		IsMultipart: snapshot.IsMultipart, TotalParts: snapshot.TotalParts,
		CurrentPart: snapshot.CurrentPart, PartName: snapshot.PartName,
		CreatedAt:   snapshot.CreatedAt, UpdatedAt: snapshot.UpdatedAt,
	}
}

func youtubeStorageSnapshot(snapshot youtube.Snapshot) StorageJobSnapshot {
	dl, tot := clampProgress(snapshot.DownloadedBytes, snapshot.TotalBytes)
	return StorageJobSnapshot{
		ID:                    snapshot.ID,
		CanonicalID:           snapshot.CanonicalID,
		Source:                "youtube",
		SourceURL:             safeHistoryURL(snapshot.URL),
		Filename:              snapshot.Filename,
		Destination:           snapshot.Destination,
		State:                 snapshot.State,
		DownloadedBytes:       dl,
		TotalBytes:            tot,
		SpeedBytes:            snapshot.SpeedBytes,
		ExtractedPercent:      0,
		ConversionTotal:       snapshot.Conversion.Total,
		ConversionCurrent:     snapshot.Conversion.Current,
		ConversionFailed:      snapshot.Conversion.Failed,
		ErrorCode:             snapshot.ErrorCode,
		Error:                 snapshot.Error,
		PasswordRequired:      false,
		ArchiveDownloaded:     false,
		ArchiveExtracted:      false,
		VideoScanState:        snapshot.VideoScanState,
		TotalVideoCount:       snapshot.TotalVideoCount,
		InvalidVideoCount:     snapshot.InvalidVideoCount,
		OptimizationCancelled: snapshot.OptimizationCancelled,
		CancelledFromStage:    snapshot.CancelledFromStage,
		Videos:                snapshot.Videos,
		CreatedAt:             snapshot.CreatedAt,
		UpdatedAt:             snapshot.UpdatedAt,
	}
}

func safeHistoryURL(value string) string {
	parsed, err := url.Parse(strings.TrimSpace(value))
	if err != nil || parsed.Scheme == "" || parsed.Host == "" {
		return ""
	}
	parsed.RawQuery, parsed.Fragment, parsed.User = "", "", nil
	return parsed.String()
}

func (h *Handler) Handle(ctx context.Context, task Message, send SendFunc) {
	if task.Type != TaskAssign {
		return
	}
	if strings.TrimSpace(task.TaskID) == "" {
		// No task ID means the coordinator cannot associate a failure response.
		return
	}
	if task.Action != CapabilityDownloadFile {
		h.fail(send, task.TaskID, "UNSUPPORTED_ACTION", "Storage worker không hỗ trợ action được giao.")
		return
	}

	if control, ok := decodeArchiveControl(task.Payload); ok {
		h.handleArchiveControl(ctx, task.TaskID, control, send)
		return
	}

	request, err := decodeDownloadRequest(task.Payload)
	if err != nil {
		h.fail(send, task.TaskID, "INVALID_PAYLOAD", err.Error())
		return
	}
	utils.LogEvent("INFO", "storage worker accepted download", map[string]any{"taskId": task.TaskID, "action": task.Action, "filename": request.Filename, "destination": request.Destination})
	utils.LogInfo("[STORAGE] Nhận tác vụ tải xuống: %s (Nền tảng: %s, Đích: %s)", request.Filename, request.Source, request.Destination)
	if err := send(Message{Type: TaskAccepted, TaskID: task.TaskID}); err != nil {
		return
	}

	if isYouTubeRequest(request) {
		if _, exists := h.youtube.Snapshot(task.TaskID); !exists {
			utils.LogEvent("INFO", "storage youtube start", map[string]any{"taskId": task.TaskID, "filename": request.Filename, "destination": request.Destination})
			if err := h.youtube.Start(task.TaskID, request.URL, request.Filename, request.Destination, request.AudioURL, request.Headers); err != nil {
				h.fail(send, task.TaskID, "STORAGE_START_FAILED", "Storage không thể bắt đầu tác vụ tải YouTube.")
				return
			}
		}
		if request.ParentJobID != "" {
			h.youtube.SetCanonicalID(task.TaskID, request.ParentJobID)
		}
		h.monitor(ctx, task.TaskID, send)
		return
	}

	if isTikTokRequest(request) {
		if _, exists := h.tiktok.Snapshot(task.TaskID); !exists {
			utils.LogEvent("INFO", "storage tiktok start", map[string]any{"taskId": task.TaskID, "filename": request.Filename, "destination": request.Destination})
			if err := h.tiktok.Start(task.TaskID, request.URL, request.Filename, request.Destination, request.AudioURL, toTikTokItems(request.Items), request.Headers); err != nil {
				h.fail(send, task.TaskID, "STORAGE_START_FAILED", "Storage không thể bắt đầu tác vụ tải TikTok.")
				return
			}
		}
		if request.ParentJobID != "" {
			h.tiktok.SetCanonicalID(task.TaskID, request.ParentJobID)
		}
		h.monitor(ctx, task.TaskID, send)
		return
	}

	if isInstagramRequest(request) {
		if _, exists := h.instagram.Snapshot(task.TaskID); !exists {
			utils.LogEvent("INFO", "storage instagram start", map[string]any{"taskId": task.TaskID, "filename": request.Filename, "destination": request.Destination})
			if err := h.instagram.Start(task.TaskID, request.URL, request.Filename, request.Destination, request.AudioURL, toInstagramItems(request.Items), request.Headers); err != nil {
				h.fail(send, task.TaskID, "STORAGE_START_FAILED", "Storage không thể bắt đầu tác vụ tải Instagram.")
				return
			}
		}
		if request.ParentJobID != "" {
			h.instagram.SetCanonicalID(task.TaskID, request.ParentJobID)
		}
		h.monitor(ctx, task.TaskID, send)
		return
	}

	if isFacebookRequest(request) {
		if _, exists := h.facebook.Snapshot(task.TaskID); !exists {
			utils.LogEvent("INFO", "storage facebook start", map[string]any{"taskId": task.TaskID, "filename": request.Filename, "destination": request.Destination})
			if err := h.facebook.Start(task.TaskID, request.URL, request.Filename, request.Destination, request.AudioURL, toFacebookItems(request.Items), request.Headers); err != nil {
				h.fail(send, task.TaskID, "STORAGE_START_FAILED", "Storage không thể bắt đầu tác vụ tải Facebook.")
				return
			}
		}
		if request.ParentJobID != "" {
			h.facebook.SetCanonicalID(task.TaskID, request.ParentJobID)
		}
		h.monitor(ctx, task.TaskID, send)
		return
	}

	if isXRequest(request) {
		if _, exists := h.x.Snapshot(task.TaskID); !exists {
			utils.LogEvent("INFO", "storage x start", map[string]any{"taskId": task.TaskID, "filename": request.Filename, "destination": request.Destination})
			if err := h.x.Start(task.TaskID, request.URL, request.Filename, request.Destination, request.AudioURL, toXItems(request.Items), request.Headers); err != nil {
				h.fail(send, task.TaskID, "STORAGE_START_FAILED", "Storage không thể bắt đầu tác vụ tải X.")
				return
			}
		}
		if request.ParentJobID != "" {
			h.x.SetCanonicalID(task.TaskID, request.ParentJobID)
		}
		h.monitor(ctx, task.TaskID, send)
		return
	}

	if isTelegramRequest(request) {
		if _, exists := h.telegram.Snapshot(task.TaskID); !exists {
			utils.LogEvent("INFO", "storage telegram start", map[string]any{"taskId": task.TaskID, "filename": request.Filename, "destination": request.Destination})
			if err := h.telegram.Start(task.TaskID, request.URL, request.Filename, request.Destination, request.AudioURL, toTelegramItems(request.Items), request.Headers); err != nil {
				h.fail(send, task.TaskID, "STORAGE_START_FAILED", "Storage không thể bắt đầu tác vụ tải Telegram.")
				return
			}
		}
		if request.ParentJobID != "" {
			h.telegram.SetCanonicalID(task.TaskID, request.ParentJobID)
		}
		h.monitor(ctx, task.TaskID, send)
		return
	}

	if request.Source == "mediafire" || request.Source == "archive" {
		if _, exists := v2downloader.GetRegistry().GetSnapshot(task.TaskID); !exists {
			utils.LogEvent("INFO", "storage v2 archive start", map[string]any{"taskId": task.TaskID, "filename": request.Filename, "drive": request.Drive})
			opts := v2downloader.DownloadArchiveOptions{
				JobID:       task.TaskID,
				DriveID:     request.Drive,
				Source:      request.Source,
				URL:         request.URL,
				Filename:    request.Filename,
				Password:    request.Password,
				Concurrency: 4,
				Headers:     request.Headers,
			}
			if err := v2downloader.GetRegistry().StartJob(opts); err != nil {
				h.fail(send, task.TaskID, "STORAGE_START_FAILED", "Storage không thể bắt đầu tác vụ tải v2: "+err.Error())
				return
			}
		}
		if request.ParentJobID != "" {
			v2downloader.GetRegistry().SetCanonicalID(task.TaskID, request.ParentJobID)
		}
		h.monitor(ctx, task.TaskID, send)
		return
	}

	// A requeued Coordinator task keeps its original ID. If local Storage has
	// already started that archive job, only reconnect monitoring; do not start
	// a second download or cancel the existing one.
	if _, exists := h.archive.Snapshot(task.TaskID); !exists {
		utils.LogEvent("INFO", "storage archive start", map[string]any{"taskId": task.TaskID, "filename": request.Filename, "destination": request.Destination})
		var startErr error
		if request.ArchiveType == "multipart" || len(request.Items) > 1 {
			if mp, ok := h.archive.(multipartArchiveOperations); ok {
				startErr = mp.StartMultipart(task.TaskID, request.URL, request.Filename, request.Destination, request.Password, toArchiveParts(request.Items))
			} else {
				startErr = h.archive.Start(task.TaskID, request.URL, request.Filename, request.Destination, request.Password)
			}
		} else if streamer, ok := h.archive.(streamArchiveOperations); ok && (request.AudioURL != "" || len(request.Headers) > 0) {
			startErr = streamer.StartWithStreams(task.TaskID, request.URL, request.Filename, request.Destination, request.Password, request.AudioURL, request.Headers)
		} else {
			startErr = h.archive.Start(task.TaskID, request.URL, request.Filename, request.Destination, request.Password)
		}
		if startErr != nil {
			h.fail(send, task.TaskID, "STORAGE_START_FAILED", "Storage không thể bắt đầu tác vụ tải.")
			return
		}
	}
	if request.ParentJobID != "" {
		if archive, ok := h.archive.(canonicalArchiveOperations); ok {
			archive.SetCanonicalID(task.TaskID, request.ParentJobID)
		}
	}
	h.monitor(ctx, task.TaskID, send)
}

type archiveControl struct {
	Operation     string          `json:"operation"`
	ArchiveTaskID string          `json:"archiveTaskId"`
	Password      string          `json:"password"`
	VideoID       string          `json:"videoId"`
	Quality       string          `json:"quality"`
	Decisions     json.RawMessage `json:"decisions"`
}

func decodeArchiveControl(payload json.RawMessage) (archiveControl, bool) {
	var control archiveControl
	if len(payload) == 0 || json.Unmarshal(payload, &control) != nil || control.Operation == "" {
		return archiveControl{}, false
	}
	control.Operation = strings.TrimSpace(control.Operation)
	control.ArchiveTaskID = strings.TrimSpace(control.ArchiveTaskID)
	if control.ArchiveTaskID == "" || (control.Operation != "retry" && control.Operation != "extract" && control.Operation != "cancel" && control.Operation != "delete" && control.Operation != "video_decision" && control.Operation != "video_apply") {
		return archiveControl{}, false
	}
	return control, true
}

func (h *Handler) handleArchiveControl(ctx context.Context, controlTaskID string, control archiveControl, send SendFunc) {
	if err := send(Message{Type: TaskAccepted, TaskID: controlTaskID}); err != nil {
		return
	}

	if control.Operation == "delete" {
		h.youtube.Delete(control.ArchiveTaskID)
		h.tiktok.Delete(control.ArchiveTaskID)
		h.facebook.Delete(control.ArchiveTaskID)
		h.instagram.Delete(control.ArchiveTaskID)
		h.telegram.Delete(control.ArchiveTaskID)
		h.x.Delete(control.ArchiveTaskID)
		h.archive.Delete(control.ArchiveTaskID)
		v2downloader.GetRegistry().CancelJob(control.ArchiveTaskID)
		_ = send(Message{Type: TaskCompleted, TaskID: controlTaskID, Result: map[string]string{"operation": control.Operation}})
		return
	}

	if _, isV2 := v2downloader.GetRegistry().GetSnapshot(control.ArchiveTaskID); isV2 {
		if control.Operation == "cancel" {
			v2downloader.GetRegistry().CancelJob(control.ArchiveTaskID)
		} else if control.Operation == "extract" {
			_ = v2downloader.GetRegistry().RetryExtract(control.ArchiveTaskID, control.Password)
			if snapshot, ok := v2downloader.GetRegistry().GetSnapshot(control.ArchiveTaskID); ok {
				_ = send(Message{
					Type:           StorageHistory,
					StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{v2ArchiveStorageSnapshot(snapshot)}},
				})
			}
			go h.monitorV2Archive(context.Background(), control.ArchiveTaskID, control.ArchiveTaskID, send)
		}
		_ = send(Message{Type: TaskCompleted, TaskID: controlTaskID, Result: map[string]string{"operation": control.Operation}})
		return
	}

	if _, isYT := h.youtube.Snapshot(control.ArchiveTaskID); isYT {
		var err error
		if control.Operation == "video_decision" {
			err = h.youtube.SetVideoDecision(control.ArchiveTaskID, control.VideoID, control.Quality)
		} else if control.Operation == "video_apply" {
			var decisions map[string]string
			if len(control.Decisions) > 0 {
				if unmarshalErr := json.Unmarshal(control.Decisions, &decisions); unmarshalErr != nil {
					var str string
					if json.Unmarshal(control.Decisions, &str) == nil {
						_ = json.Unmarshal([]byte(str), &decisions)
					}
				}
			}
			err = h.youtube.ApplyVideoDecisions(control.ArchiveTaskID, decisions)
		} else if control.Operation == "cancel" {
			if !h.youtube.Cancel(control.ArchiveTaskID) {
				err = fmt.Errorf("youtube job not found")
			}
		} else {
			err = fmt.Errorf("thao tác %s không được hỗ trợ cho YouTube", control.Operation)
		}

		if err != nil {
			h.fail(send, controlTaskID, "STORAGE_CONTROL_FAILED", err.Error())
			return
		}

		if control.Operation == "video_decision" || control.Operation == "video_apply" || control.Operation == "cancel" {
			if snapshot, ok := h.youtube.Snapshot(control.ArchiveTaskID); ok {
				_ = send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{youtubeStorageSnapshot(snapshot)}}})
			}
			_ = send(Message{Type: TaskCompleted, TaskID: controlTaskID, Result: map[string]string{"operation": control.Operation}})
			return
		}

		h.monitorTask(ctx, control.ArchiveTaskID, controlTaskID, send)
		return
	}

	if _, isTT := h.tiktok.Snapshot(control.ArchiveTaskID); isTT {
		var err error
		if control.Operation == "video_decision" {
			err = h.tiktok.SetVideoDecision(control.ArchiveTaskID, control.VideoID, control.Quality)
		} else if control.Operation == "video_apply" {
			var decisions map[string]string
			if len(control.Decisions) > 0 {
				if unmarshalErr := json.Unmarshal(control.Decisions, &decisions); unmarshalErr != nil {
					var str string
					if json.Unmarshal(control.Decisions, &str) == nil {
						_ = json.Unmarshal([]byte(str), &decisions)
					}
				}
			}
			err = h.tiktok.ApplyVideoDecisions(control.ArchiveTaskID, decisions)
		} else if control.Operation == "cancel" {
			if !h.tiktok.Cancel(control.ArchiveTaskID) {
				err = fmt.Errorf("tiktok job not found")
			}
		} else {
			err = fmt.Errorf("thao tác %s không được hỗ trợ cho TikTok", control.Operation)
		}

		if err != nil {
			h.fail(send, controlTaskID, "STORAGE_CONTROL_FAILED", err.Error())
			return
		}

		if control.Operation == "video_decision" || control.Operation == "video_apply" || control.Operation == "cancel" {
			if snapshot, ok := h.tiktok.Snapshot(control.ArchiveTaskID); ok {
				_ = send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{tiktokStorageSnapshot(snapshot)}}})
			}
			_ = send(Message{Type: TaskCompleted, TaskID: controlTaskID, Result: map[string]string{"operation": control.Operation}})
			return
		}

		h.monitorTask(ctx, control.ArchiveTaskID, controlTaskID, send)
		return
	}

	if _, isFB := h.facebook.Snapshot(control.ArchiveTaskID); isFB {
		var err error
		if control.Operation == "video_decision" {
			err = h.facebook.SetVideoDecision(control.ArchiveTaskID, control.VideoID, control.Quality)
		} else if control.Operation == "video_apply" {
			var decisions map[string]string
			if len(control.Decisions) > 0 {
				if unmarshalErr := json.Unmarshal(control.Decisions, &decisions); unmarshalErr != nil {
					var str string
					if json.Unmarshal(control.Decisions, &str) == nil {
						_ = json.Unmarshal([]byte(str), &decisions)
					}
				}
			}
			err = h.facebook.ApplyVideoDecisions(control.ArchiveTaskID, decisions)
		} else if control.Operation == "cancel" {
			if !h.facebook.Cancel(control.ArchiveTaskID) {
				err = fmt.Errorf("facebook job not found")
			}
		} else {
			err = fmt.Errorf("thao tác %s không được hỗ trợ cho Facebook", control.Operation)
		}

		if err != nil {
			h.fail(send, controlTaskID, "STORAGE_CONTROL_FAILED", err.Error())
			return
		}

		if control.Operation == "video_decision" || control.Operation == "video_apply" || control.Operation == "cancel" {
			if snapshot, ok := h.facebook.Snapshot(control.ArchiveTaskID); ok {
				_ = send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{facebookStorageSnapshot(snapshot)}}})
			}
			_ = send(Message{Type: TaskCompleted, TaskID: controlTaskID, Result: map[string]string{"operation": control.Operation}})
			return
		}

		h.monitorTask(ctx, control.ArchiveTaskID, controlTaskID, send)
		return
	}

	if _, isIG := h.instagram.Snapshot(control.ArchiveTaskID); isIG {
		var err error
		if control.Operation == "video_decision" {
			err = h.instagram.SetVideoDecision(control.ArchiveTaskID, control.VideoID, control.Quality)
		} else if control.Operation == "video_apply" {
			var decisions map[string]string
			if len(control.Decisions) > 0 {
				if unmarshalErr := json.Unmarshal(control.Decisions, &decisions); unmarshalErr != nil {
					var str string
					if json.Unmarshal(control.Decisions, &str) == nil {
						_ = json.Unmarshal([]byte(str), &decisions)
					}
				}
			}
			err = h.instagram.ApplyVideoDecisions(control.ArchiveTaskID, decisions)
		} else if control.Operation == "cancel" {
			if !h.instagram.Cancel(control.ArchiveTaskID) {
				err = fmt.Errorf("instagram job not found")
			}
		} else {
			err = fmt.Errorf("thao tác %s không được hỗ trợ cho Instagram", control.Operation)
		}

		if err != nil {
			h.fail(send, controlTaskID, "STORAGE_CONTROL_FAILED", err.Error())
			return
		}

		if control.Operation == "video_decision" || control.Operation == "video_apply" || control.Operation == "cancel" {
			if snapshot, ok := h.instagram.Snapshot(control.ArchiveTaskID); ok {
				_ = send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{instagramStorageSnapshot(snapshot)}}})
			}
			_ = send(Message{Type: TaskCompleted, TaskID: controlTaskID, Result: map[string]string{"operation": control.Operation}})
			return
		}

		h.monitorTask(ctx, control.ArchiveTaskID, controlTaskID, send)
		return
	}

	if _, isTG := h.telegram.Snapshot(control.ArchiveTaskID); isTG {
		var err error
		if control.Operation == "video_decision" {
			err = h.telegram.SetVideoDecision(control.ArchiveTaskID, control.VideoID, control.Quality)
		} else if control.Operation == "video_apply" {
			var decisions map[string]string
			if len(control.Decisions) > 0 {
				if unmarshalErr := json.Unmarshal(control.Decisions, &decisions); unmarshalErr != nil {
					var str string
					if json.Unmarshal(control.Decisions, &str) == nil {
						_ = json.Unmarshal([]byte(str), &decisions)
					}
				}
			}
			err = h.telegram.ApplyVideoDecisions(control.ArchiveTaskID, decisions)
		} else if control.Operation == "cancel" {
			if !h.telegram.Cancel(control.ArchiveTaskID) {
				err = fmt.Errorf("telegram job not found")
			}
		} else {
			err = fmt.Errorf("thao tác %s không được hỗ trợ cho Telegram", control.Operation)
		}

		if err != nil {
			h.fail(send, controlTaskID, "STORAGE_CONTROL_FAILED", err.Error())
			return
		}

		if control.Operation == "video_decision" || control.Operation == "video_apply" || control.Operation == "cancel" {
			if snapshot, ok := h.telegram.Snapshot(control.ArchiveTaskID); ok {
				_ = send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{telegramStorageSnapshot(snapshot)}}})
			}
			_ = send(Message{Type: TaskCompleted, TaskID: controlTaskID, Result: map[string]string{"operation": control.Operation}})
			return
		}

		h.monitorTask(ctx, control.ArchiveTaskID, controlTaskID, send)
		return
	}

	if _, isX := h.x.Snapshot(control.ArchiveTaskID); isX {
		var err error
		if control.Operation == "video_decision" {
			err = h.x.SetVideoDecision(control.ArchiveTaskID, control.VideoID, control.Quality)
		} else if control.Operation == "video_apply" {
			var decisions map[string]string
			if len(control.Decisions) > 0 {
				if unmarshalErr := json.Unmarshal(control.Decisions, &decisions); unmarshalErr != nil {
					var str string
					if json.Unmarshal(control.Decisions, &str) == nil {
						_ = json.Unmarshal([]byte(str), &decisions)
					}
				}
			}
			err = h.x.ApplyVideoDecisions(control.ArchiveTaskID, decisions)
		} else if control.Operation == "cancel" {
			if !h.x.Cancel(control.ArchiveTaskID) {
				err = fmt.Errorf("x job not found")
			}
		} else {
			err = fmt.Errorf("thao tác %s không được hỗ trợ cho X", control.Operation)
		}

		if err != nil {
			h.fail(send, controlTaskID, "STORAGE_CONTROL_FAILED", err.Error())
			return
		}

		if control.Operation == "video_decision" || control.Operation == "video_apply" || control.Operation == "cancel" {
			if snapshot, ok := h.x.Snapshot(control.ArchiveTaskID); ok {
				_ = send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{xStorageSnapshot(snapshot)}}})
			}
			_ = send(Message{Type: TaskCompleted, TaskID: controlTaskID, Result: map[string]string{"operation": control.Operation}})
			return
		}

		h.monitorTask(ctx, control.ArchiveTaskID, controlTaskID, send)
		return
	}


	var err error
	if control.Operation == "video_decision" {
		operations, ok := h.archive.(videoDecisionOperations)
		if !ok {
			err = fmt.Errorf("video decision không được hỗ trợ")
		} else {
			err = operations.SetVideoDecision(control.ArchiveTaskID, control.VideoID, control.Quality)
		}
	} else if control.Operation == "video_apply" {
		operations, ok := h.archive.(videoDecisionOperations)
		if !ok {
			err = fmt.Errorf("video apply không được hỗ trợ")
		} else {
			var decisions map[string]string
			if len(control.Decisions) > 0 {
				if unmarshalErr := json.Unmarshal(control.Decisions, &decisions); unmarshalErr != nil {
					var str string
					if json.Unmarshal(control.Decisions, &str) == nil {
						_ = json.Unmarshal([]byte(str), &decisions)
					}
				}
			}
			err = operations.ApplyVideoDecisions(control.ArchiveTaskID, decisions)
		}
	} else if control.Operation == "extract" {
		err = h.archive.RetryExtraction(control.ArchiveTaskID, control.Password)
	} else if control.Operation == "cancel" {
		if !h.archive.Cancel(control.ArchiveTaskID) {
			err = fmt.Errorf("archive job not found")
		}
	} else {
		err = h.archive.Retry(control.ArchiveTaskID, control.Password)
	}
	if err != nil {
		h.fail(send, controlTaskID, "ARCHIVE_RETRY_FAILED", "Storage không thể tiếp tục archive.")
		return
	}
	if control.Operation == "video_decision" || control.Operation == "video_apply" || control.Operation == "cancel" {
		// A decision/apply/cancel is a short control operation while the original archive
		// monitor remains busy/waiting or has ended. Persist + publish one canonical snapshot
		// then finish this control task; do not attach a second long monitor.
		if snapshot, ok := h.archive.Snapshot(control.ArchiveTaskID); ok {
			_ = send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{storageSnapshot(snapshot)}}})
		}
		_ = send(Message{Type: TaskCompleted, TaskID: controlTaskID, Result: map[string]string{"operation": control.Operation}})
		return
	}
	// Storage history updates the canonical parent. This short-lived control
	// task deliberately has no parent-child relationship of its own.
	h.monitorTask(ctx, control.ArchiveTaskID, controlTaskID, send)
}

type downloadItemPayload struct {
	URL         string `json:"url"`
	DownloadURL string `json:"download_url,omitempty"`
	Filename    string `json:"filename"`
	Type        string `json:"type,omitempty"`
	Size        int64  `json:"size,omitempty"`
	PartIndex   int    `json:"part_index,omitempty"`
}

func (p downloadItemPayload) GetURL() string {
	if p.DownloadURL != "" {
		return p.DownloadURL
	}
	return p.URL
}

type downloadRequest struct {
	URL         string                `json:"url"`
	AudioURL    string                `json:"audioUrl,omitempty"`
	Headers     map[string]string     `json:"headers,omitempty"`
	Filename    string                `json:"filename"`
	Destination string                `json:"destination"`
	Drive       string                `json:"drive,omitempty"`
	Password    string                `json:"password"`
	ParentJobID string                `json:"parentJobId"`
	Source      string                `json:"source,omitempty"`
	ArchiveType string                `json:"archiveType,omitempty"`
	Items       []downloadItemPayload `json:"items,omitempty"`
}

func toTikTokItems(items []downloadItemPayload) []tiktok.DownloadItem {
	if len(items) == 0 {
		return nil
	}
	result := make([]tiktok.DownloadItem, len(items))
	for i, item := range items {
		result[i] = tiktok.DownloadItem{
			URL:      item.URL,
			Filename: item.Filename,
			Type:     item.Type,
		}
	}
	return result
}

func toFacebookItems(items []downloadItemPayload) []facebook.DownloadItem {
	if len(items) == 0 {
		return nil
	}
	result := make([]facebook.DownloadItem, len(items))
	for i, item := range items {
		result[i] = facebook.DownloadItem{
			URL:      item.URL,
			Filename: item.Filename,
			Type:     item.Type,
		}
	}
	return result
}

func toInstagramItems(items []downloadItemPayload) []instagram.DownloadItem {
	if len(items) == 0 {
		return nil
	}
	result := make([]instagram.DownloadItem, len(items))
	for i, item := range items {
		result[i] = instagram.DownloadItem{
			URL:      item.URL,
			Filename: item.Filename,
			Type:     item.Type,
		}
	}
	return result
}

func toTelegramItems(items []downloadItemPayload) []telegram.DownloadItem {
	if len(items) == 0 {
		return nil
	}
	result := make([]telegram.DownloadItem, len(items))
	for i, item := range items {
		result[i] = telegram.DownloadItem{
			URL:      item.URL,
			Filename: item.Filename,
			Type:     item.Type,
		}
	}
	return result
}

func toArchiveParts(items []downloadItemPayload) []pythonapi.ArchivePartItem {
	if len(items) == 0 {
		return nil
	}
	result := make([]pythonapi.ArchivePartItem, len(items))
	for i, item := range items {
		result[i] = pythonapi.ArchivePartItem{
			Filename:    item.Filename,
			DownloadURL: item.GetURL(),
			Size:        item.Size,
			PartIndex:   item.PartIndex,
		}
	}
	return result
}

func toXItems(items []downloadItemPayload) []x.DownloadItem {
	if len(items) == 0 {
		return nil
	}
	result := make([]x.DownloadItem, len(items))
	for i, item := range items {
		result[i] = x.DownloadItem{
			URL:      item.URL,
			Filename: item.Filename,
			Type:     item.Type,
		}
	}
	return result
}

func isYouTubeRequest(request downloadRequest) bool {
	src := strings.TrimSpace(request.Source)
	if src != "" {
		return strings.EqualFold(src, "youtube")
	}
	u := strings.ToLower(request.URL)
	return strings.Contains(u, "googlevideo.com") || strings.Contains(u, "youtube.com") || strings.Contains(u, "youtu.be")
}

func isTikTokRequest(request downloadRequest) bool {
	src := strings.TrimSpace(request.Source)
	if src != "" {
		return strings.EqualFold(src, "tiktok")
	}
	u := strings.ToLower(request.URL)
	return strings.Contains(u, "tiktok.com") || strings.Contains(u, "tiktokcdn.com")
}

func isTelegramRequest(request downloadRequest) bool {
	src := strings.TrimSpace(request.Source)
	if src != "" {
		return strings.EqualFold(src, "telegram")
	}
	u := strings.ToLower(request.URL)
	return strings.Contains(u, "t.me") || strings.Contains(u, "telegram.me")
}

func isInstagramRequest(request downloadRequest) bool {
	src := strings.TrimSpace(request.Source)
	if src != "" {
		return strings.EqualFold(src, "instagram")
	}
	u := strings.ToLower(request.URL)
	return strings.Contains(u, "instagram.com") || strings.Contains(u, "cdninstagram.com") || strings.Contains(u, "instagram.")
}

func isFacebookRequest(request downloadRequest) bool {
	src := strings.TrimSpace(request.Source)
	if src != "" {
		return strings.EqualFold(src, "facebook")
	}
	u := strings.ToLower(request.URL)
	if strings.Contains(u, "instagram.") || strings.Contains(u, "cdninstagram.com") || strings.Contains(u, "instagram.com") {
		return false
	}
	return strings.Contains(u, "facebook.com") || strings.Contains(u, "fb.watch") || strings.Contains(u, "fb.com") || strings.Contains(u, "fbcdn.net")
}

func isXRequest(request downloadRequest) bool {
	src := strings.TrimSpace(request.Source)
	if src != "" {
		return strings.EqualFold(src, "x") || strings.EqualFold(src, "twitter")
	}
	u := strings.ToLower(request.URL)
	return strings.Contains(u, "x.com") || strings.Contains(u, "twitter.com") || strings.Contains(u, "twimg.com")
}

func decodeDownloadRequest(payload json.RawMessage) (downloadRequest, error) {
	var request downloadRequest
	if len(payload) == 0 || json.Unmarshal(payload, &request) != nil {
		return downloadRequest{}, fmt.Errorf("payload phải chứa url và filename")
	}
	request.URL = strings.TrimSpace(request.URL)
	request.AudioURL = strings.TrimSpace(request.AudioURL)
	request.Filename = strings.TrimSpace(request.Filename)
	request.Destination = strings.TrimSpace(request.Destination)
	request.Drive = strings.TrimSpace(request.Drive)
	request.ParentJobID = strings.TrimSpace(request.ParentJobID)
	request.Source = strings.TrimSpace(request.Source)
	if (request.URL == "" && len(request.Items) == 0) || request.Filename == "" {
		return downloadRequest{}, fmt.Errorf("payload.url và payload.filename không được để trống")
	}
	if request.Drive != "" {
		trimmedDest := strings.Trim(request.Destination, "/")
		drivePrefix := strings.Trim(request.Drive, "/")
		if !strings.HasPrefix(trimmedDest, drivePrefix+"/") && trimmedDest != drivePrefix {
			if trimmedDest == "" {
				request.Destination = "/" + drivePrefix
			} else {
				request.Destination = "/" + drivePrefix + "/" + trimmedDest
			}
		}
	}
	return request, nil
}

func (h *Handler) monitor(ctx context.Context, taskID string, send SendFunc) {
	h.monitorTask(ctx, taskID, taskID, send)
}

func (h *Handler) monitorTask(ctx context.Context, jobID, taskID string, send SendFunc) {
	if _, isYT := h.youtube.Snapshot(jobID); isYT {
		h.monitorYouTube(ctx, jobID, taskID, send)
		return
	}
	if _, isTT := h.tiktok.Snapshot(jobID); isTT {
		h.monitorTikTok(ctx, jobID, taskID, send)
		return
	}
	if _, isFB := h.facebook.Snapshot(jobID); isFB {
		h.monitorFacebook(ctx, jobID, taskID, send)
		return
	}
	if _, isIG := h.instagram.Snapshot(jobID); isIG {
		h.monitorInstagram(ctx, jobID, taskID, send)
		return
	}
	if _, isTG := h.telegram.Snapshot(jobID); isTG {
		h.monitorTelegram(ctx, jobID, taskID, send)
		return
	}
	if _, isX := h.x.Snapshot(jobID); isX {
		h.monitorX(ctx, jobID, taskID, send)
		return
	}
	if _, isV2 := v2downloader.GetRegistry().GetSnapshot(jobID); isV2 {
		h.monitorV2Archive(ctx, jobID, taskID, send)
		return
	}
	h.monitorArchive(ctx, jobID, taskID, send)
}

func (h *Handler) monitorV2Archive(ctx context.Context, jobID, taskID string, send SendFunc) {
	for {
		snapshot, exists := v2downloader.GetRegistry().GetSnapshot(jobID)
		if !exists {
			h.fail(send, taskID, "STORAGE_JOB_MISSING", "Storage không còn tác vụ tải được giao.")
			return
		}

		if err := send(Message{
			Type:           StorageHistory,
			StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{v2ArchiveStorageSnapshot(snapshot)}},
		}); err != nil {
			return
		}

		switch snapshot.Status {
		case "completed":
			utils.LogEvent("INFO", "storage v2 archive completed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			_ = send(Message{
				Type:   TaskCompleted,
				TaskID: taskID,
				Result: map[string]any{
					"path":            snapshot.FilePath,
					"downloadedBytes": snapshot.Downloaded,
					"totalBytes":      snapshot.Total,
					"state":           "completed",
				},
			})
			return
		case "cancelled":
			utils.LogEvent("WARN", "storage v2 archive cancelled", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "STORAGE_JOB_CANCELLED", "Tác vụ Storage đã bị hủy cục bộ.")
			return
		case "failed":
			utils.LogEvent("ERROR", "storage v2 archive failed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename, "error": snapshot.ErrorReason})
			h.fail(send, taskID, "STORAGE_JOB_FAILED", snapshot.ErrorReason)
			return
		case "warning":
			utils.LogEvent("WARN", "storage v2 archive warning", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename, "error": snapshot.ErrorReason})
			code := snapshot.ErrorCode
			if code == "" {
				code = "PASSWORD_REQUIRED"
			}
			h.fail(send, taskID, code, snapshot.ErrorReason)
			return
		default: // "downloading", "downloaded", "extracting"
			if err := send(Message{
				Type:   TaskProgress,
				TaskID: taskID,
				Progress: map[string]any{
					"percent":         snapshot.Progress,
					"downloadedBytes": snapshot.Downloaded,
					"totalBytes":      snapshot.Total,
					"speedBytes":      snapshot.Speed,
					"state":           snapshot.Status,
				},
			}); err != nil {
				return
			}
		}

		interval := h.pollInterval
		if interval <= 0 {
			interval = 250 * time.Millisecond
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(interval):
		}
	}
}

func (h *Handler) monitorTelegram(ctx context.Context, jobID, taskID string, send SendFunc) {
	for {
		snapshot, exists := h.telegram.Snapshot(jobID)
		if !exists {
			h.fail(send, taskID, "STORAGE_JOB_MISSING", "Storage không còn tác vụ Telegram được giao.")
			return
		}
		if err := send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{telegramStorageSnapshot(snapshot)}}}); err != nil {
			return
		}

		switch snapshot.State {
		case "completed":
			utils.LogEvent("INFO", "storage telegram completed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			_ = send(Message{Type: TaskCompleted, TaskID: taskID, Result: map[string]any{
				"jobId":    snapshot.ID,
				"filename": snapshot.Filename,
				"state":    snapshot.State,
			}})
			return
		case "cancelled":
			utils.LogEvent("WARN", "storage telegram cancelled", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "STORAGE_JOB_CANCELLED", "Tác vụ Telegram đã bị hủy cục bộ.")
			return
		case "error":
			utils.LogEvent("ERROR", "storage telegram failed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename, "error": snapshot.Error})
			h.fail(send, taskID, "STORAGE_JOB_FAILED", "Storage không thể hoàn tất tác vụ tải Telegram: "+snapshot.Error)
			return
		default:
			utils.LogEvent("DEBUG", "storage telegram progress", map[string]any{"taskId": taskID, "jobId": jobID, "state": snapshot.State, "filename": snapshot.Filename, "downloadedBytes": snapshot.DownloadedBytes, "totalBytes": snapshot.TotalBytes})
			if err := send(Message{Type: TaskProgress, TaskID: taskID, Progress: map[string]any{
				"state":           snapshot.State,
				"filename":        snapshot.Filename,
				"downloadedBytes": snapshot.DownloadedBytes,
				"totalBytes":      snapshot.TotalBytes,
				"speedBytes":      snapshot.SpeedBytes,
			}}); err != nil {
				return
			}
		}

		interval := h.pollInterval
		if interval <= 0 {
			interval = time.Millisecond
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(interval):
		}
	}
}

func (h *Handler) monitorX(ctx context.Context, jobID, taskID string, send SendFunc) {
	for {
		snapshot, exists := h.x.Snapshot(jobID)
		if !exists {
			h.fail(send, taskID, "STORAGE_JOB_MISSING", "Storage không còn tác vụ X được giao.")
			return
		}
		if err := send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{xStorageSnapshot(snapshot)}}}); err != nil {
			return
		}

		switch snapshot.State {
		case "completed":
			utils.LogEvent("INFO", "storage x completed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			_ = send(Message{Type: TaskCompleted, TaskID: taskID, Result: map[string]any{
				"jobId":    snapshot.ID,
				"filename": snapshot.Filename,
				"state":    snapshot.State,
			}})
			return
		case "cancelled":
			utils.LogEvent("WARN", "storage x cancelled", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "STORAGE_JOB_CANCELLED", "Tác vụ X đã bị hủy cục bộ.")
			return
		case "error":
			utils.LogEvent("ERROR", "storage x failed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename, "error": snapshot.Error})
			h.fail(send, taskID, "STORAGE_JOB_FAILED", "Storage không thể hoàn tất tác vụ tải X: "+snapshot.Error)
			return
		default:
			utils.LogEvent("DEBUG", "storage x progress", map[string]any{"taskId": taskID, "jobId": jobID, "state": snapshot.State, "filename": snapshot.Filename, "downloadedBytes": snapshot.DownloadedBytes, "totalBytes": snapshot.TotalBytes})
			if err := send(Message{Type: TaskProgress, TaskID: taskID, Progress: map[string]any{
				"state":           snapshot.State,
				"filename":        snapshot.Filename,
				"downloadedBytes": snapshot.DownloadedBytes,
				"totalBytes":      snapshot.TotalBytes,
				"speedBytes":      snapshot.SpeedBytes,
			}}); err != nil {
				return
			}
		}

		interval := h.pollInterval
		if interval <= 0 {
			interval = time.Millisecond
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(interval):
		}
	}
}

func (h *Handler) monitorFacebook(ctx context.Context, jobID, taskID string, send SendFunc) {
	for {
		snapshot, exists := h.facebook.Snapshot(jobID)
		if !exists {
			h.fail(send, taskID, "STORAGE_JOB_MISSING", "Storage không còn tác vụ Facebook được giao.")
			return
		}
		if err := send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{facebookStorageSnapshot(snapshot)}}}); err != nil {
			return
		}

		switch snapshot.State {
		case "completed":
			utils.LogEvent("INFO", "storage facebook completed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			_ = send(Message{Type: TaskCompleted, TaskID: taskID, Result: map[string]any{
				"jobId":    snapshot.ID,
				"filename": snapshot.Filename,
				"state":    snapshot.State,
			}})
			return
		case "cancelled":
			utils.LogEvent("WARN", "storage facebook cancelled", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "STORAGE_JOB_CANCELLED", "Tác vụ Facebook đã bị hủy cục bộ.")
			return
		case "error":
			utils.LogEvent("ERROR", "storage facebook failed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename, "error": snapshot.Error})
			h.fail(send, taskID, "STORAGE_JOB_FAILED", "Storage không thể hoàn tất tác vụ tải Facebook: "+snapshot.Error)
			return
		default:
			utils.LogEvent("DEBUG", "storage facebook progress", map[string]any{"taskId": taskID, "jobId": jobID, "state": snapshot.State, "filename": snapshot.Filename, "downloadedBytes": snapshot.DownloadedBytes, "totalBytes": snapshot.TotalBytes})
			if err := send(Message{Type: TaskProgress, TaskID: taskID, Progress: map[string]any{
				"state":           snapshot.State,
				"filename":        snapshot.Filename,
				"downloadedBytes": snapshot.DownloadedBytes,
				"totalBytes":      snapshot.TotalBytes,
				"speedBytes":      snapshot.SpeedBytes,
			}}); err != nil {
				return
			}
		}

		interval := h.pollInterval
		if interval <= 0 {
			interval = time.Millisecond
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(interval):
		}
	}
}

func (h *Handler) monitorInstagram(ctx context.Context, jobID, taskID string, send SendFunc) {
	for {
		snapshot, exists := h.instagram.Snapshot(jobID)
		if !exists {
			h.fail(send, taskID, "STORAGE_JOB_MISSING", "Storage không còn tác vụ Instagram được giao.")
			return
		}
		if err := send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{instagramStorageSnapshot(snapshot)}}}); err != nil {
			return
		}

		switch snapshot.State {
		case "completed":
			utils.LogEvent("INFO", "storage instagram completed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			_ = send(Message{Type: TaskCompleted, TaskID: taskID, Result: map[string]any{
				"jobId":    snapshot.ID,
				"filename": snapshot.Filename,
				"state":    snapshot.State,
			}})
			return
		case "cancelled":
			utils.LogEvent("WARN", "storage instagram cancelled", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "STORAGE_JOB_CANCELLED", "Tác vụ Instagram đã bị hủy cục bộ.")
			return
		case "error":
			utils.LogEvent("ERROR", "storage instagram failed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename, "error": snapshot.Error})
			h.fail(send, taskID, "STORAGE_JOB_FAILED", "Storage không thể hoàn tất tác vụ tải Instagram: "+snapshot.Error)
			return
		default:
			utils.LogEvent("DEBUG", "storage instagram progress", map[string]any{"taskId": taskID, "jobId": jobID, "state": snapshot.State, "filename": snapshot.Filename, "downloadedBytes": snapshot.DownloadedBytes, "totalBytes": snapshot.TotalBytes})
			if err := send(Message{Type: TaskProgress, TaskID: taskID, Progress: map[string]any{
				"state":           snapshot.State,
				"filename":        snapshot.Filename,
				"downloadedBytes": snapshot.DownloadedBytes,
				"totalBytes":      snapshot.TotalBytes,
				"speedBytes":      snapshot.SpeedBytes,
			}}); err != nil {
				return
			}
		}

		interval := h.pollInterval
		if interval <= 0 {
			interval = time.Millisecond
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(interval):
		}
	}
}

func (h *Handler) monitorTikTok(ctx context.Context, jobID, taskID string, send SendFunc) {
	for {
		snapshot, exists := h.tiktok.Snapshot(jobID)
		if !exists {
			h.fail(send, taskID, "STORAGE_JOB_MISSING", "Storage không còn tác vụ TikTok được giao.")
			return
		}
		if err := send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{tiktokStorageSnapshot(snapshot)}}}); err != nil {
			return
		}

		switch snapshot.State {
		case "completed":
			utils.LogEvent("INFO", "storage tiktok completed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			_ = send(Message{Type: TaskCompleted, TaskID: taskID, Result: map[string]any{
				"jobId":    snapshot.ID,
				"filename": snapshot.Filename,
				"state":    snapshot.State,
			}})
			return
		case "cancelled":
			utils.LogEvent("WARN", "storage tiktok cancelled", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "STORAGE_JOB_CANCELLED", "Tác vụ TikTok đã bị hủy cục bộ.")
			return
		case "error":
			utils.LogEvent("ERROR", "storage tiktok failed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename, "error": snapshot.Error})
			h.fail(send, taskID, "STORAGE_JOB_FAILED", "Storage không thể hoàn tất tác vụ tải TikTok: "+snapshot.Error)
			return
		default:
			utils.LogEvent("DEBUG", "storage tiktok progress", map[string]any{"taskId": taskID, "jobId": jobID, "state": snapshot.State, "filename": snapshot.Filename, "downloadedBytes": snapshot.DownloadedBytes, "totalBytes": snapshot.TotalBytes})
			if err := send(Message{Type: TaskProgress, TaskID: taskID, Progress: map[string]any{
				"state":           snapshot.State,
				"filename":        snapshot.Filename,
				"downloadedBytes": snapshot.DownloadedBytes,
				"totalBytes":      snapshot.TotalBytes,
				"speedBytes":      snapshot.SpeedBytes,
			}}); err != nil {
				return
			}
		}

		interval := h.pollInterval
		if interval <= 0 {
			interval = time.Millisecond
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(interval):
		}
	}
}

func (h *Handler) monitorYouTube(ctx context.Context, jobID, taskID string, send SendFunc) {
	for {
		snapshot, exists := h.youtube.Snapshot(jobID)
		if !exists {
			h.fail(send, taskID, "STORAGE_JOB_MISSING", "Storage không còn tác vụ YouTube được giao.")
			return
		}
		if err := send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{youtubeStorageSnapshot(snapshot)}}}); err != nil {
			return
		}

		switch snapshot.State {
		case "completed":
			utils.LogEvent("INFO", "storage youtube completed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			_ = send(Message{Type: TaskCompleted, TaskID: taskID, Result: map[string]any{
				"jobId":    snapshot.ID,
				"filename": snapshot.Filename,
				"state":    snapshot.State,
				"conversion": map[string]int{
					"total": snapshot.Conversion.Total, "current": snapshot.Conversion.Current, "failed": snapshot.Conversion.Failed,
				},
			}})
			return
		case "cancelled":
			utils.LogEvent("WARN", "storage youtube cancelled", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "STORAGE_JOB_CANCELLED", "Tác vụ YouTube đã bị hủy cục bộ.")
			return
		case "error":
			utils.LogEvent("ERROR", "storage youtube failed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "STORAGE_JOB_FAILED", "Storage không thể hoàn tất tác vụ tải YouTube.")
			return
		default:
			utils.LogEvent("DEBUG", "storage youtube progress", map[string]any{"taskId": taskID, "jobId": jobID, "state": snapshot.State, "filename": snapshot.Filename, "downloadedBytes": snapshot.DownloadedBytes, "totalBytes": snapshot.TotalBytes})
			if err := send(Message{Type: TaskProgress, TaskID: taskID, Progress: map[string]any{
				"state":           snapshot.State,
				"filename":        snapshot.Filename,
				"downloadedBytes": snapshot.DownloadedBytes,
				"totalBytes":      snapshot.TotalBytes,
				"speedBytes":      snapshot.SpeedBytes,
				"conversion": map[string]int{
					"total": snapshot.Conversion.Total, "current": snapshot.Conversion.Current, "failed": snapshot.Conversion.Failed,
				},
			}}); err != nil {
				return
			}
		}

		interval := h.pollInterval
		if interval <= 0 {
			interval = time.Millisecond
		}
		select {
		case <-ctx.Done():
			return
		case <-time.After(interval):
		}
	}
}

func (h *Handler) monitorArchive(ctx context.Context, jobID, taskID string, send SendFunc) {
	for {
		snapshot, exists := h.archive.Snapshot(jobID)
		if !exists {
			h.fail(send, taskID, "STORAGE_JOB_MISSING", "Storage không còn tác vụ tải được giao.")
			return
		}
		// Keep Coordinator's public projection current without exposing a local
		// path. This is one small snapshot per active job, not a full history.
		if err := send(Message{Type: StorageHistory, StorageHistory: &StorageHistoryPayload{Jobs: []StorageJobSnapshot{storageSnapshot(snapshot)}}}); err != nil {
			return
		}

		switch snapshot.State {
		case "completed":
			utils.LogEvent("INFO", "storage archive completed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			_ = send(Message{Type: TaskCompleted, TaskID: taskID, Result: completedResult(snapshot)})
			return
		case "cancelled":
			utils.LogEvent("WARN", "storage archive cancelled", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "STORAGE_JOB_CANCELLED", "Tác vụ Storage đã bị hủy cục bộ.")
			return
		case "password_required":
			utils.LogEvent("WARN", "storage archive requires password", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "PASSWORD_REQUIRED", "Archive yêu cầu mật khẩu để tiếp tục.")
			return
		case "error":
			utils.LogEvent("ERROR", "storage archive failed", map[string]any{"taskId": taskID, "jobId": jobID, "filename": snapshot.Filename})
			h.fail(send, taskID, "STORAGE_JOB_FAILED", "Storage không thể hoàn tất tác vụ tải.")
			return
		default:
			utils.LogEvent("DEBUG", "storage archive progress", map[string]any{"taskId": taskID, "jobId": jobID, "state": snapshot.State, "filename": snapshot.Filename, "downloadedBytes": snapshot.DownloadedBytes, "totalBytes": snapshot.TotalBytes})
			if err := send(Message{Type: TaskProgress, TaskID: taskID, Progress: progressResult(snapshot)}); err != nil {
				return
			}
		}

		interval := h.pollInterval
		if interval <= 0 {
			interval = time.Millisecond
		}
		select {
		case <-ctx.Done():
			// Do not cancel Go's archive job. The Coordinator will requeue this
			// task if appropriate and a future worker session can monitor it.
			return
		case <-time.After(interval):
		}
	}
}

func progressResult(snapshot pythonapi.ArchiveJobSnapshot) map[string]any {
	return map[string]any{
		"state":            snapshot.State,
		"filename":         snapshot.Filename,
		"downloadedBytes":  snapshot.DownloadedBytes,
		"totalBytes":       snapshot.TotalBytes,
		"speedBytes":       snapshot.SpeedBytes,
		"extractedPercent": snapshot.ExtractedPct,
		"conversion": map[string]int{
			"total": snapshot.Conversion.Total, "current": snapshot.Conversion.Current, "failed": snapshot.Conversion.Failed,
		},
	}
}

func completedResult(snapshot pythonapi.ArchiveJobSnapshot) map[string]any {
	return map[string]any{
		"jobId":    snapshot.ID,
		"filename": snapshot.Filename,
		"state":    snapshot.State,
		"conversion": map[string]int{
			"total": snapshot.Conversion.Total, "current": snapshot.Conversion.Current, "failed": snapshot.Conversion.Failed,
		},
	}
}

func (h *Handler) fail(send SendFunc, taskID, code, description string) {
	utils.LogEvent("ERROR", "storage worker task failed", map[string]any{"taskId": taskID, "errorCode": code})
	_ = send(Message{Type: TaskFailed, TaskID: taskID, Error: &ErrorPayload{Code: code, Message: description}})
}

func (h *Handler) HandleCookieMessage(msg Message, send SendFunc) {
	var req CookieRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}
	switch msg.Type {
	case CookieSave:
		if strings.TrimSpace(req.Cookies) == "" {
			_ = send(Message{
				Type:   CookieSave,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "EMPTY_COOKIES", Message: "Cookies cannot be empty"},
			})
			return
		}
		var modTime time.Time
		var err error
		if req.Overwrite {
			modTime, err = cookies.Overwrite(req.Platform, req.Cookies)
		} else {
			modTime, err = cookies.Save(req.Platform, req.Cookies)
		}
		if err != nil {
			_ = send(Message{
				Type:   CookieSave,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "SAVE_FAILED", Message: err.Error()},
			})
			return
		}
		_ = send(Message{
			Type:   CookieSave,
			TaskID: msg.TaskID,
			Result: CookieSaveResult{
				Success:   true,
				UpdatedAt: modTime,
			},
		})
	case CookieGet:
		content, exists, err := cookies.Read(req.Platform)
		if err != nil {
			_ = send(Message{
				Type:   CookieGet,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "READ_FAILED", Message: err.Error()},
			})
			return
		}
		_ = send(Message{
			Type:   CookieGet,
			TaskID: msg.TaskID,
			Result: CookieGetResult{
				Platform: req.Platform,
				Exists:   exists,
				Cookies:  content,
			},
		})
	}
}

func (h *Handler) HandleSessionMessage(msg Message, send SendFunc) {
	var req SessionRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}
	switch msg.Type {
	case SessionStatus:
		exists, modTime, err := session.GetStatus(req.Platform)
		if err != nil {
			_ = send(Message{
				Type:   SessionStatus,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "STATUS_FAILED", Message: err.Error()},
			})
			return
		}
		_ = send(Message{
			Type:   SessionStatus,
			TaskID: msg.TaskID,
			Result: SessionStatusResult{
				Platform:  req.Platform,
				Exists:    exists,
				UpdatedAt: modTime,
			},
		})
	case SessionSave:
		if strings.TrimSpace(req.Session) == "" {
			_ = send(Message{
				Type:   SessionSave,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "EMPTY_SESSION", Message: "Session content cannot be empty"},
			})
			return
		}
		modTime, err := session.Save(req.Platform, req.Session)
		if err != nil {
			_ = send(Message{
				Type:   SessionSave,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "SAVE_FAILED", Message: err.Error()},
			})
			return
		}
		_ = send(Message{
			Type:   SessionSave,
			TaskID: msg.TaskID,
			Result: SessionSaveResult{
				Success:   true,
				UpdatedAt: modTime,
			},
		})
	case SessionGet:
		content, exists, err := session.Read(req.Platform)
		if err != nil {
			_ = send(Message{
				Type:   SessionGet,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "READ_FAILED", Message: err.Error()},
			})
			return
		}
		_ = send(Message{
			Type:   SessionGet,
			TaskID: msg.TaskID,
			Result: SessionGetResult{
				Platform: req.Platform,
				Exists:   exists,
				Session:  content,
			},
		})
	}
}

func (h *Handler) HandleFolderTreeMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   FolderTreeGet,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	var req FolderTreeRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}

	rootPath := configs.ResolveDriveRoot(req.Drive)
	tree, err := utils.GetFolderTree(rootPath, "")
	if err != nil {
		_ = send(Message{
			Type:   FolderTreeGet,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: "FOLDER_TREE_FAILED", Message: err.Error()},
		})
		return
	}

	if tree == nil {
		tree = []*models.FolderNode{}
	}

	_ = send(Message{
		Type:   FolderTreeGet,
		TaskID: msg.TaskID,
		Result: FolderTreeResult{
			Data: tree,
		},
	})
}

// ---------------------------------------------------------------------------
// Pure Helpers: Pagination, Validation & Execution (Rule 16 Decomposition)
// ---------------------------------------------------------------------------

func paginateSlice[T any](items []T, page, limit int) []T {
	if limit <= 0 {
		return items
	}
	if page < 1 {
		page = 1
	}
	total := len(items)
	start := (page - 1) * limit
	if start < 0 {
		start = 0
	}
	if start >= total {
		return items[:0]
	}
	end := start + limit
	if end > total {
		end = total
	}
	return items[start:end]
}

func populateMediaURLs(drive string, pictures []*models.PictureItem, videos []*models.VideoItem) {
	for i := range pictures {
		encodedPath := utils.EncodePathSegments(pictures[i].Path)
		pictures[i].URL = fmt.Sprintf("http://127.0.0.1:8080/api/v1/pictures/%s/%s", drive, encodedPath)
		pictures[i].ThumbnailURL = fmt.Sprintf("http://127.0.0.1:8080/api/v1/thumbnails/%s/%s", drive, encodedPath)
	}
	for i := range videos {
		encodedPath := utils.EncodePathSegments(videos[i].Path)
		videos[i].URL = fmt.Sprintf("http://127.0.0.1:8080/api/v1/videos/%s/%s", drive, encodedPath)
		videos[i].ThumbnailURL = fmt.Sprintf("http://127.0.0.1:8080/api/v1/thumbnails/%s/%s", drive, encodedPath)
	}
}

func computeDirectItemCounts(fullDir string) (directFolders, directPictures, directVideos, directTotal int) {
	entries, readErr := os.ReadDir(fullDir)
	if readErr != nil {
		return 0, 0, 0, 0
	}
	for _, entry := range entries {
		name := entry.Name()
		if strings.HasPrefix(name, ".") || strings.HasPrefix(name, "$") {
			continue
		}
		if entry.IsDir() {
			directFolders++
		} else if utils.IsImageFile(name) {
			directPictures++
		} else if utils.IsVideoFile(name) {
			directVideos++
		}
	}
	return directFolders, directPictures, directVideos, directFolders + directPictures + directVideos
}

func validateStorageFolderName(name string) *ErrorPayload {
	trimmed := strings.TrimSpace(name)
	if trimmed == "" {
		return &ErrorPayload{Code: "INVALID_FOLDER_NAME", Message: "Folder name cannot be empty"}
	}
	if strings.ContainsAny(trimmed, "/\\:*?\"<>|") || trimmed == "." || trimmed == ".." {
		return &ErrorPayload{Code: "INVALID_FOLDER_NAME", Message: "Folder name contains invalid characters"}
	}
	return nil
}

func resolveFolderParentPath(p string) string {
	dir := filepath.ToSlash(filepath.Dir(p))
	if dir == "." || dir == "/" {
		return ""
	}
	return dir
}

func mapStorageOSError(err error, defaultCode string) string {
	if errors.Is(err, os.ErrExist) {
		return "FOLDER_ALREADY_EXISTS"
	}
	if errors.Is(err, os.ErrPermission) {
		return "PERMISSION_DENIED"
	}
	if errors.Is(err, os.ErrNotExist) {
		return "FOLDER_NOT_FOUND"
	}
	return defaultCode
}

func executeStorageItemDelete(targetDrive, targetRelPath, itemType string) (bool, error) {
	switch itemType {
	case "picture", "photo", "image":
		out, err := deleteop.ExecuteDeletePhoto(deleteop.PhotoDeleteParams{
			Drive: targetDrive,
			Path:  targetRelPath,
		})
		if out != nil {
			return out.Deleted, err
		}
		return false, err
	case "video":
		out, err := deleteop.ExecuteDeleteVideo(deleteop.VideoDeleteParams{
			Drive: targetDrive,
			Path:  targetRelPath,
		})
		if out != nil {
			return out.Deleted, err
		}
		return false, err
	case "file":
		out, err := deleteop.ExecuteDeletePhoto(deleteop.PhotoDeleteParams{
			Drive: targetDrive,
			Path:  targetRelPath,
		})
		if out != nil {
			return out.Deleted, err
		}
		return false, err
	default:
		out, err := deleteop.ExecuteDeleteFolder(deleteop.FolderDeleteParams{
			Drive: targetDrive,
			Path:  targetRelPath,
		})
		if out != nil {
			return out.Deleted, err
		}
		return false, err
	}
}

func executeSingleCopyOperation(taskID, srcDrive, destDrive, srcRelPath, destRelFolder, itemType, resolution string) (FolderCopyResult, *ErrorPayload) {
	switch itemType {
	case "folder":
		res, err := copyop.ExecuteCopyFolder(copyop.FolderCopyParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    srcRelPath,
			DestDrive:     destDrive,
			DestRelFolder: destRelFolder,
			Resolution:    resolution,
			TaskID:        taskID,
		})
		if err != nil {
			code := "COPY_FAILED"
			if strings.Contains(err.Error(), "CIRCULAR_COPY") {
				code = "CIRCULAR_COPY"
			} else if strings.Contains(err.Error(), "CANNOT_REPLACE_SELF") {
				code = "CANNOT_REPLACE_SELF"
			} else if strings.Contains(err.Error(), "CANNOT_MERGE_SELF") {
				code = "CANNOT_MERGE_SELF"
			}
			return FolderCopyResult{}, &ErrorPayload{Code: code, Message: err.Error()}
		}
		return FolderCopyResult{
			SrcDrive:     res.SrcDrive,
			SrcPath:      res.SrcPath,
			DestDrive:    res.DestDrive,
			DestPath:     res.DestPath,
			NewPath:      res.NewPath,
			NewName:      res.NewName,
			Copied:       res.Copied,
			Conflict:     res.Conflict,
			ConflictItem: res.ConflictItem,
		}, nil
	case "video":
		res, err := copyop.ExecuteCopyVideo(copyop.VideoCopyParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    srcRelPath,
			DestDrive:     destDrive,
			DestRelFolder: destRelFolder,
			Resolution:    resolution,
			TaskID:        taskID,
		})
		if err != nil {
			code := "COPY_FAILED"
			if strings.Contains(err.Error(), "CANNOT_REPLACE_SELF") {
				code = "CANNOT_REPLACE_SELF"
			}
			return FolderCopyResult{}, &ErrorPayload{Code: code, Message: err.Error()}
		}
		return FolderCopyResult{
			SrcDrive:     res.SrcDrive,
			SrcPath:      res.SrcPath,
			DestDrive:    res.DestDrive,
			DestPath:     res.DestPath,
			NewPath:      res.NewPath,
			NewName:      res.NewName,
			Copied:       res.Copied,
			Conflict:     res.Conflict,
			ConflictItem: res.ConflictItem,
		}, nil
	default: // picture or file
		res, err := copyop.ExecuteCopyPhoto(copyop.PhotoCopyParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    srcRelPath,
			DestDrive:     destDrive,
			DestRelFolder: destRelFolder,
			Resolution:    resolution,
			TaskID:        taskID,
		})
		if err != nil {
			code := "COPY_FAILED"
			if strings.Contains(err.Error(), "CANNOT_REPLACE_SELF") {
				code = "CANNOT_REPLACE_SELF"
			}
			return FolderCopyResult{}, &ErrorPayload{Code: code, Message: err.Error()}
		}
		return FolderCopyResult{
			SrcDrive:     res.SrcDrive,
			SrcPath:      res.SrcPath,
			DestDrive:    res.DestDrive,
			DestPath:     res.DestPath,
			NewPath:      res.NewPath,
			NewName:      res.NewName,
			Copied:       res.Copied,
			Conflict:     res.Conflict,
			ConflictItem: res.ConflictItem,
		}, nil
	}
}

// ---------------------------------------------------------------------------
// Worker Message Handlers (Single Responsibility & Extensible)
// ---------------------------------------------------------------------------

func (h *Handler) HandleFolderContentsMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   FolderContentsGet,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	var req FolderContentsRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}

	rootPath := configs.ResolveDriveRoot(req.Drive)
	targetRelPath := req.Path

	page := req.Page
	if page < 1 {
		page = 1
	}
	limit := req.Limit

	folderLimit := req.FolderLimit
	if folderLimit <= 0 {
		folderLimit = limit
	}
	pictureLimit := req.PictureLimit
	if pictureLimit <= 0 {
		pictureLimit = limit
	}
	videoLimit := req.VideoLimit
	if videoLimit <= 0 {
		videoLimit = limit
	}

	folderPage := req.FolderPage
	if folderPage < 1 {
		folderPage = page
	}
	picturePage := req.PicturePage
	if picturePage < 1 {
		picturePage = page
	}
	videoPage := req.VideoPage
	if videoPage < 1 {
		videoPage = page
	}

	folders, err := utils.GetSubFolders(rootPath, targetRelPath)
	if err != nil {
		_ = send(Message{
			Type:   FolderContentsGet,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: "FOLDER_CONTENTS_FAILED", Message: err.Error()},
		})
		return
	}

	pictures, _ := utils.GetPicturesInFolder(rootPath, targetRelPath)
	videos, _ := utils.GetVideosInFolder(rootPath, targetRelPath)

	totalFolders := len(folders)
	totalPictures := len(pictures)
	totalVideos := len(videos)

	folders = paginateSlice(folders, folderPage, folderLimit)
	pictures = paginateSlice(pictures, picturePage, pictureLimit)
	videos = paginateSlice(videos, videoPage, videoLimit)

	if folders == nil {
		folders = []*models.FolderItem{}
	}
	if pictures == nil {
		pictures = []*models.PictureItem{}
	}
	if videos == nil {
		videos = []*models.VideoItem{}
	}

	populateMediaURLs(req.Drive, pictures, videos)
	utils.PopulateFolderPreviews(req.Drive, rootPath, folders, "http://127.0.0.1:8080")

	_ = send(Message{
		Type:   FolderContentsGet,
		TaskID: msg.TaskID,
		Result: FolderContentsResult{
			CurrentPath:   targetRelPath,
			Folders:       folders,
			Pictures:      pictures,
			Videos:        videos,
			TotalFolders:  totalFolders,
			TotalPictures: totalPictures,
			TotalVideos:   totalVideos,
			Page:          page,
			Limit:         limit,
		},
	})
}

func (h *Handler) HandleFolderStatsMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   FolderStatsGet,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	var req FolderStatsRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}

	rootPath := configs.ResolveDriveRoot(req.Drive)
	targetRelPath := filepath.ToSlash(filepath.Clean(req.Path))
	if targetRelPath == "." {
		targetRelPath = ""
	}

	stats, err := metadata.GetFolderRecursiveStats(req.Drive, targetRelPath)
	if err != nil {
		stats = &metadata.FolderRecursiveStats{}
	}

	fullDir := filepath.Join(rootPath, filepath.FromSlash(targetRelPath))

	// If SQLite has no media records for this folder tree yet, check if folder exists on disk and cache media files
	if stats.TotalFiles == 0 {
		if fi, statErr := os.Stat(fullDir); statErr == nil && fi.IsDir() {
			_ = filepath.WalkDir(fullDir, func(p string, d os.DirEntry, err error) error {
				if err != nil || d == nil {
					return nil
				}
				if d.IsDir() {
					if strings.HasPrefix(d.Name(), ".") || strings.HasPrefix(d.Name(), "$") {
						return filepath.SkipDir
					}
					return nil
				}
				if strings.HasPrefix(d.Name(), ".") {
					return nil
				}
				info, err := d.Info()
				if err != nil {
					return nil
				}
				rel, _ := filepath.Rel(rootPath, p)
				relSlash := filepath.ToSlash(rel)
				folderRel := filepath.ToSlash(filepath.Dir(relSlash))
				if folderRel == "." {
					folderRel = ""
				}
				mType := ""
				if utils.IsImageFile(d.Name()) {
					mType = "picture"
				} else if utils.IsVideoFile(d.Name()) {
					mType = "video"
				}
				if mType != "" {
					_ = metadata.UpsertMetadata(&metadata.MediaMeta{
						Drive:     req.Drive,
						Path:      relSlash,
						Folder:    folderRel,
						MediaType: mType,
						Size:      info.Size(),
						ModTime:   info.ModTime().Unix(),
					})
				}
				return nil
			})
			stats, _ = metadata.GetFolderRecursiveStats(req.Drive, targetRelPath)
		}
	}

	if stats == nil {
		stats = &metadata.FolderRecursiveStats{}
	}

	directFolders, directPictures, directVideos, directTotal := computeDirectItemCounts(fullDir)

	latestMod := stats.LatestMod
	if latestMod == 0 {
		if fi, statErr := os.Stat(fullDir); statErr == nil {
			latestMod = fi.ModTime().Unix()
		}
	}

	_ = send(Message{
		Type:   FolderStatsGet,
		TaskID: msg.TaskID,
		Result: FolderStatsResult{
			Drive:          req.Drive,
			Path:           targetRelPath,
			TotalSize:      stats.TotalSize,
			TotalFiles:     stats.TotalFiles,
			TotalPictures:  stats.TotalPictures,
			TotalVideos:    stats.TotalVideos,
			TotalFolders:   stats.TotalFolders,
			LatestMod:      latestMod,
			DirectFolders:  directFolders,
			DirectPictures: directPictures,
			DirectVideos:   directVideos,
			DirectTotal:    directTotal,
		},
	})
}

func (h *Handler) HandleFolderCreateMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   FolderCreate,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	var req FolderCreateRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}

	name := strings.TrimSpace(req.Name)
	if errPayload := validateStorageFolderName(name); errPayload != nil {
		_ = send(Message{
			Type:   FolderCreate,
			TaskID: msg.TaskID,
			Error:  errPayload,
		})
		return
	}

	targetDrive := strings.TrimSpace(req.Drive)
	if targetDrive == "" {
		targetDrive = "HDD"
	}
	rootPath := configs.ResolveDriveRoot(targetDrive)
	targetRelPath := filepath.ToSlash(filepath.Clean(req.Path))
	if targetRelPath == "." || targetRelPath == "/" {
		targetRelPath = ""
	}

	folder, err := utils.CreateSubFolder(rootPath, targetRelPath, name)
	if err != nil {
		_ = send(Message{
			Type:   FolderCreate,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: mapStorageOSError(err, "FOLDER_CREATE_FAILED"), Message: err.Error()},
		})
		return
	}

	_ = events.Publish(events.FilesystemEvent{
		Type:       "folder_created",
		Drive:      targetDrive,
		Path:       folder.Path,
		NewPath:    folder.Path,
		ParentPath: resolveFolderParentPath(folder.Path),
		Item:       folder,
	})

	_ = send(Message{
		Type:   FolderCreate,
		TaskID: msg.TaskID,
		Result: FolderCreateResult{
			Message: "Folder created successfully",
			Data:    folder,
		},
	})
}

func (h *Handler) HandleFolderRenameMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   FolderRename,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	var req FolderRenameRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}

	newName := strings.TrimSpace(req.NewName)
	if errPayload := validateStorageFolderName(newName); errPayload != nil {
		_ = send(Message{
			Type:   FolderRename,
			TaskID: msg.TaskID,
			Error:  errPayload,
		})
		return
	}

	targetRelPath := filepath.ToSlash(filepath.Clean(req.Path))
	if targetRelPath == "." || targetRelPath == "/" || targetRelPath == "" {
		_ = send(Message{
			Type:   FolderRename,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: "INVALID_PATH", Message: "Cannot rename root drive folder"},
		})
		return
	}

	targetDrive := strings.TrimSpace(req.Drive)
	if targetDrive == "" {
		targetDrive = "HDD"
	}
	rootPath := configs.ResolveDriveRoot(targetDrive)

	folder, err := utils.RenameSubFolder(rootPath, targetRelPath, newName)
	if err != nil {
		_ = send(Message{
			Type:   FolderRename,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: mapStorageOSError(err, "FOLDER_RENAME_FAILED"), Message: err.Error()},
		})
		return
	}

	_ = events.Publish(events.FilesystemEvent{
		Type:       "folder_renamed",
		Drive:      targetDrive,
		Path:       targetRelPath,
		OldPath:    targetRelPath,
		NewPath:    folder.Path,
		ParentPath: resolveFolderParentPath(folder.Path),
		Item:       folder,
	})

	_ = send(Message{
		Type:   FolderRename,
		TaskID: msg.TaskID,
		Result: FolderRenameResult{
			Message: "Folder renamed successfully",
			Data:    folder,
		},
	})
}

func (h *Handler) HandleFolderDeleteMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   FolderDelete,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	var req FolderDeleteRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}

	targetRelPath := filepath.ToSlash(filepath.Clean(strings.TrimSpace(req.Path)))
	if targetRelPath == "." || targetRelPath == "/" || targetRelPath == "" {
		_ = send(Message{
			Type:   FolderDelete,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: "INVALID_PATH", Message: "Cannot delete root drive folder"},
		})
		return
	}

	targetDrive := strings.TrimSpace(req.Drive)
	if targetDrive == "" {
		targetDrive = "HDD"
	}

	itemType := strings.ToLower(strings.TrimSpace(req.Type))
	if itemType == "" {
		rootPath := configs.ResolveDriveRoot(targetDrive)
		fullPath := filepath.Join(rootPath, targetRelPath)
		if fi, err := os.Stat(fullPath); err == nil && !fi.IsDir() {
			itemType = "file"
		} else {
			itemType = "folder"
		}
	}

	deleted, err := executeStorageItemDelete(targetDrive, targetRelPath, itemType)
	if err != nil {
		_ = send(Message{
			Type:   FolderDelete,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: mapStorageOSError(err, "FOLDER_DELETE_FAILED"), Message: err.Error()},
		})
		return
	}

	_ = send(Message{
		Type:   FolderDelete,
		TaskID: msg.TaskID,
		Result: FolderDeleteResult{
			Drive:   targetDrive,
			Path:    targetRelPath,
			Type:    itemType,
			Deleted: deleted,
		},
	})
}

func (h *Handler) HandleFolderCopyMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   FolderCopy,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	var req FolderCopyRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}

	srcRelPath := filepath.ToSlash(filepath.Clean(strings.TrimSpace(req.SrcPath)))
	if srcRelPath == "." || srcRelPath == "/" || srcRelPath == "" {
		_ = send(Message{
			Type:   FolderCopy,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: "INVALID_PATH", Message: "Cannot copy root drive directory"},
		})
		return
	}

	srcDrive := strings.TrimSpace(req.SrcDrive)
	if srcDrive == "" {
		srcDrive = "HDD"
	}
	destDrive := strings.TrimSpace(req.DestDrive)
	if destDrive == "" {
		destDrive = srcDrive
	}

	destRelFolder := filepath.ToSlash(filepath.Clean(strings.TrimSpace(req.DestPath)))
	if destRelFolder == "." || destRelFolder == "/" {
		destRelFolder = ""
	}

	srcRoot := configs.ResolveDriveRoot(srcDrive)
	fullSrc := filepath.Join(srcRoot, srcRelPath)
	info, err := os.Stat(fullSrc)
	if err != nil {
		code := "ITEM_NOT_FOUND"
		if errors.Is(err, os.ErrNotExist) {
			code = "SOURCE_NOT_FOUND"
		}
		_ = send(Message{
			Type:   FolderCopy,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: code, Message: err.Error()},
		})
		return
	}

	// Prevent copying a folder into itself or its own subfolder
	if info.IsDir() && strings.EqualFold(srcDrive, destDrive) {
		cleanSrcSlash := strings.Trim(srcRelPath, "/")
		cleanDestSlash := strings.Trim(destRelFolder, "/")
		if cleanDestSlash == cleanSrcSlash || strings.HasPrefix(cleanDestSlash, cleanSrcSlash+"/") {
			_ = send(Message{
				Type:   FolderCopy,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "CIRCULAR_COPY", Message: "Cannot copy a folder into itself or its subfolder"},
			})
			return
		}
	}

	itemType := req.Type
	if itemType == "" {
		if info.IsDir() {
			itemType = "folder"
		} else {
			itemType = "file"
		}
	}

	result, errPayload := executeSingleCopyOperation(msg.TaskID, srcDrive, destDrive, srcRelPath, destRelFolder, itemType, req.Resolution)
	if errPayload != nil {
		_ = send(Message{
			Type:   FolderCopy,
			TaskID: msg.TaskID,
			Error:  errPayload,
		})
		return
	}

	_ = send(Message{
		Type:   FolderCopy,
		TaskID: msg.TaskID,
		Result: result,
	})
}

func copySingleBatchItem(taskID string, item BatchCopyItem, srcDrive, destDrive, destRelFolder, srcRoot string, resolutions map[string]string) (BatchCopyItemResult, bool) {
	cleanItemPath := filepath.ToSlash(filepath.Clean(strings.TrimSpace(item.Path)))
	if cleanItemPath == "." || cleanItemPath == "/" || cleanItemPath == "" {
		return BatchCopyItemResult{Path: cleanItemPath, Type: item.Type, Copied: false, Error: "invalid item path"}, false
	}

	resVal := item.Resolution
	if resVal == "" && resolutions != nil {
		if r, ok := resolutions[cleanItemPath]; ok {
			resVal = r
		} else if r, ok := resolutions[filepath.Base(cleanItemPath)]; ok {
			resVal = r
		}
	}

	fullSrc := filepath.Join(srcRoot, cleanItemPath)
	info, err := os.Stat(fullSrc)
	if err != nil {
		return BatchCopyItemResult{
			Path:   cleanItemPath,
			Type:   item.Type,
			Copied: false,
			Error:  err.Error(),
		}, false
	}

	if info.IsDir() && strings.EqualFold(srcDrive, destDrive) {
		cleanSrcSlash := strings.Trim(cleanItemPath, "/")
		cleanDestSlash := strings.Trim(destRelFolder, "/")
		if cleanDestSlash == cleanSrcSlash || strings.HasPrefix(cleanDestSlash, cleanSrcSlash+"/") {
			return BatchCopyItemResult{
				Path:   cleanItemPath,
				Type:   "folder",
				Copied: false,
				Error:  "Cannot copy a folder into itself or its subfolder",
			}, false
		}
	}

	itemType := strings.ToLower(strings.TrimSpace(item.Type))
	if itemType == "" {
		if info.IsDir() {
			itemType = "folder"
		} else {
			itemType = "picture"
		}
	}

	if itemType == "folder" {
		cRes, cErr := copyop.ExecuteCopyFolder(copyop.FolderCopyParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    cleanItemPath,
			DestDrive:     destDrive,
			DestRelFolder: destRelFolder,
			Resolution:    resVal,
			TaskID:        taskID,
		})
		if cErr != nil {
			return BatchCopyItemResult{Path: cleanItemPath, Type: "folder", Copied: false, Error: cErr.Error()}, false
		}
		if cRes.Conflict {
			return BatchCopyItemResult{
				Path:         cleanItemPath,
				Type:         "folder",
				Copied:       false,
				Conflict:     true,
				ConflictItem: cRes.ConflictItem,
			}, true
		}
		return BatchCopyItemResult{Path: cleanItemPath, Type: "folder", Copied: true, NewPath: cRes.NewPath}, false
	}

	if itemType == "video" {
		vRes, vErr := copyop.ExecuteCopyVideo(copyop.VideoCopyParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    cleanItemPath,
			DestDrive:     destDrive,
			DestRelFolder: destRelFolder,
			Resolution:    resVal,
			TaskID:        taskID,
		})
		if vErr != nil {
			return BatchCopyItemResult{Path: cleanItemPath, Type: "video", Copied: false, Error: vErr.Error()}, false
		}
		if vRes.Conflict {
			return BatchCopyItemResult{
				Path:         cleanItemPath,
				Type:         "video",
				Copied:       false,
				Conflict:     true,
				ConflictItem: vRes.ConflictItem,
			}, true
		}
		return BatchCopyItemResult{Path: cleanItemPath, Type: "video", Copied: true, NewPath: vRes.NewPath}, false
	}

	pRes, pErr := copyop.ExecuteCopyPhoto(copyop.PhotoCopyParams{
		SrcDrive:      srcDrive,
		SrcRelPath:    cleanItemPath,
		DestDrive:     destDrive,
		DestRelFolder: destRelFolder,
		Resolution:    resVal,
		TaskID:        taskID,
	})
	if pErr != nil {
		return BatchCopyItemResult{Path: cleanItemPath, Type: "picture", Copied: false, Error: pErr.Error()}, false
	}
	if pRes.Conflict {
		return BatchCopyItemResult{
			Path:         cleanItemPath,
			Type:         "picture",
			Copied:       false,
			Conflict:     true,
			ConflictItem: pRes.ConflictItem,
		}, true
	}
	return BatchCopyItemResult{Path: cleanItemPath, Type: "picture", Copied: true, NewPath: pRes.NewPath}, false
}

func (h *Handler) HandleBatchCopyMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   BatchCopy,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	var req BatchCopyRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}

	if len(req.Items) == 0 {
		_ = send(Message{
			Type:   BatchCopy,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: "INVALID_REQUEST", Message: "Items list is empty"},
		})
		return
	}

	srcDrive := strings.TrimSpace(req.SrcDrive)
	if srcDrive == "" {
		srcDrive = "HDD"
	}
	destDrive := strings.TrimSpace(req.DestDrive)
	if destDrive == "" {
		destDrive = srcDrive
	}

	destRelFolder := filepath.ToSlash(filepath.Clean(strings.TrimSpace(req.DestPath)))
	if destRelFolder == "." || destRelFolder == "/" {
		destRelFolder = ""
	}

	srcRoot := configs.ResolveDriveRoot(srcDrive)
	itemResults := make([]BatchCopyItemResult, 0, len(req.Items))
	successCount := 0
	failedCount := 0
	hasConflict := false
	conflictItemName := ""

	for _, item := range req.Items {
		itemRes, conflict := copySingleBatchItem(msg.TaskID, item, srcDrive, destDrive, destRelFolder, srcRoot, req.Resolutions)
		itemResults = append(itemResults, itemRes)

		if conflict {
			hasConflict = true
			conflictItemName = itemRes.ConflictItem
			break
		}
		if itemRes.Copied {
			successCount++
		} else {
			failedCount++
		}
	}

	_ = send(Message{
		Type:   BatchCopy,
		TaskID: msg.TaskID,
		Result: BatchCopyResult{
			SrcDrive:     srcDrive,
			DestDrive:    destDrive,
			DestPath:     destRelFolder,
			Copied:       successCount > 0 && !hasConflict,
			TotalItems:   len(req.Items),
			SuccessCount: successCount,
			FailedCount:  failedCount,
			Conflict:     hasConflict,
			ConflictItem: conflictItemName,
			Items:        itemResults,
		},
	})
}

func parseBatchMoveWorkerRequest(payload json.RawMessage) BatchMoveRequestPayload {
	var req BatchMoveRequestPayload
	if len(payload) > 0 {
		_ = json.Unmarshal(payload, &req)
	}
	return req
}

func convertBatchMoveItems(items []BatchMoveItem) []moveop.BatchMoveItem {
	moveItems := make([]moveop.BatchMoveItem, len(items))
	for i, it := range items {
		moveItems[i] = moveop.BatchMoveItem{
			Path: it.Path,
			Type: it.Type,
		}
	}
	return moveItems
}

func convertBatchMoveResults(results []moveop.BatchMoveItemResult) []BatchMoveItemResult {
	out := make([]BatchMoveItemResult, len(results))
	for i, r := range results {
		out[i] = BatchMoveItemResult{
			Path:         r.Path,
			Type:         r.Type,
			Moved:        r.Moved,
			NewPath:      r.NewPath,
			Conflict:     r.Conflict,
			ConflictItem: r.ConflictItem,
			Error:        r.Error,
		}
	}
	return out
}

func (h *Handler) HandleBatchMoveMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   BatchMove,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	req := parseBatchMoveWorkerRequest(msg.Payload)
	out, err := moveop.ExecuteMoveBatch(moveop.BatchMoveParams{
		SrcDrive:      req.SrcDrive,
		DestDrive:     req.DestDrive,
		DestRelFolder: req.DestFolder,
		Resolution:    req.Resolution,
		TaskID:        msg.TaskID,
		Items:         convertBatchMoveItems(req.Items),
	})
	if err != nil {
		_ = send(Message{
			Type:   BatchMove,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: "BATCH_MOVE_FAILED", Message: err.Error()},
		})
		return
	}

	_ = send(Message{
		Type:   BatchMove,
		TaskID: msg.TaskID,
		Result: BatchMoveResult{
			SrcDrive:     out.SrcDrive,
			DestDrive:    out.DestDrive,
			DestFolder:   out.DestFolder,
			TotalItems:   out.TotalItems,
			MovedItems:   out.MovedItems,
			FailedItems:  out.FailedItems,
			Conflict:     out.Conflict,
			ConflictItem: out.ConflictItem,
			Items:        convertBatchMoveResults(out.Results),
		},
	})
}

func (h *Handler) HandleBatchDeleteMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   BatchDelete,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	var req BatchDeleteRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}

	deleteItems := make([]deleteop.BatchDeleteItem, len(req.Items))
	for i, it := range req.Items {
		deleteItems[i] = deleteop.BatchDeleteItem{
			Path: it.Path,
			Type: it.Type,
		}
	}

	out, err := deleteop.ExecuteDeleteBatch(deleteop.BatchDeleteParams{
		Drive: req.Drive,
		Items: deleteItems,
	})
	if err != nil {
		_ = send(Message{
			Type:   BatchDelete,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: "BATCH_DELETE_FAILED", Message: err.Error()},
		})
		return
	}

	results := make([]BatchDeleteItemResult, len(out.Results))
	for i, r := range out.Results {
		results[i] = BatchDeleteItemResult{
			Path:    r.Path,
			Type:    r.Type,
			Deleted: r.Deleted,
			Error:   r.Error,
		}
	}

	_ = send(Message{
		Type:   BatchDelete,
		TaskID: msg.TaskID,
		Result: BatchDeleteResult{
			Drive:        out.Drive,
			TotalItems:   out.TotalItems,
			DeletedItems: out.DeletedItems,
			FailedItems:  out.FailedItems,
			Items:        results,
		},
	})
}

func (h *Handler) HandleFolderMoveMessage(msg Message, send SendFunc) {
	defer func() {
		if r := recover(); r != nil {
			_ = send(Message{
				Type:   FolderMove,
				TaskID: msg.TaskID,
				Error:  &ErrorPayload{Code: "INTERNAL_PANIC", Message: fmt.Sprintf("panic recovered: %v", r)},
			})
		}
	}()

	var req FolderMoveRequestPayload
	if len(msg.Payload) > 0 {
		_ = json.Unmarshal(msg.Payload, &req)
	}

	srcRelPath := filepath.ToSlash(filepath.Clean(strings.TrimSpace(req.SrcPath)))
	if srcRelPath == "." || srcRelPath == "/" || srcRelPath == "" {
		_ = send(Message{
			Type:   FolderMove,
			TaskID: msg.TaskID,
			Error:  &ErrorPayload{Code: "INVALID_PATH", Message: "Cannot move root drive directory"},
		})
		return
	}

	srcDrive := strings.TrimSpace(req.SrcDrive)
	if srcDrive == "" {
		srcDrive = "HDD"
	}
	destDrive := strings.TrimSpace(req.DestDrive)
	if destDrive == "" {
		destDrive = srcDrive
	}

	destRelFolder := filepath.ToSlash(filepath.Clean(strings.TrimSpace(req.DestPath)))
	if destRelFolder == "." || destRelFolder == "/" {
		destRelFolder = ""
	}

	itemType := strings.ToLower(strings.TrimSpace(req.Type))
	if itemType == "" {
		srcRoot := configs.ResolveDriveRoot(srcDrive)
		fullSrc := filepath.Join(srcRoot, srcRelPath)
		if fi, err := os.Stat(fullSrc); err == nil && !fi.IsDir() {
			itemType = "file"
		} else {
			itemType = "folder"
		}
	}

	mapMoveError := func(err error) *ErrorPayload {
		if err == nil {
			return nil
		}
		if errors.Is(err, moveop.ErrCircularMove) || strings.Contains(strings.ToLower(err.Error()), "itself or its subfolder") {
			return &ErrorPayload{Code: "CIRCULAR_MOVE", Message: err.Error()}
		}
		if errors.Is(err, moveop.ErrSameLocation) || strings.Contains(strings.ToLower(err.Error()), "same") {
			return &ErrorPayload{Code: "SAME_LOCATION", Message: err.Error()}
		}
		if errors.Is(err, os.ErrNotExist) || strings.Contains(strings.ToLower(err.Error()), "not found") {
			return &ErrorPayload{Code: "SOURCE_NOT_FOUND", Message: err.Error()}
		}
		return &ErrorPayload{Code: "MOVE_FAILED", Message: err.Error()}
	}

	var res FolderMoveResult
	switch itemType {
	case "picture", "photo", "image":
		out, err := moveop.ExecuteMovePhoto(moveop.PhotoMoveParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    srcRelPath,
			DestDrive:     destDrive,
			DestRelFolder: destRelFolder,
			Resolution:    req.Resolution,
			TaskID:        msg.TaskID,
		})
		if err != nil {
			_ = send(Message{
				Type:   FolderMove,
				TaskID: msg.TaskID,
				Error:  mapMoveError(err),
			})
			return
		}
		res = FolderMoveResult{
			SrcDrive:     out.SrcDrive,
			SrcPath:      out.SrcPath,
			DestDrive:    out.DestDrive,
			DestPath:     out.DestPath,
			NewPath:      out.NewPath,
			NewName:      out.NewName,
			Moved:        out.Moved,
			Conflict:     out.Conflict,
			ConflictItem: out.ConflictItem,
		}
	case "video":
		out, err := moveop.ExecuteMoveVideo(moveop.VideoMoveParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    srcRelPath,
			DestDrive:     destDrive,
			DestRelFolder: destRelFolder,
			Resolution:    req.Resolution,
			TaskID:        msg.TaskID,
		})
		if err != nil {
			_ = send(Message{
				Type:   FolderMove,
				TaskID: msg.TaskID,
				Error:  mapMoveError(err),
			})
			return
		}
		res = FolderMoveResult{
			SrcDrive:     out.SrcDrive,
			SrcPath:      out.SrcPath,
			DestDrive:    out.DestDrive,
			DestPath:     out.DestPath,
			NewPath:      out.NewPath,
			NewName:      out.NewName,
			Moved:        out.Moved,
			Conflict:     out.Conflict,
			ConflictItem: out.ConflictItem,
		}
	default:
		out, err := moveop.ExecuteMoveFolder(moveop.FolderMoveParams{
			SrcDrive:      srcDrive,
			SrcRelPath:    srcRelPath,
			DestDrive:     destDrive,
			DestRelFolder: destRelFolder,
			Resolution:    req.Resolution,
			TaskID:        msg.TaskID,
		})
		if err != nil {
			_ = send(Message{
				Type:   FolderMove,
				TaskID: msg.TaskID,
				Error:  mapMoveError(err),
			})
			return
		}
		res = FolderMoveResult{
			SrcDrive:     out.SrcDrive,
			SrcPath:      out.SrcPath,
			DestDrive:    out.DestDrive,
			DestPath:     out.DestPath,
			NewPath:      out.NewPath,
			NewName:      out.NewName,
			Moved:        out.Moved,
			Conflict:     out.Conflict,
			ConflictItem: out.ConflictItem,
		}
	}

	_ = send(Message{
		Type:   FolderMove,
		TaskID: msg.TaskID,
		Result: res,
	})
}
