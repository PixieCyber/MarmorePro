const CORES = ['#a7f3d0', '#bae6fd', '#fde68a', '#fbcfe8', '#ddd6fe', '#fed7aa', '#bbf7d0', '#fecaca'];

/** Cor da peça: sempre a mesma para o mesmo tipo de peça (id), na tela e no PDF. */
export function corDaPeca(pid: string): string {
  let h = 0;
  for (const ch of pid) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CORES[h % CORES.length];
}
