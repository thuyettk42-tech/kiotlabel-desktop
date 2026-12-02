/**
 * Kịch bản Product tour "làm một tem đơn giản". Muốn đổi nội dung hay thứ tự chỉ cần sửa danh sách bên dưới.
 * - `target`: bộ chọn CSS (đa số dùng thuộc tính data-tour / data-testid / id đã gắn sẵn trên giao diện).
 * - `prepare`: đưa giao diện về đúng trạng thái trước khi làm sáng phần tử (mở tab, mở mục, bỏ chọn...).
 * Gọi hàm này lúc bấm "Xem demo" (không gọi ở mức module, vì t() phụ thuộc ngôn ngữ đang chọn).
 */
import { t } from "./i18n";
import type { TourStep } from "./components/ProductTour";

export interface TourApi {
  showLayoutTab: () => void;
  showDesignTab: () => void;
  openStep1: () => void;
  /** Mở BƯỚC 2 và thu gọn BƯỚC 1 */
  openStep2: () => void;
  openStep3: () => void;
  /** Điện thoại: "panel" = cột thiết lập, "canvas" = tem & in */
  mobilePane: (pane: "panel" | "canvas") => void;
  clearSelection: () => void;
  selectFirstObject: () => void;
}

export function buildTourSteps(api: TourApi): TourStep[] {
  const panel = () => api.mobilePane("panel");
  return [
    {
      id: "welcome",
      title: t("DEMO THIẾT KẾ TEM NHÃN ĐƠN GIẢN TRONG VÀI PHÚT"),
      body: t("Demo hướng dẫn bạn cụ thể các thao tác quanh quy trình 4 bước thiết kế. Bạn cần xác định mục đích sử dụng tem, khổ tem thực tế và loại giấy tem sử dụng.\nDùng phím ← → để chuyển các bước và phím Esc để thoát."),
      prepare: () => { panel(); api.showLayoutTab(); api.clearSelection(); },
    },
    {
      id: "size",
      target: '[data-testid="size-block-1.1"]',
      to: "#height-input",
      placement: "right",
      title: t("Bước 1 · Chọn khổ tem"),
      body: t("Chọn nhanh khổ tem hoặc loại giấy Tomy có sẵn\nHoặc bạn có thể tự nhập kích thước tùy ý theo thực tế của tem."),
      prepare: () => { panel(); api.showLayoutTab(); api.openStep1(); },
    },
    {
      id: "border",
      target: '[data-tour="border"]',
      placement: "right",
      title: t("Viền tem (tùy chọn)"),
      body: t("Bạn có thể sử dụng đường viền tem để phân tách rõ ràng cho các loại giấy trơn chưa chia khổ tem cụ thể. Bỏ qua tính năng nếu không cần thiết."),
      prepare: () => { panel(); api.showLayoutTab(); api.openStep1(); },
    },
    {
      id: "paper",
      target: '[data-tour="step2-header"]',
      to: '[data-tour="layout"], [data-testid="roll-cols-row"], [data-testid="tomy-orientation"]',
      placement: "right",
      title: t("Bước 2 · Chọn máy in và giấy"),
      body: t("Chọn máy in và loại giấy thực tế.\nIn nhãn cuộn (là loại cuộn giấy tem decal in liên tục sử dụng cho máy in nhiệt)\nIn văn phòng thì tương ứng là các loại giấy A4/A5 có sẵn nhiều tem trên một trang, phổ biến là các dòng giấy Tomy\nLưu ý: Nếu ở trên đã chọn Tomy thì không cần chọn khổ giấy, chỉ cần chọn chiều giấy in theo thực tế. Đối với các khổ chưa xác định hoặc tùy chọn, điền bố cục số tem nhãn theo số hàng và số cột cùng kích thước khổ giấy thực tế."),
      prepare: () => { panel(); api.showLayoutTab(); api.openStep2(); },
    },
    {
      id: "margins",
      target: '[data-tour="margin"], [data-testid="roll-width-gap-row"]',
      to: '[data-tour="gap"], [data-testid="roll-margins-row"]',
      placement: "right",
      title: t("Lề trang và khoảng cách giữa các tem"),
      body: t("Đối với các khổ chưa xác định hoặc muốn tự chọn, bạn có thể tùy chỉnh các thông số như lề trang và khoảng cách giữa các tem theo thực tế. Trường hợp đã chọn Tomy thì có thể bỏ qua, chỉ tùy chỉnh khi kích thước thực tế khác với thông số mặc định."),
      prepare: () => { panel(); api.showLayoutTab(); api.openStep2(); },
    },
    {
      id: "tab-design",
      target: '[data-tour="tab-design"]',
      placement: "right",
      title: t("Sang tab Thiết kế tem"),
      body: t("Khổ tem đã xong. Bấm tab này để vẽ nội dung lên tem. Bấm Tiếp tục, demo sẽ tự chuyển tab giúp bạn."),
      prepare: () => { panel(); api.showLayoutTab(); },
    },
    {
      id: "toolbox",
      target: '[data-tour="toolbox"]',
      placement: "right",
      title: t("Bước 3 · Thêm nội dung vào tem"),
      body: t("Bấm Văn bản, Mã vạch, Mã QR, Hình ảnh hoặc Đường kẻ & Hình khối để thêm vào tem. Mỗi lần bấm sẽ thêm một thành phần ở giữa tem."),
      prepare: () => { panel(); api.showDesignTab(); api.openStep3(); api.clearSelection(); },
    },
    {
      id: "canvas",
      target: "#thermal-label-canvas",
      title: t("Kéo thả để sắp xếp"),
      body: t("Bấm chọn rồi kéo thành phần để di chuyển. Đường gióng đỏ giúp căn vào giữa tem hoặc thẳng hàng với thành phần khác (giữ Alt để tắt). Phím mũi tên dịch từng chút, Ctrl+Z để hoàn tác."),
      prepare: () => { api.mobilePane("canvas"); api.showDesignTab(); api.clearSelection(); },
    },
    {
      id: "properties",
      target: "#properties-panel",
      placement: "right",
      title: t("Chỉnh nội dung và định dạng"),
      body: t("Chọn một thành phần trên tem, bảng thuộc tính sẽ hiện ra: sửa nội dung, cỡ chữ, màu sắc, vị trí. Với mã vạch hoặc mã QR, bạn nhập giá trị hoặc bấm Liên kết để lấy dữ liệu từ Excel."),
      prepare: () => { panel(); api.showDesignTab(); api.selectFirstObject(); },
    },
    {
      id: "excel",
      target: "#excel-section-header",
      placement: "right",
      title: t("Tùy chọn · In hàng loạt từ Excel"),
      body: t("Có nhiều sản phẩm? Liên kết tệp Excel hoặc CSV (dòng 1 là tiêu đề cột), rồi gắn cột vào văn bản, mã vạch, mã QR để mỗi dòng ra một tem. Trong mục này có sẵn tệp Excel mẫu để tải về."),
      prepare: () => { panel(); api.showDesignTab(); api.clearSelection(); },
    },
    {
      id: "print",
      target: "[data-step4-print]",
      placement: "top",
      title: t("Bước 4 · In tem"),
      body: t("Chọn số bản cần in rồi in hoặc lưu PDF. Có thể xuất lệnh ZPL/TSPL cho máy in tem. Bản offline in thẳng ra máy in, không qua PDF."),
      prepare: () => { panel(); api.showDesignTab(); api.clearSelection(); },
    },
    {
      id: "done",
      title: t("Xong rồi!"),
      body: t("Bạn đã nắm quy trình cơ bản. Bấm Xem demo trong mục Hướng dẫn bất cứ lúc nào để xem lại."),
      prepare: () => { panel(); api.clearSelection(); },
    },
  ];
}
