import { GoogleGenAI } from '@google/genai';
import type {
  ExamDocument,
  ExamQuestion,
  ExamSection,
  GenerateExamParams,
  QuestionVisualSpec,
  VisualItemType,
  VisualShapeType,
} from '../src/types.ts';
import { computeMatrixFromExam, generateId } from './store.ts';

const PRIMARY_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL = 'gemini-3.5-flash-lite';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'Chưa cấu hình GEMINI_API_KEY trên máy chủ. Vui lòng kiểm tra mục Settings > Secrets trong AI Studio.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

let primaryCooldownUntil = 0;

function isRateLimitError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('rate limit') ||
    msg.includes('resource_exhausted') ||
    msg.includes('quota')
  );
}

function isTransientHighDemandError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('502') ||
    msg.includes('504') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('deadline') ||
    msg.includes('timeout')
  );
}

async function runInteractionWithFallback<T>(
  runner: (model: string, generationConfig?: { thinking_level?: 'low' | 'medium' }) => Promise<T>
): Promise<T> {
  // Attempt 1: Primary model (skip temporarily if it recently hit daily 429 rate limit)
  if (Date.now() >= primaryCooldownUntil) {
    try {
      return await runner(PRIMARY_MODEL, { thinking_level: 'low' });
    } catch (err) {
      if (isRateLimitError(err)) {
        primaryCooldownUntil = Date.now() + 10 * 60 * 1000;
        console.warn(
          `[gemini] Primary model ${PRIMARY_MODEL} hit rate limit (429), switching to ${FALLBACK_MODEL} for 10m...`
        );
      } else if (isTransientHighDemandError(err)) {
        console.warn(
          `[gemini] Primary model ${PRIMARY_MODEL} busy (503/timeout), retrying with fallback ${FALLBACK_MODEL}...`
        );
      } else {
        throw err;
      }
    }
  }

  // Attempt 2: Fast fallback model (gemini-3.5-flash-lite, default minimal thinking)
  try {
    return await runner(FALLBACK_MODEL, undefined);
  } catch (err) {
    if (!isTransientHighDemandError(err)) {
      throw err;
    }
    await new Promise((r) => setTimeout(r, 1200));
    return await runner(FALLBACK_MODEL, undefined);
  }
}

function formatGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return 'API Key Gemini không hợp lệ hoặc chưa được cấp quyền. Vui lòng kiểm tra trong phần Settings > Secrets.';
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return 'Hệ thống AI đang tạm hết hạn mức lượt gọi. Vui lòng thử lại sau ít phút hoặc kiểm tra API key trong Settings > Secrets.';
  }
  if (isTransientHighDemandError(err)) {
    return 'Máy chủ AI Gemini hiện đang có lưu lượng truy cập cao tạm thời (lỗi 503). Thầy cô vui lòng đợi vài giây rồi thử bấm lại.';
  }
  return raw || 'Không thể kết nối tới dịch vụ AI. Vui lòng thử lại.';
}

