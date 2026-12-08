import { brlToCentavos, formatDecimalBRL } from "@/modules/currency";

export const MAX_MONETARY_CENTAVOS = 100_000_000; // R$ 1.000.000,00

export interface CurrencyInputResult {
  rawText: string;
  centavos: number;
  accepted: boolean;
}

/**
 * Normaliza a entrada de texto monetário com digitação do real para os centavos.
 * Exemplos:
 * - "10" -> { rawText: "10", centavos: 1000, accepted: true }
 * - "10," -> { rawText: "10,", centavos: 1000, accepted: true }
 * - "10,5" -> { rawText: "10,5", centavos: 1050, accepted: true }
 * - "10.50" -> { rawText: "10,50", centavos: 1050, accepted: true }
 * - "R$ 1.234,56" -> { rawText: "1234,56", centavos: 123456, accepted: true }
 */
export function normalizeCurrencyInput(
  input: string,
  maxCentavos: number = MAX_MONETARY_CENTAVOS
): CurrencyInputResult {
  if (!input || !input.trim()) {
    return { rawText: "", centavos: 0, accepted: true };
  }

  // Strip currency symbols, signs, whitespace, and any non-numeric/separator chars
  const cleaned = input
    .replace(/\u00A0/g, " ")
    .replace(/(R\$|BRL|\$)/gi, "")
    .replace(/[+-]/g, "")
    .replace(/\s+/g, "")
    .replace(/[^0-9.,]/g, "");

  if (!cleaned) {
    return { rawText: "", centavos: 0, accepted: true };
  }

  // Handle pasted formatted strings containing both "." and ","
  if (cleaned.includes(".") && cleaned.includes(",")) {
    const isBrazilianFormatted = /^\d{1,3}(\.\d{3})+,\d+$/.test(cleaned);
    const isInternationalFormatted = /^\d{1,3}(,\d{3})+\.\d+$/.test(cleaned);

    if (isBrazilianFormatted || isInternationalFormatted) {
      try {
        const cents = brlToCentavos(cleaned);
        if (!Number.isSafeInteger(cents) || cents < 0 || cents > maxCentavos) {
          return { rawText: "", centavos: 0, accepted: false };
        }
        return {
          rawText: cents === 0 ? "0,00" : formatDecimalBRL(cents),
          centavos: cents,
          accepted: true,
        };
      } catch {
        // Fall through to live typing normalization
      }
    }
  }

  // Handle pasted formatted integer strings with multiple thousand "." (e.g. "1.234.567")
  if (!cleaned.includes(",") && /^\d{1,3}(\.\d{3}){2,}$/.test(cleaned)) {
    const intOnly = cleaned.replace(/\./g, "");
    const reais = parseInt(intOnly, 10);
    const total = reais * 100;
    if (!Number.isSafeInteger(total) || total > maxCentavos) {
      return { rawText: "", centavos: 0, accepted: false };
    }
    return {
      rawText: intOnly.replace(/^0+(?=\d)/, "") || "0",
      centavos: total,
      accepted: true,
    };
  }

  // Live typing normalization (reais-to-centavos):
  // First "." or "," becomes canonical ","; subsequent separators are ignored.
  let canonical = "";
  let hasSeparator = false;
  for (const ch of cleaned) {
    if (ch === "." || ch === ",") {
      if (!hasSeparator) {
        canonical += ",";
        hasSeparator = true;
      }
    } else {
      canonical += ch;
    }
  }

  const sepIndex = canonical.indexOf(",");
  let intPart = sepIndex === -1 ? canonical : canonical.slice(0, sepIndex);
  let decPart = sepIndex === -1 ? "" : canonical.slice(sepIndex + 1);

  if (intPart === "") {
    intPart = "0";
  } else {
    intPart = intPart.replace(/^0+(?=\d)/, "");
  }

  if (decPart.length > 2) {
    decPart = decPart.slice(0, 2);
  }

  const reais = parseInt(intPart, 10);
  const cents =
    decPart.length === 0
      ? 0
      : decPart.length === 1
        ? parseInt(decPart, 10) * 10
        : parseInt(decPart, 10);

  if (Number.isNaN(reais) || Number.isNaN(cents)) {
    return { rawText: "", centavos: 0, accepted: true };
  }

  const total = reais * 100 + cents;
  if (!Number.isSafeInteger(total) || total > maxCentavos) {
    return { rawText: "", centavos: 0, accepted: false };
  }

  const rawText = hasSeparator ? `${intPart},${decPart}` : intPart;

  return {
    rawText,
    centavos: total === 0 ? 0 : total,
    accepted: true,
  };
}

/**
 * Converte o texto do input monetário diretamente para centavos inteiros.
 */
export function parseCurrencyInputToCentavos(
  input: string,
  maxCentavos: number = MAX_MONETARY_CENTAVOS
): number {
  const result = normalizeCurrencyInput(input, maxCentavos);
  return result.accepted ? result.centavos : 0;
}

/**
 * Formata centavos inteiros para exibição inicial/blur em inputs monetários (ex: 1000 -> "10,00").
 */
export function formatCentavosForInput(centavos: number): string {
  if (!Number.isFinite(centavos) || centavos <= 0) {
    return "";
  }
  const safeCentavos = Number.isSafeInteger(centavos)
    ? centavos
    : Math.round(centavos);
  if (safeCentavos <= 0) {
    return "";
  }
  return formatDecimalBRL(safeCentavos);
}
