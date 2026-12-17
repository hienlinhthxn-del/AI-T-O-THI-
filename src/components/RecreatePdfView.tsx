import {
  AlertTriangle,
  CheckCircle2,
  CopyCheck,
  Eye,
  FileText,
  FileUp,
  Loader2,
  Plus,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { ExamDocument, ExamQuestion, UploadedPdfRecord } from '../types';
import {
  api,
  cognitiveLabel,
  formatDateVN,
  formatPoints,
  questionTypeLabel,
  SEMESTER_OPTIONS,
  SUBJECT_OPTIONS,
  TEXTBOOK_OPTIONS,
} from '../utils/api';
import { ExamVisualRenderer } from './ExamVisualRenderer';

interface RecreatePdfViewProps {
  pdfs: UploadedPdfRecord[];
  onRefreshData: () => Promise<void>;
  onCreatedExam: (exam: ExamDocument) => void;
}

export function RecreatePdfView({
  pdfs,
  onRefreshData,
  onCreatedExam,
}: RecreatePdfViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [savingReplica, setSavingReplica] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [activeRecord, setActiveRecord] = useState<UploadedPdfRecord | null>(null);
  const [draftExam, setDraftExam] = useState<ExamDocument | null>(null);

  const handleFileSelected = async (file: File) => {
    setErrorMsg(null);
    setStatusMsg(null);
    if (file.size > 20 * 1024 * 1024) {
      setErrorMsg('Dung lượng file vượt quá 20MB. Vui lòng chọn file nhỏ hơn.');
      return;
    }

    setAnalyzing(true);
    try {
      const res = await api.analyzePdf(file);
      if (!res || !res.record) {
        throw new Error('Không nhận được kết quả phân tích từ máy chủ. Vui lòng thử lại.');
      }
      setActiveRecord(res.record);
      if (res.record.parsedExam) {
        setDraftExam(JSON.parse(JSON.stringify(res.record.parsedExam)));
        setStatusMsg(
          `Đã nhận diện thành công ${res.record.parsedExam.matrix.totalQuestions} câu hỏi từ "${res.record.fileName}". Thầy cô hãy rà soát và chỉnh sửa (nếu cần) rồi nhấn "TẠO LẠI ĐỀ GỐC".`
        );
      }
      await onRefreshData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể đọc file PDF này.';
      setErrorMsg(msg);
      await onRefreshData();
    } finally {
      setAnalyzing(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) void handleFileSelected(file);
  };

  const updateQuestionField = (
    secIdx: number,
    qIdx: number,
    patch: Partial<ExamQuestion>
  ) => {
    if (!draftExam) return;
    const next = { ...draftExam, sections: draftExam.sections.map((s, si) => {
      if (si !== secIdx) return s;
      return {
        ...s,
        questions: s.questions.map((q, qi) => (qi === qIdx ? { ...q, ...patch } : q)),
      };
    }) };
    setDraftExam(next);
  };

  const updateOptionText = (secIdx: number, qIdx: number, optIdx: number, text: string) => {
    if (!draftExam) return;
    const sec = draftExam.sections[secIdx];
    const q = sec.questions[qIdx];
    const options = (q.options || []).map((o, i) => (i === optIdx ? { ...o, text } : o));
    updateQuestionField(secIdx, qIdx, { options });
  };

  const handleRecreateOriginal = async () => {
    if (!draftExam) return;
    setSavingReplica(true);
    setErrorMsg(null);
    try {
      const payload: ExamDocument = {
        ...draftExam,
        mode: 'recreated',
        examCode: 'Đề tái tạo nguyên bản',
        parentSourceId: activeRecord?.id || draftExam.parentSourceId,
      };
      const res = await api.createExam(payload);
      await onRefreshData();
      onCreatedExam(res.exam);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể lưu đề tái tạo.');
    } finally {
      setSavingReplica(false);
    }
  };

  const handleDeletePdf = async (id: string) => {
    try {
      await api.deletePdf(id);
      if (activeRecord?.id === id) {
        setActiveRecord(null);
        setDraftExam(null);
      }
      await onRefreshData();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Không thể xóa tài liệu.');
    }
  };

  const reviewWarningCount = draftExam
    ? draftExam.sections.reduce(
        (acc, s) => acc + s.questions.filter((q) => q.needsReview && !q.verifiedByTeacher).length,
        0
      )
    : 0;

  return (
    <div className="space-y-6">
      {/* Header & Process Steps */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Tái tạo đề kiểm tra từ PDF
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Chế độ sao chép nguyên bản: giữ đúng câu hỏi, thứ tự, số liệu, bảng biểu, hình ảnh mô tả
            và thang điểm của đề gốc. AI không tự ý thay đổi nội dung và sẽ báo lỗi nếu file không
            đọc được.
          </p>
        </div>

        <ol className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {[
            { step: '01', label: 'Tải file PDF / bản scan', active: !draftExam && !analyzing },
            { step: '02', label: 'AI đọc & nhận diện đề', active: analyzing },
            { step: '03', label: 'Kiểm tra & chỉnh sửa', active: Boolean(draftExam) },
            { step: '04', label: 'Nhấn Tạo lại đề gốc', active: savingReplica },
          ].map((item) => (
            <li
              key={item.step}
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                item.active
                  ? 'border-blue-300 bg-blue-50 text-blue-900 font-semibold'
                  : 'border-slate-200 bg-slate-50/70 text-slate-600'
              }`}
            >
              <span className="font-mono font-bold mr-1.5">{item.step}.</span>
              {item.label}
            </li>
          ))}
        </ol>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
            dragActive
              ? 'border-blue-500 bg-blue-50/60'
              : 'border-slate-300 bg-slate-50/50 hover:border-blue-400'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".pdf,application/pdf,image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleFileSelected(file);
              e.target.value = '';
            }}
          />

          {analyzing ? (
            <div className="space-y-3 py-4">
              <Loader2 className="w-10 h-10 text-blue-600 animate-spin mx-auto" />
              <p className="text-base font-semibold text-slate-900">
                AI đang đọc và phân tích toàn bộ nội dung đề kiểm tra...
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Hệ thống đang nhận diện văn bản, phép tính, bảng biểu, số điểm và kiểm tra từng câu
                hỏi. Quá trình thường mất 10 – 25 giây tùy độ dài file PDF.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center mx-auto">
                <UploadCloud className="w-6 h-6" />
              </div>
              <div>
                <p className="text-base font-semibold text-slate-900">
                  Kéo thả file PDF đề kiểm tra vào đây hoặc chọn từ máy tính
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Hỗ trợ PDF văn bản, PDF scan từ giấy, ảnh chụp đề rõ nét (PNG/JPG) · Dung lượng
                  tối đa 20MB
                </p>
              </div>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors"
                >
                  <FileUp className="w-4 h-4" />
                  Chọn file PDF đề kiểm tra
                </button>
              </div>
            </div>
          )}
        </div>

        {errorMsg && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-red-600" />
            <div>
              <p className="font-semibold">Không thể đọc hoặc xử lý file PDF</p>
              <p className="mt-0.5 text-red-700">{errorMsg}</p>
            </div>
          </div>
        )}

        {statusMsg && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-emerald-600" />
            <p>{statusMsg}</p>
          </div>
        )}
      </div>

      {/* Step 3 & 4: Preview & Edit Recognized Exam */}
      {draftExam && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-6">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Bước 3: Xem trước &amp; kiểm tra nội dung đã nhận diện
              </h2>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Nguồn: {draftExam.sourceFileName || activeRecord?.fileName} ·{' '}
                {draftExam.sections.reduce((acc, s) => acc + s.questions.length, 0)} câu hỏi · Tổng{' '}
                {formatPoints(
                  draftExam.sections.reduce(
                    (acc, s) => acc + s.questions.reduce((qs, q) => qs + (Number(q.points) || 0), 0),
                    0
                  )
                )}{' '}
                điểm
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {activeRecord && (
                <a
                  href={`/api/pdfs/${activeRecord.id}/file`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 text-slate-700 text-sm font-medium hover:bg-slate-50 whitespace-nowrap"
                >
                  <Eye className="w-4 h-4" />
                  Xem file PDF gốc
                </a>
              )}
              <button
                type="button"
                disabled={savingReplica}
                onClick={handleRecreateOriginal}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 transition-colors disabled:opacity-60 whitespace-nowrap"
              >
                {savingReplica ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CopyCheck className="w-4 h-4" />
                )}
                TẠO LẠI ĐỀ GỐC
              </button>
            </div>
          </div>

          {reviewWarningCount > 0 && (
            <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
              <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5 text-amber-600" />
              <div>
                <p className="font-semibold">
                  Có {reviewWarningCount} câu hỏi AI đánh dấu chưa chắc chắn 100%
                </p>
                <p className="text-xs text-amber-800 mt-0.5">
                  Thầy cô vui lòng đối chiếu các câu được đánh dấu màu vàng bên dưới với file gốc
                  trước khi nhấn "TẠO LẠI ĐỀ GỐC".
                </p>
              </div>
            </div>
          )}

          {/* Exam Metadata Inputs */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-200">
            <label className="block space-y-1 md:col-span-2">
              <span className="text-xs font-semibold text-slate-700">Tiêu đề đề kiểm tra</span>
              <input
                type="text"
                value={draftExam.title}
                onChange={(e) => setDraftExam({ ...draftExam, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Tên trường</span>
              <input
                type="text"
                value={draftExam.schoolName}
                onChange={(e) => setDraftExam({ ...draftExam, schoolName: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Môn học</span>
              <select
                value={draftExam.subject}
                onChange={(e) => setDraftExam({ ...draftExam, subject: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {SUBJECT_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
                {!SUBJECT_OPTIONS.includes(draftExam.subject) && (
                  <option value={draftExam.subject}>{draftExam.subject}</option>
                )}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Khối lớp</span>
              <select
                value={draftExam.grade}
                onChange={(e) => setDraftExam({ ...draftExam, grade: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {[1, 2, 3, 4, 5].map((g) => (
                  <option key={g} value={g}>
                    Lớp {g}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Thời gian làm bài (phút)</span>
              <input
                type="number"
                min={10}
                max={120}
                value={draftExam.durationMinutes}
                onChange={(e) =>
                  setDraftExam({ ...draftExam, durationMinutes: Number(e.target.value) || 40 })
                }
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Học kỳ</span>
              <select
                value={draftExam.semester}
                onChange={(e) => setDraftExam({ ...draftExam, semester: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {SEMESTER_OPTIONS.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
                {!SEMESTER_OPTIONS.includes(draftExam.semester) && (
                  <option value={draftExam.semester}>{draftExam.semester}</option>
                )}
              </select>
            </label>
            <label className="block space-y-1 md:col-span-2">
              <span className="text-xs font-semibold text-slate-700">Bộ sách giáo khoa</span>
              <select
                value={draftExam.textbookSet}
                onChange={(e) => setDraftExam({ ...draftExam, textbookSet: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-white border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {TEXTBOOK_OPTIONS.map((tb) => (
                  <option key={tb} value={tb}>
                    {tb}
                  </option>
                ))}
                {!TEXTBOOK_OPTIONS.includes(draftExam.textbookSet) && (
                  <option value={draftExam.textbookSet}>{draftExam.textbookSet}</option>
                )}
              </select>
            </label>
          </div>

          {/* Sections & Editable Questions */}
          <div className="space-y-6">
            {draftExam.sections.map((section, secIdx) => (
              <div key={section.id} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pb-2 border-b border-slate-200">
                  <input
                    type="text"
                    value={section.title}
                    onChange={(e) => {
                      const nextSections = draftExam.sections.map((s, idx) =>
                        idx === secIdx ? { ...s, title: e.target.value } : s
                      );
                      setDraftExam({ ...draftExam, sections: nextSections });
                    }}
                    className="flex-1 font-bold text-base text-blue-900 bg-transparent border border-transparent hover:border-slate-300 focus:border-blue-500 rounded-lg px-2 py-1 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const newQ: ExamQuestion = {
                        id: `q_custom_${Date.now()}`,
                        order: section.questions.length + 1,
                        displayNumber: `Câu ${section.questions.length + 1}`,
                        type: 'essay',
                        prompt: '',
                        points: 1,
                        cognitiveLevel: 'thong_hieu',
                        correctAnswer: '',
                        solution: '',
                      };
                      const nextSections = draftExam.sections.map((s, idx) =>
                        idx === secIdx ? { ...s, questions: [...s.questions, newQ] } : s
                      );
                      setDraftExam({ ...draftExam, sections: nextSections });
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700 hover:text-blue-800 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" /> Thêm câu
                  </button>
                </div>

                <div className="space-y-4">
                  {section.questions.map((q, qIdx) => (
                    <div
                      key={q.id}
                      className={`p-4 rounded-xl border space-y-3 ${
                        q.needsReview && !q.verifiedByTeacher
                          ? 'border-amber-300 bg-amber-50/40'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex flex-wrap items-center gap-2 text-slate-600">
                          <input
                            type="text"
                            value={q.displayNumber}
                            onChange={(e) =>
                              updateQuestionField(secIdx, qIdx, { displayNumber: e.target.value })
                            }
                            className="w-24 font-bold text-slate-900 px-2 py-1 rounded border border-slate-200 bg-white"
                          />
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
                              min="0"
                              value={q.points}
                              onChange={(e) =>
                                updateQuestionField(secIdx, qIdx, {
                                  points: Number(e.target.value) || 0,
                                })
                              }
                              className="w-16 px-2 py-0.5 rounded border border-slate-200 bg-white font-semibold tabular-nums text-slate-900"
                            />
                          </label>
                        </div>

                        <div className="flex items-center gap-2">
                          {q.needsReview && !q.verifiedByTeacher && (
                            <button
                              type="button"
                              onClick={() =>
                                updateQuestionField(secIdx, qIdx, {
                                  verifiedByTeacher: true,
                                  needsReview: false,
                                })
                              }
                              className="inline-flex items-center gap-1 text-amber-800 font-semibold hover:underline"
                            >
                              <AlertTriangle className="w-3.5 h-3.5" /> Đánh dấu đã rà soát
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const nextSections = draftExam.sections.map((s, idx) =>
                                idx === secIdx
                                  ? { ...s, questions: s.questions.filter((_, i) => i !== qIdx) }
                                  : s
                              );
                              setDraftExam({ ...draftExam, sections: nextSections });
                            }}
                            title="Xóa câu hỏi này"
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {q.needsReview && q.reviewNote && !q.verifiedByTeacher && (
                        <p className="text-xs text-amber-900 bg-amber-100/70 rounded-lg px-3 py-2">
                          Ghi chú AI cần kiểm tra: {q.reviewNote}
                        </p>
                      )}

                      {q.readingPassage !== undefined && (
                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-slate-500">
                            Đoạn văn / Ngữ liệu đi kèm
                          </span>
                          <textarea
                            rows={3}
                            value={q.readingPassage}
                            onChange={(e) =>
                              updateQuestionField(secIdx, qIdx, { readingPassage: e.target.value })
                            }
                            className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                          />
                        </label>
                      )}

                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-500">Nội dung câu hỏi</span>
                        <textarea
                          rows={2}
                          value={q.prompt}
                          onChange={(e) =>
                            updateQuestionField(secIdx, qIdx, { prompt: e.target.value })
                          }
                          className="w-full px-3 py-2 rounded-lg border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                      </label>

                      {q.visualSpec && (
                        <div className="space-y-1">
                          <span className="text-xs font-medium text-blue-700 block">
                            Hình vẽ minh họa AI tự vẽ lại như mẫu
                          </span>
                          <ExamVisualRenderer visualSpec={q.visualSpec} compact />
                        </div>
                      )}

                      {q.visualNote && (
                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-blue-700">
                            Mô tả hình ảnh / sơ đồ trong đề gốc
                          </span>
                          <input
                            type="text"
                            value={q.visualNote}
                            onChange={(e) =>
                              updateQuestionField(secIdx, qIdx, { visualNote: e.target.value })
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50/40 text-xs text-slate-800"
                          />
                        </label>
                      )}

                      {q.tableData && q.tableData.headers.length > 0 && (
                        <div className="overflow-x-auto rounded-lg border border-slate-200">
                          <table className="w-full text-xs text-left border-collapse">
                            <thead className="bg-slate-50">
                              <tr>
                                {q.tableData.headers.map((h, hi) => (
                                  <th
                                    key={hi}
                                    className="px-3 py-2 font-semibold text-slate-700 border-b border-r last:border-r-0 border-slate-200"
                                  >
                                    {h}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {q.tableData.rows.map((row, ri) => (
                                <tr key={ri} className="border-b last:border-b-0 border-slate-200">
                                  {row.map((cell, ci) => (
                                    <td
                                      key={ci}
                                      className="px-3 py-1.5 text-slate-800 border-r last:border-r-0 border-slate-200"
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {q.options && q.options.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((opt, optIdx) => (
                            <div key={opt.label} className="flex items-center gap-2">
                              <span className="w-7 text-center font-bold text-xs text-slate-700">
                                {opt.label}.
                              </span>
                              <input
                                type="text"
                                value={opt.text}
                                onChange={(e) =>
                                  updateOptionText(secIdx, qIdx, optIdx, e.target.value)
                                }
                                className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm text-slate-900"
                              />
                            </div>
                          ))}
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-emerald-800">
                            Đáp án nhận diện / gợi ý
                          </span>
                          <input
                            type="text"
                            value={q.correctAnswer}
                            onChange={(e) =>
                              updateQuestionField(secIdx, qIdx, { correctAnswer: e.target.value })
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-emerald-200 bg-emerald-50/30 text-sm text-slate-900"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-xs font-medium text-slate-600">
                            Lời giải / Hướng dẫn
                          </span>
                          <input
                            type="text"
                            value={q.solution}
                            onChange={(e) =>
                              updateQuestionField(secIdx, qIdx, { solution: e.target.value })
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-sm text-slate-800"
                          />
                        </label>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
            <button
              type="button"
              onClick={() => {
                setDraftExam(null);
                setActiveRecord(null);
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Đóng bản xem trước
            </button>
            <button
              type="button"
              disabled={savingReplica}
              onClick={handleRecreateOriginal}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {savingReplica ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CopyCheck className="w-4 h-4" />
              )}
              TẠO LẠI ĐỀ GỐC
            </button>
          </div>
        </div>
      )}

      {/* List of Uploaded PDFs */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <h2 className="text-base font-bold text-slate-900 mb-1">Kho đề PDF đã tải lên</h2>
        <p className="text-xs text-slate-500 mb-4">
          Chọn lại bất kỳ file PDF nào đã tải lên để kiểm tra hoặc tạo bản tái tạo mới.
        </p>

        {pdfs.length === 0 ? (
          <p className="text-sm text-slate-500 py-6 text-center">
            Chưa có file PDF nào được lưu trong kho.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Tên file PDF</th>
                  <th className="py-2.5 px-3 font-semibold">Phân tích</th>
                  <th className="py-2.5 px-3 font-semibold">Ngày tải lên</th>
                  <th className="py-2.5 pl-3 text-right font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {pdfs.map((pdf) => (
                  <tr key={pdf.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2.5">
                        <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                        <span className="font-medium text-slate-900 truncate max-w-xs">
                          {pdf.fileName}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 tabular-nums">
                      {pdf.readable && pdf.parsedExam ? (
                        <span>
                          {pdf.parsedExam.subject} · Lớp {pdf.parsedExam.grade} ·{' '}
                          {pdf.parsedExam.matrix.totalQuestions} câu
                        </span>
                      ) : (
                        <span className="text-red-600">
                          {pdf.unreadableReason || 'Không đọc được'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-500 tabular-nums">
                      {formatDateVN(pdf.uploadedAt)}
                    </td>
                    <td className="py-3 pl-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        {pdf.readable && pdf.parsedExam && (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveRecord(pdf);
                              setDraftExam(JSON.parse(JSON.stringify(pdf.parsedExam)));
                              setStatusMsg(null);
                              setErrorMsg(null);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100"
                          >
                            Mở xem &amp; Tái tạo
                          </button>
                        )}
                        <a
                          href={`/api/pdfs/${pdf.id}/file`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-600 text-xs hover:bg-slate-50"
                        >
                          Xem file
                        </a>
                        <button
                          type="button"
                          onClick={() => handleDeletePdf(pdf.id)}
                          title="Xóa file"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