const QUESTION_SCHEMA = {
  type: 'object',
  properties: {
    displayNumber: { type: 'string', description: 'Ví dụ: Câu 1, Bài 2' },
    type: {
      type: 'string',
      enum: ['multiple_choice', 'true_false', 'fill_blank', 'short_answer', 'matching', 'essay'],
    },
    prompt: { type: 'string', description: 'Nội dung câu hỏi đầy đủ, rõ ràng' },
    readingPassage: {
      type: 'string',
      description: 'Đoạn văn / ngữ liệu đọc hiểu nếu câu hỏi đi kèm bài đọc (nếu không có để chuỗi rỗng)',
    },
    options: {
      type: 'array',
      description: 'Các phương án A, B, C, D nếu là trắc nghiệm hoặc Đúng/Sai',
      items: {
        type: 'object',
        properties: {
          label: { type: 'string' },
          text: { type: 'string' },
        },
        required: ['label', 'text'],
      },
    },
    tableData: {
      type: 'object',
      description: 'Bảng biểu nếu câu hỏi có bảng dữ liệu',
      properties: {
        headers: { type: 'array', items: { type: 'string' } },
        rows: { type: 'array', items: { type: 'array', items: { type: 'string' } } },
      },
      required: ['headers', 'rows'],
    },
    visualNote: {
      type: 'string',
      description: 'Mô tả chi tiết hình vẽ, sơ đồ, hình học trong đề nếu có',
    },
    visualSpec: {
      type: 'object',
      description:
        'BẮT BUỘC điền nếu câu hỏi có hình minh họa, hình vẽ, tranh đếm đồ vật/con vật, dãy quy luật hình, khối 3D, lưới đếm hình vuông, tháp số, cột nối A-B, khung ô ly luyện viết, đồng hồ hoặc hình học. Hệ thống sẽ vẽ thành hình vector sắc nét trên giao diện và file Word.',
      properties: {
        kind: {
          type: 'string',
          enum: [
            'counting_groups',
            'shape_sequence',
            'shape_gallery',
            'square_grid',
            'number_pyramid',
            'matching_columns',
            'handwriting_grid',
            'clock_face',
            'custom_geometry',
          ],
        },
        caption: { type: 'string' },
        groups: {
          type: 'array',
          description: 'Dùng cho kind=counting_groups (các nhóm đồ vật/con vật để đếm hoặc viết phép tính)',
          items: {
            type: 'object',
            properties: {
              item: {
                type: 'string',
                enum: [
                  'pencil',
                  'apple',
                  'pineapple',
                  'frog',
                  'bird',
                  'fish',
                  'flower',
                  'star',
                  'ball',
                  'carrot',
                  'candy',
                  'butterfly',
                  'duck',
                  'leaf',
                  'book',
                  'child',
                  'dot',
                ],
              },
              count: { type: 'integer' },
              label: { type: 'string' },
              color: { type: 'string' },
              motion: { type: 'string', enum: ['static', 'flying_away', 'coming'] },
            },
            required: ['item', 'count'],
          },
        },
        dividerStyle: { type: 'string', enum: ['box', 'dashed_oval', 'dashed_line', 'scene'] },
        showArrowBoxes: { type: 'boolean' },
        equationBoxes: {
          type: 'array',
          items: { type: 'string' },
          description: 'Ví dụ ["","","","",""] cho 5 ô trống phép tính hoặc ["","+","","+","","=",""]',
        },
        sequence: {
          type: 'array',
          description: 'Dùng cho kind=shape_sequence (dãy hình có quy luật và ô ?)',
          items: {
            type: 'object',
            properties: {
              shape: {
                type: 'string',
                enum: [
                  'circle',
                  'triangle',
                  'square',
                  'rectangle',
                  'cube',
                  'cuboid',
                  'sphere',
                  'cylinder',
                  'star',
                  'diamond',
                  'question',
                ],
              },
              color: { type: 'string' },
              label: { type: 'string' },
            },
            required: ['shape'],
          },
        },
        optionShapes: {
          type: 'array',
          description: 'Các hình đáp án A, B, C ngay dưới dãy quy luật',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              shape: {
                type: 'string',
                enum: [
                  'circle',
                  'triangle',
                  'square',
                  'rectangle',
                  'cube',
                  'cuboid',
                  'sphere',
                  'cylinder',
                  'star',
                  'diamond',
                  'question',
                ],
              },
              color: { type: 'string' },
            },
            required: ['label', 'shape'],
          },
        },
        galleryItems: {
          type: 'array',
          description: 'Dùng cho kind=shape_gallery (ví dụ A. Khối hộp chữ nhật, B. Khối lập phương; hoặc Hình 1, Hình 2, Hình 3)',
          items: {
            type: 'object',
            properties: {
              label: { type: 'string' },
              shape: {
                type: 'string',
                enum: [
                  'circle',
                  'triangle',
                  'square',
                  'rectangle',
                  'cube',
                  'cuboid',
                  'sphere',
                  'cylinder',
                  'star',
                  'diamond',
                  'question',
                ],
              },
              color: { type: 'string' },
            },
            required: ['label', 'shape'],
          },
        },
        gridRows: { type: 'integer' },
        gridCols: { type: 'integer' },
        gridDiagonals: { type: 'boolean' },
        pyramidRows: {
          type: 'array',
          description: 'Dùng cho kind=number_pyramid (từ đỉnh xuống đáy, ô trống để chuỗi rỗng "")',
          items: { type: 'array', items: { type: 'string' } },
        },
        leftTitle: { type: 'string' },
        rightTitle: { type: 'string' },
        leftItems: { type: 'array', items: { type: 'string' } },
        rightItems: { type: 'array', items: { type: 'string' } },
        writingRows: { type: 'integer', description: 'Số dòng ô ly 4x4 cho bài tập viết câu Tiếng Việt (thường 2-3)' },
        clockHour: { type: 'integer' },
        clockMinute: { type: 'integer' },
        geometryWidth: { type: 'integer' },
        geometryHeight: { type: 'integer' },
        geometryShapes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              type: { type: 'string', enum: ['line', 'rect', 'circle', 'polygon', 'text'] },
              x1: { type: 'number' },
              y1: { type: 'number' },
              x2: { type: 'number' },
              y2: { type: 'number' },
              x: { type: 'number' },
              y: { type: 'number' },
              width: { type: 'number' },
              height: { type: 'number' },
              cx: { type: 'number' },
              cy: { type: 'number' },
              r: { type: 'number' },
              points: { type: 'string' },
              text: { type: 'string' },
              stroke: { type: 'string' },
              fill: { type: 'string' },
              dashed: { type: 'boolean' },
            },
            required: ['type'],
          },
        },
      },
      required: ['kind'],
    },
    points: { type: 'number' },
    cognitiveLevel: {
      type: 'string',
      enum: ['nhan_biet', 'thong_hieu', 'van_dung'],
    },
    topic: { type: 'string', description: 'Chủ đề kiến thức chính của câu hỏi' },
    correctAnswer: {
      type: 'string',
      description: 'Đáp án đúng (nếu trắc nghiệm ghi chữ cái A/B/C/D; nếu tự luận ghi đáp số/ý chính)',
    },
    acceptableAnswers: {
      type: 'array',
      items: { type: 'string' },
      description: 'Các cách viết đáp án tương đương được chấp nhận cho chấm tự động',
    },
    solution: { type: 'string', description: 'Hướng dẫn giải chi tiết phù hợp học sinh tiểu học' },
    gradingGuide: { type: 'string', description: 'Hướng dẫn chấm và biểu điểm từng ý' },
    needsReview: {
      type: 'boolean',
      description: 'true nếu AI không chắc chắn do chữ mờ, hình khó đọc hoặc cần giáo viên kiểm tra lại',
    },
    reviewNote: { type: 'string', description: 'Ghi chú cụ thể lý do giáo viên cần rà soát câu này' },
    answerLines: { type: 'integer', description: 'Số dòng kẻ trống gợi ý khi in file Word (ví dụ 3-8)' },
  },
  required: ['displayNumber', 'type', 'prompt', 'points', 'cognitiveLevel', 'correctAnswer', 'solution'],
};

const SECTION_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string', description: 'Ví dụ: PHẦN I. TRẮC NGHIỆM (4,0 điểm)' },
    instructions: { type: 'string' },
    questions: {
      type: 'array',
      items: QUESTION_SCHEMA,
    },
  },
  required: ['title', 'questions'],
};

const PDF_ANALYSIS_SCHEMA = {
  type: 'object',
  properties: {
    readable: {
      type: 'boolean',
      description: 'false nếu file bị lỗi, trắng, quá mờ không thể đọc hoặc không chứa đề kiểm tra/bài tập',
    },
    unreadableReason: {
      type: 'string',
      description: 'Lý do chi tiết bằng tiếng Việt nếu readable=false',
    },
    title: { type: 'string' },
    schoolName: { type: 'string' },
    subject: { type: 'string' },
    grade: { type: 'integer' },
    textbookSet: { type: 'string' },
    semester: { type: 'string' },
    schoolYear: { type: 'string' },
    durationMinutes: { type: 'integer' },
    generalInstructions: { type: 'string' },
    hasAnswerKeyInPdf: { type: 'boolean' },
    topics: { type: 'array', items: { type: 'string' } },
    qualityNotes: { type: 'array', items: { type: 'string' } },
    sections: {
      type: 'array',
      items: SECTION_SCHEMA,
    },
  },
  required: ['readable', 'title', 'subject', 'grade', 'durationMinutes', 'sections'],
};

