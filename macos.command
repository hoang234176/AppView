#!/bin/bash

# // THƯ VIỆN VÀ MÔI TRƯỜNG HỆ THỐNG
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# // HẰNG SỐ MÃ MÀU VÀ ĐỊNH DẠNG ANSI
COLOR_RESET=$'\033[0m'
COLOR_BOLD=$'\033[1m'
COLOR_CYAN=$'\033[1;36m'
COLOR_GRAY=$'\033[90m'
COLOR_YELLOW=$'\033[1;33m'
COLOR_GREEN=$'\033[1;32m'
CURSOR_HIDE=$'\033[?25l'
CURSOR_SHOW=$'\033[?25h'
SCREEN_CLEAR=$'\033[2J\033[3J\033[H'

# // HẰNG SỐ PHÍM BẤM ĐIỀU HƯỚNG
KEY_UP_ANSI=$'\x1b[A'
KEY_UP_APP=$'\x1bOA'
KEY_DOWN_ANSI=$'\x1b[B'
KEY_DOWN_APP=$'\x1bOB'
KEY_ESCAPE=$'\x1b'

# // HẰNG SỐ DANH SÁCH MENU LỰA CHỌN
MENU_OPTIONS=(
    "[1] Khởi động Backend (Develop)"
    "[2] Khởi động Backend (Production)"
    "[3] Khởi động Backend + Frontend (Develop)"
    "[4] Khởi động Backend + Frontend (Production)"
    "[5] Build Backend + Frontend"
    "[6] Thoát (Quit)"
)
TOTAL_MENU_OPTIONS=${#MENU_OPTIONS[@]}
LINES_TO_REWIND=$(( TOTAL_MENU_OPTIONS + 2 ))

# // HẰNG SỐ CẤU HÌNH CỔNG MẠNG DỊCH VỤ
PORT_COORDINATOR=8090
PORT_STORAGE=8080
PORT_DOWNLOAD=5002
PORT_FRONTEND=5173

# // BIẾN TRẠNG THÁI PHÍM VÀ LỰA CHỌN
CURRENT_KEY=""
SELECTED_INDEX=0
PIDS=()

# // HÀM VẼ GIAO DIỆN KHUNG MENU BAN ĐẦU
render_menu_ui() {
    local active_index="${1:-0}"
    printf "%s" "$SCREEN_CLEAR"
    echo "======================================================================"
    echo "                  HỆ THỐNG QUẢN LÝ APPVIEW                            "
    echo "======================================================================"
    render_menu_options_only "$active_index"
}

# // HÀM VẼ LẠI CÁC DÒNG MENU KHI DI CHUYỂN CON TRỎ
render_menu_options_only() {
    local active_index="$1"
    local i
    for (( i=0; i<TOTAL_MENU_OPTIONS; i++ )); do
        if [ "$i" -eq "$active_index" ]; then
            printf "  %s%s❯ %s%s\033[K\n" "$COLOR_CYAN" "$COLOR_BOLD" "${MENU_OPTIONS[$i]}" "$COLOR_RESET"
        else
            printf "    %s%s%s\033[K\n" "$COLOR_GRAY" "${MENU_OPTIONS[$i]}" "$COLOR_RESET"
        fi
    done
    echo "======================================================================"
    printf " %sDùng phím %s[↑ / ↓]%s để di chuyển                        %s[Enter]%s để chọn%s\033[K\n" \
        "$COLOR_GRAY" "$COLOR_YELLOW" "$COLOR_GRAY" "$COLOR_GREEN" "$COLOR_RESET"
}

# // HÀM ĐỌC MỘT PHÍM TỪ BÀN PHÍM TƯƠNG THÍCH MACOS
read_single_key() {
    CURRENT_KEY=""
    local key=""
    local rest=""
    IFS= read -rsn1 key < /dev/tty 2>/dev/null || IFS= read -rsn1 key 2>/dev/null
    if [ "$key" = "$KEY_ESCAPE" ]; then
        IFS= read -rsn2 -t 1 rest < /dev/tty 2>/dev/null || IFS= read -rsn2 -t 1 rest 2>/dev/null
        key+="$rest"
    fi
    CURRENT_KEY="$key"
}

# // HÀM DI CHUYỂN CON TRỎ LÊN ĐỂ VẼ LẠI MENU
rewind_menu_lines() {
    printf "\033[%dA" "$LINES_TO_REWIND"
}

# // HÀM IN KHUNG BANNER CANH GIỮA TIÊU ĐỀ LỰA CHỌN
render_centered_banner() {
    local text="$1"
    local width=70
    local len="${#text}"
    local pad=$(( (width - len) / 2 ))
    if [ "$pad" -lt 0 ]; then
        pad=0
    fi
    echo "======================================================================"
    printf "%*s%s%s%s\n" "$pad" "" "$COLOR_CYAN" "$text" "$COLOR_RESET"
    echo "======================================================================"
}

# // HÀM KHỞI CHẠY DỊCH VỤ COORDINATOR
start_coordinator() {
    local mode="${1:-dev}"
    if [ "$mode" = "prod" ] && [ -f "$ROOT_DIR/backend/coordinator/coordinator" ]; then
        (cd "$ROOT_DIR/backend/coordinator" && ./coordinator) &
    elif [ "$mode" = "prod" ] && [ -f "$ROOT_DIR/backend/coordinator/bin/coordinator" ]; then
        (cd "$ROOT_DIR/backend/coordinator" && ./bin/coordinator) &
    else
        (cd "$ROOT_DIR/backend/coordinator" && go run cmd/coordinator/main.go) &
    fi
    PIDS+=($!)
}

# // HÀM KHỞI CHẠY DỊCH VỤ STORAGE
start_storage() {
    local mode="${1:-dev}"
    if [ "$mode" = "prod" ] && [ -f "$ROOT_DIR/backend/storage/backend" ]; then
        (cd "$ROOT_DIR/backend/storage" && ./backend) &
    elif [ "$mode" = "prod" ] && [ -f "$ROOT_DIR/backend/storage/bin/storage" ]; then
        (cd "$ROOT_DIR/backend/storage" && ./bin/storage) &
    else
        (cd "$ROOT_DIR/backend/storage" && go run main.go) &
    fi
    PIDS+=($!)
}

# // HÀM KHỞI CHẠY DỊCH VỤ DOWNLOAD
start_download() {
    local mode="${1:-dev}"
    local python_bin="python3"
    if [ -f "$ROOT_DIR/backend/download/.venv/bin/python" ]; then
        python_bin="$ROOT_DIR/backend/download/.venv/bin/python"
    elif [ -f "$ROOT_DIR/backend/download/venv/bin/python" ]; then
        python_bin="$ROOT_DIR/backend/download/venv/bin/python"
    fi

    if [ "$mode" = "prod" ]; then
        (cd "$ROOT_DIR/backend/download" && "$python_bin" -O -u main.py) &
    else
        (cd "$ROOT_DIR/backend/download" && "$python_bin" -u main.py) &
    fi
    PIDS+=($!)
}

# // HÀM KIỂM TRA BẢN BUILD BACKEND
check_backend_build_exists() {
    if [ ! -f "$ROOT_DIR/backend/coordinator/coordinator" ] && [ ! -f "$ROOT_DIR/backend/coordinator/bin/coordinator" ]; then
        return 1
    fi
    if [ ! -f "$ROOT_DIR/backend/storage/backend" ] && [ ! -f "$ROOT_DIR/backend/storage/bin/storage" ]; then
        return 1
    fi
    return 0
}

# // HÀM KIỂM TRA BẢN BUILD FRONTEND
check_frontend_build_exists() {
    if [ ! -d "$ROOT_DIR/frontend/web/dist" ] || [ ! -f "$ROOT_DIR/frontend/web/dist/index.html" ]; then
        return 1
    fi
    return 0
}

# // HÀM KHỞI CHẠY DỊCH VỤ FRONTEND WEB
start_frontend() {
    local mode="${1:-dev}"
    if [ "$mode" = "prod" ]; then
        (cd "$ROOT_DIR/frontend/web" && npm run preview -- --host 0.0.0.0 --port "$PORT_FRONTEND") &
    else
        (cd "$ROOT_DIR/frontend/web" && npm run dev -- --host) &
    fi
    PIDS+=($!)
}

# // HÀM DỌN DẸP TIẾN TRÌNH CHIẾM DỤNG CỔNG BACKEND
cleanup_backend_ports() {
    local target_ports=("$PORT_COORDINATOR" "$PORT_STORAGE" "$PORT_DOWNLOAD" "$PORT_FRONTEND")
    local port
    for port in "${target_ports[@]}"; do
        local pids
        pids=$(lsof -ti :"$port" 2>/dev/null)
        if [ -n "$pids" ]; then
            kill -9 $pids 2>/dev/null
        fi
    done
}

# // HÀM DỪNG TOÀN BỘ TIẾN TRÌNH CON KHI BẤM CTRL+C
handle_shutdown_backend() {
    local pid
    for pid in "${PIDS[@]}"; do
        if kill -0 "$pid" 2>/dev/null; then
            kill "$pid" 2>/dev/null
        fi
    done
    sleep 1
    for pid in "${PIDS[@]}"; do
        if kill -0 "$pid" 2>/dev/null; then
            kill -9 "$pid" 2>/dev/null
        fi
    done
    cleanup_backend_ports
    exit 0
}

# // HÀM CHỜ DỊCH VỤ SẴN SÀNG THEO CỔNG MẠNG
wait_for_port() {
    local port="$1"
    local count=0
    while [ "$count" -lt 300 ]; do
        if lsof -ti :"$port" >/dev/null 2>&1; then
            return 0
        fi
        sleep 0.1
        (( count++ ))
    done
    return 1
}

# // HÀM XỬ LÝ LỰA CHỌN 1: KHỞI ĐỘNG BACKEND (DEVELOP)
handle_choice_start_backend_dev() {
    cleanup_backend_ports
    trap handle_shutdown_backend SIGINT SIGTERM

    start_coordinator "dev"
    wait_for_port "$PORT_COORDINATOR"

    start_storage "dev"
    wait_for_port "$PORT_STORAGE"

    start_download "dev"
    wait_for_port "$PORT_DOWNLOAD"

    render_centered_banner "ĐÃ KHỞI ĐỘNG 3 BACKEND SERVICE HOÀN TẤT"
    echo ""
    wait
}

# // HÀM XỬ LÝ LỰA CHỌN 2: KHỞI ĐỘNG BACKEND (PRODUCTION)
handle_choice_start_backend_prod() {
    if ! check_backend_build_exists; then
        echo "======================================================================"
        echo " [ERROR] Chưa tìm thấy bản build Backend!"
        echo " Vui lòng chọn mục [5] để build Backend trước khi chạy Production."
        echo "======================================================================"
        echo ""
        read -rsn1 -p " Nhấn Enter để quay lại menu..." < /dev/tty 2>/dev/null
        return 1
    fi

    cleanup_backend_ports
    trap handle_shutdown_backend SIGINT SIGTERM

    start_coordinator "prod"
    wait_for_port "$PORT_COORDINATOR"

    start_storage "prod"
    wait_for_port "$PORT_STORAGE"

    start_download "prod"
    wait_for_port "$PORT_DOWNLOAD"

    render_centered_banner "ĐÃ KHỞI ĐỘNG 3 BACKEND SERVICE PRODUCTION HOÀN TẤT"
    echo ""
    wait
}

# // HÀM XỬ LÝ LỰA CHỌN 3: KHỞI ĐỘNG BACKEND + FRONTEND (DEVELOP)
handle_choice_start_backend_frontend_dev() {
    cleanup_backend_ports
    trap handle_shutdown_backend SIGINT SIGTERM

    start_coordinator "dev"
    wait_for_port "$PORT_COORDINATOR"

    start_storage "dev"
    wait_for_port "$PORT_STORAGE"

    start_download "dev"
    wait_for_port "$PORT_DOWNLOAD"

    start_frontend "dev"
    wait_for_port "$PORT_FRONTEND"

    render_centered_banner "ĐÃ KHỞI ĐỘNG BACKEND + FRONTEND (DEVELOP) HOÀN TẤT"
    echo ""
    wait
}

# // HÀM XỬ LÝ LỰA CHỌN 4: KHỞI ĐỘNG BACKEND + FRONTEND (PRODUCTION)
handle_choice_start_backend_frontend_prod() {
    local missing_build=0
    if ! check_backend_build_exists; then
        missing_build=1
    fi
    if ! check_frontend_build_exists; then
        missing_build=1
    fi

    if [ "$missing_build" -eq 1 ]; then
        echo "======================================================================"
        echo " [ERROR] Chưa tìm thấy bản build của Backend hoặc Frontend Web!"
        echo " Vui lòng chọn mục [5] để build trước khi chạy Production."
        echo "======================================================================"
        echo ""
        read -rsn1 -p " Nhấn Enter để quay lại menu..." < /dev/tty 2>/dev/null
        return 1
    fi

    cleanup_backend_ports
    trap handle_shutdown_backend SIGINT SIGTERM

    start_coordinator "prod"
    wait_for_port "$PORT_COORDINATOR"

    start_storage "prod"
    wait_for_port "$PORT_STORAGE"

    start_download "prod"
    wait_for_port "$PORT_DOWNLOAD"

    start_frontend "prod"
    wait_for_port "$PORT_FRONTEND"

    render_centered_banner "ĐÃ KHỞI ĐỘNG BACKEND + FRONTEND (PRODUCTION) HOÀN TẤT"
    echo ""
    wait
}

# // HÀM XỬ LÝ LỰA CHỌN 5: BUILD BACKEND + FRONTEND
handle_choice_build_all() {
    render_centered_banner "${MENU_OPTIONS[4]}"
    echo ""

    (cd "$ROOT_DIR/backend/coordinator" && go build -o coordinator cmd/coordinator/main.go)
    (cd "$ROOT_DIR/backend/storage" && go build -o backend main.go)
    (cd "$ROOT_DIR/frontend/web" && npm run build)

    echo ""
    render_centered_banner "ĐÃ BUILD BACKEND + FRONTEND THÀNH CÔNG"
    echo ""
    read -rsn1 -p " Nhấn phím bất kỳ để tiếp tục..." < /dev/tty 2>/dev/null
    echo ""
}

# // HÀM THAY ĐỔI KÍCH THƯỚC CỬA SỔ TERMINAL KÉO HẾT MÀN HÌNH
maximize_terminal_window() {
    osascript -e '
        try
            tell application "Finder" to set screenBounds to bounds of window of desktop
            tell application "Terminal" to set bounds of front window to screenBounds
        on error
            tell application "Terminal" to set bounds of front window to {0, 0, 3840, 2160}
        end try
    ' 2>/dev/null &
}

# // HÀM ĐÓNG TAB TERMINAL HIỆN TẠI
close_current_terminal_tab() {
    osascript -e 'tell application "Terminal" to close (selected tab of front window)' 2>/dev/null || \
    osascript -e 'tell application "Terminal" to close front window' 2>/dev/null || \
    kill -9 "$PPID" 2>/dev/null
}

# // HÀM XỬ LÝ LỰA CHỌN 6: THOÁT
handle_choice_quit() {
    close_current_terminal_tab
    exit 0
}

# // HÀM VÒNG LẶP ĐIỀU HƯỚNG TƯƠNG TÁC BẰNG PHÍM MŨI TÊN
run_interactive_menu() {
    SELECTED_INDEX=0
    printf "%s" "$CURSOR_HIDE"

    render_menu_ui "$SELECTED_INDEX"

    while true; do
        read_single_key
        case "$CURRENT_KEY" in
            "$KEY_UP_ANSI"|"$KEY_UP_APP"|"k"|"K")
                (( SELECTED_INDEX = (SELECTED_INDEX - 1 + TOTAL_MENU_OPTIONS) % TOTAL_MENU_OPTIONS ))
                rewind_menu_lines
                render_menu_options_only "$SELECTED_INDEX"
                ;;
            "$KEY_DOWN_ANSI"|"$KEY_DOWN_APP"|"j"|"J")
                (( SELECTED_INDEX = (SELECTED_INDEX + 1) % TOTAL_MENU_OPTIONS ))
                rewind_menu_lines
                render_menu_options_only "$SELECTED_INDEX"
                ;;
            ""|$'\n'|$'\r')
                break
                ;;
        esac
    done

    printf "%s" "$CURSOR_SHOW"
}

# // HÀM ĐIỀU PHỐI VÀ XỬ LÝ LỰA CHỌN CỦA NGƯỜI DÙNG
handle_user_choice() {
    local choice="$1"
    printf "%s" "$SCREEN_CLEAR"
    if [ "$choice" -ge 0 ] && [ "$choice" -le 3 ]; then
        maximize_terminal_window
    fi
    case "$choice" in
        0)
            handle_choice_start_backend_dev
            ;;
        1)
            handle_choice_start_backend_prod
            ;;
        2)
            handle_choice_start_backend_frontend_dev
            ;;
        3)
            handle_choice_start_backend_frontend_prod
            ;;
        4)
            handle_choice_build_all
            ;;
        5)
            handle_choice_quit
            ;;
    esac
}

# // HÀM MAIN CHẠY
main() {
    cd "$ROOT_DIR" || exit 1
    while true; do
        run_interactive_menu
        handle_user_choice "$SELECTED_INDEX"
    done
}

main "$@"
