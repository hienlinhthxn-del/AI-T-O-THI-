import {
  AlertTriangle,
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Loader2,
  Send,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PracticeSubmission, PublicPracticeExam } from '../types';
import { api, formatPoints } from '../utils/api';
import { ExamVisualRenderer } from './ExamVisualRenderer';

interface StudentPracticeViewProps {
  shareId: string;
  isTeacherPreview?: boolean;
  onExitPreview?: () => void;
}

export function StudentPracticeView({
  shareId,
  isTeacherPreview = false,
  onExitPreview,
}: StudentPracticeViewProps) {
  const [data, setData] = useState<PublicPracticeExam | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [studentName, setStudentName] = useState('');
  const [studentClass, setStudentClass] = useState('');
  const [stage, setStage] = useState<'intro' | 'taking' | 'result'>('intro');

  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submission, setSubmission] = useState<PracticeSubmission | null>(null);

  const startedAtRef = useRef<string>('');
  const startMsRef = useRef<number>(0);
  const autoSubmittedRef = useRef(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    api
      .getPublicPractice(shareId)
      .then((res) => {
        if (!active) return;
        setData(res);
        setStudentClass(`Lớp ${res.exam.grade}`);
        setSecondsLeft((res.link.durationMinutes || 40) * 60);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err instanceof Error ? err.message : 'Không thể mở đề luyện tập này.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [shareId]);

  const allQuestions = useMemo(
    () => (data ? data.exam.sections.flatMap((s) => s.questions) : []),
    [data]
  );

  const answeredCount = useMemo(
    () => allQuestions.filter((q) => (answers[q.id] || '').trim().length > 0).length,
    [allQuestions, answers]
  );

  const handleSubmit = async () => {
    if (!data || submitting) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const elapsedSec = Math.max(1, Math.round((Date.now() - startMsRef.current) / 1000));
      const res = await api.submitPublicPractice(shareId, {
        studentName: studentName.trim(),
        studentClass: studentClass.trim() || `Lớp ${data.exam.grade}`,
        answers,
        startedAt: startedAtRef.current || new Date().toISOString(),
        durationSpentSeconds: elapsedSec,
      });
      setSubmission(res.submission);
      setStage('result');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Không thể nộp bài lúc này. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  // Countdown timer when taking exam and teacher enabled timer
  useEffect(() => {
    if (stage !== 'taking' || !data?.link.enableTimer) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleSubmit();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [stage, data?.link.enableTimer]);

  const formatTimer = (totalSec: number) => {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    if (!studentName.trim()) return;
    startedAtRef.current = new Date().toISOString();
    startMsRef.current = Date.now();
    autoSubmittedRef.current = false;
    setStage('taking');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F4F8FC] flex items-center justify-center p-6">
        <div className="text-center space-y-3">
          <Loader2 className="w-10 h-10 text-blue-600 animate-spin mx-auto" />
          <p className="text-base font-semibold text-slate-700">Đang tải đề luyện tập...</p>
        </div>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="min-h-screen bg-[#F4F8FC] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Không thể mở bài luyện tập</h1>
          <p className="text-sm text-slate-600">{loadError || 'Đường link không tồn tại.'}</p>
          {isTeacherPreview && onExitPreview && (
            <button
              type="button"
              onClick={onExitPreview}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-sm font-semibold"
            >
              <ArrowLeft className="w-4 h-4" /> Quay lại giao diện giáo viên
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F8FC] text-slate-900 pb-16">
      {/* Compact Sticky Top Bar (<= 10% viewport height on mobile) */}
      <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-blue-700 truncate">{data.exam.schoolName}</p>
            <p className="text-sm sm:text-base font-bold text-slate-900 truncate">
              {data.exam.subject} · Lớp {data.exam.grade}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {stage === 'taking' && data.link.enableTimer && (
              <div
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-mono text-sm font-bold tabular-nums ${
                  secondsLeft <= 180
                    ? 'bg-red-50 text-red-700 border border-red-200'
                    : 'bg-blue-50 text-blue-800 border border-blue-200'
                }`}
              >
                <Clock className="w-4 h-4" />
                {formatTimer(secondsLeft)}
              </div>
            )}

            {isTeacherPreview && onExitPreview && (
              <button
                type="button"
                onClick={onExitPreview}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Về trang giáo viên
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 pt-6 sm:pt-8">
        {/* STAGE 1: INTRO */}
        {stage === 'intro' && (
          <form
            onSubmit={handleStartExam}
            className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6"
          >
            <div className="space-y-2 text-center">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
                <BookOpen className="w-7 h-7" />
              </div>
              <p className="text-sm font-semibold text-blue-700">{data.exam.schoolName}</p>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 [text-wrap:balance]">
                {data.exam.title}
              </h1>
              <p className="text-base text-slate-600 tabular-nums">
                Môn {data.exam.subject} · Lớp {data.exam.grade} · {allQuestions.length} câu hỏi ·{' '}
                {data.link.enableTimer ? `${data.exam.durationMinutes} phút` : 'Không giới hạn thời gian'}
              </p>
            </div>

            {data.exam.generalInstructions && (
              <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-100 text-base text-slate-800">
                <p className="font-semibold text-blue-900 mb-1">Hướng dẫn làm bài:</p>
                <p>{data.exam.generalInstructions}</p>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              <label className="block space-y-1.5">
                <span className="text-sm font-bold text-slate-800">Tên của con *</span>
                <input
                  type="text"
                  required
                  value={studentName}
                  onChange={(e) => setStudentName(e.target.value)}
                  placeholder="Ví dụ: Bé Minh Anh"
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-sm font-bold text-slate-800">Lớp</span>
                <input
                  type="text"
                  value={studentClass}
                  onChange={(e) => setStudentClass(e.target.value)}
                  placeholder={`Ví dụ: ${data.exam.grade}A`}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 text-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </label>
            </div>

            <p className="text-xs text-slate-500 text-center">
              Phụ huynh không cần tạo tài khoản và không cần nhập số điện thoại hay thông tin cá nhân nhạy cảm.
            </p>

            <button
              type="submit"
              className="w-full py-4 rounded-2xl bg-blue-600 text-white text-lg font-bold hover:bg-blue-700 transition-colors"
            >
              Bắt đầu làm bài
            </button>
          </form>
        )}

        {/* STAGE 2: TAKING EXAM */}
        {stage === 'taking' && (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <p className="text-base font-semibold text-slate-900">
                Học sinh: <span className="text-blue-700">{studentName}</span> ({studentClass})
              </p>
              <p className="text-sm font-semibold text-slate-600 tabular-nums">
                Đã làm: {answeredCount} / {allQuestions.length} câu
              </p>
            </div>

            {data.exam.sections.map((section) => (
              <section key={section.id} className="space-y-4">
                <div className="px-1">
                  <h2 className="text-lg sm:text-xl font-bold text-blue-900">{section.title}</h2>
                  {section.instructions && (
                    <p className="text-base text-slate-600 mt-1">{section.instructions}</p>
                  )}
                </div>

                {section.questions.map((q) => {
                  const val = answers[q.id] || '';
                  return (
                    <div
                      key={q.id}
                      className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4"
                    >
                      {q.readingPassage && (
                        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-base sm:text-lg leading-relaxed text-slate-800 whitespace-pre-line">
                          {q.readingPassage}
                        </div>
                      )}

                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-sm text-slate-500">
                          <span className="font-bold text-blue-700">{q.displayNumber}</span>
                          <span className="tabular-nums font-medium">{formatPoints(q.points)} điểm</span>
                        </div>
                        <p className="text-lg sm:text-xl font-semibold text-slate-900 leading-relaxed whitespace-pre-line">
                          {q.prompt}
                        </p>
                      </div>

                      {(q.visualSpec || q.visualNote) && (
                        <div className="flex justify-center">
                          <ExamVisualRenderer visualSpec={q.visualSpec} visualNote={q.visualNote} />
                        </div>
                      )}

                      {q.tableData && q.tableData.headers.length > 0 && (
                        <div className="overflow-x-auto rounded-xl border border-slate-300">
                          <table className="w-full text-base text-left border-collapse">
                            <thead className="bg-slate-100">
                              <tr>
                                {q.tableData.headers.map((h, i) => (
                                  <th
                                    key={i}
                                    className="px-4 py-2.5 font-bold text-slate-800 border-b border-r last:border-r-0 border-slate-300"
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
                                      className="px-4 py-2.5 text-slate-900 border-r last:border-r-0 border-slate-200"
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

                      {/* Answer Input by Question Type */}
                      {q.options && q.options.length > 0 ? (
                        <div className="grid grid-cols-1 gap-3 pt-1">
                          {q.options.map((opt) => {
                            const selected = val === opt.label;
                            return (
                              <button
                                key={opt.label}
                                type="button"
                                onClick={() => setAnswers((prev) => ({ ...prev, [q.id]: opt.label }))}
                                className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-start gap-3.5 min-h-[56px] ${
                                  selected
                                    ? 'border-blue-600 bg-blue-50 text-blue-950'
                                    : 'border-slate-200 bg-white hover:border-blue-300 text-slate-900'
                                }`}
                              >
                                <span
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-base shrink-0 ${
                                    selected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'
                                  }`}
                                >
                                  {opt.label}
                                </span>
                                <span className="text-lg leading-snug pt-0.5">{opt.text}</span>
                              </button>
                            );
                          })}
                        </div>
                      ) : q.type === 'essay' ? (
                        <textarea
                          rows={5}
                          value={val}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder="Con hãy gõ lời giải và đáp số vào đây..."
                          className="w-full p-4 rounded-xl border-2 border-slate-200 text-lg text-slate-900 focus:outline-none focus:border-blue-500"
                        />
                      ) : (
                        <input
                          type="text"
                          value={val}
                          onChange={(e) => setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                          placeholder="Nhập câu trả lời của con vào đây..."
                          className="w-full px-4 py-3.5 rounded-xl border-2 border-slate-200 text-lg text-slate-900 focus:outline-none focus:border-blue-500"
                        />
                      )}
                    </div>
                  );
                })}
              </section>
            ))}

            {submitError && (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4 text-center">
              <p className="text-base text-slate-700 tabular-nums">
                Con đã trả lời <strong>{answeredCount}</strong> / <strong>{allQuestions.length}</strong> câu hỏi.
                Hãy kiểm tra lại bài một lượt trước khi bấm nộp nhé!
              </p>
              <button
                type="button"
                disabled={submitting}
                onClick={handleSubmit}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-8 py-4 rounded-2xl bg-emerald-600 text-white text-lg font-bold hover:bg-emerald-700 transition-colors disabled:opacity-60"
              >
                {submitting ? <Loader2 className="w-5 h-5 animate-spin" /> : <Send className="w-5 h-5" />}
                {submitting ? 'Đang chấm bài...' : 'Nộp bài kiểm tra'}
              </button>
            </div>
          </div>
        )}

        {/* STAGE 3: RESULT & SOLUTIONS */}
        {stage === 'result' && submission && (
          <div className="space-y-6">
            <div className="bg-white border border-emerald-200 rounded-2xl p-6 sm:p-8 text-center space-y-4">
              <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <Award className="w-9 h-9" />
              </div>
              <div className="space-y-1">
                <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">
                  Chúc mừng {submission.studentName} đã hoàn thành bài luyện tập!
                </h1>
                <p className="text-base text-slate-600">
                  Kết quả đã được lưu tự động để thầy/cô giáo theo dõi.
                </p>
              </div>

              <div className="inline-flex flex-col sm:flex-row items-center gap-4 sm:gap-8 px-6 py-4 rounded-2xl bg-slate-50 border border-slate-200 tabular-nums">
                <div>
                  <p className="text-xs text-slate-500">Điểm chấm tự động</p>
                  <p className="text-3xl font-extrabold text-blue-700">
                    {formatPoints(submission.objectiveScore)}
                    <span className="text-base font-normal text-slate-500">
                      {' '}
                      / {formatPoints(submission.maxScore)} điểm
                    </span>
                  </p>
                </div>
                {submission.hasPendingEssays && (
                  <div className="text-left text-sm text-amber-800 max-w-xs">
                    <p className="font-bold">Có câu tự luận đang chờ thầy/cô chấm thêm điểm</p>
                    <p className="text-xs mt-0.5">
                      Điểm tổng cuối cùng sẽ được cập nhật sau khi giáo viên chấm phần tự luận.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Detailed Question Review */}
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-slate-900 px-1">
                Xem lại từng câu &amp; Hướng dẫn sửa lỗi
              </h2>

              {submission.grading.map((g) => (
                <div
                  key={g.questionId}
                  className={`bg-white border rounded-2xl p-5 space-y-3 ${
                    g.autoGraded
                      ? g.isCorrect
                        ? 'border-emerald-200'
                        : 'border-red-200'
                      : 'border-slate-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-base font-bold text-slate-900">{g.displayNumber}</span>
                    {g.autoGraded ? (
                      <span
                        className={`inline-flex items-center gap-1.5 text-sm font-bold tabular-nums ${
                          g.isCorrect ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {g.isCorrect ? (
                          <>
                            <CheckCircle2 className="w-5 h-5" /> Đúng (+{formatPoints(g.earnedPoints)} đ)
                          </>
                        ) : (
                          <>
                            <XCircle className="w-5 h-5" /> Chưa đúng (0 / {formatPoints(g.maxPoints)} đ)
                          </>
                        )}
                      </span>
                    ) : (
                      <span className="text-sm font-semibold text-amber-800">
                        Chờ giáo viên chấm ({formatPoints(g.maxPoints)} đ)
                      </span>
                    )}
                  </div>

                  <div className="text-base space-y-1">
                    <p className="text-slate-800">
                      <span className="font-semibold text-slate-600">Câu trả lời của con: </span>
                      <span className="whitespace-pre-line">{g.studentAnswer || '(Chưa trả lời)'}</span>
                    </p>
                    {g.correctAnswer && (
                      <p className="text-emerald-800">
                        <span className="font-semibold">Đáp án đúng: </span>
                        {g.correctAnswer}
                      </p>
                    )}
                  </div>

                  {g.solution && (
                    <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-100 text-sm sm:text-base text-slate-800 whitespace-pre-line">
                      <p className="font-bold text-blue-900 mb-1">Hướng dẫn giải &amp; sửa lỗi:</p>
                      {g.solution}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
