import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FilePlus2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ExamDocument, GenerateExamParams, UploadedPdfRecord } from '../types';
import {
  api,
  formatPoints,
  SEMESTER_OPTIONS,
  SUBJECT_OPTIONS,
  TEXTBOOK_OPTIONS,
} from '../utils/api';

interface GenerateExamViewProps {
  exams: ExamDocument[];
  pdfs: UploadedPdfRecord[];
  initialSourceId?: string | null;
  onRefreshData: () => Promise<void>;
  onOpenExam: (examId: string) => void;
  onNavigateRecreate: () => void;
  onSeedSample: () => Promise<void>;
  onSeedSamplePack: () => Promise<void>;
}

const VARIANT_CHOICES = [1, 2, 3, 5, 10];

export function GenerateExamView({
  exams,
  pdfs,
  initialSourceId,
  onRefreshData,
  onOpenExam,
  onNavigateRecreate,
  onSeedSample,
  onSeedSamplePack,
}: GenerateExamViewProps) {
  // Combine saved exams + readable parsed PDFs into selectable source options
  const sourceOptions = useMemo(() => {
    const list: Array<{ id: string; label: string; exam: ExamDocument; sourceTag: string }> = [];
    for (const exam of exams) {
      list.push({
        id: exam.id,
        label: `${exam.title} (${exam.subject} · Lớp ${exam.grade})`,
        exam,
        sourceTag: exam.mode === 'recreated' ? 'Đề tái tạo' : 'Đề trong thư viện',
      });
    }
    for (const pdf of pdfs) {
      if (pdf.readable && pdf.parsedExam) {
        list.push({
          id: pdf.id,
          label: `PDF: ${pdf.fileName} (${pdf.parsedExam.subject} · Lớp ${pdf.parsedExam.grade})`,
          exam: pdf.parsedExam,
          sourceTag: 'File PDF gốc',
        });
      }
    }
    return list;
  }, [exams, pdfs]);

  const [selectedSourceId, setSelectedSourceId] = useState<string>(
    initialSourceId || sourceOptions[0]?.id || ''
  );

  useEffect(() => {
    if (initialSourceId && sourceOptions.some((s) => s.id === initialSourceId)) {
      setSelectedSourceId(initialSourceId);
    } else if (!selectedSourceId && sourceOptions.length > 0) {
      setSelectedSourceId(sourceOptions[0].id);
    }
  }, [initialSourceId, sourceOptions, selectedSourceId]);

  const selectedSource = useMemo(
    () => sourceOptions.find((s) => s.id === selectedSourceId)?.exam || null,
    [sourceOptions, selectedSourceId]
  );

  const [schoolName, setSchoolName] = useState('Trường Tiểu học Hoa Sen');
  const [subject, setSubject] = useState('Toán');
  const [grade, setGrade] = useState(4);
  const [textbookSet, setTextbookSet] = useState(TEXTBOOK_OPTIONS[0]);
  const [semester, setSemester] = useState(SEMESTER_OPTIONS[0]);
  const [schoolYear, setSchoolYear] = useState('2026 - 2027');
  const [durationMinutes, setDurationMinutes] = useState(40);
  const [variantCount, setVariantCount] = useState(1);
  const [difficultyMode, setDifficultyMode] =
    useState<GenerateExamParams['difficultyMode']>('equivalent');
  const [keepStructure, setKeepStructure] = useState(true);
  const [includeAnswers, setIncludeAnswers] = useState(true);
  const [includeGradingGuide, setIncludeGradingGuide] = useState(true);
  const [customFocusNote, setCustomFocusNote] = useState('');

  useEffect(() => {
    if (selectedSource) {
      setSchoolName(selectedSource.schoolName || 'Trường Tiểu học ...');
      setSubject(selectedSource.subject || 'Toán');
      setGrade(selectedSource.grade || 4);
      setTextbookSet(selectedSource.textbookSet || TEXTBOOK_OPTIONS[0]);
      setSemester(selectedSource.semester || SEMESTER_OPTIONS[0]);
      setSchoolYear(selectedSource.schoolYear || '2026 - 2027');
      setDurationMinutes(selectedSource.durationMinutes || 40);
    }
  }, [selectedSource]);

  const [generating, setGenerating] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [generatedResults, setGeneratedResults] = useState<ExamDocument[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSourceId || !selectedSource) {
      setErrorMsg('Vui lòng chọn một đề mẫu làm cơ sở sinh đề.');
      return;
    }

    setGenerating(true);
    setErrorMsg(null);
    setGeneratedResults([]);

    const params: GenerateExamParams = {
      sourceExamId: selectedSourceId,
      schoolName: schoolName.trim() || 'Trường Tiểu học ...',
      subject,
      grade,
      textbookSet,
      semester,
      schoolYear: schoolYear.trim() || '2026 - 2027',
      durationMinutes,
      variantCount,
      difficultyMode,
      keepStructure,
      includeAnswers,
      includeGradingGuide,
      customFocusNote: customFocusNote.trim() || undefined,
    };

    const created: ExamDocument[] = [];
    const priorSummaries: string[] = [];

    try {
      for (let i = 1; i <= variantCount; i++) {
        setProgressText(
          `Đang biên soạn Mã đề ${String(i).padStart(2, '0')} / ${String(variantCount).padStart(
            2,
            '0'
          )} và kiểm tra tính chính xác...`
        );
        const res = await api.generateExamVariant(params, i, priorSummaries);
        created.push(res.exam);
        setGeneratedResults([...created]);

        // Keep short summary of questions so subsequent variants avoid duplicating numbers/passages
        const qSnippet = res.exam.sections
          .flatMap((s) => s.questions)
          .slice(0, 8)
          .map((q) => `${q.displayNumber}: ${q.prompt.slice(0, 90)}`)
          .join(' | ');
        priorSummaries.push(`Mã đề ${i}: ${qSnippet}`);
      }
      await onRefreshData();
      setProgressText('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Có lỗi xảy ra khi sinh đề mới.');
    } finally {
      setGenerating(false);
    }
  };

  if (sourceOptions.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
          <FilePlus2 className="w-7 h-7" />
        </div>
        <div className="space-y-1.5 max-w-lg mx-auto">
          <h1 className="text-xl font-bold text-slate-900">Chưa có đề mẫu để sinh đề mới</h1>
          <p className="text-sm text-slate-600">
            Để AI phân tích đúng ma trận và tạo đề kiểm tra mới sát chương trình, thầy cô hãy tải
            lên một file PDF đề cũ hoặc dùng thử 1 đề mẫu Toán lớp 4 chuẩn GDPT 2018.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onNavigateRecreate}
            className="px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700"
          >
            Tải file PDF đề mẫu ngay
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                await onSeedSamplePack();
              } finally {
                setSeeding(false);
              }
            }}
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 disabled:opacity-60 whitespace-nowrap"
          >
            {seeding ? 'Đang nạp 5 phiếu mẫu...' : 'Nạp 5 phiếu mẫu Toán & Tiếng Việt (có hình)'}
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={async () => {
              setSeeding(true);
              try {
                await onSeedSample();
              } finally {
                setSeeding(false);
              }
            }}
            className="px-5 py-2.5 rounded-xl bg-emerald-50 text-emerald-800 border border-emerald-200 text-sm font-semibold hover:bg-emerald-100 disabled:opacity-60 whitespace-nowrap"
          >
            {seeding ? 'Đang tạo đề mẫu...' : 'Tạo đề mẫu Toán lớp 4'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
          Sinh đề kiểm tra mới từ đề cũ
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          AI phân tích cấu trúc, ma trận nhận thức và dạng bài của đề mẫu, sau đó biên soạn 1 đến 10
          mã đề mới thay đổi hoàn toàn số liệu, ngữ liệu và tự động vẽ hình minh họa tương tự cho
          mọi câu có hình vẽ (xuất được thẳng vào file Word và bài làm trực tuyến).
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Step 1 & 2: Source Selection & Matrix Analysis */}
        <div className="xl:col-span-5 space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Bước 1 &amp; 2: Chọn đề mẫu &amp; Xem ma trận AI phân tích
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Chọn đề PDF đã tải lên hoặc một đề có sẵn trong thư viện
              </p>
            </div>

            <label className="block space-y-1.5">
              <span className="text-xs font-semibold text-slate-700">Đề mẫu làm cơ sở</span>
              <select
                value={selectedSourceId}
                onChange={(e) => setSelectedSourceId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {sourceOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    [{opt.sourceTag}] {opt.label}
                  </option>
                ))}
              </select>
            </label>

            {selectedSource && (
              <div className="space-y-4 pt-2 border-t border-slate-100">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  <div className="p-3 rounded-xl bg-slate-50">
                    <p className="text-xs text-slate-500">Môn &amp; Lớp</p>
                    <p className="font-bold text-slate-900 mt-0.5">
                      {selectedSource.subject} · Lớp {selectedSource.grade}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <p className="text-xs text-slate-500">Cấu trúc &amp; Điểm</p>
                    <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                      {selectedSource.matrix.totalQuestions} câu ·{' '}
                      {formatPoints(selectedSource.totalPoints)} điểm
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <p className="text-xs text-slate-500">Thời gian làm bài</p>
                    <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                      {selectedSource.durationMinutes} phút
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50">
                    <p className="text-xs text-slate-500">Số phần</p>
                    <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                      {selectedSource.sections.length} phần
                    </p>
                  </div>
                </div>

                {/* Cognitive Level Distribution */}
                <div className="space-y-2.5">
                  <p className="text-xs font-semibold text-slate-700">
                    Tỷ lệ mức độ nhận thức đề mẫu
                  </p>
                  {[
                    {
                      label: 'Nhận biết',
                      data: selectedSource.matrix.cognitiveBreakdown.nhan_biet,
                      barClass: 'bg-sky-500',
                    },
                    {
                      label: 'Thông hiểu',
                      data: selectedSource.matrix.cognitiveBreakdown.thong_hieu,
                      barClass: 'bg-blue-600',
                    },
                    {
                      label: 'Vận dụng',
                      data: selectedSource.matrix.cognitiveBreakdown.van_dung,
                      barClass: 'bg-emerald-600',
                    },
                  ].map((row) => (
                    <div key={row.label} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-slate-700 font-medium">{row.label}</span>
                        <span className="text-slate-600 tabular-nums">
                          {row.data.count} câu ({row.data.percent}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.barClass}`}
                          style={{ width: `${row.data.percent}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                {/* Topics & Question Types */}
                {selectedSource.matrix.topics.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-700">Chủ đề kiến thức trọng tâm</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {selectedSource.matrix.topics.join(' · ')}
                    </p>
                  </div>
                )}

                {selectedSource.matrix.questionTypes.length > 0 && (
                  <div className="space-y-1">
                    <p className="text-xs font-semibold text-slate-700">Các dạng bài trong đề</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {selectedSource.matrix.questionTypes.join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Step 3 & 4: New Exam Parameters Form */}
        <form
          onSubmit={handleGenerate}
          className="xl:col-span-7 bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
        >
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Bước 3: Chọn thông số biên soạn đề mới
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tùy chỉnh thông tin đầu đề, số mã đề và yêu cầu đáp án trước khi AI sinh đề
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-semibold text-slate-700">Tên trường tiểu học</span>
              <input
                type="text"
                required
                value={schoolName}
                onChange={(e) => setSchoolName(e.target.value)}
                placeholder="Ví dụ: Trường Tiểu học Chu Văn An"
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Môn học</span>
              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {SUBJECT_OPTIONS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
                {!SUBJECT_OPTIONS.includes(subject) && <option value={subject}>{subject}</option>}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Khối lớp</span>
              <select
                value={grade}
                onChange={(e) => setGrade(Number(e.target.value))}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {[1, 2, 3, 4, 5].map((g) => (
                  <option key={g} value={g}>
                    Lớp {g}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Bộ sách giáo khoa</span>
              <select
                value={textbookSet}
                onChange={(e) => setTextbookSet(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {TEXTBOOK_OPTIONS.map((tb) => (
                  <option key={tb} value={tb}>
                    {tb}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Học kỳ / Đợt kiểm tra</span>
              <select
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                {SEMESTER_OPTIONS.map((sem) => (
                  <option key={sem} value={sem}>
                    {sem}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Năm học</span>
              <input
                type="text"
                value={schoolYear}
                onChange={(e) => setSchoolYear(e.target.value)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Thời gian kiểm tra (phút)</span>
              <input
                type="number"
                min={10}
                max={120}
                value={durationMinutes}
                onChange={(e) => setDurationMinutes(Number(e.target.value) || 40)}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 tabular-nums focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </label>
          </div>

          {/* Number of Variants Selector */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-700 block">
              Số lượng mã đề muốn tạo (độ khó tương đương, không trùng câu hỏi)
            </span>
            <div className="inline-flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl">
              {VARIANT_CHOICES.map((count) => (
                <button
                  key={count}
                  type="button"
                  onClick={() => setVariantCount(count)}
                  className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap tabular-nums ${
                    variantCount === count
                      ? 'bg-white text-blue-700 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {count} mã đề
                </button>
              ))}
            </div>
          </div>

          {/* Difficulty Mode */}
          <div className="space-y-2">
            <span className="text-xs font-semibold text-slate-700 block">Mức độ đề mới</span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  id: 'equivalent' as const,
                  title: 'Tương đương đề cũ',
                  desc: 'Giữ đúng độ khó & tỷ lệ ma trận',
                },
                {
                  id: 'advanced' as const,
                  title: 'Nâng cao nhẹ',
                  desc: 'Tăng tư duy vận dụng trong chương trình',
                },
                {
                  id: 'foundational' as const,
                  title: 'Củng cố cơ bản',
                  desc: 'Phù hợp học sinh ôn luyện nền tảng',
                },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setDifficultyMode(opt.id)}
                  className={`text-left p-3 rounded-xl border transition-colors ${
                    difficultyMode === opt.id
                      ? 'border-blue-500 bg-blue-50/60 text-blue-950'
                      : 'border-slate-200 hover:border-slate-300 text-slate-700'
                  }`}
                >
                  <p className="text-xs font-bold">{opt.title}</p>
                  <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                </button>
              ))}
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={keepStructure}
                onChange={(e) => setKeepStructure(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Giữ nguyên cấu trúc đề cũ</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includeAnswers}
                onChange={(e) => setIncludeAnswers(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Kèm đáp án chi tiết</span>
            </label>
            <label className="flex items-center gap-2.5 text-sm text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={includeGradingGuide}
                onChange={(e) => setIncludeGradingGuide(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              <span>Kèm hướng dẫn chấm</span>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-slate-700">
              Yêu cầu thêm của giáo viên (không bắt buộc)
            </span>
            <textarea
              rows={2}
              value={customFocusNote}
              onChange={(e) => setCustomFocusNote(e.target.value)}
              placeholder="Ví dụ: Tăng bài toán thực tế gắn với đời sống; sử dụng đoạn đọc hiểu về tình bạn..."
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </label>

          {errorMsg && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {generating && progressText && (
            <div className="flex items-center gap-3 p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-sm">
              <Loader2 className="w-5 h-5 animate-spin text-blue-600 shrink-0" />
              <span className="font-medium">{progressText}</span>
            </div>
          )}

          <div className="flex items-center justify-end pt-2">
            <button
              type="submit"
              disabled={generating}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 transition-colors disabled:opacity-60"
            >
              {generating ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              {generating ? 'Đang biên soạn đề...' : `Sinh ${variantCount} mã đề kiểm tra mới`}
            </button>
          </div>
        </form>
      </div>

      {/* Generated Results Showcase */}
      {generatedResults.length > 0 && (
        <div className="bg-white border border-emerald-200 rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5 text-emerald-800">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <h2 className="text-base font-bold">
              Đã sinh thành công {generatedResults.length} mã đề mới (đã lưu vào thư viện)
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {generatedResults.map((exam) => (
              <div
                key={exam.id}
                className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-blue-700">{exam.examCode}</p>
                  <p className="text-sm font-bold text-slate-900">{exam.title}</p>
                  <p className="text-xs text-slate-500 tabular-nums">
                    {exam.matrix.totalQuestions} câu · {formatPoints(exam.totalPoints)} điểm ·{' '}
                    {exam.durationMinutes} phút
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenExam(exam.id)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-800 hover:border-blue-400 hover:text-blue-700"
                >
                  Xem, duyệt đề &amp; xuất Word <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
