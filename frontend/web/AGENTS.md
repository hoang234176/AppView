# Web — Agent Instructions

## 1. Quy tắc CSS & Styling
- **Tính cô lập (Scope Isolation)**: Mỗi file `.css` sẽ và chỉ viết CSS cho chính component/file hiện tại tương ứng.
- **Không lấn ranh giới (Boundary Isolation)**:
  - Tuyệt đối không viết CSS tác động hoặc áp đặt thuộc tính lên các **component con**.
  - Tuyệt đối không viết CSS vượt rào can thiệp lên các **component cha hoặc bậc cao hơn**.
- **Quy tắc Padding & Margin tuyệt đối (User Mandatory Rule)**:
  - TUYỆT ĐỐI KHÔNG tự ý thêm hoặc tăng `padding` hay `margin` vào bất kỳ thành phần nào (container, layout, thẻ mục, nút bấm, khối nội dung, v.v.) nếu người dùng không yêu cầu hoặc chưa cho phép rõ ràng.
  - Luôn giữ padding/margin ở mức 0 hoặc đúng chính xác theo chỉ định của người dùng.

## 2. Quy tắc Dark / Light Mode Tự động
- **Tự động theo hệ thống**: Ứng dụng tự động chuyển đổi giao diện sáng/tối theo cài đặt của hệ điều hành thông qua script chống chớp trắng (anti-FOUT) trong `index.html` và `ThemeProvider` tại `main.jsx`.
- **Chống chớp trắng (Anti-FOUT)**:
  - Thẻ `<head>` trong `index.html` chứa script phát hiện và gắn `.dark` đồng bộ trước khi trình duyệt render frame đầu tiên.
  - `main.css` thiết lập màu nền gốc cho `html` và `html.dark` tương ứng.
- **Yêu cầu bắt buộc khi tạo hoặc sửa đổi**:
  - Mọi khối UI (components, layouts) khi thêm mới hoặc chỉnh sửa **bắt buộc phải kiểm tra và hỗ trợ đầy đủ cả 2 chế độ Sáng (Light) và Tối (Dark)**.
  - Sử dụng class Tailwind với tiền tố `dark:...` hoặc selector `:is(.dark, :root.dark) .ten-class` trong file CSS cô lập của component.
  - Tuyệt đối không hardcode duy nhất một màu cố định gây lệch tông khi chuyển chế độ giao diện.

## 3. Quy tắc Cuộn & Layout
- Khung hình ứng dụng cố định toàn trang (`html, body, #root` có `overflow: hidden; height: 100%; height: 100dvh`).
- Thanh cuộn chỉ xuất hiện và cuộn độc lập bên trong vùng nội dung chính của `MainLayout` (`.main-content`).
- `.main-content`: Bắt đầu ngay dưới Header cách 1rem, sử dụng thanh cuộn mỏng tinh tế tự nhiên của hệ thống, không đè lấn nội dung và không bao giờ bị chui vào Header.
- Windows & các nền tảng: Hiển thị mỏng, tinh tế, tự động tương thích Dark/Light mode.

