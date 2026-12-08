"use client";

import { useState } from "react";
import { Trash2, Receipt, Calendar, Loader2, AlertCircle } from "lucide-react";

interface ExpenseItem {
  id: string;
  descricao: string;
  categoria: string;
  categoriaLabel: string;
  valorCentavos: number;
  valorBRL: string;
  mesAno: string;
  dataPagamento: string | null;
  criadoEm: string;
}

interface Props {
  despesas: ExpenseItem[];
  onExpenseDeleted: () => void;
}

export function ExpenseListTable({ despesas, onExpenseDeleted }: Props) {
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleConfirmDelete = async (id: string) => {
    setDeletingId(id);
    setDeleteError(null);
    try {
      const res = await fetch(`/api/despesas?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || (json && json.success === false)) {
        throw new Error(json?.error || "Não foi possível excluir a despesa.");
      }
      setConfirmingId(null);
      onExpenseDeleted();
    } catch (err: any) {
      setDeleteError(err?.message || "Erro ao excluir despesa. Tente novamente.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 bg-slate-50/75 px-6 py-4 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-slate-800">
            Registro de Despesas Mensais
          </h3>
          <p className="text-xs text-slate-500">
            Despesas operacionais, fornecedores, contas e tributos abatidos das vendas.
          </p>
        </div>
        <span className="shrink-0 text-xs font-semibold px-2.5 py-1 bg-slate-100 rounded-full text-slate-600">
          {despesas.length} {despesas.length === 1 ? "despesa" : "despesas"}
        </span>
      </div>

      {deleteError && (
        <div className="mx-4 mt-4 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{deleteError}</span>
          </div>
          <button
            type="button"
            onClick={() => setDeleteError(null)}
            className="font-bold underline hover:no-underline"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Visualização Mobile em Cards */}
      <div className="md:hidden divide-y divide-slate-100">
        {despesas.length === 0 ? (
          <div className="px-4 py-8 text-center text-slate-400 text-sm">
            Nenhuma despesa cadastrada no mês de competência selecionado.
          </div>
        ) : (
          despesas.map((item) => (
            <div key={item.id} className="p-4 space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Receipt className="h-4 w-4 text-rose-500 shrink-0" />
                    <span className="font-semibold text-sm text-slate-900 truncate">
                      {item.descricao}
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                      {item.categoriaLabel}
                    </span>
                    {item.dataPagamento && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                        <Calendar className="h-3 w-3" />
                        {item.dataPagamento}
                      </span>
                    )}
                  </div>
                </div>
                <span className="font-bold text-sm text-rose-600 font-mono shrink-0">
                  {item.valorBRL}
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                {confirmingId === item.id ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setConfirmingId(null)}
                      disabled={deletingId === item.id}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleConfirmDelete(item.id)}
                      disabled={deletingId === item.id}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                    >
                      {deletingId === item.id && <Loader2 className="h-3 w-3 animate-spin" />}
                      Confirmar
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingId(item.id)}
                    aria-label={`Excluir despesa ${item.descricao}`}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Excluir
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Tabela Desktop */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-700">
          <thead className="border-b border-slate-200 bg-slate-100/50 text-xs font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-6 py-3.5">Descrição</th>
              <th className="px-6 py-3.5">Categoria</th>
              <th className="px-6 py-3.5">Data Pagamento</th>
              <th className="px-6 py-3.5 text-right">Valor</th>
              <th className="px-6 py-3.5 text-center">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {despesas.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                  Nenhuma despesa cadastrada no mês de competência selecionado.
                </td>
              </tr>
            ) : (
              despesas.map((item) => (
                <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-2">
                    <Receipt className="h-4 w-4 text-rose-500" />
                    <span>{item.descricao}</span>
                  </td>
                  <td className="px-6 py-4">
                    <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
                      {item.categoriaLabel}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-xs text-slate-500">
                    {item.dataPagamento ? (
                      <span className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" />
                        {item.dataPagamento}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-6 py-4 text-right font-bold text-rose-600">
                    {item.valorBRL}
                  </td>
                  <td className="px-6 py-4 text-center">
                    {confirmingId === item.id ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleConfirmDelete(item.id)}
                          disabled={deletingId === item.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50"
                        >
                          {deletingId === item.id && <Loader2 className="h-3 w-3 animate-spin" />}
                          Confirmar
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmingId(null)}
                          disabled={deletingId === item.id}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                        >
                          Cancelar
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmingId(item.id)}
                        disabled={deletingId === item.id}
                        aria-label={`Excluir despesa ${item.descricao}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors disabled:opacity-50"
                        title="Excluir Despesa"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>Excluir</span>
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
