import { CheckCircle2, Database, ShieldCheck, X } from 'lucide-react';

interface StorageGuideModalProps {
  open: boolean;
  onClose: () => void;
}

export function StorageGuideModal({ open, onClose }: StorageGuideModalProps) {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full max-h-[85vh] overflow-y-auto p-6 space-y-5">
        <div className="flex items-start justify-between gap-4 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Hướng dẫn lưu trữ dữ liệu &amp; bảo mật cho giáo viên
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Thông tin minh bạch về cách lưu trữ đề, chia sẻ link phụ huynh và cấu hình mở rộng
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2">
            <div className="flex items-center gap-2 font-bold text-emerald-900">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              Hệ thống hiện tại đã hoạt động đầy đủ ngay lập tức
            </div>
            <p className="text-xs text-emerald-900">
              Toàn bộ file PDF tải lên, đề tái tạo, mã đề AI sinh mới, đường link phụ huynh và kết quả
              nộp bài của học sinh đang được lưu trực tiếp trên máy chủ ứng dụng (thư mục <code>data/</code>).
              Phụ huynh có thể mở đường link <code>/luyen-tap/MÃ_ĐỀ</code> trên điện thoại hoặc máy tính khác
              mà không cần tạo tài khoản.
            </p>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600" />
              1. Thiết lập mã khóa bảo vệ trang giáo viên (khuyên dùng khi gửi link rộng rãi)
            </h3>
            <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-600">
              <li>Mở mục <strong>Settings &gt; Secrets</strong> trên Google AI Studio (hoặc tệp biến môi trường máy chủ).</li>
              <li>Thêm biến môi trường tên <code>TEACHER_ACCESS_CODE</code> với mật khẩu riêng của giáo viên (ví dụ: <code>ToanTieuHoc2026</code>).</li>
              <li>Khi đã đặt mã này, chỉ giáo viên có mã mới mở được kho đề, đáp án và bảng điểm; phụ huynh vẫn mở link <code>/luyen-tap/...</code> bình thường và không bao giờ thấy đáp án trước khi nộp bài.</li>
            </ol>
          </div>

          <div className="space-y-2">
            <h3 className="font-bold text-slate-900 flex items-center gap-2">
              <Database className="w-4 h-4 text-blue-600" />
              2. Khi trường học muốn kết nối thêm Firebase Firestore hoặc Supabase dài hạn
            </h3>
            <p className="text-xs text-slate-600">
              Nếu thầy cô triển khai ứng dụng trên môi trường máy chủ tạm thời (Cloud Run tự khởi động lại),
              để lưu dữ liệu lâu dài nhiều năm học, thầy cô có thể kích hoạt Firebase Firestore bằng cách:
            </p>
            <ol className="list-decimal pl-5 space-y-1 text-xs text-slate-600">
              <li>Yêu cầu trực tiếp trong khung chat: <em>"Hãy kích hoạt Firebase Firestore để lưu đề lâu dài"</em> và bấm chấp nhận ở hộp thoại thiết lập Firebase.</li>
              <li>Hoặc tạo dự án miễn phí tại <strong>console.firebase.google.com</strong> / <strong>supabase.com</strong> và khai báo các biến kết nối vào phần <strong>Settings &gt; Secrets</strong>.</li>
            </ol>
          </div>
        </div>

        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700"
          >
            Đã hiểu
          </button>
        </div>
      </div>
    </div>
  );
}
