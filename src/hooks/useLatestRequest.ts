import { useCallback, useEffect, useRef } from 'react';

/**
 * Evita "corrida de requisições": se o usuário muda o filtro/busca enquanto uma chamada anterior
 * ainda está em andamento, a resposta antiga (que pode chegar depois) é ignorada.
 * Respostas que chegam depois de a tela ser fechada também são ignoradas.
 *
 *   const latest = useLatestRequest();
 *   const id = latest.start();
 *   const data = await api.algo();
 *   if (!latest.isCurrent(id)) return;   // resposta obsoleta ou componente desmontado
 */
export function useLatestRequest() {
  const counter = useRef(0);
  const mounted = useRef(false);

  useEffect(() => {
    // O React em modo estrito monta → desmonta → monta de novo; por isso o valor é refeito a cada montagem.
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const start = useCallback(() => ++counter.current, []);
  const isCurrent = useCallback((id: number) => mounted.current && id === counter.current, []);
  return { start, isCurrent };
}
