// @vitest-environment jsdom
import React, { useState } from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import { BaixaForm } from "@/components/caixa/BaixaForm";
import { NotaFiscalCard } from "@/components/financeiro/NotaFiscalCard";
import { ExpenseModal } from "@/components/financeiro/ExpenseModal";
import type { FormaPagamento } from "@/components/caixa/types";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

function ControlledBaixaForm({
  initialCentavos = 0,
  onSearch = vi.fn(),
}: {
  initialCentavos?: number;
  onSearch?: () => void;
}) {
  const [valorAlvoCentavos, setValorAlvoCentavos] = useState(initialCentavos);
  const [formaPagamento, setFormaPagamento] = useState<FormaPagamento>("CARTAO");
  const [dataLancamento, setDataLancamento] = useState("2026-03-10");

  return (
    <div>
      <output data-testid="target-centavos">{valorAlvoCentavos}</output>
      <BaixaForm
        valorAlvoCentavos={valorAlvoCentavos}
        setValorAlvoCentavos={setValorAlvoCentavos}
        formaPagamento={formaPagamento}
        setFormaPagamento={setFormaPagamento}
        dataLancamento={dataLancamento}
        setDataLancamento={setDataLancamento}
        onBuscarSugestao={onSearch}
        isLoading={false}
      />
    </div>
  );
}

