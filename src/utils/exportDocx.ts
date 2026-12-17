import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  ImageRun,
  Packer,
  PageBreak,
  PageNumber,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx';
import type { ExamDocument, ExamQuestion } from '../types';
import { formatPoints, removeVietnameseTones } from './api';
import { renderVisualToPngBuffer } from './visualSvg';

export type DocxExportMode = 'exam_only' | 'answers_only' | 'separate_files' | 'combined';

export interface DocxExportOptions {
  mode: DocxExportMode;
  fontSizePt: 13 | 14;
}

const FONT_NAME = 'Times New Roman';

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: '334155',
};

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: 'FFFFFF',
};

function makeRun(
  text: string,
  sizeHalfPt: number,
  opts?: { bold?: boolean; italics?: boolean; color?: string }
): TextRun {
  return new TextRun({
    text,
    font: FONT_NAME,
    size: sizeHalfPt,
    bold: opts?.bold,
    italics: opts?.italics,
    color: opts?.color || '0F172A',
  });
}

function makeMultilineParagraphs(
  text: string,
  sizeHalfPt: number,
  opts?: { bold?: boolean; italics?: boolean; indentLeft?: number; spacingAfter?: number }
): Paragraph[] {
  const lines = (text || '').split(/\r?\n/);
  return lines.map(
    (line, idx) =>
      new Paragraph({
        spacing: { after: idx === lines.length - 1 ? opts?.spacingAfter ?? 80 : 40, line: 276 },
        indent: opts?.indentLeft ? { left: opts.indentLeft } : undefined,
        children: [makeRun(line, sizeHalfPt, { bold: opts?.bold, italics: opts?.italics })],
      })
  );
}

