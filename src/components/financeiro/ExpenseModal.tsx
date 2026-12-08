"use client";

import { useEffect, useRef, useState } from "react";
import { X, PlusCircle, AlertCircle } from "lucide-react";
import { CATEGORIAS_DESPESA_LABELS } from "@/modules/financeiro/types";
import { formatDecimalBRL } from "@/modules/currency";
import {
  MAX_MONETARY_CENTAVOS,
  normalizeCurrencyInput,
  parseCurrencyInputToCentavos,
} from "@/lib/currency-input";

function getTodayLocalISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

interface Props {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  defaultMesAno: string;
}

export function ExpenseModal({ isOpen, onClose, onSuccess, defaultMesAno }: Props) {
  const [descricao, setDescricao] = useState("");
  const [categoria, setCategoria] = useState("OPERACIONAL");
  const [valorInput, setValorInput] = useState("");
  const [dataPagamento, setDataPagamento] = useState(getTodayLocalISO);
  const [mesAno, setMesAno] = useState(defaultMesAno);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      setMesAno(defaultMesAno);
      setDataPagamento((prev) => prev || getTodayLocalISO());
    }
  }, [isOpen, defaultMesAno]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !loading) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, loading, onClose]);

  if (!isOpen) return null;

  const handleValorChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const res = normalizeCurrencyInput(e.target.value, MAX_MONETARY_CENTAVOS);
    if (res.accepted) {
      setValorInput(res.rawText);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || loading) return;

    const centavos = parseCurrencyInputToCentavos(valorInput, MAX_MONETARY_CENTAVOS);
    if (centavos <= 0) {
      setError("Informe um valor maior que zero.");
      return;
    }

    submittingRef.current = true;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/despesas", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          descricao,
          categoria,
          valor: formatDecimalBRL(centavos),
          dataPagamento,
          mesAno,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Erro ao registrar despesa.");
      }

      // Sucesso
      setDescricao("");
      setValorInput("");
      onSuccess();
      onClose();
    } catch (err: any) {
      setError(err?.message || "Falha na comunicação com o servidor.");
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="expense-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <div className="p-2 rounded-xl bg-rose-50 text-rose-600">
              <PlusCircle className="h-5 w-5" />
            </div>
            <h3 id="expense-modal-title" className="text-lg font-bold text-slate-900">
              Cadastrar Nova Despesa
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={loading}
            aria-label="Fechar modal"
            className="text-slate-400 hover:text-slate-600 p-1 rounded-lg disabled:opacity-50"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-700 border border-rose-200">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label
              htmlFor="despesa-descricao"
              className="block text-xs font-semibold uppercase text-slate-600 mb-1"
            >
              Descrição da Despesa *
            </label>
            <input
              id="despesa-descricao"
              type="text"
              required
              placeholder="Ex: Fornecedor de Carnes Frigorífico"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="despesa-categoria"
                className="block text-xs font-semibold uppercase text-slate-600 mb-1"
              >
                Categoria *
              </label>
              <select
                id="despesa-categoria"
                value={categoria}
                onChange={(e) => setCategoria(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 bg-white cursor-pointer"
              >
                {Object.entries(CATEGORIAS_DESPESA_LABELS).map(([cat, label]) => (
                  <option key={cat} value={cat}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="despesa-valor"
                className="block text-xs font-semibold uppercase text-slate-600 mb-1"
              >
                Valor (R$) *
              </label>
              <div className="relative">
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400 select-none"
                >
                  R$
                </span>
                <input
                  id="despesa-valor"
                  type="text"
                  inputMode="decimal"
                  required
                  placeholder="0,00"
                  value={valorInput}
                  onChange={handleValorChange}
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-2 text-sm font-semibold focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="despesa-mes"
                className="block text-xs font-semibold uppercase text-slate-600 mb-1"
              >
                Mês de Competência *
              </label>
              <input
                id="despesa-mes"
                type="month"
                required
                value={mesAno}
                onChange={(e) => setMesAno(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="despesa-data"
                className="block text-xs font-semibold uppercase text-slate-600 mb-1"
              >
                Data do Pagamento
              </label>
              <input
                id="despesa-data"
                type="date"
                value={dataPagamento}
                onChange={(e) => setDataPagamento(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-4 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="rounded-lg bg-rose-600 px-5 py-2 text-sm font-bold text-white shadow-sm hover:bg-rose-700 transition-colors disabled:opacity-50"
            >
              {loading ? "Gravando..." : "Salvar Despesa"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
