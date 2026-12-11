import type { GetUnitResponse } from "@deskathon/contracts";
import { Hono } from "hono";
import { z } from "zod";
import type { UnitRepository } from "../../db/repositories/units";
import { HttpError } from "../errors";
import type { AuthEnv } from "../middleware/auth";

export interface UnitRoutesDeps {
  units: Pick<UnitRepository, "getForUser">;
}

export function unitRoutes({ units }: UnitRoutesDeps) {
  return new Hono<AuthEnv>().get("/:unitId", async (c) => {
    const unitId = z.uuid().safeParse(c.req.param("unitId"));
    const unit = unitId.success && (await units.getForUser(unitId.data, c.get("userId")));
    if (!unit) throw new HttpError("not_found", "No encontramos esa lección.");
    return c.json<GetUnitResponse>(unit);
  });
}
