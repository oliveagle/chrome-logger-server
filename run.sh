#!/bin/bash

# 构建并运行 Chrome Logger Server

echo "Building Chrome Logger Server..."
go build -o chrome-logger-server ./main.go

if [ $? -eq 0 ]; then
    echo "Starting server on :8080..."
    ./chrome-logger-server
else
    echo "Build failed!"
    exit 1
fi
