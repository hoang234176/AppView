package httpapi

import (
	"encoding/json"
	"net/http"
)

// ApiResponse defines the unified envelope structure across all Coordinator HTTP APIs.
// Follows OOP/Generic encapsulation: { status, message, data, code }.
type ApiResponse[T any] struct {
	Status  string `json:"status"`         // "success" or "error"
	Message string `json:"message"`        // Human-readable status in English
	Data    T      `json:"data"`           // Payload (generic type or null)
	Code    string `json:"code,omitempty"` // Optional error code for client dispatch
}

// WriteSuccess writes a standard HTTP JSON success response envelope.
func WriteSuccess[T any](w http.ResponseWriter, statusCode int, message string, data T) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	_ = json.NewEncoder(w).Encode(ApiResponse[T]{
		Status:  "success",
		Message: message,
		Data:    data,
	})
}

// WriteError writes a standard HTTP JSON error response envelope.
func WriteError(w http.ResponseWriter, statusCode int, message string, code ...string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(statusCode)
	errorCode := ""
	if len(code) > 0 {
		errorCode = code[0]
	}
	_ = json.NewEncoder(w).Encode(ApiResponse[any]{
		Status:  "error",
		Message: message,
		Data:    nil,
		Code:    errorCode,
	})
}