function buildExamHeaderTable(exam: ExamDocument, sizeHalfPt: number): Table {
  const smallSize = sizeHalfPt - 2;
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 46, type: WidthType.PERCENTAGE },
            borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [makeRun((exam.schoolName || 'TRƯỜNG TIỂU HỌC ...').toUpperCase(), smallSize, { bold: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [makeRun(`Lớp: ${exam.grade}.....`, smallSize)],
              }),
              new Paragraph({
                alignment: AlignmentType.LEFT,
                spacing: { before: 80, after: 40 },
                children: [makeRun('Họ và tên: ...............................................', smallSize)],
              }),
            ],
          }),
          new TableCell({
            width: { size: 54, type: WidthType.PERCENTAGE },
            borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  makeRun(`ĐỀ KIỂM TRA ${exam.semester.toUpperCase()}`, smallSize, { bold: true }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [
                  makeRun(
                    `Môn: ${exam.subject} – Lớp ${exam.grade} (${exam.examCode})`,
                    smallSize,
                    { bold: true }
                  ),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 40 },
                children: [makeRun(`Năm học: ${exam.schoolYear}`, smallSize, { italics: true })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  makeRun(`Thời gian làm bài: ${exam.durationMinutes} phút`, smallSize, {
                    italics: true,
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function buildScoreAndFeedbackBox(sizeHalfPt: number): Table {
  const smallSize = sizeHalfPt - 2;
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 22, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 360 },
                children: [makeRun('Điểm', smallSize, { bold: true })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 78, type: WidthType.PERCENTAGE },
            verticalAlign: VerticalAlign.TOP,
            margins: { top: 80, bottom: 80, left: 120, right: 120 },
            borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
            children: [
              new Paragraph({
                spacing: { after: 100 },
                children: [makeRun('Nhận xét của giáo viên:', smallSize, { bold: true })],
              }),
              new Paragraph({
                spacing: { after: 100 },
                children: [
                  makeRun(
                    '........................................................................................................................',
                    smallSize
                  ),
                ],
              }),
              new Paragraph({
                children: [
                  makeRun(
                    '........................................................................................................................',
                    smallSize
                  ),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function buildQuestionTable(tableData: NonNullable<ExamQuestion['tableData']>, sizeHalfPt: number): Table {
  const headerRow = new TableRow({
    children: tableData.headers.map(
      (h) =>
        new TableCell({
          shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'EEF2FF' },
          margins: { top: 60, bottom: 60, left: 100, right: 100 },
          borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [makeRun(h, sizeHalfPt - 2, { bold: true })],
            }),
          ],
        })
    ),
  });

  const bodyRows = tableData.rows.map(
    (row) =>
      new TableRow({
        children: tableData.headers.map(
          (_, colIdx) =>
            new TableCell({
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
              borders: {
                top: THIN_BORDER,
                bottom: THIN_BORDER,
                left: THIN_BORDER,
                right: THIN_BORDER,
              },
              children: [
                new Paragraph({
                  children: [makeRun(row[colIdx] ?? '', sizeHalfPt - 2)],
                }),
              ],
            })
        ),
      })
  );

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [headerRow, ...bodyRows],
  });
}

async function buildExamBodyElements(exam: ExamDocument, sizeHalfPt: number): Promise<Array<Paragraph | Table>> {
  const elements: Array<Paragraph | Table> = [];

  elements.push(buildExamHeaderTable(exam, sizeHalfPt));
  elements.push(new Paragraph({ spacing: { after: 120 }, children: [] }));
  elements.push(buildScoreAndFeedbackBox(sizeHalfPt));
  elements.push(new Paragraph({ spacing: { after: 140 }, children: [] }));

  if (exam.generalInstructions) {
    elements.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [makeRun(exam.generalInstructions, sizeHalfPt - 2, { italics: true })],
      })
    );
  }

  for (const section of exam.sections) {
    elements.push(
      new Paragraph({
        spacing: { before: 160, after: 80 },
        children: [makeRun(section.title, sizeHalfPt, { bold: true })],
      })
    );
    if (section.instructions) {
      elements.push(
        new Paragraph({
          spacing: { after: 100 },
          children: [makeRun(section.instructions, sizeHalfPt - 2, { italics: true })],
        })
      );
    }

    for (const q of section.questions) {
      if (q.readingPassage) {
        elements.push(
          ...makeMultilineParagraphs(q.readingPassage, sizeHalfPt - 2, {
            italics: true,
            indentLeft: 240,
            spacingAfter: 80,
          })
        );
      }

      elements.push(
        new Paragraph({
          spacing: { before: 100, after: 60, line: 276 },
          children: [
            makeRun(`${q.displayNumber} (${formatPoints(q.points)} điểm): `, sizeHalfPt, {
              bold: true,
            }),
            makeRun(q.prompt, sizeHalfPt),
          ],
        })
      );

      let embeddedVisualImage = false;
      if (q.visualSpec) {
        const png = await renderVisualToPngBuffer(q.visualSpec);
        if (png) {
          elements.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { before: 80, after: 80 },
              children: [
                new ImageRun({
                  type: 'png',
                  data: png.data,
                  transformation: {
                    width: png.width,
                    height: png.height,
                  },
                }),
              ],
            })
          );
          embeddedVisualImage = true;
        }
      }

      if (!embeddedVisualImage && q.visualNote) {
        elements.push(
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            rows: [
              new TableRow({
                children: [
                  new TableCell({
                    shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'F8FAFC' },
                    margins: { top: 80, bottom: 80, left: 140, right: 140 },
                    borders: {
                      top: THIN_BORDER,
                      bottom: THIN_BORDER,
                      left: THIN_BORDER,
                      right: THIN_BORDER,
                    },
                    children: [
                      new Paragraph({
                        children: [
                          makeRun('[Hình minh họa / Sơ đồ]: ', sizeHalfPt - 2, { bold: true }),
                          makeRun(q.visualNote, sizeHalfPt - 2, { italics: true }),
                        ],
                      }),
                    ],
                  }),
                ],
              }),
            ],
          })
        );
        elements.push(new Paragraph({ spacing: { after: 60 }, children: [] }));
      }

      if (q.tableData && q.tableData.headers.length > 0) {
        elements.push(buildQuestionTable(q.tableData, sizeHalfPt));
        elements.push(new Paragraph({ spacing: { after: 80 }, children: [] }));
      }

      if (q.options && q.options.length > 0) {
        const shortOptions = q.options.every((o) => o.text.length <= 28) && q.options.length === 4;
        if (shortOptions) {
          elements.push(
            new Table({
              width: { size: 100, type: WidthType.PERCENTAGE },
              rows: [
                new TableRow({
                  children: [0, 1].map(
                    (idx) =>
                      new TableCell({
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
                        children: [
                          new Paragraph({
                            indent: { left: 240 },
                            spacing: { after: 40 },
                            children: [
                              makeRun(`${q.options![idx].label}. `, sizeHalfPt, { bold: true }),
                              makeRun(q.options![idx].text, sizeHalfPt),
                            ],
                          }),
                        ],
                      })
                  ),
                }),
                new TableRow({
                  children: [2, 3].map(
                    (idx) =>
                      new TableCell({
                        width: { size: 50, type: WidthType.PERCENTAGE },
                        borders: { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER },
                        children: [
                          new Paragraph({
                            indent: { left: 240 },
                            spacing: { after: 60 },
                            children: [
                              makeRun(`${q.options![idx].label}. `, sizeHalfPt, { bold: true }),
                              makeRun(q.options![idx].text, sizeHalfPt),
                            ],
                          }),
                        ],
                      })
                  ),
                }),
              ],
            })
          );
        } else {
          for (const opt of q.options) {
            elements.push(
              new Paragraph({
                indent: { left: 360 },
                spacing: { after: 40, line: 276 },
                children: [
                  makeRun(`${opt.label}. `, sizeHalfPt, { bold: true }),
                  makeRun(opt.text, sizeHalfPt),
                ],
              })
            );
          }
        }
      } else if (
        q.type === 'essay' ||
        q.type === 'short_answer' ||
        q.type === 'fill_blank' ||
        q.type === 'matching'
      ) {
        const lineCount = q.answerLines || (q.type === 'essay' ? 5 : 2);
        const dotLine =
          '......................................................................................................................................';
        for (let i = 0; i < lineCount; i++) {
          elements.push(
            new Paragraph({
              spacing: { before: 40, after: 80 },
              children: [makeRun(dotLine, sizeHalfPt - 2, { color: '64748B' })],
            })
          );
        }
      }
    }
  }

  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 240, after: 80 },
      children: [makeRun('--- HẾT ---', sizeHalfPt, { bold: true })],
    })
  );

  return elements;
}

