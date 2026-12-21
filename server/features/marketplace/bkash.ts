import {
  BadGatewayException,
  ServiceUnavailableException,
} from "@nestjs/common";

export class Bkash {
  isConfigured() {
    const {
      BKASH_BASE_URL,
      BKASH_APP_KEY,
      BKASH_APP_SECRET,
      BKASH_USERNAME,
      BKASH_PASSWORD,
      PUBLIC_ORIGIN,
    } = process.env;
    return Boolean(
      BKASH_BASE_URL &&
        BKASH_APP_KEY &&
        BKASH_APP_SECRET &&
        BKASH_USERNAME &&
        BKASH_PASSWORD &&
        PUBLIC_ORIGIN,
    );
  }
  private configuration() {
    const {
      BKASH_BASE_URL,
      BKASH_APP_KEY,
      BKASH_APP_SECRET,
      BKASH_USERNAME,
      BKASH_PASSWORD,
      PUBLIC_ORIGIN,
    } = process.env;
    if (
      !BKASH_BASE_URL ||
      !BKASH_APP_KEY ||
      !BKASH_APP_SECRET ||
      !BKASH_USERNAME ||
      !BKASH_PASSWORD ||
      !PUBLIC_ORIGIN
    )
      throw new ServiceUnavailableException(
        "bKash merchant configuration is required.",
      );
    return {
      url: BKASH_BASE_URL.replace(/\/$/, ""),
      key: BKASH_APP_KEY,
      secret: BKASH_APP_SECRET,
      username: BKASH_USERNAME,
      password: BKASH_PASSWORD,
      origin: PUBLIC_ORIGIN,
    };
  }
  private async request(
    path: string,
    body: object,
    headers: Record<string, string>,
  ) {
    const { url } = this.configuration();
    try {
      const response = await fetch(url + path, {
        method: "POST",
        redirect: "error",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          ...headers,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(12000),
      });
      const data = await response.json();
      if (!response.ok) throw Error();
      return data;
    } catch {
      throw new BadGatewayException("bKash could not be reached.");
    }
  }
  private async auth() {
    const config = this.configuration();
    const result = await this.request(
      "/tokenized/checkout/token/grant",
      { app_key: config.key, app_secret: config.secret },
      { username: config.username, password: config.password },
    );
    if (!result.id_token)
      throw new BadGatewayException(
        "bKash rejected the merchant configuration.",
      );
    return { Authorization: String(result.id_token), "X-APP-Key": config.key };
  }
  async create(id: string, invoice: string, amount: number, payer: string, flow: "market" | "trading" = "market") {
    const { origin } = this.configuration();
    const result = await this.request(
      "/tokenized/checkout/create",
      {
        mode: "0011",
        payerReference: payer,
        callbackURL: new URL("/api/" + flow + "/callback/" + id, origin).href,
        amount: amount.toFixed(2),
        currency: "BDT",
        intent: "sale",
        merchantInvoiceNumber: invoice,
      },
      await this.auth(),
    );
    if (
      result.statusCode !== "0000" ||
      typeof result.paymentID !== "string" ||
      typeof result.bkashURL !== "string" ||
      new URL(result.bkashURL).protocol !== "https:"
    )
      throw new BadGatewayException("bKash could not create a payment.");
    return { id: result.paymentID, url: result.bkashURL };
  }
  async status(paymentID: string) {
    return this.request(
      "/tokenized/checkout/payment/status",
      { paymentID },
      await this.auth(),
    );
  }
  async complete(paymentID: string) {
    const auth = await this.auth();
    try {
      const result = await this.request(
        "/tokenized/checkout/execute",
        { paymentID },
        auth,
      );
      if (result.transactionStatus === "Completed") return result;
    } catch {
      /* The request may have succeeded remotely before the response was lost. */
    }
    return this.request(
      "/tokenized/checkout/payment/status",
      { paymentID },
      auth,
    );
  }
}
