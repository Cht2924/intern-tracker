package main

import (
	"embed"
	"encoding/json"
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"path/filepath"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/google/uuid"
)

// Application represents a job application record
type Application struct {
	ID         string      `json:"id"`
	Company    string      `json:"company"`
	Position   string      `json:"position"`
	URL        string      `json:"url,omitempty"`
	Salary     string      `json:"salary,omitempty"`
	Status     string      `json:"status"`
	ApplyDate  string      `json:"applyDate"`
	Interviews []Interview `json:"interviews,omitempty"`
	Note       string      `json:"note,omitempty"`
	CreatedAt  time.Time   `json:"createdAt"`
	UpdatedAt  time.Time   `json:"updatedAt"`
}

// Interview represents an interview round
type Interview struct {
	Round string `json:"round"`
	Date  string `json:"date,omitempty"`
	Note  string `json:"note,omitempty"`
}

// ApplicationStore handles data persistence
type ApplicationStore struct {
	Applications []Application `json:"applications"`
	FilePath     string
}

var store *ApplicationStore

//go:embed frontend/dist
var staticFiles embed.FS

func main() {
	// Initialize data directory and file
	if err := os.MkdirAll("data", 0755); err != nil {
		log.Fatalf("Failed to create data directory: %v", err)
	}

	store = &ApplicationStore{
		FilePath: filepath.Join("data", "applications.json"),
	}
	store.load()

	// Setup Gin router
	gin.SetMode(gin.ReleaseMode)
	r := gin.Default()

	// CORS middleware
	r.Use(func(c *gin.Context) {
		c.Writer.Header().Set("Access-Control-Allow-Origin", "*")
		c.Writer.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS")
		c.Writer.Header().Set("Access-Control-Allow-Headers", "Content-Type")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	})

	// API routes
	api := r.Group("/api")
	{
		api.GET("/applications", getApplications)
		api.POST("/applications", createApplication)
		api.PUT("/applications/:id", updateApplication)
		api.DELETE("/applications/:id", deleteApplication)
	}

	// Serve static files
	r.GET("/", func(c *gin.Context) {
		data, err := staticFiles.ReadFile("frontend/dist/index.html")
		if err != nil {
			c.String(http.StatusNotFound, "index.html not found")
			return
		}
		c.Data(http.StatusOK, "text/html; charset=utf-8", data)
	})

	// Serve static assets explicitly
	r.GET("/assets/:file", func(c *gin.Context) {
		file := c.Param("file")
		data, err := staticFiles.ReadFile("frontend/dist/assets/" + file)
		if err != nil {
			c.String(http.StatusNotFound, "Asset not found")
			return
		}
		// Determine content type
		var contentType string
		switch filepath.Ext(file) {
		case ".js":
			contentType = "application/javascript"
		case ".css":
			contentType = "text/css"
		case ".json":
			contentType = "application/json"
		case ".png":
			contentType = "image/png"
		case ".jpg", ".jpeg":
			contentType = "image/jpeg"
		case ".svg":
			contentType = "image/svg+xml"
		case ".woff", ".woff2":
			contentType = "font/woff2"
		default:
			contentType = "text/plain"
		}
		c.Data(http.StatusOK, contentType, data)
	})

	r.NoRoute(func(c *gin.Context) {
		path := c.Request.URL.Path
		data, err := staticFiles.ReadFile(filepath.Join("frontend/dist", path))
		if err != nil {
			// Fallback to index.html for SPA routing
			data, err = staticFiles.ReadFile("frontend/dist/index.html")
			if err != nil {
				c.String(http.StatusNotFound, "File not found")
				return
			}
			c.Data(http.StatusOK, "text/html; charset=utf-8", data)
			return
		}
		// Determine content type
		var contentType string
		switch filepath.Ext(path) {
		case ".js":
			contentType = "application/javascript"
		case ".css":
			contentType = "text/css"
		case ".json":
			contentType = "application/json"
		case ".png":
			contentType = "image/png"
		case ".jpg", ".jpeg":
			contentType = "image/jpeg"
		case ".svg":
			contentType = "image/svg+xml"
		case ".woff", ".woff2":
			contentType = "font/woff2"
		default:
			contentType = "text/plain"
		}
		c.Data(http.StatusOK, contentType, data)
	})

	log.Println("Server starting at http://localhost:8080")
	if err := r.Run(":8080"); err != nil {
		log.Fatalf("Failed to start server: %v", err)
	}
}

func (s *ApplicationStore) load() {
	data, err := os.ReadFile(s.FilePath)
	if err != nil {
		if os.IsNotExist(err) {
			s.Applications = []Application{}
			return
		}
		log.Printf("Failed to read data file: %v", err)
		s.Applications = []Application{}
		return
	}
	if err := json.Unmarshal(data, &s.Applications); err != nil {
		log.Printf("Failed to parse data file: %v", err)
		s.Applications = []Application{}
	}
}

func (s *ApplicationStore) save() error {
	data, err := json.MarshalIndent(s.Applications, "", "  ")
	if err != nil {
		return fmt.Errorf("failed to marshal data: %w", err)
	}
	if err := os.WriteFile(s.FilePath, data, 0644); err != nil {
		return fmt.Errorf("failed to write data file: %w", err)
	}
	return nil
}

// API Handlers

func getApplications(c *gin.Context) {
	c.JSON(http.StatusOK, store.Applications)
}

func createApplication(c *gin.Context) {
	var app Application
	if err := c.ShouldBindJSON(&app); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	app.ID = uuid.New().String()
	now := time.Now()
	app.CreatedAt = now
	app.UpdatedAt = now

	store.Applications = append(store.Applications, app)
	if err := store.save(); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
		return
	}

	c.JSON(http.StatusCreated, app)
}

func updateApplication(c *gin.Context) {
	id := c.Param("id")
	var app Application
	if err := c.ShouldBindJSON(&app); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	for i, a := range store.Applications {
		if a.ID == id {
			app.ID = id
			app.CreatedAt = a.CreatedAt
			app.UpdatedAt = time.Now()
			store.Applications[i] = app
			if err := store.save(); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
			c.JSON(http.StatusOK, app)
			return
		}
	}

	c.JSON(http.StatusNotFound, gin.H{"error": "application not found"})
}

func deleteApplication(c *gin.Context) {
	id := c.Param("id")

	for i, a := range store.Applications {
		if a.ID == id {
			store.Applications = append(store.Applications[:i], store.Applications[i+1:]...)
			if err := store.save(); err != nil {
				c.JSON(http.StatusInternalServerError, gin.H{"error": err.Error()})
				return
			}
			c.JSON(http.StatusOK, gin.H{"message": "deleted"})
			return
		}
	}

	c.JSON(http.StatusNotFound, gin.H{"error": "application not found"})
}

// InitData creates initial data file for testing
func InitData() {
	initialData := []Application{
		{
			ID:        uuid.New().String(),
			Company:   "示例公司",
			Position:  "后端开发实习生",
			URL:       "https://example.com/job/123",
			Salary:    "200-300/天",
			Status:    "已投递",
			ApplyDate: "2024-01-15",
			Interviews: []Interview{
				{Round: "一面", Date: "2024-01-20", Note: "在线面试"},
			},
			Note:      "内推",
			CreatedAt: time.Now(),
			UpdatedAt: time.Now(),
		},
	}
	store.Applications = initialData
	if err := store.save(); err != nil {
		log.Printf("Failed to create initial data: %v", err)
	}
}

// ReadCloser implements io.ReadCloser for embed.FS
type ReadCloser struct {
	io.ReadSeeker
}

func (rc *ReadCloser) Close() error { return nil }
