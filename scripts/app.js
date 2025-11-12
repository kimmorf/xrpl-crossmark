const DESTINATION_ACCOUNT = "r4ftqGZEM3WpddyoXeEJr5u3t556crbkCB";
const XRP_PRICE_ENDPOINT = "https://min-api.cryptocompare.com/data/price?fsym=XRP&tsyms=BRL";
const OFFERS = [
  {
    id: "starter",
    title: "Plano Básico",
    description: "Acesso introdutório ao serviço XRPL com suporte em horário comercial.",
    priceBRL: 89.9,
  },
  {
    id: "business",
    title: "Plano Profissional",
    description: "Inclui integrações personalizadas e relatórios semanais do XRPL.",
    priceBRL: 259.9,
  },
  {
    id: "enterprise",
    title: "Plano Corporativo",
    description: "Consultoria dedicada e monitoramento 24/7 para grandes operações.",
    priceBRL: 749.0,
  },
];

const state = {
  xrpPriceBRL: null,
  crossmarkClient: null,
};

const rateOutput = document.getElementById("rate-output");
const refreshButton = document.getElementById("refresh-rate");
const offersContainer = document.getElementById("offers-container");

function formatBRL(value) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    minimumFractionDigits: 2,
  }).format(value);
}

function formatXRP(value) {
  return `${value.toFixed(6)} XRP`;
}

function formatDrops(value) {
  return `${value.toLocaleString("pt-BR")}`;
}

function toDrops(amountXrp) {
  return Math.round(amountXrp * 1_000_000);
}

function getCrossmarkFromWindow() {
  if (window.CrossmarkSDK?.Crossmark) {
    return new window.CrossmarkSDK.Crossmark();
  }

  if (window.crossmark?.signAndSubmit || window.crossmark?.request) {
    return window.crossmark;
  }

  return null;
}

async function ensureCrossmarkClient() {
  if (state.crossmarkClient) {
    return state.crossmarkClient;
  }

  const client = getCrossmarkFromWindow();

  if (!client) {
    return null;
  }

  state.crossmarkClient = client;

  if (typeof client.getSession === "function") {
    try {
      const session = await client.getSession();
      if (!session?.account && typeof client.signIn === "function") {
        await client.signIn();
      }
    } catch (error) {
      console.warn("Não foi possível iniciar sessão automaticamente no CROSSMARK", error);
    }
  }

  return client;
}

async function fetchXrpPrice() {
  rateOutput.textContent = "Atualizando cotação do XRP...";
  rateOutput.className = "rate-output";

  try {
    const response = await fetch(XRP_PRICE_ENDPOINT);

    if (!response.ok) {
      throw new Error(`Falha ao obter cotação (HTTP ${response.status})`);
    }

    const data = await response.json();

    if (typeof data.BRL !== "number" || Number.isNaN(data.BRL)) {
      throw new Error("Resposta inesperada do serviço de cotação.");
    }

    state.xrpPriceBRL = data.BRL;
    rateOutput.textContent = `1 XRP = ${formatBRL(state.xrpPriceBRL)}`;
    renderOffers();
  } catch (error) {
    console.error(error);
    rateOutput.textContent = `Erro ao atualizar cotação: ${error.message ?? error}`;
    rateOutput.classList.add("rate-output--error");
  }
}

