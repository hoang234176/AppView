#!/bin/bash
# ==============================================================================
# AppView - Trình khởi chạy hệ thống (Menu lựa chọn):
# 1. Khởi động Backend
# 2. Khởi động Backend + Frontend
# 3. Thoát (Quit)
# ==============================================================================

# Đảm bảo đường dẫn môi trường chuẩn trên macOS
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"

# Thư mục gốc dự án (AppView/)
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT_DIR"

# Đặt kích thước cửa sổ Terminal cố định: 190 cột x 30 dòng
osascript \
    -e 'tell application "Terminal" to set number of columns of front window to 190' \
    -e 'tell application "Terminal" to set number of rows of front window to 30' \
    2>/dev/null

# Hàm đóng cửa sổ Terminal khi thoát
close_terminal_window() {
    osascript -e 'tell application "Terminal" to close (first window whose frontmost is true)' 2>/dev/null || \
    osascript -e 'tell application "Terminal" to close front window' 2>/dev/null || \
    kill -9 $PPID 2>/dev/null
}

# Hiển thị Menu lựa chọn
clear
echo "======================================================================"
echo "               🚀 HỆ THỐNG QUẢN LÝ APPVIEW                            "
echo "======================================================================"
echo " Thư mục dự án: $ROOT_DIR"
echo "----------------------------------------------------------------------"
echo "  [1] Khởi động Backend"
echo "  [2] Khởi động Backend + Frontend"
echo "  [3] Thoát (Quit)"
echo "======================================================================"
read -p " Nhập lựa chọn của bạn [1, 2 hoặc 3]: " choice

case "$choice" in
    1)
        START_FRONTEND=0
        ;;
    2)
        START_FRONTEND=1
        ;;
    3)
        echo " [THOÁT] Đang đóng cửa sổ..."
        close_terminal_window
        exit 0
        ;;
    *)
        echo " [LỖI] Lựa chọn không hợp lệ. Vui lòng chạy lại script và chọn 1, 2 hoặc 3."
        sleep 2
        close_terminal_window
        exit 1
        ;;
esac

echo ""
echo "----------------------------------------------------------------------"
echo " Đang chuẩn bị môi trường khởi chạy..."
echo "----------------------------------------------------------------------"

# Dọn dẹp tiến trình cũ nếu còn kẹt trên các port tương ứng
cleanup_ports() {
    local ports=(8090 8080 5002)
    if [ "$START_FRONTEND" -eq 1 ]; then
        ports+=(5173)
    fi
    for port in "${ports[@]}"; do
        pids=$(lsof -tiTCP:$port -sTCP:LISTEN 2>/dev/null)
        if [ -n "$pids" ]; then
            echo " [CLEANUP] Đang dừng tiến trình cũ trên port :$port (PID: $pids)..."
            echo "$pids" | xargs kill -9 2>/dev/null
        fi
    done
}

cleanup_ports
sleep 1

# Dành đúng dòng 30 làm thanh hướng dẫn cố định.
ROWS=30
SCROLL_MAX=29

render_snackbar() {
    tput sc 2>/dev/null
    tput cup 29 0 2>/dev/null
    printf "\033[90mCtrl + C: tắt hệ thống\033[0m\033[K"
    tput rc 2>/dev/null
}

reset_scroll_region() {
    printf "\033[r"
}

set_scroll_region() {
    printf "\033[1;%dr" "$SCROLL_MAX"
    render_snackbar
}

set_scroll_region

# Mảng lưu PID của các tiến trình con
PIDS=()

# Hàm xử lý khi tắt script (Ctrl+C hoặc đóng terminal)
shutdown_all() {
    reset_scroll_region
    echo ""
    echo "======================================================================"
    echo " [SHUTDOWN] Đang dừng tất cả các dịch vụ đang chạy..."
    echo "======================================================================"
    for pid in "${PIDS[@]}"; do
        if kill -0 "$pid" 2>/dev/null; then
            kill "$pid" 2>/dev/null
        fi
    done
    sleep 1
    # Buộc dừng triệt để nếu còn sót
    for pid in "${PIDS[@]}"; do
        if kill -0 "$pid" 2>/dev/null; then
            kill -9 "$pid" 2>/dev/null
        fi
    done
    cleanup_ports
    echo " [SHUTDOWN] Đã tắt toàn bộ dịch vụ an toàn."
    exit 0
}

