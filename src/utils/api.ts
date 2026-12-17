import type {
  CognitiveLevel,
  DashboardSummary,
  ExamDocument,
  GenerateExamParams,
  PracticeLink,
  PracticeSubmission,
  PublicPracticeExam,
  QuestionType,
  UploadedPdfRecord,
} from '../types';

let teacherAuthToken: string | null = null;

export function setTeacherToken(token: string | null): void {
  teacherAuthToken = token;
}

export function getTeacherToken(): string | null {
  return teacherAuthToken;
}

async function apiFetch<T>(url: string, options: RequestInit = {}, isPublic = false): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (!isPublic && teacherAuthToken) {
    headers.set('Authorization', `Bearer ${teacherAuthToken}`);
  }
  if (!(options.body instanceof FormData) && !headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, { ...options, headers });
  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : null;

  if (!res.ok) {
    const errMsg =
      (data && typeof data.error === 'string' && data.error) ||
      (res.status === 504 || res.status === 502
        ? 'Yêu cầu xử lý quá thời gian chờ của máy chủ. Vui lòng thử lại hoặc dùng file PDF dung lượng nhỏ hơn.'
        : `Lỗi máy chủ (${res.status}). Vui lòng thử lại.`);
    const error = new Error(errMsg) as Error & { status?: number; payload?: unknown };
    error.status = res.status;
    error.payload = data;
    throw error;
  }

  if (!isJson || data === null) {
    throw new Error(
      'Máy chủ vừa khởi động lại hoặc phản hồi không đúng định dạng. Thầy cô vui lòng tải lại trang (F5) rồi thử lại.'
    );
  }

  return data as T;
}

export const api = {
  getAuthStatus: () =>
    apiFetch<{ passcodeRequired: boolean; authenticated: boolean; token?: string }>('/api/auth/status'),

  unlockTeacher: (passcode: string) =>
    apiFetch<{ authenticated: boolean; token: string }>('/api/auth/unlock', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),

  getDashboard: () =>
    apiFetch<{
      summary: DashboardSummary;
      recentExams: ExamDocument[];
      recentPdfs: UploadedPdfRecord[];
      recentSubmissions: PracticeSubmission[];
    }>('/api/dashboard'),

  getPdfs: () => apiFetch<{ pdfs: UploadedPdfRecord[] }>('/api/pdfs'),

  analyzePdf: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiFetch<{ record: UploadedPdfRecord }>('/api/pdf/analyze', {
      method: 'POST',
      body: form,
    });
  },

  deletePdf: (id: string) => apiFetch<{ deleted: boolean }>(`/api/pdfs/${id}`, { method: 'DELETE' }),

  getExams: () => apiFetch<{ exams: ExamDocument[] }>('/api/exams'),

  getExam: (id: string) => apiFetch<{ exam: ExamDocument }>(`/api/exams/${id}`),

  createExam: (exam: ExamDocument) =>
    apiFetch<{ exam: ExamDocument }>('/api/exams', {
      method: 'POST',
      body: JSON.stringify({ exam }),
    }),

  seedSampleExam: () =>
    apiFetch<{ exam: ExamDocument }>('/api/exams/seed-sample', { method: 'POST' }),

  seedSamplePack: () =>
    apiFetch<{ exams: ExamDocument[]; addedCount: number }>('/api/exams/seed-sample-pack', {
      method: 'POST',
    }),

  updateExam: (id: string, exam: ExamDocument) =>
    apiFetch<{ exam: ExamDocument }>(`/api/exams/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ exam }),
    }),

  duplicateExam: (id: string) =>
    apiFetch<{ exam: ExamDocument }>(`/api/exams/${id}/duplicate`, { method: 'POST' }),

  deleteExam: (id: string) => apiFetch<{ deleted: boolean }>(`/api/exams/${id}`, { method: 'DELETE' }),

  generateExamVariant: (
    params: GenerateExamParams,
    variantNumber: number,
    priorVariantSummaries: string[]
  ) =>
    apiFetch<{ exam: ExamDocument }>('/api/exams/generate-variant', {
      method: 'POST',
      body: JSON.stringify({ params, variantNumber, priorVariantSummaries }),
    }),

  generateAnswerKey: (examId: string) =>
    apiFetch<{ exam: ExamDocument }>(`/api/exams/${examId}/generate-answers`, { method: 'POST' }),

  getLinks: () => apiFetch<{ links: PracticeLink[] }>('/api/links'),

  createLink: (payload: {
    examId: string;
    enableTimer: boolean;
    showSolutionsAfterSubmit: boolean;
    expiresInDays: number | null;
  }) =>
    apiFetch<{ link: PracticeLink }>('/api/links', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateLink: (
    id: string,
    payload: { isActive?: boolean; enableTimer?: boolean; showSolutionsAfterSubmit?: boolean }
  ) =>
    apiFetch<{ link: PracticeLink }>(`/api/links/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  deleteLink: (id: string) => apiFetch<{ deleted: boolean }>(`/api/links/${id}`, { method: 'DELETE' }),

  getSubmissions: () => apiFetch<{ submissions: PracticeSubmission[] }>('/api/submissions'),

  saveSubmissionGrades: (
    submissionId: string,
    gradingUpdates: Array<{ questionId: string; earnedPoints: number; teacherFeedback: string }>,
    teacherOverallNote: string
  ) =>
    apiFetch<{ submission: PracticeSubmission }>(`/api/submissions/${submissionId}/grade`, {
      method: 'PUT',
      body: JSON.stringify({ gradingUpdates, teacherOverallNote }),
    }),

  aiGradeSubmission: (submissionId: string, questionId?: string) =>
    apiFetch<{ submission: PracticeSubmission }>(`/api/submissions/${submissionId}/ai-grade`, {
      method: 'POST',
      body: JSON.stringify({ questionId }),
    }),

  // Public Parent/Student endpoints
  getPublicPractice: (shareId: string) =>
    apiFetch<PublicPracticeExam>(`/api/practice/${encodeURIComponent(shareId)}`, {}, true),

  submitPublicPractice: (
    shareId: string,
    payload: {
      studentName: string;
      studentClass: string;
      answers: Record<string, string>;
      startedAt: string;
      durationSpentSeconds: number;
    }
  ) =>
    apiFetch<{ submission: PracticeSubmission }>(
      `/api/practice/${encodeURIComponent(shareId)}/submit`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
      true
    ),
};