const VALID_VISUAL_KINDS: QuestionVisualSpec['kind'][] = [
  'counting_groups',
  'shape_sequence',
  'shape_gallery',
  'square_grid',
  'number_pyramid',
  'matching_columns',
  'handwriting_grid',
  'clock_face',
  'custom_geometry',
];

const VALID_VISUAL_ITEMS: VisualItemType[] = [
  'pencil',
  'apple',
  'pineapple',
  'frog',
  'bird',
  'fish',
  'flower',
  'star',
  'ball',
  'carrot',
  'candy',
  'butterfly',
  'duck',
  'leaf',
  'book',
  'child',
  'dot',
];

const VALID_VISUAL_SHAPES: VisualShapeType[] = [
  'circle',
  'triangle',
  'square',
  'rectangle',
  'cube',
  'cuboid',
  'sphere',
  'cylinder',
  'star',
  'diamond',
  'question',
];

function normalizeVisualSpec(raw: unknown): QuestionVisualSpec | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const v = raw as Record<string, unknown>;
  const kind = String(v.kind || '') as QuestionVisualSpec['kind'];
  if (!VALID_VISUAL_KINDS.includes(kind)) return undefined;

  const spec: QuestionVisualSpec = { kind };
  if (typeof v.caption === 'string' && v.caption.trim()) {
    spec.caption = v.caption.trim();
  }

  if (kind === 'counting_groups') {
    const groups = Array.isArray(v.groups)
      ? v.groups
          .map((gRaw) => {
            const g = gRaw as Record<string, unknown>;
            const item = String(g.item || 'dot') as VisualItemType;
            const count = Math.max(0, Math.min(20, Math.round(Number(g.count) || 0)));
            const motion: 'static' | 'flying_away' | 'coming' =
              g.motion === 'flying_away'
                ? 'flying_away'
                : g.motion === 'coming'
                  ? 'coming'
                  : 'static';
            return {
              item: VALID_VISUAL_ITEMS.includes(item) ? item : 'dot',
              count,
              label: typeof g.label === 'string' && g.label.trim() ? g.label.trim() : undefined,
              color: typeof g.color === 'string' && g.color.trim() ? g.color.trim() : undefined,
              motion,
            };
          })
          .filter((g) => g.count > 0)
      : [];
    if (groups.length === 0) return undefined;
    spec.groups = groups;
    if (
      v.dividerStyle === 'box' ||
      v.dividerStyle === 'dashed_oval' ||
      v.dividerStyle === 'dashed_line' ||
      v.dividerStyle === 'scene'
    ) {
      spec.dividerStyle = v.dividerStyle;
    }
    if (typeof v.showArrowBoxes === 'boolean') spec.showArrowBoxes = v.showArrowBoxes;
    if (Array.isArray(v.equationBoxes) && v.equationBoxes.length > 0) {
      spec.equationBoxes = v.equationBoxes.slice(0, 9).map((b) => String(b ?? ''));
    }
    return spec;
  }

  if (kind === 'shape_sequence') {
    const seq = Array.isArray(v.sequence)
      ? v.sequence.slice(0, 14).map((sRaw) => {
          const s = sRaw as Record<string, unknown>;
          const shape = String(s.shape || 'circle') as VisualShapeType;
          return {
            shape: VALID_VISUAL_SHAPES.includes(shape) ? shape : 'circle',
            color: typeof s.color === 'string' && s.color.trim() ? s.color.trim() : undefined,
            label: typeof s.label === 'string' && s.label.trim() ? s.label.trim() : undefined,
          };
        })
      : [];
    if (seq.length === 0) return undefined;
    spec.sequence = seq;
    if (Array.isArray(v.optionShapes) && v.optionShapes.length > 0) {
      spec.optionShapes = v.optionShapes.slice(0, 4).map((oRaw, idx) => {
        const o = oRaw as Record<string, unknown>;
        const shape = String(o.shape || 'circle') as VisualShapeType;
        return {
          label: String(o.label || String.fromCharCode(65 + idx)),
          shape: VALID_VISUAL_SHAPES.includes(shape) ? shape : 'circle',
          color: typeof o.color === 'string' && o.color.trim() ? o.color.trim() : undefined,
        };
      });
    }
    return spec;
  }

  if (kind === 'shape_gallery') {
    const items = Array.isArray(v.galleryItems)
      ? v.galleryItems.slice(0, 6).map((gRaw, idx) => {
          const g = gRaw as Record<string, unknown>;
          const shape = String(g.shape || 'square') as VisualShapeType;
          return {
            label: String(g.label || `Hình ${idx + 1}`),
            shape: VALID_VISUAL_SHAPES.includes(shape) ? shape : 'square',
            color: typeof g.color === 'string' && g.color.trim() ? g.color.trim() : undefined,
          };
        })
      : [];
    if (items.length === 0) return undefined;
    spec.galleryItems = items;
    return spec;
  }

  if (kind === 'square_grid') {
    spec.gridRows = Math.max(1, Math.min(5, Math.round(Number(v.gridRows) || 2)));
    spec.gridCols = Math.max(1, Math.min(5, Math.round(Number(v.gridCols) || 2)));
    spec.gridDiagonals = Boolean(v.gridDiagonals);
    return spec;
  }

  if (kind === 'number_pyramid') {
    const rows = Array.isArray(v.pyramidRows)
      ? v.pyramidRows
          .slice(0, 6)
          .filter((r) => Array.isArray(r) && r.length > 0)
          .map((r) => (r as unknown[]).slice(0, 6).map((cell) => String(cell ?? '')))
      : [];
    if (rows.length < 2) return undefined;
    spec.pyramidRows = rows;
    return spec;
  }

  if (kind === 'matching_columns') {
    const leftItems = Array.isArray(v.leftItems) ? v.leftItems.map((x) => String(x || '').trim()).filter(Boolean) : [];
    const rightItems = Array.isArray(v.rightItems) ? v.rightItems.map((x) => String(x || '').trim()).filter(Boolean) : [];
    if (leftItems.length === 0 || rightItems.length === 0) return undefined;
    spec.leftTitle = typeof v.leftTitle === 'string' && v.leftTitle.trim() ? v.leftTitle.trim() : 'Cột A';
    spec.rightTitle = typeof v.rightTitle === 'string' && v.rightTitle.trim() ? v.rightTitle.trim() : 'Cột B';
    spec.leftItems = leftItems;
    spec.rightItems = rightItems;
    return spec;
  }

  if (kind === 'handwriting_grid') {
    spec.writingRows = Math.max(1, Math.min(6, Math.round(Number(v.writingRows) || 3)));
    return spec;
  }

  if (kind === 'clock_face') {
    spec.clockHour = Math.max(1, Math.min(12, Math.round(Number(v.clockHour) || 7)));
    spec.clockMinute = Math.max(0, Math.min(59, Math.round(Number(v.clockMinute) || 0)));
    return spec;
  }

  if (kind === 'custom_geometry') {
    const shapes = Array.isArray(v.geometryShapes) ? v.geometryShapes : [];
    if (shapes.length === 0) return undefined;
    spec.geometryWidth = Math.max(180, Math.min(640, Number(v.geometryWidth) || 360));
    spec.geometryHeight = Math.max(100, Math.min(400, Number(v.geometryHeight) || 200));
    spec.geometryShapes = shapes.slice(0, 40) as QuestionVisualSpec['geometryShapes'];
    return spec;
  }

  return undefined;
}