function buildAnswerKeyElements(exam: ExamDocument, sizeHalfPt: number): Array<Paragraph | Table> {
  const elements: Array<Paragraph | Table> = [];
  const allQuestions = exam.sections.flatMap((s) => s.questions);

  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 60 },
      children: [
        makeRun('ĐÁP ÁN VÀ HƯỚNG DẪN CHẤM', sizeHalfPt + 2, { bold: true }),
      ],
    })
  );
  elements.push(
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        makeRun(
          `${exam.title} – ${exam.subject} Lớp ${exam.grade} (${exam.examCode})`,
          sizeHalfPt - 2,
          { italics: true }
        ),
      ],
    })
  );

  // Summary Table (Bảng tổng hợp đáp án)
  elements.push(
    new Paragraph({
      spacing: { before: 80, after: 80 },
      children: [makeRun('I. BẢNG TỔNG HỢP ĐÁP ÁN', sizeHalfPt, { bold: true })],
    })
  );

  const summaryTable = new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    rows: [
      new TableRow({
        children: ['Câu / Bài', 'Đáp án đúng', 'Thang điểm'].map(
          (title) =>
            new TableCell({
              shading: { type: ShadingType.CLEAR, color: 'auto', fill: 'EFF6FF' },
              margins: { top: 60, bottom: 60, left: 100, right: 100 },
              borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [makeRun(title, sizeHalfPt - 2, { bold: true })],
                }),
              ],
            })
        ),
      }),
      ...allQuestions.map(
        (q) =>
          new TableRow({
            children: [
              new TableCell({
                width: { size: 22, type: WidthType.PERCENTAGE },
                margins: { top: 60, bottom: 60, left: 100, right: 100 },
                borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [makeRun(q.displayNumber, sizeHalfPt - 2, { bold: true })],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 58, type: WidthType.PERCENTAGE },
                margins: { top: 60, bottom: 60, left: 100, right: 100 },
                borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
                children: [
                  new Paragraph({
                    children: [makeRun(q.correctAnswer || 'Xem hướng dẫn chi tiết', sizeHalfPt - 2)],
                  }),
                ],
              }),
              new TableCell({
                width: { size: 20, type: WidthType.PERCENTAGE },
                margins: { top: 60, bottom: 60, left: 100, right: 100 },
                borders: { top: THIN_BORDER, bottom: THIN_BORDER, left: THIN_BORDER, right: THIN_BORDER },
                children: [
                  new Paragraph({
                    alignment: AlignmentType.CENTER,
                    children: [makeRun(`${formatPoints(q.points)} đ`, sizeHalfPt - 2)],
                  }),
                ],
              }),
            ],
          })
      ),
    ],
  });

  elements.push(summaryTable);
  elements.push(new Paragraph({ spacing: { after: 160 }, children: [] }));

  elements.push(
    new Paragraph({
      spacing: { before: 80, after: 100 },
      children: [makeRun('II. HƯỚNG DẪN GIẢI CHI TIẾT VÀ BIỂU ĐIỂM CHẤM', sizeHalfPt, { bold: true })],
    })
  );

  for (const section of exam.sections) {
    elements.push(
      new Paragraph({
        spacing: { before: 120, after: 60 },
        children: [makeRun(section.title, sizeHalfPt, { bold: true })],
      })
    );
    for (const q of section.questions) {
      elements.push(
        new Paragraph({
          spacing: { before: 80, after: 40 },
          children: [
            makeRun(`${q.displayNumber} (${formatPoints(q.points)} điểm) – Đáp án: `, sizeHalfPt, {
              bold: true,
            }),
            makeRun(q.correctAnswer || 'Xem lời giải', sizeHalfPt, { bold: true, color: '1D4ED8' }),
          ],
        })
      );
      if (q.solution) {
        elements.push(
          ...makeMultilineParagraphs(`Lời giải: ${q.solution}`, sizeHalfPt - 2, {
            indentLeft: 240,
            spacingAfter: 40,
          })
        );
      }
      if (q.gradingGuide) {
        elements.push(
          ...makeMultilineParagraphs(`Hướng dẫn chấm: ${q.gradingGuide}`, sizeHalfPt - 2, {
            indentLeft: 240,
            italics: true,
            spacingAfter: 80,
          })
        );
      }
    }
  }

  return elements;
}