export function formatDateVN(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export function formatDateTimeVN(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('vi-VN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export function formatPoints(pts: number | null | undefined): string {
  if (pts === null || pts === undefined || Number.isNaN(pts)) return '—';
  return Number(pts).toLocaleString('vi-VN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

export function cognitiveLabel(level: CognitiveLevel): string {
  switch (level) {
    case 'nhan_biet':
      return 'Nhận biết';
    case 'thong_hieu':
      return 'Thông hiểu';
    case 'van_dung':
      return 'Vận dụng';
  }
}

export function questionTypeLabel(type: QuestionType): string {
  switch (type) {
    case 'multiple_choice':
      return 'Trắc nghiệm';
    case 'true_false':
      return 'Đúng / Sai';
    case 'fill_blank':
      return 'Điền khuyết';
    case 'short_answer':
      return 'Trả lời ngắn';
    case 'matching':
      return 'Nối cột';
    case 'essay':
      return 'Tự luận';
  }
}

export function removeVietnameseTones(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function buildPracticeUrl(shareId: string): string {
  return `${window.location.origin}/luyen-tap/${shareId}`;
}

export const SUBJECT_OPTIONS = [
  'Toán',
  'Tiếng Việt',
  'Tiếng Anh',
  'Khoa học',
  'Lịch sử và Địa lí',
  'Tự nhiên và Xã hội',
  'Tin học',
  'Công nghệ',
  'Đạo đức',
];

export const TEXTBOOK_OPTIONS = [
  'Kết nối tri thức với cuộc sống',
  'Chân trời sáng tạo',
  'Cánh Diều',
  'Chương trình GDPT 2018 (chung)',
];

export const SEMESTER_OPTIONS = [
  'Giữa học kỳ 1',
  'Cuối học kỳ 1',
  'Giữa học kỳ 2',
  'Cuối học kỳ 2',
  'Kiểm tra thường xuyên',
];
