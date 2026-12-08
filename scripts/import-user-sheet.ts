import * as XLSX from "xlsx";
import prisma from "../src/lib/prisma";
import { supabase } from "../src/lib/supabase";

const filePath = process.argv[2] || "planilha_atualizada.xlsx";
const wb = XLSX.readFile(filePath);

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function toCentavos(val: any): number {
  if (
    val === null ||
    val === undefined ||
    val === "" ||
    (typeof val === "string" && (val.includes("#REF") || val.includes("feriado")))
  ) {
    return 0;
  }
  if (typeof val === "number") return Math.round(val * 100);
  if (typeof val === "string") {
    const cleaned = val
      .replace(/R\$/g, "")
      .replace(/\s/g, "")
      .replace(/\./g, "")
      .replace(/,/g, ".");
    const num = parseFloat(cleaned);
    return isNaN(num) ? 0 : Math.round(num * 100);
  }
  return 0;
}

const MONTH_NAME_MAP: Record<string, { num: string; label: string }> = {
  janeiro: { num: "01", label: "Janeiro" },
  fevereiro: { num: "02", label: "Fevereiro" },
  marco: { num: "03", label: "Março" },
  abril: { num: "04", label: "Abril" },
  maio: { num: "05", label: "Maio" },
  junho: { num: "06", label: "Junho" },
  julho: { num: "07", label: "Julho" },
  agosto: { num: "08", label: "Agosto" },
  setembro: { num: "09", label: "Setembro" },
  outubro: { num: "10", label: "Outubro" },
  novembro: { num: "11", label: "Novembro" },
  dezembro: { num: "12", label: "Dezembro" },
};

function normalizeMonthKey(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/m[eê]s/g, "")
    .trim();
}

interface DailyRecord {
  data: string;
  valorCartaoCentavos: number;
  valorDinheiroCentavos: number;
  totalDiarioCentavos: number;
  observacoes?: string;
}

function parseCellDate(dVal: any): string {
  if (!dVal) return "";
  if (typeof dVal === "number") {
    const dateObj = XLSX.SSF.parse_date_code(dVal);
    if (dateObj) {
      return `${dateObj.y}-${pad2(dateObj.m)}-${pad2(dateObj.d)}`;
    }
  } else if (typeof dVal === "string") {
    const match = dVal.trim().match(/^(\d{1,2})-([A-Za-z]{3})$/);
    if (match) {
      const day = parseInt(match[1], 10);
      const mStr = match[2];
      const MONTHS: Record<string, number> = {
        Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6,
        Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12,
      };
      const month = MONTHS[mStr];
      if (month) {
        return `2026-${pad2(month)}-${pad2(day)}`;
      }
    }
  }
  return "";
}

