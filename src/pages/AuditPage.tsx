import React, { useState, useEffect } from 'react';
import { ShieldCheck } from 'lucide-react';
import { api } from '../services/api';
import { AuditLog } from '../types';


export const AuditPage: React.FC = () => {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        setLoading(true);
        const data = await api.getAuditLogs({ limit: 100 });
        setLogs(data.items);
      } catch (err) {
        console.error('Erro ao buscar logs de auditoria:', err);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-white p-5 rounded-xl border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 tracking-tight">
              Trilha de Auditoria & Segurança Operacional
            </h2>
            <p className="text-xs text-slate-500">
              Registro imutável de todas as criações, alterações de preços, exclusões e acessos ao sistema
            </p>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/80 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500">Carregando logs de auditoria...</div>
        ) : logs.length === 0 ? (
          <div className="p-12 text-center text-xs text-slate-500">Nenhum evento registrado ainda.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-50/75 text-slate-600 font-semibold border-b border-slate-200">
                  <th className="py-3 px-4">Data / Hora</th>
                  <th className="py-3 px-4">Usuário</th>
                  <th className="py-3 px-4">Ação Realizada</th>
                  <th className="py-3 px-4">Entidade</th>
                  <th className="py-3 px-4">IP / Origem</th>
                  <th className="py-3 px-4">Detalhes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-700">
                {logs.map((log) => {
                  const isCreate = log.action === 'CREATE';
                  const isDelete = log.action === 'DELETE';
                  const isUpdate = log.action.includes('UPDATE') || log.action === 'STATUS_CHANGE';
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/60">
                      <td className="py-3 px-4 font-mono text-slate-600">
                        {log.created_at.replace('T', ' ').substring(0, 19)}
                      </td>
                      <td className="py-3 px-4 font-medium text-slate-900">
                        {log.user_name || 'Sistema'}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                          isCreate ? 'bg-emerald-50 text-emerald-700' :
                          isDelete ? 'bg-rose-50 text-rose-700' :
                          isUpdate ? 'bg-blue-50 text-blue-700' : 'bg-slate-100 text-slate-700'
                        }`}>
                          {log.action}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-700">
                        {log.entity_type} {log.entity_id ? `(#${log.entity_id.substring(0, 8)})` : ''}
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-500">
                        {log.ip_address || '127.0.0.1'}
                      </td>
                      <td className="py-3 px-4 text-slate-500 max-w-xs truncate font-mono text-[11px]">
                        {log.changes ? JSON.stringify(log.changes) : '-'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
