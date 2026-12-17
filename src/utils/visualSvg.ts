import type { QuestionVisualSpec, VisualItemType, VisualShapeType } from '../types';

function escapeXml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeColor(color: string | undefined, fallback: string): string {
  if (!color) return fallback;
  const trimmed = color.trim();
  if (/^#[0-9a-fA-F]{3,8}$/.test(trimmed) || /^[a-zA-Z]{3,20}$/.test(trimmed)) {
    return trimmed;
  }
  return fallback;
}

function renderItemSvg(item: VisualItemType, cx: number, cy: number, colorOverride?: string): string {
  switch (item) {
    case 'pencil':
      return `<g transform="translate(${cx - 12}, ${cy - 18}) rotate(22 12 18)">
        <rect x="8" y="3" width="8" height="4" rx="1" fill="#F472B6" stroke="#334155" stroke-width="1"/>
        <rect x="8" y="7" width="8" height="2.5" fill="#CBD5E1" stroke="#334155" stroke-width="0.9"/>
        <rect x="8" y="9.5" width="8" height="19" fill="${safeColor(colorOverride, '#F59E0B')}" stroke="#334155" stroke-width="1"/>
        <polygon points="8,28.5 16,28.5 12,35" fill="#FDE68A" stroke="#334155" stroke-width="1"/>
        <polygon points="10.7,32.8 13.3,32.8 12,35" fill="#1E293B"/>
      </g>`;
    case 'pineapple':
      return `<g transform="translate(${cx}, ${cy})">
        <path d="M-3,-10 L-10,-19 L-1,-13 L0,-21 L2,-13 L10,-19 L3,-10 Z" fill="#22C55E" stroke="#14532D" stroke-width="1"/>
        <ellipse cx="0" cy="4" rx="11" ry="13" fill="${safeColor(colorOverride, '#FACC15')}" stroke="#854D0E" stroke-width="1.2"/>
        <path d="M-8,-2 L8,10 M-9,5 L6,15 M-6,-6 L9,4 M8,-2 L-8,10 M9,5 L-6,15 M6,-6 L-9,4" stroke="#B45309" stroke-width="0.8" opacity="0.7"/>
      </g>`;
    case 'frog':
      return `<g transform="translate(${cx}, ${cy})">
        <ellipse cx="-10" cy="8" rx="6" ry="4" fill="#84CC16" stroke="#365314" stroke-width="1.1"/>
        <ellipse cx="10" cy="8" rx="6" ry="4" fill="#84CC16" stroke="#365314" stroke-width="1.1"/>
        <ellipse cx="0" cy="3" rx="13" ry="10" fill="${safeColor(colorOverride, '#A3E635')}" stroke="#365314" stroke-width="1.2"/>
        <circle cx="-6" cy="-6" r="4.5" fill="#A3E635" stroke="#365314" stroke-width="1.1"/>
        <circle cx="6" cy="-6" r="4.5" fill="#A3E635" stroke="#365314" stroke-width="1.1"/>
        <circle cx="-6" cy="-6" r="2.2" fill="#FFFFFF"/>
        <circle cx="6" cy="-6" r="2.2" fill="#FFFFFF"/>
        <circle cx="-5.5" cy="-6" r="1.2" fill="#0F172A"/>
        <circle cx="6.5" cy="-6" r="1.2" fill="#0F172A"/>
        <path d="M-5,3 Q0,7 5,3" fill="none" stroke="#365314" stroke-width="1.2" stroke-linecap="round"/>
      </g>`;
    case 'bird':
      return `<g transform="translate(${cx}, ${cy})">
        <ellipse cx="0" cy="2" rx="12" ry="8.5" fill="${safeColor(colorOverride, '#F8FAFC')}" stroke="#1E293B" stroke-width="1.3"/>
        <path d="M-4,0 Q3,-10 10,-2 Q3,3 -4,0 Z" fill="#93C5FD" stroke="#1E293B" stroke-width="1.1"/>
        <circle cx="-7" cy="-2" r="5.5" fill="${safeColor(colorOverride, '#F8FAFC')}" stroke="#1E293B" stroke-width="1.3"/>
        <polygon points="-12,-3 -18,-1 -12,1" fill="#F97316" stroke="#1E293B" stroke-width="0.9"/>
        <circle cx="-8.5" cy="-3" r="1.3" fill="#0F172A"/>
        <polygon points="11,1 18,-3 16,4" fill="#CBD5E1" stroke="#1E293B" stroke-width="1"/>
      </g>`;
    case 'apple':
      return `<g transform="translate(${cx}, ${cy})">
        <path d="M0,-12 Q1,-18 6,-19" fill="none" stroke="#78350F" stroke-width="1.6" stroke-linecap="round"/>
        <ellipse cx="6" cy="-14" rx="5" ry="2.5" transform="rotate(-25 6 -14)" fill="#22C55E" stroke="#14532D" stroke-width="0.9"/>
        <path d="M0,-10 C-9,-14 -15,-3 -11,8 C-8,15 -2,15 0,12 C2,15 8,15 11,8 C15,-3 9,-14 0,-10 Z" fill="${safeColor(colorOverride, '#EF4444')}" stroke="#7F1D1D" stroke-width="1.2"/>
        <ellipse cx="-5" cy="-3" rx="2" ry="4" fill="#FCA5A5" opacity="0.6"/>
      </g>`;
    case 'flower':
      return `<g transform="translate(${cx}, ${cy})">
        <circle cx="0" cy="-9" r="6" fill="${safeColor(colorOverride, '#F472B6')}" stroke="#9D174D" stroke-width="1"/>
        <circle cx="9" cy="-2" r="6" fill="${safeColor(colorOverride, '#F472B6')}" stroke="#9D174D" stroke-width="1"/>
        <circle cx="6" cy="8" r="6" fill="${safeColor(colorOverride, '#F472B6')}" stroke="#9D174D" stroke-width="1"/>
        <circle cx="-6" cy="8" r="6" fill="${safeColor(colorOverride, '#F472B6')}" stroke="#9D174D" stroke-width="1"/>
        <circle cx="-9" cy="-2" r="6" fill="${safeColor(colorOverride, '#F472B6')}" stroke="#9D174D" stroke-width="1"/>
        <circle cx="0" cy="1" r="5" fill="#FACC15" stroke="#A16207" stroke-width="1"/>
      </g>`;
    case 'star':
      return `<polygon transform="translate(${cx}, ${cy})" points="0,-14 4,-4 14,-4 6,3 9,13 0,7 -9,13 -6,3 -14,-4 -4,-4" fill="${safeColor(colorOverride, '#FACC15')}" stroke="#A16207" stroke-width="1.2"/>`;
    case 'fish':
      return `<g transform="translate(${cx}, ${cy})">
        <polygon points="10,0 18,-8 18,8" fill="#38BDF8" stroke="#0369A1" stroke-width="1.1"/>
        <ellipse cx="-1" cy="0" rx="12" ry="8" fill="${safeColor(colorOverride, '#60A5FA')}" stroke="#1D4ED8" stroke-width="1.2"/>
        <circle cx="-6" cy="-2" r="1.8" fill="#0F172A"/>
      </g>`;
    case 'ball':
      return `<g transform="translate(${cx}, ${cy})">
        <circle cx="0" cy="0" r="12" fill="${safeColor(colorOverride, '#FFFFFF')}" stroke="#1E293B" stroke-width="1.3"/>
        <polygon points="0,-5 5,-1 3,5 -3,5 -5,-1" fill="#1E293B"/>
        <path d="M0,-5 L0,-12 M5,-1 L11,-4 M3,5 L8,9 M-3,5 L-8,9 M-5,-1 L-11,-4" stroke="#1E293B" stroke-width="1"/>
      </g>`;
    case 'carrot':
      return `<g transform="translate(${cx}, ${cy}) rotate(20)">
        <path d="M-3,-12 L-7,-19 M0,-12 L0,-20 M3,-12 L7,-19" stroke="#16A34A" stroke-width="2" stroke-linecap="round"/>
        <polygon points="-7,-11 7,-11 0,15" fill="${safeColor(colorOverride, '#F97316')}" stroke="#9A3412" stroke-width="1.2"/>
      </g>`;
    case 'candy':
      return `<g transform="translate(${cx}, ${cy})">
        <polygon points="-11,0 -17,-6 -17,6" fill="#F472B6" stroke="#9D174D" stroke-width="1"/>
        <polygon points="11,0 17,-6 17,6" fill="#F472B6" stroke="#9D174D" stroke-width="1"/>
        <ellipse cx="0" cy="0" rx="11" ry="8" fill="${safeColor(colorOverride, '#FB7185')}" stroke="#9D174D" stroke-width="1.2"/>
        <path d="M-5,-7 L-2,7 M2,-7 L5,7" stroke="#FFFFFF" stroke-width="1.5"/>
      </g>`;
    case 'butterfly':
      return `<g transform="translate(${cx}, ${cy})">
        <ellipse cx="-8" cy="-4" rx="7" ry="6" fill="${safeColor(colorOverride, '#C084FC')}" stroke="#6B21A8" stroke-width="1"/>
        <ellipse cx="8" cy="-4" rx="7" ry="6" fill="${safeColor(colorOverride, '#C084FC')}" stroke="#6B21A8" stroke-width="1"/>
        <ellipse cx="-6" cy="5" rx="5" ry="4.5" fill="#F472B6" stroke="#9D174D" stroke-width="1"/>
        <ellipse cx="6" cy="5" rx="5" ry="4.5" fill="#F472B6" stroke="#9D174D" stroke-width="1"/>
        <rect x="-1.5" y="-8" width="3" height="17" rx="1.5" fill="#1E293B"/>
      </g>`;
    case 'duck':
      return `<g transform="translate(${cx}, ${cy})">
        <ellipse cx="1" cy="5" rx="11" ry="7" fill="${safeColor(colorOverride, '#FDE047')}" stroke="#A16207" stroke-width="1.2"/>
        <circle cx="-6" cy="-5" r="6" fill="${safeColor(colorOverride, '#FDE047')}" stroke="#A16207" stroke-width="1.2"/>
        <polygon points="-12,-5 -17,-3 -12,-1" fill="#F97316" stroke="#9A3412" stroke-width="0.9"/>
        <circle cx="-7.5" cy="-6" r="1.2" fill="#0F172A"/>
      </g>`;
    case 'leaf':
      return `<g transform="translate(${cx}, ${cy})">
        <path d="M-11,8 C-10,-8 2,-14 12,-11 C11,4 1,12 -11,8 Z" fill="${safeColor(colorOverride, '#4ADE80')}" stroke="#166534" stroke-width="1.2"/>
        <path d="M-12,10 L8,-8" stroke="#166534" stroke-width="1.2" stroke-linecap="round"/>
      </g>`;
    case 'book':
      return `<g transform="translate(${cx}, ${cy})">
        <rect x="-11" y="-12" width="22" height="24" rx="2" fill="${safeColor(colorOverride, '#3B82F6')}" stroke="#1E3A8A" stroke-width="1.2"/>
        <rect x="-7" y="-12" width="2" height="24" fill="#93C5FD"/>
        <rect x="-2" y="-7" width="9" height="5" rx="1" fill="#FFFFFF"/>
      </g>`;
    case 'child':
      return `<g transform="translate(${cx}, ${cy})">
        <circle cx="0" cy="-10" r="6" fill="#FDE68A" stroke="#78350F" stroke-width="1.1"/>
        <path d="M-5,-13 Q0,-19 5,-13" fill="#1E293B"/>
        <rect x="-6" y="-3" width="12" height="11" rx="3" fill="${safeColor(colorOverride, '#EF4444')}" stroke="#7F1D1D" stroke-width="1"/>
        <path d="M-6,0 L-11,5 M6,0 L11,5 M-3,8 L-5,15 M3,8 L5,15" stroke="#1E293B" stroke-width="1.6" stroke-linecap="round"/>
      </g>`;
    case 'dot':
    default:
      return `<circle cx="${cx}" cy="${cy}" r="9" fill="${safeColor(colorOverride, '#3B82F6')}" stroke="#1D4ED8" stroke-width="1.3"/>`;
  }
}