describe("Monetary Forms UI (R3 Reais-to-Centavos)", () => {
  describe("BaixaForm", () => {
    it("interprets typing '10' as 1000 centavos (R$ 10,00) and '10,50' / '10.50' as 1050 centavos", () => {
      const { container } = render(<ControlledBaixaForm />);
      const input = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
      expect(input).toBeTruthy();

      fireEvent.change(input, { target: { value: "10" } });
      expect(screen.getByTestId("target-centavos").textContent).toBe("1000");
      expect(input.value).toBe("10");
      expect(container.textContent).toMatch(/R\$\s*10,00/);

      fireEvent.change(input, { target: { value: "10,50" } });
      expect(screen.getByTestId("target-centavos").textContent).toBe("1050");
      expect(input.value).toBe("10,50");
      expect(container.textContent).toMatch(/R\$\s*10,50/);

      fireEvent.change(input, { target: { value: "10.50" } });
      expect(screen.getByTestId("target-centavos").textContent).toBe("1050");
      expect(input.value).toBe("10,50");
    });

    it("updates display to '15,00' when clicking +R$ 5 quick adder after typing '10'", () => {
      const { container } = render(<ControlledBaixaForm />);
      const input = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;

      fireEvent.change(input, { target: { value: "10" } });
      const addFiveBtn = screen.getByRole("button", { name: /\+R\$\s*5\b/i });
      fireEvent.click(addFiveBtn);

      expect(screen.getByTestId("target-centavos").textContent).toBe("1500");
      expect(input.value).toBe("15,00");
    });

    it("clears input on 'Limpar' even when user typed '0' or '0,00'", () => {
      const { container } = render(<ControlledBaixaForm />);
      const input = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;

      fireEvent.change(input, { target: { value: "0" } });
      expect(input.value).toBe("0");
      expect(screen.getByTestId("target-centavos").textContent).toBe("0");

      const clearBtn = screen.getByRole("button", { name: /limpar/i });
      fireEvent.click(clearBtn);
      expect(input.value).toBe("");
      expect(screen.getByTestId("target-centavos").textContent).toBe("0");

      fireEvent.change(input, { target: { value: "0,00" } });
      expect(input.value).toBe("0,00");
      fireEvent.click(screen.getByRole("button", { name: /limpar/i }));
      expect(input.value).toBe("");
    });

    it("formats '10' to '10,00' on blur", () => {
      const { container } = render(<ControlledBaixaForm />);
      const input = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;

      fireEvent.change(input, { target: { value: "10" } });
      expect(input.value).toBe("10");

      fireEvent.blur(input);
      expect(input.value).toBe("10,00");
      expect(screen.getByTestId("target-centavos").textContent).toBe("1000");
    });
  });

  describe("NotaFiscalCard", () => {
    it("pre-fills formatted BRL ('120,00'), saves 25000 on '250', and cancels on Escape", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      });
      vi.stubGlobal("fetch", fetchMock);
      const onUpdated = vi.fn();

      const { container } = render(
        <NotaFiscalCard
          mesAno="2026-03"
          totalSaidasCentavos={30000}
          totalSaidasBRL="R$ 300,00"
          notaFiscalCentavos={12000}
          notaFiscalBRL="R$ 120,00"
          onNotaFiscalUpdated={onUpdated}
        />
      );

      fireEvent.click(screen.getByRole("button", { name: /Editar Valor de NF/i }));
      const input = container.querySelector('input[type="text"]') as HTMLInputElement;
      expect(input).toBeTruthy();
      expect(input.value).toBe("120,00");

      fireEvent.change(input, { target: { value: "250" } });
      expect(input.value).toBe("250");

      const saveBtn = screen.getByTitle("Salvar");
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(1);
      });

      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe("/api/financeiro/notas-fiscais");
      expect(options.method).toBe("POST");
      expect(JSON.parse(options.body)).toEqual({
        mesAno: "2026-03",
        valor: 25000,
      });
      await waitFor(() => {
        expect(onUpdated).toHaveBeenCalledTimes(1);
      });

      // Re-open edit and test Escape cancel
      fireEvent.click(screen.getByRole("button", { name: /Editar Valor de NF/i }));
      const editInputAgain = container.querySelector('input[type="text"]') as HTMLInputElement;
      expect(editInputAgain).toBeTruthy();
      fireEvent.keyDown(editInputAgain, { key: "Escape" });

      expect(container.querySelector('input[type="text"]')).toBeNull();
    });
  });

  describe("ExpenseModal", () => {
    it("submits formatted valor '45,90' to POST /api/despesas", async () => {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ success: true }),
      });
      vi.stubGlobal("fetch", fetchMock);
      const onClose = vi.fn();
      const onSuccess = vi.fn();

      const { container } = render(
        <ExpenseModal
          isOpen={true}
          onClose={onClose}
          onSuccess={onSuccess}
          defaultMesAno="2026-03"
        />
      );

      const descInput = screen.getByPlaceholderText(/Fornecedor/i) as HTMLInputElement;
      const valorInput = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;

      fireEvent.change(descInput, { target: { value: "Energia Elétrica" } });
      fireEvent.change(valorInput, { target: { value: "45,90" } });
      expect(valorInput.value).toBe("45,90");

      const form = container.querySelector("form")!;
      fireEvent.submit(form);

      await waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(1);
      });

      const [url, options] = fetchMock.mock.calls[0];
      expect(url).toBe("/api/despesas");
      expect(options.method).toBe("POST");
      const body = JSON.parse(options.body);
      expect(body.valor).toBe("45,90");
      expect(body.descricao).toBe("Energia Elétrica");
      expect(body.mesAno).toBe("2026-03");
    });

    it("shows inline validation error for 0 or empty value without calling fetch, and clears error & syncs mesAno on reopen", () => {
      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      const onClose = vi.fn();
      const onSuccess = vi.fn();

      const { container, rerender } = render(
        <ExpenseModal
          isOpen={true}
          onClose={onClose}
          onSuccess={onSuccess}
          defaultMesAno="2026-03"
        />
      );

      const descInput = screen.getByPlaceholderText(/Fornecedor/i) as HTMLInputElement;
      const valorInput = container.querySelector('input[inputmode="decimal"]') as HTMLInputElement;
      fireEvent.change(descInput, { target: { value: "Teste Zero" } });
      fireEvent.change(valorInput, { target: { value: "0" } });

      fireEvent.submit(container.querySelector("form")!);

      expect(fetchMock).not.toHaveBeenCalled();
      expect(container.textContent).toMatch(/valor maior que zero/i);

      // Close and reopen with a new defaultMesAno
      rerender(
        <ExpenseModal
          isOpen={false}
          onClose={onClose}
          onSuccess={onSuccess}
          defaultMesAno="2026-03"
        />
      );
      rerender(
        <ExpenseModal
          isOpen={true}
          onClose={onClose}
          onSuccess={onSuccess}
          defaultMesAno="2026-04"
        />
      );

      expect(container.textContent).not.toMatch(/valor maior que zero/i);
      const monthInput = container.querySelector('input[type="month"]') as HTMLInputElement;
      expect(monthInput.value).toBe("2026-04");
    });
  });
});