function normalizeSections(rawSections: unknown[]): ExamSection[] {
  let globalOrder = 1;
  return (rawSections || []).map((secRaw, secIdx) => {
    const sec = secRaw as Record<string, unknown>;
    const rawQuestions = Array.isArray(sec.questions) ? sec.questions : [];
    const questions: ExamQuestion[] = rawQuestions.map((qRaw, qIdx) => {
      const q = qRaw as Record<string, unknown>;
      const qType = String(q.type || 'essay') as ExamQuestion['type'];
      const validTypes: ExamQuestion['type'][] = [
        'multiple_choice',
        'true_false',
        'fill_blank',
        'short_answer',
        'matching',
        'essay',
      ];
      const normalizedType = validTypes.includes(qType) ? qType : 'essay';
      const cog = String(q.cognitiveLevel || 'nhan_biet');
      const normalizedCog: ExamQuestion['cognitiveLevel'] =
        cog === 'thong_hieu' || cog === 'van_dung' ? cog : 'nhan_biet';

      const tableRaw = q.tableData as { headers?: unknown[]; rows?: unknown[][] } | undefined;
      const hasValidTable =
        tableRaw &&
        Array.isArray(tableRaw.headers) &&
        tableRaw.headers.length > 0 &&
        Array.isArray(tableRaw.rows) &&
        tableRaw.rows.length > 0;

      const optionsRaw = Array.isArray(q.options) ? q.options : [];
      const options = optionsRaw
        .map((o) => {
          const opt = o as Record<string, unknown>;
          return {
            label: String(opt.label || '').trim(),
            text: String(opt.text || '').trim(),
          };
        })
        .filter((o) => o.label || o.text);

      return {
        id: generateId(`q${secIdx + 1}_${qIdx + 1}`),
        order: globalOrder++,
        displayNumber: String(q.displayNumber || `Câu ${qIdx + 1}`),
        type: normalizedType,
        prompt: String(q.prompt || ''),
        readingPassage: q.readingPassage ? String(q.readingPassage) : undefined,
        options: options.length > 0 ? options : undefined,
        tableData: hasValidTable
          ? {
              headers: tableRaw!.headers!.map((h) => String(h ?? '')),
              rows: tableRaw!.rows!.map((row) =>
                Array.isArray(row) ? row.map((cell) => String(cell ?? '')) : []
              ),
            }
          : undefined,
        visualNote: q.visualNote ? String(q.visualNote) : undefined,
        visualSpec: normalizeVisualSpec(q.visualSpec),
        points: typeof q.points === 'number' && !Number.isNaN(q.points) ? q.points : 1,
        cognitiveLevel: normalizedCog,
        topic: q.topic ? String(q.topic) : undefined,
        correctAnswer: String(q.correctAnswer || ''),
        acceptableAnswers: Array.isArray(q.acceptableAnswers)
          ? q.acceptableAnswers.map((a) => String(a)).filter(Boolean)
          : undefined,
        solution: String(q.solution || ''),
        gradingGuide: q.gradingGuide ? String(q.gradingGuide) : undefined,
        needsReview: Boolean(q.needsReview),
        reviewNote: q.reviewNote ? String(q.reviewNote) : undefined,
        verifiedByTeacher: false,
        answerLines:
          typeof q.answerLines === 'number' && q.answerLines > 0
            ? Math.min(12, Math.max(2, Math.round(q.answerLines)))
            : normalizedType === 'essay'
              ? 5
              : 2,
      };
    });

    return {
      id: generateId(`sec${secIdx + 1}`),
      title: String(sec.title || `PHẦN ${secIdx + 1}`),
      instructions: sec.instructions ? String(sec.instructions) : undefined,
      questions,
    };
  });
}