function renderShapeSvg(
  shape: VisualShapeType,
  cx: number,
  cy: number,
  size: number,
  color?: string
): string {
  const half = size / 2;
  const fill = safeColor(color, '#FFFFFF');
  const stroke = '#1E293B';

  switch (shape) {
    case 'circle':
      return `<circle cx="${cx}" cy="${cy}" r="${half - 2}" fill="${safeColor(color, '#F9A8D4')}" stroke="${stroke}" stroke-width="1.6"/>`;
    case 'triangle':
      return `<polygon points="${cx},${cy - half + 2} ${cx - half + 2},${cy + half - 2} ${cx + half - 2},${cy + half - 2}" fill="${safeColor(color, '#22C55E')}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>`;
    case 'square':
      return `<rect x="${cx - half + 3}" y="${cy - half + 3}" width="${size - 6}" height="${size - 6}" fill="${safeColor(color, '#A855F7')}" stroke="${stroke}" stroke-width="1.6"/>`;
    case 'rectangle':
      return `<rect x="${cx - half - 8}" y="${cy - half + 8}" width="${size + 16}" height="${size - 16}" fill="${safeColor(color, '#FFFFFF')}" stroke="#2563EB" stroke-width="2"/>`;
    case 'cube': {
      const s = size * 0.64;
      const d = size * 0.24;
      const x = cx - s / 2 - d / 2;
      const y = cy - s / 2 + d / 2;
      const c = safeColor(color, '#22D3EE');
      return `<g>
        <polygon points="${x},${y} ${x + d},${y - d} ${x + s + d},${y - d} ${x + s},${y}" fill="${c}" opacity="0.75" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/>
        <polygon points="${x + s},${y} ${x + s + d},${y - d} ${x + s + d},${y + s - d} ${x + s},${y + s}" fill="${c}" opacity="0.95" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/>
        <rect x="${x}" y="${y}" width="${s}" height="${s}" fill="${c}" stroke="${stroke}" stroke-width="1.5"/>
      </g>`;
    }
    case 'cuboid': {
      const w = size * 1.15;
      const h = size * 0.56;
      const d = size * 0.24;
      const x = cx - w / 2 - d / 2;
      const y = cy - h / 2 + d / 2;
      const c = safeColor(color, '#F8FAFC');
      return `<g>
        <polygon points="${x},${y} ${x + d},${y - d} ${x + w + d},${y - d} ${x + w},${y}" fill="${c}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>
        <polygon points="${x + w},${y} ${x + w + d},${y - d} ${x + w + d},${y + h - d} ${x + w},${y + h}" fill="${c}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" stroke="${stroke}" stroke-width="1.6"/>
      </g>`;
    }
    case 'sphere':
      return `<g>
        <circle cx="${cx}" cy="${cy}" r="${half - 2}" fill="${safeColor(color, '#93C5FD')}" stroke="${stroke}" stroke-width="1.6"/>
        <ellipse cx="${cx}" cy="${cy}" rx="${half - 2}" ry="${(half - 2) * 0.35}" fill="none" stroke="${stroke}" stroke-width="1" stroke-dasharray="3 3"/>
      </g>`;
    case 'cylinder': {
      const rx = half * 0.72;
      const ry = half * 0.26;
      const topY = cy - half + 8;
      const botY = cy + half - 8;
      const c = safeColor(color, '#FDE047');
      return `<g>
        <path d="M${cx - rx},${topY} L${cx - rx},${botY} A${rx},${ry} 0 0,0 ${cx + rx},${botY} L${cx + rx},${topY}" fill="${c}" stroke="${stroke}" stroke-width="1.5"/>
        <ellipse cx="${cx}" cy="${topY}" rx="${rx}" ry="${ry}" fill="${c}" stroke="${stroke}" stroke-width="1.5"/>
      </g>`;
    }
    case 'star':
      return renderItemSvg('star', cx, cy, color);
    case 'diamond':
      return `<polygon points="${cx},${cy - half + 2} ${cx + half - 2},${cy} ${cx},${cy + half - 2} ${cx - half + 2},${cy}" fill="${safeColor(color, '#FB923C')}" stroke="${stroke}" stroke-width="1.6"/>`;
    case 'question':
      return `<g>
        <rect x="${cx - half + 2}" y="${cy - half + 2}" width="${size - 4}" height="${size - 4}" rx="4" fill="#FEF08A" stroke="#1E293B" stroke-width="1.5"/>
        <text x="${cx}" y="${cy + 7}" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="22" font-weight="800" fill="#1D4ED8">?</text>
      </g>`;
    default:
      return `<rect x="${cx - half + 4}" y="${cy - half + 4}" width="${size - 8}" height="${size - 8}" fill="${fill}" stroke="${stroke}" stroke-width="1.5"/>`;
  }
}

