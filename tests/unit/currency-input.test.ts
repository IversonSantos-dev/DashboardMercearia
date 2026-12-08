import { describe, it, expect } from "vitest";
import {
  MAX_MONETARY_CENTAVOS,
  normalizeCurrencyInput,
  parseCurrencyInputToCentavos,
  formatCentavosForInput,
} from "@/lib/currency-input";

describe("currency-input (Reais-First Monetary Input Engine)", () => {
  describe("normalizeCurrencyInput - Reais-first integer typing", () => {
    it("interprets integer digits as reais (1 -> 100, 10 -> 1000, 150 -> 15000)", () => {
      expect(normalizeCurrencyInput("1")).toEqual({
        rawText: "1",
        centavos: 100,
        accepted: true,
      });
      expect(normalizeCurrencyInput("10")).toEqual({
        rawText: "10",
        centavos: 1000,
        accepted: true,
      });
      expect(normalizeCurrencyInput("150")).toEqual({
        rawText: "150",
        centavos: 15000,
        accepted: true,
      });
    });
  });

  describe("normalizeCurrencyInput - Comma & dot decimal entry", () => {
    it("parses comma and dot decimals to centavos and normalizes separator to comma", () => {
      expect(normalizeCurrencyInput("10,5")).toEqual({
        rawText: "10,5",
        centavos: 1050,
        accepted: true,
      });
      expect(normalizeCurrencyInput("10,50")).toEqual({
        rawText: "10,50",
        centavos: 1050,
        accepted: true,
      });
      expect(normalizeCurrencyInput("10.50")).toEqual({
        rawText: "10,50",
        centavos: 1050,
        accepted: true,
      });
    });

    it("preserves trailing decimal separator during live typing (10, -> rawText: '10,', centavos: 1000)", () => {
      expect(normalizeCurrencyInput("10,")).toEqual({
        rawText: "10,",
        centavos: 1000,
        accepted: true,
      });
      expect(normalizeCurrencyInput("10.")).toEqual({
        rawText: "10,",
        centavos: 1000,
        accepted: true,
      });
    });

    it("prepends '0' when user starts typing with a decimal separator (,5 or .05)", () => {
      expect(normalizeCurrencyInput(",5")).toEqual({
        rawText: "0,5",
        centavos: 50,
        accepted: true,
      });
      expect(normalizeCurrencyInput(".05")).toEqual({
        rawText: "0,05",
        centavos: 5,
        accepted: true,
      });
    });
  });

  describe("normalizeCurrencyInput - Multiple separators & >2 decimals", () => {
    it("ignores extra decimal separators after the first one", () => {
      expect(normalizeCurrencyInput("10,5,")).toEqual({
        rawText: "10,5",
        centavos: 1050,
        accepted: true,
      });
      expect(normalizeCurrencyInput("10.5.2")).toEqual({
        rawText: "10,52",
        centavos: 1052,
        accepted: true,
      });
    });

    it("truncates decimals beyond 2 digits without rounding", () => {
      expect(normalizeCurrencyInput("10,509")).toEqual({
        rawText: "10,50",
        centavos: 1050,
        accepted: true,
      });
      expect(normalizeCurrencyInput("10,503")).toEqual({
        rawText: "10,50",
        centavos: 1050,
        accepted: true,
      });
    });
  });

  describe("normalizeCurrencyInput - Leading zeros normalization", () => {
    it("collapses redundant leading zeros while preserving '0' before decimal comma", () => {
      expect(normalizeCurrencyInput("00")).toEqual({
        rawText: "0",
        centavos: 0,
        accepted: true,
      });
      expect(normalizeCurrencyInput("05")).toEqual({
        rawText: "5",
        centavos: 500,
        accepted: true,
      });
      expect(normalizeCurrencyInput("0,50")).toEqual({
        rawText: "0,50",
        centavos: 50,
        accepted: true,
      });
      expect(normalizeCurrencyInput("00,50")).toEqual({
        rawText: "0,50",
        centavos: 50,
        accepted: true,
      });
    });
  });

  describe("normalizeCurrencyInput - Pasted formatted strings & signs", () => {
    it("parses Brazilian and US formatted pasted currency strings", () => {
      const brlPasted = normalizeCurrencyInput("R$ 1.234,56");
      expect(brlPasted.accepted).toBe(true);
      expect(brlPasted.centavos).toBe(123456);

      const usPasted = normalizeCurrencyInput("1,234.56");
      expect(usPasted.accepted).toBe(true);
      expect(usPasted.centavos).toBe(123456);
    });

    it("parses multi-dot integer thousand groupings when within limit", () => {
      const largePasted = normalizeCurrencyInput("1.234.567", Number.MAX_SAFE_INTEGER);
      expect(largePasted.accepted).toBe(true);
      expect(largePasted.centavos).toBe(123456700);
    });

    it("strips negative signs to enforce non-negative UI values", () => {
      expect(normalizeCurrencyInput("-10,50")).toEqual({
        rawText: "10,50",
        centavos: 1050,
        accepted: true,
      });
    });
  });

  describe("normalizeCurrencyInput - Max limit & empty/whitespace", () => {
    it("rejects inputs exceeding maxCentavos with accepted: false", () => {
      expect(MAX_MONETARY_CENTAVOS).toBe(100_000_000);
      expect(normalizeCurrencyInput("1000000").accepted).toBe(true);
      expect(normalizeCurrencyInput("1000000").centavos).toBe(100_000_000);

      const overLimit = normalizeCurrencyInput("1000000,01");
      expect(overLimit.accepted).toBe(false);

      const wayOverLimit = normalizeCurrencyInput("1.234.567");
      expect(wayOverLimit.accepted).toBe(false);
    });

    it("handles empty and whitespace-only strings cleanly", () => {
      expect(normalizeCurrencyInput("")).toEqual({
        rawText: "",
        centavos: 0,
        accepted: true,
      });
      expect(normalizeCurrencyInput("   \u00A0  ")).toEqual({
        rawText: "",
        centavos: 0,
        accepted: true,
      });
    });
  });

  describe("parseCurrencyInputToCentavos & formatCentavosForInput", () => {
    it("parses valid strings to integer centavos and returns 0 for empty/over-limit", () => {
      expect(parseCurrencyInputToCentavos("")).toBe(0);
      expect(parseCurrencyInputToCentavos("10")).toBe(1000);
      expect(parseCurrencyInputToCentavos("10,50")).toBe(1050);
      expect(parseCurrencyInputToCentavos("10.5")).toBe(1050);
      expect(parseCurrencyInputToCentavos("R$ 1.234,56")).toBe(123456);
      expect(parseCurrencyInputToCentavos("999999999")).toBe(0);
    });

    it("formats positive centavos for input and returns empty string for <= 0", () => {
      expect(formatCentavosForInput(0)).toBe("");
      expect(formatCentavosForInput(-100)).toBe("");
      expect(formatCentavosForInput(5)).toBe("0,05");
      expect(formatCentavosForInput(1000)).toBe("10,00");
      expect(formatCentavosForInput(1050)).toBe("10,50");
      expect(formatCentavosForInput(123456)).toBe("1234,56");
    });
  });
});
