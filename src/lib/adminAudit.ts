import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';
import { clipStr, generateDocId, isValidDocId, LIMITS } from './validation';
import { AdminAuditAction, AdminAuditTargetType, AuthUser } from '../types';

export interface LogAdminActionInput {
  actor: AuthUser;
  action: AdminAuditAction;
  targetType: AdminAuditTargetType;
  targetId: string;
  targetLabel?: string;
  summary: string;
  details?: string;
}

function sanitizeTargetId(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/[^a-zA-Z0-9_\-]/g, '_')
    .slice(0, LIMITS.id);
  return isValidDocId(cleaned) ? cleaned : 'global';
}

export async function logAdminAction(input: LogAdminActionInput): Promise<boolean> {
  try {
    const id = generateDocId('aud');
    const payload: Record<string, unknown> = {
      actorUid: clipStr(input.actor.uid, LIMITS.id),
      actorEmail: clipStr(input.actor.email || 'admin@billvuz.app', LIMITS.email),
      action: input.action,
      targetType: input.targetType,
      targetId: sanitizeTargetId(input.targetId),
      summary: clipStr(input.summary, LIMITS.auditSummary) || 'Admin action recorded',
      createdAt: serverTimestamp(),
    };
    if (input.targetLabel) {
      payload.targetLabel = clipStr(input.targetLabel, LIMITS.auditLabel);
    }
    if (input.details) {
      payload.details = clipStr(input.details, LIMITS.auditDetails);
    }
    await setDoc(doc(db, 'adminAuditLogs', id), payload);
    return true;
  } catch (err) {
    console.warn('Could not write admin audit log entry:', err);
    return false;
  }
}

export function formatAuditActionLabel(action: AdminAuditAction): string {
  switch (action) {
    case 'user_create':
      return 'Account created';
    case 'user_update':
      return 'Account updated';
    case 'user_bulk_update':
      return 'Bulk user update';
    case 'user_delete':
      return 'Account deleted';
    case 'ticket_update':
      return 'Ticket updated';
    case 'ticket_delete':
      return 'Ticket deleted';
    case 'config_update':
      return 'Config updated';
    case 'workspace_update':
      return 'Workspace updated';
    case 'workspace_delete':
      return 'Workspace record deleted';
    default:
      return action;
  }
}
