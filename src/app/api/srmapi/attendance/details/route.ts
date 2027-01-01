import { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { useMongo } from "@/lib/database/useMongo";
import { PARAMETERS } from "@/shared/utils/messages";
import { errorResponse, decryptData, requireAuthResponse } from "@/server/utils/functions";
import { UNAUTHORIZED, INVALID_CREDENTIALS } from "@/shared/utils/messages";
import { getFullDateAndTime } from "@/shared/utils/functions";
import { handleUserSession } from "@/server/auth/handleUserSession";
import { fetchAttendance } from "@/server/srmapi/utils/fetchCheckAttendance";

export async function POST(req: NextRequest) {
    let body: any = {};
    try { body = await req.json(); } catch {}
    const { sessionId } = body;

    const auth = await requireAuthResponse(req);
    if (auth instanceof NextResponse) return auth;

    try {
        let user: any = null;
        if (process.env.MONGO_URI) {
            try {
                const initDb = await useMongo();
                const db = initDb.db("college_db").collection("users");
                user = await db.findOne({ username: auth.payload.username });
            } catch (e) {
                console.warn("[attendance/details] Mongo lookup skipped:", (e as any)?.message);
            }
        }

        let activeSessionId = sessionId;
        let renewedSession: { sessionId: string; sessionTime: string } | null = null;
        if (!activeSessionId && user?.session_id) {
            try { activeSessionId = decryptData(user.session_id) as string; } catch {}
        }
        if (!activeSessionId && user?.session) {
            activeSessionId = user.session;
        }

        if (!activeSessionId && user?.portal_password) {
            try {
                const password = String(decryptData(user.portal_password));
                const initRes = await handleUserSession({ username: auth.payload.username, password });
                if (initRes.success && initRes.sessionId) {
                    activeSessionId = initRes.sessionId;
                    renewedSession = { sessionId: initRes.sessionId, sessionTime: initRes.sessionTime };
                }
            } catch {}
        }

        if (!activeSessionId) {
            return errorResponse(PARAMETERS);
        }

        let result = await fetchAttendance(activeSessionId);

        if (!result?.attendance && user?.portal_password) {
            try {
                const password = String(decryptData(user.portal_password));
                const renewRes = await handleUserSession({ username: auth.payload.username, password, requireFresh: true });
                if (renewRes.success && renewRes.sessionId) {
                    activeSessionId = renewRes.sessionId;
                    renewedSession = { sessionId: renewRes.sessionId, sessionTime: renewRes.sessionTime };
                    result = await fetchAttendance(activeSessionId);
                }
            } catch {}
        }

        if (!result?.attendance) {
            return errorResponse(INVALID_CREDENTIALS, {});
        }

        return NextResponse.json({
            success: true,
            message: "Success!",
            attendance: {
                data: result.attendance,
                last_fetched: getFullDateAndTime()
            },
            ...(renewedSession ? { renewedSession } : {}),
        });
    } catch (err) {
        console.log("Error From /api/srmapi/attendance/details:- ", err);
        return errorResponse(undefined, {}, 500);
    }
}
