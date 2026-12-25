import {
  BadGatewayException,
  ServiceUnavailableException,
} from "@nestjs/common";

export type SslCommerzInitResult = {
  sessionKey: string;
  gatewayUrl: string;
  tranId: string;
};

export type SslCommerzValidationResult = {
  status: string;
  tran_id: string;
  val_id: string;
  amount: string;
  currency: string;
  card_type?: string;
  bank_tran_id?: string;
};

export class SslCommerz {
  isConfigured() {
    return Boolean(
      process.env.SSLCOMMERZ_STORE_ID?.trim() &&
        process.env.SSLCOMMERZ_STORE_PASSWD?.trim(),
    );
  }

  private config() {
    const storeId = process.env.SSLCOMMERZ_STORE_ID?.trim();
    const storePasswd = process.env.SSLCOMMERZ_STORE_PASSWD?.trim();
    const sandbox = process.env.SSLCOMMERZ_SANDBOX !== "false";
    const origin = (
      process.env.PUBLIC_ORIGIN || "http://localhost:3000"
    ).replace(/\/$/, "");
    if (!storeId || !storePasswd) {
      throw new ServiceUnavailableException(
        "SSLCommerz store credentials are not configured.",
      );
    }
    const baseUrl = sandbox
      ? "https://sandbox.sslcommerz.com"
      : "https://securepay.sslcommerz.com";
    return { storeId, storePasswd, sandbox, origin, baseUrl };
  }

  async initiate(params: {
    postId: string;
    tranId: string;
    amount: number;
    customerName: string;
    customerEmail: string;
    productName: string;
    subject: string;
  }): Promise<SslCommerzInitResult> {
    const { storeId, storePasswd, origin, baseUrl } = this.config();
    const body = new URLSearchParams({
      store_id: storeId,
      store_passwd: storePasswd,
      total_amount: params.amount.toFixed(2),
      currency: "BDT",
      tran_id: params.tranId,
      success_url: `${origin}/api/market/sslcommerz/success/${params.postId}`,
      fail_url: `${origin}/api/market/sslcommerz/fail/${params.postId}`,
      cancel_url: `${origin}/api/market/sslcommerz/cancel/${params.postId}`,
      ipn_url: `${origin}/api/market/sslcommerz/ipn/${params.postId}`,
      shipping_method: "NO",
      product_name: params.productName.slice(0, 200),
      product_category: params.subject.slice(0, 80) || "Educational Notes",
      product_profile: "non-physical-goods",
      cus_name: params.customerName.slice(0, 50) || "ShikkhaBridge Student",
      cus_email: params.customerEmail.slice(0, 50) || "student@shikkhabridge.local",
      cus_add1: "Dhaka",
      cus_city: "Dhaka",
      cus_country: "Bangladesh",
      cus_phone: "01700000000",
    });

    try {
      const response = await fetch(`${baseUrl}/gwprocess/v4/api.php`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: body.toString(),
        signal: AbortSignal.timeout(15000),
      });
      const data = (await response.json()) as Record<string, unknown>;
      if (
        !response.ok ||
        data.status !== "SUCCESS" ||
        typeof data.GatewayPageURL !== "string" ||
        !data.GatewayPageURL
      ) {
        throw new BadGatewayException(
          typeof data.failedreason === "string" && data.failedreason
            ? `SSLCommerz error: ${data.failedreason}`
            : "SSLCommerz could not initiate payment session.",
        );
      }
      return {
        sessionKey: String(data.sessionkey || ""),
        gatewayUrl: data.GatewayPageURL,
        tranId: params.tranId,
      };
    } catch (error) {
      if (error instanceof BadGatewayException) throw error;
      throw new BadGatewayException("SSLCommerz gateway could not be reached.");
    }
  }

  async validate(valId: string): Promise<SslCommerzValidationResult> {
    const { storeId, storePasswd, baseUrl } = this.config();
    const url = new URL(`${baseUrl}/validator/api/validationserverAPI.php`);
    url.searchParams.set("val_id", valId);
    url.searchParams.set("store_id", storeId);
    url.searchParams.set("store_passwd", storePasswd);
    url.searchParams.set("format", "json");
    try {
      const response = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(15000),
      });
      if (!response.ok) throw new Error();
      return (await response.json()) as SslCommerzValidationResult;
    } catch {
      throw new BadGatewayException(
        "SSLCommerz transaction validation failed.",
      );
    }
  }
}