export async function analyzePdfExam(
  buffer: Buffer,
  mimeType: string,
  fileName: string
): Promise<{
  readable: boolean;
  unreadableReason?: string;
  exam?: ExamDocument;
}> {
  const ai = getAiClient();
  const base64 = buffer.toString('base64');
  const contentType = mimeType === 'application/pdf' ? 'document' : 'image';

  const systemInstruction = `Bạn là chuyên gia số hóa và thẩm định đề kiểm tra Tiểu học Việt Nam (Chương trình GDPT 2018).
NHIỆM VỤ: Đọc CHÍNH XÁC 100% nội dung từ file PDF/hình ảnh đề kiểm tra được tải lên để TÁI TẠO ĐỀ GỐC.

QUY TẮC TUYỆT ĐỐI VỀ ĐỘ CHÍNH XÁC:
1. KHÔNG BAO GIỜ tự bịa câu hỏi, tự bịa số liệu hoặc tự sáng tác nội dung nếu file bị trắng, bị lỗi, quá mờ hoặc không phải đề kiểm tra/bài tập. Nếu không đọc được, BẮT BUỘC đặt "readable": false và ghi rõ lý do bằng tiếng Việt trong "unreadableReason".
2. ĐÂY LÀ CHẾ ĐỘ SAO CHÉP NGUYÊN BẢN (KHÔNG PHẢI SÁNG TẠO):
   - Giữ nguyên từng từ, từng câu hỏi, từng con số, phép tính và ký hiệu toán học (×, ÷, ², ³, °, phân số dạng a/b).
   - Giữ nguyên thứ tự câu hỏi, cách chia phần (Phần I, Phần II...), hướng dẫn làm bài và số điểm từng câu.
    - Nếu có bảng biểu, trích xuất đầy đủ vào "tableData".
   - LỆNH VẼ HÌNH NHƯ MẪU (BẮT BUỘC): Bất kỳ câu nào trong PDF có hình vẽ, tranh đếm đồ vật/con vật (bút chì, quả táo, quả dứa, con ếch, chim, cá, hoa, bạn nhỏ...), nhận biết hình khối (khối lập phương, khối hộp chữ nhật, hình vuông, hình chữ nhật, hình tam giác, hình tròn), dãy hình theo quy luật có dấu ?, lưới đếm hình vuông/tam giác, tháp số cộng dồn, khung nối cột A – cột B, dòng kẻ ô ly 4x4 để viết câu Tiếng Việt, đồng hồ xem giờ hoặc hình học đo đạc:
     * PHẢI mô tả ngắn gọn vào "visualNote" VÀ BẮT BUỘC điền đầy đủ cấu trúc "visualSpec" với đúng số lượng đồ vật, đúng hình dạng, đúng màu sắc, đúng số trong tháp số, đúng ô trống phép tính (equationBoxes), đúng nội dung cột nối A-B hoặc đúng số dòng ô ly như bản mẫu trong PDF để hệ thống vẽ lại hình sắc nét y như đề gốc!
   - Nếu đề gốc có sẵn đáp án, giữ nguyên đáp án gốc; nếu đề gốc chưa có đáp án, hãy tính toán/giải cẩn thận để điền gợi ý vào "correctAnswer" và "solution", đồng thời kiểm tra lại phép tính Toán và chính tả Tiếng Việt.
3. ĐÁNH DẤU CÂU CHƯA CHẮC CHẮN: Nếu bất kỳ câu nào có chữ bị mờ, nét scan mất góc, hình ảnh phức tạp hoặc thiếu điểm số rõ ràng, BẮT BUỘC đặt "needsReview": true và giải thích cụ thể trong "reviewNote" để giáo viên kiểm tra.
4. PHÂN TÍCH MA TRẬN: Xác định chính xác môn học, lớp (1-5), bộ sách giáo khoa (nếu nhận biết được, mặc định "Kết nối tri thức với cuộc sống" nếu không ghi rõ), học kỳ, thời gian làm bài, chủ đề kiến thức và mức độ nhận thức (nhan_biet, thong_hieu, van_dung) của từng câu.`;

  try {
    const interaction = await runInteractionWithFallback((model, generationConfig) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: [
          {
            type: contentType,
            mime_type: mimeType,
            data: base64,
          },
          {
            type: 'text',
            text: `Hãy đọc và trích xuất nguyên văn đề kiểm tra từ tài liệu "${fileName}" theo đúng cấu trúc JSON yêu cầu. Tuyệt đối không thay đổi đề gốc và không bịa đặt nếu không đọc được.`,
          },
        ],
        ...(generationConfig ? { generation_config: generationConfig } : {}),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PDF_ANALYSIS_SCHEMA,
        },
        store: false,
      })
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return {
        readable: false,
        unreadableReason: 'AI không nhận được dữ liệu văn bản từ tài liệu này. Vui lòng kiểm tra lại file PDF.',
      };
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    if (parsed.readable === false) {
      return {
        readable: false,
        unreadableReason:
          String(parsed.unreadableReason || '') ||
          'File PDF bị mờ, trắng hoặc không chứa nội dung đề kiểm tra có thể nhận diện.',
      };
    }

    const sections = normalizeSections(Array.isArray(parsed.sections) ? parsed.sections : []);
    const totalQuestions = sections.reduce((sum, s) => sum + s.questions.length, 0);
    if (totalQuestions === 0) {
      return {
        readable: false,
        unreadableReason:
          'Không tìm thấy câu hỏi nào trong tài liệu PDF. Vui lòng kiểm tra lại file hoặc tải lên bản rõ nét hơn.',
      };
    }

    const subject = String(parsed.subject || 'Toán').trim();
    const gradeNum = Math.min(5, Math.max(1, Number(parsed.grade) || 4));
    const textbookSet = String(parsed.textbookSet || 'Kết nối tri thức với cuộc sống').trim();
    const semester = String(parsed.semester || 'Học kỳ 1').trim();
    const durationMinutes = Math.max(10, Math.min(120, Number(parsed.durationMinutes) || 40));
    const existingTopics = Array.isArray(parsed.topics)
      ? parsed.topics.map((t) => String(t)).filter(Boolean)
      : [];

    const { matrix, totalPoints } = computeMatrixFromExam(sections, {
      subject,
      grade: gradeNum,
      textbookSet,
      semester,
      durationMinutes,
      existingTopics,
    });

    const now = new Date().toISOString();
    const exam: ExamDocument = {
      id: generateId('exam'),
      title: String(parsed.title || `Đề kiểm tra ${subject} lớp ${gradeNum}`),
      examCode: 'Đề gốc từ PDF',
      mode: 'uploaded_pdf',
      schoolName: String(parsed.schoolName || 'Trường Tiểu học ...'),
      subject,
      grade: gradeNum,
      textbookSet,
      semester,
      schoolYear: String(parsed.schoolYear || '2026 - 2027'),
      durationMinutes,
      totalPoints,
      generalInstructions: parsed.generalInstructions ? String(parsed.generalInstructions) : undefined,
      sections,
      matrix,
      approvedByTeacher: false,
      hasAnswerKey: Boolean(parsed.hasAnswerKeyInPdf) || sections.some((s) => s.questions.some((q) => Boolean(q.correctAnswer))),
      hasGradingGuide: sections.some((s) => s.questions.some((q) => Boolean(q.gradingGuide))),
      createdAt: now,
      updatedAt: now,
      sourceFileName: fileName,
      qualityNotes: Array.isArray(parsed.qualityNotes)
        ? parsed.qualityNotes.map((n) => String(n)).filter(Boolean)
        : [],
    };

    return { readable: true, exam };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}

