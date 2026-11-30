import { members } from '@tamery/db/schema'
import { EDITOR_ROLES } from '@tamery/shared/workspace'
import type { Column, SQL } from 'drizzle-orm'
import { and, eq, inArray } from 'drizzle-orm'
import { QueryBuilder } from 'drizzle-orm/pg-core'

const subquery = new QueryBuilder()

export const hasEditorRole = inArray(members.role, EDITOR_ROLES)

export const memberWorkspaces = (userId: string, role?: SQL) =>
  subquery
    .select({ id: members.workspaceId })
    .from(members)
    .where(and(eq(members.userId, userId), role))

export const inMemberWorkspace =
  (userId: string) => (table: { workspaceId: Column }) =>
    inArray(table.workspaceId, memberWorkspaces(userId))

export const inEditableWorkspace =
  (userId: string) => (table: { workspaceId: Column }) =>
    inArray(table.workspaceId, memberWorkspaces(userId, hasEditorRole))
