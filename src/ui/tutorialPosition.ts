export interface TutorialRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface TutorialViewport {
  width: number;
  height: number;
}

export interface TutorialBubbleSize {
  width: number;
  height: number;
}

export type TutorialPlacement = 'above' | 'below' | 'left' | 'right' | 'center';

export interface TutorialBubbleLayout {
  left: number;
  top: number;
  width: number;
  maxHeight: number;
  arrowClass: '' | 'arrow-top' | 'arrow-bottom';
  arrowLeft: number;
  placement: TutorialPlacement;
}

interface CalculateOptions {
  targetRect: TutorialRect;
  viewport: TutorialViewport;
  bubbleSize: TutorialBubbleSize;
  avoidRect?: TutorialRect | null;
  padding?: number;
  gap?: number;
  preferredWidth?: number;
}

interface Candidate {
  left: number;
  top: number;
  placement: TutorialPlacement;
  arrowClass: TutorialBubbleLayout['arrowClass'];
}

const MIN_BUBBLE_WIDTH = 280;
const DEFAULT_BUBBLE_WIDTH = 380;

export function rectsOverlap(a: TutorialRect, b: TutorialRect): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

function overlapArea(a: TutorialRect, b: TutorialRect): number {
  const width = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
  const height = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
  return width * height;
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.max(min, Math.min(value, max));
}

function toRect(left: number, top: number, width: number, height: number): TutorialRect {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

export function calculateTutorialBubbleLayout(options: CalculateOptions): TutorialBubbleLayout {
  const padding = options.padding ?? 12;
  const gap = options.gap ?? 12;
  const preferredWidth = options.preferredWidth ?? DEFAULT_BUBBLE_WIDTH;
  const availableWidth = Math.max(0, options.viewport.width - padding * 2);
  const width = Math.min(preferredWidth, Math.max(Math.min(MIN_BUBBLE_WIDTH, availableWidth), availableWidth));
  const maxHeight = Math.max(180, options.viewport.height - padding * 2);
  const height = Math.min(Math.max(1, options.bubbleSize.height), maxHeight);
  const anchor = options.avoidRect ?? options.targetRect;
  const avoid = options.avoidRect ?? options.targetRect;

  const centeredLeft = (rect: TutorialRect) => clamp(
    rect.left + rect.width / 2 - width / 2,
    padding,
    options.viewport.width - width - padding,
  );
  const centeredTop = (rect: TutorialRect) => clamp(
    rect.top + rect.height / 2 - height / 2,
    padding,
    options.viewport.height - height - padding,
  );

  const rawCandidates: Candidate[] = [
    {
      left: centeredLeft(anchor),
      top: anchor.top - height - gap,
      placement: 'above',
      arrowClass: 'arrow-bottom',
    },
    {
      left: centeredLeft(anchor),
      top: anchor.bottom + gap,
      placement: 'below',
      arrowClass: 'arrow-top',
    },
    {
      left: anchor.right + gap,
      top: centeredTop(anchor),
      placement: 'right',
      arrowClass: '',
    },
    {
      left: anchor.left - width - gap,
      top: centeredTop(anchor),
      placement: 'left',
      arrowClass: '',
    },
    {
      left: centeredLeft(options.targetRect),
      top: centeredTop(options.targetRect),
      placement: 'center',
      arrowClass: '',
    },
  ];

  const candidates: Candidate[] = rawCandidates.map(candidate => ({
    ...candidate,
    left: clamp(candidate.left, padding, options.viewport.width - width - padding),
    top: clamp(candidate.top, padding, options.viewport.height - height - padding),
  }));

  const ranked = candidates
    .map(candidate => {
      const rect = toRect(candidate.left, candidate.top, width, height);
      const overflow =
        Math.max(0, padding - rect.left) +
        Math.max(0, rect.right - (options.viewport.width - padding)) +
        Math.max(0, padding - rect.top) +
        Math.max(0, rect.bottom - (options.viewport.height - padding));
      const overlap = overlapArea(rect, avoid);
      const distancePenalty = candidate.placement === 'center' ? 1 : 0;
      return { candidate, overflow, overlap, distancePenalty };
    })
    .sort((a, b) =>
      a.overflow - b.overflow ||
      a.overlap - b.overlap ||
      a.distancePenalty - b.distancePenalty,
    );

  const best = ranked[0]!.candidate;
  const anchorCenterX = anchor.left + anchor.width / 2;
  const arrowLeft = clamp(anchorCenterX - best.left, 18, width - 18);

  return {
    left: Math.round(best.left),
    top: Math.round(best.top),
    width: Math.round(width),
    maxHeight: Math.round(maxHeight),
    arrowClass: best.arrowClass,
    arrowLeft: Math.round(arrowLeft),
    placement: best.placement,
  };
}