function renderOffers() {
  offersContainer.innerHTML = "";

  OFFERS.forEach((offer) => {
    const offerCard = document.createElement("article");
    offerCard.className = "offer-card";

    const title = document.createElement("h3");
    title.className = "offer-title";
    title.textContent = offer.title;

    const description = document.createElement("p");
    description.className = "offer-description";
    description.textContent = offer.description;

    const prices = document.createElement("div");
    prices.className = "offer-prices";

    const brlLine = document.createElement("span");
    brlLine.textContent = `Valor em BRL: ${formatBRL(offer.priceBRL)}`;
    prices.appendChild(brlLine);

    if (state.xrpPriceBRL) {
      const xrpAmount = offer.priceBRL / state.xrpPriceBRL;
      const drops = toDrops(xrpAmount);

      const xrpLine = document.createElement("span");
      xrpLine.textContent = `Equivalente em XRP: ${formatXRP(xrpAmount)}`;
      prices.appendChild(xrpLine);

      const dropsLine = document.createElement("span");
      dropsLine.textContent = `Valor em drops: ${formatDrops(drops)} drops`;
      prices.appendChild(dropsLine);
    } else {
      const loadingLine = document.createElement("span");
      loadingLine.textContent = "Cotação ainda não disponível";
      prices.appendChild(loadingLine);
    }

    const payButton = document.createElement("button");
    payButton.type = "button";
    payButton.className = "pay-button";
    payButton.textContent = "Pagar com CROSSMARK";
    payButton.addEventListener("click", () => handlePay(offer, payButton));
    payButton.disabled = !state.xrpPriceBRL;

    const statusMessage = document.createElement("div");
    statusMessage.className = "status-message";
    statusMessage.dataset.offerStatus = offer.id;

    offerCard.append(title, description, prices, payButton, statusMessage);
    offersContainer.appendChild(offerCard);
  });
}

async function handlePay(offer, button) {
  const statusElement = offersContainer.querySelector(
    `[data-offer-status="${offer.id}"]`
  );

  if (!state.xrpPriceBRL) {
    statusElement.textContent = "Aguarde a cotação do XRP ser carregada.";
    statusElement.className = "status-message status-message--error";
    return;
  }

  button.disabled = true;
  statusElement.textContent = "Solicitando assinatura no CROSSMARK...";
  statusElement.className = "status-message";

  try {
    const crossmarkClient = await ensureCrossmarkClient();

    if (!crossmarkClient) {
      statusElement.textContent =
        "CROSSMARK não detectado. Instale a extensão e recarregue a página.";
      statusElement.className = "status-message status-message--error";
      return;
    }

    const amountXrp = offer.priceBRL / state.xrpPriceBRL;
    const dropsValue = toDrops(amountXrp);

    const paymentPayload = {
      TransactionType: "Payment",
      Destination: DESTINATION_ACCOUNT,
      Amount: dropsValue.toString(),
    };

    let response;

    if (typeof crossmarkClient.signAndSubmitAndWait === "function") {
      response = await crossmarkClient.signAndSubmitAndWait(paymentPayload);
    } else if (typeof crossmarkClient.signAndSubmit === "function") {
      response = await crossmarkClient.signAndSubmit(paymentPayload);
    } else if (typeof crossmarkClient.sign === "function") {
      response = await crossmarkClient.sign(paymentPayload);
    } else if (typeof crossmarkClient.request === "function") {
      response = await crossmarkClient.request({
        method: "signAndSubmit",
        payload: paymentPayload,
      });
    } else {
      throw new Error("A API do CROSSMARK não expôs métodos de assinatura.");
    }

    const transactionHash =
      response?.result?.hash || response?.meta?.transaction_hash || response?.hash;

    if (transactionHash) {
      const explorerUrl = `https://livenet.xrpl.org/transactions/${transactionHash}`;
      statusElement.innerHTML = `Pagamento enviado! Hash: <span class="tx-hash">${transactionHash}</span>. <a href="${explorerUrl}" target="_blank" rel="noreferrer">Ver no XRPL Explorer</a>`;
    } else {
      statusElement.textContent = "Pagamento enviado!";
    }

    statusElement.className = "status-message status-message--success";
  } catch (error) {
    console.error(error);
    statusElement.textContent = `Falha ao enviar pagamento: ${error.message ?? error}`;
    statusElement.className = "status-message status-message--error";
  } finally {
    button.disabled = false;
  }
}

refreshButton.addEventListener("click", () => fetchXrpPrice());

renderOffers();
fetchXrpPrice();

window.addEventListener("load", () => {
  ensureCrossmarkClient();
});
