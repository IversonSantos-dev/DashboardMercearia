"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { Calendar, Eye, EyeOff, Loader2, AlertCircle, CreditCard, Banknote, Package } from "lucide-react";

interface BaixaDetalhe {
  id: string;
  codigoProduto: string;
  discriminacaoProduto: string;
  quantidadeBaixada: number;
  unitarioCentavos: number;
  unitarioBRL: string;
  totalCentavos: number;
  totalBRL: string;
  formaPagamento: string;
}

interface LancamentoDetalhe {
  id: string;
  data: string;
  valorCartaoCentavos: number;
  valorCartaoBRL: string;
  valorDinheiroCentavos: number;
  valorDinheiroBRL: string;
  totalDiarioCentavos: number;
  totalDiarioBRL: string;
  observacoes: string | null;
  criadoEm: string;
  baixas: BaixaDetalhe[];
}

interface DailyItem {
  data: string;
  totalCartaoCentavos: number;
  totalCartaoBRL: string;
  totalDinheiroCentavos: number;
  totalDinheiroBRL: string;
  totalGeralCentavos: number;
  totalGeralBRL: string;
  quantidadeLancamentos: number;
}

interface Props {
  dias: DailyItem[];
  onSelectDate?: (data: string) => void;
  initialExpandedDate?: string | null;
}

