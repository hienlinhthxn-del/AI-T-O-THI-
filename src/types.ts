export type CognitiveLevel = 'nhan_biet' | 'thong_hieu' | 'van_dung';

export type QuestionType =
  | 'multiple_choice'
  | 'true_false'
  | 'fill_blank'
  | 'short_answer'
  | 'matching'
  | 'essay';

export type ExamSourceMode = 'uploaded_pdf' | 'recreated' | 'generated';

export interface QuestionOption {
  label: string; // e.g. "A", "B", "C", "D"
  text: string;
}

export interface TableData {
  headers: string[];
  rows: string[][];
}

export interface ExamQuestion {
  id: string;
  order: number;
  displayNumber: string; // e.g. "Câu 1", "Bài 2"
  type: QuestionType;
  prompt: string;
  readingPassage?: string;
  options?: QuestionOption[];
  tableData?: TableData;
  visualNote?: string; // Description of image/diagram/chart from PDF or needed for question
  points: number;
  cognitiveLevel: CognitiveLevel;
  topic?: string;
  correctAnswer: string; // e.g. "B", "45 cm²", or rubric model answer
  acceptableAnswers?: string[]; // Additional valid short answers for auto-grading
  solution: string; // Step-by-step explanation for student/teacher
  gradingGuide?: string; // Scoring breakdown / rubric
  needsReview?: boolean; // AI uncertainty flag
  reviewNote?: string; // Why teacher should verify
  verifiedByTeacher?: boolean;
  answerLines?: number; // Number of dotted lines in Word export for essay questions
}

export interface ExamSection {
  id: string;
  title: string; // e.g. "PHẦN I. TRẮC NGHIỆM (4,0 điểm)"
  instructions?: string;
  questions: ExamQuestion[];
}

export interface ExamMatrix {
  subject: string;
  grade: number;
  textbookSet: string;
  semester: string;
  durationMinutes: number;
  totalPoints: number;
  totalQuestions: number;
  topics: string[];
  questionTypes: string[];
  cognitiveBreakdown: {
    nhan_biet: { count: number; percent: number };
    thong_hieu: { count: number; percent: number };
    van_dung: { count: number; percent: number };
  };
}

export interface ExamDocument {
  id: string;
  title: string;
  examCode: string; // e.g. "Đề gốc", "Mã đề 01", "Mã đề 02"
  mode: ExamSourceMode;
  parentSourceId?: string; // ID of source PDF or source exam
  schoolName: string;
  subject: string;
  grade: number;
  textbookSet: string;
  semester: string;
  schoolYear: string;
  durationMinutes: number;
  totalPoints: number;
  generalInstructions?: string;
  sections: ExamSection[];
  matrix: ExamMatrix;
  approvedByTeacher: boolean;
  hasAnswerKey: boolean;
  hasGradingGuide: boolean;
  createdAt: string;
  updatedAt: string;
  sourceFileName?: string;
  qualityNotes?: string[]; // Math checks, Vietnamese spelling checks, warnings
}

export interface UploadedPdfRecord {
  id: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  uploadedAt: string;
  readable: boolean;
  unreadableReason?: string;
  parsedExam?: ExamDocument;
  status: 'analyzed' | 'unreadable';
}

export interface PracticeLink {
  id: string; // Unique shareId used in /luyen-tap/:id
  examId: string;
  examTitle: string;
  examCode: string;
  schoolName: string;
  subject: string;
  grade: number;
  durationMinutes: number;
  enableTimer: boolean;
  hideAnswersBeforeSubmit: boolean;
  showSolutionsAfterSubmit: boolean;
  requireStudentLogin: boolean; // Always false for parent link mode
  expiresAt: string | null; // ISO string or null for no expiry
  isActive: boolean;
  createdAt: string;
  submissionCount: number;
}

export interface PublicPracticeExam {
  link: Omit<PracticeLink, 'submissionCount'>;
  exam: {
    id: string;
    title: string;
    examCode: string;
    schoolName: string;
    subject: string;
    grade: number;
    semester: string;
    schoolYear: string;
    durationMinutes: number;
    totalPoints: number;
    generalInstructions?: string;
    sections: Array<{
      id: string;
      title: string;
      instructions?: string;
      questions: Array<{
        id: string;
        order: number;
        displayNumber: string;
        type: QuestionType;
        prompt: string;
        readingPassage?: string;
        options?: QuestionOption[];
        tableData?: TableData;
        visualNote?: string;
        points: number;
      }>;
    }>;
  };
}

export interface StudentAnswerGrading {
  questionId: string;
  displayNumber: string;
  questionType: QuestionType;
  studentAnswer: string;
  maxPoints: number;
  earnedPoints: number | null; // null if essay awaiting teacher grading
  isCorrect: boolean | null; // null if essay awaiting review
  autoGraded: boolean;
  aiSuggestedPoints?: number;
  aiFeedback?: string;
  teacherFeedback?: string;
  correctAnswer?: string;
  solution?: string;
}

export interface PracticeSubmission {
  id: string;
  linkId: string;
  examId: string;
  examTitle: string;
  subject: string;
  grade: number;
  studentName: string;
  studentClass: string;
  startedAt: string;
  submittedAt: string;
  durationSpentSeconds: number;
  answers: Record<string, string>;
  grading: StudentAnswerGrading[];
  objectiveScore: number;
  essayScore: number;
  totalScore: number;
  maxScore: number;
  hasPendingEssays: boolean;
  teacherReviewed: boolean;
  teacherOverallNote?: string;
}

export interface GenerateExamParams {
  sourceExamId: string;
  schoolName: string;
  subject: string;
  grade: number;
  textbookSet: string;
  semester: string;
  schoolYear: string;
  durationMinutes: number;
  variantCount: number; // 1, 2, 3, 5, or 10
  difficultyMode: 'equivalent' | 'advanced' | 'foundational';
  keepStructure: boolean;
  includeAnswers: boolean;
  includeGradingGuide: boolean;
  customFocusNote?: string;
}

export interface DashboardSummary {
  totalExams: number;
  recreatedExams: number;
  generatedExams: number;
  totalUploadedPdfs: number;
  activePracticeLinks: number;
  totalSubmissions: number;
}
