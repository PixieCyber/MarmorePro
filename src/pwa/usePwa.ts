import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const jaInstalado = (): boolean => window.matchMedia?.('(display-mode: standalone)').matches === true;

/** Estado do aplicativo instalável: se há internet, se pode instalar e a função que instala. */
export function usePwa() {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [convite, setConvite] = useState<BeforeInstallPromptEvent | null>(null);
  const [instalado, setInstalado] = useState(jaInstalado);

  useEffect(() => {
    const ligou = () => setOnline(true);
    const caiu = () => setOnline(false);
    const antes = (e: Event) => {
      e.preventDefault(); // guarda o convite para mostrar o botão na hora certa
      setConvite(e as BeforeInstallPromptEvent);
    };
    const depois = () => {
      setConvite(null);
      setInstalado(true);
    };
    window.addEventListener('online', ligou);
    window.addEventListener('offline', caiu);
    window.addEventListener('beforeinstallprompt', antes);
    window.addEventListener('appinstalled', depois);
    return () => {
      window.removeEventListener('online', ligou);
      window.removeEventListener('offline', caiu);
      window.removeEventListener('beforeinstallprompt', antes);
      window.removeEventListener('appinstalled', depois);
    };
  }, []);

  const instalar = useCallback(async () => {
    if (!convite) return;
    await convite.prompt();
    const { outcome } = await convite.userChoice;
    if (outcome === 'accepted') setInstalado(true);
    setConvite(null);
  }, [convite]);

  return { online, podeInstalar: convite !== null && !instalado, instalar };
}
