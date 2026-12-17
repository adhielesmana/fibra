import { asc, eq } from "drizzle-orm";
import {
  db,
  membershipsTable,
  organizationsTable,
  odpGroupOdpsTable,
  odpGroupsTable,
  odpsTable,
  portsTable,
  platformAdminsTable,
  priceRulesTable,
} from "@workspace/db";

export type WorkspaceContext = {
  id: string;
  name: string;
  kind: "provider" | "isp";
  role: string;
};

export async function isPlatformSuperadmin(userId: string): Promise<boolean> {
  const [row] = await db
    .select({ userId: platformAdminsTable.userId })
    .from(platformAdminsTable)
    .where(eq(platformAdminsTable.userId, userId))
    .limit(1);
  return Boolean(row);
}

export async function getWorkspacesForUser(userId: string): Promise<WorkspaceContext[]> {
  const rows = await db
    .select({
      id: organizationsTable.id,
      name: organizationsTable.name,
      kind: organizationsTable.kind,
      role: membershipsTable.role,
    })
    .from(membershipsTable)
    .innerJoin(organizationsTable, eq(membershipsTable.organizationId, organizationsTable.id))
    .where(eq(membershipsTable.userId, userId))
    .orderBy(asc(membershipsTable.createdAt));

  return rows.filter((row): row is typeof row & { kind: "provider" | "isp" } =>
    row.kind === "provider" || row.kind === "isp",
  );
}

export async function getWorkspaceForUser(userId: string, organizationId?: string | null): Promise<WorkspaceContext | null> {
  const workspaces = await getWorkspacesForUser(userId);
  if (organizationId) return workspaces.find((workspace) => workspace.id === organizationId) ?? null;
  return workspaces[0] ?? null;
}

export type EffectivePrice = {
  amount: number;
  currency: string;
  scope: "port" | "odp" | "group";
};

export function resolveEffectivePrice(
  portId: string,
  odpId: string,
  rules: Array<typeof priceRulesTable.$inferSelect>,
  groupsByOdp: Map<string, string[]>,
): EffectivePrice | null {
  const portRule = rules.find((rule) => rule.scope === "port" && rule.targetId === portId);
  if (portRule) {
    return { amount: portRule.monthlyPrice, currency: portRule.currency, scope: "port" };
  }

  const odpRule = rules.find((rule) => rule.scope === "odp" && rule.targetId === odpId);
  if (odpRule) {
    return { amount: odpRule.monthlyPrice, currency: odpRule.currency, scope: "odp" };
  }

  const groupRules = (groupsByOdp.get(odpId) ?? [])
    .map((groupId) => rules.find((rule) => rule.scope === "group" && rule.targetId === groupId))
    .filter((rule): rule is typeof priceRulesTable.$inferSelect => Boolean(rule))
    .sort((left, right) => left.monthlyPrice - right.monthlyPrice);
  const groupRule = groupRules[0];
  if (groupRule) {
    return { amount: groupRule.monthlyPrice, currency: groupRule.currency, scope: "group" };
  }

  return null;
}

export async function getProviderPriceContext(providerOrganizationId: string) {
  const [rules, groupLinks] = await Promise.all([
    db
      .select()
      .from(priceRulesTable)
      .where(eq(priceRulesTable.providerOrganizationId, providerOrganizationId)),
    db
      .select({
        groupId: odpGroupOdpsTable.groupId,
        odpId: odpGroupOdpsTable.odpId,
      })
      .from(odpGroupOdpsTable)
      .innerJoin(odpGroupsTable, eq(odpGroupOdpsTable.groupId, odpGroupsTable.id))
      .where(eq(odpGroupsTable.providerOrganizationId, providerOrganizationId)),
  ]);
  const groupsByOdp = new Map<string, string[]>();
  for (const link of groupLinks) {
    const groupIds = groupsByOdp.get(link.odpId) ?? [];
    groupIds.push(link.groupId);
    groupsByOdp.set(link.odpId, groupIds);
  }
  return { rules, groupsByOdp };
}

export function priceFor(
  portId: string,
  odpId: string,
  context: Awaited<ReturnType<typeof getProviderPriceContext>>,
) {
  return resolveEffectivePrice(portId, odpId, context.rules, context.groupsByOdp);
}

export async function getProviderOrganizationForTarget(
  scope: "group" | "odp" | "port",
  targetId: string,
): Promise<string | null> {
  if (scope === "group") {
    const [row] = await db
      .select({ providerId: odpGroupsTable.providerOrganizationId })
      .from(odpGroupsTable)
      .where(eq(odpGroupsTable.id, targetId))
      .limit(1);
    return row?.providerId ?? null;
  }
  if (scope === "odp") {
    const [row] = await db
      .select({ providerId: odpsTable.providerOrganizationId })
      .from(odpsTable)
      .where(eq(odpsTable.id, targetId))
      .limit(1);
    return row?.providerId ?? null;
  }

  const [row] = await db
    .select({ providerId: odpsTable.providerOrganizationId })
    .from(portsTable)
    .innerJoin(odpsTable, eq(portsTable.odpId, odpsTable.id))
    .where(eq(portsTable.id, targetId))
    .limit(1);
  return row?.providerId ?? null;
}

export async function getGroupsByOdp(providerOrganizationId: string) {
  const links = await db
    .select({
      groupId: odpGroupOdpsTable.groupId,
      odpId: odpGroupOdpsTable.odpId,
    })
    .from(odpGroupOdpsTable)
    .innerJoin(odpGroupsTable, eq(odpGroupOdpsTable.groupId, odpGroupsTable.id))
    .where(eq(odpGroupsTable.providerOrganizationId, providerOrganizationId));
  const result = new Map<string, string[]>();
  for (const link of links) {
    const groupIds = result.get(link.odpId) ?? [];
    groupIds.push(link.groupId);
    result.set(link.odpId, groupIds);
  }
  return result;
}
