/* Painel do caixa-split — sem dependências externas, sem dado sensível em log. */
"use strict";

const METHODS = [
  ["pix-chave", "Pix com chave", 35],
  ["pix-qr-estatico", "Pix QR estático", 15],
  ["ted", "TED", 10],
  ["tef", "TEF", 15],
  ["boleto", "Boleto", 15],
  ["pix-dinamico", "Pix QR dinâmico", 5],
  ["pix-automatico", "Pix Automático", 5],
];

const $ = (id) => document.getElementById(id);
const brl = (cents) =>
  (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const fmtDate = (iso) => {
  const [y, m, d] = iso.split("-");
  return `${d}/${m}/${y}`;
};

function buildMixInputs() {
  const grid = $("mixGrid");
  grid.replaceChildren();
  for (const [key, label, def] of METHODS) {
    const lab = document.createElement("label");
    const span = document.createElement("span");
    span.textContent = label;
    const input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.max = "100";
    input.value = String(def);
    input.dataset.method = key;
    input.addEventListener("input", updateMixTotal);
    lab.appendChild(span);
    lab.appendChild(input);
    grid.appendChild(lab);
  }
  updateMixTotal();
}

function updateMixTotal() {
  const total = [...document.querySelectorAll("#mixGrid input")]
    .reduce((s, el) => s + (Number(el.value) || 0), 0);
  const el = $("mixTotal");
  el.textContent = `Total do mix: ${total}% — precisa somar 100%.`;
  el.style.color = total === 100 ? "#0C4A6E" : "#dc2626";
  return total === 100;
}

function readMix() {
  const mix = {};
  for (const el of document.querySelectorAll("#mixGrid input")) {
    mix[el.dataset.method] = (Number(el.value) || 0) / 100;
  }
  return mix;
}

async function runSimulation() {
  const errorEl = $("error");
  errorEl.hidden = true;
  const apiKey = $("apiKey").value.trim();
  if (!apiKey) {
    errorEl.textContent = "Informe a chave de API (X-Api-Key) — ela é gerada no boot do servidor e guardada em data/.api-key (modo 0600).";
    errorEl.hidden = false;
    return;
  }
  // A chave fica SÓ na memória da aba (campo do formulário): nunca em
  // localStorage — armazenamento persistente em texto claro era sinalizado
  // pelo CodeQL (js/clear-text-storage-of-sensitive-data). Fechar a aba
  // esquece a chave; basta colá-la de novo (ela está em data/.api-key).
  if (!updateMixTotal()) {
    errorEl.textContent = "O mix de meios de pagamento precisa somar 100%.";
    errorEl.hidden = false;
    return;
  }

  const csv = $("csvInput").value.trim();
  const body = {
    phase: $("phase").value,
    taxDueDay: Number($("taxDueDay").value),
    creditRate: Number($("creditRate").value) / 100,
    initialCashCents: Math.round(Number($("initialCash").value) * 100),
  };
  if (csv) {
    body.csv = csv;
  } else {
    body.synthetic = {
      startDate: $("startDate").value,
      days: Number($("days").value),
      dailySalesAvg: Number($("dailySalesAvg").value),
      avgSaleCents: Math.round(Number($("avgSale").value) * 100),
      paymentMix: readMix(),
      seed: "painel",
    };
  }

  const btn = $("runBtn");
  btn.disabled = true;
  btn.textContent = "Simulando…";
  $("estado-carregando").hidden = false;
  try {
    const resp = await fetch("/v1/simulations", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Api-Key": apiKey },
      body: JSON.stringify(body),
    });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data.message || `Erro ${resp.status}`);
    }
    render(data);
  } catch (err) {
    errorEl.textContent = `Falha na simulação: ${err.message}`;
    errorEl.hidden = false;
  } finally {
    btn.disabled = false;
    btn.textContent = "Rodar simulação";
    $("estado-carregando").hidden = true;
  }
}

