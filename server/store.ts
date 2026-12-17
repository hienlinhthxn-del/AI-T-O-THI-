import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type {
  CognitiveLevel,
  DashboardSummary,
  ExamDocument,
  ExamMatrix,
  ExamSection,
  PracticeLink,
  PracticeSubmission,
  UploadedPdfRecord,
} from '../src/types.ts';

export interface StoreSchema {
  pdfs: UploadedPdfRecord[];
  exams: ExamDocument[];
  links: PracticeLink[];
  submissions: PracticeSubmission[];
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');

function ensureDirs(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
}

const emptyStore = (): StoreSchema => ({
  pdfs: [],
  exams: [],
  links: [],
  submissions: [],
});

let memoryStore: StoreSchema | null = null;

export function readStore(): StoreSchema {
  if (memoryStore) return memoryStore;
  ensureDirs();
  try {
    if (fs.existsSync(STORE_PATH)) {
      const raw = fs.readFileSync(STORE_PATH, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<StoreSchema>;
      memoryStore = {
        pdfs: Array.isArray(parsed.pdfs) ? parsed.pdfs : [],
        exams: Array.isArray(parsed.exams) ? parsed.exams : [],
        links: Array.isArray(parsed.links) ? parsed.links : [],
        submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      };
      return memoryStore;
    }
  } catch (err) {
    console.error('[store] Failed to read store.json, starting fresh:', err);
  }
  memoryStore = emptyStore();
  return memoryStore;
}

export function saveStore(store: StoreSchema): void {
  ensureDirs();
  memoryStore = store;
  const tempPath = `${STORE_PATH}.${crypto.randomBytes(4).toString('hex')}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(store, null, 2), 'utf-8');
  fs.renameSync(tempPath, STORE_PATH);
}

export function generateId(prefix: string): string {
  return `${prefix}_${crypto.randomBytes(6).toString('hex')}`;
}

export function generateShareCode(): string {
  // Easy-to-read 8-char URL-safe code for parents
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

export function saveUploadedFile(id: string, ext: string, buffer: Buffer): string {
  ensureDirs();
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, '').toLowerCase() || '.pdf';
  const target = path.resolve(UPLOADS_DIR, `${safeId}${safeExt}`);
  if (!target.startsWith(UPLOADS_DIR + path.sep)) {
    throw new Error('Invalid upload file path');
  }
  fs.writeFileSync(target, buffer);
  return target;
}

export function findUploadedFilePath(id: string): string | null {
  ensureDirs();
  const safeId = id.replace(/[^a-zA-Z0-9_-]/g, '');
  const allowedExts = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
  for (const ext of allowedExts) {
    const candidate = path.resolve(UPLOADS_DIR, `${safeId}${ext}`);
    if (candidate.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function deleteUploadedFile(id: string): void {
  const existing = findUploadedFilePath(id);
  if (existing && existing.startsWith(UPLOADS_DIR + path.sep)) {
    try {
      fs.unlinkSync(existing);
    } catch {
      // Ignore missing file errors
    }
  }
}

export function computeMatrixFromExam(
  sections: ExamSection[],
  meta: {
    subject: string;
    grade: number;
    textbookSet: string;
    semester: string;
    durationMinutes: number;
    existingTopics?: string[];
  }
): { matrix: ExamMatrix; totalPoints: number } {
  const allQuestions = sections.flatMap((s) => s.questions);
  const totalQuestions = allQuestions.length;
  const totalPoints =
    Math.round(allQuestions.reduce((acc, q) => acc + (Number(q.points) || 0), 0) * 100) / 100;

  const counts: Record<CognitiveLevel, number> = {
    nhan_biet: 0,
    thong_hieu: 0,
    van_dung: 0,
  };
  const topicsSet = new Set<string>(meta.existingTopics || []);
  const typesSet = new Set<string>();

  const typeLabelMap: Record<string, string> = {
    multiple_choice: 'Trắc nghiệm nhiều lựa chọn',
    true_false: 'Đúng / Sai',
    fill_blank: 'Điền khuyết',
    short_answer: 'Trả lời ngắn',
    matching: 'Nối cột',
    essay: 'Tự luận / Giải toán',
  };

  for (const q of allQuestions) {
    const level: CognitiveLevel =
      q.cognitiveLevel === 'thong_hieu' || q.cognitiveLevel === 'van_dung'
        ? q.cognitiveLevel
        : 'nhan_biet';
    counts[level] += 1;
    if (q.topic && q.topic.trim()) topicsSet.add(q.topic.trim());
    typesSet.add(typeLabelMap[q.type] || q.type);
  }

  const pct = (c: number) => (totalQuestions > 0 ? Math.round((c / totalQuestions) * 100) : 0);

  return {
    totalPoints,
    matrix: {
      subject: meta.subject,
      grade: meta.grade,
      textbookSet: meta.textbookSet,
      semester: meta.semester,
      durationMinutes: meta.durationMinutes,
      totalPoints,
      totalQuestions,
      topics: Array.from(topicsSet),
      questionTypes: Array.from(typesSet),
      cognitiveBreakdown: {
        nhan_biet: { count: counts.nhan_biet, percent: pct(counts.nhan_biet) },
        thong_hieu: { count: counts.thong_hieu, percent: pct(counts.thong_hieu) },
        van_dung: { count: counts.van_dung, percent: pct(counts.van_dung) },
      },
    },
  };
}

export function getDashboardSummary(store: StoreSchema): DashboardSummary {
  const now = Date.now();
  const activePracticeLinks = store.links.filter(
    (l) => l.isActive && (!l.expiresAt || new Date(l.expiresAt).getTime() > now)
  ).length;

  return {
    totalExams: store.exams.length,
    recreatedExams: store.exams.filter((e) => e.mode === 'recreated').length,
    generatedExams: store.exams.filter((e) => e.mode === 'generated').length,
    totalUploadedPdfs: store.pdfs.length,
    activePracticeLinks,
    totalSubmissions: store.submissions.length,
  };
}

export function createSampleMathGrade4Exam(): ExamDocument {
  const now = new Date().toISOString();
  const sections: ExamSection[] = [
    {
      id: 'sec_1',
      title: 'PHẦN I. TRẮC NGHIỆM (4,0 điểm)',
      instructions: 'Khoanh tròn vào chữ cái đặt trước câu trả lời đúng nhất.',
      questions: [
        {
          id: 'q_1',
          order: 1,
          displayNumber: 'Câu 1',
          type: 'multiple_choice',
          prompt: 'Số "Sáu trăm linh năm nghìn bốn trăm mười tám" được viết là:',
          options: [
            { label: 'A', text: '650 418' },
            { label: 'B', text: '605 418' },
            { label: 'C', text: '605 481' },
            { label: 'D', text: '650 481' },
          ],
          points: 1,
          cognitiveLevel: 'nhan_biet',
          topic: 'Số có nhiều chữ số',
          correctAnswer: 'B',
          solution:
            'Lớp nghìn gồm 605 (sáu trăm linh năm nghìn), lớp đơn vị gồm 418 (bốn trăm mười tám). Vậy số đó viết là 605 418. Chọn B.',
          gradingGuide: 'Khoanh đúng đáp án B được 1,0 điểm.',
          verifiedByTeacher: true,
        },
        {
          id: 'q_2',
          order: 2,
          displayNumber: 'Câu 2',
          type: 'multiple_choice',
          prompt: 'Chữ số 7 trong số 374 820 thuộc hàng nào, lớp nào?',
          options: [
            { label: 'A', text: 'Hàng nghìn, lớp nghìn' },
            { label: 'B', text: 'Hàng trăm nghìn, lớp nghìn' },
            { label: 'C', text: 'Hàng chục nghìn, lớp nghìn' },
            { label: 'D', text: 'Hàng chục nghìn, lớp đơn vị' },
          ],
          points: 1,
          cognitiveLevel: 'nhan_biet',
          topic: 'Hàng và lớp',
          correctAnswer: 'C',
          solution:
            'Trong số 374 820, chữ số 7 đứng ở vị trí thứ năm từ phải sang trái nên thuộc hàng chục nghìn, lớp nghìn. Chọn C.',
          gradingGuide: 'Khoanh đúng đáp án C được 1,0 điểm.',
          verifiedByTeacher: true,
        },
        {
          id: 'q_3',
          order: 3,
          displayNumber: 'Câu 3',
          type: 'multiple_choice',
          prompt: 'Số thích hợp điền vào chỗ chấm: 3 tấn 45 kg = ... kg là:',
          options: [
            { label: 'A', text: '345' },
            { label: 'B', text: '3 450' },
            { label: 'C', text: '3 045' },
            { label: 'D', text: '30 045' },
          ],
          points: 1,
          cognitiveLevel: 'thong_hieu',
          topic: 'Đơn vị đo khối lượng',
          correctAnswer: 'C',
          solution: 'Ta có 1 tấn = 1 000 kg, nên 3 tấn = 3 000 kg. Vậy 3 tấn 45 kg = 3 000 kg + 45 kg = 3 045 kg. Chọn C.',
          gradingGuide: 'Khoanh đúng đáp án C được 1,0 điểm.',
          verifiedByTeacher: true,
        },
        {
          id: 'q_4',
          order: 4,
          displayNumber: 'Câu 4',
          type: 'multiple_choice',
          prompt: 'Góc tù là góc có số đo:',
          options: [
            { label: 'A', text: 'Bé hơn góc vuông (bé hơn 90°)' },
            { label: 'B', text: 'Bằng góc vuông (bằng 90°)' },
            { label: 'C', text: 'Lớn hơn góc vuông và bé hơn góc bẹt (lớn hơn 90° và bé hơn 180°)' },
            { label: 'D', text: 'Bằng góc bẹt (bằng 180°)' },
          ],
          points: 1,
          cognitiveLevel: 'nhan_biet',
          topic: 'Góc nhọn, góc tù, góc bẹt',
          correctAnswer: 'C',
          solution: 'Góc tù lớn hơn góc vuông (90°) và bé hơn góc bẹt (180°). Chọn C.',
          gradingGuide: 'Khoanh đúng đáp án C được 1,0 điểm.',
          verifiedByTeacher: true,
        },
      ],
    },
    {
      id: 'sec_2',
      title: 'PHẦN II. TỰ LUẬN (6,0 điểm)',
      instructions: 'Trình bày rõ ràng phép tính và lời giải vào chỗ trống.',
      questions: [
        {
          id: 'q_5',
          order: 5,
          displayNumber: 'Bài 1',
          type: 'short_answer',
          prompt: 'Tính giá trị của biểu thức: 12 450 + 3 600 × 2',
          points: 2,
          cognitiveLevel: 'thong_hieu',
          topic: 'Tính giá trị biểu thức',
          correctAnswer: '19650',
          acceptableAnswers: ['19650', '19 650', '19.650'],
          solution: 'Thực hiện phép nhân trước, phép cộng sau:\n12 450 + 3 600 × 2 = 12 450 + 7 200 = 19 650.',
          gradingGuide: 'Tính đúng tích 3 600 × 2 = 7 200 được 1,0 điểm. Cộng đúng ra 19 650 được 1,0 điểm.',
          verifiedByTeacher: true,
          answerLines: 3,
        },
        {
          id: 'q_6',
          order: 6,
          displayNumber: 'Bài 2',
          type: 'essay',
          prompt:
            'Một mảnh vườn hình chữ nhật có nửa chu vi là 48 m. Chiều dài hơn chiều rộng 8 m. Tính diện tích mảnh vườn hình chữ nhật đó.',
          points: 3,
          cognitiveLevel: 'van_dung',
          topic: 'Tìm hai số khi biết tổng và hiệu; Diện tích hình chữ nhật',
          correctAnswer: '560 m²',
          solution:
            'Chiều dài mảnh vườn là: (48 + 8) : 2 = 28 (m)\nChiều rộng mảnh vườn là: 48 - 28 = 20 (m)\nDiện tích mảnh vườn là: 28 × 20 = 560 (m²)\nĐáp số: 560 m².',
          gradingGuide:
            'Tìm đúng chiều dài (28 m): 1,0 điểm. Tìm đúng chiều rộng (20 m): 1,0 điểm. Tính đúng diện tích (560 m²) và đáp số: 1,0 điểm.',
          verifiedByTeacher: true,
          answerLines: 6,
        },
        {
          id: 'q_7',
          order: 7,
          displayNumber: 'Bài 3',
          type: 'short_answer',
          prompt: 'Tính bằng cách thuận tiện nhất: 25 × 17 × 4',
          points: 1,
          cognitiveLevel: 'van_dung',
          topic: 'Tính chất giao hoán, kết hợp của phép nhân',
          correctAnswer: '1700',
          acceptableAnswers: ['1700', '1 700', '1.700'],
          solution: '25 × 17 × 4 = (25 × 4) × 17 = 100 × 17 = 1 700.',
          gradingGuide: 'Nhóm đúng (25 × 4) = 100 được 0,5 điểm. Tính đúng kết quả 1 700 được 0,5 điểm.',
          verifiedByTeacher: true,
          answerLines: 3,
        },
      ],
    },
  ];

  const { matrix, totalPoints } = computeMatrixFromExam(sections, {
    subject: 'Toán',
    grade: 4,
    textbookSet: 'Kết nối tri thức với cuộc sống',
    semester: 'Giữa học kỳ 1',
    durationMinutes: 40,
  });

  return {
    id: generateId('exam'),
    title: 'Đề kiểm tra giữa học kỳ 1 - Môn Toán lớp 4 (Đề mẫu chuẩn GDPT 2018)',
    examCode: 'Đề mẫu 01',
    mode: 'recreated',
    schoolName: 'Trường Tiểu học Hoa Sen',
    subject: 'Toán',
    grade: 4,
    textbookSet: 'Kết nối tri thức với cuộc sống',
    semester: 'Giữa học kỳ 1',
    schoolYear: '2026 - 2027',
    durationMinutes: 40,
    totalPoints,
    generalInstructions: 'Học sinh đọc kỹ đề trước khi làm bài. Làm bài trực tiếp vào đề kiểm tra.',
    sections,
    matrix,
    approvedByTeacher: false,
    hasAnswerKey: true,
    hasGradingGuide: true,
    createdAt: now,
    updatedAt: now,
    qualityNotes: ['Đã kiểm tra tính chính xác của toàn bộ phép tính và đáp số Toán lớp 4.'],
  };
}
