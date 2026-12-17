import { useEffect, useState } from 'react';
import type { QuestionVisualSpec } from '../types';
import { buildVisualSvgString } from '../utils/visualSvg';

interface ExamVisualRendererProps {
  visualSpec?: QuestionVisualSpec;
  visualNote?: string;
  compact?: boolean;
}

export function ExamVisualRenderer({
  visualSpec,
  visualNote,
  compact = false,
}: ExamVisualRendererProps) {
  const [svgDataUrl, setSvgDataUrl] = useState<string | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    if (!visualSpec) {
      setSvgDataUrl(null);
      setDims(null);
      return;
    }
    const built = buildVisualSvgString(visualSpec);
    const blob = new Blob([built.svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    setSvgDataUrl(url);
    setDims({ width: built.width, height: built.height });
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [visualSpec]);

  if (!visualSpec && !visualNote) return null;

  return (
    <div className={compact ? 'my-2' : 'my-3'}>
      {svgDataUrl && dims ? (
        <figure className="inline-block max-w-full rounded-xl border border-slate-200 bg-white p-2.5 sm:p-3">
          <img
            src={svgDataUrl}
            alt={visualSpec?.caption || visualNote || 'Hình minh họa câu hỏi'}
            width={dims.width}
            height={dims.height}
            referrerPolicy="no-referrer"
            className="max-w-full h-auto block mx-auto"
          />
          {visualSpec?.caption && (
            <figcaption className="mt-1.5 text-center text-xs text-slate-500">
              {visualSpec.caption}
            </figcaption>
          )}
        </figure>
      ) : visualNote ? (
        <div className="p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs sm:text-sm text-slate-700 italic">
          <span className="font-semibold not-italic text-slate-800">[Hình minh họa]: </span>
          {visualNote}
        </div>
      ) : null}
    </div>
  );
}
