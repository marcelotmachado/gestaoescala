import type { Request, Response, NextFunction } from "express";
import { fail } from "../lib/store";
import type { Principal, Role } from "../lib/permissions";
declare global { namespace Express { interface Request { principal: Principal } } }
export async function authenticated(req: Request, res: Response, next: NextFunction) {
  res.setHeader("Cache-Control", "no-store");
  req.principal = {
    id: "local-admin",
    name: "Administrador",
    role: "admin",
    employeeId: null,
    sensitiveAccess: true,
    active: true,
  };
  next();
}
export function roles(...allowed: Role[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.principal.active || !allowed.includes(req.principal.role)) fail(403, "Você não tem permissão para esta operação.");
    next();
  };
}
