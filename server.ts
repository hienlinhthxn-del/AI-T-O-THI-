import crypto from 'crypto';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import {
  aiAssistGradeEssay,
  analyzePdfExam,
  generateAnswerKeyForExam,
  generateNewExamVariant,
} from './server/gemini.ts';
import { createTeacherSampleWorksheets } from './server/sampleWorksheets.ts';
import {
  computeMatrixFromExam,
  createSampleMathGrade4Exam,
  deleteUploadedFile,
  findUploadedFilePath,
  generateId,
  generateShareCode,
  getDashboardSummary,
  readStore,
  saveStore,
  saveUploadedFile,
} from './server/store.ts';
import type {
  ExamDocument,
  ExamQuestion,
  GenerateExamParams,
  PracticeLink,
  PracticeSubmission,
  PublicPracticeExam,
  StudentAnswerGrading,
  UploadedPdfRecord,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

function getConfiguredTeacherCode(): string {
  return (process.env.TEACHER_ACCESS_CODE || '').trim();
}

function signTeacherToken(): string {
  const payload = JSON.stringify({
    role: 'teacher',
    iat: Date.now(),
    exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
  });
  const encoded = Buffer.from(payload).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyTeacherToken(token: string | undefined): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [encoded, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return false;
  }
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      role?: string;
      exp?: number;
    };
    return parsed.role === 'teacher' && typeof parsed.exp === 'number' && parsed.exp > Date.now();
  } catch {
    return false;
  }
}

function timingSafeCompareText(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function normalizeAnswerForCompare(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,;]+$/g, '')
    .replace(/(\d)\s+(\d)/g, '$1$2')
    .replace(/(\d)\.(\d{3})(?!\d)/g, '$1$2');
}

function gradeObjectiveQuestion(question: ExamQuestion, rawStudentAnswer: string): StudentAnswerGrading {
  const studentAnswer = (rawStudentAnswer || '').trim();
  const isEssay = question.type === 'essay';

  if (isEssay) {
    return {
      questionId: question.id,
      displayNumber: question.displayNumber,
      questionType: question.type,
      studentAnswer,
      maxPoints: question.points,
      earnedPoints: null,
      isCorrect: null,
      autoGraded: false,
      correctAnswer: question.correctAnswer,
      solution: question.solution,
    };
  }

  let isCorrect = false;
  if (studentAnswer) {
    const normStudent = normalizeAnswerForCompare(studentAnswer);
    const candidates = [question.correctAnswer, ...(question.acceptableAnswers || [])]
      .filter(Boolean)
      .map((c) => normalizeAnswerForCompare(c));

    if (question.type === 'multiple_choice' || question.type === 'true_false') {
      const studentLetter = normStudent.replace(/[^a-zđs0-9]/g, '').slice(0, 1);
      const correctLetter = normalizeAnswerForCompare(question.correctAnswer)
        .replace(/[^a-zđs0-9]/g, '')
        .slice(0, 1);
      isCorrect =
        candidates.includes(normStudent) ||
        (Boolean(studentLetter) && Boolean(correctLetter) && studentLetter === correctLetter);
    } else {
      isCorrect = candidates.includes(normStudent);
    }
  }

  return {
    questionId: question.id,
    displayNumber: question.displayNumber,
    questionType: question.type,
    studentAnswer,
    maxPoints: question.points,
    earnedPoints: isCorrect ? question.points : 0,
    isCorrect,
    autoGraded: true,
    correctAnswer: question.correctAnswer,
    solution: question.solution,
  };
}

