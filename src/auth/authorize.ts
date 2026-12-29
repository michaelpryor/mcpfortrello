import type { Env } from "../types.js";
import { signupsClosedPage } from "./signups-closed.js";

export async function handleAuthorize(
  _request: Request,
  _env: Env,
): Promise<Response> {
  return signupsClosedPage();
}
