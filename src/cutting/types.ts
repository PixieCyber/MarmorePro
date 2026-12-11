/** Medidas internas sempre em milímetros inteiros. */
export interface Piece {
  id: string;
  label: string;
  width: number;
  height: number;
  qty: number;
  rotate: boolean;
  /** Lados com acabamento (polimento/meia-esquadria). 'top'/'bottom' medem a largura; 'left'/'right' medem a altura. */
  edges?: Edge[];
  /** Recortes na peça: cuba, cooktop etc. */
  cutouts?: Cutout[];
}

export type Edge = 'top' | 'bottom' | 'left' | 'right';
export type CutoutKind = 'cuba' | 'cooktop' | 'outro';
export interface Cutout {
  kind: CutoutKind;
  qty: number;
}

export interface SheetSize {
  width: number;
  height: number;
}

/** Sentido do veio da pedra em relação à chapa: ao longo da largura, da altura, ou sem veio. */
export type Grain = 'horizontal' | 'vertical' | 'none';

/** Chapa de estoque limitada: sobra, chapa quebrada ou chapa avulsa de outro tamanho. */
export interface StockSheet {
  id: string;
  /** Id da sobra no estoque permanente (quando veio de lá). */
  stockId?: string;
  label: string;
  width: number;
  height: number;
  qty: number;
  grain: Grain;
}

export interface Item {
  pid: string;
  label: string;
  w: number;
  h: number;
  rotate: boolean;
  n: number;
  of: number;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Placed {
  pid: string;
  label: string;
  n: number;
  of: number;
  x: number;
  y: number;
  w: number;
  h: number;
  rotated: boolean;
}

export interface PlanSheet {
  index: number;
  /** Medidas desta chapa (mm); podem ser diferentes entre as chapas do plano. */
  width: number;
  height: number;
  label: string;
  grain: Grain;
  /** true quando é uma sobra/chapa de estoque, false quando é chapa inteira nova. */
  fromStock: boolean;
  /** Id da StockSheet (sobra) usada nesta chapa; vazio para chapa inteira. */
  sourceId?: string;
  placed: Placed[];
  offcuts: Rect[];
  usedArea: number;
  utilization: number;
}

export type AlgorithmId = 'auto' | 'area' | 'ladoCurto' | 'ladoLongo';

export interface OptimizeInput {
  /** Chapa inteira (quantidade ilimitada). */
  sheet: SheetSize;
  /** Sentido do veio da chapa inteira. Padrão: 'horizontal'. */
  grain?: Grain;
  /** Sobras e chapas quebradas disponíveis; são usadas antes de abrir chapa inteira. */
  extraSheets?: StockSheet[];
  pieces: Piece[];
  kerf?: number;
  trim?: number;
  algorithm?: AlgorithmId;
}

export interface OptimizeResult {
  algorithm: AlgorithmId;
  sheets: PlanSheet[];
  unplaced: Item[];
  pieceArea: number;
  sheetArea: number;
  sheetCount: number;
  utilization: number;
  error?: string;
}