const GENERATED_EXAM_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    generalInstructions: { type: 'string' },
    qualityNotes: {
      type: 'array',
      items: { type: 'string' },
      description: 'Tóm tắt kết quả tự kiểm tra phép tính Toán / chính tả Tiếng Việt và mức độ bám sát chương trình',
    },
    sections: {
      type: 'array',
      items: SECTION_SCHEMA,
    },
  },
  required: ['title', 'sections', 'qualityNotes'],
};

export async function generateNewExamVariant(
  sourceExam: ExamDocument,
  params: GenerateExamParams,
  variantNumber: number,
  priorVariantSummaries: string[]
): Promise<ExamDocument> {
  const ai = getAiClient();

  const difficultyLabels: Record<GenerateExamParams['difficultyMode'], string> = {
    equivalent: 'TƯƠNG ĐƯƠNG độ khó đề mẫu (giữ đúng tỷ lệ Nhận biết / Thông hiểu / Vận dụng)',
    advanced: 'NÂNG CAO NHẸ (tăng độ sâu tư duy ở các câu Vận dụng nhưng vẫn nằm trong chương trình Tiểu học)',
    foundational: 'CỦNG CỐ CƠ BẢN (chú trọng nắm chắc kiến thức nền tảng, phù hợp học sinh cần ôn tập)',
  };

  const compactSource = {
    title: sourceExam.title,
    subject: sourceExam.subject,
    grade: sourceExam.grade,
    durationMinutes: sourceExam.durationMinutes,
    totalPoints: sourceExam.totalPoints,
    matrix: sourceExam.matrix,
    sections: sourceExam.sections.map((s) => ({
      title: s.title,
      instructions: s.instructions,
      questions: s.questions.map((q) => ({
        displayNumber: q.displayNumber,
        type: q.type,
        points: q.points,
        cognitiveLevel: q.cognitiveLevel,
        topic: q.topic,
        promptPreview: q.prompt.slice(0, 260),
        hasOptions: Boolean(q.options?.length),
        hasTable: Boolean(q.tableData),
        hasVisual: Boolean(q.visualNote || q.visualSpec),
        visualKind: q.visualSpec?.kind,
        visualNote: q.visualNote,
        visualSpecSample: q.visualSpec,
      })),
    })),
  };

  const examCode =
    params.variantCount > 1 ? `Mã đề ${String(variantNumber).padStart(2, '0')}` : 'Đề mới 01';

  const systemInstruction = `Bạn là giáo viên cốt cán và chuyên gia biên soạn đề kiểm tra Tiểu học Việt Nam theo Chương trình GDPT 2018.
NHIỆM VỤ: Tạo ${examCode} MỚI dựa trên ma trận và cấu trúc đề mẫu được cung cấp.

NGUYÊN TẮC BẮT BUỘC:
1. ${params.keepStructure ? 'GIỮ NGUYÊN CẤU TRÚC đề mẫu: đúng số phần, đúng số lượng câu hỏi, đúng loại câu hỏi, đúng thang điểm từng câu và tổng điểm, đúng tỷ lệ mức độ nhận thức (Nhận biết / Thông hiểu / Vận dụng).' : 'Tối ưu cấu trúc rõ ràng, cân đối tổng điểm 10,0 điểm phù hợp chương trình học.'}
2. THAY ĐỔI HOÀN TOÀN nội dung câu hỏi, ngữ liệu, số liệu và tình huống so với đề mẫu (tuyệt đối KHÔNG sao chép nguyên văn câu hỏi từ đề mẫu).
3. ${priorVariantSummaries.length > 0 ? `Đây là ${examCode} trong bộ ${params.variantCount} mã đề. KHÔNG trùng lặp câu hỏi/số liệu với các mã đề đã tạo trước đó, nhưng PHẢI đảm bảo độ khó tương đương.` : 'Đảm bảo câu hỏi tự nhiên, trong sáng, gần gũi với học sinh tiểu học.'}
4. LỆNH VẼ HÌNH TƯƠNG TỰ (RẤT QUAN TRỌNG):
   - Với MỌI câu hỏi mà đề mẫu có "hasVisual: true" (hoặc câu hỏi mới có liên quan đến tranh đếm, nhận diện hình khối, quy luật hình, đếm số hình vuông, tháp số, nối cột A-B, tập viết ô ly Tiếng Việt, đồng hồ, hình học), BẮT BUỘC phải vẽ hình tương tự bằng cách điền đầy đủ "visualSpec" (và mô tả ngắn trong "visualNote")!
   - Thay đổi đồ vật/con vật/số lượng/quy luật/màu sắc/số trong tháp số/nội dung cột nối sao cho MỚI HOÀN TOÀN so với đề mẫu nhưng cùng dạng bài và độ khó (ví dụ: bút chì -> quả táo/ngôi sao/bông hoa; ếch -> vịt/cá/bướm; đổi số lượng đếm; đổi quy luật dãy hình; đổi số hàng đáy tháp số; đổi nội dung nối cột A-B theo bài đọc mới; giữ khung ô ly 4x4 cho bài sắp xếp viết câu Tiếng Việt).
   - Hình vẽ trong "visualSpec" PHẢI KHỚP 100% với đề bài, các phương án A/B/C và "correctAnswer" (ví dụ: hình vẽ 5 quả táo và 4 quả táo thì phép tính đáp án phải là 5 + 4 = 9).
5. CHÍNH XÁC TUYỆT ĐỐI:
   - Môn Toán: Tự kiểm tra từng phép tính nhẩm, phép chia hết, đơn vị đo, kết quả cuối cùng phải khớp chính xác 100% với một trong các phương án A/B/C/D (nếu là trắc nghiệm) và lời giải từng bước phù hợp học sinh lớp ${params.grade}.
   - Môn Tiếng Việt: Kiểm tra kỹ chính tả, ngữ pháp, dấu câu, ngữ liệu phù hợp độ tuổi lớp ${params.grade}, đáp án rõ ràng.
   - KHÔNG tạo kiến thức vượt quá chương trình Lớp ${params.grade} - ${params.semester} - Bộ sách ${params.textbookSet}.
6. ${params.includeAnswers ? 'Cung cấp đầy đủ correctAnswer, acceptableAnswers (nếu điền khuyết/trả lời ngắn) và solution chi tiết cho mọi câu.' : 'Vẫn điền correctAnswer ngắn gọn để hệ thống hỗ trợ kiểm tra nội bộ và ghi chú trong solution.'}
7. ${params.includeGradingGuide ? 'Cung cấp hướng dẫn chấm và phân bổ điểm cụ thể (gradingGuide) cho từng câu.' : 'Ghi ngắn gọn thang điểm trong gradingGuide.'}
8. Chỉ đánh dấu needsReview: true nếu thực sự có điểm cần giáo viên kiểm tra thêm (với câu đã có visualSpec vẽ rõ ràng và tính toán chính xác, đặt needsReview: false).`;

  const userPrompt = `Hãy biên soạn ${examCode} mới với các thông số sau:
- Trường: ${params.schoolName}
- Môn học: ${params.subject}
- Khối lớp: Lớp ${params.grade}
- Bộ sách giáo khoa: ${params.textbookSet}
- Học kỳ: ${params.semester} (Năm học ${params.schoolYear})
- Thời gian làm bài: ${params.durationMinutes} phút
- Mức độ yêu cầu: ${difficultyLabels[params.difficultyMode]}
${params.customFocusNote ? `- Ghi chú thêm của giáo viên: ${params.customFocusNote}` : ''}

CẤU TRÚC & MA TRẬN ĐỀ MẪU CẦN BÁM SÁT:
${JSON.stringify(compactSource, null, 2)}

${
  priorVariantSummaries.length > 0
    ? `TÓM TẮT CÁC MÃ ĐỀ ĐÃ TẠO TRƯỚC ĐÓ (TRÁNH TRÙNG LẶP SỐ LIỆU / NGỮ LIỆU):\n${priorVariantSummaries.join('\n')}`
    : ''
}`;

  try {
    const interaction = await runInteractionWithFallback((model, generationConfig) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: userPrompt,
        ...(generationConfig ? { generation_config: generationConfig } : {}),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: GENERATED_EXAM_SCHEMA,
        },
        store: false,
      })
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      throw new Error('AI không trả về dữ liệu đề thi. Vui lòng thử lại.');
    }

    const parsed = JSON.parse(rawText) as Record<string, unknown>;
    const sections = normalizeSections(Array.isArray(parsed.sections) ? parsed.sections : []);
    if (sections.reduce((acc, s) => acc + s.questions.length, 0) === 0) {
      throw new Error('Đề thi AI sinh ra chưa có câu hỏi nào. Vui lòng thử lại.');
    }

    const { matrix, totalPoints } = computeMatrixFromExam(sections, {
      subject: params.subject,
      grade: params.grade,
      textbookSet: params.textbookSet,
      semester: params.semester,
      durationMinutes: params.durationMinutes,
    });

    const now = new Date().toISOString();
    return {
      id: generateId('exam'),
      title:
        String(parsed.title || '').trim() ||
        `Đề kiểm tra ${params.semester} - Môn ${params.subject} lớp ${params.grade} (${examCode})`,
      examCode,
      mode: 'generated',
      parentSourceId: sourceExam.id,
      schoolName: params.schoolName,
      subject: params.subject,
      grade: params.grade,
      textbookSet: params.textbookSet,
      semester: params.semester,
      schoolYear: params.schoolYear,
      durationMinutes: params.durationMinutes,
      totalPoints,
      generalInstructions: parsed.generalInstructions
        ? String(parsed.generalInstructions)
        : sourceExam.generalInstructions || 'Học sinh đọc kỹ đề và làm bài cẩn thận.',
      sections,
      matrix,
      approvedByTeacher: false,
      hasAnswerKey: params.includeAnswers,
      hasGradingGuide: params.includeGradingGuide,
      createdAt: now,
      updatedAt: now,
      qualityNotes: Array.isArray(parsed.qualityNotes)
        ? parsed.qualityNotes.map((n) => String(n)).filter(Boolean)
        : [],
    };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}