export function DailySalesTable({ dias, onSelectDate, initialExpandedDate }: Props) {
  const [expandedDate, setExpandedDate] = useState<string | null>(initialExpandedDate ?? null);
  const [detailsByDate, setDetailsByDate] = useState<Record<string, LancamentoDetalhe[]>>({});
  const [loadingByDate, setLoadingByDate] = useState<Record<string, boolean>>({});
  const [errorByDate, setErrorByDate] = useState<Record<string, string | null>>({});
  const prevDiasRef = useRef<DailyItem[]>(dias);

  useEffect(() => {
    if (initialExpandedDate) {
      setExpandedDate(initialExpandedDate);
    }
  }, [initialExpandedDate]);

  useEffect(() => {
    if (prevDiasRef.current !== dias) {
      prevDiasRef.current = dias;
      setDetailsByDate({});
      setErrorByDate({});
    }
  }, [dias]);

  const fetchDayDetails = useCallback(async (data: string) => {
    setLoadingByDate((prev) => ({ ...prev, [data]: true }));
    setErrorByDate((prev) => ({ ...prev, [data]: null }));
    try {
      const res = await fetch(`/api/financeiro/diario?data=${encodeURIComponent(data)}`);
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Falha ao carregar lançamentos do dia.");
      }
      setDetailsByDate((prev) => ({ ...prev, [data]: json.lancamentos || [] }));
    } catch (err: any) {
      setErrorByDate((prev) => ({
        ...prev,
        [data]: err?.message || "Erro ao buscar detalhes do dia.",
      }));
    } finally {
      setLoadingByDate((prev) => ({ ...prev, [data]: false }));
    }
  }, []);

  useEffect(() => {
    if (!expandedDate) return;
    if (
      detailsByDate[expandedDate] === undefined &&
      !loadingByDate[expandedDate] &&
      errorByDate[expandedDate] === undefined
    ) {
      fetchDayDetails(expandedDate);
    }
  }, [expandedDate, detailsByDate, loadingByDate, errorByDate, fetchDayDetails]);

  const toggleExpand = (data: string) => {
    const next = expandedDate === data ? null : data;
    setExpandedDate(next);
    if (onSelectDate) onSelectDate(data);
  };

  const renderExpandedDetails = (data: string) => {
    const isLoading = Boolean(loadingByDate[data]);
    const error = errorByDate[data];
    const lancamentos = detailsByDate[data];

    if (isLoading) {
      return (
        <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
          <span>Carregando lançamentos do dia...</span>
        </div>
      );
    }

    if (error) {
      return (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-800">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              fetchDayDetails(data);
            }}
            className="font-bold underline hover:no-underline shrink-0"
          >
            Tentar novamente
          </button>
        </div>
      );
    }

    if (!lancamentos || lancamentos.length === 0) {
      return (
        <p className="py-4 text-center text-xs text-slate-500">
          Nenhum lançamento detalhado encontrado para esta data.
        </p>
      );
    }

    return (
      <div className="space-y-3">
        {lancamentos.map((lanc) => (
          <div
            key={lanc.id}
            className="rounded-xl border border-slate-200 bg-white p-3.5 shadow-sm space-y-2.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                {lanc.valorCartaoCentavos > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2 py-0.5 font-semibold text-blue-700">
                    <CreditCard className="h-3.5 w-3.5" />
                    Cartão: {lanc.valorCartaoBRL}
                  </span>
                )}
                {lanc.valorDinheiroCentavos > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700">
                    <Banknote className="h-3.5 w-3.5" />
                    Dinheiro: {lanc.valorDinheiroBRL}
                  </span>
                )}
                <span className="font-bold text-slate-900">
                  Total: {lanc.totalDiarioBRL}
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-400">
                #{lanc.id.slice(0, 8)}
              </span>
            </div>

            {lanc.observacoes && (
              <p className="text-xs text-slate-600 italic">
                Obs.: {lanc.observacoes}
              </p>
            )}

            {lanc.baixas && lanc.baixas.length > 0 && (
              <div className="space-y-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                  <Package className="h-3 w-3" />
                  Itens Baixados ({lanc.baixas.length})
                </span>
                <div className="divide-y divide-slate-100 rounded-lg border border-slate-100 bg-slate-50/70">
                  {lanc.baixas.map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-semibold text-slate-500 mr-2">
                          {b.codigoProduto}
                        </span>
                        <span className="font-medium text-slate-800">
                          {b.discriminacaoProduto}
                        </span>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-slate-700">
                        <span>
                          {b.quantidadeBaixada} × {b.unitarioBRL}
                        </span>
                        <span className="font-bold text-slate-900">{b.totalBRL}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    );
  };

  const formatDateLabel = (isoDate: string) => {
    try {
      const [year, month, day] = isoDate.split("-");
      const d = new Date(Number(year), Number(month) - 1, Number(day));
      const diaSemana = new Intl.DateTimeFormat("pt-BR", { weekday: "short" }).format(d);
      return `${day}/${month}/${year} (${diaSemana.toUpperCase()})`;
    } catch {
      return isoDate;
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 bg-slate-50/75 px-6 py-4">
        <h3 className="text-base font-bold text-slate-800">
          Detalhamento Diário de Vendas (Cartão vs. Dinheiro)
        </h3>
        <p className="text-xs text-slate-500">
          Regra Fiscal R1: Total Diário = Cartão + Dinheiro com fidelidade numérica estrita sem truncamento.
        </p>
      </div>

      {/* Visualização Mobile em Cards */}
      <div className="md:hidden divide-y divide-slate-100">
        {dias.length === 0 ? (
          <div className="px-4 py-8 text-center text-slate-400 text-sm">
            Nenhum lançamento de vendas registrado no período selecionado.
          </div>
        ) : (
          dias.map((d) => {
            const isExpanded = expandedDate === d.data;
            return (
              <div
                key={d.data}
                className="p-4 space-y-2.5 transition-colors"
              >
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={isExpanded}
                  onClick={() => toggleExpand(d.data)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggleExpand(d.data);
                    }
                  }}
                  className="space-y-2.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
                      <Calendar className="h-4 w-4 text-blue-500" />
                      {formatDateLabel(d.data)}
                    </span>
                    <span className="text-[11px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                      {d.quantidadeLancamentos} {d.quantidadeLancamentos === 1 ? "venda" : "vendas"}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs text-slate-500 font-medium">Total Diário:</span>
                    <span className="text-xl font-black text-slate-900 font-mono">
                      {d.totalGeralBRL}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 pt-1 text-xs">
                    <div className="rounded-lg bg-blue-50/70 border border-blue-100 px-2.5 py-1.5 flex items-center justify-between">
                      <span className="text-blue-700 font-medium">Cartão</span>
                      <span className="font-bold text-blue-900 font-mono">{d.totalCartaoBRL}</span>
                    </div>
                    <div className="rounded-lg bg-emerald-50/70 border border-emerald-100 px-2.5 py-1.5 flex items-center justify-between">
                      <span className="text-emerald-700 font-medium">Dinheiro</span>
                      <span className="font-bold text-emerald-900 font-mono">{d.totalDinheiroBRL}</span>
                    </div>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pt-2 border-t border-slate-100 bg-slate-50/60 -mx-4 px-4 py-3">
                    {renderExpandedDetails(d.data)}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Tabela Desktop */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left text-sm text-slate-700">
          <thead className="border-b border-slate-200 bg-slate-100/50 text-xs font-semibold uppercase text-slate-600">
            <tr>
              <th className="px-6 py-3.5">Data</th>
              <th className="px-6 py-3.5 text-right">Vendas em Cartão</th>
              <th className="px-6 py-3.5 text-right">Vendas em Dinheiro</th>
              <th className="px-6 py-3.5 text-right text-slate-900 font-bold">
                Total Diário
              </th>
              <th className="px-6 py-3.5 text-center">Lançamentos</th>
              <th className="px-6 py-3.5 text-right">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {dias.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-6 py-8 text-center text-slate-400">
                  Nenhum lançamento de vendas registrado no período selecionado.
                </td>
              </tr>
            ) : (
              dias.map((d) => {
                const isExpanded = expandedDate === d.data;
                return (
                  <Fragment key={d.data}>
                    <tr
                      className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      onClick={() => toggleExpand(d.data)}
                    >
                      <td className="px-6 py-4 font-medium text-slate-900 flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-blue-500" />
                        <span>{formatDateLabel(d.data)}</span>
                      </td>
                      <td className="px-6 py-4 text-right font-medium text-blue-700">
                        {d.totalCartaoBRL}
                      </td>
                      <td className="px-6 py-4 text-right font-medium text-emerald-700">
                        {d.totalDinheiroBRL}
                      </td>
                      <td className="px-6 py-4 text-right font-extrabold text-slate-900">
                        {d.totalGeralBRL}
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
                          {d.quantidadeLancamentos}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-right">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleExpand(d.data);
                          }}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-800"
                        >
                          {isExpanded ? (
                            <>
                              <EyeOff className="h-3.5 w-3.5" />
                              Ocultar
                            </>
                          ) : (
                            <>
                              <Eye className="h-3.5 w-3.5" />
                              Visualizar
                            </>
                          )}
                        </button>
                      </td>
                    </tr>
                    {isExpanded && (
                      <tr className="bg-slate-50/80">
                        <td colSpan={6} className="px-6 py-4">
                          {renderExpandedDetails(d.data)}
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
