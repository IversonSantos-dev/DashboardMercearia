// @vitest-environment jsdom
import React, { useState } from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const mockPush = vi.fn();
const mockRefresh = vi.fn();
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  usePathname: () => "/login",
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
  useSearchParams: () => mockSearchParams,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
    [key: string]: unknown;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
}));

import {
  MAX_MONETARY_CENTAVOS,
  normalizeCurrencyInput,
  parseCurrencyInputToCentavos,
  formatCentavosForInput,
} from "@/lib/currency-input";
import { BaixaForm } from "@/components/caixa/BaixaForm";
import { NotaFiscalCard } from "@/components/financeiro/NotaFiscalCard";
import { ExpenseModal } from "@/components/financeiro/ExpenseModal";
import { PreviewModal } from "@/components/caixa/PreviewModal";
import LoginPage from "@/app/login/page";
import FinanceiroPage from "@/app/financeiro/page";
import { DailySalesTable } from "@/components/financeiro/DailySalesTable";
import type { FormaPagamento, ItemBaixaUI } from "@/components/caixa/types";

beforeEach(() => {
  mockSearchParams = new URLSearchParams();
  mockPush.mockReset();
  mockRefresh.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function ControlledBaixaForm({ initialCentavos = 0 }: { initialCentavos?: number }) {
  const [valorAlvoCentavos, setValorAlvoCentavos] = useState(initialCentavos);
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("CARTAO");
  const [dataLancamento, setDataLancamento] = useState("2026-05-10");

  return (
    <div>
      <output data-testid="centavos-out">{valorAlvoCentavos}</output>
      <BaixaForm
        valorAlvoCentavos={valorAlvoCentavos}
        setValorAlvoCentavos={setValorAlvoCentavos}
        formaPagamento={formaPagamento}
        setFormaPagamento={setFormaPagamento}
        dataLancamento={dataLancamento}
        setDataLancamento={setDataLancamento}
        onBuscarSugestao={vi.fn()}
        isLoading={false}
      />
    </div>
  );
}

const sampleItem: ItemBaixaUI = {
  produtoId: "prod-1",
  codigo: "1001",
  barras: "7891234567890",
  discriminacao: "Arroz 5kg",
  unidade: "UN",
  quantidadeDisponivel: 10,
  quantidadeDebitar: 1,
  unitarioCentavos: 2500,
  unitarioBRL: "R$ 25,00",
  totalItemCentavos: 2500,
  totalItemBRL: "R$ 25,00",
};

describe("Gate 2 Challenger Regression Probes", () => {
  describe("1. currency-input.ts typing & paste edge cases", () => {
    it("handles full typing & backspace sequence from 0 to 10,509 and back to 10", () => {
      expect(normalizeCurrencyInput("0")).toEqual({ rawText: "0", centavos: 0, accepted: true });
      expect(normalizeCurrencyInput("0,5")).toEqual({ rawText: "0,5", centavos: 50, accepted: true });
      expect(normalizeCurrencyInput("0.05")).toEqual({ rawText: "0,05", centavos: 5, accepted: true });
      expect(normalizeCurrencyInput("10")).toEqual({ rawText: "10", centavos: 1000, accepted: true });
      expect(normalizeCurrencyInput("10,")).toEqual({ rawText: "10,", centavos: 1000, accepted: true });
      expect(normalizeCurrencyInput("10,5")).toEqual({ rawText: "10,5", centavos: 1050, accepted: true });
      expect(normalizeCurrencyInput("10,50")).toEqual({ rawText: "10,50", centavos: 1050, accepted: true });
      expect(normalizeCurrencyInput("10,509")).toEqual({ rawText: "10,50", centavos: 1050, accepted: true });
      expect(normalizeCurrencyInput("10,,5")).toEqual({ rawText: "10,5", centavos: 1050, accepted: true });
      expect(normalizeCurrencyInput(".5")).toEqual({ rawText: "0,5", centavos: 50, accepted: true });
      expect(normalizeCurrencyInput(",5")).toEqual({ rawText: "0,5", centavos: 50, accepted: true });

      // Backspace simulation: "10,50" -> "10,5" -> "10," -> "10"
      expect(normalizeCurrencyInput("10,5").rawText).toBe("10,5");
      expect(normalizeCurrencyInput("10,").rawText).toBe("10,");
      expect(normalizeCurrencyInput("10").rawText).toBe("10");
    });

    it("handles pasted formatted, negative, alphabetic, exact-max, and over-max strings", () => {
      expect(normalizeCurrencyInput("R$ 1.234,56")).toEqual({
        rawText: "1234,56",
        centavos: 123456,
        accepted: true,
      });
      expect(normalizeCurrencyInput("R$ 1,234.56")).toEqual({
        rawText: "1234,56",
        centavos: 123456,
        accepted: true,
      });
      expect(normalizeCurrencyInput("1.234.567").accepted).toBe(false);
      expect(normalizeCurrencyInput("1.234.567", Number.MAX_SAFE_INTEGER)).toEqual({
        rawText: "1234567",
        centavos: 123456700,
        accepted: true,
      });
      // Single dot is treated as live-typing decimal separator (so "1.000" -> "1,00", avoiding 100x jump on 3rd decimal)
      expect(normalizeCurrencyInput("1.000")).toEqual({
        rawText: "1,00",
        centavos: 100,
        accepted: true,
      });
      expect(normalizeCurrencyInput("-50,25")).toEqual({
        rawText: "50,25",
        centavos: 5025,
        accepted: true,
      });
      expect(normalizeCurrencyInput("abc")).toEqual({
        rawText: "",
        centavos: 0,
        accepted: true,
      });
      expect(normalizeCurrencyInput("999999999").accepted).toBe(false);
      expect(normalizeCurrencyInput("1000000")).toEqual({
        rawText: "1000000",
        centavos: MAX_MONETARY_CENTAVOS,
        accepted: true,
      });
      expect(parseCurrencyInputToCentavos("1000000")).toBe(MAX_MONETARY_CENTAVOS);
      expect(formatCentavosForInput(0)).toBe("");
    });
  });

  describe("2. Monetary UI forms rapid transitions", () => {
    it("BaixaForm: typing '10,5' -> clicking +R$ 5 -> rejecting over-max -> Limpar from '0'/'0,00'", () => {
      const { container } = render(<ControlledBaixaForm />);
      const input = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;

      fireEvent.change(input, { target: { value: "10,5" } });
      expect(input.value).toBe("10,5");
      expect(screen.getByTestId("centavos-out").textContent).toBe("1050");

      fireEvent.click(screen.getByRole("button", { name: /\+R\$\s*5\b/i }));
      expect(screen.getByTestId("centavos-out").textContent).toBe("1550");
      expect(input.value).toBe("15,50");

      // Over-max input preserves current state
      fireEvent.change(input, { target: { value: "999999999" } });
      expect(input.value).toBe("15,50");
      expect(screen.getByTestId("centavos-out").textContent).toBe("1550");

      // Clear from "0" and "0,00"
      fireEvent.change(input, { target: { value: "0" } });
      expect(input.value).toBe("0");
      fireEvent.click(screen.getByRole("button", { name: /limpar/i }));
      expect(input.value).toBe("");

      fireEvent.change(input, { target: { value: "0,00" } });
      expect(input.value).toBe("0,00");
      fireEvent.click(screen.getByRole("button", { name: /limpar/i }));
      expect(input.value).toBe("");
    });

    it("NotaFiscalCard: edits 0 as empty vs 12050 as '120,50', and restores on Escape", () => {
      const { container, rerender } = render(
        <NotaFiscalCard
          mesAno="2026-05"
          totalSaidasCentavos={50000}
          totalSaidasBRL="R$ 500,00"
          notaFiscalCentavos={0}
          notaFiscalBRL="R$ 0,00"
          onNotaFiscalUpdated={vi.fn()}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: /Editar Valor de NF/i }));
      let input = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
      expect(input.value).toBe("");
      fireEvent.keyDown(input, { key: "Escape" });

      rerender(
        <NotaFiscalCard
          mesAno="2026-05"
          totalSaidasCentavos={50000}
          totalSaidasBRL="R$ 500,00"
          notaFiscalCentavos={12050}
          notaFiscalBRL="R$ 120,50"
          onNotaFiscalUpdated={vi.fn()}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: /Editar Valor de NF/i }));
      input = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
      expect(input.value).toBe("120,50");

      fireEvent.change(input, { target: { value: "999" } });
      expect(input.value).toBe("999");
      fireEvent.keyDown(input, { key: "Escape" });

      expect(container.querySelector('input[inputmode="decimal"]')).toBeNull();
      expect(container.textContent).toContain("R$ 120,50");

      // Re-open restores original 120,50
      fireEvent.click(screen.getByRole("button", { name: /Editar Valor de NF/i }));
      input = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
      expect(input.value).toBe("120,50");
    });

    it("ExpenseModal: clears server error on reopen, blocks 0/empty submit, and syncs mesAno change", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ success: false, error: "Erro simulado de API" }),
      });
      vi.stubGlobal("fetch", fetchMock);

      const { container, rerender } = render(
        <ExpenseModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          defaultMesAno="2026-05"
        />
      );

      // Empty submit blocked before fetch
      fireEvent.change(screen.getByPlaceholderText(/Fornecedor/i), {
        target: { value: "Teste" },
      });
      fireEvent.submit(container.querySelector("form")!);
      expect(fetchMock).not.toHaveBeenCalled();
      expect(container.textContent).toMatch(/valor maior que zero/i);

      // Valid amount triggers server error
      const valorInput = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
      fireEvent.change(valorInput, { target: { value: "25,50" } });
      fireEvent.submit(container.querySelector("form")!);

      await waitFor(() => {
        expect(container.textContent).toContain("Erro simulado de API");
      });

      // Close and reopen with new defaultMesAno
      rerender(
        <ExpenseModal
          isOpen={false}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          defaultMesAno="2026-05"
        />
      );
      rerender(
        <ExpenseModal
          isOpen={true}
          onClose={vi.fn()}
          onSuccess={vi.fn()}
          defaultMesAno="2026-06"
        />
      );

      expect(container.textContent).not.toContain("Erro simulado de API");
      expect((container.querySelector('input[type="month"]') as HTMLInputElement).value).toBe("2026-06");
    });
  });

  describe("3. LoginPage open-redirect security probes", () => {
    it.each([
      "//evil.com",
      "///evil.com",
      " //evil.com",
      "https://evil.com",
      "/\\evil.com",
      "/\t/evil.com",
      "/\n/evil.com",
    ])(
      "rejects unsafe redirect payload %j and falls back to /caixa",
      async (payload) => {
        const fetchMock = vi.fn().mockResolvedValue({
          ok: true,
          json: async () => ({ success: true }),
        });
        vi.stubGlobal("fetch", fetchMock);
        mockSearchParams = new URLSearchParams(`redirect=${encodeURIComponent(payload)}`);

        const { container } = render(<LoginPage />);
        fireEvent.change(container.querySelector('input[type="text"]') as HTMLInputElement, {
          target: { value: "Admin" },
        });
        fireEvent.change(
          container.querySelector('input[autocomplete="current-password"]') as HTMLInputElement,
          { target: { value: "Admin123" } }
        );
        fireEvent.submit(container.querySelector("form")!);

        await waitFor(() => {
          expect(mockPush).toHaveBeenCalledWith("/caixa");
        });
      }
    );

    it("rejects decoded %5c backslash redirect and preserves valid internal redirect with query", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      });
      vi.stubGlobal("fetch", fetchMock);

      // Single-encoded %5c in query string decodes to "/\evil.com" via URLSearchParams
      mockSearchParams = new URLSearchParams("redirect=/%5cevil.com");
      const { container, unmount } = render(<LoginPage />);
      fireEvent.change(container.querySelector('input[type="text"]') as HTMLInputElement, {
        target: { value: "Admin" },
      });
      fireEvent.change(
        container.querySelector('input[autocomplete="current-password"]') as HTMLInputElement,
        { target: { value: "Admin123" } }
      );
      fireEvent.submit(container.querySelector("form")!);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/caixa");
      });
      unmount();
      mockPush.mockReset();

      // Valid internal redirect with query string is preserved
      mockSearchParams = new URLSearchParams(`redirect=${encodeURIComponent("/financeiro?data=2026-05-10")}`);
      const second = render(<LoginPage />);
      fireEvent.change(second.container.querySelector('input[type="text"]') as HTMLInputElement, {
        target: { value: "Admin" },
      });
      fireEvent.change(
        second.container.querySelector('input[autocomplete="current-password"]') as HTMLInputElement,
        { target: { value: "Admin123" } }
      );
      fireEvent.submit(second.container.querySelector("form")!);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/financeiro?data=2026-05-10");
      });
    });
  });

  describe("4. FinanceiroPage & DailySalesTable probes", () => {
    it("ignores invalid ?data=2026-02-30 and honors valid ?data=2026-05-10", async () => {
      const fetchMock = vi.fn().mockImplementation((url: string) => {
        if (url.includes("/api/financeiro/consolidado")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              mesAno: url.split("mesAno=")[1],
              totalCartaoCentavos: 1000,
              totalDinheiroCentavos: 500,
              totalEntradasCentavos: 1500,
              totalSaidasCentavos: 0,
              saldoLiquidoCentavos: 1500,
              diasComVendas: 1,
              totalCartaoBRL: "R$ 10,00",
              totalDinheiroBRL: "R$ 5,00",
              totalEntradasBRL: "R$ 15,00",
              totalSaidasBRL: "R$ 0,00",
              saldoLiquidoBRL: "R$ 15,00",
              despesasPorCategoria: [],
              margemLiquidaPercentual: 100,
              percentualCartao: 66.7,
              percentualDinheiro: 33.3,
              quantidadeDespesas: 0,
              quantidadeLancamentos: 1,
            }),
          });
        }
        if (url.includes("/api/financeiro/diario?mesAno=")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              dias: [
                {
                  data: "2026-05-10",
                  totalCartaoCentavos: 1000,
                  totalCartaoBRL: "R$ 10,00",
                  totalDinheiroCentavos: 500,
                  totalDinheiroBRL: "R$ 5,00",
                  totalGeralCentavos: 1500,
                  totalGeralBRL: "R$ 15,00",
                  quantidadeLancamentos: 1,
                },
              ],
            }),
          });
        }
        if (url.includes("/api/financeiro/diario?data=2026-05-10")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({
              success: true,
              lancamentos: [
                {
                  id: "lanc-may-10",
                  data: "2026-05-10",
                  valorCartaoCentavos: 1000,
                  valorCartaoBRL: "R$ 10,00",
                  valorDinheiroCentavos: 500,
                  valorDinheiroBRL: "R$ 5,00",
                  totalDiarioCentavos: 1500,
                  totalDiarioBRL: "R$ 15,00",
                  observacoes: null,
                  criadoEm: "2026-05-10T12:00:00.000Z",
                  baixas: [],
                },
              ],
            }),
          });
        }
        if (url.includes("/api/despesas")) {
          return Promise.resolve({
            ok: true,
            json: async () => ({ success: true, despesas: [] }),
          });
        }
        return Promise.resolve({
          ok: true,
          json: async () => ({ success: true, notaFiscal: { valorCentavos: 0, valorBRL: "R$ 0,00" } }),
        });
      });
      vi.stubGlobal("fetch", fetchMock);

      // Case A: invalid calendar date 2026-02-30
      mockSearchParams = new URLSearchParams("data=2026-02-30");
      const { unmount } = render(<FinanceiroPage />);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalled();
      });
      expect(fetchMock).not.toHaveBeenCalledWith(
        expect.stringContaining("mesAno=2026-02")
      );
      expect(fetchMock).not.toHaveBeenCalledWith(
        expect.stringContaining("data=2026-02-30")
      );
      unmount();
      fetchMock.mockClear();

      // Case B: valid calendar date 2026-05-10
      mockSearchParams = new URLSearchParams("data=2026-05-10");
      render(<FinanceiroPage />);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith("/api/financeiro/consolidado?mesAno=2026-05");
      });
      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith("/api/financeiro/diario?data=2026-05-10");
      });
    });

    it("DailySalesTable invalidates per-date detail cache when dias prop refreshes", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            success: true,
            lancamentos: [
              {
                id: "lanc-v1",
                data: "2026-05-10",
                valorCartaoCentavos: 1000,
                valorCartaoBRL: "R$ 10,00",
                valorDinheiroCentavos: 0,
                valorDinheiroBRL: "R$ 0,00",
                totalDiarioCentavos: 1000,
                totalDiarioBRL: "R$ 10,00",
                observacoes: "Primeira carga",
                criadoEm: "2026-05-10T10:00:00.000Z",
                baixas: [],
              },
            ],
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            success: true,
            lancamentos: [
              {
                id: "lanc-v2",
                data: "2026-05-10",
                valorCartaoCentavos: 2000,
                valorCartaoBRL: "R$ 20,00",
                valorDinheiroCentavos: 0,
                valorDinheiroBRL: "R$ 0,00",
                totalDiarioCentavos: 2000,
                totalDiarioBRL: "R$ 20,00",
                observacoes: "Dados atualizados",
                criadoEm: "2026-05-10T11:00:00.000Z",
                baixas: [],
              },
            ],
          }),
        });
      vi.stubGlobal("fetch", fetchMock);

      const diasV1 = [
        {
          data: "2026-05-10",
          totalCartaoCentavos: 1000,
          totalCartaoBRL: "R$ 10,00",
          totalDinheiroCentavos: 0,
          totalDinheiroBRL: "R$ 0,00",
          totalGeralCentavos: 1000,
          totalGeralBRL: "R$ 10,00",
          quantidadeLancamentos: 1,
        },
      ];
      const diasV2 = [
        {
          data: "2026-05-10",
          totalCartaoCentavos: 2000,
          totalCartaoBRL: "R$ 20,00",
          totalDinheiroCentavos: 0,
          totalDinheiroBRL: "R$ 0,00",
          totalGeralCentavos: 2000,
          totalGeralBRL: "R$ 20,00",
          quantidadeLancamentos: 1,
        },
      ];

      const { rerender } = render(<DailySalesTable dias={diasV1} />);
      fireEvent.click(screen.getByRole("button", { name: /Visualizar/i }));

      await waitFor(() => {
        expect(screen.getAllByText(/Primeira carga/i).length).toBeGreaterThan(0);
      });

      // Refresh dias prop (new array ref)
      rerender(<DailySalesTable dias={diasV2} />);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(2);
      });
      await waitFor(() => {
        expect(screen.getAllByText(/Dados atualizados/i).length).toBeGreaterThan(0);
      });
    });
  });

  describe("5. PreviewModal extra reopen state probe", () => {
    it("resets receipt state after X close so reopening shows confirmation view again", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          lancamentoId: "lanc-xyz",
          totalDebitadoCentavos: 2500,
          totalDebitadoBRL: "R$ 25,00",
          formaPagamento: "CARTAO",
          dataLancamento: "2026-05-10",
          itensBaixados: 1,
          historicoIds: [],
          detalhesItens: [],
        }),
      });
      vi.stubGlobal("fetch", fetchMock);

      const onClose = vi.fn();
      const onResetForm = vi.fn();

      const { rerender } = render(
        <PreviewModal
          isOpen={true}
          onClose={onClose}
          formaPagamento="CARTAO"
          dataLancamento="2026-05-10"
          valorAlvoCentavos={2500}
          itens={[sampleItem]}
          totalDebitarCentavos={2500}
          deltaCentavos={0}
          onSuccess={vi.fn()}
          onResetForm={onResetForm}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: /Confirmar Baixa e Gravar Caixa/i }));
      await waitFor(() => {
        expect(screen.getByText(/Comprovante Fiscal de Baixa/i)).toBeTruthy();
      });

      fireEvent.click(screen.getByRole("button", { name: /Fechar janela/i }));
      expect(onResetForm).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);

      rerender(
        <PreviewModal
          isOpen={false}
          onClose={onClose}
          formaPagamento="CARTAO"
          dataLancamento="2026-05-10"
          valorAlvoCentavos={2500}
          itens={[sampleItem]}
          totalDebitarCentavos={2500}
          deltaCentavos={0}
          onSuccess={vi.fn()}
          onResetForm={onResetForm}
        />
      );
      rerender(
        <PreviewModal
          isOpen={true}
          onClose={onClose}
          formaPagamento="CARTAO"
          dataLancamento="2026-05-10"
          valorAlvoCentavos={2500}
          itens={[sampleItem]}
          totalDebitarCentavos={2500}
          deltaCentavos={0}
          onSuccess={vi.fn()}
          onResetForm={onResetForm}
        />
      );

      expect(screen.queryByText(/Comprovante Fiscal de Baixa/i)).toBeNull();
      expect(screen.getByRole("button", { name: /Confirmar Baixa e Gravar Caixa/i })).toBeTruthy();
    });
  });
});
