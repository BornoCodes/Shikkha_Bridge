import {
  BadGatewayException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { Payout } from "./marketplace.model";

export async function settlePayout(payout: Payout) {
  const endpoint = process.env.BKASH_DISBURSEMENT_URL;
  const token = process.env.BKASH_DISBURSEMENT_TOKEN;
  if (!endpoint || !token)
    throw new ServiceUnavailableException(
      "Connect an approved bKash disbursement provider to send payouts.",
    );
  try {
    // The merchant's adapter maps this contract to its provisioned bKash B2C product.
    const response = await fetch(endpoint, {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
        "Idempotency-Key": payout.id,
      },
      body: JSON.stringify({
        reference: payout.id,
        currency: "BDT",
        amount: payout.amount.toFixed(2),
        recipient: payout.destination,
        checkoutTransaction: payout.paymentReference,
      }),
      signal: AbortSignal.timeout(12000),
    });
    const result = await response.json();
    if (
      !response.ok ||
      result.reference !== payout.id ||
      result.amount !== payout.amount.toFixed(2) ||
      result.currency !== "BDT" ||
      result.recipient !== payout.destination ||
      !["pending", "paid", "failed"].includes(result.status) ||
      (result.status === "paid" &&
        (typeof result.transaction !== "string" ||
          !result.transaction ||
          result.transaction.length > 100))
    )
      throw Error();
    return {
      status: result.status as Payout["status"],
      reference:
        result.status === "paid"
          ? String(result.transaction)
          : payout.reference,
    };
  } catch {
    throw new BadGatewayException(
      "The payout provider could not confirm the transfer. Retry with the same reference.",
    );
  }
}
