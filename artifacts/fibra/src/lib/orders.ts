export type OrderStatus =
  | "INQUIRY"
  | "PORT_RESERVED"
  | "TECH_DISPATCHED"
  | "INSTALLED_PENDING_QC"
  | "PROVISIONING_VLAN"
  | "ACTIVE"
  | "SUSPENDED"
  | "TERMINATED"
  | "CANCELLED"
  | "EXPIRED";

export type OrderRecord = {
  id: string;
  circuitId: string;
  status: OrderStatus;
  portId: string;
  portNumber: number;
  odpId: string;
  odpName: string;
  odpCode: string;
  providerName: string;
  ispName: string;
  customerName: string | null;
  customerAddress: string | null;
  customerLatitude: number | null;
  customerLongitude: number | null;
  dropDistanceMeters: number | null;
  ontSn: string | null;
  ontMac: string | null;
  wanMode: string | null;
  svlan: number | null;
  cvlan: number | null;
  monthlyPrice: number;
  currency: string;
  reservationExpiresAt: string | null;
  activatedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type OrderEvent = {
  id: string;
  orderId: string;
  actorUserId: string;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  note: string | null;
  createdAt: string;
};

export type InstallationProof = {
  id: string;
  orderId: string;
  proofType: string;
  photoUrl: string | null;
  opmDbm: number | null;
  capturedLatitude: number | null;
  capturedLongitude: number | null;
  note: string | null;
  createdAt: string;
};

export type WalletTransaction = {
  id: string;
  orderId: string | null;
  type: string;
  amount: number;
  balanceAfter: number;
  note: string | null;
  createdAt: string;
};

export type WalletTopup = {
  id: string;
  amount: number;
  currency: string;
  bankReference: string;
  status: string;
  submittedAt: string;
  reviewedAt: string | null;
  reviewNote: string | null;
};

export type PaymentInstructions = {
  bankName: string;
  accountName: string;
  accountNumber: string;
};

export type WalletData = {
  balance: number;
  currency: string;
  transactions: WalletTransaction[];
  topUps: WalletTopup[];
  paymentInstructions: PaymentInstructions | null;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  if (!headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await fetch(`/api${path}`, {
    credentials: "include",
    ...init,
    headers,
  });
  if (response.status === 204) return null as T;
  const data = (await response.json().catch(() => null)) as
    | { error?: string }
    | T
    | null;
  if (!response.ok) {
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : "Could not complete the request.";
    throw new Error(message);
  }
  return data as T;
}

export const fetchOrders = () => request<OrderRecord[]>("/orders");

export const fetchOrder = (id: string) =>
  request<OrderRecord & { events: OrderEvent[]; proofs: InstallationProof[] }>(
    `/orders/${id}`,
  );

export const reserveOrder = (portId: string) =>
  request<OrderRecord>("/orders", {
    method: "POST",
    body: JSON.stringify({ portId }),
  });

export const updateOrderDetails = (id: string, body: Record<string, unknown>) =>
  request<OrderRecord>(`/orders/${id}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });

export const cancelOrder = (id: string) =>
  request<OrderRecord>(`/orders/${id}/cancel`, { method: "POST" });

export const dispatchOrder = (id: string, note?: string) =>
  request<OrderRecord>(`/orders/${id}/dispatch`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });

export const submitInstallation = (
  id: string,
  body: { opmDbm?: number; photoUrl?: string; note?: string },
) =>
  request<OrderRecord>(`/orders/${id}/installation`, {
    method: "POST",
    body: JSON.stringify(body),
  });

export const acceptOrder = (id: string) =>
  request<OrderRecord>(`/orders/${id}/accept`, { method: "POST" });

export const rejectOrder = (id: string, note?: string) =>
  request<OrderRecord>(`/orders/${id}/reject`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });

export const terminateOrder = (id: string, note?: string) =>
  request<OrderRecord>(`/orders/${id}/terminate`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });

export const fetchWallet = () => request<WalletData>("/wallet");

export const submitWalletTopup = (body: { amount: number; bankReference: string }) =>
  request<WalletTopup>("/wallet/topups", {
    method: "POST",
    body: JSON.stringify(body),
  });

export const submitInvoicePayment = (invoiceId: string, bankReference: string) =>
  request<{ id: string }>(`/invoices/${invoiceId}/payments`, {
    method: "POST",
    body: JSON.stringify({ bankReference }),
  });
