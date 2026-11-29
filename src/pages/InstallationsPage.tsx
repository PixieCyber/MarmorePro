import { useUi } from '../context/UiContext';
import { useLatestRequest } from '../hooks/useLatestRequest';
import React, { useState, useEffect } from 'react';
import { Truck, Calendar, MapPin } from 'lucide-react';
import { api } from '../services/api';
import { Installation, InstallationStatus } from '../types';
import { formatDate, errorMessage } from '../utils/formatters';

export const InstallationsPage: React.FC = () => {
  const latest = useLatestRequest();
  const { toast } = useUi();
  const [installations, setInstallations] = useState<Installation[]>([]);
  const [loading, setLoading] = useState(true);

  // Status Modal
  const [statusModalItem, setStatusModalItem] = useState<Installation | null>(null);
  const [newStatus, setNewStatus] = useState<InstallationStatus>('CONCLUIDA');

  const fetchInstallations = async () => {
    const req = latest.start();
    try {
      setLoading(true);
      const res = await api.getInstallations();
      if (!latest.isCurrent(req)) return;
      setInstallations(res);
    } catch (err) {
      if (!latest.isCurrent(req)) return;
      toast('error', `Erro ao buscar instalações: ${errorMessage(err)}`);
    } finally {
      if (latest.isCurrent(req)) setLoading(false);
    }
  };

  // Carrega uma única vez ao abrir a tela.
  useEffect(() => {
    fetchInstallations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdateStatus = async () => {
    if (!statusModalItem) return;
    try {
      await api.updateInstallation(statusModalItem.id!, { status: newStatus });
      setStatusModalItem(null);
      fetchInstallations();
    } catch (err) {
      toast('error', `Erro ao atualizar instalação: ${errorMessage(err)}`);
    }
  };

  const getStatusBadge = (status: InstallationStatus) => {
    switch (status) {
      case 'CONCLUIDA':
        return { label: 'Concluída', bg: 'bg-emerald-50 text-emerald-700' };
      case 'EM_ANDAMENTO':
        return { label: 'Em Andamento', bg: 'bg-blue-50 text-blue-700' };
      case 'AGENDADA':
        return { label: 'Agendada', bg: 'bg-amber-50 text-amber-700' };
      case 'CANCELADA':
        return { label: 'Cancelada', bg: 'bg-rose-50 text-rose-700' };
      default:
        return { label: status, bg: 'bg-slate-100 text-slate-700' };
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
        <h2 className="text-lg font-bold text-slate-900 tracking-tight">
          Cronograma de Instalações & Logística de Montagem
        </h2>
        <p className="text-xs text-slate-500">
          Acompanhamento das montagens no cliente, equipes designadas e datas agendadas
        </p>
      </div>

      {/* Installations Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading ? (
          <div className="col-span-full p-12 text-center text-xs text-slate-500">
            Carregando cronograma de instalações...
          </div>
        ) : installations.length === 0 ? (
          <div className="col-span-full p-12 text-center text-xs text-slate-500">
            Nenhuma instalação agendada no momento.
          </div>
        ) : (
          installations.map((inst) => {
            const badge = getStatusBadge(inst.status);
            return (
              <div 
                key={inst.id} 
                className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-mono text-xs font-bold text-slate-900">
                        {inst.quote_number}
                      </div>
                      <h3 className="text-sm font-bold text-slate-900 mt-0.5">
                        {inst.customer_name}
                      </h3>
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${badge.bg}`}>
                      {badge.label}
                    </span>
                  </div>

                  <div className="space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className="font-mono font-medium text-slate-800">
                        {formatDate(inst.scheduled_date)} {inst.scheduled_time ? `às ${inst.scheduled_time}` : ''}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Truck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{inst.responsible_team || 'Equipe Geral'}</span>
                    </div>

                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                      <span className="line-clamp-2 text-slate-700">{inst.address}</span>
                    </div>

                    {inst.notes && (
                      <div className="p-2 bg-slate-50 rounded text-[11px] text-slate-600 italic">
                        "{inst.notes}"
                      </div>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex justify-end">
                  <button
                    onClick={() => {
                      setStatusModalItem(inst);
                      setNewStatus(inst.status);
                    }}
                    className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg transition-colors cursor-pointer"
                  >
                    Alterar Situação
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Modal Change Status */}
      {statusModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">
              Alterar Status da Instalação
            </h3>
            <p className="text-xs text-slate-500">
              {statusModalItem.quote_number} - {statusModalItem.customer_name}
            </p>

            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value as InstallationStatus)}
              className="w-full p-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900"
            >
              <option value="AGENDADA">Agendada</option>
              <option value="EM_ANDAMENTO">Em Andamento / Em Transporte</option>
              <option value="CONCLUIDA">Concluída & Aprovada</option>
              <option value="CANCELADA">Cancelada</option>
            </select>

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setStatusModalItem(null)}
                className="px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-100 rounded-lg"
              >
                Cancelar
              </button>
              <button
                onClick={handleUpdateStatus}
                className="px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 rounded-lg"
              >
                Salvar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