function createStyledDoc(children: Array<Paragraph | Table>, sizeHalfPt: number): Document {
  return new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 1134, // 2cm
              bottom: 1134, // 2cm
              left: 1417, // 2.5cm
              right: 1134, // 2cm
            },
          },
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.RIGHT,
                children: [
                  makeRun('Trang ', sizeHalfPt - 4, { color: '64748B' }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: FONT_NAME,
                    size: sizeHalfPt - 4,
                    color: '64748B',
                  }),
                  makeRun(' / ', sizeHalfPt - 4, { color: '64748B' }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    font: FONT_NAME,
                    size: sizeHalfPt - 4,
                    color: '64748B',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildDocxBaseFileName(exam: ExamDocument): string {
  const subjectSlug = removeVietnameseTones(exam.subject || 'MonHoc');
  const codeSlug = removeVietnameseTones(exam.examCode || 'De01');
  const datePart = (exam.createdAt || new Date().toISOString()).slice(0, 10);
  return `De_Kiem_Tra_${subjectSlug}_Lop${exam.grade}_${codeSlug}_${datePart}`;
}

export async function exportExamToDocx(
  exam: ExamDocument,
  options: DocxExportOptions
): Promise<string[]> {
  const sizeHalfPt = options.fontSizePt * 2;
  const baseName = buildDocxBaseFileName(exam);
  const exportedFiles: string[] = [];

  if (options.mode === 'exam_only') {
    const body = await buildExamBodyElements(exam, sizeHalfPt);
    const doc = createStyledDoc(body, sizeHalfPt);
    const blob = await Packer.toBlob(doc);
    const fileName = `${baseName}.docx`;
    triggerDownload(blob, fileName);
    exportedFiles.push(fileName);
  } else if (options.mode === 'answers_only') {
    const doc = createStyledDoc(buildAnswerKeyElements(exam, sizeHalfPt), sizeHalfPt);
    const blob = await Packer.toBlob(doc);
    const fileName = `${baseName}_DapAn_HuongDanCham.docx`;
    triggerDownload(blob, fileName);
    exportedFiles.push(fileName);
  } else if (options.mode === 'combined') {
    const body = await buildExamBodyElements(exam, sizeHalfPt);
    const children: Array<Paragraph | Table> = [
      ...body,
      new Paragraph({ children: [new PageBreak()] }),
      ...buildAnswerKeyElements(exam, sizeHalfPt),
    ];
    const doc = createStyledDoc(children, sizeHalfPt);
    const blob = await Packer.toBlob(doc);
    const fileName = `${baseName}_KemDapAn.docx`;
    triggerDownload(blob, fileName);
    exportedFiles.push(fileName);
  } else if (options.mode === 'separate_files') {
    const body = await buildExamBodyElements(exam, sizeHalfPt);
    const examDoc = createStyledDoc(body, sizeHalfPt);
    const examBlob = await Packer.toBlob(examDoc);
    const examFileName = `${baseName}.docx`;
    triggerDownload(examBlob, examFileName);
    exportedFiles.push(examFileName);

    // Slight pause so browser permits both downloads smoothly
    await new Promise((r) => setTimeout(r, 350));

    const ansDoc = createStyledDoc(buildAnswerKeyElements(exam, sizeHalfPt), sizeHalfPt);
    const ansBlob = await Packer.toBlob(ansDoc);
    const ansFileName = `${baseName}_DapAn_HuongDanCham.docx`;
    triggerDownload(ansBlob, ansFileName);
    exportedFiles.push(ansFileName);
  }

  return exportedFiles;
}
