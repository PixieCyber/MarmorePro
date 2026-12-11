export function formatCurrency(value: number | undefined | null): string {
  if (value === undefined || value === null || isNaN(value)) {
    return 'R$ 0,00';
  }
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }).format(value);
}

export function formatArea(m2: number | undefined | null): string {
  if (m2 === undefined || m2 === null || isNaN(m2)) {
    return '0,0000 m²';
  }
  return `${m2.toLocaleString('pt-BR', { minimumFractionDigits: 4, maximumFractionDigits: 4 })} m²`;
}

export function formatLength(cm: number | undefined | null): string {
  if (cm === undefined || cm === null || isNaN(cm)) {
    return '0 cm';
  }
  return `${cm.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} cm`;
}

export function formatDate(dateString: string | undefined | null): string {
  if (!dateString) return '-';
  try {
    const parts = dateString.split('T')[0].split('-');
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
    return new Date(dateString).toLocaleDateString('pt-BR');
  } catch {
    return dateString;
  }
}

export function getQuoteStatusBadge(status: string) {
  switch (status) {
    case 'APROVADO':
      return {
        label: 'Aprovado',
        bg: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
        dot: 'bg-emerald-500'
      };
    case 'EM_ANALISE':
      return {
        label: 'Em Análise',
        bg: 'bg-amber-50 text-amber-700 border border-amber-200',
        dot: 'bg-amber-500'
      };
    case 'ENVIADO':
      return {
        label: 'Enviado',
        bg: 'bg-blue-50 text-blue-700 border border-blue-200',
        dot: 'bg-blue-500'
      };
    case 'RASCUNHO':
      return {
        label: 'Rascunho',
        bg: 'bg-slate-100 text-slate-700 border border-slate-200',
        dot: 'bg-slate-400'
      };
    case 'RECUSADO':
      return {
        label: 'Recusado',
        bg: 'bg-rose-50 text-rose-700 border border-rose-200',
        dot: 'bg-rose-500'
      };
    case 'EXPIRADO':
      return {
        label: 'Expirado',
        bg: 'bg-orange-50 text-orange-700 border border-orange-200',
        dot: 'bg-orange-400'
      };
    case 'CANCELADO':
      return {
        label: 'Cancelado',
        bg: 'bg-zinc-100 text-zinc-600 border border-zinc-200',
        dot: 'bg-zinc-400'
      };
    case 'CONCLUIDO':
      return {
        label: 'Concluído',
        bg: 'bg-teal-50 text-teal-700 border border-teal-200',
        dot: 'bg-teal-500'
      };
    default:
      return {
        label: status,
        bg: 'bg-slate-100 text-slate-700 border border-slate-200',
        dot: 'bg-slate-400'
      };
  }
}

/** Data local (AAAA-MM-DD) com deslocamento em dias. Não usa UTC, para não "virar o dia" à noite no Brasil. */
export const localDateIso = (offsetDays = 0): string => {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Extrai a mensagem de qualquer valor capturado em um catch (evita `catch (e: any)`). */
export const errorMessage = (err: unknown, fallback = 'Ocorreu um erro inesperado.'): string =>
  err instanceof Error && err.message ? err.message : fallback;

interface AddressParts {
  address?: string;
  number?: string;
  complement?: string;
  neighborhood?: string;
  city?: string;
  state?: string;
  zip_code?: string;
}

/** Endereço em uma linha: "Rua A, 10, apto 2 - Centro - Cidade/UF - CEP 00000-000". Vazio se não houver nada. */
export function formatCustomerAddress(c?: AddressParts | null): string {
  if (!c) return '';
  const rua = [c.address, c.number, c.complement].map((v) => v?.trim()).filter(Boolean).join(', ');
  const cidade = c.city?.trim() ? `${c.city.trim()}${c.state?.trim() ? '/' + c.state.trim() : ''}` : '';
  const cep = c.zip_code?.trim() ? `CEP ${c.zip_code.trim()}` : '';
  return [rua, c.neighborhood?.trim(), cidade, cep].filter(Boolean).join(' - ');
}