# Chỉ dừng dịch vụ khi người dùng chủ động ngắt script.
# Không bắt EXIT/WINCH để resize hoặc mở tab Terminal không làm backend thoát.
trap shutdown_all SIGINT SIGTERM

# 1. Khởi chạy Coordinator (:8090 - mở cho mạng LAN/Wi-Fi)
echo " [1/3] Đang khởi chạy Coordinator (:8090)..."
(
    cd "$ROOT_DIR/backend/coordinator" || exit 1
    if [ ! -x "./coordinator" ]; then
        go build -o coordinator ./cmd/coordinator || exit 1
    fi
    exec ./coordinator
) &
PIDS+=($!)
sleep 1

# 2. Khởi chạy Storage (:8080 - mở cho mạng LAN/Wi-Fi)
echo " [2/3] Đang khởi chạy Storage (:8080)..."
(
    cd "$ROOT_DIR/backend/storage" || exit 1
    if [ ! -x "./backend" ]; then
        go build -o backend . || exit 1
    fi
    exec ./backend
) &
PIDS+=($!)
sleep 1

# 3. Khởi chạy Download (:5002 - mở cho mạng LAN/Wi-Fi, không --reload)
echo " [3/3] Đang khởi chạy Download (:5002)..."
PYTHON_CMD="python3"
if [ -x "$ROOT_DIR/backend/download/.venv/bin/python" ]; then
    PYTHON_CMD="$ROOT_DIR/backend/download/.venv/bin/python"
elif [ -x "$ROOT_DIR/backend/download/venv/bin/python" ]; then
    PYTHON_CMD="$ROOT_DIR/backend/download/venv/bin/python"
elif [ -x "$ROOT_DIR/backend/.venv/bin/python" ]; then
    PYTHON_CMD="$ROOT_DIR/backend/.venv/bin/python"
elif [ -x "$ROOT_DIR/.venv/bin/python" ]; then
    PYTHON_CMD="$ROOT_DIR/.venv/bin/python"
fi

(
    cd "$ROOT_DIR/backend/download" || exit 1
    exec "$PYTHON_CMD" -m uvicorn main:app --host 0.0.0.0 --port 5002
) &
PIDS+=($!)

# 4. Khởi chạy Frontend Web (:5173 - chỉ chạy nội bộ localhost) nếu chọn option 2
if [ "$START_FRONTEND" -eq 1 ]; then
    sleep 1
    echo " [4/4] Đang khởi chạy Frontend Web (:5173 - nội bộ localhost)..."
    (
        cd "$ROOT_DIR/frontend/web" || exit 1
        if [ ! -d "./dist" ]; then
            npm run build || exit 1
        fi
        exec npm run preview -- --port 5173
    ) &
    PIDS+=($!)
fi

echo ""
echo "======================================================================"
if [ "$START_FRONTEND" -eq 1 ]; then
    echo " ✅ TOÀN BỘ HỆ THỐNG APPVIEW (BACKEND + FRONTEND) ĐÃ CHẠY THÀNH CÔNG!"
else
    echo " ✅ 3 BACKEND SERVICE APPVIEW ĐÃ KHỞI CHẠY THÀNH CÔNG!"
fi
echo "----------------------------------------------------------------------"
echo "  • Coordinator   : http://0.0.0.0:8090 (WS: /ws/workers, /ws/events - LAN/Wi-Fi)"
echo "  • Storage       : http://0.0.0.0:8080 (Media & Filesystem - LAN/Wi-Fi)"
echo "  • Download      : http://0.0.0.0:5002 (Python Resolver - LAN/Wi-Fi)"
if [ "$START_FRONTEND" -eq 1 ]; then
    echo "  • Frontend Web  : http://localhost:5173 (chỉ chạy nội bộ localhost)"
fi
echo "======================================================================"
echo ""

# Đảm bảo snackbar hiển thị ở dòng cuối sau phần thông báo khởi động.
render_snackbar

# Chờ các tiến trình chạy ngầm
wait
