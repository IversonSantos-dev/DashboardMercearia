"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { ArrowLeft, ShoppingCart, Sparkles, AlertCircle } from "lucide-react";
import { BaixaForm } from "@/components/caixa/BaixaForm";
import { SuggestionCard } from "@/components/caixa/SuggestionCard";
import { PreviewModal } from "@/components/caixa/PreviewModal";
import {
  FormaPagamento,
  ItemBaixaUI,
  AlternativaCatalogoUI,
  SugestaoResponseUI,
  ExecucaoReceiptUI,
} from "@/components/caixa/types";
import { centavosToBRL, multiplyMoney } from "@/modules/currency";

export default function CaixaPage() {
  // Input State
  const [valorAlvoCentavos, setValorAlvoCentavos] = useState<number>(0);
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("CARTAO");
  const [dataLancamento, setDataLancamento] = useState<string>(() => {
    const today = new Date();
    const y = today.getFullYear();
    const m = String(today.getMonth() + 1).padStart(2, "0");
    const d = String(today.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  });

  // Suggestion & Editing State
  const [isLoadingSugestao, setIsLoadingSugestao] = useState<boolean>(false);
  const [errorSugestao, setErrorSugestao] = useState<string | null>(null);
  const [sugestaoMeta, setSugestaoMeta] = useState<SugestaoResponseUI | null>(null);
  const [itensBaixa, setItensBaixa] = useState<ItemBaixaUI[]>([]);
  const [catalogoProximidade, setCatalogoProximidade] = useState<AlternativaCatalogoUI[]>([]);
  const [tempoExecucaoMs, setTempoExecucaoMs] = useState<number | null>(null);

  // Modal & Receipt State
  const [isPreviewOpen, setIsPreviewOpen] = useState<boolean>(false);
  const [, setReceiptData] = useState<ExecucaoReceiptUI | null>(null);

  // Live Recalculation
  const totalDebitarCentavos = useMemo(() => {
    return itensBaixa.reduce((acc, item) => acc + item.totalItemCentavos, 0);
  }, [itensBaixa]);

  const deltaCentavos = totalDebitarCentavos - valorAlvoCentavos;

  // Handler: Buscar Sugestão
  async function handleBuscarSugestao() {
    if (valorAlvoCentavos <= 0) {
      setErrorSugestao("Informe um valor alvo maior que zero para buscar a sugestão.");
      return;
    }

    setIsLoadingSugestao(true);
    setErrorSugestao(null);
    setReceiptData(null);

    try {
      const res = await fetch("/api/baixa/sugestao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          valorAlvoCentavos,
          formaPagamento,
          data: dataLancamento,
          limiteAlternativas: 20,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || "Erro ao consultar sugestão de baixa.");
      }

      setSugestaoMeta(data.sugestao);
      setItensBaixa(data.sugestao.itens || []);
      setCatalogoProximidade(data.catalogoProximidade || []);
      setTempoExecucaoMs(data.tempoExecucaoMs ?? null);

      // Abre automaticamente o pop-up com os valores, quantidades e botão de debitar
      if (data.sugestao?.itens && data.sugestao.itens.length > 0) {
        setIsPreviewOpen(true);
      }
    } catch (err: any) {
      setErrorSugestao(err.message || "Erro inesperado ao buscar sugestão.");
      setSugestaoMeta(null);
      setItensBaixa([]);
      setCatalogoProximidade([]);
    } finally {
      setIsLoadingSugestao(false);
    }
  }

  // Handler: Item Adjustments
  function handleUpdateQuantity(produtoId: string, novaQtd: number) {
    setItensBaixa((prev) =>
      prev.map((item) => {
        if (item.produtoId === produtoId) {
          const clampedQtd = Math.max(1, Math.min(novaQtd, item.quantidadeDisponivel));
          const totalItemCentavos = multiplyMoney(item.unitarioCentavos, clampedQtd);
          return {
            ...item,
            quantidadeDebitar: clampedQtd,
            totalItemCentavos,
            totalItemBRL: centavosToBRL(totalItemCentavos),
          };
        }
        return item;
      })
    );
  }

  function handleRemoveItem(produtoId: string) {
    setItensBaixa((prev) => prev.filter((item) => item.produtoId !== produtoId));
  }

  function handleAddFromCatalog(alt: AlternativaCatalogoUI) {
    setItensBaixa((prev) => {
      const existing = prev.find((i) => i.produtoId === alt.produtoId);
      if (existing) {
        const nextQtd = Math.min(existing.quantidadeDebitar + 1, existing.quantidadeDisponivel);
        const totalItemCentavos = multiplyMoney(existing.unitarioCentavos, nextQtd);
        return prev.map((item) =>
          item.produtoId === alt.produtoId
            ? {
                ...item,
                quantidadeDebitar: nextQtd,
                totalItemCentavos,
                totalItemBRL: centavosToBRL(totalItemCentavos),
              }
            : item
        );
      }
      const initialTotal = alt.unitarioCentavos;
      return [
        ...prev,
        {
          produtoId: alt.produtoId,
          codigo: alt.codigo,
          barras: alt.barras,
          discriminacao: alt.discriminacao,
          unidade: alt.unidade,
          quantidadeDisponivel: alt.quantidadeDisponivel,
          quantidadeDebitar: 1,
          unitarioCentavos: alt.unitarioCentavos,
          unitarioBRL: alt.unitarioBRL,
          totalItemCentavos: initialTotal,
          totalItemBRL: centavosToBRL(initialTotal),
        },
      ];
    });
  }

  function handleResetForm() {
    setValorAlvoCentavos(0);
    setSugestaoMeta(null);
    setItensBaixa([]);
    setCatalogoProximidade([]);
    setReceiptData(null);
    setErrorSugestao(null);
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      {/* Compact Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-200 gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm text-slate-500 mb-1">
            <Link href="/" className="hover:text-blue-600 flex items-center gap-1 transition">
              <ArrowLeft className="w-4 h-4" /> Início
            </Link>
            <span>/</span>
            <span className="text-slate-800 font-medium">Frente de Caixa</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 flex items-center gap-2.5 tracking-tight">
            <ShoppingCart className="w-7 h-7 text-blue-600" />
            Frente de Caixa (POS)
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Informe o valor alvo da venda para calcular automaticamente os itens de baixa no estoque.
          </p>
        </div>
      </div>

      {/* Main Content */}
      <div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Left Column: Input Form (5 cols) */}
          <div className="lg:col-span-5">
            <BaixaForm
              valorAlvoCentavos={valorAlvoCentavos}
              setValorAlvoCentavos={setValorAlvoCentavos}
              formaPagamento={formaPagamento}
              setFormaPagamento={setFormaPagamento}
              dataLancamento={dataLancamento}
              setDataLancamento={setDataLancamento}
              onBuscarSugestao={handleBuscarSugestao}
              isLoading={isLoadingSugestao}
            />

            {errorSugestao && (
              <div className="mt-4 p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-red-800 text-sm">
                <AlertCircle className="h-5 w-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">Erro ao buscar sugestão</p>
                  <p className="mt-0.5 text-red-700">{errorSugestao}</p>
                </div>
              </div>
            )}
          </div>

          {/* Right Column: Suggestion Results & Catalog (7 cols) */}
          <div id="sugestao-resultados" className="lg:col-span-7">
            {sugestaoMeta ? (
              <SuggestionCard
                sugestao={sugestaoMeta}
                itens={itensBaixa}
                catalogoProximidade={catalogoProximidade}
                tempoExecucaoMs={tempoExecucaoMs}
                valorAlvoCentavos={valorAlvoCentavos}
                totalDebitarCentavos={totalDebitarCentavos}
                deltaCentavos={deltaCentavos}
                onUpdateQuantity={handleUpdateQuantity}
                onRemoveItem={handleRemoveItem}
                onAddFromCatalog={handleAddFromCatalog}
                onAbrirPreview={() => setIsPreviewOpen(true)}
              />
            ) : (
              <div className="rounded-2xl border-2 border-dashed border-slate-200 p-12 text-center bg-white flex flex-col items-center justify-center min-h-[360px]">
                <div className="h-16 w-16 rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 mb-4">
                  <Sparkles className="h-8 w-8" />
                </div>
                <h3 className="text-base font-bold text-slate-700">Aguardando Valor Alvo</h3>
                <p className="mt-1 text-sm text-slate-500 max-w-sm">
                  Informe o valor alvo da venda e a forma de pagamento ao lado. Clique em &quot;Buscar Sugestão&quot; para calcular os itens de estoque ideais.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmation Modal (F21) & Digital Receipt */}
      <PreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        formaPagamento={formaPagamento}
        dataLancamento={dataLancamento}
        valorAlvoCentavos={valorAlvoCentavos}
        itens={itensBaixa}
        totalDebitarCentavos={totalDebitarCentavos}
        deltaCentavos={deltaCentavos}
        onSuccess={(receipt) => {
          setReceiptData(receipt);
        }}
        onResetForm={handleResetForm}
      />
    </div>
  );
}