function validateUploadedFileMagic(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 4) return false;
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  return false;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '10mb' }));

  // --- Auth & Teacher Session ---
  app.get('/api/auth/status', (req, res) => {
    const passcodeRequired = Boolean(getConfiguredTeacherCode());
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const verified = verifyTeacherToken(token);

    if (!passcodeRequired) {
      return res.json({
        passcodeRequired: false,
        authenticated: true,
        token: verified ? token : signTeacherToken(),
      });
    }

    return res.json({
      passcodeRequired: true,
      authenticated: verified,
    });
  });

  app.post('/api/auth/unlock', (req, res) => {
    const expected = getConfiguredTeacherCode();
    if (!expected) {
      return res.json({ authenticated: true, token: signTeacherToken() });
    }
    const provided = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!provided || !timingSafeCompareText(provided, expected)) {
      return res.status(401).json({ error: 'Mã truy cập giáo viên không chính xác.' });
    }
    return res.json({ authenticated: true, token: signTeacherToken() });
  });

  const requireTeacherAuth: express.RequestHandler = (req, res, next) => {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    if (verifyTeacherToken(token)) {
      return next();
    }
    if (!getConfiguredTeacherCode()) {
      // Allow same-origin teacher requests even before client refreshes token when no passcode is configured
      return next();
    }
    return res.status(401).json({ error: 'Vui lòng nhập mã giáo viên để sử dụng chức năng này.' });
  };

  // --- Public Practice Link Endpoints (NO answers exposed before submit!) ---
  app.get('/api/practice/:shareId', (req, res) => {
    const shareId = String(req.params.shareId || '').trim().toUpperCase();
    const store = readStore();
    const link = store.links.find((l) => l.id.toUpperCase() === shareId);
    if (!link) {
      return res.status(404).json({ error: 'Không tìm thấy đường link luyện tập này.' });
    }
    if (!link.isActive) {
      return res.status(403).json({ error: 'Đường link luyện tập này đã được giáo viên tạm đóng.' });
    }
    if (link.expiresAt && new Date(link.expiresAt).getTime() < Date.now()) {
      return res.status(410).json({ error: 'Đường link luyện tập này đã hết hạn truy cập.' });
    }
    const exam = store.exams.find((e) => e.id === link.examId);
    if (!exam || !exam.approvedByTeacher) {
      return res.status(403).json({ error: 'Đề kiểm tra này chưa được giáo viên phát hành.' });
    }

    // Strictly strip answer keys, solutions, and grading guides before sending to student!
    const safePayload: PublicPracticeExam = {
      link: {
        id: link.id,
        examId: link.examId,
        examTitle: link.examTitle,
        examCode: link.examCode,
        schoolName: link.schoolName,
        subject: link.subject,
        grade: link.grade,
        durationMinutes: link.durationMinutes,
        enableTimer: link.enableTimer,
        hideAnswersBeforeSubmit: link.hideAnswersBeforeSubmit,
        showSolutionsAfterSubmit: link.showSolutionsAfterSubmit,
        requireStudentLogin: false,
        expiresAt: link.expiresAt,
        isActive: link.isActive,
        createdAt: link.createdAt,
      },
      exam: {
        id: exam.id,
        title: exam.title,
        examCode: exam.examCode,
        schoolName: exam.schoolName,
        subject: exam.subject,
        grade: exam.grade,
        semester: exam.semester,
        schoolYear: exam.schoolYear,
        durationMinutes: exam.durationMinutes,
        totalPoints: exam.totalPoints,
        generalInstructions: exam.generalInstructions,
        sections: exam.sections.map((s) => ({
          id: s.id,
          title: s.title,
          instructions: s.instructions,
          questions: s.questions.map((q) => ({
            id: q.id,
            order: q.order,
            displayNumber: q.displayNumber,
            type: q.type,
            prompt: q.prompt,
            readingPassage: q.readingPassage,
            options: q.options,
            tableData: q.tableData,
            visualNote: q.visualNote,
            visualSpec: q.visualSpec,
            points: q.points,
          })),
        })),
      },
    };

    return res.json(safePayload);
  });

  app.post('/api/practice/:shareId/submit', (req, res) => {
    const shareId = String(req.params.shareId || '').trim().toUpperCase();
    const store = readStore();
    const link = store.links.find((l) => l.id.toUpperCase() === shareId);
    if (!link || !link.isActive) {
      return res.status(404).json({ error: 'Đường link luyện tập không tồn tại hoặc đã đóng.' });
    }
    if (link.expiresAt && new Date(link.expiresAt).getTime() < Date.now()) {
      return res.status(410).json({ error: 'Đường link luyện tập đã hết hạn.' });
    }
    const exam = store.exams.find((e) => e.id === link.examId);
    if (!exam || !exam.approvedByTeacher) {
      return res.status(403).json({ error: 'Đề kiểm tra chưa được phát hành.' });
    }

    const studentName = String(req.body?.studentName || '').trim().slice(0, 80);
    const studentClass = String(req.body?.studentClass || '').trim().slice(0, 30);
    if (!studentName) {
      return res.status(400).json({ error: 'Vui lòng nhập tên học sinh trước khi nộp bài.' });
    }

    const answersRaw = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
    const answers: Record<string, string> = {};
    for (const [k, v] of Object.entries(answersRaw)) {
      if (typeof v === 'string') {
        answers[k] = v.slice(0, 5000);
      }
    }

    const startedAt =
      typeof req.body?.startedAt === 'string' && !Number.isNaN(Date.parse(req.body.startedAt))
        ? req.body.startedAt
        : new Date().toISOString();
    const durationSpentSeconds = Math.max(
      1,
      Math.min(24 * 3600, Math.round(Number(req.body?.durationSpentSeconds) || 0))
    );

    const allQuestions = exam.sections.flatMap((s) => s.questions);
    const grading = allQuestions.map((q) => gradeObjectiveQuestion(q, answers[q.id] || ''));

    const objectiveScore =
      Math.round(
        grading
          .filter((g) => g.autoGraded)
          .reduce((sum, g) => sum + (g.earnedPoints || 0), 0) * 100
      ) / 100;
    const maxScore =
      Math.round(allQuestions.reduce((sum, q) => sum + (Number(q.points) || 0), 0) * 100) / 100;
    const hasPendingEssays = grading.some((g) => !g.autoGraded);

    const submission: PracticeSubmission = {
      id: generateId('sub'),
      linkId: link.id,
      examId: exam.id,
      examTitle: exam.title,
      subject: exam.subject,
      grade: exam.grade,
      studentName,
      studentClass: studentClass || `Lớp ${exam.grade}`,
      startedAt,
      submittedAt: new Date().toISOString(),
      durationSpentSeconds,
      answers,
      grading,
      objectiveScore,
      essayScore: 0,
      totalScore: objectiveScore,
      maxScore,
      hasPendingEssays,
      teacherReviewed: !hasPendingEssays,
    };

    store.submissions.unshift(submission);
    link.submissionCount += 1;
    saveStore(store);

    // Respect showSolutionsAfterSubmit setting for student response
    const studentViewSubmission: PracticeSubmission = {
      ...submission,
      grading: submission.grading.map((g) => ({
        ...g,
        solution: link.showSolutionsAfterSubmit ? g.solution : undefined,
      })),
    };

    return res.status(201).json({ submission: studentViewSubmission });
  });

  // --- Teacher Dashboard ---
  app.get('/api/dashboard', requireTeacherAuth, (_req, res) => {
    const store = readStore();
    return res.json({
      summary: getDashboardSummary(store),
      recentExams: store.exams.slice(0, 6),
      recentPdfs: store.pdfs.slice(0, 6),
      recentSubmissions: store.submissions.slice(0, 6),
    });
  });

  // --- Uploaded PDFs & AI PDF Analysis ---
  app.get('/api/pdfs', requireTeacherAuth, (_req, res) => {
    const store = readStore();
    return res.json({ pdfs: store.pdfs });
  });

  app.post('/api/pdf/analyze', requireTeacherAuth, upload.single('file'), async (req, res) => {
    try {
      const file = req.file;
      if (!file) {
        return res.status(400).json({ error: 'Vui lòng chọn một file PDF (hoặc ảnh chụp đề) để tải lên.' });
      }

      const allowedMimes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
      const mimeType = file.mimetype === 'image/jpg' ? 'image/jpeg' : file.mimetype;
      if (!allowedMimes.includes(mimeType)) {
        return res
          .status(400)
          .json({ error: 'Định dạng không hỗ trợ. Vui lòng tải file PDF (.pdf) hoặc ảnh PNG/JPG.' });
      }

      if (!validateUploadedFileMagic(file.buffer, mimeType)) {
        return res.status(400).json({
          error:
            'File tải lên bị hỏng hoặc không đúng định dạng PDF/ảnh hợp lệ. Vui lòng kiểm tra lại file gốc.',
        });
      }

      // Decode UTF-8 original filename cleanly (multer latin1 quirk)
      const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
      const pdfId = generateId('pdf');
      const ext = path.extname(originalName) || (mimeType === 'application/pdf' ? '.pdf' : '.png');

      const result = await analyzePdfExam(file.buffer, mimeType, originalName);
      saveUploadedFile(pdfId, ext, file.buffer);

      const record: UploadedPdfRecord = {
        id: pdfId,
        fileName: originalName,
        mimeType,
        fileSize: file.size,
        uploadedAt: new Date().toISOString(),
        readable: result.readable,
        unreadableReason: result.unreadableReason,
        parsedExam: result.exam ? { ...result.exam, parentSourceId: pdfId } : undefined,
        status: result.readable ? 'analyzed' : 'unreadable',
      };

      const store = readStore();
      store.pdfs.unshift(record);
      saveStore(store);

      if (!result.readable) {
        return res.status(422).json({
          error: result.unreadableReason || 'Không thể nhận diện nội dung đề kiểm tra từ file này.',
          record,
        });
      }

      return res.status(201).json({ record });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi phân tích PDF.';
      return res.status(500).json({ error: msg });
    }
  });

  app.get('/api/pdfs/:id/file', requireTeacherAuth, (req, res) => {
    const id = String(req.params.id || '');
    const store = readStore();
    const record = store.pdfs.find((p) => p.id === id);
    if (!record) return res.status(404).json({ error: 'Không tìm thấy file PDF.' });
    const filePath = findUploadedFilePath(id);
    if (!filePath || !fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'File gốc không còn tồn tại trên máy chủ.' });
    }
    res.setHeader('Content-Type', record.mimeType || 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${encodeURIComponent(record.fileName)}"`);
    return res.sendFile(filePath);
  });

  app.delete('/api/pdfs/:id', requireTeacherAuth, (req, res) => {
    const id = String(req.params.id || '');
    const store = readStore();
    const idx = store.pdfs.findIndex((p) => p.id === id);
    if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy tài liệu.' });
    store.pdfs.splice(idx, 1);
    deleteUploadedFile(id);
    saveStore(store);
    return res.json({ deleted: true });
  });

  // --- Exams CRUD + Recreate + Generate + Answer Key ---
  app.get('/api/exams', requireTeacherAuth, (_req, res) => {
    const store = readStore();
    return res.json({ exams: store.exams });
  });

  app.get('/api/exams/:id', requireTeacherAuth, (req, res) => {
    const store = readStore();
    const exam = store.exams.find((e) => e.id === req.params.id);
    if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề kiểm tra.' });
    return res.json({ exam });
  });

  app.post('/api/exams', requireTeacherAuth, (req, res) => {
    const incoming = req.body?.exam as ExamDocument | undefined;
    if (!incoming || !Array.isArray(incoming.sections)) {
      return res.status(400).json({ error: 'Dữ liệu đề kiểm tra không hợp lệ.' });
    }
    const now = new Date().toISOString();
    const { matrix, totalPoints } = computeMatrixFromExam(incoming.sections, {
      subject: incoming.subject || 'Toán',
      grade: Number(incoming.grade) || 4,
      textbookSet: incoming.textbookSet || 'Kết nối tri thức với cuộc sống',
      semester: incoming.semester || 'Học kỳ 1',
      durationMinutes: Number(incoming.durationMinutes) || 40,
      existingTopics: incoming.matrix?.topics,
    });

    const exam: ExamDocument = {
      ...incoming,
      id: generateId('exam'),
      totalPoints,
      matrix,
      createdAt: now,
      updatedAt: now,
    };

    const store = readStore();
    store.exams.unshift(exam);
    saveStore(store);
    return res.status(201).json({ exam });
  });

  app.post('/api/exams/seed-sample', requireTeacherAuth, (_req, res) => {
    const store = readStore();
    const sample = createSampleMathGrade4Exam();
    store.exams.unshift(sample);
    saveStore(store);
    return res.status(201).json({ exam: sample });
  });

  app.post('/api/exams/seed-sample-pack', requireTeacherAuth, (_req, res) => {
    const store = readStore();
    const pack = createTeacherSampleWorksheets();
    // Avoid duplicating exact sample titles already imported
    const existingTitles = new Set(store.exams.map((e) => e.title));
    const fresh = pack.filter((e) => !existingTitles.has(e.title));
    const toReturn = fresh.length > 0 ? fresh : pack;
    if (fresh.length > 0) {
      store.exams.unshift(...fresh);
      saveStore(store);
    }
    return res.status(201).json({ exams: toReturn, addedCount: fresh.length });
  });

  app.put('/api/exams/:id', requireTeacherAuth, (req, res) => {
    const store = readStore();
    const idx = store.exams.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy đề kiểm tra.' });

    const incoming = req.body?.exam as ExamDocument | undefined;
    if (!incoming || !Array.isArray(incoming.sections)) {
      return res.status(400).json({ error: 'Dữ liệu cập nhật đề không hợp lệ.' });
    }

    const { matrix, totalPoints } = computeMatrixFromExam(incoming.sections, {
      subject: incoming.subject || store.exams[idx].subject,
      grade: Number(incoming.grade) || store.exams[idx].grade,
      textbookSet: incoming.textbookSet || store.exams[idx].textbookSet,
      semester: incoming.semester || store.exams[idx].semester,
      durationMinutes: Number(incoming.durationMinutes) || store.exams[idx].durationMinutes,
      existingTopics: incoming.matrix?.topics,
    });

    const updated: ExamDocument = {
      ...store.exams[idx],
      ...incoming,
      id: store.exams[idx].id,
      totalPoints,
      matrix,
      updatedAt: new Date().toISOString(),
    };

    store.exams[idx] = updated;
    // Sync metadata on active links pointing to this exam
    for (const link of store.links) {
      if (link.examId === updated.id) {
        link.examTitle = updated.title;
        link.examCode = updated.examCode;
        link.schoolName = updated.schoolName;
        link.subject = updated.subject;
        link.grade = updated.grade;
        link.durationMinutes = updated.durationMinutes;
      }
    }
    saveStore(store);
    return res.json({ exam: updated });
  });

  app.post('/api/exams/:id/duplicate', requireTeacherAuth, (req, res) => {
    const store = readStore();
    const original = store.exams.find((e) => e.id === req.params.id);
    if (!original) return res.status(404).json({ error: 'Không tìm thấy đề kiểm tra.' });

    const now = new Date().toISOString();
    const copy: ExamDocument = {
      ...JSON.parse(JSON.stringify(original)),
      id: generateId('exam'),
      title: `${original.title} (Bản sao)`,
      approvedByTeacher: false,
      createdAt: now,
      updatedAt: now,
    };
    store.exams.unshift(copy);
    saveStore(store);
    return res.status(201).json({ exam: copy });
  });

  app.delete('/api/exams/:id', requireTeacherAuth, (req, res) => {
    const store = readStore();
    const idx = store.exams.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy đề kiểm tra.' });
    const [removed] = store.exams.splice(idx, 1);
    store.links = store.links.filter((l) => l.examId !== removed.id);
    saveStore(store);
    return res.json({ deleted: true });
  });

  app.post('/api/exams/generate-variant', requireTeacherAuth, async (req, res) => {
    try {
      const params = req.body?.params as GenerateExamParams | undefined;
      const variantNumber = Math.max(1, Math.min(10, Number(req.body?.variantNumber) || 1));
      const priorVariantSummaries = Array.isArray(req.body?.priorVariantSummaries)
        ? req.body.priorVariantSummaries.map((s: unknown) => String(s)).slice(0, 10)
        : [];

      if (!params || !params.sourceExamId) {
        return res.status(400).json({ error: 'Vui lòng chọn đề mẫu làm cơ sở sinh đề mới.' });
      }

      const store = readStore();
      let sourceExam = store.exams.find((e) => e.id === params.sourceExamId);
      if (!sourceExam) {
        const pdfMatch = store.pdfs.find(
          (p) => p.id === params.sourceExamId || p.parsedExam?.id === params.sourceExamId
        );
        sourceExam = pdfMatch?.parsedExam;
      }

      if (!sourceExam) {
        return res.status(404).json({ error: 'Không tìm thấy đề mẫu đã chọn trong hệ thống.' });
      }

      const generated = await generateNewExamVariant(
        sourceExam,
        params,
        variantNumber,
        priorVariantSummaries
      );

      store.exams.unshift(generated);
      saveStore(store);
      return res.status(201).json({ exam: generated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Không thể sinh đề mới lúc này.';
      return res.status(500).json({ error: msg });
    }
  });

  app.post('/api/exams/:id/generate-answers', requireTeacherAuth, async (req, res) => {
    try {
      const store = readStore();
      const idx = store.exams.findIndex((e) => e.id === req.params.id);
      if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy đề kiểm tra.' });

      const updated = await generateAnswerKeyForExam(store.exams[idx]);
      store.exams[idx] = updated;
      saveStore(store);
      return res.json({ exam: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Lỗi khi tạo đáp án bằng AI.';
      return res.status(500).json({ error: msg });
    }
  });

  // --- Practice Links Management ---
  app.get('/api/links', requireTeacherAuth, (_req, res) => {
    const store = readStore();
    return res.json({ links: store.links });
  });

  app.post('/api/links', requireTeacherAuth, (req, res) => {
    const examId = String(req.body?.examId || '').trim();
    const store = readStore();
    const exam = store.exams.find((e) => e.id === examId);
    if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề kiểm tra.' });

    if (!exam.approvedByTeacher) {
      return res.status(400).json({
        error:
          'Đề kiểm tra cần được giáo viên kiểm tra và nhấn "Duyệt đề" trước khi tạo đường link gửi phụ huynh.',
      });
    }

    const expiresInDays = Number(req.body?.expiresInDays);
    const expiresAt =
      Number.isFinite(expiresInDays) && expiresInDays > 0
        ? new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000).toISOString()
        : null;

    let shareId = generateShareCode();
    while (store.links.some((l) => l.id === shareId)) {
      shareId = generateShareCode();
    }

    const link: PracticeLink = {
      id: shareId,
      examId: exam.id,
      examTitle: exam.title,
      examCode: exam.examCode,
      schoolName: exam.schoolName,
      subject: exam.subject,
      grade: exam.grade,
      durationMinutes: exam.durationMinutes,
      enableTimer: req.body?.enableTimer !== false,
      hideAnswersBeforeSubmit: true, // Always enforced
      showSolutionsAfterSubmit: req.body?.showSolutionsAfterSubmit !== false,
      requireStudentLogin: false,
      expiresAt,
      isActive: true,
      createdAt: new Date().toISOString(),
      submissionCount: 0,
    };

    store.links.unshift(link);
    saveStore(store);
    return res.status(201).json({ link });
  });

  app.patch('/api/links/:id', requireTeacherAuth, (req, res) => {
    const store = readStore();
    const link = store.links.find((l) => l.id === req.params.id);
    if (!link) return res.status(404).json({ error: 'Không tìm thấy link luyện tập.' });

    if (typeof req.body?.isActive === 'boolean') link.isActive = req.body.isActive;
    if (typeof req.body?.enableTimer === 'boolean') link.enableTimer = req.body.enableTimer;
    if (typeof req.body?.showSolutionsAfterSubmit === 'boolean') {
      link.showSolutionsAfterSubmit = req.body.showSolutionsAfterSubmit;
    }
    saveStore(store);
    return res.json({ link });
  });

  app.delete('/api/links/:id', requireTeacherAuth, (req, res) => {
    const store = readStore();
    const idx = store.links.findIndex((l) => l.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: 'Không tìm thấy link luyện tập.' });
    store.links.splice(idx, 1);
    saveStore(store);
    return res.json({ deleted: true });
  });

  // --- Submissions & Teacher / AI Essay Grading ---
  app.get('/api/submissions', requireTeacherAuth, (_req, res) => {
    const store = readStore();
    return res.json({ submissions: store.submissions });
  });

  app.put('/api/submissions/:id/grade', requireTeacherAuth, (req, res) => {
    const store = readStore();
    const sub = store.submissions.find((s) => s.id === req.params.id);
    if (!sub) return res.status(404).json({ error: 'Không tìm thấy bài nộp của học sinh.' });

    const updates = Array.isArray(req.body?.gradingUpdates) ? req.body.gradingUpdates : [];
    for (const u of updates) {
      const item = sub.grading.find((g) => g.questionId === u.questionId);
      if (!item) continue;
      if (typeof u.earnedPoints === 'number' && !Number.isNaN(u.earnedPoints)) {
        item.earnedPoints = Math.max(0, Math.min(item.maxPoints, Math.round(u.earnedPoints * 100) / 100));
        item.isCorrect = item.earnedPoints >= item.maxPoints;
      }
      if (typeof u.teacherFeedback === 'string') {
        item.teacherFeedback = u.teacherFeedback.slice(0, 1000);
      }
    }

    if (typeof req.body?.teacherOverallNote === 'string') {
      sub.teacherOverallNote = req.body.teacherOverallNote.slice(0, 1500);
    }

    sub.objectiveScore =
      Math.round(
        sub.grading
          .filter((g) => g.autoGraded)
          .reduce((sum, g) => sum + (g.earnedPoints || 0), 0) * 100
      ) / 100;
    sub.essayScore =
      Math.round(
        sub.grading
          .filter((g) => !g.autoGraded)
          .reduce((sum, g) => sum + (g.earnedPoints || 0), 0) * 100
      ) / 100;
    sub.totalScore = Math.round((sub.objectiveScore + sub.essayScore) * 100) / 100;
    sub.hasPendingEssays = sub.grading.some((g) => !g.autoGraded && g.earnedPoints === null);
    sub.teacherReviewed = !sub.hasPendingEssays;

    saveStore(store);
    return res.json({ submission: sub });
  });

  app.post('/api/submissions/:id/ai-grade', requireTeacherAuth, async (req, res) => {
    try {
      const store = readStore();
      const sub = store.submissions.find((s) => s.id === req.params.id);
      if (!sub) return res.status(404).json({ error: 'Không tìm thấy bài nộp.' });

      const exam = store.exams.find((e) => e.id === sub.examId);
      if (!exam) return res.status(404).json({ error: 'Không tìm thấy đề gốc để đối chiếu đáp án.' });

      const questionId = String(req.body?.questionId || '').trim();
      const allQuestions = exam.sections.flatMap((s) => s.questions);
      const targets = questionId
        ? sub.grading.filter((g) => g.questionId === questionId)
        : sub.grading.filter((g) => !g.autoGraded);

      if (targets.length === 0) {
        return res.status(400).json({ error: 'Không có câu tự luận nào cần AI hỗ trợ chấm.' });
      }

      for (const item of targets) {
        const q = allQuestions.find((qq) => qq.id === item.questionId);
        if (!q) continue;
        const suggestion = await aiAssistGradeEssay(q, item.studentAnswer, exam.subject, exam.grade);
        item.aiSuggestedPoints = suggestion.suggestedPoints;
        item.aiFeedback = suggestion.feedback;
        if (item.earnedPoints === null) {
          item.earnedPoints = suggestion.suggestedPoints;
          item.isCorrect = suggestion.isFullyCorrect;
        }
        if (!item.teacherFeedback) {
          item.teacherFeedback = suggestion.feedback;
        }
      }

      sub.essayScore =
        Math.round(
          sub.grading
            .filter((g) => !g.autoGraded)
            .reduce((sum, g) => sum + (g.earnedPoints || 0), 0) * 100
        ) / 100;
      sub.totalScore = Math.round((sub.objectiveScore + sub.essayScore) * 100) / 100;
      sub.hasPendingEssays = sub.grading.some((g) => !g.autoGraded && g.earnedPoints === null);
      saveStore(store);

      return res.json({ submission: sub });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI không thể gợi ý chấm tự luận lúc này.';
      return res.status(500).json({ error: msg });
    }
  });

  // Multer error handler
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.status(400).json({ error: 'Dung lượng file vượt quá 20MB. Vui lòng nén nhỏ file PDF.' });
      }
      return res.status(400).json({ error: `Lỗi tải file: ${err.message}` });
    }
    return next(err);
  });

  // --- Vite Middleware / Static Production Assets ---
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[AI TẠO ĐỀ KIỂM TRA THÔNG MINH] Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
