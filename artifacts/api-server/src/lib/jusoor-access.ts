import type { Request, RequestHandler } from "express";
import { getAuth } from "@clerk/express";
import { pool } from "@workspace/db";

export type Role = "candidate" | "employer" | "recruiter" | "admin";
export type Actor = { userId: string; role: Role | null };
export type IdentityResolver = (req: Request) => string | null;
export const clerkIdentity: IdentityResolver = (req) => getAuth(req).userId;
export const actorOf = (res: import("express").Response): Actor | null => res.locals.actor ?? null;

// Resolve this on every request so the restarted API immediately stops granting
// platform-owner access to the previous Clerk identity after a handoff.
export function isConfiguredOwner(userId: string): boolean {
  const ownerId = process.env.JUSOOR_OWNER_USER_ID?.trim();
  return !!ownerId && ownerId === userId;
}

export function hasConfiguredOwner(): boolean {
  return !!process.env.JUSOOR_OWNER_USER_ID?.trim();
}

export function canManageRecruiters(userId: string): boolean {
  return isConfiguredOwner(userId) || !hasConfiguredOwner();
}

function effectiveRole(userId: string, role: string | undefined, hasAdminGrant: boolean): Role | null {
  if (isConfiguredOwner(userId)) return "admin";
  if (role === "admin") return hasAdminGrant ? "admin" : null;
  return role === "talent" ? "candidate" : ["candidate", "employer", "recruiter"].includes(role ?? "") ? role as Role : null;
}

export function loadActor(identity: IdentityResolver): RequestHandler {
  return async (req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.vary("Cookie");
    const userId = identity(req);
    if (userId) {
      const result = await pool.query(
        `SELECT u.role,u.is_active,
          EXISTS(SELECT 1 FROM jusoor_admin_grants g WHERE g.user_id=u.clerk_user_id) AS "hasAdminGrant"
         FROM jusoor_users u WHERE u.clerk_user_id=$1`, [userId]);
      if (result.rows[0]?.is_active === false) {
        res.status(403).json({ error: "This account's access has been disabled." }); return;
      }
      res.locals.actor = { userId, role: effectiveRole(userId, result.rows[0]?.role, result.rows[0]?.hasAdminGrant === true) };
    }
    next();
  };
}

export const requireAccount: RequestHandler = (_req, res, next) => {
  const actor = actorOf(res);
  if (!actor) { res.status(401).json({ error: "Sign in to access this information." }); return; }
  if (!actor.role) { res.status(403).json({ error: "Choose a candidate or employer account first." }); return; }
  next();
};
export function requireRoles(...roles: Role[]): RequestHandler {
  return (req, res, next) => requireAccount(req, res, () => {
    if (!roles.includes(actorOf(res)!.role!)) {
      res.status(403).json({ error: "Your account cannot perform this action." }); return;
    }
    next();
  });
}

// Parameter $1 is always the authenticated identity; no client-owned identity fields.
export function talentScope(actor: Actor, alias = "t", write = false): string {
  if (actor.role === "admin") return `${alias}.is_example=false AND $1::text IS NOT NULL`;
  if (actor.role === "candidate" || (actor.role === "recruiter" && write)) return `${alias}.owner_id=$1 AND ${alias}.is_example=false`;
  if ((actor.role === "employer" || actor.role === "recruiter") && !write)
    return `${alias}.is_example=false AND ${actor.role === "employer" ? `${alias}.deactivation_status<>'deactivated' AND ` : ""}(${actor.role === "recruiter" ? `${alias}.owner_id=$1 OR ` : ""}(${alias}.approval_status='approved' AND EXISTS (SELECT 1 FROM jusoor_applications scoped_a JOIN jusoor_jobs scoped_j ON scoped_j.id=scoped_a.job_id WHERE scoped_a.talent_id=${alias}.id AND scoped_j.owner_id=$1 AND scoped_a.approval_status='approved' AND scoped_a.is_example=false AND scoped_j.approval_status='approved' AND scoped_j.is_example=false)))`;
  return "FALSE AND $1::text IS NOT NULL";
}
export function jobScope(actor: Actor, alias = "j"): string {
  if (actor.role === "admin") return `${alias}.is_example=false AND $1::text IS NOT NULL`;
  return actor.role === "employer" || actor.role === "recruiter" ? `${alias}.owner_id=$1 AND ${alias}.is_example=false` : "FALSE AND $1::text IS NOT NULL";
}
export function applicationScope(actor: Actor, write = false, alias = "a"): string {
  if (actor.role === "admin") return `${alias}.is_example=false AND $1::text IS NOT NULL`;
  if (actor.role === "employer" || actor.role === "recruiter") return `${alias}.is_example=false AND EXISTS (SELECT 1 FROM jusoor_jobs scoped_j JOIN jusoor_talents scoped_t ON scoped_t.id=${alias}.talent_id WHERE scoped_j.id=${alias}.job_id AND scoped_j.is_example=false AND scoped_t.is_example=false AND (${actor.role === "recruiter" && !write ? "scoped_t.owner_id=$1 OR " : ""}(${alias}.approval_status='approved' AND scoped_j.owner_id=$1 AND scoped_j.approval_status='approved' AND scoped_t.approval_status='approved'${actor.role === "employer" ? " AND scoped_t.deactivation_status<>'deactivated'" : ""})))`;
  if (actor.role === "candidate" && !write) return `${alias}.is_example=false AND EXISTS (SELECT 1 FROM jusoor_talents scoped_t JOIN jusoor_jobs scoped_j ON scoped_j.id=${alias}.job_id WHERE scoped_t.id=${alias}.talent_id AND scoped_t.owner_id=$1 AND scoped_t.is_example=false AND scoped_j.is_example=false)`;
  return "FALSE AND $1::text IS NOT NULL";
}