const ANSWER_KEY_SCHEMA = {
  type: 'object',
  properties: {
    qualityNotes: { type: 'array', items: { type: 'string' } },
    answers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          questionId: { type: 'string' },
          correctAnswer: { type: 'string' },
          acceptableAnswers: { type: 'array', items: { type: 'string' } },
          solution: { type: 'string' },
          gradingGuide: { type: 'string' },
          needsReview: { type: 'boolean' },
          reviewNote: { type: 'string' },
        },
        required: ['questionId', 'correctAnswer', 'solution', 'gradingGuide'],
      },
    },
  },
  required: ['answers', 'qualityNotes'],
};

export async function generateAnswerKeyForExam(exam: ExamDocument): Promise<ExamDocument> {
  const ai = getAiClient();
  const flatQuestions = exam.sections.flatMap((s) =>
    s.questions.map((q) => ({
      questionId: q.id,
      displayNumber: q.displayNumber,
      type: q.type,
      prompt: q.prompt,
      readingPassage: q.readingPassage,
      options: q.options,
      tableData: q.tableData,
      visualNote: q.visualNote,
      visualSpec: q.visualSpec,
      points: q.points,
    }))
  );

  const systemInstruction = `Bạn là giáo viên tiểu học dày dạn kinh nghiệm thẩm định đáp án và hướng dẫn chấm cho môn ${exam.subject} lớp ${exam.grade}.
NHIỆM VỤ: Tạo và kiểm chứng đáp án, lời giải chi tiết và biểu điểm chấm cho từng câu hỏi trong đề.
YÊU CẦU:
- Môn Toán: Tự kiểm tra cẩn thận từng bước tính toán, đáp số, đơn vị đo. Nếu đề bài có lỗi số liệu hoặc đáp án trắc nghiệm không khớp, đặt needsReview: true và ghi rõ trong reviewNote.
- Môn Tiếng Việt: Kiểm tra chính tả, ngữ pháp, đưa ra đáp án rõ ràng, mạch lạc phù hợp học sinh lớp ${exam.grade}.
- Ghi biểu điểm chi tiết (gradingGuide) cộng lại khớp chính xác với số điểm (points) của từng câu.`;

  try {
    const interaction = await runInteractionWithFallback((model, generationConfig) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: `Hãy tạo và kiểm chứng đáp án + hướng dẫn chấm cho toàn bộ các câu hỏi sau của đề "${exam.title}":\n${JSON.stringify(flatQuestions, null, 2)}`,
        ...(generationConfig ? { generation_config: generationConfig } : {}),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ANSWER_KEY_SCHEMA,
        },
        store: false,
      })
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) throw new Error('Không nhận được kết quả tạo đáp án từ AI.');

    const parsed = JSON.parse(rawText) as {
      qualityNotes?: string[];
      answers?: Array<{
        questionId: string;
        correctAnswer: string;
        acceptableAnswers?: string[];
        solution: string;
        gradingGuide: string;
        needsReview?: boolean;
        reviewNote?: string;
      }>;
    };

    const byId = new Map((parsed.answers || []).map((a) => [a.questionId, a]));

    const updatedSections = exam.sections.map((sec) => ({
      ...sec,
      questions: sec.questions.map((q) => {
        const match = byId.get(q.id);
        if (!match) return q;
        return {
          ...q,
          correctAnswer: match.correctAnswer,
          acceptableAnswers: match.acceptableAnswers?.length ? match.acceptableAnswers : q.acceptableAnswers,
          solution: match.solution,
          gradingGuide: match.gradingGuide,
          needsReview: Boolean(match.needsReview) || q.needsReview,
          reviewNote: match.reviewNote || q.reviewNote,
        };
      }),
    }));

    return {
      ...exam,
      sections: updatedSections,
      hasAnswerKey: true,
      hasGradingGuide: true,
      qualityNotes: parsed.qualityNotes?.length ? parsed.qualityNotes : exam.qualityNotes,
      updatedAt: new Date().toISOString(),
    };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}

