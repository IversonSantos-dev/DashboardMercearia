// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";

const mockPush = vi.fn();
const mockRefresh = vi.fn();
let mockPathname = "/";
let mockSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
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

import { PreviewModal } from "@/components/caixa/PreviewModal";
import { Navbar } from "@/components/layout/Navbar";
import { MobileBottomNav } from "@/components/layout/MobileBottomNav";
import LoginPage from "@/app/login/page";
import { DailySalesTable } from "@/components/financeiro/DailySalesTable";
import { MonthlyComparisonCard } from "@/components/financeiro/MonthlyComparisonCard";
import { ExpenseListTable } from "@/components/financeiro/ExpenseListTable";
import type { ItemBaixaUI } from "@/components/caixa/types";
import type { DetailedMonthlyConsolidation } from "@/modules/financeiro/types";

beforeEach(() => {
  mockPathname = "/";
  mockSearchParams = new URLSearchParams();
  mockPush.mockReset();
  mockRefresh.mockReset();
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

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

describe("R1 UI Flows & Regression Tests", () => {
  describe("PreviewModal", () => {
    it("calls onResetForm and onClose when clicking header X while receipt is present", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          success: true,
          lancamentoId: "lanc-123",
          totalDebitadoCentavos: 2500,
          totalDebitadoBRL: "R$ 25,00",
          formaPagamento: "CARTAO",
          dataLancamento: "2026-03-10",
          itensBaixados: 1,
          historicoIds: ["h1"],
          detalhesItens: [],
        }),
      });
      vi.stubGlobal("fetch", fetchMock);

      const onClose = vi.fn();
      const onSuccess = vi.fn();
      const onResetForm = vi.fn();

      const { container } = render(
        <PreviewModal
          isOpen={true}
          onClose={onClose}
          formaPagamento="CARTAO"
          dataLancamento="2026-03-10"
          valorAlvoCentavos={2500}
          itens={[sampleItem]}
          totalDebitarCentavos={2500}
          deltaCentavos={0}
          onSuccess={onSuccess}
          onResetForm={onResetForm}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: /Confirmar Baixa e Gravar Caixa/i }));

      await waitFor(() => {
        expect(screen.getByText(/Comprovante Fiscal de Baixa/i)).toBeTruthy();
      });

      // Header X button is inside the modal header
      const header = container.querySelector(".border-b.border-slate-200")!;
      const headerCloseBtn = header.querySelector("button")!;
      fireEvent.click(headerCloseBtn);

      expect(onResetForm).toHaveBeenCalledTimes(1);
      expect(onClose).toHaveBeenCalledTimes(1);
    });

    it("guards against synchronous double-click on Confirmar Baixa", async () => {
      let resolveFetch!: (val: unknown) => void;
      const fetchPromise = new Promise((res) => {
        resolveFetch = res;
      });
      const fetchMock = vi.fn().mockReturnValue(fetchPromise);
      vi.stubGlobal("fetch", fetchMock);

      render(
        <PreviewModal
          isOpen={true}
          onClose={vi.fn()}
          formaPagamento="CARTAO"
          dataLancamento="2026-03-10"
          valorAlvoCentavos={2500}
          itens={[sampleItem]}
          totalDebitarCentavos={2500}
          deltaCentavos={0}
          onSuccess={vi.fn()}
          onResetForm={vi.fn()}
        />
      );

      const confirmBtn = screen.getByRole("button", { name: /Confirmar Baixa e Gravar Caixa/i });
      fireEvent.click(confirmBtn);
      fireEvent.click(confirmBtn);

      expect(fetchMock).toHaveBeenCalledTimes(1);

      resolveFetch({
        ok: true,
        json: async () => ({
          success: true,
          lancamentoId: "lanc-123",
          totalDebitadoCentavos: 2500,
          totalDebitadoBRL: "R$ 25,00",
          formaPagamento: "CARTAO",
          dataLancamento: "2026-03-10",
          itensBaixados: 1,
          historicoIds: [],
          detalhesItens: [],
        }),
      });

      await waitFor(() => {
        expect(screen.getByText(/Comprovante Fiscal de Baixa/i)).toBeTruthy();
      });
    });

    it("clears submitError when closed and reopened, and ignores clipboard write rejection", async () => {
      const fetchMock = vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          json: async () => ({ success: false, error: "Estoque insuficiente" }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            success: true,
            lancamentoId: "lanc-456",
            totalDebitadoCentavos: 2500,
            totalDebitadoBRL: "R$ 25,00",
            formaPagamento: "DINHEIRO",
            dataLancamento: "2026-03-10",
            itensBaixados: 1,
            historicoIds: [],
            detalhesItens: [],
          }),
        });
      vi.stubGlobal("fetch", fetchMock);

      const writeTextMock = vi.fn().mockRejectedValue(new Error("Clipboard denied"));
      Object.defineProperty(navigator, "clipboard", {
        value: { writeText: writeTextMock },
        configurable: true,
      });

      const onClose = vi.fn();
      const { rerender, container } = render(
        <PreviewModal
          isOpen={true}
          onClose={onClose}
          formaPagamento="DINHEIRO"
          dataLancamento="2026-03-10"
          valorAlvoCentavos={2500}
          itens={[sampleItem]}
          totalDebitarCentavos={2500}
          deltaCentavos={0}
          onSuccess={vi.fn()}
          onResetForm={vi.fn()}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: /Confirmar Baixa/i }));
      await waitFor(() => {
        expect(screen.getByText("Estoque insuficiente")).toBeTruthy();
      });

      fireEvent.click(screen.getByRole("button", { name: /Voltar e Ajustar/i }));
      expect(onClose).toHaveBeenCalledTimes(1);

      rerender(
        <PreviewModal
          isOpen={false}
          onClose={onClose}
          formaPagamento="DINHEIRO"
          dataLancamento="2026-03-10"
          valorAlvoCentavos={2500}
          itens={[sampleItem]}
          totalDebitarCentavos={2500}
          deltaCentavos={0}
          onSuccess={vi.fn()}
          onResetForm={vi.fn()}
        />
      );
      rerender(
        <PreviewModal
          isOpen={true}
          onClose={onClose}
          formaPagamento="DINHEIRO"
          dataLancamento="2026-03-10"
          valorAlvoCentavos={2500}
          itens={[sampleItem]}
          totalDebitarCentavos={2500}
          deltaCentavos={0}
          onSuccess={vi.fn()}
          onResetForm={vi.fn()}
        />
      );

      expect(screen.queryByText("Estoque insuficiente")).toBeNull();

      // Now confirm successfully and click Copy ID with failing clipboard
      fireEvent.click(screen.getByRole("button", { name: /Confirmar Baixa/i }));
      await waitFor(() => {
        expect(screen.getByText("lanc-456")).toBeTruthy();
      });

      const copyBtn = container.querySelector('button[title="Copiar ID"]')!;
      expect(() => fireEvent.click(copyBtn)).not.toThrow();
      expect(writeTextMock).toHaveBeenCalledWith("lanc-456");
    });
  });

  describe("Navbar & MobileBottomNav", () => {
    it("shows 'Sair' on /caixa which calls DELETE /api/auth/login, and shows 'Entrar' link on /", async () => {
      const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ success: true }) });
      vi.stubGlobal("fetch", fetchMock);

      mockPathname = "/caixa";
      const { rerender } = render(<Navbar />);

      const logoutBtn = screen.getByRole("button", { name: /Sair/i });
      expect(logoutBtn).toBeTruthy();
      fireEvent.click(logoutBtn);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith("/api/auth/login", { method: "DELETE" });
      });
      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/login");
      });

      mockPathname = "/";
      rerender(<Navbar />);
      const loginLink = screen.getByRole("link", { name: /Entrar/i });
      expect(loginLink.getAttribute("href")).toBe("/login");
    });

    it("MobileBottomNav renders null on /login and sets aria-current='page' on active route", () => {
      mockPathname = "/login";
      const { container, rerender } = render(<MobileBottomNav />);
      expect(container.firstChild).toBeNull();

      mockPathname = "/caixa";
      rerender(<MobileBottomNav />);
      const caixaLink = screen.getByRole("link", { name: /Caixa/i });
      expect(caixaLink.getAttribute("aria-current")).toBe("page");
    });
  });

  describe("LoginPage", () => {
    it("toggles password visibility and falls back unsafe redirect=//evil.com to /caixa", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      });
      vi.stubGlobal("fetch", fetchMock);
      mockSearchParams = new URLSearchParams("redirect=//evil.com");

      const { container } = render(<LoginPage />);

      const passwordInput = container.querySelector(
        'input[autocomplete="current-password"], input[type="password"]'
      ) as HTMLInputElement;
      expect(passwordInput.type).toBe("password");

      const toggleBtn = screen.getByRole("button", { name: /Mostrar senha/i });
      fireEvent.click(toggleBtn);
      expect(passwordInput.type).toBe("text");

      const hideBtn = screen.getByRole("button", { name: /Ocultar senha/i });
      fireEvent.click(hideBtn);
      expect(passwordInput.type).toBe("password");

      const userInput = container.querySelector('input[type="text"]') as HTMLInputElement;
      fireEvent.change(userInput, { target: { value: "Admin" } });
      fireEvent.change(passwordInput, { target: { value: "Admin123" } });

      fireEvent.submit(container.querySelector("form")!);

      await waitFor(() => {
        expect(mockPush).toHaveBeenCalledWith("/caixa");
      });
    });
  });

  describe("DailySalesTable", () => {
    const sampleDias = [
      {
        data: "2026-03-10",
        totalCartaoCentavos: 1500,
        totalCartaoBRL: "R$ 15,00",
        totalDinheiroCentavos: 1000,
        totalDinheiroBRL: "R$ 10,00",
        totalGeralCentavos: 2500,
        totalGeralBRL: "R$ 25,00",
        quantidadeLancamentos: 1,
      },
    ];

    const diarioDetailPayload = {
      success: true,
      lancamentos: [
        {
          id: "lanc-1",
          data: "2026-03-10",
          valorCartaoCentavos: 1500,
          valorCartaoBRL: "R$ 15,00",
          valorDinheiroCentavos: 1000,
          valorDinheiroBRL: "R$ 10,00",
          totalDiarioCentavos: 2500,
          totalDiarioBRL: "R$ 25,00",
          observacoes: "Venda balcão",
          baixas: [
            {
              id: "b-1",
              codigoProduto: "1001",
              discriminacaoProduto: "Café Torrado 500g",
              quantidadeBaixada: 1,
              unitarioBRL: "R$ 25,00",
              totalBRL: "R$ 25,00",
              formaPagamento: "CARTAO",
            },
          ],
        },
      ],
    };

    it("fetches and displays /api/financeiro/diario?data=... when clicking 'Visualizar'", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => diarioDetailPayload,
      });
      vi.stubGlobal("fetch", fetchMock);

      render(<DailySalesTable dias={sampleDias} />);

      fireEvent.click(screen.getByRole("button", { name: /Visualizar/i }));

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith("/api/financeiro/diario?data=2026-03-10");
      });
      await waitFor(() => {
        expect(screen.getAllByText(/Café Torrado 500g/i).length).toBeGreaterThan(0);
      });
    });

    it("automatically fetches and displays details when initialExpandedDate is set", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => diarioDetailPayload,
      });
      vi.stubGlobal("fetch", fetchMock);

      render(<DailySalesTable dias={sampleDias} initialExpandedDate="2026-03-10" />);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith("/api/financeiro/diario?data=2026-03-10");
      });
      await waitFor(() => {
        expect(screen.getAllByText(/Café Torrado 500g/i).length).toBeGreaterThan(0);
      });
    });
  });

  describe("MonthlyComparisonCard", () => {
    const baseData: DetailedMonthlyConsolidation = {
      mesAno: "2026-03",
      totalCartaoCentavos: 0,
      totalDinheiroCentavos: 0,
      totalEntradasCentavos: 0,
      totalSaidasCentavos: 5000,
      saldoLiquidoCentavos: -5000,
      diasComVendas: 0,
      totalCartaoBRL: "R$ 0,00",
      totalDinheiroBRL: "R$ 0,00",
      totalEntradasBRL: "R$ 0,00",
      totalSaidasBRL: "R$ 50,00",
      saldoLiquidoBRL: "-R$ 50,00",
      despesasPorCategoria: [],
      margemLiquidaPercentual: 0,
      percentualCartao: 0,
      percentualDinheiro: 0,
      quantidadeDespesas: 1,
      quantidadeLancamentos: 0,
    };

    it("displays 'Despesas consomem' when revenue > 0 and handles 0 revenue cleanly", () => {
      const { rerender, container } = render(
        <MonthlyComparisonCard
          data={{
            ...baseData,
            totalEntradasCentavos: 10000,
            totalEntradasBRL: "R$ 100,00",
            saldoLiquidoCentavos: 5000,
            saldoLiquidoBRL: "R$ 50,00",
          }}
        />
      );

      expect(container.textContent).toContain("Despesas consomem 50%");

      rerender(<MonthlyComparisonCard data={baseData} />);
      expect(container.textContent).not.toContain("100% da receita bruta");
      expect(container.textContent).toMatch(/Sem receita registrada/i);
    });
  });

  describe("ExpenseListTable", () => {
    it("uses inline confirmation without calling window.confirm", async () => {
      const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true);
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      });
      vi.stubGlobal("fetch", fetchMock);
      const onDeleted = vi.fn();

      render(
        <ExpenseListTable
          despesas={[
            {
              id: "exp-1",
              descricao: "Aluguel",
              categoria: "CONTAS_FIXAS",
              categoriaLabel: "Contas Fixas",
              valorCentavos: 120000,
              valorBRL: "R$ 1.200,00",
              mesAno: "2026-03",
              dataPagamento: "2026-03-05",
              criadoEm: "2026-03-05T12:00:00.000Z",
            },
          ]}
          onExpenseDeleted={onDeleted}
        />
      );

      const deleteButtons = screen.getAllByRole("button", { name: /Excluir/i });
      fireEvent.click(deleteButtons[0]);

      expect(confirmSpy).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();

      const confirmInlineBtn = screen.getAllByRole("button", { name: /Confirmar/i })[0];
      fireEvent.click(confirmInlineBtn);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledWith("/api/despesas?id=exp-1", {
          method: "DELETE",
        });
      });
      await waitFor(() => {
        expect(onDeleted).toHaveBeenCalledTimes(1);
      });
    });
  });
});