function render(result) {
  $("estado-vazio").hidden = true;
  $("results").hidden = false;
  const kpis = $("kpis");
  kpis.replaceChildren();
  const cards = [
    { label: "Gap máximo de capital de giro", value: brl(result.peakGapCents), sub: `pico em ${fmtDate(result.peakGapDate)}`, cls: "alert" },
    { label: "Caixa final — sem split", value: brl(result.finalBalanceNoSplitCents), sub: `${result.salesCount} vendas · ${brl(result.grossCents)} brutas`, cls: "" },
    { label: "Caixa final — com split", value: brl(result.finalBalanceSplitCents), sub: `diferença final: ${brl(result.finalGapCents)}`, cls: "" },
    { label: "Imposto retido no período", value: brl(result.totalWithheldCents), sub: `devolvido: ${brl(result.totalRefundedCents)}`, cls: "good" },
    { label: "Vendas fora da fase", value: String(result.uncoveredSalesCount), sub: `${brl(result.uncoveredSalesCents)} sem retenção`, cls: "" },
    { label: "Dias com caixa abaixo do inicial", value: String(result.daysBelowInitialCash), sub: "com split, vs. caixa inicial", cls: result.daysBelowInitialCash > 0 ? "alert" : "good" },
  ];
  for (const c of cards) {
    const div = document.createElement("div");
    div.className = `kpi ${c.cls}`;
    const l = document.createElement("div"); l.className = "label"; l.textContent = c.label;
    const v = document.createElement("div"); v.className = "value"; v.textContent = c.value;
    const s = document.createElement("div"); s.className = "sub"; s.textContent = c.sub;
    div.append(l, v, s);
    kpis.appendChild(div);
  }

  drawChart(result.daily);
  drawMonthlyChart(result.monthly);

  const tbody = document.querySelector("#monthlyTable tbody");
  tbody.replaceChildren();
  for (const m of result.monthly) {
    const tr = document.createElement("tr");
    const cells = [
      m.month,
      brl(m.grossCents),
      brl(m.withheldCents),
      brl(m.taxDueCents),
      brl(m.refundedCents),
      brl(m.receivedNoSplitCents),
      brl(m.receivedSplitCents),
      brl(m.gapEndOfMonthCents),
    ];
    for (const text of cells) {
      const td = document.createElement("td");
      td.textContent = text;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }

  const ul = $("assumptions");
  ul.replaceChildren();
  for (const a of result.assumptions) {
    const li = document.createElement("li");
    li.textContent = a;
    ul.appendChild(li);
  }
  $("meta").textContent =
    `Simulação ${result.id} · fase ${result.phaseLabel} · dados tributários v${result.taxDataVersion} · ` +
    `vencimento da guia no dia ${result.params.taxDueDay} · créditos de ${(result.params.creditRate * 100).toFixed(0)}% sobre o imposto.`;
  document.querySelector(".results").scrollIntoView({ behavior: "smooth", block: "start" });
}

function drawMonthlyChart(monthly) {
  const canvas = $("monthlyChart");
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const padL = 90, padR = 16, padT = 14, padB = 30;
  ctx.clearRect(0, 0, W, H);
  if (monthly.length === 0) return;
  const maxV = Math.max(...monthly.map((m) => m.gapEndOfMonthCents), 1);
  const y = (v) => padT + (1 - v / maxV) * (H - padT - padB);
  ctx.strokeStyle = "#E2E8F0";
  ctx.fillStyle = "#64748B";
  ctx.font = "12px sans-serif";
  ctx.textAlign = "right";
  for (let g = 0; g <= 4; g += 1) {
    const v = (maxV * g) / 4;
    ctx.beginPath();
    ctx.moveTo(padL, y(v));
    ctx.lineTo(W - padR, y(v));
    ctx.stroke();
    ctx.fillText(brl(Math.round(v)), padL - 8, y(v) + 4);
  }
  const slot = (W - padL - padR) / monthly.length;
  const barW = Math.min(64, slot * 0.6);
  ctx.textAlign = "center";
  monthly.forEach((m, i) => {
    const cx = padL + slot * i + slot / 2;
    const grad = ctx.createLinearGradient(0, y(m.gapEndOfMonthCents), 0, H - padB);
    grad.addColorStop(0, "#E4572E");
    grad.addColorStop(1, "#0C4A6E");
    ctx.fillStyle = grad;
    const top = y(m.gapEndOfMonthCents);
    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(cx - barW / 2, top, barW, H - padB - top, [6, 6, 0, 0]);
      ctx.fill();
    } else {
      ctx.fillRect(cx - barW / 2, top, barW, H - padB - top);
    }
    ctx.fillStyle = "#0F172A";
    ctx.fillText(brl(m.gapEndOfMonthCents), cx, top - 6);
    ctx.fillStyle = "#64748B";
    ctx.fillText(m.month, cx, H - 10);
  });
}

function drawChart(daily) {
  const canvas = $("chart");
  const ctx = canvas.getContext("2d");
  const W = canvas.width;
  const H = canvas.height;
  const padL = 90, padR = 16, padT = 16, padB = 34;
  ctx.clearRect(0, 0, W, H);

  const maxV = Math.max(...daily.map((d) => d.balanceNoSplitCents), 1);
  const minV = Math.min(...daily.map((d) => Math.min(d.balanceNoSplitCents, d.balanceSplitCents)), 0);
  const range = maxV - minV || 1;
  const x = (i) => padL + (i / Math.max(daily.length - 1, 1)) * (W - padL - padR);
  const y = (v) => padT + (1 - (v - minV) / range) * (H - padT - padB);

  // grade + rótulos
  ctx.strokeStyle = "#E2E8F0";
  ctx.fillStyle = "#64748B";
  ctx.font = "12px sans-serif";
  ctx.textAlign = "right";
  for (let g = 0; g <= 4; g += 1) {
    const v = minV + (range * g) / 4;
    ctx.beginPath();
    ctx.moveTo(padL, y(v));
    ctx.lineTo(W - padR, y(v));
    ctx.stroke();
    ctx.fillText(brl(Math.round(v)), padL - 8, y(v) + 4);
  }
  ctx.textAlign = "center";
  const step = Math.max(1, Math.floor(daily.length / 8));
  for (let i = 0; i < daily.length; i += step) {
    ctx.fillText(fmtDate(daily[i].date).slice(0, 5), x(i), H - 12);
  }

  // área do gap (rombo)
  ctx.beginPath();
  daily.forEach((d, i) => { if (i === 0) ctx.moveTo(x(0), y(d.balanceNoSplitCents)); else ctx.lineTo(x(i), y(d.balanceNoSplitCents)); });
  for (let i = daily.length - 1; i >= 0; i -= 1) ctx.lineTo(x(i), y(daily[i].balanceSplitCents));
  ctx.closePath();
  ctx.fillStyle = "rgba(228, 87, 46, 0.12)";
  ctx.fill();

  const line = (key, color, width) => {
    ctx.beginPath();
    daily.forEach((d, i) => { if (i === 0) ctx.moveTo(x(0), y(d[key])); else ctx.lineTo(x(i), y(d[key])); });
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  };
  line("balanceNoSplitCents", "#0C4A6E", 2.5);
  line("balanceSplitCents", "#E4572E", 2.5);
}

document.addEventListener("DOMContentLoaded", () => {
  buildMixInputs();
  $("runBtn").addEventListener("click", runSimulation);
});