function renderEquationBoxes(boxes: string[], centerX: number, y: number): string {
  const boxSize = 38;
  const totalW = boxes.length * boxSize;
  const startX = centerX - totalW / 2;
  return boxes
    .map((val, i) => {
      const x = startX + i * boxSize;
      return `<g>
        <rect x="${x}" y="${y}" width="${boxSize}" height="${boxSize}" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.4"/>
        ${
          val
            ? `<text x="${x + boxSize / 2}" y="${y + 25}" text-anchor="middle" font-family="Times New Roman, serif" font-size="20" font-weight="700" fill="#0F172A">${escapeXml(val)}</text>`
            : ''
        }
      </g>`;
    })
    .join('');
}

export function buildVisualSvgString(spec: QuestionVisualSpec): {
  svg: string;
  width: number;
  height: number;
} {
  let width = 560;
  let height = 180;
  let inner = '';

  switch (spec.kind) {
    case 'counting_groups': {
      const groups = spec.groups && spec.groups.length > 0 ? spec.groups : [{ item: 'star' as VisualItemType, count: 5 }];
      const dividerStyle = spec.dividerStyle || 'box';
      const hasEq = Array.isArray(spec.equationBoxes) && spec.equationBoxes.length > 0;
      const hasArrows = Boolean(spec.showArrowBoxes);

      if (dividerStyle === 'dashed_oval' && groups.length === 2) {
        width = 560;
        height = hasEq ? 215 : 165;
        const ovalCx = 185;
        const ovalCy = 82;
        inner += `<ellipse cx="${ovalCx}" cy="${ovalCy}" rx="158" ry="68" fill="#F8FAFC" stroke="#334155" stroke-width="2" stroke-dasharray="4 4"/>`;
        inner += `<line x1="${ovalCx}" y1="14" x2="${ovalCx}" y2="150" stroke="#334155" stroke-width="1.6" stroke-dasharray="3 3"/>`;

        groups.forEach((g, gi) => {
          const count = Math.max(1, Math.min(12, Math.round(g.count || 1)));
          const cols = count <= 3 ? count : Math.ceil(count / 2);
          const rows = Math.ceil(count / cols);
          const areaLeft = gi === 0 ? ovalCx - 132 : ovalCx + 16;
          const areaW = 116;
          for (let i = 0; i < count; i++) {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const x = areaLeft + ((c + 0.5) * areaW) / cols;
            const y = ovalCy - ((rows - 1) * 22) + r * 44;
            inner += renderItemSvg(g.item, x, y, g.color);
          }
        });

        if (hasEq) {
          inner += renderEquationBoxes(spec.equationBoxes!, 452, 64);
          height = 170;
        }
      } else {
        const groupCount = groups.length;
        const boxW = groupCount === 1 ? 260 : groupCount === 2 ? 210 : 168;
        const gap = dividerStyle === 'dashed_line' ? 0 : 20;
        const totalBoxesW = groupCount * boxW + (groupCount - 1) * gap;
        width = Math.max(540, totalBoxesW + 40);
        const boxH = 122;
        const startX = (width - totalBoxesW) / 2;
        const topY = 14;
        height = topY + boxH + (hasArrows ? 66 : 16) + (hasEq ? 58 : 0);

        if (dividerStyle === 'dashed_line') {
          inner += `<rect x="${startX}" y="${topY}" width="${totalBoxesW}" height="${boxH}" rx="10" fill="#F8FAFC" stroke="#64748B" stroke-width="2"/>`;
        } else if (dividerStyle === 'scene') {
          inner += `<rect x="${startX}" y="${topY}" width="${totalBoxesW}" height="${boxH}" rx="12" fill="#ECFCCB" stroke="#84CC16" stroke-width="1.6"/>`;
          inner += `<rect x="${startX}" y="${topY}" width="${totalBoxesW}" height="32" rx="12" fill="#E0F2FE"/>`;
        }

        groups.forEach((g, gi) => {
          const gx = startX + gi * (boxW + gap);
          if (dividerStyle === 'box') {
            inner += `<rect x="${gx}" y="${topY}" width="${boxW}" height="${boxH}" rx="4" fill="#FFFFFF" stroke="#334155" stroke-width="1.5"/>`;
          } else if (dividerStyle === 'dashed_line' && gi > 0) {
            inner += `<line x1="${gx}" y1="${topY + 8}" x2="${gx}" y2="${topY + boxH - 8}" stroke="#475569" stroke-width="1.8" stroke-dasharray="4 4"/>`;
          }

          const count = Math.max(1, Math.min(12, Math.round(g.count || 1)));
          const cols = count <= 4 ? count : Math.ceil(count / 2);
          const rows = Math.ceil(count / cols);
          for (let i = 0; i < count; i++) {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const cx = gx + 16 + ((c + 0.5) * (boxW - 32)) / cols;
            const cy = topY + (rows === 1 ? boxH / 2 : 36 + r * 50);
            inner += renderItemSvg(g.item, cx, cy, g.color);
          }

          if (g.label) {
            inner += `<text x="${gx + boxW / 2}" y="${topY + boxH - 6}" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="11" fill="#475569">${escapeXml(g.label)}</text>`;
          }

          if (hasArrows) {
            const midX = gx + boxW / 2;
            const arrowTop = topY + boxH;
            inner += `<line x1="${midX}" y1="${arrowTop}" x2="${midX}" y2="${arrowTop + 18}" stroke="#0F172A" stroke-width="2"/>`;
            inner += `<polygon points="${midX - 5},${arrowTop + 14} ${midX + 5},${arrowTop + 14} ${midX},${arrowTop + 22}" fill="#0F172A"/>`;
            inner += `<rect x="${midX - 18}" y="${arrowTop + 24}" width="36" height="34" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.5"/>`;
          }
        });

        if (hasEq) {
          const eqY = topY + boxH + (hasArrows ? 68 : 16);
          inner += renderEquationBoxes(spec.equationBoxes!, width / 2, eqY);
        }
      }
      break;
    }

    case 'shape_sequence': {
      const seq = spec.sequence && spec.sequence.length > 0 ? spec.sequence : [];
      const optShapes = spec.optionShapes || [];
      const cellW = 54;
      const stripW = Math.max(300, seq.length * cellW + 16);
      width = Math.max(540, stripW + 32);
      const startX = (width - stripW) / 2;
      const stripY = 14;
      const stripH = 68;
      height = optShapes.length > 0 ? 175 : 102;

      inner += `<rect x="${startX}" y="${stripY}" width="${stripW}" height="${stripH}" rx="10" fill="#FFFFFF" stroke="#334155" stroke-width="1.6"/>`;
      seq.forEach((item, idx) => {
        const cx = startX + 8 + idx * cellW + cellW / 2;
        const cy = stripY + stripH / 2;
        if (idx > 0) {
          inner += `<line x1="${startX + 8 + idx * cellW}" y1="${stripY}" x2="${startX + 8 + idx * cellW}" y2="${stripY + stripH}" stroke="#E2E8F0" stroke-width="1"/>`;
        }
        inner += renderShapeSvg(item.shape, cx, cy, 40, item.color);
      });

      if (optShapes.length > 0) {
        const optY = 128;
        const spacing = width / (optShapes.length + 1);
        optShapes.forEach((opt, idx) => {
          const ox = spacing * (idx + 1);
          inner += `<text x="${ox - 34}" y="${optY + 6}" font-family="Times New Roman, serif" font-size="16" font-weight="700" fill="#0F172A">${escapeXml(opt.label)}.</text>`;
          inner += renderShapeSvg(opt.shape, ox + 6, optY, 42, opt.color);
        });
      }
      break;
    }

    case 'shape_gallery': {
      const items = spec.galleryItems && spec.galleryItems.length > 0 ? spec.galleryItems : [];
      width = 540;
      height = 138;
      const spacing = width / Math.max(1, items.length);
      items.forEach((item, idx) => {
        const cx = spacing * idx + spacing / 2;
        inner += `<text x="${cx}" y="22" text-anchor="middle" font-family="Times New Roman, serif" font-size="15" font-weight="700" fill="#0F172A">${escapeXml(item.label)}</text>`;
        inner += renderShapeSvg(item.shape, cx, 78, 66, item.color);
      });
      break;
    }

    case 'square_grid': {
      const rows = Math.max(1, Math.min(5, spec.gridRows || 2));
      const cols = Math.max(1, Math.min(5, spec.gridCols || 2));
      const cell = 52;
      const gridW = cols * cell;
      const gridH = rows * cell;
      width = Math.max(320, gridW + 80);
      height = gridH + 36;
      const sx = (width - gridW) / 2;
      const sy = 18;
      inner += `<rect x="${sx}" y="${sy}" width="${gridW}" height="${gridH}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.8"/>`;
      for (let r = 1; r < rows; r++) {
        inner += `<line x1="${sx}" y1="${sy + r * cell}" x2="${sx + gridW}" y2="${sy + r * cell}" stroke="#0F172A" stroke-width="1.6"/>`;
      }
      for (let c = 1; c < cols; c++) {
        inner += `<line x1="${sx + c * cell}" y1="${sy}" x2="${sx + c * cell}" y2="${sy + gridH}" stroke="#0F172A" stroke-width="1.6"/>`;
      }
      if (spec.gridDiagonals) {
        inner += `<line x1="${sx}" y1="${sy}" x2="${sx + gridW}" y2="${sy + gridH}" stroke="#0F172A" stroke-width="1.4"/>`;
        inner += `<line x1="${sx + gridW}" y1="${sy}" x2="${sx}" y2="${sy + gridH}" stroke="#0F172A" stroke-width="1.4"/>`;
      }
      break;
    }

    case 'number_pyramid': {
      const rows =
        spec.pyramidRows && spec.pyramidRows.length > 0
          ? spec.pyramidRows
          : [[''], ['', ''], ['2', '2', ''], ['1', '1', '1', '1']];
      const cellW = 58;
      const cellH = 36;
      const maxCols = Math.max(...rows.map((r) => r.length));
      width = Math.max(360, maxCols * cellW + 60);
      height = rows.length * cellH + 32;
      rows.forEach((row, rIdx) => {
        const rowW = row.length * cellW;
        const startX = (width - rowW) / 2;
        const y = 16 + rIdx * cellH;
        row.forEach((val, cIdx) => {
          const x = startX + cIdx * cellW;
          inner += `<rect x="${x}" y="${y}" width="${cellW}" height="${cellH}" fill="#FFFFFF" stroke="#0F172A" stroke-width="1.5"/>`;
          if (val !== undefined && val !== null && String(val).trim() !== '') {
            inner += `<text x="${x + cellW / 2}" y="${y + 24}" text-anchor="middle" font-family="Times New Roman, serif" font-size="18" font-weight="700" fill="#0F172A">${escapeXml(String(val))}</text>`;
          }
        });
      });
      break;
    }

    case 'matching_columns': {
      const left = spec.leftItems || [];
      const right = spec.rightItems || [];
      const count = Math.max(left.length, right.length, 2);
      width = 540;
      const rowH = 44;
      height = 44 + count * rowH + 12;
      inner += `<text x="125" y="26" text-anchor="middle" font-family="Times New Roman, serif" font-size="16" font-weight="700" fill="#0F172A">${escapeXml(spec.leftTitle || 'A')}</text>`;
      inner += `<text x="415" y="26" text-anchor="middle" font-family="Times New Roman, serif" font-size="16" font-weight="700" fill="#0F172A">${escapeXml(spec.rightTitle || 'B')}</text>`;
      for (let i = 0; i < count; i++) {
        const y = 40 + i * rowH;
        if (left[i] !== undefined) {
          inner += `<rect x="30" y="${y}" width="190" height="34" rx="4" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.4"/>`;
          inner += `<text x="125" y="${y + 22}" text-anchor="middle" font-family="Times New Roman, serif" font-size="15" fill="#0F172A">${escapeXml(left[i])}</text>`;
        }
        if (right[i] !== undefined) {
          inner += `<rect x="310" y="${y}" width="205" height="34" rx="4" fill="#FFFFFF" stroke="#1E293B" stroke-width="1.4"/>`;
          inner += `<text x="412" y="${y + 22}" text-anchor="middle" font-family="Times New Roman, serif" font-size="15" fill="#0F172A">${escapeXml(right[i])}</text>`;
        }
      }
      break;
    }

    case 'handwriting_grid': {
      const writingRows = Math.max(1, Math.min(4, spec.writingRows || 2));
      const cols = 16;
      const sub = 8; // 4 small squares per big square -> 32px big cell
      const big = sub * 4;
      const gridW = cols * big;
      const gridH = writingRows * big;
      width = gridW + 24;
      height = gridH + 24;
      const sx = 12;
      const sy = 12;

      inner += `<rect x="${sx}" y="${sy}" width="${gridW}" height="${gridH}" fill="#FFFFFF" stroke="#334155" stroke-width="1.4"/>`;
      // Dotted sub-grid
      for (let y = sub; y < gridH; y += sub) {
        const isMajor = y % big === 0;
        inner += `<line x1="${sx}" y1="${sy + y}" x2="${sx + gridW}" y2="${sy + y}" stroke="${isMajor ? '#334155' : '#94A3B8'}" stroke-width="${isMajor ? '1.3' : '0.7'}" ${isMajor ? '' : 'stroke-dasharray="2 2"'}/>`;
      }
      for (let x = sub; x < gridW; x += sub) {
        const isMajor = x % big === 0;
        inner += `<line x1="${sx + x}" y1="${sy}" x2="${sx + x}" y2="${sy + gridH}" stroke="${isMajor ? '#64748B' : '#CBD5E1'}" stroke-width="${isMajor ? '1' : '0.6'}" ${isMajor ? '' : 'stroke-dasharray="2 2"'}/>`;
      }
      break;
    }

    case 'clock_face': {
      width = 220;
      height = 170;
      const cx = 110;
      const cy = 85;
      const r = 66;
      const hour = Number(spec.clockHour ?? 9) % 12;
      const minute = Number(spec.clockMinute ?? 0) % 60;
      inner += `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#FFFFFF" stroke="#1E293B" stroke-width="2.5"/>`;
      for (let h = 1; h <= 12; h++) {
        const ang = ((h * 30 - 90) * Math.PI) / 180;
        const tx = cx + Math.cos(ang) * (r - 15);
        const ty = cy + Math.sin(ang) * (r - 15) + 5;
        inner += `<text x="${tx}" y="${ty}" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-size="13" font-weight="700" fill="#0F172A">${h}</text>`;
      }
      const hourAng = (((hour + minute / 60) * 30 - 90) * Math.PI) / 180;
      const minAng = ((minute * 6 - 90) * Math.PI) / 180;
      inner += `<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(hourAng) * 34}" y2="${cy + Math.sin(hourAng) * 34}" stroke="#1E293B" stroke-width="4" stroke-linecap="round"/>`;
      inner += `<line x1="${cx}" y1="${cy}" x2="${cx + Math.cos(minAng) * 48}" y2="${cy + Math.sin(minAng) * 48}" stroke="#2563EB" stroke-width="2.5" stroke-linecap="round"/>`;
      inner += `<circle cx="${cx}" cy="${cy}" r="4" fill="#1E293B"/>`;
      break;
    }

    case 'custom_geometry': {
      width = Math.max(200, Math.min(640, spec.geometryWidth || 420));
      height = Math.max(100, Math.min(360, spec.geometryHeight || 180));
      const shapes = spec.geometryShapes || [];
      for (const s of shapes) {
        const stroke = safeColor(s.stroke, '#1E293B');
        const fill = safeColor(s.fill, 'none');
        const dash = s.dashed ? ' stroke-dasharray="4 4"' : '';
        if (s.type === 'line') {
          inner += `<line x1="${Number(s.x1) || 0}" y1="${Number(s.y1) || 0}" x2="${Number(s.x2) || 0}" y2="${Number(s.y2) || 0}" stroke="${stroke}" stroke-width="2"${dash}/>`;
        } else if (s.type === 'rect') {
          inner += `<rect x="${Number(s.x) || 0}" y="${Number(s.y) || 0}" width="${Number(s.width) || 40}" height="${Number(s.height) || 40}" fill="${fill}" stroke="${stroke}" stroke-width="1.8"${dash}/>`;
        } else if (s.type === 'circle') {
          inner += `<circle cx="${Number(s.cx) || 50}" cy="${Number(s.cy) || 50}" r="${Number(s.r) || 25}" fill="${fill}" stroke="${stroke}" stroke-width="1.8"${dash}/>`;
        } else if (s.type === 'polygon' && s.points) {
          const cleanPts = s.points.replace(/[^0-9.,\s-]/g, '');
          inner += `<polygon points="${cleanPts}" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"${dash}/>`;
        } else if (s.type === 'text' && s.text) {
          inner += `<text x="${Number(s.x) || 20}" y="${Number(s.y) || 20}" font-family="Times New Roman, serif" font-size="15" font-weight="700" fill="${stroke}">${escapeXml(s.text)}</text>`;
        }
      }
      break;
    }
  }

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
    <rect width="100%" height="100%" fill="#FFFFFF"/>
    ${inner}
  </svg>`;

  return { svg, width, height };
}

export async function renderVisualToPngBuffer(
  spec: QuestionVisualSpec
): Promise<{ data: Uint8Array; width: number; height: number } | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') return null;
  const { svg, width, height } = buildVisualSvgString(spec);
  const scale = 2; // Crisp retina output in Word .docx

  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = (e) => reject(e);
      image.src = url;
    });

    const canvas = document.createElement('canvas');
    canvas.width = width * scale;
    canvas.height = height * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);

    const pngBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob((b) => resolve(b), 'image/png')
    );
    if (!pngBlob) return null;
    const arrayBuffer = await pngBlob.arrayBuffer();

    // Scale width cleanly to fit A4 Word content width (max 480px)
    const maxWordWidth = 470;
    const displayScale = width > maxWordWidth ? maxWordWidth / width : 1;
    return {
      data: new Uint8Array(arrayBuffer),
      width: Math.round(width * displayScale),
      height: Math.round(height * displayScale),
    };
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
