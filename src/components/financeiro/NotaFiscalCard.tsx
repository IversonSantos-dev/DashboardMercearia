"use client";

import { useRef, useState } from "react";
import { FileText, Edit3, Check, X, ArrowUpRight, ArrowDownRight, Scale } from "lucide-react";
import { centavosToBRL } from "@/modules/currency";
import {
  formatCentavosForInput,
  normalizeCurrencyInput,
  parseCurrencyInputToCentavos,
} from "@/lib/currency-input";

interface Props {
  mesAno: string;
  totalSaidasCentavos: number;
  totalSaidasBRL: string;
  notaFiscalCentavos: number;
  notaFiscalBRL: string;
  onNotaFiscalUpdated: () => void;
}

export function NotaFiscalCard({
  mesAno,
  totalSaidasCentavos,
  totalSaidasBRL,
  notaFiscalCentavos,
  notaFiscalBRL,
  onNotaFiscalUpdated,
}: Props) {
  const [isEditing, setIsEditing] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const savingRef = useRef(false);

  const coberturaPercentual =
    totalSaidasCentavos > 0
      ? Math.min(999, Number(((notaFiscalCentavos / totalSaidasCentavos) * 100).toFixed(1)))
      : 0;

  const diferencaCentavos = notaFiscalCentavos - totalSaidasCentavos;
  const diferencaBRL = centavosToBRL(Math.abs(diferencaCentavos));

  const handleStartEdit = () => {
    setInputValue(formatCentavosForInput(notaFiscalCentavos));
    setError(null);
    setIsEditing(true);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const res = normalizeCurrencyInput(e.target.value, Number.MAX_SAFE_INTEGER);
    if (res.accepted) {
      setInputValue(res.rawText);
    }
  };

  const handleCancel = () => {
    if (loading) return;
    setError(null);
    setIsEditing(false);
  };

  const handleSave = async () => {
    if (savingRef.current || loading) return;
    savingRef.current = true;

    try {
      setLoading(true);
      setError(null);

      const centavos = parseCurrencyInputToCentavos(inputValue, Number.MAX_SAFE_INTEGER);
      const res = await fetch("/api/financeiro/notas-fiscais", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mesAno,
          valor: centavos,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Erro ao salvar nota fiscal.");
      }

      setIsEditing(false);
      onNotaFiscalUpdated();
    } catch (err: any) {
      setError(err?.message || "Erro ao atualizar.");
    } finally {
      savingRef.current = false;
      setLoading(false);
    }
  };

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleSave();
    } else if (e.key === "Escape") {
      e.preventDefault();
      handleCancel();
    }
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-indigo-50 text-indigo-600">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-800">
              Confronto Fiscal: Nota Fiscal de Entrada vs. Saídas de Caixa
            </h3>
            <p className="text-xs text-slate-500">
              Mapeamento fiel da aba &quot;Entradasaida&quot; da sua planilha (Entrada manual de NF-e vs. Saídas totais).
            </p>
          </div>
        </div>

        {!isEditing ? (
          <button
            type="button"
            onClick={handleStartEdit}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition-colors"
          >
            <Edit3 className="h-3.5 w-3.5" />
            <span>Editar Valor de NF</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <div className="relative">
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 select-none"
              >
                R$
              </span>
              <input
                type="text"
                inputMode="decimal"
                aria-label="Valor da Nota Fiscal"
                autoFocus
                value={inputValue}
                onChange={handleInputChange}
                onKeyDown={handleInputKeyDown}
                placeholder="0,00"
                className="w-36 pl-8 pr-2.5 py-1 text-sm font-bold border border-indigo-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={loading}
              aria-label="Salvar nota fiscal"
              className="p-1.5 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 transition-colors disabled:opacity-50"
              title="Salvar"
            >
              <Check className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={handleCancel}
              disabled={loading}
              aria-label="Cancelar edição"
              className="p-1.5 rounded-lg bg-slate-200 text-slate-600 hover:bg-slate-300 transition-colors disabled:opacity-50"
              title="Cancelar"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>

      {error && (
        <div className="p-2.5 rounded-lg bg-rose-50 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      {/* Grid de Confronto */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Entrada com NF */}
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/40 p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-indigo-700 mb-1">
            <span className="flex items-center gap-1">
              <ArrowUpRight className="h-4 w-4 text-indigo-600" />
              Entrada com Nota Fiscal
            </span>
            <FileText className="h-4 w-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-black text-indigo-950">
            {notaFiscalBRL}
          </div>
          <div className="text-xs text-indigo-600 mt-1">
            Informado para o mês de {mesAno}
          </div>
        </div>

        {/* Saídas do Caixa */}
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <div className="flex items-center justify-between text-xs font-semibold uppercase text-slate-600 mb-1">
            <span className="flex items-center gap-1">
              <ArrowDownRight className="h-4 w-4 text-amber-600" />
              Saídas do Caixa (Vendas)
            </span>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {totalSaidasBRL}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Soma acumulada (Cartão + Dinheiro)
          </div>
        </div>

        {/* Cobertura / Relação Fiscal */}
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold uppercase text-slate-500 mb-1">
            Relação NF / Saídas
          </div>
          <div className="text-2xl font-black text-slate-900">
            {coberturaPercentual}%
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Diferença: {diferencaCentavos >= 0 ? "+" : "-"}{diferencaBRL}
          </div>
        </div>
      </div>
    </div>
  );
}
