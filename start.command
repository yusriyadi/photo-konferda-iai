#!/bin/bash
set -e

cd "$(dirname "$0")"
PORT=8080

echo "=================================================="
echo "  Photo Booth — PD IAI Jawa Tengah 2026"
echo "  Menjalankan server lokal di http://localhost:${PORT}"
echo "  Tekan Ctrl+C untuk menghentikan server."
echo "=================================================="

# Buka browser otomatis setelah server siap
(sleep 1 && open "http://localhost:${PORT}") &

python3 -m http.server "${PORT}"
