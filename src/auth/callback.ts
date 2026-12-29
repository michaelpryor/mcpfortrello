import type { Env } from "../types.js";
import { signupsClosedJson, signupsClosedPage } from "./signups-closed.js";

export async function handleCallbackPage(): Promise<Response> {
  return signupsClosedPage();
}

export async function handleCallbackComplete(
  _request: Request,
  _env: Env,
): Promise<Response> {
  return signupsClosedJson();
}
