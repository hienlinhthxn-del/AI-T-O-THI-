import {
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  FolderOpen,
  Link2,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ExamDocument, PracticeLink, UploadedPdfRecord } from '../types';
import {
  api,
  buildPracticeUrl,
  formatDateVN,
  formatPoints,
  SEMESTER_OPTIONS,
  SUBJECT_OPTIONS,
} from '../utils/api';
import { exportExamToDocx } from '../utils/exportDocx';

interface LibraryViewProps {
  exams: ExamDocument[];
  pdfs: UploadedPdfRecord[];
  links: PracticeLink[];
  onRefreshData: () => Promise<void>;
  onOpenExam: (examId: string) => void;
  onGenerateFromExam: (examId: string) => void;
  onOpenPracticePreview: (shareId: string) => void;
  onNavigateRecreate: () => void;
  onSeedSamplePack: () => Promise<void>;
}

export function LibraryView({
  exams,
  pdfs,
  links,
  onRefreshData,
  onOpenExam,
  onGenerateFromExam,
  onOpenPracticePreview,
  onNavigateRecreate,
  onSeedSamplePack,
}: LibraryViewProps) {
  const [sectionTab, setSectionTab] = useState<'all' | 'recreated' | 'generated' | 'pdfs' | 'links'>('all');
  const [search, setSearch] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [semesterFilter, setSemesterFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState<'all' | 'today' | '7d' | '30d'>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [seedingPack, setSeedingPack] = useState(false);

  const filteredExams = useMemo(() => {
    const now = Date.now();
    return exams.filter((e) => {
      if (sectionTab === 'recreated' && e.mode !== 'recreated') return false;
      if (sectionTab === 'generated' && e.mode !== 'generated') return false;
      if (subjectFilter !== 'all' && e.subject !== subjectFilter) return false;
      if (gradeFilter !== 'all' && String(e.grade) !== gradeFilter) return false;
      if (semesterFilter !== 'all' && e.semester !== semesterFilter) return false;
      if (dateFilter !== 'all') {
        const ageMs = now - new Date(e.createdAt).getTime();
        if (dateFilter === 'today' && ageMs > 24 * 3600 * 1000) return false;
        if (dateFilter === '7d' && ageMs > 7 * 24 * 3600 * 1000) return false;
        if (dateFilter === '30d' && ageMs > 30 * 24 * 3600 * 1000) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${e.title} ${e.subject} lớp ${e.grade} ${e.examCode} ${e.semester} ${e.matrix.topics.join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [exams, sectionTab, subjectFilter, gradeFilter, semesterFilter, dateFilter, search]);

  const handleDuplicate = async (examId: string) => {
    setBusyId(examId);
    try {
      await api.duplicateExam(examId);
      await onRefreshData();
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteExam = async (examId: string) => {
    setBusyId(examId);
    try {
      await api.deleteExam(examId);
      setConfirmDeleteId(null);
      await onRefreshData();
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickWord = async (exam: ExamDocument) => {
    setBusyId(exam.id);
    try {
      await exportExamToDocx(exam, { mode: 'combined', fontSizePt: 13 });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">Thư viện đề kiểm tra</h1>
            <p className="text-sm text-slate-600 mt-0.5">
              Lưu trữ và tra cứu toàn bộ đề PDF gốc, đề đã tái tạo, đề AI sinh mới, đáp án và đường link luyện tập.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={seedingPack}
              onClick={async () => {
                setSeedingPack(true);
                try {
                  await onSeedSamplePack();
                } finally {
                  setSeedingPack(false);
                }
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold hover:bg-emerald-100 whitespace-nowrap shrink-0 disabled:opacity-60"
            >
              {seedingPack ? 'Đang nạp...' : 'Nạp 5 phiếu mẫu có hình'}
            </button>
            <button
              type="button"
              onClick={onNavigateRecreate}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <FilePlus2 className="w-4 h-4" /> Tải thêm PDF mới
            </button>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
          {[
            { id: 'all' as const, label: `Tất cả đề (${exams.length})` },
            { id: 'recreated' as const, label: `Đề tái tạo (${exams.filter((e) => e.mode === 'recreated').length})` },
            { id: 'generated' as const, label: `Đề AI sinh mới (${exams.filter((e) => e.mode === 'generated').length})` },
            { id: 'pdfs' as const, label: `File PDF gốc (${pdfs.length})` },
            { id: 'links' as const, label: `Link luyện tập (${links.length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSectionTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                sectionTab === tab.id
                  ? 'bg-white text-blue-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Search & Multi-Criteria Filter Bar */}
        {(sectionTab === 'all' || sectionTab === 'recreated' || sectionTab === 'generated') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo tên đề, môn học, chủ đề..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-800"
            >
              <option value="all">Tất cả môn học</option>
              {SUBJECT_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-800"
              >
                <option value="all">Mọi lớp</option>
                {[1, 2, 3, 4, 5].map((g) => (
                  <option key={g} value={String(g)}>
                    Lớp {g}
                  </option>
                ))}
              </select>

              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value as typeof dateFilter)}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-800"
              >
                <option value="all">Mọi ngày</option>
                <option value="today">Hôm nay</option>
                <option value="7d">7 ngày qua</option>
                <option value="30d">30 ngày qua</option>
              </select>
            </div>

            <select
              value={semesterFilter}
              onChange={(e) => setSemesterFilter(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-800"
            >
              <option value="all">Tất cả học kỳ</option>
              {SEMESTER_OPTIONS.map((sem) => (
                <option key={sem} value={sem}>
                  {sem}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Exams Table */}
      {(sectionTab === 'all' || sectionTab === 'recreated' || sectionTab === 'generated') && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          {filteredExams.length === 0 ? (
            <div className="py-14 text-center space-y-3 px-4">
              <FolderOpen className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">Không tìm thấy đề kiểm tra phù hợp</p>
              <p className="text-xs text-slate-500">
                Thử đổi bộ lọc hoặc tải lên đề PDF mới để bắt đầu xây dựng thư viện của thầy cô.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-5 font-semibold">Tên đề kiểm tra &amp; Thông tin</th>
                    <th className="py-3 px-3 font-semibold">Phân loại</th>
                    <th className="py-3 px-3 font-semibold">Trạng thái</th>
                    <th className="py-3 px-3 font-semibold">Ngày tạo</th>
                    <th className="py-3 px-5 text-right font-semibold">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredExams.map((exam) => (
                    <tr key={exam.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 px-5">
                        <button
                          type="button"
                          onClick={() => onOpenExam(exam.id)}
                          className="text-left group"
                        >
                          <p className="font-semibold text-slate-900 group-hover:text-blue-700">
                            {exam.title}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                            {exam.subject} · Lớp {exam.grade} · {exam.semester} · {exam.examCode} ·{' '}
                            {exam.matrix.totalQuestions} câu ({formatPoints(exam.totalPoints)} điểm)
                          </p>
                        </button>
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-600 whitespace-nowrap">
                        {exam.mode === 'recreated' ? 'Tái tạo từ PDF' : 'AI sinh đề mới'}
                      </td>
                      <td className="py-3.5 px-3 text-xs whitespace-nowrap">
                        {exam.approvedByTeacher ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Đã duyệt
                          </span>
                        ) : (
                          <span className="text-amber-700 font-medium">Chờ giáo viên duyệt</span>
                        )}
                      </td>
                      <td className="py-3.5 px-3 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                        {formatDateVN(exam.createdAt)}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        {confirmDeleteId === exam.id ? (
                          <div className="inline-flex items-center gap-2 text-xs">
                            <span className="text-red-700 font-medium">Xóa đề này?</span>
                            <button
                              type="button"
                              disabled={busyId === exam.id}
                              onClick={() => handleDeleteExam(exam.id)}
                              className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-semibold hover:bg-red-700"
                            >
                              Xác nhận
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 text-slate-600"
                            >
                              Hủy
                            </button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenExam(exam.id)}
                              className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100"
                            >
                              Xem &amp; Sửa
                            </button>
                            <button
                              type="button"
                              disabled={busyId === exam.id}
                              onClick={() => handleQuickWord(exam)}
                              title="Tải nhanh file Word (đề + đáp án)"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-blue-700 hover:border-blue-300"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onGenerateFromExam(exam.id)}
                              title="Sinh đề mới từ đề này"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-emerald-700 hover:border-emerald-300"
                            >
                              <FilePlus2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={busyId === exam.id}
                              onClick={() => handleDuplicate(exam.id)}
                              title="Sao chép đề"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(exam.id)}
                              title="Xóa đề"
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:border-red-200"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* PDFs List Tab */}
      {sectionTab === 'pdfs' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          {pdfs.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">Chưa có file PDF nào.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {pdfs.map((pdf) => (
                <li key={pdf.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <FileText className="w-5 h-5 text-blue-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">{pdf.fileName}</p>
                      <p className="text-xs text-slate-500 tabular-nums">
                        {(pdf.fileSize / 1024).toFixed(0)} KB · Tải lên {formatDateVN(pdf.uploadedAt)} ·{' '}
                        {pdf.readable && pdf.parsedExam
                          ? `${pdf.parsedExam.subject} Lớp ${pdf.parsedExam.grade}`
                          : 'Không đọc được'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={`/api/pdfs/${pdf.id}/file`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Mở file gốc
                    </a>
                    {pdf.readable && (
                      <button
                        type="button"
                        onClick={() => onGenerateFromExam(pdf.id)}
                        className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-semibold hover:bg-emerald-100"
                      >
                        Sinh đề mới
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Practice Links Tab */}
      {sectionTab === 'links' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          {links.length === 0 ? (
            <p className="text-sm text-slate-500 text-center py-8">
              Chưa có đường link luyện tập nào. Hãy mở một đề đã duyệt và nhấn "TẠO LINK GỬI PHỤ HUYNH".
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {links.map((link) => (
                <li key={link.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-0.5 min-w-0">
                    <p className="text-sm font-bold text-slate-900 truncate">{link.examTitle}</p>
                    <p className="text-xs text-slate-500 tabular-nums">
                      Mã <span className="font-mono font-semibold text-blue-700">{link.id}</span> ·{' '}
                      {link.subject} Lớp {link.grade} · {link.submissionCount} lượt nộp ·{' '}
                      <span className={link.isActive ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                        {link.isActive ? 'Đang mở' : 'Đã tạm đóng'}
                      </span>
                    </p>
                    <p className="text-xs font-mono text-slate-500 truncate">{buildPracticeUrl(link.id)}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenPracticePreview(link.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Mở bài làm
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenExam(link.examId)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Link2 className="w-3.5 h-3.5" /> Quản lý đề
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
