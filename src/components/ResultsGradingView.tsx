import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Save,
  Sparkles,
  Users,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PracticeSubmission } from '../types';
import { api, formatDateTimeVN, formatPoints, questionTypeLabel } from '../utils/api';

interface ResultsGradingViewProps {
  submissions: PracticeSubmission[];
  onRefreshData: () => Promise<void>;
}

export function ResultsGradingView({ submissions, onRefreshData }: ResultsGradingViewProps) {
  const [selectedId, setSelectedId] = useState<string | null>(submissions[0]?.id || null);
  const [filterMode, setFilterMode] = useState<'all' | 'pending' | 'done'>('all');

  const [localScores, setLocalScores] = useState<Record<string, number>>({});
  const [localFeedbacks, setLocalFeedbacks] = useState<Record<string, string>>({});
  const [overallNote, setOverallNote] = useState('');

  const [saving, setSaving] = useState(false);
  const [aiGradingId, setAiGradingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const filtered = submissions.filter((s) => {
    if (filterMode === 'pending') return s.hasPendingEssays;
    if (filterMode === 'done') return !s.hasPendingEssays;
    return true;
  });

  const selected =
    filtered.find((s) => s.id === selectedId) ||
    submissions.find((s) => s.id === selectedId) ||
    filtered[0] ||
    null;

  useEffect(() => {
    if (!selected) return;
    const scoreMap: Record<string, number> = {};
    const fbMap: Record<string, string> = {};
    for (const g of selected.grading) {
      if (!g.autoGraded) {
        scoreMap[g.questionId] = g.earnedPoints ?? 0;
        fbMap[g.questionId] = g.teacherFeedback || g.aiFeedback || '';
      }
    }
    setLocalScores(scoreMap);
    setLocalFeedbacks(fbMap);
    setOverallNote(selected.teacherOverallNote || '');
    setNotice(null);
  }, [selected?.id, selected?.totalScore, selected?.teacherReviewed]);

  const handleSaveGrades = async () => {
    if (!selected) return;
    setSaving(true);
    setNotice(null);
    try {
      const updates = selected.grading
        .filter((g) => !g.autoGraded)
        .map((g) => ({
          questionId: g.questionId,
          earnedPoints: Number(localScores[g.questionId]) || 0,
          teacherFeedback: localFeedbacks[g.questionId] || '',
        }));

      await api.saveSubmissionGrades(selected.id, updates, overallNote);
      await onRefreshData();
      setNotice({ type: 'success', text: 'Đã lưu điểm chấm bài và nhận xét cho học sinh.' });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể lưu điểm chấm.',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAiGrade = async (questionId?: string) => {
    if (!selected) return;
    setAiGradingId(questionId || 'all');
    setNotice(null);
    try {
      const res = await api.aiGradeSubmission(selected.id, questionId);
      const updated = res.submission;
      const nextScores = { ...localScores };
      const nextFeedbacks = { ...localFeedbacks };
      for (const g of updated.grading) {
        if (!g.autoGraded) {
          if (g.aiSuggestedPoints !== undefined) nextScores[g.questionId] = g.aiSuggestedPoints;
          if (g.aiFeedback) nextFeedbacks[g.questionId] = g.aiFeedback;
        }
      }
      setLocalScores(nextScores);
      setLocalFeedbacks(nextFeedbacks);
      await onRefreshData();
      setNotice({
        type: 'success',
        text: 'AI đã gợi ý điểm và nhận xét dựa trên đáp án đã duyệt. Thầy cô có thể điều chỉnh rồi nhấn "Lưu kết quả chấm".',
      });
    } catch (err) {
      setNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Không thể gọi AI hỗ trợ chấm tự luận.',
      });
    } finally {
      setAiGradingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
            Kết quả luyện tập &amp; Chấm bài học sinh
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Theo dõi điểm trắc nghiệm tự động, xem chi tiết từng câu làm sai và chấm câu tự luận thủ công hoặc có AI hỗ trợ.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
          {[
            { id: 'all' as const, label: `Tất cả (${submissions.length})` },
            { id: 'pending' as const, label: `Chờ chấm tự luận (${submissions.filter((s) => s.hasPendingEssays).length})` },
            { id: 'done' as const, label: `Đã hoàn tất (${submissions.filter((s) => !s.hasPendingEssays).length})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setFilterMode(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap tabular-nums ${
                filterMode === t.id ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {submissions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
            <Users className="w-6 h-6" />
          </div>
          <p className="text-base font-bold text-slate-900">Chưa có bài nộp luyện tập nào</p>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Khi phụ huynh mở link luyện tập và học sinh nhấn Nộp bài, kết quả chi tiết từng câu sẽ hiển thị ngay tại đây.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left List */}
          <div className="xl:col-span-4 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <ul className="divide-y divide-slate-100 max-h-[680px] overflow-y-auto">
              {filtered.map((sub) => {
                const isSelected = selected?.id === sub.id;
                return (
                  <li key={sub.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(sub.id)}
                      className={`w-full text-left p-4 transition-colors ${
                        isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-bold text-slate-900 truncate">
                          {sub.studentName} · {sub.studentClass}
                        </p>
                        <span className="text-sm font-bold text-blue-700 tabular-nums shrink-0">
                          {formatPoints(sub.totalScore)}/{formatPoints(sub.maxScore)}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 truncate mt-0.5">{sub.examTitle}</p>
                      <div className="flex items-center justify-between mt-1.5 text-[11px] text-slate-500 tabular-nums">
                        <span>{formatDateTimeVN(sub.submittedAt)}</span>
                        {sub.hasPendingEssays ? (
                          <span className="text-amber-700 font-semibold">Chờ chấm tự luận</span>
                        ) : (
                          <span className="text-emerald-700 font-semibold">Đã chấm xong</span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Right Grading Details */}
          {selected && (
            <div className="xl:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
              <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    Bài làm của {selected.studentName} ({selected.studentClass})
                  </h2>
                  <p className="text-xs text-slate-500 mt-1 tabular-nums">
                    {selected.examTitle} · Nộp lúc {formatDateTimeVN(selected.submittedAt)} · Thời gian làm:{' '}
                    {Math.max(1, Math.round(selected.durationSpentSeconds / 60))} phút
                  </p>
                </div>

                <div className="text-right tabular-nums">
                  <p className="text-xs text-slate-500">Tổng điểm hiện tại</p>
                  <p className="text-2xl font-bold text-blue-700">
                    {formatPoints(selected.totalScore)}{' '}
                    <span className="text-sm font-normal text-slate-500">
                      / {formatPoints(selected.maxScore)} đ
                    </span>
                  </p>
                </div>
              </div>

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

              {/* Essay AI Assist Bar if essay questions exist */}
              {selected.grading.some((g) => !g.autoGraded) && (
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-blue-50/70 border border-blue-200">
                  <div className="text-xs text-blue-950">
                    <p className="font-bold">Chấm câu tự luận theo đáp án &amp; biểu điểm đã duyệt</p>
                    <p className="text-blue-800 mt-0.5">
                      Thầy cô có thể chấm trực tiếp hoặc dùng AI gợi ý điểm và nhận xét rồi điều chỉnh lại.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={aiGradingId !== null}
                    onClick={() => handleAiGrade()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold hover:bg-blue-700 disabled:opacity-60 whitespace-nowrap"
                  >
                    {aiGradingId === 'all' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    AI hỗ trợ chấm tất cả câu tự luận
                  </button>
                </div>
              )}

              {/* Per-Question Breakdown */}
              <div className="space-y-3">
                {selected.grading.map((item) => (
                  <div
                    key={item.questionId}
                    className={`p-4 rounded-xl border space-y-2.5 ${
                      item.autoGraded
                        ? item.isCorrect
                          ? 'border-emerald-200 bg-emerald-50/30'
                          : 'border-red-200 bg-red-50/30'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-bold text-slate-900">
                        <span>{item.displayNumber}</span>
                        <span className="font-normal text-slate-500">
                          · {questionTypeLabel(item.questionType)}
                        </span>
                      </div>

                      {item.autoGraded ? (
                        <span
                          className={`inline-flex items-center gap-1 font-bold tabular-nums ${
                            item.isCorrect ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {item.isCorrect ? (
                            <CheckCircle2 className="w-4 h-4" />
                          ) : (
                            <XCircle className="w-4 h-4" />
                          )}
                          {formatPoints(item.earnedPoints)} / {formatPoints(item.maxPoints)} đ
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-amber-800 font-semibold tabular-nums">
                          <Clock className="w-3.5 h-3.5" /> Tự luận · Tối đa {formatPoints(item.maxPoints)} đ
                        </span>
                      )}
                    </div>

                    <div className="text-sm space-y-1">
                      <p className="text-slate-800">
                        <span className="font-semibold text-slate-600">Bài làm học sinh: </span>
                        <span className="whitespace-pre-line">
                          {item.studentAnswer || '(Bỏ trống)'}
                        </span>
                      </p>
                      {item.correctAnswer && (
                        <p className="text-xs text-slate-600">
                          <span className="font-semibold text-emerald-800">Đáp án chuẩn: </span>
                          {item.correctAnswer}
                        </p>
                      )}
                    </div>

                    {!item.autoGraded && (
                      <div className="pt-2 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                        <label className="md:col-span-3 block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">
                            Điểm chấm (0 – {formatPoints(item.maxPoints)})
                          </span>
                          <input
                            type="number"
                            step="0.25"
                            min={0}
                            max={item.maxPoints}
                            value={localScores[item.questionId] ?? 0}
                            onChange={(e) =>
                              setLocalScores((prev) => ({
                                ...prev,
                                [item.questionId]: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm font-bold tabular-nums"
                          />
                        </label>
                        <label className="md:col-span-7 block space-y-1">
                          <span className="text-xs font-semibold text-slate-700">
                            Nhận xét cho học sinh
                          </span>
                          <input
                            type="text"
                            value={localFeedbacks[item.questionId] ?? ''}
                            onChange={(e) =>
                              setLocalFeedbacks((prev) => ({
                                ...prev,
                                [item.questionId]: e.target.value,
                              }))
                            }
                            placeholder="Nhập nhận xét sửa lỗi hoặc lời khen..."
                            className="w-full px-3 py-1.5 rounded-lg border border-slate-300 text-sm"
                          />
                        </label>
                        <div className="md:col-span-2">
                          <button
                            type="button"
                            disabled={aiGradingId !== null}
                            onClick={() => handleAiGrade(item.questionId)}
                            className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 text-xs font-semibold hover:bg-blue-100 disabled:opacity-60"
                          >
                            {aiGradingId === item.questionId ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Sparkles className="w-3.5 h-3.5" />
                            )}
                            AI gợi ý
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              {/* Overall Teacher Note & Save */}
              <div className="pt-4 border-t border-slate-200 space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">
                    Lời nhận xét chung của giáo viên
                  </span>
                  <textarea
                    rows={2}
                    value={overallNote}
                    onChange={(e) => setOverallNote(e.target.value)}
                    placeholder="Ví dụ: Con nắm rất chắc phần trắc nghiệm, cần trình bày lời giải toán cẩn thận hơn nhé!"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 text-sm"
                  />
                </label>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleSaveGrades}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-bold hover:bg-blue-700 disabled:opacity-60"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Lưu kết quả chấm bài
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
