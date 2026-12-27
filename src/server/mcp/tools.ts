import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { WebsiteData } from "@/server/srmapi/fetchData";
import { academics, attendance, cgpa, subjects, timetable } from "./academics";
import { SCOPE } from "./config";

const subject = z.string().trim().min(1).max(100).optional().describe("Part of a course name or code.");
const options = {
  annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  _meta: { securitySchemes: [{ type: "oauth2", scopes: [SCOPE] }] },
};

function problem(text: string): CallToolResult {
  return { isError: true, content: [{ type: "text", text }] };
}

export function portalServer(username: string) {
  const server = new McpServer({ name: "srmap-student-portal", title: "SRMAP Student Portal", version: "1.0.0" });
  async function read(project: (data: WebsiteData) => Record<string, unknown>): Promise<CallToolResult> {
    try {
      const snapshot = await academics(username);
      if (!snapshot) return problem("No verified academic data. Refresh your Student Portal dashboard and try again.");
      const { data, source, syncedAt, stale } = snapshot;
      const result = {
        source, syncedAt, stale,
        ...(stale && { warning: "Older snapshot. Refresh the Student Portal for current records." }),
        ...project(data),
      };
      return { structuredContent: result, content: [{ type: "text", text: JSON.stringify(result) }] };
    } catch {
      return problem("Student records are temporarily unavailable. Please try again later.");
    }
  }

  server.registerTool("get_attendance", {
    ...options, title: "Check attendance",
    description: "Read my subject attendance, shortages and how many classes to attend or miss at a target percentage.",
    inputSchema: z.strictObject({ subject, target: z.number().int().min(1).max(99).optional().describe("Target percent. Defaults to 75.") }),
  }, ({ subject, target }) => read(data => attendance(data, subject, target)));

  server.registerTool("get_timetable", {
    ...options, title: "View timetable",
    description: "Read my weekly class schedule with times and rooms in India. Omit day for the full timetable.",
    inputSchema: z.strictObject({
      day: z.enum(["today", "tomorrow", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]).optional(),
    }),
  }, ({ day }) => read(data => timetable(data, day)));

  server.registerTool("get_subjects", {
    ...options, title: "View subjects",
    description: "Read my subjects, credits, faculty and classrooms, optionally filtered by course code or name.",
    inputSchema: z.strictObject({ subject }),
  }, ({ subject }) => read(data => subjects(data, subject)));

  server.registerTool("get_cgpa", {
    ...options, title: "Check CGPA",
    description: "Read my cumulative grade point average. Null means no CGPA is available.",
    inputSchema: z.strictObject({}),
  }, () => read(cgpa));
  return server;
}