## 4. Quy tắc Responsive & Đa Nền Tảng (Mobile, Tablet, Windows)
- **Quản lý trạng thái Provider tại Root**: Toàn bộ Root Providers (`ThemeProvider`, `LayoutProvider`) được đặt tại [main.jsx](file:///Users/hoang/Projects/AppView/frontend/web/src/main.jsx) bọc ngoài `<App />`, giữ cho [App.jsx](file:///Users/hoang/Projects/AppView/frontend/web/src/App.jsx) thuần khiết làm Application Shell.
- **Desktop (>= 768px)**: Sidebar mặc định chiếm `25%` chiều ngang khung app (cho phép kéo giãn tùy chỉnh từ tối thiểu `15%` đến tối đa `40%`, nhấp đúp vào thanh phân cách để khôi phục về `25%`).
- **Mobile & Tablet (< 768px)**:
  - Sidebar tự động chuyển thành Drawer trượt từ cạnh trái với hiệu ứng animation mượt mà.
  - Khi mở Drawer, hiển thị lớp phủ mờ (`.sidebar-overlay`) phía sau; nhấp vào overlay hoặc nút đóng sẽ thu Sidebar lại.
  - Header tự động hiển thị nút Hamburger để bật/tắt Sidebar.
- **Hỗ trợ Safe Area & Dynamic Viewport**:
  - Luôn sử dụng `height: 100dvh` để tránh lỗi tràn/vỡ layout khi thanh địa chỉ di động co giãn.
  - Thêm padding `env(safe-area-inset-top)` và `env(safe-area-inset-bottom)` cho Header và Content.

## 5. Quy tắc Header & Nút Điều Hướng
- **Thanh Header**: Nằm trong luồng bố cục bình thường (`height: calc(44px + 1vw); flex-shrink: 0; padding-bottom: 1vw;`), nền màu phẳng thuần nhất (`background-color: #ffffff` cho Light Mode, `#1f1f1f` cho Dark Mode). Không đè lên `main-content`, cách `main-content` một khoảng đệm chuẩn `1vw` (`MainLayout` giữ `gap: 0`).
- **Phân chia khu vực Header**:
  - `.header-left-zone`: Tối đa `40%` (`max-width: 40%`), chứa nút mobile (nếu có), viên thuốc `< >` và vùng dành cho tên thư mục sau này.
  - `.header-right-zone`: Tối đa `60%` (`max-width: 60%`), dồn sát về bên phải (`margin-left: auto`), chứa các nút thao tác độc lập (Tìm kiếm, Lọc, Tùy chọn, Download). Các nút chỉ chiếm kích thước thực, không bị kéo giãn.
  - Khoảng cách hình học chuẩn: `[Mép trái màn hình -> Sidebar] = [Sidebar -> Nút < >] = 1vw` (Sidebar có `margin-right: 1vw`, `.main-header` và `.main-content` có `padding-left: 0` để nút `< >` sát mép trái của Header không bị thò lồi mẩu nền thừa).
  - `.main-header` và `.main-content`: Đặt `padding-right: 0` để mép ngoài của các phần tử bên phải (nút Tìm kiếm, nội dung) đối xứng chuẩn xác 1:1 với mép trái của Sidebar thông qua `padding: 1vw` của `body`. `.main-content` sử dụng `padding-bottom: calc(0.5vw + env(safe-area-inset-bottom, 0))` để đồng bộ khoảng thở đáy.
- **Nút & Khối Viên Thuốc (Pill) trong Header**:
  - Dùng màu nền và viền đồng bộ chuẩn theo Sidebar: Light Mode `#fafafa` (viền `#e2e8f0`), Dark Mode `#1c1c1c` (viền `#2e2e2e`).
  - Cụm nút hành động bên phải (`FilterButton`, `MoreButton`, `DownloadButton`, `SearchPill`): Con trỏ chuột sử dụng `cursor: default`. Khi hover, màu nền chuyển xám nhẹ tinh tế (Light: `#f0f0f0`, Dark: `#333333`).
  - Nút Tìm kiếm (`SearchPill`): Trên Desktop Web, giữ nguyên 100% chiều cao của Header. Trạng thái đóng là hình tròn hoàn hảo đồng bộ với các nút, khi click mở rộng sang trái thành thanh viên thuốc `220px` với viền xanh macOS đè nội tuyến kết hợp giữ nguyên gờ phản quang giọt nước (`border-color: #007aff; box-shadow: inset 0 0 0 1px #007aff, inset 0 1px ...`), tự động focus input `placeholder="Search"`. Icon kính lúp giữ kích thước cố định 16px rõ nét ở bên trái, không bị co giật. Khi đóng, thanh search trượt co lại êm ái 2 chiều về nút tròn ban đầu. Nhấn Escape hoặc click ra ngoài (khi ô trống) sẽ đóng lại.
  - Hiệu ứng viền sáng nhẹ kiểu giọt nước ở mép bo tròn sử dụng `box-shadow: inset` (Light: `inset 0 1px 1px 0 rgba(255, 255, 255, 0.8)`, Dark: `inset 0 1px 0.5px 0 rgba(255, 255, 255, 0.2)`).
  - Tạm thời thuần UI trình bày, không gắn bất kỳ hàm xử lý hay logic điều hướng nào; con trỏ chuột giữ mặc định `cursor: default`.

## 6. Quy tắc Thành phần Xổ xuống (Accordion / Collapsible) & Form Hàng mục
- **Nguyên tắc đóng kín tuyệt đối (Zero-Leak Principle)**:
  - Khi component ở trạng thái đóng (`isExpanded === false`), thẻ phải khép kín 100% phẳng đẹp, không được để lộ bất kỳ khoảng hở chiều cao, `border`, `padding`, hay dải nền thừa nào.
  - Tuyệt đối không sử dụng CSS `grid-template-rows: 0fr` nếu phần tử con bên trong vẫn còn giữ `padding` hoặc `border-top` cố định, vì grid track không thể triệt tiêu được padding/border, sẽ gây lẹm dải nền thừa và kích hoạt thanh cuộn ngang rác (`overflow-x`).
  - Sử dụng cơ chế render có điều kiện `{isExpanded && (...)}` hoặc triệt tiêu hoàn toàn `padding` và `border` khi đóng, đảm bảo khi đóng thì hàng mục hiển thị chuẩn xác như một hàng đơn tĩnh macOS.
- **Phong cách hàng mục macOS (Settings Grouped Rows)**:
  - Header hàng mục gồm: icon squircle sắc nét (`28px` - `30px`, `border-radius: 7px`) bên trái, tên mục rõ ràng (không gắn các badge trạng thái thừa khi chưa yêu cầu), và mũi tên `ChevronRight` mỏng bên phải xoay `90°` khi mở.
  - Khung Card bo góc `12px` - `14px`, màu nền đồng bộ hệ thống (Light: `#fafafa`, Dark: `#1c1c1c`).
  - Các ô input không được tự ý gán giá trị mặc định khi người dùng chưa yêu cầu; chỉ sử dụng `placeholder` gợi ý mờ.

## 7. Quy tắc Quản lý & Vẽ Icon (Icon Management & Pure SVG)
- **Tuyệt đối không dùng icon hệ thống / thư viện ngoài**: Nghiêm cấm sử dụng icon của hệ điều hành, emoji hệ thống, hoặc cài đặt/import thư viện icon bên ngoài (như Lucide, Heroicons, FontAwesome, SF Symbols).
- **100% Vector SVG tự vẽ tay thuần**: Mọi icon trong dự án đều phải được viết bằng mã thẻ SVG thuần (`<svg>`, `<path>`, `<circle>`, `<rect>`) với `viewBox`, hỗ trợ kế thừa `className` và `{...props}`.
- **Tách file độc lập tại `src/assets/icons/`**: Mỗi icon bắt buộc là một component React riêng biệt lưu trong `frontend/web/src/assets/icons/` (ví dụ: `ServerIcon.jsx`, `CookieIcon.jsx`, `FacebookIcon.jsx`...), tuyệt đối không viết mã SVG trực tiếp bên trong component giao diện.

## 8. Quy tắc Xử lý Bất đồng bộ (Async / Await Error Handling)
- **Luôn sử dụng cấu trúc `try...catch...finally` đầy đủ cho mọi tác vụ bất đồng bộ**: Mọi hàm, hành động hoặc luồng xử lý bất đồng bộ (`async`/`await`, gọi API mạng, Network Request, Coordinator RPC, v.v.) trong `frontend/web` bắt buộc phải được bọc trong cấu trúc đầy đủ `try...catch...finally`.
- **Trách nhiệm cụ thể của từng khối**:
  - `try`: Chứa logic gọi bất đồng bộ chính.
  - `catch`: Bắt và xử lý toàn bộ lỗi/ngoại lệ phát sinh, thông báo trạng thái lỗi rõ ràng (alert, thông báo UI), tuyệt đối không để sót unhandled rejection.
  - `finally`: Bắt buộc giải phóng, hoàn nguyên hoặc làm sạch các cờ trạng thái xử lý (như tắt loading `setLoading(false)`, `setIsConnecting(false)`, `setIsSaving(false)`, v.v.), đảm bảo giao diện luôn được mở khóa và không bao giờ bị treo cứng ở trạng thái chờ kể cả khi xảy ra lỗi.

## 9. Quy tắc Thông báo Lỗi & Kết nối Server (Server Connection & Notification Rules)
- **Bắt buộc kích hoạt thông báo lỗi trong khối `catch`**:
  - Mọi tác vụ bất đồng bộ, gọi API mạng hoặc kiểm tra kết nối khi có lỗi phát sinh trong khối `catch` **bắt buộc phải kích hoạt thẻ thông báo lỗi** thông qua `triggerNotification({ type: 'error', title: ..., message: ... })`. Tuyệt đối không chỉ ghi log console hoặc nuốt lỗi âm thầm.
  - Luôn đảm bảo khối `finally` giải phóng các cờ trạng thái (như tắt `isConnecting`, `isLoading`).
- **Xử lý kiểm tra kết nối khi khởi động (Initial Server Check)**:
  - Khi mở ứng dụng, nếu kết nối tới server đã lưu bị lỗi/thất bại: kích hoạt ngay thẻ thông báo lỗi tức thì (`triggerNotification`), đồng thời mở bảng `ServerConnectionModal` và tự động điền lại giá trị Host & Port cũ.
- **Xác thực dữ liệu đầu vào (Validation & Missing Inputs)**:
  - Khi người dùng nhập thiếu dữ liệu (để trống Host hoặc Port) hoặc sai định dạng: kích hoạt ngay thẻ thông báo lỗi tương ứng (`type: 'error'`) để phản hồi trực quan cho người dùng, ngăn chặn gửi request rác lên server.
- **Quy tắc Trạng thái Phiên Làm việc (Session State & 3 Services Config)**:
  - Cấu trúc cấu hình server trong phiên (`serverConfig`) được tạo sẵn 3 cặp key: `coordinator`, `download`, `storage`.
  - Mọi thao tác gọi server trong suốt phiên làm việc phải thông qua trạng thái phiên (`serverConfig`), không đọc trực tiếp từ `localStorage`.
  - Chỉ khi kết nối thành công (`result.ok === true`), giá trị input mới được phép cập nhật vào `serverConfig` của phiên và lưu vào `localStorage` (nếu có yêu cầu lưu).
  - Khi kết nối thất bại (nhập sai / lỗi mạng): tuyệt đối không cập nhật `serverConfig`, không lưu vào `localStorage`, giữ nguyên input cho người dùng và kích hoạt thông báo lỗi tức thì.
- **Quy tắc Từ ngữ Hiển thị (UI Terminology Invariant)**:
  - Từ ngữ "Coordinator" chỉ được sử dụng trong mã logic, tên biến/hàm (`checkCoordinatorHealth`, `coordinatorApi.js`) hoặc tài liệu kỹ thuật nội bộ.
  - Tuyệt đối không để từ "Coordinator" xuất hiện trên bất kỳ thành phần giao diện người dùng nào (tiêu đề, nhãn, thông báo popup, modal, placeholder); luôn sử dụng từ "Server" cho các chuỗi hiển thị ra UI.

## 10. Quy tắc Tách biệt Logic vào `src/hooks/` (Logic & Presentation Isolation)
- **File `.jsx` thuần túy hiển thị giao diện**:
  - Các file component `.jsx` chỉ chịu trách nhiệm render cây DOM/JSX và gắn kết các sự kiện/props.
  - Tuyệt đối không viết logic nghiệp vụ phức tạp, thuật toán tính toán, xử lý bất đồng bộ, hiệu ứng đo đạc DOM hay quản lý state nặng trực tiếp bên trong thân hàm component `.jsx`.
- **Tập trung hóa logic trong `src/hooks/`**:
  - Toàn bộ logic tính toán dữ liệu, API calls, effect và state tương tác phải được trừu tượng hóa và đóng gói thành các **Custom Hook** đặt trong thư mục `src/hooks/` (tạo file hoặc thư mục con tương ứng với tính năng).
- **Quy ước Component**:
  - Component `.jsx` chỉ import và gọi custom hook tương ứng để nhận về dữ liệu (`state`) và các hàm hành động (`handlers`) đã được xử lý hoàn chỉnh sẵn sàng để hiển thị.

## 11. Quy chuẩn Loading Overlay & Tuyệt đối Cấm Dùng Blur (No-Blur Invariant)
- **Độ phủ màu nền thống nhất (Overlay Background Opacity)**:
  - Mọi lớp phủ loading che khu vực/card trong ứng dụng (như khi đổi Drive trong Sidebar, hay khi bấm Save trong Settings) bắt buộc thống nhất sử dụng màu nền phẳng với độ phủ `0.7` (70% opacity):
    - Light mode: `rgba(250, 250, 250, 0.7)`
    - Dark mode: `rgba(28, 28, 28, 0.7)`
- **Tuyệt đối không bao giờ sử dụng hiệu ứng làm mờ (Never Use Blur / Backdrop-Filter)**:
  - Nghiêm cấm hoàn toàn việc sử dụng `backdrop-filter: blur(...)` hoặc `filter: blur(...)` cho các lớp phủ loading.
  - Lý do: Hiệu ứng blur buộc GPU phải rasterize và tính toán lại ma trận điểm ảnh liên tục trên diện rộng, gây tụt khung hình (tụt FPS), giật lag và hao tổn tài nguyên phần cứng. Mọi overlay loading chỉ được phép sử dụng màu nền bán trong suốt đơn thuần (`rgba`).

## 12. Quy tắc Bảo mật Cookies (Never Store Cookies in LocalStorage)
- **Tuyệt đối không lưu trữ dữ liệu Cookie mạng xã hội trong `localStorage` hay bất kỳ bộ nhớ client-side lâu dài nào**:
  - Dữ liệu Cookie đăng nhập (Netscape Cookie, session token của Facebook, YouTube, TikTok, v.v.) là thông tin định danh nhạy cảm cao, có nguy cơ bị rò rỉ nếu lưu trong `localStorage`.
  - Trên giao diện Frontend Web, dữ liệu Cookie chỉ được lưu tạm thời trong bộ nhớ phiên làm việc (in-memory React state) để phục vụ nhập liệu và kiểm tra hợp lệ.
  - Mọi thao tác lưu trữ vĩnh viễn Cookie chỉ được phép thực hiện trên máy chủ (Backend Storage Worker tại `~/.tmp-appview/cookies/` thông qua RPC Server được bảo vệ).

## 13. Quy tắc Tinh gọn Mã nguồn & Cấm Mã / Dữ liệu Rác (Zero Dead-Code Invariant)
- **Luôn kiểm tra và loại bỏ hàm, thư viện, import, CSS không dùng (User Mandatory Rule)**:
  - Bắt buộc kiểm tra và loại bỏ hoàn toàn các hàm không gọi, biến không dùng, import thư viện thừa (`no-unused-vars`) và các class/thuộc tính CSS rác không còn sử dụng.
  - Trước khi kết thúc bất kỳ thay đổi nào trên web, **bắt buộc chạy `npm run lint`** để quét sạch toàn bộ lỗi tham chiếu biến trước khi khởi tạo (TDZ/ReferenceError), lỗi React Hooks và mã rác, đảm bảo kết quả linting trả về 0 errors và 0 warnings.
- **Không lưu trữ dữ liệu Mock rác trong mã nguồn**: Tuyệt đối không để lại các biến, hằng số mock rỗng (như `SAMPLE_MOCK_COOKIES`) hay dữ liệu giả lập không còn sử dụng trong mã nguồn production.
- **Tập trung hóa cổng giao tiếp API & Phân rã Domain (Single Source of Truth & Modular API)**:
  - `src/api/api.js` là nơi lưu trữ tập trung duy nhất toàn bộ các biến cấu hình API (Endpoints, HTTP Methods, Default Timeouts) và đóng vai trò gateway re-export.
  - Toàn bộ các hàm xử lý API được phân tách thành các module chuyên biệt theo từng chức năng (`serverApi.js`, `cookieApi.js`, `folderApi.js`, `itemActionApi.js`, `mediaApi.js`).
  - Các file chức năng lấy biến cấu hình API thông qua import từ `./api.js` thay vì tự khai báo riêng lẻ. Không tạo các file proxy/re-export dư thừa (như `apiCoordinator.js`).
- **Không giữ các file CSS rỗng**: Mọi file `.css` phải gắn liền với component đang hoạt động và có nội dung styling thực tế. Không để lại các file stylesheet rỗng (chỉ chứa comment) trong ứng dụng.
- **Icon thuần khiết**: 100% icon bắt buộc là component tách biệt trong `src/assets/icons/`, tái sử dụng tối đa các icon đã có (như `XCloseIcon`), nghiêm cấm viết thẻ `<svg>` inline trong JSX.

## 14. Quy tắc Ngôn ngữ Giao diện 100% Tiếng Anh (100% English UI Invariant)
- **Hiển thị 100% Tiếng Anh**: Toàn bộ nhãn UI (labels), các thẻ thông báo nổi (toast notifications: title, message), cửa sổ hộp thoại (modals/dialogs), placeholder, tiêu đề trợ năng (`title`, `aria-label`), thông báo lỗi và trạng thái rỗng (empty states) trên giao diện người dùng bắt buộc hiển thị hoàn toàn bằng Tiếng Anh chuẩn (chuẩn hóa ngữ pháp, súc tích, chuyên nghiệp như macOS).
- **Tuyệt đối không pha trộn Tiếng Việt trên UI**: Nghiêm cấm hiển thị chuỗi văn bản Tiếng Việt trong các component giao diện người dùng, thông báo hệ thống và phản hồi lỗi từ backend trả về client.

## 15. Quy tắc Con trỏ Chuột Desktop macOS (No-Pointer Cursor / Native Desktop Invariant)
- **Tuyệt đối không sử dụng `cursor: pointer`**: Nghiêm cấm đặt `cursor: pointer` (hình bàn tay chỉ ngón 👆) trên bất kỳ thành phần nào của ứng dụng (nút bấm, card thư mục, mục cây thư mục, thẻ ảnh/video, context menu items, icon tabs...).
- **Luôn dùng con trỏ mặc định hệ thống (`cursor: default`)**: Toàn bộ các tương tác nhấp chọn trên giao diện phải sử dụng con trỏ mũi tên mặc định (`cursor: default` ↖️) nhằm đảm bảo trải nghiệm ứng dụng desktop macOS nguyên bản.
- **Ngoại lệ chuẩn**: Chỉ sử dụng `cursor: text` cho các ô nhập văn bản (`input`, `textarea`) và `cursor: not-allowed` cho các phần tử ở trạng thái bị vô hiệu hóa (`disabled`).

## 16. Quy tắc Thiết kế Hàm Tinh sạch & Kiến trúc Mở rộng (Decomposition & Extensibility Invariant)
- **Cấm ôm đồm, nhồi nhét logic vào một function (No Monolithic / Bloated Functions)**:
  - Tuyệt đối không nhồi nhét toàn bộ luồng xử lý vào một hàm lớn. Không viết các hàm xử lý cồng kềnh, ôm đồm nhiều trách nhiệm (trên 30-40 dòng gộp chung validation, API dispatch, UI state, xử lý lỗi, side-effects).
  - **Bắt buộc tách hàm theo chức năng nhỏ (Small Single-Purpose Functions)**: Luôn phân rã logic thành các hàm con nhỏ chuyên biệt, mỗi hàm chỉ đảm nhận một nhiệm vụ duy nhất (Single Responsibility Principle) như: kiểm tra hợp lệ dữ liệu (`validate...`), chuẩn hóa đường dẫn (`sanitize...`), gửi API (`execute...`), xử lý sự kiện giao diện (`dispatch...`).
- **Phân tích Khả năng Mở rộng — Cấm Code bẩn / Chắp vá (Design for Extensibility, Zero Dirty Code)**:
  - Khi thiết kế tính năng (như sao chép/dán nhiều mục), bắt buộc phân tích lộ trình mở rộng toàn diện của hệ thống (mở rộng từ Folder sang Picture, Video, File hỗn hợp, thao tác Cut, Move, Delete, Batch Download).
  - Tuyệt đối không hardcode chắp vá, nhồi nhét `if/else` chằng chịt tạm thời chỉ để giải quyết tình huống trước mắt.
  - Phải tách biệt rõ ràng theo từng domain chức năng riêng biệt (`folderShortcuts.js`, `pictureShortcuts.js`, `videoShortcuts.js`, `selectionShortcuts.js`). Khi mở rộng sang tính năng của loại tệp mới (ảnh/video), mã nguồn của thư mục phải được giữ nguyên vẹn 100%, không bị ảnh hưởng hay sửa đổi ngoài ý muốn (Open-Closed Principle).
- **Tái sử dụng tối đa qua Pure Helpers / Dedicated Services**:
  - Mọi luồng lặp tuần tự (batch processing), xử lý xung đột, gửi API Coordinator hoặc refresh giao diện phải được trích xuất thành các function độc lập, có tham số rõ ràng và tái sử dụng được ở nhiều ngữ cảnh (Hooks, Contexts, Shortcuts, Context Menus).
  - Toàn bộ kết nối WebSocket thời gian thực tới Coordinator (`/ws/events`) phải được quản lý tập trung và duy nhất qua Singleton `eventsService.js` trong `src/services/`. Nghiêm cấm các Hooks tự mở kết nối `new WebSocket()` riêng lẻ gây lãng phí tài nguyên và phân mảnh sự kiện.
  - Toàn bộ các hàm tái sử dụng bất đồng bộ bắt buộc tuân thủ cấu trúc `try...catch...finally` (Quy tắc 8).

## 17. Quy tắc Tầng Dịch Vụ Nghiệp Vụ (Headless Service & 4-Tier Architecture Invariant)
- **Tuyệt đối cấm dùng React Hooks & JSX trong `src/services/` (100% Headless & Pure JS)**:
  - Toàn bộ các module trong `src/services/` bắt buộc là JavaScript thuần (Pure JS).
  - Nghiêm cấm import React, React Hooks (`useState`, `useEffect`, `useCallback`, `useRef`, v.v.) hay viết bất kỳ thẻ JSX nào bên trong `src/services/`.
  - Tầng Service phải độc lập hoàn toàn với vòng đời UI của React để đảm bảo khả năng kiểm thử đơn vị (Unit Test) tốc độ cao, khả năng chạy trong background WebWorker hoặc tái sử dụng trên môi trường Desktop (Tauri/Electron) mà không phụ thuộc vào React DOM.
- **Ranh giới phân định 4 tầng kiến trúc (Clear 4-Tier Separation of Concerns)**:
  - **Tầng API (`src/api/`)**: Đóng vai trò cổng giao tiếp mạng thuần túy (Network I/O). Chỉ gửi request (Fetch) và nhận raw data về. Không chứa logic nghiệp vụ, không biến đổi dữ liệu hay lọc dữ liệu.
  - **Tầng Service (`src/services/`)**: Đóng vai trò bộ não nghiệp vụ (Business Service Layer). Nhận raw data từ `api/`, thực hiện validate, chuẩn hóa cấu trúc dữ liệu (data transformation), tính toán thuật toán, phân loại xung đột (conflict checking), và quản lý WebSocket Singleton (`eventsService.js`).
  - **Tầng Hook (`src/hooks/`)**: Đóng vai trò cầu nối với giao diện (UI State & Lifecycle Layer). Gọi `services/` hoặc `contexts/`, lưu dữ liệu đã xử lý vào React State (`useState`), quản lý cờ trạng thái loading/error, và đăng ký/hủy lắng nghe sự kiện từ Service.
  - **Tầng Presentation (`src/components/` - JSX)**: Đóng vai trò hiển thị thuần túy. Chỉ gọi hooks để nhận state và handlers để render giao diện, không chứa bất kỳ logic tính toán nghiệp vụ hay gọi API trực tiếp.
- **Tuyệt đối cấm Hook nhận / gọi trực tiếp Tầng API (`src/api/`) (No Direct API Invariant in Hooks)**:
  - Mọi Custom Hook (`src/hooks/`) bắt buộc chỉ được giao tiếp thông qua Tầng Service (`src/services/`) hoặc Tầng Context (`src/contexts/`), tuyệt đối không được `import` hoặc gọi trực tiếp các hàm từ `src/api/` (như `createFolderApi`, `confirmDownloadV2Api`, `fetchImageBlobApi`, v.v.).
  - Tầng Hook chỉ tập trung vào React State, Lifecycle và Event Handlers. Mọi thao tác I/O mạng phải được bao bọc an toàn và chuẩn hóa dữ liệu qua Tầng Service trước khi đưa vào Hook.
- **Chuẩn hóa hợp đồng dữ liệu trả về (Standardized Result Contract)**:
  - Mọi hàm bất đồng bộ trong `src/services/` bắt buộc tuân thủ cấu trúc `try...catch...finally` (Quy tắc 8).
  - Luôn trả về kết quả chuẩn hóa dạng object: `{ ok: boolean, data?: any, error?: string }` (100% Tiếng Anh chuẩn theo Quy tắc 14), tuyệt đối không để lọt lỗi unhandled rejection làm crash ứng dụng.
- **WebSocket Singleton Invariant**:
  - Mọi kết nối thời gian thực tới Coordinator (`/ws/events`) bắt buộc được quản lý duy nhất qua Singleton `eventsService.js`. Nghiêm cấm các Hooks hoặc Component tự mở thêm kết nối `new WebSocket()` riêng lẻ.

## 18. Quy tắc Chuẩn hóa Phản hồi API (API Response Envelope Invariant)
- **Cấu trúc bao gói duy nhất (OOP Response Envelope)**:
  - Toàn bộ các API JSON từ Backend (Coordinator / Storage) trả về Frontend bắt buộc phải tuân theo cấu trúc bao gói chuẩn duy nhất:
    ```json
    {
      "status": "success" | "error",
      "message": "Human readable status message in English",
      "data": { ... } | [ ... ] | null,
      "code": "ERROR_CODE"
    }
    ```
- **Quy tắc phân loại kiểu dữ liệu `data`**:
  - **Dạng danh sách (Collection / List)**: `data: [...]` (mảng rỗng `[]` nếu không có phần tử).
  - **Dạng thực thể / Kết quả thẩm định (Single Item / Verification Result)**: `data: { ... }`.
  - **Dạng thao tác hành động không sinh dữ liệu mới (Void Action)**: `data: null`.
- **Phía Backend**: Bắt buộc dùng `WriteSuccess(w, status, msg, data)` và `WriteError(w, status, msg, code...)` (tại `internal/httpapi/response.go` và `v2/response.go`), nghiêm cấm dùng `writeJSON` tự do trả về struct phẳng (flat payload).
- **Phía Frontend**:
  - Tầng `src/api/` bắt buộc dùng class `ApiResponse.fromFetch(response)` hoặc `ApiResponse.error()`.
  - Tầng `src/services/` kiểm tra `res.isSuccess`, bóc tách dữ liệu từ `res.data` đồng nhất, loại bỏ hoàn toàn các đoạn code kiểm tra fallback chắp vá (`json?.data || json`).
- **Ngoại lệ duy nhất**: Các endpoint truyền tải nhị phân trực tiếp (Binary Streaming) như ảnh (`image/webp`, `image/jpeg`), video (`video/mp4`), hoặc file stream sẽ trả về raw stream/blob, không bọc qua JSON envelope.

## 19. Quy tắc Đồng nhất Đặt tên Biến Backend & Frontend (100% camelCase JSON Naming Invariant)
- **Chuẩn hóa 100% `camelCase` trên HTTP REST API**:
  - Toàn bộ thuộc tính JSON gửi đi (Request body) và nhận về (Response body) giữa Frontend và Backend Coordinator bắt buộc phải sử dụng `camelCase` (ví dụ: `downloadUrl`, `fileName`, `currentPath`, `totalFolders`, `totalPictures`, `totalVideos`, `isPaused`, `conflictItem`, `sizeBytes`, `archiveType`).
  - Tuyệt đối cấm sử dụng `snake_case` (như `download_url`, `total_folders`, `file_name`) trong các public HTTP API trả về cho Frontend Web.
- **Ranh giới phân lập giữa HTTP Client và Worker RPC**:
  - Giao thức nội bộ giữa Coordinator và Workers (Python/Go) có thể dùng `snake_case` nội bộ qua WebSocket RPC (`protocol.Message`), nhưng khi Coordinator trả dữ liệu về Frontend qua HTTP REST, Coordinator đóng vai trò là Adapter và **bắt buộc map/chuyển đổi 100% thành `camelCase`** (thông qua struct tags hoặc custom `UnmarshalJSON`).
- **Phía Frontend**:
  - Toàn bộ state, props, helper variables và query params ở client phải thống nhất 100% theo `camelCase`, cấm tùy tiện chuyển đổi sang `snake_case`.

## 20. Quy tắc Chuẩn hóa Đường dẫn & Tên tệp Unicode / CJK / Ký tự đặc biệt (Path Sanitization & Unicode-Safe Invariant)
- **Chuẩn hóa URL tài nguyên Media qua `src/utils/mediaUtils.js` (Sanitized Media URLs)**:
  - Mọi đường dẫn URL tài nguyên (Ảnh gốc, Video gốc, Thumbnail ảnh, Poster video, và mảng `previews` của Thư mục) trước khi truyền vào thẻ HTML/DOM (`<img>`, `<video>`, `fetch()`) bắt buộc phải được bọc qua hàm `sanitizeMediaUrl`.
  - Phải xử lý an toàn các ký tự đặc biệt nguy hiểm (`#`, `?`, khoảng trắng, `%`, `&`, `+`) và ký tự đa byte (tiếng Trung, Nhật, Hàn, Emoji) để trình duyệt không hiểu nhầm dấu `#` là URL fragment gây lỗi mạng `404 Not Found`.
  - Cơ chế mã hóa đường dẫn phải đạt tính lũy đẳng (Idempotent / Anti-double-encoding): nếu phân đoạn đường dẫn đã được percent-encode trước đó (như `%20`, `%E4%BD%A0`), tuyệt đối không được mã hóa đè thành `%2520` hay `%25E4`.
- **Rút gọn tên hiển thị an toàn Unicode (Unicode-Safe Truncation)**:
  - Tuyệt đối không dùng `slice` theo UTF-16 code units đơn thuần để cắt ngắn tên tệp chứa ký tự đa byte hoặc Emoji, tránh làm đứt cụm surrogate pairs gây ra lỗi ký tự ô vuông hỏng.
  - Toàn bộ việc định dạng tên hiển thị thu gọn trên thẻ Card (macOS Finder Icon View) bắt buộc sử dụng `formatMediaDisplayName` từ `src/utils/mediaUtils.js` (dựa trên `Array.from` duyệt theo code points / graphemes thực tế).
  - Tên Thư mục được giữ nguyên vẹn ký tự, không áp dụng cắt đuôi mở rộng như tệp tin.
- **Tập trung hóa xác thực tên tệp & thư mục (Centralized Filesystem Validation)**:
  - Nghiêm cấm viết lặp lại regex kiểm tra tên tệp/thư mục cục bộ trong các Hooks hoặc Components.
  - Mọi thao tác Tạo mới hoặc Đổi tên thư mục/tệp bắt buộc dùng chung hàm `validateFileSystemName(name, itemType)` trong `src/utils/mediaUtils.js`.
  - Hàm xác thực chặn đúng 9 ký tự cấm của hệ điều hành (`\ / : * ? " < > |`), đồng thời bảo toàn và cho phép đầy đủ tiếng Trung, Nhật, Hàn, Unicode, dấu cách, `#`, `@`, `-`, `_`, `[`, `]`, `(`, `)`.