const ESSAY_GRADE_SCHEMA = {
  type: 'object',
  properties: {
    suggestedPoints: { type: 'number' },
    feedback: {
      type: 'string',
      description: 'Nhận xét nhẹ nhàng, khích lệ và chỉ rõ chỗ cần sửa cho học sinh tiểu học',
    },
    isFullyCorrect: { type: 'boolean' },
  },
  required: ['suggestedPoints', 'feedback', 'isFullyCorrect'],
};

export async function aiAssistGradeEssay(
  question: ExamQuestion,
  studentAnswer: string,
  subject: string,
  grade: number
): Promise<{ suggestedPoints: number; feedback: string; isFullyCorrect: boolean }> {
  const ai = getAiClient();

  const systemInstruction = `Bạn là trợ lý chấm bài tự luận Tiểu học (Môn ${subject}, Lớp ${grade}).
Hãy đối chiếu bài làm của học sinh với đáp án và biểu điểm đã được giáo viên phê duyệt.
- Chấm điểm công bằng, tối đa ${question.points} điểm (có thể lẻ 0.25 hoặc 0.5 điểm).
- Nếu học sinh bỏ trống hoặc trả lời không liên quan, cho 0 điểm và nhắc nhở nhẹ nhàng.
- Nhận xét bằng tiếng Việt thân thiện, khích lệ, giúp học sinh hiểu mình đúng ở đâu và cần sửa gì.`;

  try {
    const interaction = await runInteractionWithFallback((model, generationConfig) =>
      ai.interactions.create({
        model,
        system_instruction: systemInstruction,
        input: `Đề bài (${question.points} điểm): ${question.prompt}
Đáp án chuẩn: ${question.correctAnswer}
Lời giải mẫu: ${question.solution}
Hướng dẫn chấm: ${question.gradingGuide || 'Chấm theo mức độ đúng của lời giải và đáp số.'}

BÀI LÀM CỦA HỌC SINH:
${studentAnswer || '(Học sinh chưa làm câu này)'}`,
        ...(generationConfig ? { generation_config: generationConfig } : {}),
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: ESSAY_GRADE_SCHEMA,
        },
        store: false,
      })
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) throw new Error('AI không trả về gợi ý chấm bài.');

    const parsed = JSON.parse(rawText) as {
      suggestedPoints: number;
      feedback: string;
      isFullyCorrect: boolean;
    };
    const clamped = Math.max(
      0,
      Math.min(question.points, Math.round((Number(parsed.suggestedPoints) || 0) * 4) / 4)
    );
    return {
      suggestedPoints: clamped,
      feedback: String(parsed.feedback || ''),
      isFullyCorrect: Boolean(parsed.isFullyCorrect),
    };
  } catch (err) {
    throw new Error(formatGeminiError(err));
  }
}