async function main() {
  console.log(`=== INICIANDO IMPORTAÇÃO DA PLANILHA: ${filePath} ===`);

  // 1. Limpar lançamentos e notas fiscais existentes no SQLite local para inserção fiel à planilha
  await prisma.historicoBaixa.deleteMany({});
  await prisma.lancamentoDiario.deleteMany({});
  await prisma.notaFiscalMensal.deleteMany({});

  const s1 = wb.Sheets["Planilha1"];
  const r1 = XLSX.utils.sheet_to_json(s1, { header: 1, raw: true }) as any[][];

  const dailyMap = new Map<string, DailyRecord>();

  // Bloco 1: Semanais de Março
  const c1 = toCentavos(r1[1]?.[1]);
  if (c1 > 0) {
    dailyMap.set("2026-03-07", {
      data: "2026-03-07",
      valorCartaoCentavos: c1,
      valorDinheiroCentavos: 0,
      totalDiarioCentavos: c1,
      observacoes: "Fechamento Cartão (01/03 a 07/03/26)",
    });
  }

  const c2 = toCentavos(r1[1]?.[2]);
  if (c2 > 0) {
    dailyMap.set("2026-03-14", {
      data: "2026-03-14",
      valorCartaoCentavos: c2,
      valorDinheiroCentavos: 0,
      totalDiarioCentavos: c2,
      observacoes: "Fechamento Cartão (09/03 a 14/03/26)",
    });
  }

  // Bloco 1: Diários
  const dates1 = (r1[0] as any[]) || [];
  const cartao1 = (r1[1] as any[]) || [];
  const dinheiro1 = (r1[2] as any[]) || [];
  const total1 = (r1[3] as any[]) || [];

  for (let col = 3; col < dates1.length; col++) {
    const isoDate = parseCellDate(dates1[col]);
    if (!isoDate) continue;

    const cVal = toCentavos(cartao1[col]);
    let dMoney = toCentavos(dinheiro1[col]);
    const tVal = toCentavos(total1[col]);

    // Caso especial verificado: 06/04/2026 continha Total 734.75 mas colunas C/D em branco
    if (cVal === 0 && dMoney === 0 && tVal > 0) {
      dMoney = tVal;
    }

    if (cVal > 0 || dMoney > 0) {
      const existing = dailyMap.get(isoDate);
      if (existing) {
        existing.valorCartaoCentavos += cVal;
        existing.valorDinheiroCentavos += dMoney;
        existing.totalDiarioCentavos = existing.valorCartaoCentavos + existing.valorDinheiroCentavos;
      } else {
        dailyMap.set(isoDate, {
          data: isoDate,
          valorCartaoCentavos: cVal,
          valorDinheiroCentavos: dMoney,
          totalDiarioCentavos: cVal + dMoney,
        });
      }
    }
  }

  // Bloco 2: Diários (Setembro a Dezembro+)
  const dates2 = (r1[7] as any[]) || [];
  const cartao2 = (r1[8] as any[]) || [];
  const dinheiro2 = (r1[9] as any[]) || [];

  for (let col = 1; col < dates2.length; col++) {
    const isoDate = parseCellDate(dates2[col]);
    if (!isoDate) continue;

    const cVal = toCentavos(cartao2[col]);
    const dMoney = toCentavos(dinheiro2[col]);

    if (cVal > 0 || dMoney > 0) {
      const existing = dailyMap.get(isoDate);
      if (existing) {
        existing.valorCartaoCentavos += cVal;
        existing.valorDinheiroCentavos += dMoney;
        existing.totalDiarioCentavos = existing.valorCartaoCentavos + existing.valorDinheiroCentavos;
      } else {
        dailyMap.set(isoDate, {
          data: isoDate,
          valorCartaoCentavos: cVal,
          valorDinheiroCentavos: dMoney,
          totalDiarioCentavos: cVal + dMoney,
        });
      }
    }
  }

  // Gravar lançamentos diários no SQLite local
  const sortedRecords = Array.from(dailyMap.values()).sort((a, b) => a.data.localeCompare(b.data));
  console.log(`Inserindo ${sortedRecords.length} lançamentos diários de caixa no SQLite...`);
  const insertedLancamentos = [];
  for (const r of sortedRecords) {
    const created = await prisma.lancamentoDiario.create({
      data: {
        data: r.data,
        valorCartaoCentavos: r.valorCartaoCentavos,
        valorDinheiroCentavos: r.valorDinheiroCentavos,
        totalDiarioCentavos: r.totalDiarioCentavos,
        observacoes: r.observacoes ?? null,
      },
    });
    insertedLancamentos.push(created);
  }

  // 2. Importar Aba 2: Entradasaida (Notas Fiscais de Entrada)
  console.log("\nImportando valores de Notas Fiscais da aba Entradasaida...");
  const s2 = wb.Sheets["Entradasaida"];
  const r2 = XLSX.utils.sheet_to_json(s2, { header: 1, raw: true }) as any[][];
  const headerRow = (r2[0] as any[]) || [];
  const insertedNFs = [];

  for (let col = 0; col < headerRow.length; col++) {
    const cellTitle = headerRow[col];
    if (typeof cellTitle !== "string" || !cellTitle.trim()) continue;
    const key = normalizeMonthKey(cellTitle);
    const monthInfo = MONTH_NAME_MAP[key];
    if (!monthInfo) continue;

    const mesAno = `2026-${monthInfo.num}`;
    const rawVal = r2[1]?.[col + 1];
    const centavos = toCentavos(rawVal);

    if (centavos > 0) {
      const saved = await prisma.notaFiscalMensal.upsert({
        where: { mesAno },
        create: {
          mesAno,
          valorCentavos: centavos,
          observacoes: `Nota Fiscal de Entrada - Mês de ${monthInfo.label}`,
        },
        update: {
          valorCentavos: centavos,
          observacoes: `Nota Fiscal de Entrada - Mês de ${monthInfo.label}`,
        },
      });
      insertedNFs.push(saved);
      console.log(`  ✓ NF ${mesAno} (${monthInfo.label}): R$ ${(centavos / 100).toFixed(2)}`);
    }
  }

  // 3. Sincronizar estado limpo com Supabase online
  if (supabase) {
    console.log("\nSincronizando estado limpo com o Supabase online...");
    // Limpa registros antigos/teste em tabelas transacionais antes de subir o espelho fiel
    await supabase.from("historico_baixas").delete().neq("id", "");
    await supabase.from("despesas_mensais").delete().neq("id", "");
    await supabase.from("lancamentos_diarios").delete().neq("id", "");
    await supabase.from("notas_fiscais_mensais").delete().neq("id", "");

    // Limpa produtos de teste extras no Supabase que não existam no catálogo local
    const localProds = await prisma.produtoEstoque.findMany();
    const localProdIds = new Set(localProds.map((p) => p.id));
    const { data: sbProds } = await supabase.from("produtos_estoque").select("id").range(0, 5000);
    const idsToDelete = (sbProds || []).map((p) => p.id).filter((id) => !localProdIds.has(id));
    for (let i = 0; i < idsToDelete.length; i += 100) {
      const chunk = idsToDelete.slice(i, i + 100);
      await supabase.from("produtos_estoque").delete().in("id", chunk);
    }
    if (idsToDelete.length > 0) {
      console.log(`  ✓ Removidos ${idsToDelete.length} produtos de teste/obsoletos do Supabase.`);
    }

    // Sobe lançamentos diários em lotes
    for (let i = 0; i < insertedLancamentos.length; i += 100) {
      const chunk = insertedLancamentos.slice(i, i + 100).map((l) => ({
        id: l.id,
        data: l.data,
        valor_cartao_centavos: l.valorCartaoCentavos,
        valor_dinheiro_centavos: l.valorDinheiroCentavos,
        total_diario_centavos: l.totalDiarioCentavos,
        observacoes: l.observacoes,
        criado_em: l.criadoEm.toISOString(),
      }));
      const { error } = await supabase.from("lancamentos_diarios").upsert(chunk);
      if (error) throw new Error(`Erro Supabase lancamentos_diarios: ${error.message}`);
    }

    // Sobe notas fiscais
    if (insertedNFs.length > 0) {
      const nfChunk = insertedNFs.map((n) => ({
        id: n.id,
        mes_ano: n.mesAno,
        valor_centavos: n.valorCentavos,
        observacoes: n.observacoes,
        criado_em: n.criadoEm.toISOString(),
        atualizado_em: n.atualizadoEm.toISOString(),
      }));
      const { error } = await supabase.from("notas_fiscais_mensais").upsert(nfChunk);
      if (error) throw new Error(`Erro Supabase notas_fiscais_mensais: ${error.message}`);
    }

    console.log("  ✓ Supabase sincronizado com sucesso!");
  }

  console.log("\n=== IMPORTAÇÃO FINALIZADA COM SUCESSO! ===");
  const totalLancamentos = await prisma.lancamentoDiario.count();
  const totalNFs = await prisma.notaFiscalMensal.count();
  console.log({ totalLancamentos, totalNFs });
}

main()
  .catch((err) => {
    console.error("Erro na importação:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
