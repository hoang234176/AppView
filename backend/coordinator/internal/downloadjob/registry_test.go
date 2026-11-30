package downloadjob

import (
	"testing"
)

func TestPrepareDirectStorageAndAttach(t *testing.T) {
	r := NewRegistry()
	jobID := "direct-job-1"

	job, err := r.Create(NewJob(jobID, CreateRequest{
		URL:         "https://example.test/file.zip",
		Filename:    "file.zip",
		Destination: "Downloads",
		Drive:       "HDD",
	}))
	if err != nil {
		t.Fatalf("failed to create job: %v", err)
	}

	// Before PrepareDirectStorage, AttachStorage should fail
	if err := r.AttachStorage(jobID, "storage-task-1"); err == nil {
		t.Fatal("AttachStorage must fail before PrepareDirectStorage")
	}

	// Prepare direct storage
	if err := r.PrepareDirectStorage(jobID); err != nil {
		t.Fatalf("PrepareDirectStorage failed: %v", err)
	}

	// Now AttachStorage must succeed
	if err := r.AttachStorage(jobID, "storage-task-1"); err != nil {
		t.Fatalf("AttachStorage failed after PrepareDirectStorage: %v", err)
	}

	updated, ok := r.Get(jobID)
	if !ok {
		t.Fatal("job not found")
	}
	if updated.StorageTaskID != "storage-task-1" {
		t.Fatalf("expected StorageTaskID to be storage-task-1, got %s", updated.StorageTaskID)
	}
	if updated.State != Downloading {
		t.Fatalf("expected State to be Downloading, got %s", updated.State)
	}
	_ = job
}
