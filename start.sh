#!/bin/bash

# CodePack Startup Script
echo "🚀 Starting CodePack..."

# Check if Docker is running
if ! docker info > /dev/null 2>&1; then
    echo "❌ Docker is not running. Please start Docker and try again."
    exit 1
fi

# Check if docker-compose.yml exists
if [ ! -f "docker-compose.yml" ]; then
    echo "❌ docker-compose.yml not found. Please run this script from the codepack directory."
    exit 1
fi

# Check if workspace path is set to default
if grep -q "/ABSOLUTE/PATH/TO/YOUR/PROJECT" docker-compose.yml; then
    echo "⚠️  Please update the workspace path in docker-compose.yml before running."
    echo "   Change: /ABSOLUTE/PATH/TO/YOUR/PROJECT"
    echo "   To:     /path/to/your/actual/project"
    exit 1
fi

echo "📦 Building and starting containers..."
docker compose up --build

echo "✅ CodePack is running!"
echo "🌐 Open your browser to: http://localhost:5173"
echo "🔧 API available at: http://localhost:3210"

