import { handleToken } from "@/server/mcp/token";

export function POST(req: Request) {
  return handleToken(req, true);
}
