import {
  ArrowRight,
  BookOpen,
  ClipboardCheck,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  FileUp,
  FolderOpen,
  Link2,
  Sparkles,
  Users,
} from 'lucide-react';
import { useState } from 'react';
import type { DashboardSummary, ExamDocument, UploadedPdfRecord } from '../types';
import { formatDateVN, formatPoints } from '../utils/api';

interface DashboardViewProps {
  summary: DashboardSummary;
  recentExams: ExamDocument[];
  recentPdfs: UploadedPdfRecord[];
  loading: boolean;
  onNavigate: (tab: 'recreate' | 'generate' | 'library' | 'results') => void;
  onOpenExam: (examId: string) => void;
  onSeedSample: () => Promise<void>;
  onSeedSamplePack: () => Promise<void>;
}

const HERO_IMAGE = '/src/assets/images/teacher_desk_hero_1797475461925.jpg';

export function DashboardView({
  summary,
  recentExams,
  recentPdfs,
  loading,
  onNavigate,
  onOpenExam,
  onSeedSample,
  onSeedSamplePack,
}: DashboardViewProps) {
  const [imgError, setImgError] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [seedingPack, setSeedingPack] = useState(false);

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await onSeedSample();
    } finally {
      setSeeding(false);
    }
  };

  const handleSeedPack = async () => {
    setSeedingPack(true);
    try {
      await onSeedSamplePack();
    } finally {
      setSeedingPack(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Hero Banner Split */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-3">
            <p className="text-sm font-semibold text-blue-700">
              Trợ lý biên soạn đề kiểm tra Tiểu học · Chương trình GDPT 2018
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
              Chào mừng thầy cô đến với AI Tạo Đề Kiểm Tra Thông Minh
            </h1>
            <p className="text-slate-600 text-base leading-relaxed max-w-2xl">
              Tạo đề nhanh chóng – Chính xác – Cá nhân hóa việc luyện tập cho học sinh. Tải đề PDF
              cũ để tái tạo nguyên bản, sinh nhiều mã đề mới chuẩn ma trận, xuất file Word chỉnh sửa
              và gửi link luyện tập trực tuyến cho phụ huynh.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('recreate')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
            >
              <FileUp className="w-4 h-4" />
              Tải PDF &amp; Tái tạo đề gốc
            </button>
            <button
              type="button"
              onClick={() => onNavigate('generate')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm font-semibold hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-4 h-4" />
              Sinh đề kiểm tra mới
            </button>
          </div>
        </div>

        <div className="lg:col-span-5 relative min-h-[220px] bg-gradient-to-br from-blue-50 via-white to-emerald-50">
          {!imgError ? (
            <img
              src={HERO_IMAGE}
              alt="Bàn làm việc giáo viên tiểu học với đề kiểm tra Toán, thước kẻ, compa và vở hình học"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-blue-700">
              <BookOpen className="w-12 h-12 mb-2 opacity-75" />
              <p className="text-sm font-semibold">AI Tạo Đề Kiểm Tra Thông Minh</p>
            </div>
          )}
        </div>
      </section>

      {/* 4-Column KPI Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Tổng số đề đã tạo</p>
          <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : summary.totalExams}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {summary.recreatedExams} đề tái tạo · {summary.generatedExams} đề AI sinh mới
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">File PDF đã tải lên</p>
          <p className="mt-2 text-3xl font-bold text-slate-900 tabular-nums">
            {loading ? '—' : summary.totalUploadedPdfs}
          </p>
          <p className="mt-1 text-xs text-slate-500">Lưu trữ và phân tích ma trận</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Link phụ huynh đang mở</p>
          <p className="mt-2 text-3xl font-bold text-blue-700 tabular-nums">
            {loading ? '—' : summary.activePracticeLinks}
          </p>
          <p className="mt-1 text-xs text-slate-500">Truy cập trực tuyến không cần tài khoản</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Lượt học sinh luyện tập</p>
          <p className="mt-2 text-3xl font-bold text-emerald-700 tabular-nums">
            {loading ? '—' : summary.totalSubmissions}
          </p>
          <p className="mt-1 text-xs text-slate-500">Tự động chấm trắc nghiệm &amp; lưu điểm</p>
        </div>
      </section>

      {/* Main Feature Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-slate-900">Chức năng chính dành cho giáo viên</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          <button
            type="button"
            onClick={() => onNavigate('recreate')}
            className="group text-left bg-white border border-slate-200 rounded-2xl p-6 hover:border-blue-400 hover:bg-blue-50/30 transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
                <FileUp className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Tái tạo đề từ PDF</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Đọc PDF văn bản hoặc bản scan giấy, giữ nguyên 100% câu hỏi, số liệu, bảng biểu và
                thang điểm để chỉnh sửa lại bản sạch.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-blue-700 group-hover:translate-x-0.5 transition-transform">
              Mở công cụ <ArrowRight className="w-4 h-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('generate')}
            className="group text-left bg-white border border-slate-200 rounded-2xl p-6 hover:border-emerald-400 hover:bg-emerald-50/30 transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                <Sparkles className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Sinh đề kiểm tra mới</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Phân tích ma trận đề cũ và tạo 1 đến 10 mã đề mới cùng độ khó, đổi ngữ liệu và số
                liệu, kèm đáp án &amp; hướng dẫn chấm.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700 group-hover:translate-x-0.5 transition-transform">
              Tạo đề mới <ArrowRight className="w-4 h-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="group text-left bg-white border border-slate-200 rounded-2xl p-6 hover:border-blue-400 hover:bg-blue-50/30 transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Thư viện &amp; Xuất Word</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Quản lý đề gốc, đề mới, duyệt đáp án và xuất file Word (.docx) chuẩn Times New Roman
                cỡ 13–14 để in ấn ngay.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-sky-700 group-hover:translate-x-0.5 transition-transform">
              Vào thư viện <ArrowRight className="w-4 h-4" />
            </span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('results')}
            className="group text-left bg-white border border-slate-200 rounded-2xl p-6 hover:border-emerald-400 hover:bg-emerald-50/30 transition-all flex flex-col justify-between gap-4"
          >
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
                <Users className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-slate-900">Link phụ huynh &amp; Chấm bài</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Gửi link qua Zalo để học sinh làm bài trực tuyến, tự động chấm trắc nghiệm và hỗ trợ
                chấm câu tự luận theo biểu điểm.
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 group-hover:translate-x-0.5 transition-transform">
              Xem kết quả <ArrowRight className="w-4 h-4" />
            </span>
          </button>
        </div>
      </section>

      {/* Two-Column Recent Workspaces */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Created Exams */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Đề kiểm tra đã tạo gần đây</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Nhấn vào từng đề để chỉnh sửa, xuất Word hoặc tạo link luyện tập
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={seedingPack}
                onClick={handleSeedPack}
                className="text-xs font-semibold text-emerald-700 hover:underline whitespace-nowrap disabled:opacity-60"
              >
                {seedingPack ? 'Đang nạp...' : 'Nạp 5 phiếu mẫu có hình'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
              >
                Xem tất cả
              </button>
            </div>
          </div>

          {recentExams.length === 0 ? (
            <div className="py-10 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <FolderOpen className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">Chưa có đề kiểm tra nào</p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Thầy cô có thể tải lên file PDF đề cũ hoặc nạp ngay 5 phiếu mẫu Toán &amp; Tiếng
                  Việt lớp 1 có đầy đủ hình vẽ minh họa để trải nghiệm.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={seedingPack}
                  onClick={handleSeedPack}
                  className="px-4 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {seedingPack ? 'Đang nạp 5 phiếu mẫu...' : 'Nạp 5 phiếu mẫu Toán & Tiếng Việt (có hình)'}
                </button>
                <button
                  type="button"
                  disabled={seeding}
                  onClick={handleSeed}
                  className="px-4 py-2 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-semibold hover:bg-emerald-100 transition-colors disabled:opacity-60 whitespace-nowrap"
                >
                  {seeding ? 'Đang tạo đề mẫu...' : 'Tạo 1 đề mẫu Toán lớp 4'}
                </button>
              </div>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 mt-2">
              {recentExams.map((exam) => (
                <li key={exam.id} className="py-3.5 flex items-center justify-between gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenExam(exam.id)}
                    className="text-left min-w-0 flex-1 group"
                  >
                    <p className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 truncate">
                      {exam.title}
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {exam.subject} · Lớp {exam.grade} · {exam.examCode} ·{' '}
                      {exam.matrix.totalQuestions} câu ({formatPoints(exam.totalPoints)} điểm) ·{' '}
                      {formatDateVN(exam.createdAt)}
                    </p>
                  </button>
                  <div className="flex items-center gap-2 shrink-0 text-xs">
                    {exam.approvedByTeacher ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <ClipboardCheck className="w-3.5 h-3.5" /> Đã duyệt
                      </span>
                    ) : (
                      <span className="text-amber-700 font-medium">Chờ duyệt</span>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenExam(exam.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium whitespace-nowrap"
                    >
                      Mở đề
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Uploaded PDFs */}
        <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col">
          <div className="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Đề PDF đã tải lên gần đây</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tài liệu gốc được AI đọc và phân tích cấu trúc
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('recreate')}
              className="text-xs font-semibold text-blue-700 hover:underline whitespace-nowrap shrink-0"
            >
              Tải PDF mới
            </button>
          </div>

          {recentPdfs.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                <FileText className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-800">Chưa có file PDF nào được tải lên</p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Hỗ trợ cả file PDF văn bản lẫn file PDF scan từ giấy có phép tính, bảng biểu và
                  hình vẽ.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('recreate')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 transition-colors"
              >
                <Link2 className="w-3.5 h-3.5" /> Tới khu vực tải PDF
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-slate-100 mt-2">
              {recentPdfs.map((pdf) => (
                <li key={pdf.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900 truncate">{pdf.fileName}</p>
                    <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                      {(pdf.fileSize / 1024).toFixed(0)} KB · {formatDateVN(pdf.uploadedAt)} ·{' '}
                      {pdf.readable && pdf.parsedExam
                        ? `${pdf.parsedExam.subject} Lớp ${pdf.parsedExam.grade} (${pdf.parsedExam.matrix.totalQuestions} câu)`
                        : 'Không thể nhận diện'}
                    </p>
                  </div>
                  <div className="shrink-0 text-xs font-medium">
                    {pdf.readable ? (
                      <span className="text-emerald-700">Đọc thành công</span>
                    ) : (
                      <span className="text-red-600">File lỗi / mờ</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
