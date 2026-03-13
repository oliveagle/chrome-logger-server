package main

import (
	"encoding/json"
	"log"
	"net/http"
	"time"
)

// LogEntry 表示一条日志条目
type LogEntry struct {
	Level     string                 `json:"level"`
	Message   string                 `json:"message"`
	Args      []interface{}          `json:"args,omitempty"`
	URL       string                 `json:"url,omitempty"`
	UserAgent string                 `json:"userAgent,omitempty"`
	Source    string                 `json:"source,omitempty"`
	TabID     int                    `json:"tabId,omitempty"`
	TabURL    string                 `json:"tabUrl,omitempty"`
	FrameID   int                    `json:"frameId,omitempty"`
	Timestamp int64                  `json:"timestamp"`
	Extra     map[string]interface{} `json:"extra,omitempty"`
}

var logs []LogEntry

func main() {
	// CORS 中间件
	mux := http.NewServeMux()

	mux.HandleFunc("/api/console/log", handleLog)
	mux.HandleFunc("/api/console/logs", handleGetLogs)
	mux.HandleFunc("/api/console/clear", handleClearLogs)
	mux.HandleFunc("/health", handleHealth)

	server := &http.Server{
		Addr:         ":8080",
		Handler:      corsMiddleware(mux),
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
	}

	log.Println("Hardclaw Console Logger Server starting on :8080")
	if err := server.ListenAndServe(); err != nil {
		log.Fatal("Server failed:", err)
	}
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, Authorization")

		if r.Method == "OPTIONS" {
			w.WriteHeader(http.StatusOK)
			return
		}

		next.ServeHTTP(w, r)
	})
}

func handleLog(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	var entry LogEntry
	if err := json.NewDecoder(r.Body).Decode(&entry); err != nil {
		http.Error(w, err.Error(), http.StatusBadRequest)
		return
	}

	// 如果没有 timestamp，使用当前时间
	if entry.Timestamp == 0 {
		entry.Timestamp = time.Now().Unix()
	}

	// 添加时间戳字段用于显示
	entry.Extra = make(map[string]interface{})
	entry.Extra["formattedTime"] = time.Unix(entry.Timestamp, 0).Format("2006-01-02 15:04:05")

	// 保存日志
	logs = append([]LogEntry{entry}, logs...)

	// 限制日志数量（最多保存 1000 条）
	if len(logs) > 1000 {
		logs = logs[:1000]
	}

	// 打印到控制台
	log.Printf("[%s] %s - %s", entry.Level, entry.URL, entry.Message)

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"count":   len(logs),
	})
}

func handleGetLogs(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"logs":    logs,
		"count":   len(logs),
	})
}

func handleClearLogs(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodDelete {
		http.Error(w, "Method not allowed", http.StatusMethodNotAllowed)
		return
	}

	logs = []LogEntry{}

	log.Println("Logs cleared")

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"success": true,
		"message": "Logs cleared",
	})
}

func handleHealth(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(map[string]interface{}{
		"status": "ok",
		"time":   time.Now().Format(time.RFC3339),
	})
}
