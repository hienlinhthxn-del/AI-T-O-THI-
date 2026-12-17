import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FilePlus2,
  Link2,
  Loader2,
  Pencil,
  Printer,
  Save,
  Share2,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ExamDocument, ExamQuestion, PracticeLink } from '../types';
import {
  api,
  buildPracticeUrl,
  cognitiveLabel,
  formatDateTimeVN,
  formatPoints,
  questionTypeLabel,
} from '../utils/api';
import {
  buildDocxBaseFileName,
  exportExamToDocx,
  type DocxExportMode,
} from '../utils/exportDocx';
import { ExamVisualRenderer } from './ExamVisualRenderer';

interface ExamDetailWorkspaceProps {
  exam: ExamDocument;
  links: PracticeLink[];
  onBack: () => void;
  onUpdatedExam: (exam: ExamDocument) => void;
  onRefreshData: () => Promise<void>;
  onGenerateFromExam: (examId: string) => void;
  onOpenPracticePreview: (shareId: string) => void;
}

export function ExamDetailWorkspace({
  exam,
  links,
  onBack,
  onUpdatedExam,
  onRefreshData,
  onGenerateFromExam,
  onOpenPracticePreview,
}: ExamDetailWorkspaceProps) {
  const [draft, setDraft] = useState<ExamDocument>(() => JSON.parse(JSON.stringify(exam)));
  const [activeTab, setActiveTab] = useState<'exam' | 'answers' | 'matrix' | 'links'>('exam');
  const [paperPreview, setPaperPreview] = useState(false);

  const [saving, setSaving] = useState(false);
  const [generatingAnswers, setGeneratingAnswers] = useState(false);
  const [exportingWord, setExportingWord] = useState(false);
  const [showWordPanel, setShowWordPanel] = useState(false);
  const [wordMode, setWordMode] = useState<DocxExportMode>('separate_files');
  const [wordFontSize, setWordFontSize] = useState<13 | 14>(13);

  const [showLinkPanel, setShowLinkPanel] = useState(false);
  const [enableTimer, setEnableTimer] = useState(true);
  const [showSolutionsAfterSubmit, setShowSolutionsAfterSubmit] = useState(true);
  const [expiresInDays, setExpiresInDays] = useState<number | null>(7);
  const [creatingLink, setCreatingLink] = useState(false);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    setDraft(JSON.parse(JSON.stringify(exam)));
  }, [exam]);

  const examLinks = useMemo(
    () => links.filter((l) => l.examId === draft.id),
    [links, draft.id]
  );

  const allQuestions = useMemo(
    () => draft.sections.flatMap((s) => s.questions),
    [draft.sections]
  );

  const uncertainCount = useMemo(
    () => allQuestions.filter((q) => q.needsReview && !q.verifiedByTeacher).length,
    [allQuestions]
  );

  const computedTotalPoints = useMemo(
    () =>
      Math.round(allQuestions.reduce((acc, q) => acc + (Number(q.points) || 0), 0) * 100) / 100,
    [allQuestions]
  );

  const updateQuestion = (secIdx: number, qIdx: number, patch: Partial<ExamQuestion>) => {
    setDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((s, si) =>
        si !== secIdx
          ? s
          : {
              ...s,
              questions: s.questions.map((q, qi) => (qi === qIdx ? { ...q, ...patch } : q)),
            }
      ),
    }));
  };

  const handleSave = async (overrideDraft?: ExamDocument) => {
    const payload = overrideDraft || draft;
    setSaving(true);
    setNotice(null);
    try {
      const res = await api.updateExam(payload.id, payload);
      onUpdatedExam(res.exam);
      await onRefreshData();
      setNotice({ type: 'success', text: 'Đã lưu toàn bộ chỉnh sửa đề kiểm tra và đáp án.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu thay đổi.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleApprove = async () => {
    const nextApproved = !draft.approvedByTeacher;
    const updated: ExamDocument = { ...draft, approvedByTeacher: nextApproved };
    setDraft(updated);
    await handleSave(updated);
  };

  const handleAiGenerateAnswers = async () => {
    setGeneratingAnswers(true);
    setNotice(null);
    try {
      // Save any local question edits first
      await api.updateExam(draft.id, draft);
      const res = await api.generateAnswerKey(draft.id);
      setDraft(res.exam);
      onUpdatedExam(res.exam);
      await onRefreshData();
      setActiveTab('answers');
      setNotice({
        type: 'success',
        text: 'AI đã tạo và kiểm chứng xong đáp án, lời giải chi tiết và biểu điểm chấm. Thầy cô hãy kiểm tra lại trước khi duyệt.',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể tạo đáp án bằng AI.',
      });
    } finally {
      setGeneratingAnswers(false);
    }
  };

  const handleExportWord = async () => {
    setExportingWord(true);
    setNotice(null);
    try {
      const files = await exportExamToDocx(draft, { mode: wordMode, fontSizePt: wordFontSize });
      setNotice({
        type: 'success',
        text: `Đã xuất file Word (.docx) thành công: ${files.join(', ')}`,
      });
      setShowWordPanel(false);
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể xuất file Word.',
      });
    } finally {
      setExportingWord(false);
    }
  };

  const handleCreatePracticeLink = async () => {
    setNotice(null);
    if (!draft.approvedByTeacher) {
      setNotice({
        type: 'error',
        text: 'Vui lòng nhấn "Duyệt đề" để xác nhận nội dung chính xác trước khi phát hành link cho phụ huynh.',
      });
      return;
    }
    setCreatingLink(true);
    try {
      await api.updateExam(draft.id, draft);
      const res = await api.createLink({
        examId: draft.id,
        enableTimer,
        showSolutionsAfterSubmit,
        expiresInDays,
      });
      await onRefreshData();
      setShowLinkPanel(false);
      setActiveTab('links');
      setNotice({
        type: 'success',
        text: `Đã tạo đường link luyện tập mã ${res.link.id}. Thầy cô có thể sao chép hoặc gửi ngay qua Zalo cho phụ huynh.`,
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể tạo link luyện tập.',
      });
    } finally {
      setCreatingLink(false);
    }
  };

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setNotice({ type: 'error', text: 'Trình duyệt chưa cấp quyền sao chép tự động. Vui lòng chọn và sao chép thủ công.' });
    }
  };

  const buildZaloMessage = (link: PracticeLink) => {
    const url = buildPracticeUrl(link.id);
    return `Kính gửi quý phụ huynh lớp ${link.grade},\nCô/Thầy gửi đề luyện tập trực tuyến môn ${link.subject} (${link.examTitle}).\nQuý phụ huynh mở đường link sau cho con làm bài trên điện thoại hoặc máy tính (không cần tạo tài khoản):\n${url}\nThời gian làm bài: ${link.durationMinutes} phút. Xin cảm ơn quý phụ huynh!`;
  };

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4 no-print">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" /> Quay lại danh sách
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => handleSave()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Lưu thay đổi
            </button>

            <button
              type="button"
              onClick={handleToggleApprove}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                draft.approvedByTeacher
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 hover:bg-emerald-100'
                  : 'bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100'
              }`}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              {draft.approvedByTeacher ? 'Đã duyệt đề (Cho phép gửi PH)' : 'Duyệt đề trước khi phát hành'}
            </button>

            <button
              type="button"
              onClick={() => {
                setShowWordPanel((v) => !v);
                setShowLinkPanel(false);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              XUẤT FILE WORD
            </button>

            <button
              type="button"
              onClick={() => {
                setShowLinkPanel((v) => !v);
                setShowWordPanel(false);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 whitespace-nowrap"
            >
              <Link2 className="w-3.5 h-3.5" />
              TẠO LINK GỬI PHỤ HUYNH
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-3 pt-2 border-t border-slate-100">
          <div className="space-y-1">
            <h1 className="text-xl font-bold text-slate-900">{draft.title}</h1>
            <p className="text-xs text-slate-500 tabular-nums">
              {draft.schoolName} · {draft.subject} Lớp {draft.grade} · {draft.semester} ({draft.schoolYear}) ·{' '}
              {draft.examCode} · {allQuestions.length} câu ({formatPoints(computedTotalPoints)} điểm) ·{' '}
              {draft.durationMinutes} phút
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onGenerateFromExam(draft.id)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50/70 text-blue-800 text-xs font-semibold hover:bg-blue-100 whitespace-nowrap"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              Sinh mã đề mới từ đề này
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('exam');
                setPaperPreview(true);
                setTimeout(() => window.print(), 150);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              In đề
            </button>
          </div>
        </div>

        {/* Inline Word Export Panel */}
        {showWordPanel && (
          <div className="p-5 rounded-xl bg-blue-50/60 border border-blue-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Xuất file Microsoft Word (.docx) có thể chỉnh sửa
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Định dạng chuẩn phông chữ Times New Roman, căn lề đẹp, đầy đủ tiêu đề trường, khung điểm,
                  dòng kẻ làm bài và đánh số trang tự động.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowWordPanel(false)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Đóng
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {[
                { id: 'exam_only' as const, label: '1. Chỉ xuất đề kiểm tra', desc: 'Phát trực tiếp cho học sinh làm bài' },
                { id: 'answers_only' as const, label: '2. Chỉ xuất đáp án và hướng dẫn chấm', desc: 'Gồm bảng tổng hợp đáp án và lời giải chi tiết' },
                { id: 'separate_files' as const, label: '3. Xuất đề và đáp án thành 2 file riêng', desc: 'Tải về 1 file đề + 1 file đáp án riêng biệt' },
                { id: 'combined' as const, label: '4. Xuất toàn bộ đề và đáp án trong 1 file', desc: 'Ngắt trang rõ ràng giữa phần đề và đáp án' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setWordMode(opt.id)}
                  className={`text-left p-3 rounded-xl border transition-colors ${
                    wordMode === opt.id
                      ? 'border-blue-600 bg-white text-blue-950'
                      : 'border-slate-200 bg-white/70 text-slate-700 hover:border-blue-300'
                  }`}
                >
                  <p className="text-xs font-bold">{opt.label}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <div className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-slate-700">Cỡ chữ Times New Roman:</span>
                <div className="inline-flex p-0.5 bg-white border border-slate-200 rounded-lg">
                  {([13, 14] as const).map((sz) => (
                    <button
                      key={sz}
                      type="button"
                      onClick={() => setWordFontSize(sz)}
                      className={`px-3 py-1 rounded-md font-semibold tabular-nums ${
                        wordFontSize === sz ? 'bg-blue-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      Cỡ {sz}
                    </button>
                  ))}
                </div>
                <span className="text-slate-500 hidden sm:inline">
                  Tên file: <code className="font-mono text-slate-700">{buildDocxBaseFileName(draft)}.docx</code>
                </span>
              </div>

              <button
                type="button"
                disabled={exportingWord}
                onClick={handleExportWord}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-60"
              >
                {exportingWord ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                Tải file Word (.docx)
              </button>
            </div>
          </div>
        )}

        {/* Inline Create Parent Practice Link Panel */}
        {showLinkPanel && (
          <div className="p-5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Tạo đường link luyện tập trực tuyến cho phụ huynh &amp; học sinh
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Phụ huynh mở trực tiếp trên điện thoại, máy tính bảng hoặc máy tính mà không cần tạo tài khoản.
                  Đáp án luôn được ẩn trên máy chủ cho đến khi học sinh bấm Nộp bài.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLinkPanel(false)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Đóng
              </button>
            </div>

            {!draft.approvedByTeacher && (
              <div className="flex items-start gap-2.5 p-3 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-xs">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <p className="font-semibold">Đề kiểm tra này chưa được giáo viên duyệt</p>
                  <p className="mt-0.5">
                    Để đảm bảo độ chính xác cho học sinh, hệ thống yêu cầu thầy cô kiểm tra đề &amp; đáp án
                    và nhấn nút <strong>"Duyệt đề trước khi phát hành"</strong> ở thanh trên trước khi tạo link.
                  </p>
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-slate-200 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={enableTimer}
                  onChange={(e) => setEnableTimer(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-emerald-600"
                />
                <div>
                  <p className="font-semibold text-slate-900">Bật đồng hồ đếm ngược</p>
                  <p className="text-slate-500 mt-0.5">Tính giờ {draft.durationMinutes} phút khi học sinh làm bài</p>
                </div>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-slate-200 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={showSolutionsAfterSubmit}
                  onChange={(e) => setShowSolutionsAfterSubmit(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded text-emerald-600"
                />
                <div>
                  <p className="font-semibold text-slate-900">Hiện lời giải sau khi nộp bài</p>
                  <p className="text-slate-500 mt-0.5">Giúp phụ huynh và học sinh xem hướng dẫn sửa lỗi</p>
                </div>
              </label>

              <label className="block p-3 rounded-xl bg-white border border-slate-200 text-xs space-y-1">
                <span className="font-semibold text-slate-900 block">Thời hạn truy cập link</span>
                <select
                  value={expiresInDays === null ? 'never' : String(expiresInDays)}
                  onChange={(e) =>
                    setExpiresInDays(e.target.value === 'never' ? null : Number(e.target.value))
                  }
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-900 text-xs"
                >
                  <option value="3">3 ngày</option>
                  <option value="7">7 ngày</option>
                  <option value="14">14 ngày</option>
                  <option value="30">30 ngày</option>
                  <option value="never">Không giới hạn thời gian</option>
                </select>
              </label>
            </div>

            <div className="flex items-center justify-end gap-3">
              {!draft.approvedByTeacher && (
                <button
                  type="button"
                  onClick={handleToggleApprove}
                  className="px-4 py-2 rounded-xl bg-amber-600 text-white text-xs font-bold hover:bg-amber-700"
                >
                  Xác nhận duyệt đề ngay
                </button>
              )}
              <button
                type="button"
                disabled={creatingLink || !draft.approvedByTeacher}
                onClick={handleCreatePracticeLink}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 disabled:opacity-50"
              >
                {creatingLink ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
                Tạo link luyện tập ngay
              </button>
            </div>
          </div>
        )}

        {notice && (
          <div
            className={`flex items-start gap-2.5 p-3.5 rounded-xl border text-sm ${
              notice.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            {notice.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {/* Workspace Sub-tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
          <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
            {[
              { id: 'exam' as const, label: 'Nội dung đề kiểm tra' },
              { id: 'answers' as const, label: 'Đáp án & Hướng dẫn chấm' },
              { id: 'matrix' as const, label: `Ma trận & Kiểm định${uncertainCount > 0 ? ` (${uncertainCount})` : ''}` },
              { id: 'links' as const, label: `Link phụ huynh (${examLinks.length})` },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  activeTab === t.id
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === 'exam' && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setPaperPreview(false)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  !paperPreview ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" /> Chỉnh sửa
              </button>
              <button
                type="button"
                onClick={() => setPaperPreview(true)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  paperPreview ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                }`}
              >
                <Eye className="w-3.5 h-3.5" /> Xem bản in A4
              </button>
            </div>
          )}
        </div>
      </div>

      {/* TAB 1: EXAM CONTENT (EDIT OR A4 PAPER PREVIEW) */}
      {activeTab === 'exam' && (
        paperPreview ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 max-w-4xl mx-auto exam-paper-font text-slate-950 space-y-6">
            {/* Official Vietnamese Elementary Exam Header */}
            <div className="grid grid-cols-2 gap-6 text-sm border-b border-slate-300 pb-4">
              <div className="text-center space-y-1">
                <p className="font-bold uppercase">{draft.schoolName}</p>
                <p>Lớp: {draft.grade}........</p>
                <p className="text-left pt-2">Họ và tên: ............................................</p>
              </div>
              <div className="text-center space-y-1">
                <p className="font-bold uppercase">ĐỀ KIỂM TRA {draft.semester}</p>
                <p className="font-bold">
                  Môn: {draft.subject} – Lớp {draft.grade} ({draft.examCode})
                </p>
                <p className="italic">Năm học: {draft.schoolYear}</p>
                <p className="italic">Thời gian làm bài: {draft.durationMinutes} phút</p>
              </div>
            </div>

            {/* Score & Teacher Comment Box */}
            <table className="w-full border-collapse border border-slate-800 text-sm">
              <tbody>
                <tr>
                  <td className="w-1/4 border border-slate-800 p-3 align-top text-center font-bold h-24">
                    Điểm
                  </td>
                  <td className="w-3/4 border border-slate-800 p-3 align-top">
                    <p className="font-bold">Nhận xét của giáo viên:</p>
                    <p className="mt-4 text-slate-400">....................................................................................................</p>
                    <p className="mt-2 text-slate-400">....................................................................................................</p>
                  </td>
                </tr>
              </tbody>
            </table>

            {draft.generalInstructions && (
              <p className="italic text-sm">{draft.generalInstructions}</p>
            )}

            {draft.sections.map((section) => (
              <div key={section.id} className="space-y-4">
                <div>
                  <h2 className="font-bold text-base">{section.title}</h2>
                  {section.instructions && <p className="italic text-sm">{section.instructions}</p>}
                </div>

                {section.questions.map((q) => (
                  <div key={q.id} className="space-y-2 text-[15px] leading-relaxed">
                    {q.readingPassage && (
                      <blockquote className="italic px-4 py-2 bg-slate-50 border border-slate-200 rounded text-sm whitespace-pre-line">
                        {q.readingPassage}
                      </blockquote>
                    )}
                    <p className="whitespace-pre-line">
                      <strong>
                        {q.displayNumber} ({formatPoints(q.points)} điểm):
                      </strong>{' '}
                      {q.prompt}
                    </p>
                    {(q.visualSpec || q.visualNote) && (
                      <div className="flex justify-center">
                        <ExamVisualRenderer visualSpec={q.visualSpec} visualNote={q.visualNote} />
                      </div>
                    )}
                    {q.tableData && q.tableData.headers.length > 0 && (
                      <table className="w-full border-collapse border border-slate-700 text-sm my-2">
                        <thead>
                          <tr className="bg-slate-100">
                            {q.tableData.headers.map((h, i) => (
                              <th key={i} className="border border-slate-700 px-3 py-1.5 text-center font-bold">
                                {h}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {q.tableData.rows.map((row, ri) => (
                            <tr key={ri}>
                              {row.map((cell, ci) => (
                                <td key={ci} className="border border-slate-700 px-3 py-1.5">
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                    {q.options && q.options.length > 0 ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-1 pl-6">
                        {q.options.map((opt) => (
                          <p key={opt.label}>
                            <strong>{opt.label}.</strong> {opt.text}
                          </p>
                        ))}
                      </div>
                    ) : (
                      <div className="space-y-3 pt-1">
                        {Array.from({ length: q.answerLines || (q.type === 'essay' ? 5 : 2) }).map((_, i) => (
                          <div key={i} className="border-b border-dotted border-slate-400 h-5" />
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ))}

            <p className="text-center font-bold pt-6">--- HẾT ---</p>
          </div>
        ) : (
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
            {/* Editable Metadata */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <label className="block space-y-1 md:col-span-2">
                <span className="text-xs font-semibold text-slate-700">Tiêu đề đề kiểm tra</span>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Tên trường</span>
                <input
                  type="text"
                  value={draft.schoolName}
                  onChange={(e) => setDraft({ ...draft, schoolName: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Mã đề</span>
                <input
                  type="text"
                  value={draft.examCode}
                  onChange={(e) => setDraft({ ...draft, examCode: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Thời gian (phút)</span>
                <input
                  type="number"
                  value={draft.durationMinutes}
                  onChange={(e) => setDraft({ ...draft, durationMinutes: Number(e.target.value) || 40 })}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm tabular-nums"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Năm học</span>
                <input
                  type="text"
                  value={draft.schoolYear}
                  onChange={(e) => setDraft({ ...draft, schoolYear: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm"
                />
              </label>
            </div>

            {draft.sections.map((section, secIdx) => (
              <div key={section.id} className="space-y-4">
                <input
                  type="text"
                  value={section.title}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      sections: draft.sections.map((s, si) =>
                        si === secIdx ? { ...s, title: e.target.value } : s
                      ),
                    })
                  }
                  className="w-full font-bold text-base text-blue-900 border-b border-slate-200 pb-2 focus:outline-none focus:border-blue-500"
                />
                <div className="space-y-4">
                  {section.questions.map((q, qIdx) => (
                    <div
                      key={q.id}
                      className={`p-4 rounded-xl border space-y-3 ${
                        q.needsReview && !q.verifiedByTeacher
                          ? 'border-amber-300 bg-amber-50/40'
                          : 'border-slate-200'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-slate-900">{q.displayNumber}</span>
                          <span>·</span>
                          <span>{questionTypeLabel(q.type)}</span>
                          <span>·</span>
                          <span>{cognitiveLabel(q.cognitiveLevel)}</span>
                          <span>·</span>
                          <label className="inline-flex items-center gap-1">
                            <span>Điểm:</span>
                            <input
                              type="number"
                              step="0.25"
                              value={q.points}
                              onChange={(e) =>
                                updateQuestion(secIdx, qIdx, { points: Number(e.target.value) || 0 })
                              }
                              className="w-16 px-2 py-0.5 rounded border border-slate-200 bg-white font-semibold tabular-nums text-slate-900"
                            />
                          </label>
                        </div>

                        {q.needsReview && !q.verifiedByTeacher && (
                          <button
                            type="button"
                            onClick={() =>
                              updateQuestion(secIdx, qIdx, { needsReview: false, verifiedByTeacher: true })
                            }
                            className="inline-flex items-center gap-1 text-amber-800 font-semibold hover:underline"
                          >
                            <AlertTriangle className="w-3.5 h-3.5" /> Xác nhận đã kiểm tra
                          </button>
                        )}
                      </div>

                      {q.needsReview && q.reviewNote && !q.verifiedByTeacher && (
                        <p className="text-xs text-amber-900 bg-amber-100/70 rounded-lg px-3 py-2">
                          Cần lưu ý: {q.reviewNote}
                        </p>
                      )}

                      {q.readingPassage !== undefined && (
                        <textarea
                          rows={3}
                          value={q.readingPassage}
                          onChange={(e) => updateQuestion(secIdx, qIdx, { readingPassage: e.target.value })}
                          placeholder="Đoạn văn đọc hiểu..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-700"
                        />
                      )}

                      <textarea
                        rows={2}
                        value={q.prompt}
                        onChange={(e) => updateQuestion(secIdx, qIdx, { prompt: e.target.value })}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />

                      {q.visualSpec && (
                        <ExamVisualRenderer visualSpec={q.visualSpec} compact />
                      )}

                      {q.visualNote && (
                        <input
                          type="text"
                          value={q.visualNote}
                          onChange={(e) => updateQuestion(secIdx, qIdx, { visualNote: e.target.value })}
                          className="w-full px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50/40 text-xs text-slate-800"
                        />
                      )}

                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, oi) => (
                            <div key={opt.label} className="flex items-center gap-2">
                              <span className="w-6 font-bold text-xs text-slate-700">{opt.label}.</span>
                              <input
                                type="text"
                                value={opt.text}
                                onChange={(e) =>
                                  updateQuestion(secIdx, qIdx, {
                                    options: q.options!.map((o, idx) =>
                                      idx === oi ? { ...o, text: e.target.value } : o
                                    ),
                                  })
                                }
                                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm"
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* TAB 2: ANSWER KEY & GRADING RUBRIC */}
      {activeTab === 'answers' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  Bảng tổng hợp đáp án &amp; Hướng dẫn chấm chi tiết
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Giáo viên có thể chỉnh sửa trực tiếp mọi đáp án, lời giải và thang điểm trước khi xuất Word
                  hoặc gửi link luyện tập.
                </p>
              </div>
              <button
                type="button"
                disabled={generatingAnswers}
                onClick={handleAiGenerateAnswers}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
              >
                {generatingAnswers ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {generatingAnswers ? 'AI đang rà soát & tạo đáp án...' : 'AI tạo & kiểm tra lại đáp án'}
              </button>
            </div>

            {/* Summary Table */}
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4 font-semibold">Câu / Bài</th>
                    <th className="py-2.5 px-4 font-semibold">Dạng bài</th>
                    <th className="py-2.5 px-4 font-semibold">Đáp án chuẩn</th>
                    <th className="py-2.5 px-4 text-right font-semibold">Điểm</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {allQuestions.map((q) => (
                    <tr key={q.id}>
                      <td className="py-2.5 px-4 font-semibold text-slate-900">{q.displayNumber}</td>
                      <td className="py-2.5 px-4 text-xs text-slate-600">{questionTypeLabel(q.type)}</td>
                      <td className="py-2.5 px-4 font-semibold text-blue-700">
                        {q.correctAnswer || <span className="text-slate-400 font-normal">Chưa có đáp án</span>}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold tabular-nums text-slate-900">
                        {formatPoints(q.points)} đ
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Detailed Editable Answer Key per Question */}
            <div className="space-y-4">
              {draft.sections.map((section, secIdx) => (
                <div key={section.id} className="space-y-3">
                  <h3 className="text-sm font-bold text-blue-900 pt-2">{section.title}</h3>
                  {section.questions.map((q, qIdx) => (
                    <div key={q.id} className="p-4 rounded-xl border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-900">
                          {q.displayNumber} · {formatPoints(q.points)} điểm
                        </span>
                        <span className="text-slate-500">{q.topic || questionTypeLabel(q.type)}</span>
                      </div>
                      <p className="text-xs text-slate-600">{q.prompt}</p>
                      {q.visualSpec && (
                        <ExamVisualRenderer visualSpec={q.visualSpec} compact />
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-emerald-800">Đáp án đúng</span>
                          <input
                            type="text"
                            value={q.correctAnswer}
                            onChange={(e) =>
                              updateQuestion(secIdx, qIdx, { correctAnswer: e.target.value })
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/30 text-sm font-semibold text-slate-900"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">
                            Hướng dẫn chấm &amp; biểu điểm
                          </span>
                          <input
                            type="text"
                            value={q.gradingGuide || ''}
                            onChange={(e) =>
                              updateQuestion(secIdx, qIdx, { gradingGuide: e.target.value })
                            }
                            placeholder="Ví dụ: Đúng phép tính 0,5 điểm, đúng đáp số 0,5 điểm"
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-slate-800"
                          />
                        </label>
                      </div>

                      <label className="block space-y-1">
                        <span className="text-xs font-semibold text-slate-700">
                          Lời giải chi tiết (hiển thị cho học sinh sửa lỗi sau khi nộp bài)
                        </span>
                        <textarea
                          rows={2}
                          value={q.solution}
                          onChange={(e) => updateQuestion(secIdx, qIdx, { solution: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800"
                        />
                      </label>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: MATRIX & QUALITY CHECKS */}
      {activeTab === 'matrix' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
            <h2 className="text-base font-bold text-slate-900">Ma trận nhận thức &amp; Cấu trúc đề</h2>
            <div className="space-y-3">
              {[
                {
                  label: 'Mức 1 – Nhận biết',
                  stat: draft.matrix.cognitiveBreakdown.nhan_biet,
                  bar: 'bg-sky-500',
                },
                {
                  label: 'Mức 2 – Thông hiểu',
                  stat: draft.matrix.cognitiveBreakdown.thong_hieu,
                  bar: 'bg-blue-600',
                },
                {
                  label: 'Mức 3 – Vận dụng',
                  stat: draft.matrix.cognitiveBreakdown.van_dung,
                  bar: 'bg-emerald-600',
                },
              ].map((row) => (
                <div key={row.label} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-800">{row.label}</span>
                    <span className="text-slate-600 tabular-nums">
                      {row.stat.count} câu ({row.stat.percent}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${row.stat.percent}%` }} />
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2 text-sm">
              <p className="text-xs font-semibold text-slate-700">Chủ đề kiến thức bao phủ</p>
              <p className="text-sm text-slate-600">
                {draft.matrix.topics.length > 0 ? draft.matrix.topics.join(' · ') : 'Đang cập nhật'}
              </p>
              <p className="text-xs font-semibold text-slate-700 pt-2">Các dạng câu hỏi</p>
              <p className="text-sm text-slate-600">
                {draft.matrix.questionTypes.join(' · ')}
              </p>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-base font-bold text-slate-900">Kiểm định độ chính xác &amp; Cảnh báo AI</h2>

            {draft.qualityNotes && draft.qualityNotes.length > 0 ? (
              <ul className="space-y-2 text-sm text-slate-700">
                {draft.qualityNotes.map((note, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>{note}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-slate-500">
                Thầy cô nên nhấn "AI tạo &amp; kiểm tra lại đáp án" hoặc rà soát thủ công từng câu trước khi duyệt.
              </p>
            )}

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-xs font-semibold text-slate-700">
                Câu hỏi AI đánh dấu cần giáo viên kiểm tra ({uncertainCount})
              </p>
              {uncertainCount === 0 ? (
                <p className="text-xs text-emerald-700">
                  Không còn câu hỏi nào có cảnh báo chưa rà soát.
                </p>
              ) : (
                <ul className="space-y-2">
                  {allQuestions
                    .filter((q) => q.needsReview && !q.verifiedByTeacher)
                    .map((q) => (
                      <li
                        key={q.id}
                        className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900"
                      >
                        <p className="font-bold">{q.displayNumber}</p>
                        <p className="mt-0.5">{q.reviewNote || 'Cần đối chiếu lại nội dung hoặc đáp án.'}</p>
                      </li>
                    ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: PRACTICE LINKS FOR THIS EXAM */}
      {activeTab === 'links' && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Danh sách đường link luyện tập của đề này
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Phụ huynh mở đường link trên mọi thiết bị mà không cần đăng nhập; đáp án được ẩn cho đến khi nộp bài.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowLinkPanel(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
            >
              <Link2 className="w-3.5 h-3.5" /> Tạo link mới
            </button>
          </div>

          {examLinks.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Chưa có đường link luyện tập nào cho đề này. Nhấn "TẠO LINK GỬI PHỤ HUYNH" để phát hành.
            </p>
          ) : (
            <div className="space-y-3">
              {examLinks.map((link) => {
                const url = buildPracticeUrl(link.id);
                const zaloMsg = buildZaloMessage(link);
                return (
                  <div
                    key={link.id}
                    className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <p className="text-sm font-bold text-slate-900">
                          Mã link: <span className="font-mono text-blue-700">{link.id}</span> ·{' '}
                          <span className={link.isActive ? 'text-emerald-700' : 'text-slate-500'}>
                            {link.isActive ? 'Đang mở' : 'Đang tạm đóng'}
                          </span>
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                          Tạo lúc {formatDateTimeVN(link.createdAt)} ·{' '}
                          {link.expiresAt ? `Hết hạn: ${formatDateTimeVN(link.expiresAt)}` : 'Không giới hạn thời hạn'} ·{' '}
                          {link.submissionCount} lượt nộp bài
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenPracticePreview(link.id)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                        >
                          <ExternalLink className="w-3.5 h-3.5" /> Mở giao diện học sinh
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.updateLink(link.id, { isActive: !link.isActive });
                            await onRefreshData();
                          }}
                          className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {link.isActive ? 'Tạm đóng link' : 'Mở lại link'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteLink(link.id);
                            await onRefreshData();
                          }}
                          title="Xóa link"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        readOnly
                        value={url}
                        className="flex-1 px-3 py-2 rounded-lg bg-white border border-slate-200 font-mono text-xs text-slate-700"
                      />
                      <button
                        type="button"
                        onClick={() => copyText(url, `url_${link.id}`)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                      >
                        {copiedId === `url_${link.id}` ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-600" /> Đã sao chép link
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" /> Sao chép link
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => copyText(zaloMsg, `zalo_${link.id}`)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-600 text-white text-xs font-semibold hover:bg-sky-700 whitespace-nowrap"
                      >
                        {copiedId === `zalo_${link.id}` ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Đã chép tin nhắn Zalo
                          </>
                        ) : (
                          <>
                            <Share2 className="w-3.5 h-3.5" /> Chép tin nhắn gửi Zalo
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
