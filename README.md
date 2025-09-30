# CodePack v2

A local, containerized tool that turns **any folder** on your machine into **one AI-ready text file** containing the full directory tree and every relevant source file's contents.

> **Core engine**: [Repomix](https://github.com/repomix/repomix) - trusted, maintained, and widely used for codebase packing.

## 🚀 Quick Start

### Prerequisites
- Docker Desktop installed and running
- Git (to clone this repository)

### 1. Clone and Navigate
```bash
git clone https://github.com/kaihedrick/repo-to-text-local.git
cd repo-to-text-local
```

### 2. Start the Application
```bash
# Build and start all containers
docker compose up --build

# Or run in background
docker compose up --build -d
```

### 3. Access the UI
Open your browser and go to: **http://localhost:5173**

## 🎯 How It Works

```
[Browser UI] ──HTTP──> [API Container] ──spawn──> Repomix
                              │
                              ├─ reads selected folder
                              └─ writes packed file
```

## 📋 Two Modes

### **Mode 1: Local Picker** (Recommended)
- ✅ **No Docker mounts required**
- ✅ Select **any folder** on your computer
- ✅ Uses browser's File System Access API
- ✅ Works with any folder, not just mounted directories

### **Mode 2: Mounted Path**
- ⚠️ Requires Docker volume mount configuration
- ⚠️ Limited to folders mounted in Docker
- ⚠️ More complex setup

## 🛠️ Usage

1. **Choose Mode**: Select "Local Picker" (recommended)
2. **Select Folder**: Click "Choose Folder" and pick any directory
3. **Configure Options**:
   - **Style**: Markdown, XML, JSON, or Plain text
   - **Compress**: Enable tree-sitter based compression
   - **Max File Size**: Skip files larger than X MB
   - **Save Location**: App data folder or project folder
4. **Pack**: Click "Pack (Local Picker)"
5. **Download**: Get your AI-ready file!

## 📁 Output Files

Generated files are saved as:
- **Format**: `{folder-name}-packed-{timestamp}.{ext}`
- **Example**: `MyProject-packed-2024-01-15T10-30-45-123Z.md`

### Save Locations:
- **App Data Folder**: `./data/` (recommended, shared across projects)
- **Project Folder**: `{selected-folder}/data/` (project-specific)

## 🔧 Configuration

### Docker Compose Services

```yaml
services:
  api:          # Express backend + Repomix
    ports: ["3210:3210"]
    volumes:
      - ./data:/app/data   # Output directory
  
  web:          # React frontend
    ports: ["5173:5173"]
    environment:
      - VITE_API_BASE=http://localhost:3210
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `WORKSPACE_ROOT` | `/workspace` | Mounted workspace path |
| `OUTPUT_DIR` | `/app/data` | Output directory for packed files |
| `VITE_API_BASE` | `http://localhost:3210` | API base URL |

## 📦 Default Exclusions

The tool automatically excludes:
- `node_modules/`, `.git/`, `build/`, `dist/`
- Binary files, large files (>50MB by default)
- Secrets (`.env`, `.key`, `.pem` files)
- IDE files (`.vscode/`, `.idea/`)
- OS files (`.DS_Store`, `Thumbs.db`)

## 🐛 Troubleshooting

### Common Issues

**1. "Permission denied" errors**
```bash
# Ensure Docker Desktop is running
# Check if ports 3210 and 5173 are available
netstat -an | findstr "3210\|5173"
```

**2. "CORS policy" errors**
```bash
# Restart the web container
docker compose restart web
```

**3. "Target directory not found" (Mounted Path mode)**
- Ensure the path is correctly mounted in `docker-compose.yml`
- Use Local Picker mode instead (recommended)

**4. Files not appearing in output**
- Check file size limits
- Verify file extensions are in the allowlist
- Enable "Include secrets" if needed

### Reset Everything
```bash
# Stop and remove all containers
docker compose down

# Remove all images (fresh start)
docker compose down --rmi all

# Rebuild from scratch
docker compose up --build --no-cache
```

## 🔄 Development

### Making Changes
```bash
# After editing code, restart specific service
docker compose restart api    # Backend changes
docker compose restart web    # Frontend changes

# Or rebuild specific service
docker compose up --build api
```

### View Logs
```bash
# All services
docker compose logs

# Specific service
docker compose logs api
docker compose logs web

# Follow logs in real-time
docker compose logs -f
```

## 📚 API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/healthz` | GET | Health check |
| `/pack` | POST | Pack mounted directory |
| `/pack-upload` | POST | Pack uploaded zip file |
| `/download/:name` | GET | Download packed file |

### Example API Call
```bash
curl -X POST http://localhost:3210/pack-upload \
  -F "zip=@project.zip" \
  -F "style=markdown" \
  -F "compress=false" \
  -F "maxFileSizeMB=50" \
  -F "saveTo=app" \
  -F "folderName=MyProject"
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test with `docker compose up --build`
5. Submit a pull request

## 📄 License

This project is open source. Feel free to use, modify, and distribute.

## 🙏 Acknowledgments

- [Repomix](https://github.com/repomix/repomix) - The core packing engine
- [Docker](https://www.docker.com/) - Containerization platform
- [React](https://reactjs.org/) - Frontend framework
- [Express.js](https://expressjs.com/) - Backend framework

---

**Happy Packing!** 🎉